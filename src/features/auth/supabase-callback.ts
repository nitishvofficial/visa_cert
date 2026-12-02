/**
 * VisaCert Studio — Supabase Auth Callback Parser & Token Hygiene Helpers
 * Handles hash-fragment (#access_token=...&type=signup|recovery) and query callbacks safely
 * without ever persisting raw tokens to storage or printing them in application logs.
 */

export type SupabaseCallbackKind = 'signup' | 'recovery';

export type ParsedSupabaseCallback =
  | {
      status: 'none';
      requestedViewMode?: 'login' | 'signup' | 'verify' | 'reset';
      cleanRelativeUrl: string;
    }
  | {
      status: 'ready';
      authType: SupabaseCallbackKind;
      accessToken: string;
      refreshToken: string;
      tokenHash: string;
      cleanRelativeUrl: string;
      fingerprint: string;
    }
  | {
      status: 'ready_otp';
      authType: SupabaseCallbackKind;
      tokenHash: string;
      cleanRelativeUrl: string;
      fingerprint: string;
    }
  | {
      status: 'error' | 'invalid_token' | 'expired_token' | 'missing_token';
      authType: SupabaseCallbackKind;
      errorCode?: string;
      errorMessage: string;
      cleanRelativeUrl: string;
      fingerprint: string;
    };

export const PROCESSED_CALLBACKS_STORAGE_KEY = 'visacert_processed_auth_callbacks_v1';

const CALLBACK_HASH_KEYS = new Set([
  'access_token',
  'refresh_token',
  'expires_at',
  'expires_in',
  'token_type',
  'type',
  'error',
  'error_code',
  'error_description',
]);

const CALLBACK_SEARCH_KEYS = new Set([
  'token_hash',
  'token',
  'type',
  'code',
  'error',
  'error_code',
  'error_description',
  'mode',
]);

