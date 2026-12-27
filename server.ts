import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import type { BugReportItem, SupportedLanguage } from './src/shared/types.ts';
import {
  type AuthenticatedRequest,
  hashPassword,
  optionalAuth,
  requireAuth,
  signAuthToken,
  verifyPassword,
} from './server/auth.ts';
import {
  createUser,
  deleteHistoryRecord,
  ensureDemoWorkspace,
  findUserByEmail,
  getUserDashboardData,
  getUserHistory,
  insertAnalysis,
  toUserProfile,
  updateAnalysisFix,
} from './server/db.ts';
import {
  analyzeCodeFull,
  evaluateTeachMeAttempt,
  generateAutoFix,
  generateTeachMeHint,
} from './server/gemini.ts';
import { runInSandbox } from './server/sandbox.ts';

const VALID_LANGUAGES: ReadonlySet<SupportedLanguage> = new Set([
  'python',
  'javascript',
  'typescript',
  'java',
  'cpp',
]);

const MAX_CODE_CHARS = 40000;

function isSupportedLanguage(lang: unknown): lang is SupportedLanguage {
  return typeof lang === 'string' && VALID_LANGUAGES.has(lang as SupportedLanguage);
}

function validateCodeInput(code: unknown, language: unknown): { ok: true; code: string; language: SupportedLanguage } | { ok: false; error: string } {
  if (typeof code !== 'string' || !code.trim()) {
    return { ok: false, error: 'Please enter or paste some code before running this action.' };
  }
  if (code.length > MAX_CODE_CHARS) {
    return { ok: false, error: `Code exceeds the maximum allowed size (${MAX_CODE_CHARS} characters).` };
  }
  if (!isSupportedLanguage(language)) {
    return { ok: false, error: 'Unsupported programming language selected.' };
  }
  return { ok: true, code, language };
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.set('trust proxy', 1);
  app.use(express.json({ limit: '256kb' }));

  // Ensure demo workspace is seeded on startup
  ensureDemoWorkspace();

  // Health & config status
  app.get('/api/health', (_req, res) => {
    const key = process.env.GEMINI_API_KEY?.trim();
    const aiConfigured = Boolean(key && key !== 'MY_GEMINI_API_KEY');
    res.json({
      status: 'ok',
      aiConfigured,
      sandboxLanguages: ['python', 'javascript', 'typescript'],
    });
  });

  // Authentication Routes
  app.post('/api/auth/register', (req, res) => {
    const { name, email, password } = req.body ?? {};
    if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 80) {
      res.status(400).json({ error: 'Name must be between 2 and 80 characters.' });
      return;
    }
    if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (typeof password !== 'string' || password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'Password must be at least 6 characters long.' });
      return;
    }

    const existing = findUserByEmail(email);
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const { hash, salt } = hashPassword(password);
    const created = createUser(name, email, hash, salt, 'user');
    const token = signAuthToken(created.id);
    res.status(201).json({ token, user: toUserProfile(created) });
  });

  app.post('/api/auth/login', (req, res) => {
    const { email, password } = req.body ?? {};
    if (typeof email !== 'string' || typeof password !== 'string') {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }
    const row = findUserByEmail(email);
    if (!row || !verifyPassword(password, row.password_hash, row.salt)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    const token = signAuthToken(row.id);
    res.json({ token, user: toUserProfile(row) });
  });

  app.post('/api/auth/demo', (_req, res) => {
    const demoUser = ensureDemoWorkspace();
    const token = signAuthToken(demoUser.id);
    res.json({ token, user: toUserProfile(demoUser) });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({ user: req.user });
  });

  // Code Analysis Endpoint
  app.post('/api/analyze', optionalAuth, async (req: AuthenticatedRequest, res) => {
    const validated = validateCodeInput(req.body?.code, req.body?.language);
    if (!validated.ok) {
      res.status(400).json({ error: validated.error });
      return;
    }

    const title =
      typeof req.body?.title === 'string' && req.body.title.trim()
        ? req.body.title.trim().slice(0, 80)
        : `${validated.language.toUpperCase()} Snippet`;

    try {
      const result = await analyzeCodeFull(validated.code, validated.language);
      if (req.user) {
        result.analysisId = insertAnalysis({
          userId: req.user.id,
          language: validated.language,
          title,
          code: validated.code,
          bugs: result.bugs,
          quality: result.quality,
          analysisSource: result.analysisSource,
        });
      }
      res.json(result);
    } catch (err) {
      res.status(500).json({ error: `Analysis failed: ${(err as Error).message}` });
    }
  });

  // Auto Fix + Verification Gate Endpoint
  app.post('/api/autofix', optionalAuth, async (req: AuthenticatedRequest, res) => {
    const validated = validateCodeInput(req.body?.code, req.body?.language);
    if (!validated.ok) {
      res.status(400).json({ error: validated.error });
      return;
    }

    const knownBugs: BugReportItem[] = Array.isArray(req.body?.bugs) ? req.body.bugs.slice(0, 25) : [];
    const analysisId = typeof req.body?.analysisId === 'number' ? req.body.analysisId : undefined;

    try {
      const fixResult = await generateAutoFix(validated.code, validated.language, knownBugs);
      if (req.user && analysisId && fixResult.fixedCode) {
        updateAnalysisFix({
          analysisId,
          userId: req.user.id,
          fixedCode: fixResult.fixedCode,
          verified: fixResult.verified,
          fixedCount: knownBugs.length,
        });
      }
      res.json(fixResult);
    } catch (err) {
      res.status(500).json({ error: `Auto-fix failed: ${(err as Error).message}` });
    }
  });

  // Teach Me Mode Endpoints
  app.post('/api/teach-me', async (req, res) => {
    const validated = validateCodeInput(req.body?.code, req.body?.language);
    if (!validated.ok) {
      res.status(400).json({ error: validated.error });
      return;
    }

    const bugs: BugReportItem[] = Array.isArray(req.body?.bugs) ? req.body.bugs.slice(0, 20) : [];
    try {
      const result = await generateTeachMeHint(validated.code, validated.language, bugs);
      res.json(result);
    } catch (err) {
      res.status(500).json({ error: `Teach Me mode error: ${(err as Error).message}` });
    }
  });

  app.post('/api/teach-me/verify', async (req, res) => {
    const validated = validateCodeInput(req.body?.code, req.body?.language);
    if (!validated.ok) {
      res.status(400).json({ error: validated.error });
      return;
    }
    try {
      const result = await evaluateTeachMeAttempt(validated.code, validated.language);
      res.json(result);
    } catch (err) {
      res.status(500).json({ error: `Verification error: ${(err as Error).message}` });
    }
  });

  // Isolated Sandbox Run Endpoint
  app.post('/api/run', async (req, res) => {
    const validated = validateCodeInput(req.body?.code, req.body?.language);
    if (!validated.ok) {
      res.status(400).json({ error: validated.error });
      return;
    }
    try {
      const result = await runInSandbox(validated.code, validated.language);
      res.json(result);
    } catch (err) {
      res.status(500).json({ error: `Sandbox execution failed: ${(err as Error).message}` });
    }
  });

  // Dashboard & History Routes
  app.get('/api/dashboard', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json(getUserDashboardData(req.user!.id));
  });

  app.get('/api/history', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({ items: getUserHistory(req.user!.id) });
  });

  app.delete('/api/history/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const id = Number.parseInt(String(req.params.id), 10);
    if (!Number.isFinite(id)) {
      res.status(400).json({ error: 'Invalid history record ID.' });
      return;
    }
    const deleted = deleteHistoryRecord(id, req.user!.id);
    if (!deleted) {
      res.status(404).json({ error: 'History record not found.' });
      return;
    }
    res.json({ deleted: true });
  });

  // Vite Dev Middleware or Static Production Build
  const distDir = path.resolve(process.cwd(), 'dist');
  const useProdStatic = process.env.NODE_ENV === 'production' && fs.existsSync(path.join(distDir, 'index.html'));

  if (!useProdStatic) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CodeMedic server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start CodeMedic server:', err);
  process.exit(1);
});
