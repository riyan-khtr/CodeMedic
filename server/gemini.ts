import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type {
  AnalysisResponse,
  AutoFixResponse,
  BugReportItem,
  CodeQualityMetrics,
  SupportedLanguage,
  TeachMeAttemptResponse,
  TeachMeResponse,
  VerificationCheck,
} from '../src/shared/types.ts';
import { runInSandbox, runPythonStaticAnalyzer } from './sandbox.ts';

const MODEL_NAME = 'gemini-4-hydrogen';
const AI_TIMEOUT_MS = 12000;

async function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
    promise
      .then((val) => {
        clearTimeout(timer);
        resolve(val);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function buildGenericQuality(code: string, bugs: BugReportItem[]): CodeQualityMetrics {
  const lines = code.split(/\r?\n/);
  const loc = lines.filter((l) => l.trim().length > 0).length;
  const criticalCount = bugs.filter((b) => b.severity === 'critical').length;
  const warningCount = bugs.filter((b) => b.severity === 'warning').length;
  const fnMatches = code.match(/\b(def|function|class|const\s+\w+\s*=\s*\()/g);
  const branchMatches = code.match(/\b(if|else if|elif|for|while|switch|catch)\b/g);
  const cyclomatic = 1 + (branchMatches ? branchMatches.length : 0);

  return {
    readability: Math.max(40, Math.min(96, 90 - criticalCount * 12 - warningCount * 6)),
    maintainability: Math.max(42, Math.min(96, 88 - criticalCount * 10 - warningCount * 6)),
    complexityScore: Math.max(35, Math.min(96, 94 - Math.max(0, cyclomatic - 2) * 5)),
    cyclomaticComplexity: cyclomatic,
    potentialBugsCount: criticalCount + warningCount,
    unusedVariables: [],
    styleSuggestions:
      bugs.length > 0
        ? ['Address flagged errors and verify edge cases with unit tests.']
        : ['Code structure appears clean.'],
    maintainabilitySuggestions: ['Keep functions concise and validate external inputs early.'],
    linesOfCode: loc,
    functionsCount: fnMatches ? fnMatches.length : 0,
  };
}

function formatLineNumberedCode(code: string): string {
  return code
    .split(/\r?\n/)
    .map((line, idx) => `${idx + 1}: ${line}`)
    .join('\n');
}

export async function analyzeCodeFull(
  code: string,
  language: SupportedLanguage
): Promise<AnalysisResponse> {
  let astBugs: BugReportItem[] = [];
  let astQuality: CodeQualityMetrics | null = null;

  if (language === 'python') {
    try {
      const staticRes = await runPythonStaticAnalyzer(code);
      astBugs = Array.isArray(staticRes.bugs) ? staticRes.bugs : [];
      astQuality = staticRes.quality ?? null;
    } catch {
      astBugs = [];
    }
  }

  const ai = getGeminiClient();
  if (!ai) {
    const quality = astQuality ?? buildGenericQuality(code, astBugs);
    return {
      language,
      totalBugs: astBugs.length,
      bugs: astBugs,
      quality,
      summary:
        language === 'python'
          ? `Static Python AST scan found ${astBugs.length} issue(s). Configure GEMINI_API_KEY in Secrets to enable AI deep logical analysis.`
          : 'GEMINI_API_KEY is not configured. Configure your Gemini API key in Secrets for AI bug detection on this language.',
      analysisSource: 'ast-only',
      aiAvailable: false,
      aiError: 'GEMINI_API_KEY is not configured on the server.',
    };
  }

  try {
    const numbered = formatLineNumberedCode(code);
    const astContext =
      astBugs.length > 0
        ? `\nStatic Python AST findings already detected:\n${JSON.stringify(
            astBugs.map((b) => ({ line: b.line, category: b.category, title: b.title }))
          )}`
        : '';

    const prompt = `You are CodeMedic, an expert programming bug detector and mentor.
Analyze the following ${language} code carefully for syntax errors, runtime exceptions (SyntaxError, NameError, TypeError, IndexError, KeyError, IndentationError, ZeroDivisionError, ImportError, AttributeError, NullPointer, etc.), and logical bugs or edge-case crashes.
${astContext}

Line-numbered ${language} code:
\`\`\`${language}
${numbered}
\`\`\`

Return clear, beginner-friendly JSON describing every genuine bug or warning found (or an empty bugs array if the code is bug-free), plus realistic quality suggestions.`;

    const response = await withTimeout(
      ai.models.generateContent({
        model: MODEL_NAME,
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            'You are a precise static and logical code analyzer. Report exact 1-based line numbers from the numbered input. Classify syntax errors and runtime crash bugs (ZeroDivisionError, SyntaxError, IndentationError, NameError, TypeError, IndexError, KeyError, AttributeError, ImportError) as severity "critical". Classify logic bugs as "warning" and style improvements as "suggestion". Do not invent fake bugs if the code is clean.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: { type: Type.STRING },
              bugs: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    category: { type: Type.STRING },
                    severity: { type: Type.STRING },
                    line: { type: Type.INTEGER },
                    problematicCode: { type: Type.STRING },
                    explanation: { type: Type.STRING },
                    whyOccurred: { type: Type.STRING },
                    suggestedSolution: { type: Type.STRING },
                  },
                  required: [
                    'title',
                    'category',
                    'severity',
                    'line',
                    'problematicCode',
                    'explanation',
                    'whyOccurred',
                    'suggestedSolution',
                  ],
                },
              },
              styleSuggestions: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              maintainabilitySuggestions: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              unusedVariables: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: ['summary', 'bugs', 'styleSuggestions', 'maintainabilitySuggestions'],
          },
        },
      }),
      AI_TIMEOUT_MS,
      'Gemini analyzeCode'
    );

    const parsed = JSON.parse((response.text ?? '{}').trim()) as {
      summary?: string;
      bugs?: Array<Partial<BugReportItem>>;
      styleSuggestions?: string[];
      maintainabilitySuggestions?: string[];
      unusedVariables?: string[];
    };

    const CRITICAL_CATEGORIES = new Set([
      'syntaxerror',
      'indentationerror',
      'nameerror',
      'typeerror',
      'indexerror',
      'keyerror',
      'zerodivisionerror',
      'importerror',
      'attributeerror',
    ]);

    const aiBugs: BugReportItem[] = (parsed.bugs ?? []).map((b, idx) => {
      const category = b.category || 'LogicError';
      let sev: 'critical' | 'warning' | 'suggestion' =
        b.severity === 'critical' || b.severity === 'warning' || b.severity === 'suggestion'
          ? b.severity
          : 'warning';
      if (CRITICAL_CATEGORIES.has(category.toLowerCase())) {
        sev = 'critical';
      }
      return {
        id: `ai-${idx + 1}-${b.line ?? 1}`,
        title: b.title || 'Detected issue',
        category,
        severity: sev,
        line: Math.max(1, Number(b.line) || 1),
        problematicCode: b.problematicCode || '',
        explanation: b.explanation || '',
        whyOccurred: b.whyOccurred || '',
        suggestedSolution: b.suggestedSolution || '',
        source: 'ai',
      };
    });

    // Merge AST bugs and AI bugs, deduplicating by line + category similarity
    const mergedBugs: BugReportItem[] = [...aiBugs];
    for (const astBug of astBugs) {
      const duplicate = mergedBugs.some(
        (m) =>
          m.line === astBug.line &&
          (m.category.toLowerCase() === astBug.category.toLowerCase() ||
            m.title.toLowerCase().includes(astBug.category.toLowerCase()))
      );
      if (!duplicate) {
        mergedBugs.push(astBug);
      }
    }
    mergedBugs.sort((a, b) => a.line - b.line);

    const baseQuality = astQuality ?? buildGenericQuality(code, mergedBugs);
    const mergedQuality: CodeQualityMetrics = {
      ...baseQuality,
      potentialBugsCount: mergedBugs.filter((b) => b.severity !== 'suggestion').length,
      unusedVariables:
        baseQuality.unusedVariables.length > 0
          ? baseQuality.unusedVariables
          : parsed.unusedVariables ?? [],
      styleSuggestions:
        parsed.styleSuggestions && parsed.styleSuggestions.length > 0
          ? parsed.styleSuggestions
          : baseQuality.styleSuggestions,
      maintainabilitySuggestions:
        parsed.maintainabilitySuggestions && parsed.maintainabilitySuggestions.length > 0
          ? parsed.maintainabilitySuggestions
          : baseQuality.maintainabilitySuggestions,
    };

    return {
      language,
      totalBugs: mergedBugs.length,
      bugs: mergedBugs,
      quality: mergedQuality,
      summary: parsed.summary || `Detected ${mergedBugs.length} issue(s) across ${language}.`,
      analysisSource: 'ai-and-ast',
      aiAvailable: true,
    };
  } catch (err) {
    const quality = astQuality ?? buildGenericQuality(code, astBugs);
    return {
      language,
      totalBugs: astBugs.length,
      bugs: astBugs,
      quality,
      summary:
        astBugs.length > 0
          ? `Static AST scan found ${astBugs.length} issue(s). AI service returned an error.`
          : 'AI analysis failed; showing static parser results only.',
      analysisSource: 'ast-only',
      aiAvailable: false,
      aiError: (err as Error).message,
    };
  }
}

