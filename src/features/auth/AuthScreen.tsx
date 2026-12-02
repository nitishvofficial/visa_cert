/**
 * VisaCert Studio — Production Authentication Views
 * Login, Sign Up (password strength + T&C), Email Verification, Forgot Password, Reset Password,
 * plus optional ephemeral Guest Mode per original Page 1 specification.
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  UserPlus,
} from 'lucide-react';
import { BrandLogo } from '../../components/BrandLogo.tsx';
import { ApiError, authApi, type MailDeliveryInfo } from '../../infrastructure/api/client.ts';
import { useAuth } from '../../state/auth-context.tsx';
import { Button } from '../../components/ui/button.tsx';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui/card.tsx';
import { Input } from '../../components/ui/input.tsx';
import { Badge } from '../../components/ui/badge.tsx';

type AuthViewMode = 'login' | 'signup' | 'verify' | 'reset' | 'forgot';

export interface AuthScreenProps {
  initialMode?: 'login' | 'signup';
  onBackToHome?: () => void;
}

function evaluatePasswordStrength(pw: string) {
  const checks = [
    { label: 'At least 8 characters', ok: pw.length >= 8 },
    { label: 'Uppercase letter (A-Z)', ok: /[A-Z]/.test(pw) },
    { label: 'Lowercase letter (a-z)', ok: /[a-z]/.test(pw) },
    { label: 'Numeric digit (0-9)', ok: /[0-9]/.test(pw) },
    { label: 'Special character (!@#$...)', ok: /[^A-Za-z0-9]/.test(pw) },
  ];
  const score = checks.filter((c) => c.ok).length;
  return { checks, score, valid: score === 5 };
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  initialMode = 'login',
  onBackToHome,
}) => {
  const {
    signIn,
    enterGuestMode,
    authError: serverConnectionError,
    callbackState,
    clearCallbackState,
  } = useAuth();

  const [mode, setMode] = useState<AuthViewMode>(
    callbackState.targetMode || initialMode || 'login'
  );
  const [error, setError] = useState<string | null>(callbackState.error || null);
  const [notice, setNotice] = useState<string | null>(callbackState.notice || null);
  const [submitting, setSubmitting] = useState(false);

  // Login fields
  const [loginEmail, setLoginEmail] = useState(
    callbackState.status === 'signup_verified' && callbackState.verifiedEmail
      ? callbackState.verifiedEmail
      : ''
  );
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPw, setShowLoginPw] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null);

  // Sign Up fields
  const [fullName, setFullName] = useState('');
  const [signupEmail, setSignupEmail] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showSignupPw, setShowSignupPw] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);

  // Email verification / password reset tokens
  const [verifyToken, setVerifyToken] = useState(
    callbackState.targetMode === 'verify' ? callbackState.otpToken || '' : ''
  );
  const [forgotEmail, setForgotEmail] = useState('');
  const [resetToken, setResetToken] = useState(
    callbackState.targetMode === 'reset' ? callbackState.otpToken || '' : ''
  );
  const [recoveryAccessToken, setRecoveryAccessToken] = useState(
    callbackState.recoveryAccessToken || ''
  );
  const [resetPasswordVal, setResetPasswordVal] = useState('');
  const [resetConfirmVal, setResetConfirmVal] = useState('');
  const [mailStatus, setMailStatus] = useState<MailDeliveryInfo | null>(null);

  useEffect(() => {
    if (callbackState.status === 'idle' && !callbackState.targetMode) {
      setMode(initialMode);
    }
  }, [initialMode, callbackState.status, callbackState.targetMode]);

  useEffect(() => {
    if (callbackState.status === 'idle') {
      if (callbackState.targetMode) {
        setMode(callbackState.targetMode);
      }
      return;
    }
    if (callbackState.targetMode) {
      setMode(callbackState.targetMode);
    }
    if (callbackState.status === 'signup_verified') {
      setError(null);
      setNotice(callbackState.notice || 'Email verified successfully. Please sign in.');
      if (callbackState.verifiedEmail) {
        setLoginEmail(callbackState.verifiedEmail);
      }
    } else if (callbackState.status === 'recovery_ready') {
      setError(null);
      setNotice(callbackState.notice || 'Recovery link verified. Set your new password below.');
      setRecoveryAccessToken(callbackState.recoveryAccessToken || '');
      setResetToken('');
    } else if (callbackState.status === 'otp_pending') {
      setError(null);
      if (callbackState.targetMode === 'verify') {
        setVerifyToken(callbackState.otpToken || '');
      } else if (callbackState.targetMode === 'reset') {
        setResetToken(callbackState.otpToken || '');
      }
    } else if (callbackState.status === 'error') {
      setNotice(null);
      setRecoveryAccessToken('');
      setError(callbackState.error || 'Authentication callback verification failed.');
    }
  }, [callbackState]);

  const pwStrength = useMemo(
    () => evaluatePasswordStrength(signupPassword),
    [signupPassword]
  );

  const resetFeedback = () => {
    setError(null);
    setNotice(null);
    setMailStatus(null);
    clearCallbackState();
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    resetFeedback();
    setUnverifiedEmail(null);
    setSubmitting(true);
    try {
      await signIn(loginEmail.trim(), loginPassword, rememberMe);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'EMAIL_NOT_VERIFIED') {
        setUnverifiedEmail(loginEmail.trim());
      }
      setError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    resetFeedback();
    if (!pwStrength.valid) {
      setError('Please satisfy all password strength requirements.');
      return;
    }
    if (signupPassword !== confirmPassword) {
      setError('Password and Confirm Password must match.');
      return;
    }
    if (!acceptedTerms) {
      setError('You must accept the Terms of Service and Privacy Policy.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await authApi.signup({
        fullName: fullName.trim(),
        email: signupEmail.trim(),
        password: signupPassword,
        confirmPassword,
        acceptedTerms,
      });
      setMailStatus(res.mailDelivery);
      setLoginEmail(signupEmail.trim());
      setNotice(
        res.mailDelivery.delivered
          ? `Account created. A verification email has been sent to ${res.user.email}.`
          : `Account created for ${res.user.email}. SMTP is not configured on this server; configure SMTP env vars to deliver external verification emails.`
      );
      setMode('verify');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Account creation failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    resetFeedback();
    setSubmitting(true);
    try {
      await authApi.verifyEmail(verifyToken.trim());
      setNotice('Email verified successfully. You may now sign in with your credentials.');
      setMode('login');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendVerification = async () => {
    if (!unverifiedEmail) return;
    resetFeedback();
    setSubmitting(true);
    try {
      const res = await authApi.resendVerification(unverifiedEmail);
      if (res.mailDelivery) setMailStatus(res.mailDelivery);
      setNotice('Verification request processed. Check your email or enter your verification token.');
      setMode('verify');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to resend verification.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    resetFeedback();
    setSubmitting(true);
    try {
      const res = await authApi.forgotPassword(forgotEmail.trim());
      if (res.mailDelivery) setMailStatus(res.mailDelivery);
      setNotice(res.message);
      setMode('reset');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Password reset request failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    resetFeedback();
    if (resetPasswordVal !== resetConfirmVal) {
      setError('New passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      await authApi.resetPassword({
        token: recoveryAccessToken ? undefined : resetToken.trim() || undefined,
        accessToken: recoveryAccessToken || undefined,
        newPassword: resetPasswordVal,
        confirmPassword: resetConfirmVal,
      });
      setRecoveryAccessToken('');
      setResetToken('');
      setResetPasswordVal('');
      setResetConfirmVal('');
      clearCallbackState();
      setNotice('Password updated cleanly. Please sign in with your new password.');
      setMode('login');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reset password.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F5F7] text-[#1D1D1F] flex flex-col justify-center items-center p-4 sm:p-8">
      <div className="w-full max-w-md space-y-5">
        {onBackToHome && (
          <div>
            <button
              type="button"
              onClick={onBackToHome}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#475569] hover:text-[#0F1E36] cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to VisaCert Studio overview
            </button>
          </div>
        )}

        {/* Practice Brand Header */}
        <div className="text-center space-y-2">
          <BrandLogo size="lg" tone="light" className="mx-auto" />
          <h1 className="text-2xl font-bold tracking-tight text-[#1D1D1F]">
            VisaCert Studio
          </h1>
          <p className="text-xs text-[#6E6E73]">
            Chartered Accountant Practice Portal — Financial Capacity &amp; Net Worth Certificates
          </p>
        </div>

        {(serverConnectionError || error) && (
          <div
            role="alert"
            className="p-3.5 rounded-[14px] border border-[#F7C6CC] bg-[#FFECEF] text-xs text-[#D70015] font-medium space-y-2"
          >
            <div className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error || serverConnectionError}</span>
            </div>
            {unverifiedEmail && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleResendVerification}
                disabled={submitting}
              >
                Resend Verification Email
              </Button>
            )}
          </div>
        )}

        {notice && (
          <div
            role="status"
            aria-live="polite"
            className="p-3.5 rounded-[14px] border border-[#C6EBD0] bg-[#EAF7ED] text-xs text-[#1E7E34] font-medium space-y-1"
          >
            <div className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{notice}</span>
            </div>
            {mailStatus && !mailStatus.delivered && (
              <div className="text-[11px] text-[#9A5B00] pt-1">
                Mailer Status: {mailStatus.mode} ({mailStatus.reason})
              </div>
            )}
          </div>
        )}

        <Card>
          <CardHeader className="pb-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="text-lg">
                {mode === 'login' && 'CA Practitioner Sign In'}
                {mode === 'signup' && 'Create CA Practice Account'}
                {mode === 'verify' && 'Verify Email Address'}
                {mode === 'forgot' && 'Forgot Password'}
                {mode === 'reset' && 'Set New Password'}
              </CardTitle>
              <Badge variant="outline">
                <Lock className="w-3 h-3 mr-1" />
                Server Session
              </Badge>
            </div>
            <CardDescription>
              {mode === 'login' &&
                'Sign in to access your saved CA profiles, client records, and visa certificates.'}
              {mode === 'signup' &&
                'Sign up now to save your information for future usage across sessions.'}
              {mode === 'verify' &&
                'Enter the verification token sent to your registered email address.'}
              {mode === 'forgot' &&
                'Enter your account email to receive a password reset link.'}
              {mode === 'reset' &&
                'Enter your reset token and choose a strong new password.'}
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-4">
            {mode === 'login' && (
              <form onSubmit={handleLogin} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#1D1D1F]" htmlFor="loginEmail">
                    Email Address
                  </label>
                  <Input
                    id="loginEmail"
                    type="email"
                    required
                    autoComplete="email"
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    placeholder="ca.name@firm.in"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-[#1D1D1F]" htmlFor="loginPassword">
                      Password
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        resetFeedback();
                        setMode('forgot');
                      }}
                      className="text-xs font-medium text-[#0071E3] hover:underline cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="relative">
                    <Input
                      id="loginPassword"
                      type={showLoginPw ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowLoginPw((v) => !v)}
                      aria-label={showLoginPw ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-2.5 text-[#86868B] hover:text-[#1D1D1F] cursor-pointer"
                    >
                      {showLoginPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <label className="flex items-center gap-2 text-xs text-[#1D1D1F] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                  />
                  <span>Remember me on this trusted workstation (14-day HttpOnly session)</span>
                </label>

                <Button type="submit" className="w-full" disabled={submitting}>
                  {submitting ? 'Signing In...' : 'Sign In'}
                  <ArrowRight className="w-4 h-4" />
                </Button>

                <div className="pt-2 border-t border-[#E5E5EA] flex items-center justify-between text-xs text-[#6E6E73]">
                  <span>New CA firm or practitioner?</span>
                  <button
                    type="button"
                    onClick={() => {
                      resetFeedback();
                      setMode('signup');
                    }}
                    className="font-semibold text-[#0071E3] hover:underline cursor-pointer"
                  >
                    Sign Up
                  </button>
                </div>
              </form>
            )}

            {mode === 'signup' && (
              <form onSubmit={handleSignup} className="space-y-3.5">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#1D1D1F]" htmlFor="signupFullName">
                    Full Name *
                  </label>
                  <Input
                    id="signupFullName"
                    required
                    autoComplete="name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. CA. Rajeshwar Rao"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#1D1D1F]" htmlFor="signupEmail">
                    Email Address *
                  </label>
                  <Input
                    id="signupEmail"
                    type="email"
                    required
                    autoComplete="email"
                    value={signupEmail}
                    onChange={(e) => setSignupEmail(e.target.value)}
                    placeholder="practitioner@firm.in"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#1D1D1F]" htmlFor="signupPassword">
                    Password *
                  </label>
                  <div className="relative">
                    <Input
                      id="signupPassword"
                      type={showSignupPw ? 'text' : 'password'}
                      required
                      autoComplete="new-password"
                      value={signupPassword}
                      onChange={(e) => setSignupPassword(e.target.value)}
                      placeholder="Strong password"
                      className="pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowSignupPw((v) => !v)}
                      aria-label={showSignupPw ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-2.5 text-[#86868B] hover:text-[#1D1D1F] cursor-pointer"
                    >
                      {showSignupPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <div className="grid grid-cols-1 gap-1 pt-1">
                    {pwStrength.checks.map((c) => (
                      <div
                        key={c.label}
                        className={`text-[11px] flex items-center gap-1.5 ${
                          c.ok ? 'text-[#1E7E34]' : 'text-[#6E6E73]'
                        }`}
                      >
                        <CheckCircle2 className="w-3 h-3 shrink-0" />
                        <span>{c.label}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#1D1D1F]" htmlFor="confirmPassword">
                    Confirm Password *
                  </label>
                  <Input
                    id="confirmPassword"
                    type="password"
                    required
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                  />
                </div>

                <label className="flex items-start gap-2 text-xs text-[#1D1D1F] cursor-pointer pt-1">
                  <input
                    id="acceptedTerms"
                    type="checkbox"
                    checked={acceptedTerms}
                    onChange={(e) => setAcceptedTerms(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span>
                    I accept the Terms of Service and Privacy Policy (client financial records remain private to my practitioner account).
                  </span>
                </label>

                <Button type="submit" className="w-full" disabled={submitting}>
                  <UserPlus className="w-4 h-4" />
                  {submitting ? 'Creating Account...' : 'Create Account'}
                </Button>

                <div className="pt-2 border-t border-[#E5E5EA] flex items-center justify-between text-xs text-[#6E6E73]">
                  <span>Already have an account?</span>
                  <button
                    type="button"
                    onClick={() => {
                      resetFeedback();
                      setMode('login');
                    }}
                    className="font-semibold text-[#0071E3] hover:underline cursor-pointer"
                  >
                    Sign In
                  </button>
                </div>
              </form>
            )}

            {mode === 'verify' && (
              <form onSubmit={handleVerifyEmail} className="space-y-3.5">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#1D1D1F]" htmlFor="verifyToken">
                    Email Verification Token *
                  </label>
                  <Input
                    id="verifyToken"
                    required
                    value={verifyToken}
                    onChange={(e) => setVerifyToken(e.target.value)}
                    placeholder="Paste verification token from your email"
                    className="font-mono text-xs"
                  />
                </div>
                <Button type="submit" className="w-full" disabled={submitting}>
                  <Mail className="w-4 h-4" />
                  {submitting ? 'Verifying...' : 'Verify Email'}
                </Button>
                <div className="text-center">
                  <button
                    type="button"
                    onClick={() => {
                      resetFeedback();
                      setMode('login');
                    }}
                    className="text-xs font-semibold text-[#0071E3] hover:underline cursor-pointer"
                  >
                    Back to Sign In
                  </button>
                </div>
              </form>
            )}

            {mode === 'forgot' && (
              <form onSubmit={handleForgotPassword} className="space-y-3.5">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#1D1D1F]" htmlFor="forgotEmail">
                    Account Email Address *
                  </label>
                  <Input
                    id="forgotEmail"
                    type="email"
                    required
                    value={forgotEmail}
                    onChange={(e) => setForgotEmail(e.target.value)}
                    placeholder="practitioner@firm.in"
                  />
                </div>
                <Button type="submit" className="w-full" disabled={submitting}>
                  <KeyRound className="w-4 h-4" />
                  {submitting ? 'Sending Reset Email...' : 'Send Password Reset Email'}
                </Button>
                <div className="flex justify-between text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      resetFeedback();
                      setMode('reset');
                    }}
                    className="text-[#6E6E73] hover:underline cursor-pointer"
                  >
                    Already have a reset token?
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      resetFeedback();
                      setMode('login');
                    }}
                    className="font-semibold text-[#0071E3] hover:underline cursor-pointer"
                  >
                    Back to Sign In
                  </button>
                </div>
              </form>
            )}

            {mode === 'reset' && (
              <form onSubmit={handleResetPassword} className="space-y-3.5">
                {recoveryAccessToken ? (
                  <div className="p-2.5 rounded-[12px] bg-emerald-50 border border-emerald-200 text-xs text-[#1E7E34]">
                    Verified Supabase recovery session active. Enter your new password below.
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-[#1D1D1F]" htmlFor="resetToken">
                      Reset Token *
                    </label>
                    <Input
                      id="resetToken"
                      required
                      value={resetToken}
                      onChange={(e) => setResetToken(e.target.value)}
                      placeholder="Paste password reset token"
                      className="font-mono text-xs"
                    />
                  </div>
                )}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#1D1D1F]" htmlFor="resetNewPw">
                    New Password *
                  </label>
                  <Input
                    id="resetNewPw"
                    type="password"
                    required
                    value={resetPasswordVal}
                    onChange={(e) => setResetPasswordVal(e.target.value)}
                    placeholder="Minimum 8 chars, mixed case, digit & symbol"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#1D1D1F]" htmlFor="resetConfirmPw">
                    Confirm New Password *
                  </label>
                  <Input
                    id="resetConfirmPw"
                    type="password"
                    required
                    value={resetConfirmVal}
                    onChange={(e) => setResetConfirmVal(e.target.value)}
                    placeholder="Re-enter new password"
                  />
                </div>
                <Button type="submit" className="w-full" disabled={submitting}>
                  {submitting ? 'Updating Password...' : 'Reset Password'}
                </Button>
                <div className="text-center">
                  <button
                    type="button"
                    onClick={() => {
                      resetFeedback();
                      setMode('login');
                    }}
                    className="text-xs font-semibold text-[#0071E3] hover:underline cursor-pointer"
                  >
                    Back to Sign In
                  </button>
                </div>
              </form>
            )}

            {/* Ephemeral Guest Access Option (Original Page 1 Blueprint) */}
            <div className="pt-3 border-t border-[#E5E5EA] space-y-2">
              <div className="p-3.5 rounded-[12px] bg-[#F5F5F7] border border-[#E5E5EA] text-[11px] text-[#6E6E73] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <span>Need quick single-session preparation without saving?</span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={enterGuestMode}
                  className="w-full sm:w-auto shrink-0"
                >
                  Continue as Guest
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};
