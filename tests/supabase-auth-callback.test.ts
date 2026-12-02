import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  hasProcessedCallback,
  markCallbackProcessed,
  parseSupabaseCallback,
  PROCESSED_CALLBACKS_STORAGE_KEY,
  redactAuthTokens,
  scrubCallbackFromHistory,
} from '../src/features/auth/supabase-callback.ts';

function makeFakeJwt(payloadObj: Record<string, unknown>, headerObj: Record<string, unknown> = { alg: 'ES256', typ: 'JWT' }): string {
  const h = Buffer.from(JSON.stringify(headerObj)).toString('base64url');
  const p = Buffer.from(JSON.stringify(payloadObj)).toString('base64url');
  return `${h}.${p}.signature-placeholder`;
}

class MemoryStorage implements Storage {
  private map = new Map<string, string>();
  get length(): number {
    return this.map.size;
  }
  clear(): void {
    this.map.clear();
  }
  getItem(k: string): string | null {
    return this.map.get(k) ?? null;
  }
  key(i: number): string | null {
    return Array.from(this.map.keys())[i] ?? null;
  }
  removeItem(k: string): void {
    this.map.delete(k);
  }
  setItem(k: string, v: string): void {
    this.map.set(k, v);
  }
}

describe('Suite 11: Supabase Auth Callback Parsing, Token Validation, History Scrubbing & Idempotency', () => {
  it('parses valid #access_token=...&type=signup callback and builds clean URL', () => {
    const nowSec = Math.floor(Date.now() / 1000);
    const jwt = makeFakeJwt({ sub: '11111111-1111-1111-1111-111111111111', exp: nowSec + 3600 });

    const parsed = parseSupabaseCallback(
      {
        pathname: '/',
        search: '?mode=verify-email',
        hash: `#access_token=${jwt}&expires_in=3600&refresh_token=rt_secret_123&token_type=bearer&type=signup`,
      },
      nowSec * 1000
    );

    assert.equal(parsed.status, 'ready');
    assert.equal(parsed.authType, 'signup');
    assert.equal(parsed.accessToken, jwt);
    assert.equal(parsed.refreshToken, 'rt_secret_123');
    assert.equal(parsed.cleanRelativeUrl, '/');
    assert.ok(parsed.fingerprint.startsWith('cb-'));
  });

  it('parses valid #access_token=...&type=recovery callback directly without requiring OTP token', () => {
    const nowSec = Math.floor(Date.now() / 1000);
    const jwt = makeFakeJwt({ sub: '22222222-2222-2222-2222-222222222222', exp: nowSec + 1800 });

    const parsed = parseSupabaseCallback(
      {
        pathname: '/',
        search: '?mode=reset-password',
        hash: `#access_token=${jwt}&type=recovery&token_type=bearer`,
      },
      nowSec * 1000
    );

    assert.equal(parsed.status, 'ready');
    assert.equal(parsed.authType, 'recovery');
    assert.equal(parsed.accessToken, jwt);
    assert.equal(parsed.cleanRelativeUrl, '/');
  });

  it('rejects malformed/invalid callback JWT tokens cleanly', () => {
    const parsed = parseSupabaseCallback({
      pathname: '/',
      search: '?mode=verify-email',
      hash: '#access_token=malformed.token&type=signup',
    });

    assert.equal(parsed.status, 'invalid_token');
    assert.equal(parsed.authType, 'signup');
    assert.match(parsed.errorMessage, /malformed/i);
  });

  it('rejects expired callback JWT tokens cleanly', () => {
    const nowSec = Math.floor(Date.now() / 1000);
    const expiredJwt = makeFakeJwt({ sub: '33333333-3333-3333-3333-333333333333', exp: nowSec - 120 });

    const parsed = parseSupabaseCallback(
      {
        pathname: '/',
        search: '?mode=reset-password',
        hash: `#access_token=${expiredJwt}&type=recovery`,
      },
      nowSec * 1000
    );

    assert.equal(parsed.status, 'expired_token');
    assert.equal(parsed.authType, 'recovery');
    assert.match(parsed.errorMessage, /expired/i);
  });

  it('detects missing callback tokens and Supabase error hash redirects', () => {
    const missingRecovery = parseSupabaseCallback({
      pathname: '/',
      search: '',
      hash: '#type=recovery',
    });
    assert.equal(missingRecovery.status, 'missing_token');
    assert.equal(missingRecovery.authType, 'recovery');

    const errorHash = parseSupabaseCallback({
      pathname: '/',
      search: '',
      hash: '#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired&type=recovery',
    });
    assert.equal(errorHash.status, 'error');
    assert.equal(errorHash.authType, 'recovery');
    assert.equal(errorHash.errorCode, 'otp_expired');
    assert.match(errorHash.errorMessage, /invalid or has expired/i);
  });

  it('treats plain ?mode=signup navigation as non-callback UI view hint', () => {
    const plain = parseSupabaseCallback({
      pathname: '/',
      search: '?mode=signup',
      hash: '',
    });
    assert.equal(plain.status, 'none');
    assert.equal(plain.requestedViewMode, 'signup');
  });

  it('scrubs sensitive tokens from history and prevents repeat processing without storing raw JWTs', () => {
    const nowSec = Math.floor(Date.now() / 1000);
    const jwt = makeFakeJwt({ sub: '44444444-4444-4444-4444-444444444444', exp: nowSec + 600 });
    const parsed = parseSupabaseCallback(
      {
        pathname: '/',
        search: '?mode=reset-password',
        hash: `#access_token=${jwt}&type=recovery`,
      },
      nowSec * 1000
    );
    assert.equal(parsed.status, 'ready');

    let replacedUrl: string | URL | null | undefined = null;
    const scrubbed = scrubCallbackFromHistory(
      {
        pathname: '/',
        search: '?mode=reset-password',
        hash: `#access_token=${jwt}&type=recovery`,
      },
      {
        replaceState: (_data, _unused, url) => {
          replacedUrl = url;
        },
      },
      parsed.cleanRelativeUrl
    );
    assert.equal(scrubbed, true);
    assert.equal(replacedUrl, '/');

    const store = new MemoryStorage();
    assert.equal(hasProcessedCallback(parsed.fingerprint, store), false);
    markCallbackProcessed(parsed.fingerprint, store);
    assert.equal(hasProcessedCallback(parsed.fingerprint, store), true);

    const persisted = store.getItem(PROCESSED_CALLBACKS_STORAGE_KEY) || '';
    assert.ok(!persisted.includes(jwt), 'sessionStorage must never persist raw JWT tokens');

    const sanitizedLog = redactAuthTokens(
      `callback #access_token=${jwt}&refresh_token=secret_rt`
    );
    assert.ok(!sanitizedLog.includes(jwt));
    assert.ok(!sanitizedLog.includes('secret_rt'));
    assert.match(sanitizedLog, /\[REDACTED\]/);
  });
});
