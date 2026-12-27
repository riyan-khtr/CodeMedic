/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { AuthModal } from './components/AuthModal';
import { DashboardPage } from './components/DashboardPage';
import { DebuggerWorkspace } from './components/DebuggerWorkspace';
import { LandingPage } from './components/LandingPage';
import { type AppView, type ThemeMode, WorkspaceShell } from './components/WorkspaceShell';
import { CODE_SAMPLES } from './data/samples';
import type {
  AnalysisResponse,
  HistoryRecord,
  RecommendedExercise,
  SupportedLanguage,
  UserProfile,
} from './shared/types';

export default function App() {
  const [activeView, setActiveView] = useState<AppView>(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1' || params.get('view') === 'debugger') {
      return 'debugger';
    }
    if (params.get('view') === 'dashboard') {
      return 'dashboard';
    }
    return 'home';
  });

  const [dashboardTab, setDashboardTab] = useState<'overview' | 'history'>('overview');

  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      const saved = window.localStorage.getItem('codemedic_theme');
      if (saved === 'dark' || saved === 'light') return saved;
    } catch {
      // ignore storage errors
    }
    return 'light';
  });

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);

  const [editorCode, setEditorCode] = useState<string>(CODE_SAMPLES[0].code);
  const [editorLanguage, setEditorLanguage] = useState<SupportedLanguage>(CODE_SAMPLES[0].language);
  const [editorTitle, setEditorTitle] = useState<string>(CODE_SAMPLES[0].label);
  const [restoredAnalysis, setRestoredAnalysis] = useState<AnalysisResponse | null>(null);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      window.localStorage.setItem('codemedic_theme', theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  const handleNavigate = (
    view: AppView,
    opts?: { sectionId?: string; dashboardTab?: 'overview' | 'history' }
  ) => {
    setActiveView(view);
    if (opts?.dashboardTab) {
      setDashboardTab(opts.dashboardTab);
    }
    if (view === 'home' && opts?.sectionId) {
      setTimeout(() => {
        const el = document.getElementById(opts.sectionId!);
        el?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  useEffect(() => {
    document.title =
      activeView === 'debugger'
        ? 'Debugger – CodeMedic'
        : activeView === 'dashboard'
          ? 'Dashboard – CodeMedic'
          : 'CodeMedic – Smart Code Bug Detector & Auto Fixer';
  }, [activeView]);

  const handleDemoSignIn = async () => {
    try {
      const res = await fetch('/api/auth/demo', { method: 'POST' });
      const data = await res.json();
      if (res.ok && data.token && data.user) {
        setAuthToken(data.token);
        setUser(data.user);
      }
    } catch {
      // ignore network failure
    }
  };

  const handleReopenHistory = (record: HistoryRecord) => {
    setEditorCode(record.code);
    setEditorLanguage(record.language);
    setEditorTitle(record.title);
    setRestoredAnalysis({
      analysisId: record.id,
      language: record.language,
      totalBugs: record.bugsCount,
      bugs: record.bugs,
      quality: record.quality,
      summary: `Restored analysis from ${record.createdAt.slice(0, 10)} (${record.bugsCount} issue(s)).`,
      analysisSource: record.analysisSource,
      aiAvailable: record.analysisSource === 'ai-and-ast',
    });
    handleNavigate('debugger');
  };

  const handleStartExercise = (exercise: RecommendedExercise) => {
    setEditorCode(exercise.starterCode);
    setEditorLanguage(exercise.language);
    setEditorTitle(exercise.title);
    setRestoredAnalysis(null);
    handleNavigate('debugger');
  };

  return (
    <WorkspaceShell
      activeView={activeView}
      dashboardTab={dashboardTab}
      theme={theme}
      user={user}
      onNavigate={handleNavigate}
      onToggleTheme={setTheme}
      onOpenAuth={() => setAuthModalOpen(true)}
      onLogout={() => {
        setAuthToken(null);
        setUser(null);
      }}
    >
      {activeView === 'home' && (
        <LandingPage
          onNavigate={handleNavigate}
          onTrySampleInDebugger={() => {
            setEditorCode(CODE_SAMPLES[0].code);
            setEditorLanguage('python');
            setEditorTitle(CODE_SAMPLES[0].label);
            setRestoredAnalysis(null);
            handleNavigate('debugger');
          }}
        />
      )}

      {activeView === 'debugger' && (
        <DebuggerWorkspace
          code={editorCode}
          language={editorLanguage}
          title={editorTitle}
          authToken={authToken}
          initialAnalysis={restoredAnalysis}
          onCodeChange={setEditorCode}
          onLanguageChange={setEditorLanguage}
          onTitleChange={setEditorTitle}
        />
      )}

      {activeView === 'dashboard' && (
        <DashboardPage
          user={user}
          authToken={authToken}
          subView={dashboardTab}
          onSubViewChange={setDashboardTab}
          onOpenAuth={() => setAuthModalOpen(true)}
          onDemoSignIn={handleDemoSignIn}
          onReopenHistory={handleReopenHistory}
          onStartExercise={handleStartExercise}
          onGoToDebugger={() => handleNavigate('debugger')}
        />
      )}

      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={(token, profile) => {
          setAuthToken(token);
          setUser(profile);
        }}
      />
    </WorkspaceShell>
  );
}
