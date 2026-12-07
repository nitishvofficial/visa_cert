/**
 * VisaCert Studio — App Root Component
 * Separates the public landing page from authentication and the protected CA workspace.
 */

import React, { Suspense, lazy, useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './state/auth-context.tsx';
import { WizardProvider } from './state/wizard-context.tsx';
import { WorkspaceProvider } from './state/workspace-context.tsx';
import { AuthScreen } from './features/auth/AuthScreen.tsx';
import { LandingPage } from './features/landing/LandingPage.tsx';

const WorkspaceShell = lazy(() =>
  import('./app/WorkspaceShell.tsx').then((m) => ({
    default: m.WorkspaceShell,
  }))
);

type UnauthenticatedView = 'landing' | 'auth';
type AuthEntryMode = 'login' | 'signup';

function detectInitialPortalState(): {
  view: UnauthenticatedView;
  mode: AuthEntryMode;
} {
  if (typeof window === 'undefined') {
    return { view: 'landing', mode: 'login' };
  }
  const path = window.location.pathname.toLowerCase();
  const search = window.location.search.toLowerCase();
  const hash = window.location.hash.toLowerCase();

  const isCallbackOrAuthQuery =
    search.includes('mode=') ||
    search.includes('token_hash=') ||
    search.includes('code=') ||
    hash.includes('access_token=') ||
    hash.includes('error=');

  if (path === '/signup') {
    return { view: 'auth', mode: 'signup' };
  }
  if (
    path === '/login' ||
    path === '/auth' ||
    path === '/reset' ||
    isCallbackOrAuthQuery
  ) {
    return {
      view: 'auth',
      mode: search.includes('mode=signup') ? 'signup' : 'login',
    };
  }
  return { view: 'landing', mode: 'login' };
}

const AuthenticatedApp: React.FC = () => {
  const { accessMode, user, callbackState } = useAuth();
  const [initialPortal] = useState(detectInitialPortalState);
  const [unauthView, setUnauthView] = useState<UnauthenticatedView>(
    initialPortal.view
  );
  const [authEntryMode, setAuthEntryMode] = useState<AuthEntryMode>(
    initialPortal.mode
  );

  // Always reveal AuthScreen when an email verification / password recovery callback is active
  useEffect(() => {
    if (callbackState.status !== 'idle' || callbackState.targetMode) {
      setUnauthView('auth');
    }
  }, [callbackState.status, callbackState.targetMode]);

  // Redirect away from unauthenticated routes (/signup, /login, /auth, /reset) once session is active
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (accessMode === 'authenticated' || accessMode === 'guest') {
      const path = window.location.pathname.toLowerCase();
      if (path === '/signup' || path === '/login' || path === '/auth' || path === '/reset') {
        window.history.replaceState(null, '', '/');
      }
    }
  }, [accessMode]);

  // Keep browser Back/Forward navigation synchronized between public landing & auth routes
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handlePopState = () => {
      const next = detectInitialPortalState();
      setUnauthView(next.view);
      setAuthEntryMode(next.mode);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigateToAuth = (mode: AuthEntryMode) => {
    setAuthEntryMode(mode);
    setUnauthView('auth');
    if (typeof window !== 'undefined') {
      const targetPath = mode === 'signup' ? '/signup' : '/login';
      if (window.location.pathname !== targetPath) {
        window.history.pushState(null, '', targetPath);
      }
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  };

  const navigateToLanding = () => {
    setUnauthView('landing');
    if (typeof window !== 'undefined') {
      if (window.location.pathname !== '/') {
        window.history.pushState(null, '', '/');
      }
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  };

  if (accessMode === 'loading') {
    return (
      <div className="min-h-screen bg-[#F5F5F7] flex items-center justify-center p-6">
        <div className="px-6 py-4 rounded-[16px] bg-white border border-[#E5E5EA] text-sm text-[#6E6E73] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          Verifying practitioner session...
        </div>
      </div>
    );
  }

  if (accessMode === 'unauthenticated') {
    if (unauthView === 'auth') {
      return (
        <AuthScreen
          initialMode={authEntryMode}
          onBackToHome={navigateToLanding}
        />
      );
    }

    return (
      <LandingPage
        onSignIn={() => navigateToAuth('login')}
        onGetStarted={() => navigateToAuth('signup')}
      />
    );
  }

  const scopeKey = user?.id || 'guest';

  return (
    <WizardProvider key={`wiz-${scopeKey}`}>
      <WorkspaceProvider key={`ws-${scopeKey}`}>
        <Suspense
          fallback={
            <div className="min-h-screen bg-[#F5F5F7] flex items-center justify-center p-6">
              <div className="px-6 py-4 rounded-[16px] bg-white border border-[#E5E5EA] text-sm text-[#6E6E73] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
                Loading practice workspace...
              </div>
            </div>
          }
        >
          <WorkspaceShell />
        </Suspense>
      </WorkspaceProvider>
    </WizardProvider>
  );
};

export const App: React.FC = () => {
  return (
    <AuthProvider>
      <AuthenticatedApp />
    </AuthProvider>
  );
};

export default App;
