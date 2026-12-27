import Editor, { type OnMount } from '@monaco-editor/react';
import {
  AlertCircle,
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  ClipboardPaste,
  FileCode2,
  GraduationCap,
  Info,
  Loader2,
  Play,
  SearchCode,
  Sparkles,
  Terminal,
  Trash2,
  Upload,
  Wrench,
} from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { CODE_SAMPLES, SAMPLE_DEMO_ANALYSIS, SAMPLE_DEMO_AUTOFIX } from '../data/samples';
import type {
  AnalysisResponse,
  AutoFixResponse,
  BugReportItem,
  BugSeverity,
  SandboxRunResult,
  SupportedLanguage,
  TeachMeAttemptResponse,
  TeachMeResponse,
} from '../shared/types';
import { countBySeverity } from '../utils/qualityMetrics';
import { AutoFixDiffPanel } from './AutoFixDiffPanel';
import { QualityPanel } from './QualityPanel';
import { TeachMePanel } from './TeachMePanel';

interface DebuggerWorkspaceProps {
  code: string;
  language: SupportedLanguage;
  title: string;
  authToken: string | null;
  initialAnalysis?: AnalysisResponse | null;
  onCodeChange: (code: string) => void;
  onLanguageChange: (lang: SupportedLanguage) => void;
  onTitleChange: (title: string) => void;
}

type InspectorTab = 'bugs' | 'autofix' | 'teach' | 'quality';

const MONACO_LANG_MAP: Record<SupportedLanguage, string> = {
  python: 'python',
  javascript: 'javascript',
  typescript: 'typescript',
  java: 'java',
  cpp: 'cpp',
};

function SeverityBadge({ severity }: { severity: BugSeverity }) {
  if (severity === 'critical') {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-700 dark:text-red-300">
        <AlertOctagon className="h-3.5 w-3.5 text-red-600 dark:text-red-400" />
        Critical
      </span>
    );
  }
  if (severity === 'warning') {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
        <AlertTriangle className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
        Warning
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 dark:text-blue-300">
      <Info className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
      Suggestion
    </span>
  );
}

