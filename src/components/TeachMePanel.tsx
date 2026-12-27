import {
  BookOpen,
  CheckCircle2,
  Eye,
  GraduationCap,
  HelpCircle,
  Lightbulb,
  Loader2,
  Play,
  XCircle,
} from 'lucide-react';
import type { TeachMeAttemptResponse, TeachMeResponse } from '../shared/types';

interface TeachMePanelProps {
  teachData: TeachMeResponse | null;
  loading: boolean;
  verifyingAttempt: boolean;
  attemptResult: TeachMeAttemptResponse | null;
  onJumpToLine: (line: number) => void;
  onVerifyAttempt: () => void;
  onRevealSolution: () => void;
}

export function TeachMePanel({
  teachData,
  loading,
  verifyingAttempt,
  attemptResult,
  onJumpToLine,
  onVerifyAttempt,
  onRevealSolution,
}: TeachMePanelProps) {
  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-slate-50 dark:bg-[#0A0F1F] p-10 text-center">
        <Loader2 className="mx-auto h-7 w-7 animate-spin text-violet-600 dark:text-violet-400" />
        <p className="mt-3 text-sm font-medium text-slate-800 dark:text-slate-200">
          Preparing your guided debugging hint...
        </p>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Holding back the final solution so you can practice fixing it first.
        </p>
      </div>
    );
  }

  if (!teachData) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-slate-50 dark:bg-[#0A0F1F] p-8 text-center">
        <GraduationCap className="mx-auto h-8 w-8 text-violet-600 dark:text-violet-400" />
        <h3 className="mt-3 font-display text-base font-semibold text-slate-900 dark:text-white">
          Teach Me Instead Mode
        </h3>
        <p className="mt-1.5 mx-auto max-w-md text-xs leading-relaxed text-slate-600 dark:text-slate-400">
          Want to build real debugging intuition instead of jumping straight to the answer? Turn on Teach Me Instead to get a concept guide and try fixing the bug yourself.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-violet-300 dark:border-violet-500/35 bg-violet-50 dark:bg-violet-500/10 p-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-violet-800 dark:text-violet-300">
            <GraduationCap className="h-4 w-4" />
            <span>Guided Learning Active · Solution Hidden</span>
          </div>
          <button
            type="button"
            onClick={() => onJumpToLine(teachData.targetLine)}
            className="text-xs font-mono text-teal-700 dark:text-cyan-300 hover:underline underline-offset-2 tabular-nums"
          >
            Focus Line {teachData.targetLine}
          </button>
        </div>
        <h3 className="mt-2 font-display text-base font-bold text-slate-900 dark:text-white">
          {teachData.conceptTitle}
        </h3>
      </div>

      {/* Hint Card */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-slate-50 dark:bg-[#0A0F1F] p-4 space-y-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-amber-700 dark:text-amber-300">
          <Lightbulb className="h-4 w-4" />
          <span>Hint</span>
        </div>
        <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-200">{teachData.hint}</p>
      </div>

      {/* Underlying Concept Card */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-slate-50 dark:bg-[#0A0F1F] p-4 space-y-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-teal-700 dark:text-cyan-300">
          <BookOpen className="h-4 w-4" />
          <span>Programming Concept</span>
        </div>
        <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">{teachData.conceptExplanation}</p>
      </div>

      {/* Guiding Question */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-slate-50 dark:bg-[#0A0F1F] p-4 space-y-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-blue-700 dark:text-blue-300">
          <HelpCircle className="h-4 w-4" />
          <span>Think About This</span>
        </div>
        <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-200">{teachData.guidingQuestion}</p>
      </div>

      {/* Attempt Verification Result */}
      {attemptResult && (
        <div
          className={`rounded-xl border p-4 ${
            attemptResult.passed
              ? 'border-emerald-300 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-500/10'
              : 'border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-500/10'
          }`}
        >
          <div className="flex items-start gap-2.5">
            {attemptResult.passed ? (
              <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400 mt-0.5" />
            ) : (
              <XCircle className="h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400 mt-0.5" />
            )}
            <div>
              <div
                className={`text-xs font-semibold ${
                  attemptResult.passed
                    ? 'text-emerald-800 dark:text-emerald-300'
                    : 'text-amber-800 dark:text-amber-300'
                }`}
              >
                {attemptResult.passed ? 'You Fixed It!' : 'Keep Refining Your Edit'}
              </div>
              <p className="mt-1 text-xs text-slate-700 dark:text-slate-200">{attemptResult.feedback}</p>
              <p className="mt-1 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                {attemptResult.verificationDetails}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Interactive Learning Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <p className="text-[11px] text-slate-500 dark:text-slate-400">
          Edit the code in the editor on the left, then verify your fix.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onVerifyAttempt}
            disabled={verifyingAttempt}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 dark:bg-cyan-600 dark:hover:bg-cyan-500 px-3.5 py-2 text-xs font-semibold text-white disabled:opacity-60 transition-colors whitespace-nowrap"
          >
            {verifyingAttempt ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Play className="h-3.5 w-3.5" />
            )}
            Check My Fix
          </button>
          <button
            type="button"
            onClick={onRevealSolution}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1326] px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-slate-400 dark:hover:border-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap"
          >
            <Eye className="h-3.5 w-3.5" />
            Reveal Solution
          </button>
        </div>
      </div>
    </div>
  );
}
