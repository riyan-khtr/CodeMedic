import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import type {
  AnalysisSource,
  BugReportItem,
  CodeQualityMetrics,
  DashboardData,
  HistoryRecord,
  ImprovementPoint,
  SupportedLanguage,
  UserProfile,
} from '../src/shared/types.ts';
import { computeMostCommonError, selectRecommendedExercises } from '../src/utils/qualityMetrics.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'codemedic.db');
const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    salt TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'user',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS analyses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    language TEXT NOT NULL,
    title TEXT NOT NULL,
    code TEXT NOT NULL,
    fixed_code TEXT,
    bugs_json TEXT NOT NULL,
    quality_json TEXT NOT NULL,
    analysis_source TEXT NOT NULL,
    bugs_count INTEGER NOT NULL DEFAULT 0,
    fixed_count INTEGER NOT NULL DEFAULT 0,
    primary_error_type TEXT NOT NULL DEFAULT 'None',
    verified INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );
`);

export interface DbUserRow {
  id: number;
  name: string;
  email: string;
  password_hash: string;
  salt: string;
  role: 'user' | 'demo';
  created_at: string;
}

export function toUserProfile(row: DbUserRow): UserProfile {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    createdAt: row.created_at,
  };
}

export function findUserByEmail(email: string): DbUserRow | undefined {
  return db
    .prepare('SELECT id, name, email, password_hash, salt, role, created_at FROM users WHERE email = ?')
    .get(email.trim().toLowerCase()) as DbUserRow | undefined;
}

export function findUserById(id: number): DbUserRow | undefined {
  return db
    .prepare('SELECT id, name, email, password_hash, salt, role, created_at FROM users WHERE id = ?')
    .get(id) as DbUserRow | undefined;
}

export function createUser(
  name: string,
  email: string,
  passwordHash: string,
  salt: string,
  role: 'user' | 'demo' = 'user'
): DbUserRow {
  const info = db
    .prepare('INSERT INTO users (name, email, password_hash, salt, role) VALUES (?, ?, ?, ?, ?)')
    .run(name.trim(), email.trim().toLowerCase(), passwordHash, salt, role);
  return findUserById(Number(info.lastInsertRowid))!;
}

export function insertAnalysis(params: {
  userId: number;
  language: SupportedLanguage;
  title: string;
  code: string;
  fixedCode?: string | null;
  bugs: BugReportItem[];
  quality: CodeQualityMetrics;
  analysisSource: AnalysisSource;
  verified?: boolean;
}): number {
  const primaryError = params.bugs[0]?.category ?? 'None';
  const info = db
    .prepare(
      `INSERT INTO analyses (
        user_id, language, title, code, fixed_code, bugs_json, quality_json,
        analysis_source, bugs_count, fixed_count, primary_error_type, verified
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      params.userId,
      params.language,
      params.title,
      params.code,
      params.fixedCode ?? null,
      JSON.stringify(params.bugs),
      JSON.stringify(params.quality),
      params.analysisSource,
      params.bugs.length,
      params.verified ? params.bugs.length : 0,
      primaryError,
      params.verified ? 1 : 0
    );
  return Number(info.lastInsertRowid);
}

export function updateAnalysisFix(params: {
  analysisId: number;
  userId: number;
  fixedCode: string;
  verified: boolean;
  fixedCount: number;
}): boolean {
  const info = db
    .prepare(
      `UPDATE analyses
       SET fixed_code = ?, verified = ?, fixed_count = ?
       WHERE id = ? AND user_id = ?`
    )
    .run(
      params.fixedCode,
      params.verified ? 1 : 0,
      params.verified ? params.fixedCount : 0,
      params.analysisId,
      params.userId
    );
  return info.changes > 0;
}

