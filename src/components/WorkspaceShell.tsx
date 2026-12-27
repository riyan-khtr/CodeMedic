import {
  Bug,
  Compass,
  History,
  Home,
  LayoutDashboard,
  Layers,
  LogOut,
  Menu,
  Moon,
  Sun,
  Terminal,
  X,
} from 'lucide-react';
import { type ReactNode, useState } from 'react';
import type { UserProfile } from '../shared/types';

export type AppView = 'home' | 'debugger' | 'dashboard';
export type ThemeMode = 'light' | 'dark';

interface WorkspaceShellProps {
  activeView: AppView;
  dashboardTab: 'overview' | 'history';
  theme: ThemeMode;
  user: UserProfile | null;
  onNavigate: (view: AppView, opts?: { sectionId?: string; dashboardTab?: 'overview' | 'history' }) => void;
  onToggleTheme: (mode: ThemeMode) => void;
  onOpenAuth: () => void;
  onLogout: () => void;
  children: ReactNode;
}

export function CodeMedicLogo() {
  return (
    <svg
      width="28"
      height="28"
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect width="32" height="32" rx="8" fill="#0F172A" stroke="#1E293B" />
      <path
        d="M14.25 7.5H17.75V14.25H24.5V17.75H17.75V24.5H14.25V17.75H7.5V14.25H14.25V7.5Z"
        fill="url(#cm-cross)"
        fillOpacity="0.28"
      />
      <path
        d="M16 7V25M7 16H25"
        stroke="#14B8A6"
        strokeWidth="2"
        strokeLinecap="round"
        strokeOpacity="0.45"
      />
      <path
        d="M11.5 11.5L7 16L11.5 20.5"
        stroke="#2DD4BF"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M20.5 11.5L25 16L20.5 20.5"
        stroke="#3B82F6"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M17.5 10.5L14.5 21.5" stroke="#F8FAFC" strokeWidth="2" strokeLinecap="round" />
      <defs>
        <linearGradient id="cm-cross" x1="7.5" y1="7.5" x2="24.5" y2="24.5" gradientUnits="userSpaceOnUse">
          <stop stopColor="#14B8A6" />
          <stop offset="1" stopColor="#2563EB" />
        </linearGradient>
      </defs>
    </svg>
  );
}

