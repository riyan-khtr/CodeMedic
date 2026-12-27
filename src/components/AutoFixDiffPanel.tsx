import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Loader2,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type { AutoFixResponse, SupportedLanguage } from '../shared/types';
import { computeSideBySideDiff } from '../utils/codeDiff';

interface AutoFixDiffPanelProps {
  originalCode: string;
  language: SupportedLanguage;
  autoFix: AutoFixResponse | null;
  loading: boolean;
  onTriggerFix: () => void;
  onApplyFix: (fixedCode: string) => void;
}

const EXTENSIONS: Record<SupportedLanguage, string> = {
  python: 'py',
  javascript: 'js',
  typescript: 'ts',
  java: 'java',
  cpp: 'cpp',
};

export function AutoFixDiffPanel({
  originalCode,
  language,
  autoFix,
  loading,
  onTriggerFix,
  onApplyFix,
}: AutoFixDiffPanelProps) {
  const [copied, setCopied] = useState(false);

  const diff = useMemo(() => {
    if (!autoFix?.fixedCode) return null;
    return computeSideBySideDiff(originalCode, autoFix.fixedCode);
  }, [originalCode, autoFix?.fixedCode]);

  const handleCopy = async () => {
    if (!autoFix?.fixedCode) return;
    try {
      await navigator.clipboard.writeText(autoFix.fixedCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleDownload = () => {
    if (!autoFix?.fixedCode) return;
    const ext = EXTENSIONS[language] || 'txt';
    const blob = new Blob([autoFix.fixedCode], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `codemedic_fixed.${ext}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-slate-50 dark:bg-[#0A0F1F] p-10 text-center">
        <Loader2 className="mx-auto h-7 w-7 animate-spin text-teal-600 dark:text-cyan-400" />
        <p className="mt-3 text-sm font-medium text-slate-800 dark:text-slate-200">
          Generating fix and running verification tests...
        </p>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Checking syntax, AST rules, and isolated sandbox execution before marking verified.
        </p>
      </div>
    );
  }

  if (!autoFix) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-slate-50 dark:bg-[#0A0F1F] p-8 text-center">
        <Sparkles className="mx-auto h-8 w-8 text-violet-600 dark:text-violet-400" />
        <h3 className="mt-3 font-display text-base font-semibold text-slate-900 dark:text-white">
          Verified Auto-Fix Ready
        </h3>
        <p className="mt-1.5 mx-auto max-w-md text-xs leading-relaxed text-slate-600 dark:text-slate-400">
          Click Fix My Code to generate corrected source code, inspect every changed line side by side, and verify the patch in our sandbox.
        </p>
        <button
          type="button"
          onClick={onTriggerFix}
          className="mt-5 inline-flex items-center gap-2 rounded-lg bg-teal-600 hover:bg-teal-500 dark:bg-gradient-to-r dark:from-blue-600 dark:to-violet-600 dark:hover:from-blue-500 dark:hover:to-violet-500 px-5 py-2.5 text-xs font-semibold text-white transition-all"
        >
          Fix My Code
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>
    );
  }

  if (!autoFix.fixedCode) {
    return (
      <div className="rounded-xl border border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-500/10 p-5 space-y-3">
        <div className="flex items-start gap-3">
          <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400 mt-0.5" />
          <div>
            <h3 className="text-sm font-semibold text-amber-900 dark:text-amber-200">
              Auto-Fix Unavailable
            </h3>
            <p className="mt-1 text-xs text-amber-800 dark:text-amber-100/90">
              {autoFix.aiError || autoFix.explanation}
            </p>
          </div>
        </div>
        {autoFix.verificationChecks.length > 0 && (
          <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-300 pl-8">
            {autoFix.verificationChecks.map((c, i) => (
              <li key={i}>
                {c.name}: {c.details}
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Strict Verification Gate Banner */}
      {autoFix.verified ? (
        <div className="rounded-xl border border-emerald-300 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-500/10 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <div>
                <div className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                  Verified Fix Passed All Checks
                </div>
                <p className="mt-0.5 text-xs text-emerald-700 dark:text-emerald-100/80">
                  {autoFix.explanation}
                </p>
              </div>
            </div>
          </div>
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {autoFix.verificationChecks.map((check, i) => (
              <div
                key={i}
                className="flex items-start gap-2 rounded-lg bg-white/80 dark:bg-[#08121B]/70 border border-emerald-200/80 dark:border-transparent px-3 py-2 text-[11px] text-emerald-900 dark:text-emerald-200"
              >
                <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400 mt-0.5" />
                <div>
                  <span className="font-semibold">{check.name}:</span>{' '}
                  <span className="text-slate-600 dark:text-slate-300">{check.details}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-500/10 p-4">
          <div className="flex items-start gap-2.5">
            <ShieldAlert className="h-5 w-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
            <div>
              <div className="text-xs font-semibold text-red-800 dark:text-red-300">
                Verification Failed — Fix Not Marked Safe
              </div>
              <p className="mt-0.5 text-xs text-red-700 dark:text-red-100/90">
                CodeMedic generated a candidate patch, but it did not pass all verification tests. Review the failing checks below before applying.
              </p>
            </div>
          </div>
          <div className="mt-3 space-y-1.5">
            {autoFix.verificationChecks.map((check, i) => (
              <div
                key={i}
                className={`rounded-lg px-3 py-2 text-[11px] ${
                  check.passed
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                    : 'bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-200'
                }`}
              >
                <span className="font-semibold">{check.name}:</span> {check.details}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Action Buttons: Copy, Download, Apply */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
          {diff ? `+${diff.addedCount} added · -${diff.removedCount} removed` : ''}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1326] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-slate-400 dark:hover:border-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Copied' : 'Copy Fixed Code'}
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1326] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-slate-400 dark:hover:border-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Download Fixed Code
          </button>
          <button
            type="button"
            onClick={() => onApplyFix(autoFix.fixedCode)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 transition-colors whitespace-nowrap"
          >
            Apply to Editor
          </button>
        </div>
      </div>

      {/* Side-by-Side Diff Viewer (High-Contrast Dark Code Surface) */}
      {diff && (
        <div className="rounded-xl border border-slate-300 dark:border-slate-800/90 bg-[#070B16] overflow-hidden">
          <div className="grid grid-cols-2 border-b border-slate-800 bg-[#0D1326] text-[11px] font-semibold text-slate-300">
            <div className="border-r border-slate-800 px-3 py-2">Original Code</div>
            <div className="px-3 py-2 text-emerald-300">Corrected Code (Modified Lines Highlighted)</div>
          </div>
          <div className="max-h-[340px] overflow-auto font-mono text-[12px] leading-5">
            {diff.rows.map((row, idx) => {
              const leftBg =
                row.type === 'removed' || row.type === 'modified'
                  ? 'bg-red-500/15 text-red-200'
                  : 'text-slate-400';
              const rightBg =
                row.type === 'added' || row.type === 'modified'
                  ? 'bg-emerald-500/15 text-emerald-200'
                  : 'text-slate-200';

              return (
                <div key={idx} className="grid grid-cols-1 md:grid-cols-2 border-b border-slate-900/60">
                  <div className={`flex items-start gap-2.5 border-r border-slate-800/80 px-2.5 py-0.5 ${leftBg}`}>
                    <span className="w-6 shrink-0 select-none text-right text-slate-600 tabular-nums">
                      {row.leftLineNumber ?? ''}
                    </span>
                    <span className="w-3 shrink-0 select-none text-red-400">
                      {row.type === 'removed' || row.type === 'modified' ? '-' : ' '}
                    </span>
                    <span className="whitespace-pre-wrap break-all">{row.leftText || ' '}</span>
                  </div>
                  <div className={`flex items-start gap-2.5 px-2.5 py-0.5 ${rightBg}`}>
                    <span className="w-6 shrink-0 select-none text-right text-slate-600 tabular-nums">
                      {row.rightLineNumber ?? ''}
                    </span>
                    <span className="w-3 shrink-0 select-none text-emerald-400">
                      {row.type === 'added' || row.type === 'modified' ? '+' : ' '}
                    </span>
                    <span className="whitespace-pre-wrap break-all">{row.rightText || ' '}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* What Was Changed */}
      {autoFix.changesSummary.length > 0 && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-slate-50 dark:bg-[#0A0F1F] p-4">
          <h4 className="text-xs font-semibold text-slate-900 dark:text-white">What Was Changed</h4>
          <ul className="mt-2 space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
            {autoFix.changesSummary.map((item, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <span className="text-emerald-600 dark:text-emerald-400 mt-0.5">•</span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