export function DebuggerWorkspace({
  code,
  language,
  title,
  authToken,
  initialAnalysis,
  onCodeChange,
  onLanguageChange,
  onTitleChange,
}: DebuggerWorkspaceProps) {
  const [activeTab, setActiveTab] = useState<InspectorTab>('bugs');
  const [teachMode, setTeachMode] = useState(false);
  const [analysis, setAnalysis] = useState<AnalysisResponse | null>(initialAnalysis ?? null);
  const [autoFix, setAutoFix] = useState<AutoFixResponse | null>(null);
  const [teachData, setTeachData] = useState<TeachMeResponse | null>(null);
  const [attemptResult, setAttemptResult] = useState<TeachMeAttemptResponse | null>(null);
  const [sandboxResult, setSandboxResult] = useState<SandboxRunResult | null>(null);

  const [analyzing, setAnalyzing] = useState(false);
  const [fixing, setFixing] = useState(false);
  const [teaching, setTeaching] = useState(false);
  const [verifyingAttempt, setVerifyingAttempt] = useState(false);
  const [running, setRunning] = useState(false);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [monacoReady, setMonacoReady] = useState(false);

  const editorRef = useRef<any>(null);
  const monacoRef = useRef<any>(null);
  const decorationsRef = useRef<string[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (initialAnalysis) {
      setAnalysis(initialAnalysis);
    }
  }, [initialAnalysis]);

  useEffect(() => {
    const editor = editorRef.current;
    const monaco = monacoRef.current;
    if (!editor || !monaco) return;

    const bugs = analysis?.bugs ?? [];
    const newDecorations = bugs.map((b) => ({
      range: new monaco.Range(Math.max(1, b.line), 1, Math.max(1, b.line), 1),
      options: {
        isWholeLine: true,
        className:
          b.severity === 'critical'
            ? 'cm-line-critical'
            : b.severity === 'warning'
              ? 'cm-line-warning'
              : 'cm-line-suggestion',
        linesDecorationsClassName:
          b.severity === 'critical'
            ? 'cm-gutter-critical'
            : b.severity === 'warning'
              ? 'cm-gutter-warning'
              : 'cm-gutter-suggestion',
        hoverMessage: { value: `**${b.category}**: ${b.title}` },
      },
    }));

    decorationsRef.current = editor.deltaDecorations(decorationsRef.current, newDecorations);
  }, [analysis, monacoReady]);

  const handleEditorMount: OnMount = (editor, monaco) => {
    editorRef.current = editor;
    monacoRef.current = monaco;
    monaco.editor.defineTheme('codemedic-navy', {
      base: 'vs-dark',
      inherit: true,
      rules: [],
      colors: {
        'editor.background': '#070B16',
        'editorLineNumber.foreground': '#475569',
        'editorLineNumber.activeForeground': '#2DD4BF',
        'editor.lineHighlightBackground': '#111A33',
      },
    });
    monaco.editor.setTheme('codemedic-navy');
    setMonacoReady(true);
  };

  const jumpToLine = (line: number) => {
    const editor = editorRef.current;
    if (!editor) return;
    const target = Math.max(1, line);
    editor.revealLineInCenter(target);
    editor.setPosition({ lineNumber: target, column: 1 });
    editor.focus();
  };

  const buildHeaders = () => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (authToken) {
      headers.Authorization = `Bearer ${authToken}`;
    }
    return headers;
  };

  const handleAnalyze = async () => {
    setErrorBanner(null);
    setActionMessage(null);
    if (!code.trim()) {
      setErrorBanner('Please write or paste some code before running analysis.');
      return;
    }

    setAnalyzing(true);
    setAutoFix(null);
    setAttemptResult(null);

    try {
      const res = await fetch('/api/analyze', {
        method: 'POST',
        headers: buildHeaders(),
        body: JSON.stringify({ code, language, title }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorBanner(data.error || 'Analysis failed.');
        return;
      }
      setAnalysis(data);
      if (teachMode) {
        await fetchTeachMeHint(data.bugs ?? []);
        setActiveTab('teach');
      } else {
        setActiveTab('bugs');
      }
    } catch {
      setErrorBanner('Could not connect to the CodeMedic analysis server.');
    } finally {
      setAnalyzing(false);
    }
  };

  const fetchTeachMeHint = async (knownBugs: BugReportItem[]) => {
    setTeaching(true);
    setAttemptResult(null);
    try {
      const res = await fetch('/api/teach-me', {
        method: 'POST',
        headers: buildHeaders(),
        body: JSON.stringify({ code, language, bugs: knownBugs }),
      });
      const data = await res.json();
      if (res.ok) {
        setTeachData(data);
      }
    } catch {
      // ignore offline error
    } finally {
      setTeaching(false);
    }
  };

  const handleToggleTeachMode = async () => {
    const next = !teachMode;
    setTeachMode(next);
    if (next) {
      setActiveTab('teach');
      if (code.trim()) {
        await fetchTeachMeHint(analysis?.bugs ?? []);
      }
    } else {
      setActiveTab('bugs');
    }
  };

  const handleFixMyCode = async () => {
    setErrorBanner(null);
    setActionMessage(null);
    if (!code.trim()) {
      setErrorBanner('Please enter code to fix.');
      return;
    }

    setTeachMode(false);
    setActiveTab('autofix');
    setFixing(true);
    try {
      const res = await fetch('/api/autofix', {
        method: 'POST',
        headers: buildHeaders(),
        body: JSON.stringify({
          code,
          language,
          bugs: analysis?.bugs ?? [],
          analysisId: analysis?.analysisId,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorBanner(data.error || 'Auto-fix request failed.');
        return;
      }
      setAutoFix(data);
    } catch {
      setErrorBanner('Could not connect to Auto-Fix service.');
    } finally {
      setFixing(false);
    }
  };

  const handleRunCode = async () => {
    setErrorBanner(null);
    if (!code.trim()) {
      setErrorBanner('Please enter code to run in the sandbox.');
      return;
    }
    setRunning(true);
    try {
      const res = await fetch('/api/run', {
        method: 'POST',
        headers: buildHeaders(),
        body: JSON.stringify({ code, language }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorBanner(data.error || 'Sandbox run failed.');
        return;
      }
      setSandboxResult(data);
    } catch {
      setErrorBanner('Could not reach isolated execution sandbox.');
    } finally {
      setRunning(false);
    }
  };

  const handleVerifyTeachAttempt = async () => {
    setVerifyingAttempt(true);
    try {
      const res = await fetch('/api/teach-me/verify', {
        method: 'POST',
        headers: buildHeaders(),
        body: JSON.stringify({ code, language }),
      });
      const data = await res.json();
      if (res.ok) {
        setAttemptResult(data);
      }
    } catch {
      setErrorBanner('Could not verify your attempt.');
    } finally {
      setVerifyingAttempt(false);
    }
  };

  const handlePasteCode = async () => {
    setErrorBanner(null);
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        onCodeChange(text);
        setActionMessage('Pasted code from clipboard.');
      } else {
        setActionMessage('Clipboard is empty.');
      }
    } catch {
      setActionMessage('Browser clipboard permission blocked — use Ctrl+V / Cmd+V directly inside the editor.');
    }
  };

  const handleClearCode = () => {
    onCodeChange('');
    setAnalysis(null);
    setAutoFix(null);
    setTeachData(null);
    setAttemptResult(null);
    setSandboxResult(null);
    setErrorBanner(null);
    setActionMessage('Cleared editor.');
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 100 * 1024) {
      setErrorBanner('Uploaded file is too large (max 100KB).');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result ?? '');
      onCodeChange(content);
      onTitleChange(file.name);
      const ext = file.name.split('.').pop()?.toLowerCase();
      if (ext === 'py') onLanguageChange('python');
      else if (ext === 'js') onLanguageChange('javascript');
      else if (ext === 'ts') onLanguageChange('typescript');
      else if (ext === 'java') onLanguageChange('java');
      else if (ext === 'cpp' || ext === 'cc' || ext === 'cxx') onLanguageChange('cpp');
      setActionMessage(`Loaded ${file.name}`);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleLoadSample = (sampleId: string) => {
    const found = CODE_SAMPLES.find((s) => s.id === sampleId);
    if (!found) return;
    onLanguageChange(found.language);
    onCodeChange(found.code);
    onTitleChange(found.label);
    setAnalysis(null);
    setAutoFix(null);
    setTeachData(null);
    setAttemptResult(null);
    setSandboxResult(null);
    setErrorBanner(null);
    setActionMessage(`Loaded sample: ${found.label}`);
  };

  const handleLoadDemoReport = () => {
    const firstSample = CODE_SAMPLES[0];
    onLanguageChange(firstSample.language);
    onCodeChange(firstSample.code);
    onTitleChange(firstSample.label);
    setAnalysis(SAMPLE_DEMO_ANALYSIS);
    setAutoFix(SAMPLE_DEMO_AUTOFIX);
    setErrorBanner(null);
    setActiveTab('bugs');
    setActionMessage('Loaded clearly labeled offline Sample Demo report.');
  };

  const severityCounts = analysis
    ? countBySeverity(analysis.bugs)
    : { critical: 0, warning: 0, suggestion: 0 };

  return (
    <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6">
      {/* Workspace Header & Sample Selector */}
      <div className="mb-5 flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Code Debugger Workspace
          </h1>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            Write or paste code, detect errors with Python AST + AI, verify auto-fixes in a sandbox, or practice with Teach Me Mode.
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2.5 sm:flex-nowrap">
          <label htmlFor="sample-preset-select" className="text-xs font-medium text-slate-600 dark:text-slate-400 whitespace-nowrap">
            Load Sample:
          </label>
          <select
            id="sample-preset-select"
            defaultValue=""
            onChange={(e) => {
              if (e.target.value) handleLoadSample(e.target.value);
            }}
            className="rounded-lg border border-slate-300 dark:border-slate-700/80 bg-white dark:bg-[#0D1326] px-3 py-2 text-xs text-slate-800 dark:text-slate-200 focus:border-teal-500 dark:focus:border-cyan-500 focus:outline-none"
          >
            <option value="" disabled>
              Choose buggy snippet...
            </option>
            {CODE_SAMPLES.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleLoadDemoReport}
            className="rounded-lg border border-slate-300 dark:border-slate-700/80 bg-white dark:bg-[#0D1326] px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:border-slate-400 dark:hover:border-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap"
          >
            Load Sample Demo Report
          </button>
        </div>
      </div>

      {errorBanner && (
        <div
          role="alert"
          className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-500/10 px-4 py-3 text-xs text-red-800 dark:text-red-200"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
            <span>{errorBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorBanner(null)}
            className="text-red-700 dark:text-red-300 hover:underline font-semibold"
          >
            Dismiss
          </button>
        </div>
      )}

      {actionMessage && (
        <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-teal-300 dark:border-cyan-500/30 bg-teal-50 dark:bg-cyan-500/10 px-4 py-2.5 text-xs text-teal-900 dark:text-cyan-200">
          <span>{actionMessage}</span>
          <button
            type="button"
            onClick={() => setActionMessage(null)}
            className="text-teal-700 dark:text-cyan-300 hover:underline font-semibold"
          >
            Close
          </button>
        </div>
      )}

      {/* Split Workspace Grid */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* LEFT PANEL: Code Editor + Sandbox Console (Crisp Dark Editor Island) */}
        <section
          aria-label="Code Editor"
          className="xl:col-span-6 flex flex-col rounded-2xl border border-slate-300 dark:border-slate-800/90 bg-[#0B1122] shadow-sm overflow-hidden"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 bg-[#0F172E] px-4 py-3">
            <div className="flex items-center gap-2.5">
              <FileCode2 className="h-4 w-4 text-teal-400 dark:text-cyan-400 shrink-0" />
              <label htmlFor="language-select" className="sr-only">
                Programming Language
              </label>
              <select
                id="language-select"
                value={language}
                onChange={(e) => onLanguageChange(e.target.value as SupportedLanguage)}
                className="rounded-lg border border-slate-700 bg-[#060913] px-2.5 py-1.5 text-xs font-medium text-slate-100 focus:border-teal-500 dark:focus:border-cyan-500 focus:outline-none"
              >
                <option value="python">Python (Default)</option>
                <option value="javascript">JavaScript</option>
                <option value="typescript">TypeScript</option>
                <option value="java">Java</option>
                <option value="cpp">C++</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={handlePasteCode}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-[#080D1B] px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:border-slate-500 hover:text-white transition-colors whitespace-nowrap"
              >
                <ClipboardPaste className="h-3.5 w-3.5" />
                Paste Code
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-[#080D1B] px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:border-slate-500 hover:text-white transition-colors whitespace-nowrap"
              >
                <Upload className="h-3.5 w-3.5" />
                Upload Code File
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".py,.js,.ts,.java,.cpp,.cc,.txt"
                onChange={handleFileUpload}
                className="hidden"
                aria-label="Upload code file"
              />
              <button
                type="button"
                onClick={handleClearCode}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-[#080D1B] px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:border-red-500/50 hover:text-red-300 transition-colors whitespace-nowrap"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Clear Code
              </button>
            </div>
          </div>

          <div className="relative h-[430px] w-full bg-[#070B16]" data-testid="monaco-container">
            <Editor
              height="430px"
              language={MONACO_LANG_MAP[language]}
              value={code}
              onChange={(val) => onCodeChange(val ?? '')}
              onMount={handleEditorMount}
              theme="vs-dark"
              loading={
                <div className="flex h-full flex-col p-4">
                  <textarea
                    aria-label="Code editor fallback"
                    value={code}
                    onChange={(e) => onCodeChange(e.target.value)}
                    className="h-full w-full resize-none bg-[#070B16] font-mono text-xs text-slate-200 focus:outline-none"
                  />
                </div>
              }
              options={{
                minimap: { enabled: false },
                fontSize: 13,
                fontFamily: 'JetBrains Mono, monospace',
                lineNumbers: 'on',
                scrollBeyondLastLine: false,
                automaticLayout: true,
                padding: { top: 14, bottom: 14 },
                tabSize: 4,
                insertSpaces: true,
              }}
            />
          </div>

          {/* Primary Action Bar below Editor */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/80 bg-[#0F172E] px-4 py-3">
            <button
              type="button"
              onClick={handleRunCode}
              disabled={running}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-[#080D1B] px-4 py-2 text-xs font-semibold text-slate-200 hover:border-teal-500/50 hover:text-teal-300 disabled:opacity-60 transition-colors whitespace-nowrap"
            >
              {running ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5 text-teal-400" />}
              Run Code
            </button>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleToggleTeachMode}
                aria-pressed={teachMode}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                  teachMode
                    ? 'border-violet-400 bg-violet-500/20 text-violet-200'
                    : 'border-slate-700 bg-[#080D1B] text-slate-300 hover:border-violet-500/50 hover:text-violet-200'
                }`}
              >
                <GraduationCap className="h-3.5 w-3.5" />
                Teach Me Instead
              </button>

              <button
                type="button"
                onClick={handleAnalyze}
                disabled={analyzing}
                className="inline-flex items-center gap-2 rounded-lg bg-teal-600 hover:bg-teal-500 dark:bg-gradient-to-r dark:from-blue-600 dark:to-cyan-600 dark:hover:from-blue-500 dark:hover:to-cyan-500 px-5 py-2 text-xs font-semibold text-white disabled:opacity-60 transition-all whitespace-nowrap shadow-sm"
              >
                {analyzing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <SearchCode className="h-3.5 w-3.5" />}
                Analyze Code
              </button>
            </div>
          </div>

          {/* Isolated Sandbox Output Console */}
          <div className="border-t border-slate-800/80 bg-[#060913] p-4">
            <div className="flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 font-semibold text-slate-300">
                <Terminal className="h-3.5 w-3.5 text-teal-400" />
                <span>Sandbox Execution Output</span>
              </div>
              {sandboxResult && (
                <div className="flex items-center gap-3 font-mono text-[11px] tabular-nums">
                  <span className={sandboxResult.success ? 'text-emerald-400' : 'text-red-400'}>
                    {sandboxResult.success ? 'Exit 0' : `Exit ${sandboxResult.exitCode ?? 1}`}
                  </span>
                  <span className="text-slate-500">·</span>
                  <span className="text-slate-400">{sandboxResult.executionTimeMs}ms</span>
                </div>
              )}
            </div>

            {!sandboxResult ? (
              <p className="mt-2 font-mono text-xs text-slate-500">
                Click Run Code to execute safely inside an isolated CPU/memory-limited sandbox.
              </p>
            ) : (
              <div className="mt-2.5 space-y-2 font-mono text-xs">
                {sandboxResult.stdout && (
                  <pre className="max-h-32 overflow-auto rounded-lg bg-[#0B1122] p-3 text-emerald-300 whitespace-pre-wrap">
                    {sandboxResult.stdout}
                  </pre>
                )}
                {sandboxResult.stderr && (
                  <pre className="max-h-32 overflow-auto rounded-lg border border-red-500/30 bg-red-950/30 p-3 text-red-300 whitespace-pre-wrap">
                    {sandboxResult.stderr}
                  </pre>
                )}
                {!sandboxResult.stdout && !sandboxResult.stderr && (
                  <p className="text-slate-400">Program finished with no output.</p>
                )}
              </div>
            )}
          </div>
        </section>

        {/* RIGHT PANEL: AI & AST Analysis (Clinical Light / Midnight Dark Adaptive) */}
        <section
          aria-label="AI Analysis"
          className="xl:col-span-6 flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#0B1122] shadow-sm overflow-hidden"
        >
          {/* Inspector Header + Fix My Code CTA */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800/80 bg-slate-50 dark:bg-[#0F172E] px-4 py-3">
            <div className="flex items-center gap-3">
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                Diagnostic Report
              </h2>
              {analysis && (
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {analysis.analysisSource === 'ai-and-ast'
                    ? 'Gemini AI + Python AST'
                    : analysis.analysisSource === 'ast-only'
                      ? 'Python AST Static Only'
                      : 'Sample Demo (Offline)'}
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={handleFixMyCode}
              disabled={fixing}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-500 dark:bg-gradient-to-r dark:from-violet-600 dark:to-blue-600 dark:hover:from-violet-500 dark:hover:to-blue-500 px-4 py-1.5 text-xs font-semibold text-white disabled:opacity-60 transition-all whitespace-nowrap"
            >
              {fixing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Wrench className="h-3.5 w-3.5" />}
              Fix My Code
            </button>
          </div>

          {/* Severity KPI Summary Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 border-b border-slate-200 dark:border-slate-800/80 bg-slate-50/60 dark:bg-[#090E1D] text-xs tabular-nums">
            <div className="border-b sm:border-b-0 border-r border-slate-200 dark:border-slate-800/80 px-4 py-3">
              <div className="text-slate-500 dark:text-slate-400">Total Bugs</div>
              <div className="mt-0.5 font-mono text-lg font-bold text-slate-900 dark:text-white">
                {analysis ? analysis.totalBugs : '—'}
              </div>
            </div>
            <div className="border-b sm:border-b-0 sm:border-r border-slate-200 dark:border-slate-800/80 px-4 py-3">
              <div className="flex items-center gap-1.5 text-red-700 dark:text-red-400">
                <AlertOctagon className="h-3.5 w-3.5" />
                <span>Critical</span>
              </div>
              <div className="mt-0.5 font-mono text-lg font-bold text-red-700 dark:text-red-300">
                {analysis ? severityCounts.critical : '—'}
              </div>
            </div>
            <div className="border-r border-slate-200 dark:border-slate-800/80 px-4 py-3">
              <div className="flex items-center gap-1.5 text-amber-700 dark:text-amber-400">
                <AlertTriangle className="h-3.5 w-3.5" />
                <span>Warnings</span>
              </div>
              <div className="mt-0.5 font-mono text-lg font-bold text-amber-700 dark:text-amber-300">
                {analysis ? severityCounts.warning : '—'}
              </div>
            </div>
            <div className="px-4 py-3">
              <div className="flex items-center gap-1.5 text-blue-700 dark:text-blue-400">
                <Info className="h-3.5 w-3.5" />
                <span>Suggestions</span>
              </div>
              <div className="mt-0.5 font-mono text-lg font-bold text-blue-700 dark:text-blue-300">
                {analysis ? severityCounts.suggestion : '—'}
              </div>
            </div>
          </div>

          {/* Inspector Tabs */}
          <div className="flex items-center gap-1 border-b border-slate-200 dark:border-slate-800/80 bg-slate-50 dark:bg-[#0A0F1F] px-4 py-2 overflow-x-auto" role="tablist">
            {(
              [
                { id: 'bugs', label: 'Bug Analysis' },
                { id: 'autofix', label: 'Auto Fix' },
                { id: 'teach', label: 'Teach Me' },
                { id: 'quality', label: 'Code Quality' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap ${
                  activeTab === tab.id
                    ? 'bg-white text-slate-900 shadow-xs border border-slate-200 dark:border-transparent dark:bg-[#16203C] dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Tab Content Area */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
            {analysis && !analysis.aiAvailable && analysis.analysisSource !== 'sample-demo' && (
              <div className="rounded-xl border border-amber-300 dark:border-amber-500/35 bg-amber-50 dark:bg-amber-500/10 p-3.5 text-xs text-amber-900 dark:text-amber-200">
                <div className="font-semibold">
                  AI Explanation Service Not Configured — Showing Real Static Analysis Only
                </div>
                <p className="mt-1 text-amber-800 dark:text-amber-100/80">
                  {analysis.aiError || 'Configure GEMINI_API_KEY in Settings -> Secrets for AI explanations and Auto-Fix.'}
                </p>
              </div>
            )}

            {activeTab === 'bugs' && (
              <>
                {analyzing ? (
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-slate-50 dark:bg-[#0A0F1F] p-10 text-center">
                    <Loader2 className="mx-auto h-7 w-7 animate-spin text-teal-600 dark:text-cyan-400" />
                    <p className="mt-3 text-sm font-medium text-slate-800 dark:text-slate-200">
                      Scanning syntax tree and analyzing logic...
                    </p>
                  </div>
                ) : !analysis ? (
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-slate-50 dark:bg-[#0A0F1F] p-10 text-center">
                    <Sparkles className="mx-auto h-8 w-8 text-teal-600 dark:text-cyan-400" />
                    <h3 className="mt-3 font-display text-base font-semibold text-slate-900 dark:text-white">
                      Ready to Diagnose Your Code
                    </h3>
                    <p className="mt-1.5 mx-auto max-w-md text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                      Click Analyze Code to inspect your snippet for SyntaxError, NameError, TypeError, IndexError, KeyError, ZeroDivisionError, and logical flaws.
                    </p>
                  </div>
                ) : analysis.bugs.length === 0 ? (
                  <div className="rounded-xl border border-emerald-300 dark:border-emerald-500/35 bg-emerald-50 dark:bg-emerald-500/10 p-6 text-center">
                    <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-600 dark:text-emerald-400" />
                    <h3 className="mt-3 font-display text-base font-semibold text-emerald-900 dark:text-emerald-200">
                      Zero Bugs Detected
                    </h3>
                    <p className="mt-1 text-xs text-emerald-800 dark:text-emerald-100/80">{analysis.summary}</p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">{analysis.summary}</p>
                    {analysis.bugs.map((bug) => {
                      const borderTone =
                        bug.severity === 'critical'
                          ? 'border-red-300 dark:border-red-500/35'
                          : bug.severity === 'warning'
                            ? 'border-amber-300 dark:border-amber-500/35'
                            : 'border-blue-300 dark:border-blue-500/35';

                      return (
                        <article
                          key={bug.id}
                          className={`rounded-xl border ${borderTone} bg-slate-50 dark:bg-[#0A0F1F] p-4 space-y-3`}
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <div className="flex flex-wrap items-center gap-2 text-xs">
                                <SeverityBadge severity={bug.severity} />
                                <span className="text-slate-400 dark:text-slate-600">·</span>
                                <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                                  {bug.category}
                                </span>
                                <span className="text-slate-400 dark:text-slate-600">·</span>
                                <button
                                  type="button"
                                  onClick={() => jumpToLine(bug.line)}
                                  className="font-mono text-teal-700 dark:text-cyan-400 hover:underline underline-offset-2 tabular-nums"
                                >
                                  Line {bug.line}
                                </button>
                              </div>
                              <h3 className="mt-1.5 font-display text-sm font-bold text-slate-900 dark:text-white">
                                {bug.title}
                              </h3>
                            </div>
                          </div>

                          {bug.problematicCode && (
                            <pre className="overflow-x-auto rounded-lg border border-slate-300 dark:border-slate-800 bg-[#0B1122] px-3 py-2 font-mono text-xs text-red-200">
                              {bug.problematicCode}
                            </pre>
                          )}

                          <div className="space-y-2 text-xs leading-relaxed">
                            <div>
                              <span className="font-semibold text-slate-900 dark:text-slate-200">Explanation: </span>
                              <span className="text-slate-700 dark:text-slate-300">{bug.explanation}</span>
                            </div>
                            <div>
                              <span className="font-semibold text-slate-900 dark:text-slate-200">Why it occurred: </span>
                              <span className="text-slate-600 dark:text-slate-400">{bug.whyOccurred}</span>
                            </div>
                            <div>
                              <span className="font-semibold text-emerald-700 dark:text-emerald-300">Suggested solution: </span>
                              <span className="text-slate-800 dark:text-slate-200">{bug.suggestedSolution}</span>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </>
            )}

            {activeTab === 'autofix' && (
              <AutoFixDiffPanel
                originalCode={code}
                language={language}
                autoFix={autoFix}
                loading={fixing}
                onTriggerFix={handleFixMyCode}
                onApplyFix={(fixed) => {
                  onCodeChange(fixed);
                  setActionMessage('Applied verified fix into editor.');
                }}
              />
            )}

            {activeTab === 'teach' && (
              <TeachMePanel
                teachData={teachData}
                loading={teaching}
                verifyingAttempt={verifyingAttempt}
                attemptResult={attemptResult}
                onJumpToLine={jumpToLine}
                onVerifyAttempt={handleVerifyTeachAttempt}
                onRevealSolution={handleFixMyCode}
              />
            )}

            {activeTab === 'quality' && <QualityPanel quality={analysis?.quality ?? null} />}
          </div>
        </section>
      </div>
    </main>
  );
}
