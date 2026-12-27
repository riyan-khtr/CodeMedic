import {
  Activity,
  ArrowRight,
  Bug,
  CheckCircle2,
  Code2,
  History,
  Loader2,
  Search,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  DashboardData,
  HistoryRecord,
  RecommendedExercise,
  SupportedLanguage,
  UserProfile,
} from '../shared/types';

interface DashboardPageProps {
  user: UserProfile | null;
  authToken: string | null;
  subView: 'overview' | 'history';
  onSubViewChange: (tab: 'overview' | 'history') => void;
  onOpenAuth: () => void;
  onDemoSignIn: () => Promise<void>;
  onReopenHistory: (record: HistoryRecord) => void;
  onStartExercise: (exercise: RecommendedExercise) => void;
  onGoToDebugger: () => void;
}

export function DashboardPage({
  user,
  authToken,
  subView,
  onSubViewChange,
  onOpenAuth,
  onDemoSignIn,
  onReopenHistory,
  onStartExercise,
  onGoToDebugger,
}: DashboardPageProps) {
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [history, setHistory] = useState<HistoryRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [languageFilter, setLanguageFilter] = useState<'all' | SupportedLanguage>('all');

  const fetchDashboardAndHistory = useCallback(async () => {
    if (!authToken) return;
    setLoading(true);
    setError(null);
    try {
      const headers = { Authorization: `Bearer ${authToken}` };
      const [dashRes, histRes] = await Promise.all([
        fetch('/api/dashboard', { headers }),
        fetch('/api/history', { headers }),
      ]);
      if (!dashRes.ok || !histRes.ok) {
        setError('Could not load dashboard metrics.');
        return;
      }
      const dashJson = (await dashRes.json()) as DashboardData;
      const histJson = (await histRes.json()) as { items: HistoryRecord[] };
      setDashboard(dashJson);
      setHistory(histJson.items ?? []);
    } catch {
      setError('Network error while loading dashboard.');
    } finally {
      setLoading(false);
    }
  }, [authToken]);

  useEffect(() => {
    if (user && authToken) {
      void fetchDashboardAndHistory();
    } else {
      setDashboard(null);
      setHistory([]);
    }
  }, [user, authToken, fetchDashboardAndHistory]);

  const handleDeleteRecord = async (id: number) => {
    if (!authToken) return;
    try {
      const res = await fetch(`/api/history/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.ok) {
        await fetchDashboardAndHistory();
      }
    } catch {
      // ignore transient errors
    }
  };

  const filteredHistory = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return history.filter((item) => {
      if (languageFilter !== 'all' && item.language !== languageFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.primaryErrorType.toLowerCase().includes(q) ||
        item.code.toLowerCase().includes(q)
      );
    });
  }, [history, searchQuery, languageFilter]);

  if (!user || !authToken) {
    return (
      <main className="mx-auto max-w-[1200px] px-4 py-14 sm:px-8">
        <div className="mx-auto max-w-xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1326] p-8 text-center shadow-sm">
          <Activity className="mx-auto h-9 w-9 text-teal-600 dark:text-cyan-400" />
          <h1 className="mt-4 font-display text-2xl font-bold text-slate-900 dark:text-white">
            Developer Dashboard &amp; Bug History
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            Sign in to save every code analysis to SQLite, monitor your improvement trend over time, and revisit past debugging sessions.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onOpenAuth}
              className="rounded-lg bg-teal-600 hover:bg-teal-500 dark:bg-gradient-to-r dark:from-blue-600 dark:to-violet-600 dark:hover:from-blue-500 dark:hover:to-violet-500 px-5 py-2.5 text-sm font-semibold text-white transition-all"
            >
              Login / Sign Up
            </button>
            <button
              type="button"
              onClick={onDemoSignIn}
              className="rounded-lg border border-teal-600/35 dark:border-cyan-500/40 bg-teal-50 dark:bg-cyan-500/10 px-5 py-2.5 text-sm font-semibold text-teal-800 dark:text-cyan-300 hover:bg-teal-100 dark:hover:bg-cyan-500/20 transition-colors"
            >
              Load Sample Demo Workspace
            </button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 space-y-6">
      {/* Header & Sub-View Switcher */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Developer Dashboard
          </h1>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            Signed in as {user.name} · {user.email}
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-[#0D1326] p-1 self-start">
          <button
            type="button"
            onClick={() => onSubViewChange('overview')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              subView === 'overview'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-[#172242] dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <TrendingUp className="h-3.5 w-3.5" />
            Overview
          </button>
          <button
            type="button"
            onClick={() => onSubViewChange('history')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              subView === 'history'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-[#172242] dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <History className="h-3.5 w-3.5" />
            Bug History ({history.length})
          </button>
        </div>
      </div>

      {loading && !dashboard ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1326] p-12 text-center">
          <Loader2 className="mx-auto h-7 w-7 animate-spin text-teal-600 dark:text-cyan-400" />
          <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">Loading analytics from SQLite...</p>
        </div>
      ) : error ? (
        <div role="alert" className="rounded-xl border border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-500/10 p-4 text-xs text-red-800 dark:text-red-200">
          {error}
        </div>
      ) : dashboard && subView === 'overview' ? (
        <>
          {/* KPI Summary Grid */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#0D1326] p-5">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Code Analyses</div>
              <div className="mt-2 font-mono text-3xl font-bold text-slate-900 dark:text-white tabular-nums">
                {dashboard.totalAnalyses}
              </div>
              <div className="mt-1 text-[11px] text-teal-700 dark:text-cyan-400 tabular-nums">
                Avg Readability: {dashboard.averageReadability}%
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#0D1326] p-5">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Bugs Detected</div>
              <div className="mt-2 font-mono text-3xl font-bold text-amber-600 dark:text-amber-300 tabular-nums">
                {dashboard.totalBugsDetected}
              </div>
              <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                Across saved snippets
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#0D1326] p-5">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Bugs Successfully Fixed</div>
              <div className="mt-2 font-mono text-3xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                {dashboard.totalBugsFixed}
              </div>
              <div className="mt-1 text-[11px] text-emerald-700 dark:text-emerald-300/80">
                Verified by AST &amp; Sandbox
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#0D1326] p-5">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Most Common Error Type</div>
              <div className="mt-2 truncate font-mono text-xl font-bold text-violet-700 dark:text-violet-300">
                {dashboard.mostCommonErrorType}
              </div>
              <div className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
                Targeted in practice drills below
              </div>
            </div>
          </div>

          {/* Charts + Error Breakdown */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Programming Improvement Chart */}
            <div className="lg:col-span-8 rounded-2xl border border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#0D1326] p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                    Programming Improvement Trend
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    Readability score (%) across your recent debugging runs
                  </p>
                </div>
                <div className="flex items-center gap-4 text-xs text-slate-700 dark:text-slate-300">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm bg-teal-600 dark:bg-cyan-400" />
                    Readability %
                  </span>
                </div>
              </div>

              {dashboard.improvementSeries.length === 0 ? (
                <div className="mt-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#080C19] p-8 text-center">
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Run your first code analysis in the Debugger to plot your improvement curve.
                  </p>
                  <button
                    type="button"
                    onClick={onGoToDebugger}
                    className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-teal-600 dark:bg-blue-600 px-4 py-2 text-xs font-semibold text-white"
                  >
                    Open Debugger
                  </button>
                </div>
              ) : (
                <ImprovementSvgChart points={dashboard.improvementSeries} />
              )}
            </div>

            {/* Common Error Distribution */}
            <div className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#0D1326] p-6">
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Error Categories
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Frequency of detected error types
              </p>

              {dashboard.errorBreakdown.length === 0 ? (
                <p className="mt-6 text-xs text-slate-500 dark:text-slate-400">No errors recorded yet.</p>
              ) : (
                <div className="mt-5 space-y-3.5">
                  {dashboard.errorBreakdown.map((item) => {
                    const max = dashboard.errorBreakdown[0]?.count || 1;
                    const pct = Math.max(12, Math.round((item.count / max) * 100));
                    return (
                      <div key={item.category} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-mono text-slate-800 dark:text-slate-200">{item.category}</span>
                          <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">{item.count}</span>
                        </div>
                        <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-800">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-teal-500 to-blue-600 dark:from-blue-500 dark:to-violet-500"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Recent Activity + Recommended Exercises */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Recent Debugging Activity */}
            <div className="lg:col-span-6 rounded-2xl border border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#0D1326] p-6">
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Recent Debugging Activity
                </h2>
                <button
                  type="button"
                  onClick={() => onSubViewChange('history')}
                  className="text-xs font-semibold text-teal-700 dark:text-cyan-400 hover:underline"
                >
                  View Full History
                </button>
              </div>

              {dashboard.recentActivity.length === 0 ? (
                <p className="mt-5 text-xs text-slate-500 dark:text-slate-400">
                  No debugging sessions recorded yet.
                </p>
              ) : (
                <div className="mt-4 divide-y divide-slate-200 dark:divide-slate-800/80">
                  {dashboard.recentActivity.map((rec) => (
                    <div key={rec.id} className="flex items-center justify-between gap-3 py-3">
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                          {rec.title}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                          <span className="font-mono uppercase">{rec.language}</span>
                          <span>·</span>
                          <span>{rec.primaryErrorType}</span>
                          <span>·</span>
                          <span>{rec.bugsCount} issue(s)</span>
                          {rec.verified && (
                            <>
                              <span>·</span>
                              <span className="text-emerald-700 dark:text-emerald-400">Verified Fix</span>
                            </>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onReopenHistory(rec)}
                        className="shrink-0 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#080C19] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-teal-500/50 dark:hover:border-cyan-500/50 hover:text-teal-700 dark:hover:text-cyan-300 transition-colors whitespace-nowrap"
                      >
                        Reopen
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Recommended Coding Exercises */}
            <div className="lg:col-span-6 rounded-2xl border border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#0D1326] p-6">
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Recommended Coding Exercises
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Personalized drills matched to your debugging patterns
              </p>

              <div className="mt-4 space-y-3">
                {dashboard.recommendedExercises.map((ex) => (
                  <div
                    key={ex.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#080C19] p-4"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="font-mono text-violet-700 dark:text-violet-300">{ex.targetErrorType}</span>
                        <span>·</span>
                        <span>{ex.difficulty}</span>
                        <span>·</span>
                        <span className="capitalize">{ex.language}</span>
                      </div>
                      <h3 className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">{ex.title}</h3>
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{ex.description}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onStartExercise(ex)}
                      className="shrink-0 inline-flex items-center gap-1.5 rounded-lg bg-blue-50 dark:bg-blue-600/20 border border-blue-200 dark:border-blue-500/40 px-3 py-2 text-xs font-semibold text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-600/30 transition-colors whitespace-nowrap"
                    >
                      Practice
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      ) : (
        /* BUG HISTORY VIEW */
        <section aria-label="Bug History" className="rounded-2xl border border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#0D1326] p-6 space-y-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center justify-between">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Bug History Archive
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Revisit previous analyses, inspect corrected patches, or reopen code in the Debugger.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400 dark:text-slate-500" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search title, error, or code..."
                  aria-label="Search bug history"
                  className="rounded-lg border border-slate-300 dark:border-slate-700/80 bg-slate-50 dark:bg-[#060913] pl-8 pr-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:border-teal-500 dark:focus:border-cyan-500 focus:outline-none"
                />
              </div>

              <select
                value={languageFilter}
                onChange={(e) => setLanguageFilter(e.target.value as 'all' | SupportedLanguage)}
                aria-label="Filter history by language"
                className="rounded-lg border border-slate-300 dark:border-slate-700/80 bg-slate-50 dark:bg-[#060913] px-3 py-2 text-xs text-slate-800 dark:text-slate-200 focus:border-teal-500 dark:focus:border-cyan-500 focus:outline-none"
              >
                <option value="all">All Languages</option>
                <option value="python">Python</option>
                <option value="javascript">JavaScript</option>
                <option value="typescript">TypeScript</option>
                <option value="java">Java</option>
                <option value="cpp">C++</option>
              </select>
            </div>
          </div>

          {filteredHistory.length === 0 ? (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#080C19] p-10 text-center">
              <Code2 className="mx-auto h-8 w-8 text-slate-400 dark:text-slate-500" />
              <p className="mt-3 text-sm font-medium text-slate-700 dark:text-slate-300">
                No matching analyses found
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Analyze a snippet in the Debugger or adjust your search filters.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredHistory.map((record) => (
                <div
                  key={record.id}
                  className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#080C19] p-4"
                >
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-semibold text-slate-900 dark:text-white">{record.title}</span>
                      <span className="text-slate-400 dark:text-slate-600">·</span>
                      <span className="font-mono text-teal-700 dark:text-cyan-400 uppercase">{record.language}</span>
                      <span className="text-slate-400 dark:text-slate-600">·</span>
                      <span className="font-mono text-slate-700 dark:text-slate-300">{record.primaryErrorType}</span>
                      <span className="text-slate-400 dark:text-slate-600">·</span>
                      <span className="text-slate-500 dark:text-slate-400 tabular-nums">{record.createdAt.slice(0, 10)}</span>
                    </div>

                    <div className="flex flex-wrap items-center gap-4 text-xs tabular-nums">
                      <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300">
                        <Bug className="h-3.5 w-3.5" />
                        {record.bugsCount} bug(s) detected
                      </span>
                      {record.verified ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Verified Fix Saved
                        </span>
                      ) : (
                        <span className="text-slate-500">Not auto-fixed yet</span>
                      )}
                      <span className="text-slate-600 dark:text-slate-400">
                        Readability: {record.quality?.readability ?? 0}%
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onReopenHistory(record)}
                      className="rounded-lg bg-teal-600 hover:bg-teal-500 dark:bg-blue-600 dark:hover:bg-blue-500 px-3.5 py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap"
                    >
                      Reopen in Debugger
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteRecord(record.id)}
                      aria-label={`Delete ${record.title}`}
                      className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1326] p-2 text-slate-500 dark:text-slate-400 hover:border-red-400 dark:hover:border-red-500/50 hover:text-red-600 dark:hover:text-red-300 transition-colors"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </main>
  );
}

function ImprovementSvgChart({ points }: { points: DashboardData['improvementSeries'] }) {
  const width = 620;
  const height = 210;
  const padLeft = 40;
  const padRight = 20;
  const padTop = 20;
  const padBottom = 32;
  const innerW = width - padLeft - padRight;
  const innerH = height - padTop - padBottom;

  const coords = points.map((p, idx) => {
    const x =
      points.length === 1
        ? padLeft + innerW / 2
        : padLeft + (idx / (points.length - 1)) * innerW;
    const clamped = Math.max(0, Math.min(100, p.readability));
    const y = padTop + ((100 - clamped) / 100) * innerH;
    return { x, y, ...p };
  });

  const pathD = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x} ${c.y}`).join(' ');
  const areaD = `${pathD} L ${coords[coords.length - 1].x} ${padTop + innerH} L ${coords[0].x} ${padTop + innerH} Z`;

  return (
    <div className="mt-5">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-52"
        role="img"
        aria-label="Programming readability improvement chart"
      >
        <defs>
          <linearGradient id="cm-area" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0D9488" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#0D9488" stopOpacity="0.0" />
          </linearGradient>
        </defs>

        {[25, 50, 75, 100].map((val) => {
          const y = padTop + ((100 - val) / 100) * innerH;
          return (
            <g key={val}>
              <line
                x1={padLeft}
                y1={y}
                x2={width - padRight}
                y2={y}
                className="stroke-slate-200 dark:stroke-slate-800"
                strokeDasharray="3 3"
              />
              <text
                x={padLeft - 8}
                y={y + 4}
                textAnchor="end"
                className="fill-slate-400 dark:fill-slate-500"
                fontSize="10"
                fontFamily="JetBrains Mono, monospace"
              >
                {val}
              </text>
            </g>
          );
        })}

        {coords.length > 1 && <path d={areaD} fill="url(#cm-area)" />}
        {coords.length > 1 && (
          <path
            d={pathD}
            fill="none"
            className="stroke-teal-600 dark:stroke-cyan-400"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {coords.map((c, idx) => (
          <g key={idx}>
            <circle
              cx={c.x}
              cy={c.y}
              r="4.5"
              className="fill-white dark:fill-[#060913] stroke-teal-600 dark:stroke-cyan-400"
              strokeWidth="2.5"
            />
            <text
              x={c.x}
              y={height - 10}
              textAnchor="middle"
              className="fill-slate-500 dark:fill-slate-400"
              fontSize="10"
              fontFamily="JetBrains Mono, monospace"
            >
              {c.label}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}