export function WorkspaceShell({
  activeView,
  dashboardTab,
  theme,
  user,
  onNavigate,
  onToggleTheme,
  onOpenAuth,
  onLogout,
  children,
}: WorkspaceShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleNav = (
    view: AppView,
    opts?: { sectionId?: string; dashboardTab?: 'overview' | 'history' }
  ) => {
    setMobileOpen(false);
    onNavigate(view, opts);
  };

  const breadcrumbLabel =
    activeView === 'home'
      ? 'Overview'
      : activeView === 'debugger'
        ? 'Code Debugger'
        : dashboardTab === 'history'
          ? 'Dashboard / Bug History'
          : 'Dashboard';

  const navItems: Array<{
    id: string;
    label: string;
    icon: typeof Home;
    active: boolean;
    onClick: () => void;
  }> = [
    {
      id: 'home',
      label: 'Home',
      icon: Home,
      active: activeView === 'home',
      onClick: () => handleNav('home'),
    },
    {
      id: 'debugger',
      label: 'Debugger',
      icon: Terminal,
      active: activeView === 'debugger',
      onClick: () => handleNav('debugger'),
    },
    {
      id: 'dashboard',
      label: 'Dashboard',
      icon: LayoutDashboard,
      active: activeView === 'dashboard' && dashboardTab === 'overview',
      onClick: () => handleNav('dashboard', { dashboardTab: 'overview' }),
    },
    {
      id: 'history',
      label: 'Bug History',
      icon: History,
      active: activeView === 'dashboard' && dashboardTab === 'history',
      onClick: () => handleNav('dashboard', { dashboardTab: 'history' }),
    },
  ];

  const sectionShortcuts = [
    {
      id: 'features',
      label: 'Features',
      icon: Layers,
      onClick: () => handleNav('home', { sectionId: 'features' }),
    },
    {
      id: 'how-it-works',
      label: 'How It Works',
      icon: Compass,
      onClick: () => handleNav('home', { sectionId: 'how-it-works' }),
    },
  ];

  const SidebarInner = () => (
    <div className="flex h-full flex-col justify-between bg-white dark:bg-[#090E1C] border-r border-slate-200 dark:border-slate-800/80 px-3.5 py-4">
      <div>
        {/* Brand Wordmark */}
        <button
          type="button"
          onClick={() => handleNav('home')}
          className="flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
        >
          <CodeMedicLogo />
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50">
            CodeMedic
          </span>
        </button>

        {/* Primary Workspace Rail */}
        <nav aria-label="Workspace navigation" className="mt-6 space-y-1">
          <div className="px-2.5 pb-1 text-[11px] font-semibold text-slate-400 dark:text-slate-500">
            Workspace
          </div>
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={item.onClick}
                className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                  item.active
                    ? 'bg-teal-50 text-teal-800 dark:bg-cyan-500/15 dark:text-cyan-300'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-slate-100'
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    item.active
                      ? 'text-teal-600 dark:text-cyan-400'
                      : 'text-slate-400 dark:text-slate-500'
                  }`}
                />
                <span>{item.label}</span>
              </button>
            );
          })}

          <div className="px-2.5 pt-5 pb-1 text-[11px] font-semibold text-slate-400 dark:text-slate-500">
            Product Guide
          </div>
          {sectionShortcuts.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={item.onClick}
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-slate-100 transition-colors whitespace-nowrap"
              >
                <Icon className="h-4 w-4 shrink-0 text-slate-400 dark:text-slate-500" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom Controls: Theme Switcher + Account */}
      <div className="space-y-3 pt-4 border-t border-slate-200 dark:border-slate-800/80">
        {/* Light / Dark Segmented Toggle */}
        <div
          role="group"
          aria-label="Theme preference"
          className="grid grid-cols-2 gap-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-[#060913] p-1"
        >
          <button
            type="button"
            onClick={() => onToggleTheme('light')}
            aria-pressed={theme === 'light'}
            className={`flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              theme === 'light'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <Sun className="h-3.5 w-3.5" />
            Light
          </button>
          <button
            type="button"
            onClick={() => onToggleTheme('dark')}
            aria-pressed={theme === 'dark'}
            className={`flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              theme === 'dark'
                ? 'bg-[#16203C] text-white shadow-sm'
                : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <Moon className="h-3.5 w-3.5" />
            Dark
          </button>
        </div>

        {/* Account Summary */}
        {user ? (
          <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D1326] px-3 py-2">
            <div className="min-w-0">
              <div className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                {user.name}
              </div>
              <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                {user.email}
              </div>
            </div>
            <button
              type="button"
              onClick={onLogout}
              aria-label="Sign out"
              title="Sign Out"
              className="rounded-md p-1.5 text-slate-500 hover:bg-slate-200 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white transition-colors"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              onOpenAuth();
            }}
            className="w-full rounded-lg bg-teal-600 hover:bg-teal-500 dark:bg-blue-600 dark:hover:bg-blue-500 px-3 py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap"
          >
            Login / Sign Up
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900 dark:bg-[#060913] dark:text-slate-100">
      {/* Desktop Persistent IDE Sidebar */}
      <aside className="hidden lg:block w-60 shrink-0 sticky top-0 h-screen">
        <SidebarInner />
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 w-64 max-w-[80vw] h-full">
            <SidebarInner />
          </div>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Contextual Top Utility Bar */}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800/80 bg-white/90 dark:bg-[#060913]/90 backdrop-blur-md px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-label={mobileOpen ? 'Close navigation' : 'Open navigation'}
              className="inline-flex lg:hidden items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1326] p-2 text-slate-700 dark:text-slate-300 min-h-[40px] min-w-[40px]"
            >
              {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>

            <div className="flex items-center gap-2 text-xs sm:text-sm min-w-0">
              <span className="font-semibold text-slate-400 dark:text-slate-500 hidden sm:inline">
                CodeMedic
              </span>
              <span className="text-slate-300 dark:text-slate-700 hidden sm:inline">/</span>
              <span className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                {breadcrumbLabel}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {activeView !== 'debugger' && (
              <button
                type="button"
                onClick={() => handleNav('debugger')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 dark:bg-blue-600 dark:hover:bg-blue-500 px-3.5 py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
              >
                <Bug className="h-3.5 w-3.5" />
                Start Debugging
              </button>
            )}
            {activeView === 'debugger' && !user && (
              <button
                type="button"
                onClick={onOpenAuth}
                className="inline-flex items-center rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1326] px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-slate-400 dark:hover:border-slate-500 transition-colors whitespace-nowrap shrink-0"
              >
                Login / Sign Up
              </button>
            )}
          </div>
        </header>

        <div className="flex-1">{children}</div>
      </div>
    </div>
  );
}