export function getUserHistory(userId: number): HistoryRecord[] {
  const rows = db
    .prepare(
      `SELECT id, language, title, code, fixed_code, bugs_json, quality_json,
              analysis_source, bugs_count, fixed_count, primary_error_type, verified, created_at
       FROM analyses
       WHERE user_id = ?
       ORDER BY datetime(created_at) DESC, id DESC
       LIMIT 100`
    )
    .all(userId) as Array<Record<string, unknown>>;

  return rows.map((row) => ({
    id: Number(row.id),
    language: row.language as SupportedLanguage,
    title: String(row.title),
    code: String(row.code),
    fixedCode: row.fixed_code ? String(row.fixed_code) : null,
    bugs: JSON.parse(String(row.bugs_json)) as BugReportItem[],
    quality: JSON.parse(String(row.quality_json)) as CodeQualityMetrics,
    analysisSource: row.analysis_source as AnalysisSource,
    bugsCount: Number(row.bugs_count),
    fixedCount: Number(row.fixed_count),
    primaryErrorType: String(row.primary_error_type),
    verified: Boolean(row.verified),
    createdAt: String(row.created_at),
  }));
}

export function deleteHistoryRecord(analysisId: number, userId: number): boolean {
  const info = db
    .prepare('DELETE FROM analyses WHERE id = ? AND user_id = ?')
    .run(analysisId, userId);
  return info.changes > 0;
}

