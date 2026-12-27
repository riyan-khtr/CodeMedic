export type SupportedLanguage = 'python' | 'javascript' | 'typescript' | 'java' | 'cpp';

export type BugSeverity = 'critical' | 'warning' | 'suggestion';

export type AnalysisSource = 'ai-and-ast' | 'ast-only' | 'sample-demo';

export interface BugReportItem {
  id: string;
  title: string;
  category: string;
  severity: BugSeverity;
  line: number;
  column?: number;
  problematicCode: string;
  explanation: string;
  whyOccurred: string;
  suggestedSolution: string;
  source: 'ast' | 'ai' | 'demo';
}

export interface CodeQualityMetrics {
  readability: number;
  maintainability: number;
  complexityScore: number;
  cyclomaticComplexity: number;
  potentialBugsCount: number;
  unusedVariables: string[];
  styleSuggestions: string[];
  maintainabilitySuggestions: string[];
  linesOfCode: number;
  functionsCount: number;
}

export interface AnalysisResponse {
  analysisId?: number;
  language: SupportedLanguage;
  totalBugs: number;
  bugs: BugReportItem[];
  quality: CodeQualityMetrics;
  summary: string;
  analysisSource: AnalysisSource;
  aiAvailable: boolean;
  aiError?: string;
}

export interface VerificationCheck {
  name: string;
  passed: boolean;
  details: string;
}

export interface AutoFixResponse {
  fixedCode: string;
  changesSummary: string[];
  explanation: string;
  verified: boolean;
  verificationChecks: VerificationCheck[];
  aiAvailable: boolean;
  aiError?: string;
}

export interface TeachMeResponse {
  conceptTitle: string;
  conceptExplanation: string;
  hint: string;
  guidingQuestion: string;
  targetLine: number;
  aiAvailable: boolean;
  aiError?: string;
}

export interface TeachMeAttemptResponse {
  passed: boolean;
  feedback: string;
  remainingIssues: number;
  verificationDetails: string;
}

export interface SandboxRunResult {
  success: boolean;
  stdout: string;
  stderr: string;
  exitCode: number | null;
  executionTimeMs: number;
  timedOut: boolean;
  sandboxSupported: boolean;
  errorType?: string;
  errorLine?: number;
}

export interface UserProfile {
  id: number;
  name: string;
  email: string;
  role: 'user' | 'demo';
  createdAt: string;
}

export interface HistoryRecord {
  id: number;
  language: SupportedLanguage;
  title: string;
  code: string;
  fixedCode: string | null;
  bugs: BugReportItem[];
  quality: CodeQualityMetrics;
  analysisSource: AnalysisSource;
  bugsCount: number;
  fixedCount: number;
  primaryErrorType: string;
  verified: boolean;
  createdAt: string;
}

export interface ImprovementPoint {
  label: string;
  date: string;
  bugsCount: number;
  readability: number;
  fixedRate: number;
}

export interface RecommendedExercise {
  id: string;
  title: string;
  targetErrorType: string;
  difficulty: 'Beginner' | 'Intermediate';
  language: SupportedLanguage;
  description: string;
  starterCode: string;
}

export interface DashboardData {
  totalAnalyses: number;
  totalBugsDetected: number;
  totalBugsFixed: number;
  mostCommonErrorType: string;
  averageReadability: number;
  errorBreakdown: Array<{ category: string; count: number }>;
  improvementSeries: ImprovementPoint[];
  recentActivity: HistoryRecord[];
  recommendedExercises: RecommendedExercise[];
}