/** Replace sensitive URL or JWT tokens with [REDACTED] before formatting safe diagnostic strings. */
export function redactAuthTokens(input: string): string {
  return input
    .replace(
      /(access_token|refresh_token|token_hash|token|code)=([^&#\s]+)/gi,
      '$1=[REDACTED]'
    )
    .replace(/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{4,}\b/g, '[REDACTED_JWT]');
}

/** Deterministic non-reversible 64-bit hex fingerprint (never stores raw JWT or OTP bytes). */
export function computeCallbackFingerprint(parts: string[]): string {
  const joined = parts.join('|');
  let h1 = 0x811c9dc5;
  let h2 = 0x811c9dc5 ^ 0x9e3779b9;
  for (let i = 0; i < joined.length; i += 1) {
    const code = joined.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= (code + i) & 0xff;
    h2 = Math.imul(h2, 0x01000193);
  }
  return `cb-${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

function decodeBase64UrlJson(segment: string): Record<string, unknown> | null {
  if (!segment || !/^[A-Za-z0-9_-]+$/.test(segment)) {
    return null;
  }
  const padded = segment.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(segment.length / 4) * 4, '=');
  try {
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    const decoded = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    const parsed = JSON.parse(decoded) as unknown;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

export type JwtInspectionResult =
  | { valid: true; sub?: string; exp?: number }
  | { valid: false; reason: 'invalid' | 'expired'; message: string };

/** Perform client-side structural and expiry pre-validation before backend cryptographic verification. */
export function inspectJwtStructureAndExpiry(token: string, nowMs: number = Date.now()): JwtInspectionResult {
  const trimmed = token.trim();
  const segments = trimmed.split('.');
  if (segments.length !== 3 || segments.some((s) => s.length === 0)) {
    return {
      valid: false,
      reason: 'invalid',
      message: 'Authentication callback token is malformed or incomplete.',
    };
  }
  const header = decodeBase64UrlJson(segments[0]);
  const payload = decodeBase64UrlJson(segments[1]);
  if (!header || !payload || typeof header.alg !== 'string') {
    return {
      valid: false,
      reason: 'invalid',
      message: 'Authentication callback token could not be decoded.',
    };
  }
  if (typeof payload.exp === 'number') {
    if (!Number.isFinite(payload.exp) || payload.exp * 1000 <= nowMs) {
      return {
        valid: false,
        reason: 'expired',
        message: 'Authentication callback link has expired. Please request a fresh verification or reset email.',
      };
    }
  }
  return {
    valid: true,
    sub: typeof payload.sub === 'string' ? payload.sub : undefined,
    exp: typeof payload.exp === 'number' ? payload.exp : undefined,
  };
}

function normalizeCallbackKind(
  rawType: string | null,
  rawMode: string | null
): SupabaseCallbackKind | null {
  const t = (rawType || '').trim().toLowerCase();
  if (t === 'signup' || t === 'email') return 'signup';
  if (t === 'recovery') return 'recovery';
  const m = (rawMode || '').trim().toLowerCase();
  if (m === 'verify-email') return 'signup';
  if (m === 'reset-password') return 'recovery';
  return null;
}

function buildCleanRelativeUrl(pathname: string, searchParams: URLSearchParams): string {
  const kept = new URLSearchParams();
  for (const [k, v] of searchParams.entries()) {
    if (!CALLBACK_SEARCH_KEYS.has(k.toLowerCase())) {
      kept.append(k, v);
    }
  }
  const qs = kept.toString();
  const safePath = pathname && pathname.startsWith('/') ? pathname : '/';
  return qs ? `${safePath}?${qs}` : safePath;
}

/** Parse Supabase redirect query/hash fragments into a typed, sanitized callback descriptor. */
export function parseSupabaseCallback(
  locationLike: { pathname?: string; search?: string; hash?: string },
  nowMs: number = Date.now()
): ParsedSupabaseCallback {
  const pathname = locationLike.pathname || '/';
  const rawSearch = (locationLike.search || '').replace(/^\?/, '');
  const rawHash = (locationLike.hash || '').replace(/^#/, '');

  const searchParams = new URLSearchParams(rawSearch);
  const hashParams = new URLSearchParams(rawHash);
  const cleanRelativeUrl = buildCleanRelativeUrl(pathname, searchParams);

  const hasHashCallbackKeys = Array.from(hashParams.keys()).some((k) =>
    CALLBACK_HASH_KEYS.has(k.toLowerCase())
  );
  const hasTokenQuery = Boolean(searchParams.get('token_hash') || searchParams.get('token'));
  const hasErrorParams = Boolean(
    hashParams.get('error') ||
      hashParams.get('error_code') ||
      hashParams.get('error_description') ||
      searchParams.get('error') ||
      searchParams.get('error_code') ||
      searchParams.get('error_description')
  );

  const modeParam = (searchParams.get('mode') || '').trim().toLowerCase();
  const inferredKind = normalizeCallbackKind(
    hashParams.get('type') || searchParams.get('type'),
    modeParam
  );

  if (hasErrorParams) {
    const errorCode =
      (hashParams.get('error_code') || searchParams.get('error_code') || hashParams.get('error') || searchParams.get('error') || '')
        .trim() || undefined;
    const rawDesc =
      hashParams.get('error_description') ||
      searchParams.get('error_description') ||
      'Authentication link is invalid or has expired.';
    return {
      status: 'error',
      authType: inferredKind || 'signup',
      errorCode,
      errorMessage: rawDesc,
      cleanRelativeUrl,
      fingerprint: computeCallbackFingerprint(['error', inferredKind || 'signup', errorCode || '', rawDesc]),
    };
  }

  // Plain UI navigation hints without tokens/hash fragments (e.g. /?mode=signup)
  if (!hasHashCallbackKeys && !hasTokenQuery) {
    let requestedViewMode: 'login' | 'signup' | 'verify' | 'reset' | undefined;
    if (modeParam === 'signup') requestedViewMode = 'signup';
    else if (modeParam === 'verify-email') requestedViewMode = 'verify';
    else if (modeParam === 'reset-password') requestedViewMode = 'reset';
    return { status: 'none', requestedViewMode, cleanRelativeUrl };
  }

  const accessToken = (hashParams.get('access_token') || '').trim();
  const refreshToken = (hashParams.get('refresh_token') || '').trim();
  const tokenHash = (searchParams.get('token_hash') || searchParams.get('token') || '').trim();
  const authType: SupabaseCallbackKind = inferredKind || 'signup';

  if (accessToken) {
    const inspected = inspectJwtStructureAndExpiry(accessToken, nowMs);
    if (!inspected.valid) {
      return {
        status: inspected.reason === 'expired' ? 'expired_token' : 'invalid_token',
        authType,
        errorMessage: inspected.message,
        cleanRelativeUrl,
        fingerprint: computeCallbackFingerprint([inspected.reason, authType, String(accessToken.length), accessToken.slice(-10)]),
      };
    }
    return {
      status: 'ready',
      authType,
      accessToken,
      refreshToken,
      tokenHash,
      cleanRelativeUrl,
      fingerprint: computeCallbackFingerprint([authType, inspected.sub || '', String(inspected.exp || ''), accessToken.slice(-12)]),
    };
  }

  if (tokenHash) {
    return {
      status: 'ready_otp',
      authType,
      tokenHash,
      cleanRelativeUrl,
      fingerprint: computeCallbackFingerprint(['otp', authType, String(tokenHash.length), tokenHash.slice(-8)]),
    };
  }

  return {
    status: 'missing_token',
    authType,
    errorMessage:
      authType === 'recovery'
        ? 'Password recovery link is missing its access or reset token. Request a new reset email.'
        : 'Email confirmation link is missing its verification token. Request a new verification email.',
    cleanRelativeUrl,
    fingerprint: computeCallbackFingerprint(['missing', authType, rawHash, rawSearch]),
  };
}

/** Remove sensitive fragments and callback query tokens from the browser address bar/history. */
export function scrubCallbackFromHistory(
  locationLike: { pathname: string; search: string; hash: string },
  historyLike: { replaceState: (data: unknown, unused: string, url?: string | URL | null) => void },
  cleanRelativeUrl: string
): boolean {
  const current = `${locationLike.pathname}${locationLike.search}${locationLike.hash}`;
  if (current === cleanRelativeUrl) return false;
  historyLike.replaceState(null, '', cleanRelativeUrl);
  return true;
}

export function hasProcessedCallback(
  fingerprint: string,
  storage: Pick<Storage, 'getItem'> | null | undefined = typeof window !== 'undefined' ? window.sessionStorage : null
): boolean {
  if (!fingerprint || !storage) return false;
  try {
    const raw = storage.getItem(PROCESSED_CALLBACKS_STORAGE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) && parsed.includes(fingerprint);
  } catch {
    return false;
  }
}

export function markCallbackProcessed(
  fingerprint: string,
  storage: Pick<Storage, 'getItem' | 'setItem'> | null | undefined = typeof window !== 'undefined' ? window.sessionStorage : null
): void {
  if (!fingerprint || !storage) return;
  try {
    const raw = storage.getItem(PROCESSED_CALLBACKS_STORAGE_KEY);
    const prev = raw ? (JSON.parse(raw) as unknown) : [];
    const list = Array.isArray(prev) ? prev.filter((item): item is string => typeof item === 'string') : [];
    if (!list.includes(fingerprint)) {
      const next = [...list.slice(-9), fingerprint];
      storage.setItem(PROCESSED_CALLBACKS_STORAGE_KEY, JSON.stringify(next));
    }
  } catch {
    // Ignore storage quota/disabled errors gracefully
  }
}