export function getUserDashboardData(userId: number): DashboardData {
  const records = getUserHistory(userId);
  const totalAnalyses = records.length;
  const totalBugsDetected = records.reduce((acc, r) => acc + r.bugsCount, 0);
  const totalBugsFixed = records.reduce((acc, r) => acc + r.fixedCount, 0);
  const mostCommonErrorType = computeMostCommonError(records);
  const averageReadability =
    totalAnalyses > 0
      ? Math.round(records.reduce((acc, r) => acc + (r.quality?.readability ?? 75), 0) / totalAnalyses)
      : 0;

  const categoryCounts = new Map<string, number>();
  for (const r of records) {
    for (const b of r.bugs) {
      const cat = b.category || 'LogicError';
      categoryCounts.set(cat, (categoryCounts.get(cat) ?? 0) + 1);
    }
  }
  const errorBreakdown = Array.from(categoryCounts.entries())
    .map(([category, count]) => ({ category, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  const chronological = [...records].reverse().slice(-8);
  const improvementSeries: ImprovementPoint[] = chronological.map((r, idx) => ({
    label: `Run ${idx + 1}`,
    date: r.createdAt.slice(0, 10),
    bugsCount: r.bugsCount,
    readability: r.quality?.readability ?? 70,
    fixedRate: r.bugsCount > 0 ? Math.round((r.fixedCount / r.bugsCount) * 100) : 100,
  }));

  return {
    totalAnalyses,
    totalBugsDetected,
    totalBugsFixed,
    mostCommonErrorType,
    averageReadability,
    errorBreakdown,
    improvementSeries,
    recentActivity: records.slice(0, 5),
    recommendedExercises: selectRecommendedExercises(mostCommonErrorType),
  };
}

/**
 * Ensures the Demo Developer workspace exists with realistic historical sessions
 * so visitors can explore the Dashboard and Bug History right away.
 */
export function ensureDemoWorkspace(): DbUserRow {
  const demoEmail = 'demo@codemedic.dev';
  let user = findUserByEmail(demoEmail);
  if (!user) {
    // Demo account is only accessible via the explicit POST /api/auth/demo endpoint (not password login)
    const info = db
      .prepare('INSERT INTO users (name, email, password_hash, salt, role) VALUES (?, ?, ?, ?, ?)')
      .run('Aria Patel (Demo)', demoEmail, 'DEMO_ACCOUNT_NO_PASSWORD_LOGIN', 'demo', 'demo');
    user = findUserById(Number(info.lastInsertRowid))!;
  }

  const existing = db
    .prepare('SELECT COUNT(*) as cnt FROM analyses WHERE user_id = ?')
    .get(user.id) as { cnt: number };

  if (existing.cnt === 0) {
    const seedSessions: Array<{
      language: SupportedLanguage;
      title: string;
      code: string;
      fixedCode: string;
      bugs: BugReportItem[];
      quality: CodeQualityMetrics;
      verified: boolean;
      daysAgo: number;
    }> = [
      {
        language: 'python',
        title: 'Grade Average Calculator',
        code: `def calculate_average(scores):\n    total = 0\n    for s in scores:\n        total += s\n    return total / len(scores)\n\nprint(calculate_average([]))`,
        fixedCode: `def calculate_average(scores):\n    if not scores:\n        return 0.0\n    total = sum(scores)\n    return total / len(scores)\n\nprint(calculate_average([]))`,
        bugs: [
          {
            id: 'seed-1',
            title: 'Unhandled empty list causes ZeroDivisionError',
            category: 'ZeroDivisionError',
            severity: 'critical',
            line: 5,
            problematicCode: 'return total / len(scores)',
            explanation: 'When scores is empty, len(scores) is 0 and dividing by zero crashes the function.',
            whyOccurred: 'No guard clause checks whether scores contains elements before dividing.',
            suggestedSolution: 'Return 0.0 early when not scores.',
            source: 'demo',
          },
        ],
        quality: {
          readability: 68,
          maintainability: 70,
          complexityScore: 84,
          cyclomaticComplexity: 2,
          potentialBugsCount: 1,
          unusedVariables: [],
          styleSuggestions: ['Use built-in sum(scores) instead of manual accumulator loop.'],
          maintainabilitySuggestions: ['Add type hints and docstring for public helper.'],
          linesOfCode: 6,
          functionsCount: 1,
        },
        verified: true,
        daysAgo: 6,
      },
      {
        language: 'python',
        title: 'API Payload Parser',
        code: `def extract_tier(payload):\n    user = payload["user"]\n    return user["tier"].upper()\n\nprint(extract_tier({"user": {}}))`,
        fixedCode: `def extract_tier(payload):\n    user = payload.get("user", {})\n    return str(user.get("tier", "free")).upper()\n\nprint(extract_tier({"user": {}}))`,
        bugs: [
          {
            id: 'seed-2',
            title: 'Missing dictionary key raises KeyError',
            category: 'KeyError',
            severity: 'critical',
            line: 3,
            problematicCode: 'return user["tier"].upper()',
            explanation: 'Direct bracket indexing raises KeyError if "tier" is missing from user.',
            whyOccurred: 'Optional JSON keys were accessed without .get() fallback.',
            suggestedSolution: 'Use user.get("tier", "free") before calling .upper().',
            source: 'demo',
          },
        ],
        quality: {
          readability: 72,
          maintainability: 74,
          complexityScore: 88,
          cyclomaticComplexity: 1,
          potentialBugsCount: 1,
          unusedVariables: [],
          styleSuggestions: ['Use .get() with sensible defaults for optional API fields.'],
          maintainabilitySuggestions: ['Validate payload structure at API boundary.'],
          linesOfCode: 4,
          functionsCount: 1,
        },
        verified: true,
        daysAgo: 5,
      },
      {
        language: 'python',
        title: 'Adjacent Pair Scanner',
        code: `def pair_sum(nums):\n    out = []\n    for i in range(len(nums)):\n        out.append(nums[i] + nums[i + 1])\n    return out\n\nprint(pair_sum([3, 6, 9]))`,
        fixedCode: `def pair_sum(nums):\n    out = []\n    for i in range(len(nums) - 1):\n        out.append(nums[i] + nums[i + 1])\n    return out\n\nprint(pair_sum([3, 6, 9]))`,
        bugs: [
          {
            id: 'seed-3',
            title: 'Index lookahead exceeds list bounds',
            category: 'IndexError',
            severity: 'critical',
            line: 4,
            problematicCode: 'out.append(nums[i] + nums[i + 1])',
            explanation: 'On the last iteration, i + 1 equals len(nums) and throws IndexError.',
            whyOccurred: 'Loop runs up to len(nums) while accessing i + 1.',
            suggestedSolution: 'Loop over range(len(nums) - 1).',
            source: 'demo',
          },
        ],
        quality: {
          readability: 76,
          maintainability: 79,
          complexityScore: 82,
          cyclomaticComplexity: 2,
          potentialBugsCount: 1,
          unusedVariables: [],
          styleSuggestions: ['Consider zip(nums, nums[1:]) for cleaner pair iteration.'],
          maintainabilitySuggestions: ['Document expected behavior for lists shorter than 2 items.'],
          linesOfCode: 6,
          functionsCount: 1,
        },
        verified: true,
        daysAgo: 4,
      },
      {
        language: 'javascript',
        title: 'Tag Normalizer Utility',
        code: `function normalizeTags(tags) {\n  return tags.map(t => t.trim().toLowerCase());\n}\nconsole.log(normalizeTags(null));`,
        fixedCode: `function normalizeTags(tags) {\n  if (!Array.isArray(tags)) return [];\n  return tags.map(t => String(t).trim().toLowerCase());\n}\nconsole.log(normalizeTags(null));`,
        bugs: [
          {
            id: 'seed-4',
            title: 'Calling .map() on null input throws TypeError',
            category: 'TypeError',
            severity: 'critical',
            line: 2,
            problematicCode: 'return tags.map(t => t.trim().toLowerCase());',
            explanation: 'If tags is null or undefined, accessing .map throws a TypeError.',
            whyOccurred: 'Input array was not validated before calling array methods.',
            suggestedSolution: 'Guard with Array.isArray(tags) and return [] when invalid.',
            source: 'demo',
          },
        ],
        quality: {
          readability: 81,
          maintainability: 84,
          complexityScore: 90,
          cyclomaticComplexity: 2,
          potentialBugsCount: 1,
          unusedVariables: [],
          styleSuggestions: ['Coerce elements safely with String(t) or filter non-strings.'],
          maintainabilitySuggestions: ['Keep helper pure and side-effect free.'],
          linesOfCode: 4,
          functionsCount: 1,
        },
        verified: true,
        daysAgo: 2,
      },
      {
        language: 'python',
        title: 'Discount Percentage Helper',
        code: `def apply_discount(price, percent):\n    if percent == 0:\n        return price\n    saved = price * (percent / 100)\n    unused_note = "ok"\n    return round(price - saved, 2)\n\nprint(apply_discount(120, 15))`,
        fixedCode: `def apply_discount(price, percent):\n    if percent <= 0:\n        return price\n    saved = price * (percent / 100)\n    return round(price - saved, 2)\n\nprint(apply_discount(120, 15))`,
        bugs: [
          {
            id: 'seed-5',
            title: "Unused variable 'unused_note'",
            category: 'StyleWarning',
            severity: 'suggestion',
            line: 5,
            problematicCode: 'unused_note = "ok"',
            explanation: 'unused_note is assigned but never read.',
            whyOccurred: 'Leftover debugging variable.',
            suggestedSolution: 'Remove unused_note.',
            source: 'demo',
          },
        ],
        quality: {
          readability: 89,
          maintainability: 91,
          complexityScore: 92,
          cyclomaticComplexity: 2,
          potentialBugsCount: 0,
          unusedVariables: ['unused_note'],
          styleSuggestions: ['Remove unused variable unused_note.'],
          maintainabilitySuggestions: ['Validate negative discount inputs with percent <= 0.'],
          linesOfCode: 7,
          functionsCount: 1,
        },
        verified: true,
        daysAgo: 1,
      },
    ];

    const stmt = db.prepare(
      `INSERT INTO analyses (
        user_id, language, title, code, fixed_code, bugs_json, quality_json,
        analysis_source, bugs_count, fixed_count, primary_error_type, verified, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now', ?))`
    );

    for (const s of seedSessions) {
      stmt.run(
        user.id,
        s.language,
        s.title,
        s.code,
        s.fixedCode,
        JSON.stringify(s.bugs),
        JSON.stringify(s.quality),
        'sample-demo',
        s.bugs.length,
        s.verified ? s.bugs.length : 0,
        s.bugs[0]?.category ?? 'None',
        s.verified ? 1 : 0,
        `-${s.daysAgo} days`
      );
    }
  }

  return user;
}
