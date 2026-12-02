/**
 * VisaCert Studio — Authentication Context
 * Manages server-backed HttpOnly cookie sessions cleanly with zero password storage in browser.
 */

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { ApiError, authApi, type AuthUser } from '../infrastructure/api/client.ts';
import { clearDraftFromSessionStorage } from './storage.ts';
import { clearWorkspaceStore } from '../infrastructure/storage/workspace-store.ts';
import {
  hasProcessedCallback,
  markCallbackProcessed,
  parseSupabaseCallback,
  scrubCallbackFromHistory,
  type ParsedSupabaseCallback,
} from '../features/auth/supabase-callback.ts';

export type AccessMode = 'loading' | 'unauthenticated' | 'authenticated' | 'guest';

export interface AuthCallbackState {
  status: 'idle' | 'signup_verified' | 'recovery_ready' | 'otp_pending' | 'error';
  targetMode?: 'login' | 'signup' | 'verify' | 'reset';
  notice?: string;
  error?: string;
  recoveryAccessToken?: string;
  otpToken?: string;
  verifiedEmail?: string;
}

export interface AuthContextValue {
  accessMode: AccessMode;
  user: AuthUser | null;
  authError: string | null;
  callbackState: AuthCallbackState;
  clearCallbackState: () => void;
  refreshSession: () => Promise<void>;
  signIn: (email: string, password: string, rememberMe: boolean) => Promise<void>;
  enterGuestMode: () => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const IDLE_CALLBACK_STATE: AuthCallbackState = { status: 'idle' };
const inFlightCallbackRuns = new Map<string, Promise<AuthCallbackState>>();
let lastInMemoryCallbackOutcome: AuthCallbackState | null = null;

async function resolveAuthCallbackOnce(parsed: ParsedSupabaseCallback): Promise<AuthCallbackState> {
  if (parsed.status === 'none') {
    if (lastInMemoryCallbackOutcome) {
      return lastInMemoryCallbackOutcome;
    }
    return parsed.requestedViewMode
      ? { status: 'idle', targetMode: parsed.requestedViewMode }
      : IDLE_CALLBACK_STATE;
  }

  if (hasProcessedCallback(parsed.fingerprint)) {
    if (typeof window !== 'undefined') {
      scrubCallbackFromHistory(window.location, window.history, parsed.cleanRelativeUrl);
    }
    return lastInMemoryCallbackOutcome || IDLE_CALLBACK_STATE;
  }

  const existing = inFlightCallbackRuns.get(parsed.fingerprint);
  if (existing) {
    return existing;
  }

  const promise = (async (): Promise<AuthCallbackState> => {
    let outcome: AuthCallbackState;
    try {
      if (parsed.status === 'ready') {
        if (parsed.authType === 'signup') {
          const res = await authApi.verifyEmail({
            accessToken: parsed.accessToken,
            type: 'signup',
          });
          outcome = {
            status: 'signup_verified',
            targetMode: 'login',
            verifiedEmail: res.email,
            notice: 'Email verified successfully via Supabase confirmation link. You may now sign in.',
          };
        } else {
          const res = await authApi.validateRecoveryToken(parsed.accessToken);
          outcome = {
            status: 'recovery_ready',
            targetMode: 'reset',
            recoveryAccessToken: parsed.accessToken,
            verifiedEmail: res.email,
            notice: res.email
              ? `Recovery session verified for ${res.email}. Set your new password below.`
              : 'Recovery session verified via email link. Set your new password below.',
          };
        }
      } else if (parsed.status === 'ready_otp') {
        outcome = {
          status: 'otp_pending',
          targetMode: parsed.authType === 'recovery' ? 'reset' : 'verify',
          otpToken: parsed.tokenHash,
        };
      } else {
        outcome = {
          status: 'error',
          targetMode: parsed.authType === 'recovery' ? 'reset' : 'login',
          error: parsed.errorMessage,
        };
      }
    } catch (err) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'Unable to validate Supabase authentication callback link.';
      outcome = {
        status: 'error',
        targetMode: parsed.authType === 'recovery' ? 'reset' : 'login',
        error: msg,
      };
    } finally {
      markCallbackProcessed(parsed.fingerprint);
      if (typeof window !== 'undefined') {
        scrubCallbackFromHistory(window.location, window.history, parsed.cleanRelativeUrl);
      }
      inFlightCallbackRuns.delete(parsed.fingerprint);
    }
    lastInMemoryCallbackOutcome = outcome;
    return outcome;
  })();

