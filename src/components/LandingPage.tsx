import {
  AlertOctagon,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Code2,
  GitCompare,
  GraduationCap,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import { useState } from 'react';
import { HERO_DEMO_BUGGY_CODE, HERO_DEMO_FIXED_CODE } from '../data/samples';
import type { AppView } from './WorkspaceShell';

interface LandingPageProps {
  onNavigate: (view: AppView, opts?: { sectionId?: string; dashboardTab?: 'overview' | 'history' }) => void;
  onTrySampleInDebugger: () => void;
}

export function LandingPage({ onNavigate, onTrySampleInDebugger }: LandingPageProps) {
  const [previewMode, setPreviewMode] = useState<'bug' | 'fix'>('bug');
  const activeLines = previewMode === 'bug' ? HERO_DEMO_BUGGY_CODE : HERO_DEMO_FIXED_CODE;

  return (
    <main className="overflow-x-hidden">
      {/* Hero Section */}
      <section className="relative border-b border-slate-200 dark:border-slate-800/70 bg-gradient-to-b from-white via-slate-50 to-slate-100/70 dark:from-[#060913] dark:via-[#060913] dark:to-[#080C19]">
        <div className="mx-auto max-w-[1200px] px-4 py-12 sm:px-8 lg:py-16">
          <div className="grid grid-cols-1 items-stretch gap-10 lg:grid-cols-12">
            {/* Left Copy Column */}
            <div className="flex flex-col justify-center lg:col-span-6">
              <p className="text-xs font-semibold tracking-wide text-teal-700 dark:text-cyan-400 mb-3">
                Python AST · Gemini AI Analysis · Isolated Execution Sandbox
              </p>
              <h1 className="font-display text-4xl font-bold tracking-tight text-slate-900 dark:text-white text-balance sm:text-5xl lg:text-[3.15rem] lg:leading-[1.08]">
                Find Bugs. Fix Code. Become a Better Developer.
              </h1>
              <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600 dark:text-slate-300 sm:text-lg">
                Your AI-powered coding doctor. Detect errors, understand mistakes, and fix your code in seconds.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3.5">
                <button
                  type="button"
                  onClick={() => onNavigate('debugger')}
                  className="inline-flex items-center gap-2 rounded-lg bg-teal-600 hover:bg-teal-500 dark:bg-gradient-to-r dark:from-blue-600 dark:to-violet-600 dark:hover:from-blue-500 dark:hover:to-violet-500 px-6 py-3 text-sm font-semibold text-white shadow-sm transition-all whitespace-nowrap shrink-0"
                >
                  Start Debugging
                  <ArrowRight className="h-4 w-4" />
                </button>
                <a
                  href="#features"
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1326] px-6 py-3 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:border-slate-400 dark:hover:border-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
                >
                  Explore Features
                </a>
              </div>

              <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-500 dark:text-slate-400">
                <span>Python 3.11 AST &amp; Linter</span>
                <span aria-hidden="true">·</span>
                <span>Verified Auto-Fix Gate</span>
                <span aria-hidden="true">·</span>
                <span>Socratic Teach Me Mode</span>
              </div>
            </div>

            {/* Right Visual Code Editor Preview (High-Contrast Dark Bezel in Both Modes) */}
            <div className="lg:col-span-6 flex flex-col">
              <div className="flex h-full flex-col rounded-2xl border border-slate-300 dark:border-slate-800 bg-[#0B1122] shadow-xl overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 bg-[#0F172E] px-4 py-3">
                  <div className="flex items-center gap-2 text-xs font-mono text-slate-300">
                    <Code2 className="h-4 w-4 text-teal-400 dark:text-cyan-400" />
                    <span>analytics_helper.py</span>
                  </div>
                  <div className="flex items-center gap-1 rounded-lg bg-[#060913] p-1 border border-slate-800">
                    <button
                      type="button"
                      onClick={() => setPreviewMode('bug')}
                      className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                        previewMode === 'bug'
                          ? 'bg-red-500/20 text-red-300'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      Bug Detected
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewMode('fix')}
                      className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                        previewMode === 'fix'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      Verified Fix
                    </button>
                  </div>
                </div>

                <div className="flex-1 bg-[#080D1B] p-4 font-mono text-[13px] leading-6 overflow-x-auto">
                  {activeLines.map((lineText, idx) => {
                    const lineNumber = idx + 1;
                    const isBugLine = previewMode === 'bug' && lineNumber === 4;
                    const isAddedLine = previewMode === 'fix' && (lineNumber === 2 || lineNumber === 3);

                    return (
                      <div
                        key={`${previewMode}-${lineNumber}`}
                        className={`flex items-start gap-4 rounded px-2 py-0.5 ${
                          isBugLine
                            ? 'bg-red-500/15 text-red-200'
                            : isAddedLine
                              ? 'bg-emerald-500/15 text-emerald-200'
                              : 'text-slate-300'
                        }`}
                      >
                        <span className="w-5 shrink-0 select-none text-right text-slate-500 tabular-nums">
                          {lineNumber}
                        </span>
                        <span className="whitespace-pre">{lineText || ' '}</span>
                      </div>
                    );
                  })}
                </div>

                <div className="border-t border-slate-800/80 bg-[#0D1326] p-4">
                  {previewMode === 'bug' ? (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <AlertOctagon className="h-5 w-5 shrink-0 text-red-400 mt-0.5" />
                        <div>
                          <div className="flex items-center gap-2 text-xs font-semibold text-red-300">
                            <span>ZeroDivisionError</span>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">Line 4</span>
                            <span aria-hidden="true">·</span>
                            <span>Critical</span>
                          </div>
                          <p className="mt-1 text-xs text-slate-300">
                            Calling calculate_average([]) makes len(scores) equal 0, crashing the division.
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setPreviewMode('fix')}
                        className="shrink-0 rounded-lg border border-teal-500/40 bg-teal-500/10 px-3 py-1.5 text-xs font-semibold text-teal-300 hover:bg-teal-500/20 transition-colors whitespace-nowrap"
                      >
                        Preview Fix
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400 mt-0.5" />
                        <div>
                          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
                            <span>Verified Auto-Fix</span>
                            <span aria-hidden="true">·</span>
                            <span>AST &amp; Sandbox Passed</span>
                          </div>
                          <p className="mt-1 text-xs text-slate-300">
                            Added an early guard clause returning 0.0 when scores is empty.
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={onTrySampleInDebugger}
                        className="shrink-0 rounded-lg bg-teal-600 dark:bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-500 dark:hover:bg-blue-500 transition-colors whitespace-nowrap"
                      >
                        Open in Debugger
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* How It Works Section */}
      <section id="how-it-works" className="border-b border-slate-200 dark:border-slate-800/70 bg-white dark:bg-[#080C19]">
        <div className="mx-auto max-w-[1200px] px-4 py-14 sm:px-8">
          <div className="max-w-2xl">
            <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
              How CodeMedic Works
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400 sm:text-base">
              Move from cryptic tracebacks to verified, clean code in three straightforward steps.
            </p>
          </div>

          <div className="mt-9 grid grid-cols-1 gap-6 md:grid-cols-3">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800/90 bg-slate-50 dark:bg-[#0D1326] p-6">
              <div className="text-xs font-mono font-semibold text-teal-600 dark:text-cyan-400 tabular-nums">01</div>
              <h3 className="mt-2 font-display text-lg font-semibold text-slate-900 dark:text-white">
                Write or paste your code
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                Drop a Python, JavaScript, TypeScript, Java, or C++ snippet into the Monaco editor or upload a source file directly.
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800/90 bg-slate-50 dark:bg-[#0D1326] p-6">
              <div className="text-xs font-mono font-semibold text-blue-600 dark:text-blue-400 tabular-nums">02</div>
              <h3 className="mt-2 font-display text-lg font-semibold text-slate-900 dark:text-white">
                Let CodeMedic detect and explain bugs
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                Real AST parsing and AI diagnostics pinpoint exact line numbers, error categories, root causes, and beginner-friendly explanations.
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800/90 bg-slate-50 dark:bg-[#0D1326] p-6">
              <div className="text-xs font-mono font-semibold text-violet-600 dark:text-violet-400 tabular-nums">03</div>
              <h3 className="mt-2 font-display text-lg font-semibold text-slate-900 dark:text-white">
                Fix your code and learn from your mistakes
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                Inspect side-by-side verified patches or switch on Teach Me Mode to practice solving the bug yourself with Socratic hints.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Core Features Section */}
      <section id="features" className="border-b border-slate-200 dark:border-slate-800/70 bg-slate-50 dark:bg-[#060913]">
        <div className="mx-auto max-w-[1200px] px-4 py-14 sm:px-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="max-w-2xl">
              <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
                Built for Real Debugging and Lasting Mastery
              </h2>
              <p className="mt-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400 sm:text-base">
                Every diagnosis pairs deterministic static analysis with verified execution before recommending a fix.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('debugger')}
              className="inline-flex items-center gap-2 text-sm font-semibold text-teal-700 dark:text-cyan-400 hover:text-teal-600 dark:hover:text-cyan-300 transition-colors whitespace-nowrap shrink-0"
            >
              Launch Debugger
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-9 grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#0D1326] p-7">
              <div className="flex items-center gap-3 text-teal-700 dark:text-cyan-400">
                <GitCompare className="h-5 w-5" />
                <span className="text-xs font-semibold tracking-wide">Verified Auto-Fix Engine</span>
              </div>
              <h3 className="mt-3 font-display text-xl font-bold text-slate-900 dark:text-white">
                Side-by-Side Diffs Tested Before You Copy
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                CodeMedic never marks a patch as fixed until it clears syntax parsing, static checks, and isolated sandbox execution. Review every added or modified line side by side, copy cleanly, or download the corrected source file.
              </p>
              <div className="mt-5 flex flex-wrap gap-x-6 gap-y-2 text-xs text-slate-500 dark:text-slate-400">
                <span>Syntax &amp; AST Gate</span>
                <span aria-hidden="true">·</span>
                <span>Line-Highlighted Diff</span>
                <span aria-hidden="true">·</span>
                <span>One-Click Export</span>
              </div>
            </div>

            <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#0D1326] p-7">
              <div className="flex items-center gap-3 text-violet-700 dark:text-violet-400">
                <GraduationCap className="h-5 w-5" />
                <span className="text-xs font-semibold tracking-wide">Teach Me Instead</span>
              </div>
              <h3 className="mt-3 font-display text-xl font-bold text-slate-900 dark:text-white">
                Learn the Concept Before Seeing the Answer
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                Activate Teach Me Mode to hide direct solutions. CodeMedic explains the underlying concept, gives a targeted hint, lets you test your own edit, and reveals the solution only when you ask.
              </p>
            </div>

            <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#0D1326] p-7">
              <div className="flex items-center gap-3 text-blue-700 dark:text-blue-400">
                <ShieldCheck className="h-5 w-5" />
                <span className="text-xs font-semibold tracking-wide">Isolated Sandbox</span>
              </div>
              <h3 className="mt-3 font-display text-xl font-bold text-slate-900 dark:text-white">
                Safe Code Execution with Hard Limits
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                User code runs inside an isolated process with strict CPU timeouts, memory ceilings, disabled network modules, and blocked filesystem writes.
              </p>
            </div>

            <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#0D1326] p-7">
              <div className="flex items-center gap-3 text-teal-700 dark:text-cyan-400">
                <BarChart3 className="h-5 w-5" />
                <span className="text-xs font-semibold tracking-wide">Quality &amp; Growth Tracking</span>
              </div>
              <h3 className="mt-3 font-display text-xl font-bold text-slate-900 dark:text-white">
                Readability Scores, Bug History, and Practice Drills
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                Inspect cyclomatic complexity, unused variables, and style suggestions on every run. Track your most common error types over time in your personal Dashboard and revisit past sessions anytime.
              </p>
              <div className="mt-5 flex items-center gap-4">
                <button
                  type="button"
                  onClick={() => onNavigate('dashboard')}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 dark:text-blue-400 hover:text-blue-600 dark:hover:text-blue-300 transition-colors"
                >
                  View Developer Dashboard
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="bg-white dark:bg-[#050811] py-8">
        <div className="mx-auto flex max-w-[1200px] flex-col sm:flex-row items-start sm:items-center justify-between gap-4 px-4 sm:px-8 text-xs text-slate-500">
          <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300 font-medium">
            <Terminal className="h-4 w-4 text-teal-600 dark:text-cyan-400" />
            <span>CodeMedic</span>
            <span className="text-slate-400 dark:text-slate-600">·</span>
            <span className="text-slate-500">Smart Code Bug Detector &amp; Auto Fixer</span>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <button type="button" onClick={() => onNavigate('debugger')} className="hover:text-slate-900 dark:hover:text-slate-300">
              Code Debugger
            </button>
            <button type="button" onClick={() => onNavigate('dashboard', { dashboardTab: 'history' })} className="hover:text-slate-900 dark:hover:text-slate-300">
              Bug History
            </button>
            <span>Supports Python, JavaScript, TypeScript, Java, C++</span>
          </div>
        </div>
      </footer>
    </main>
  );
}