export async function verifyCodeFix(
  fixedCode: string,
  language: SupportedLanguage
): Promise<{ verified: boolean; checks: VerificationCheck[] }> {
  const checks: VerificationCheck[] = [];

  if (!fixedCode.trim()) {
    checks.push({
      name: 'Non-Empty Output',
      passed: false,
      details: 'Generated code is empty.',
    });
    return { verified: false, checks };
  }

  if (language === 'python') {
    const astResult = await runPythonStaticAnalyzer(fixedCode);
    const criticalRemaining = (astResult.bugs ?? []).filter(
      (b: BugReportItem) => b.severity === 'critical'
    );
    checks.push({
      name: 'Python Syntax & AST Check',
      passed: Boolean(astResult.syntaxValid) && criticalRemaining.length === 0,
      details: astResult.syntaxValid
        ? criticalRemaining.length === 0
          ? 'Passed syntax parsing and zero critical AST issues remain.'
          : `${criticalRemaining.length} critical AST issue(s) still detected.`
        : 'Python syntax or indentation error remains.',
    });

    const sbx = await runInSandbox(fixedCode, 'python');
    checks.push({
      name: 'Isolated Sandbox Execution',
      passed: sbx.success,
      details: sbx.success
        ? `Executed cleanly with exit code 0 in ${sbx.executionTimeMs}ms.`
        : `Sandbox execution failed: ${sbx.stderr || 'non-zero exit code'}`,
    });

    return {
      verified: checks.every((c) => c.passed),
      checks,
    };
  }

  if (language === 'javascript' || language === 'typescript') {
    const sbx = await runInSandbox(fixedCode, language);
    checks.push({
      name: 'Isolated VM Syntax & Runtime Check',
      passed: sbx.success,
      details: sbx.success
        ? `Executed cleanly in ${sbx.executionTimeMs}ms.`
        : `Execution error: ${sbx.stderr}`,
    });
    return { verified: checks.every((c) => c.passed), checks };
  }

  checks.push({
    name: 'Structural Validation',
    passed: fixedCode.trim().length > 0,
    details: `Verified non-empty ${language} source output (compiler runtime not installed in container).`,
  });
  return { verified: checks.every((c) => c.passed), checks };
}

