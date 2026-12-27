import { AlertTriangle, CheckCircle2, Code2, Sparkles, Wrench } from 'lucide-react';
import type { CodeQualityMetrics } from '../shared/types';
import { clampScore, getQualityGrade } from '../utils/qualityMetrics';

interface QualityPanelProps {
  quality: CodeQualityMetrics | null;
}

function ProgressMetricRow({
  label,
  value,
  subtitle,
}: {
  label: string;
  value: number;
  subtitle: string;
}) {
  const safeVal = clampScore(value);
  const grade = getQualityGrade(safeVal);
  const barColor =
    grade.tone === 'good'
      ? 'bg-emerald-600 dark:bg-emerald-500'
      : grade.tone === 'fair'
        ? 'bg-amber-500'
        : 'bg-red-600 dark:bg-red-500';
  const textColor =
    grade.tone === 'good'
      ? 'text-emerald-700 dark:text-emerald-400'
      : grade.tone === 'fair'
        ? 'text-amber-700 dark:text-amber-400'
        : 'text-red-700 dark:text-red-400';

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-slate-800 dark:text-slate-200">{label}</span>
        <span className={`font-mono font-semibold tabular-nums ${textColor}`}>
          {safeVal}% · {grade.label}
        </span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
        <div
          className={`h-full rounded-full transition-all duration-300 ${barColor}`}
          style={{ width: `${safeVal}%` }}
        />
      </div>
      <p className="text-[11px] text-slate-500 dark:text-slate-400">{subtitle}</p>
    </div>
  );
}

export function QualityPanel({ quality }: QualityPanelProps) {
  if (!quality) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-slate-50 dark:bg-[#0A0F1F] p-8 text-center">
        <Code2 className="mx-auto h-8 w-8 text-slate-400 dark:text-slate-500" />
        <h3 className="mt-3 font-display text-base font-semibold text-slate-800 dark:text-slate-200">
          No Quality Profile Yet
        </h3>
        <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
          Click Analyze Code to measure readability, complexity, unused variables, and maintainability.
        </p>
      </div>
    );
  }

  const metricsData = [
    { label: 'Readability', value: clampScore(quality.readability), color: '#0D9488' },
    { label: 'Maintainability', value: clampScore(quality.maintainability), color: '#2563EB' },
    { label: 'Simplicity', value: clampScore(quality.complexityScore), color: '#7C3AED' },
  ];

  return (
    <div className="space-y-5">
      {/* SVG Quality Overview Chart + Numeric Summary */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-slate-50 dark:bg-[#0A0F1F] p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              Code Quality Breakdown
            </h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {quality.linesOfCode} lines · {quality.functionsCount} function(s) · Cyclomatic complexity {quality.cyclomaticComplexity}
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs tabular-nums">
            <div className="text-right">
              <div className="text-slate-500 dark:text-slate-400">Potential Bugs</div>
              <div className="font-mono text-base font-bold text-amber-600 dark:text-amber-400">
                {quality.potentialBugsCount}
              </div>
            </div>
            <div className="h-8 w-px bg-slate-200 dark:bg-slate-800" />
            <div className="text-right">
              <div className="text-slate-500 dark:text-slate-400">Unused Vars</div>
              <div className="font-mono text-base font-bold text-teal-700 dark:text-cyan-400">
                {quality.unusedVariables.length}
              </div>
            </div>
          </div>
        </div>

        {/* Clean SVG Horizontal Bar Chart */}
        <svg
          viewBox="0 0 420 96"
          className="mt-4 w-full h-24"
          role="img"
          aria-label="Code quality scores chart"
        >
          {metricsData.map((m, idx) => {
            const y = idx * 32 + 6;
            const maxBarWidth = 240;
            const barWidth = Math.max(8, Math.round((m.value / 100) * maxBarWidth));
            return (
              <g key={m.label} transform={`translate(0, ${y})`}>
                <text
                  x="0"
                  y="14"
                  className="fill-slate-700 dark:fill-slate-300"
                  fontSize="11"
                  fontFamily="Plus Jakarta Sans, sans-serif"
                >
                  {m.label}
                </text>
                <rect x="115" y="4" width={maxBarWidth} height="12" rx="6" className="fill-slate-200 dark:fill-slate-800" />
                <rect x="115" y="4" width={barWidth} height="12" rx="6" fill={m.color} />
                <text
                  x="370"
                  y="14"
                  className="fill-slate-900 dark:fill-slate-100"
                  fontSize="11"
                  fontWeight="600"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {m.value}%
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Detailed Progress Bars */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-slate-50 dark:bg-[#0A0F1F] p-5 space-y-4">
        <ProgressMetricRow
          label="Code Readability"
          value={quality.readability}
          subtitle="Evaluates naming clarity, line length, indentation, and visual structure."
        />
        <ProgressMetricRow
          label="Maintainability"
          value={quality.maintainability}
          subtitle="Measures modularity, function isolation, and ease of safe updates."
        />
        <ProgressMetricRow
          label="Complexity Score"
          value={quality.complexityScore}
          subtitle={`Cyclomatic complexity is ${quality.cyclomaticComplexity} (lower branching improves testability).`}
        />
      </div>

      {/* Unused Variables */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-slate-50 dark:bg-[#0A0F1F] p-5">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
          <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
          <span>Unused Variables</span>
        </div>
        {quality.unusedVariables.length === 0 ? (
          <p className="mt-2 flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-400">
            <CheckCircle2 className="h-3.5 w-3.5" />
            No unused variables detected.
          </p>
        ) : (
          <ul className="mt-2.5 flex flex-wrap gap-3 text-xs font-mono text-amber-800 dark:text-amber-300">
            {quality.unusedVariables.map((v) => (
              <li key={v} className="rounded border border-amber-300 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 px-2.5 py-1">
                {v}
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Style & Maintainability Suggestions */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-slate-50 dark:bg-[#0A0F1F] p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-teal-700 dark:text-cyan-300">
            <Sparkles className="h-4 w-4" />
            <span>Style Suggestions</span>
          </div>
          <ul className="mt-2.5 space-y-2 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
            {quality.styleSuggestions.map((s, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <span className="text-teal-600 dark:text-cyan-500 mt-0.5">•</span>
                <span>{s}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-slate-50 dark:bg-[#0A0F1F] p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-violet-700 dark:text-violet-300">
            <Wrench className="h-4 w-4" />
            <span>Maintainability Suggestions</span>
          </div>
          <ul className="mt-2.5 space-y-2 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
            {quality.maintainabilitySuggestions.map((s, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <span className="text-violet-600 dark:text-violet-400 mt-0.5">•</span>
                <span>{s}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