  inFlightCallbackRuns.set(parsed.fingerprint, promise);
  return promise;
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [accessMode, setAccessMode] = useState<AccessMode>('loading');
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [callbackState, setCallbackState] = useState<AuthCallbackState>(IDLE_CALLBACK_STATE);

  const clearCallbackState = useCallback(() => {
    lastInMemoryCallbackOutcome = null;
    setCallbackState(IDLE_CALLBACK_STATE);
  }, []);

  const refreshSession = useCallback(async () => {
    try {
      const res = await authApi.getSession();
      if (res.authenticated && res.user) {
        setUser(res.user);
        setAccessMode('authenticated');
        setAuthError(null);
      } else {
        setUser(null);
        setAccessMode('unauthenticated');
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        try {
          const refreshed = await authApi.refresh();
          if (refreshed.authenticated && refreshed.user) {
            setUser(refreshed.user);
            setAccessMode('authenticated');
            setAuthError(null);
            return;
          }
        } catch {
          // Fall through cleanly to unauthenticated state
        }
        setUser(null);
        setAccessMode('unauthenticated');
      } else {
        setUser(null);
        setAccessMode('unauthenticated');
        setAuthError(
          'Unable to reach FastAPI backend server. Start FastAPI or continue as an ephemeral Guest.'
        );
      }
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const bootstrapAuth = async () => {
      if (typeof window !== 'undefined') {
        const parsed = parseSupabaseCallback(window.location);
        if (parsed.status !== 'none' || lastInMemoryCallbackOutcome !== null) {
          const outcome = await resolveAuthCallbackOnce(parsed);
          if (cancelled) return;
          if (outcome.status !== 'idle') {
            setCallbackState(outcome);
            setUser(null);
            setAccessMode('unauthenticated');
            setAuthError(null);
            return;
          }
        } else if (parsed.requestedViewMode) {
          setCallbackState({ status: 'idle', targetMode: parsed.requestedViewMode });
        }
      }
      if (!cancelled) {
        await refreshSession();
      }
    };
    const handleHashChange = () => {
      if (cancelled || typeof window === 'undefined') return;
      const parsed = parseSupabaseCallback(window.location);
      if (parsed.status === 'none') return;
      void resolveAuthCallbackOnce(parsed).then((outcome) => {
        if (cancelled || outcome.status === 'idle') return;
        setCallbackState(outcome);
        setUser(null);
        setAccessMode('unauthenticated');
        setAuthError(null);
      });
    };

    void bootstrapAuth();
    if (typeof window !== 'undefined') {
      window.addEventListener('hashchange', handleHashChange);
    }
    return () => {
      cancelled = true;
      if (typeof window !== 'undefined') {
        window.removeEventListener('hashchange', handleHashChange);
      }
    };
  }, [refreshSession]);

  const signIn = useCallback(
    async (email: string, password: string, rememberMe: boolean) => {
      const res = await authApi.login({ email, password, rememberMe });
      clearDraftFromSessionStorage();
      clearWorkspaceStore();
      lastInMemoryCallbackOutcome = null;
      setCallbackState(IDLE_CALLBACK_STATE);
      setUser(res.user);
      setAccessMode('authenticated');
      setAuthError(null);
    },
    []
  );

  const enterGuestMode = useCallback(() => {
    lastInMemoryCallbackOutcome = null;
    setCallbackState(IDLE_CALLBACK_STATE);
    setUser(null);
    setAccessMode('guest');
    setAuthError(null);
  }, []);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } catch {
      // Clear local session buffers regardless of network failure
    }
    clearDraftFromSessionStorage();
    clearWorkspaceStore();
    lastInMemoryCallbackOutcome = null;
    setCallbackState(IDLE_CALLBACK_STATE);
    setUser(null);
    setAccessMode('unauthenticated');
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      accessMode,
      user,
      authError,
      callbackState,
      clearCallbackState,
      refreshSession,
      signIn,
      enterGuestMode,
      logout,
    }),
    [
      accessMode,
      user,
      authError,
      callbackState,
      clearCallbackState,
      refreshSession,
      signIn,
      enterGuestMode,
      logout,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an <AuthProvider>');
  }
  return ctx;
}