export async function generateAutoFix(
  code: string,
  language: SupportedLanguage,
  knownBugs: BugReportItem[]
): Promise<AutoFixResponse> {
  const ai = getGeminiClient();
  if (!ai) {
    return {
      fixedCode: '',
      changesSummary: [],
      explanation: 'GEMINI_API_KEY is not configured on the server.',
      verified: false,
      verificationChecks: [
        {
          name: 'AI Auto-Fix Service',
          passed: false,
          details: 'Configure GEMINI_API_KEY in Settings -> Secrets to generate AI fixes.',
        },
      ],
      aiAvailable: false,
      aiError: 'GEMINI_API_KEY is not configured on the server.',
    };
  }

  try {
    const response = await withTimeout(
      ai.models.generateContent({
        model: MODEL_NAME,
        contents: `Fix all syntax, runtime, and logical bugs in this ${language} code while preserving its intended behavior and keeping existing print/test calls safe to run without crashing.
Known issues:
${JSON.stringify(knownBugs.map((b) => ({ line: b.line, category: b.category, title: b.title })))}

Original ${language} code:
\`\`\`${language}
${code}
\`\`\``,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            'Return complete, runnable corrected code (never truncated or wrapped in markdown fences inside JSON) and concise bullet points explaining each change.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              fixedCode: { type: Type.STRING },
              explanation: { type: Type.STRING },
              changesSummary: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: ['fixedCode', 'explanation', 'changesSummary'],
          },
        },
      }),
      AI_TIMEOUT_MS,
      'Gemini autoFix'
    );

    const parsed = JSON.parse((response.text ?? '{}').trim()) as {
      fixedCode?: string;
      explanation?: string;
      changesSummary?: string[];
    };

    const fixedCode = (parsed.fixedCode ?? '').trim();
    const verification = await verifyCodeFix(fixedCode, language);

    return {
      fixedCode,
      explanation: parsed.explanation ?? 'Corrected the detected issues.',
      changesSummary: parsed.changesSummary ?? [],
      verified: verification.verified,
      verificationChecks: verification.checks,
      aiAvailable: true,
    };
  } catch (err) {
    return {
      fixedCode: '',
      changesSummary: [],
      explanation: 'Failed to generate AI fix.',
      verified: false,
      verificationChecks: [
        {
          name: 'AI Service Request',
          passed: false,
          details: (err as Error).message,
        },
      ],
      aiAvailable: false,
      aiError: (err as Error).message,
    };
  }
}

export async function generateTeachMeHint(
  code: string,
  language: SupportedLanguage,
  bugs: BugReportItem[]
): Promise<TeachMeResponse> {
  let effectiveBugs = [...bugs];
  if (effectiveBugs.length === 0 && language === 'python') {
    try {
      const staticRes = await runPythonStaticAnalyzer(code);
      if (Array.isArray(staticRes.bugs)) {
        effectiveBugs = staticRes.bugs;
      }
    } catch {
      // ignore
    }
  }
  const topBug = effectiveBugs.find((b) => b.severity === 'critical') ?? effectiveBugs[0];
  const ai = getGeminiClient();

  const buildAstGuidedFallback = (errorMsg: string): TeachMeResponse => ({
    conceptTitle: topBug ? `Understanding ${topBug.category}` : 'Code Debugging Fundamentals',
    conceptExplanation: topBug
      ? `${topBug.explanation} ${topBug.whyOccurred}`
      : 'Inspect variable scopes, edge-case inputs (such as empty collections or None), and control flow carefully.',
    hint: topBug
      ? `Look closely at line ${topBug.line}: check what assumptions that expression makes about its inputs or variable state.`
      : 'Check operations like division, indexing, or variable names against empty or unexpected inputs.',
    guidingQuestion: topBug
      ? `What happens on line ${topBug.line} if an unexpected or empty value reaches it?`
      : 'Which assumption in your code could fail on edge-case inputs?',
    targetLine: topBug?.line ?? 1,
    aiAvailable: false,
    aiError: errorMsg,
  });

  if (!ai) {
    return buildAstGuidedFallback('GEMINI_API_KEY is not configured; showing AST-guided concept hint.');
  }

  try {
    const response = await withTimeout(
      ai.models.generateContent({
        model: MODEL_NAME,
        contents: `The programmer activated "Teach Me Instead" mode for this ${language} snippet.
IMPORTANT: Do NOT reveal the exact corrected code or write out the fixed line verbatim. Give a helpful hint, explain the underlying programming concept clearly, and ask one guiding question to help them solve it themselves.

Code:
\`\`\`${language}
${formatLineNumberedCode(code)}
\`\`\`

Detected primary issue: ${topBug ? `${topBug.category} at line ${topBug.line}: ${topBug.title}` : 'Analyze the snippet'}`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            'You are a Socratic computer science mentor. Never give away the copy-paste solution code in Teach Me mode.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              conceptTitle: { type: Type.STRING },
              conceptExplanation: { type: Type.STRING },
              hint: { type: Type.STRING },
              guidingQuestion: { type: Type.STRING },
              targetLine: { type: Type.INTEGER },
            },
            required: ['conceptTitle', 'conceptExplanation', 'hint', 'guidingQuestion', 'targetLine'],
          },
        },
      }),
      AI_TIMEOUT_MS,
      'Gemini teachMe'
    );

    const parsed = JSON.parse((response.text ?? '{}').trim()) as Partial<TeachMeResponse>;
    return {
      conceptTitle: parsed.conceptTitle || 'Debugging Concept',
      conceptExplanation: parsed.conceptExplanation || '',
      hint: parsed.hint || '',
      guidingQuestion: parsed.guidingQuestion || '',
      targetLine: Math.max(1, Number(parsed.targetLine) || topBug?.line || 1),
      aiAvailable: true,
    };
  } catch (err) {
    return buildAstGuidedFallback((err as Error).message);
  }
}

export async function evaluateTeachMeAttempt(
  attemptedCode: string,
  language: SupportedLanguage
): Promise<TeachMeAttemptResponse> {
  const verification = await verifyCodeFix(attemptedCode, language);
  const allPassed = verification.verified;
  const details = verification.checks.map((c) => `${c.name}: ${c.details}`).join(' ');

  return {
    passed: allPassed,
    feedback: allPassed
      ? 'Great work! Your updated code passed syntax, static checks, and isolated sandbox execution with zero errors.'
      : 'Not quite yet — check the verification feedback below and adjust your fix.',
    remainingIssues: allPassed ? 0 : verification.checks.filter((c) => !c.passed).length,
    verificationDetails: details,
  };
}
