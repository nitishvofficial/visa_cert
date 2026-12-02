/**
 * Project Bala — Production Backend HTTP API Server
 * Handles real authentication (scrypt + HttpOnly sessions + email tokens),
 * strict user-scoped authorization, CA profiles, clients, and certificates.
 * Zero financial figures or passwords are written to application stdout logs.
 */

import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import type { ServerConfig } from './config.ts';
import { dispatchTransactionalEmail } from './mailer.ts';
import {
  applySecurityHeaders,
  generateOpaqueToken,
  hashPassword,
  parseCookies,
  sha256Hex,
  SlidingRateLimiter,
  validatePasswordStrength,
  verifyPassword,
} from './security.ts';

const SESSION_COOKIE_NAME = 'bala_session';
const MAX_BODY_BYTES = 2 * 1024 * 1024;

const SignupBodySchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required (at least 2 characters).').max(120),
  email: z.string().trim().email('Valid email address is required.').max(200),
  password: z.string().min(8).max(128),
  confirmPassword: z.string(),
  acceptedTerms: z.literal(true, {
    message: 'You must accept the Terms of Service and Privacy Policy.',
  }),
});

const LoginBodySchema = z.object({
  email: z.string().trim().email('Valid email address is required.'),
  password: z.string().min(1, 'Password is required.'),
  rememberMe: z.boolean().optional().default(false),
});

const ForgotPasswordSchema = z.object({
  email: z.string().trim().email('Valid email address is required.'),
});

const ResetPasswordSchema = z.object({
  token: z.string().trim().min(16, 'Valid password reset token is required.'),
  newPassword: z.string().min(8).max(128),
  confirmPassword: z.string(),
});

const VerifyEmailSchema = z.object({
  token: z.string().trim().min(16, 'Verification token is required.'),
});

const ClientUpsertSchema = z.object({
  id: z.string().trim().min(1).max(80).optional(),
  displayName: z.string().trim().min(1, 'Client name is required.').max(200),
  primaryPassport: z.string().trim().max(40).optional().default(''),
  cityOrAddress: z.string().trim().max(500).optional().default(''),
  preferredCertificateType: z.enum(['student_visa', 'tourist_visa']).default('student_visa'),
  emailOrContactNote: z.string().trim().max(300).optional().default(''),
});

const CertificateUpsertSchema = z.object({
  clientId: z.string().trim().min(1).max(80),
  title: z.string().trim().min(1).max(250),
  certificateType: z.enum(['student_visa', 'tourist_visa']),
  status: z.enum(['draft', 'data_complete', 'pending_ca_review', 'approved', 'generated']),
  totalAssetsINR: z.number().finite().min(0),
  totalAssetsFC: z.number().finite().min(0),
  currencyCode: z.string().trim().min(3).max(6),
  currencySymbol: z.string().trim().max(8),
  snapshot: z.record(z.string(), z.unknown()),
});

const AuditLogSchema = z.object({
  actor: z.string().trim().min(1).max(120),
  action: z.string().trim().min(1).max(80),
  entityType: z.string().trim().min(1).max(60),
  entityId: z.string().trim().min(1).max(80),
  summary: z.string().trim().min(1).max(300),
});

function sendJson(res: http.ServerResponse, status: number, body: unknown): void {
  applySecurityHeaders(res);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body));
}

function buildSessionCookie(token: string, config: ServerConfig, maxAgeSeconds?: number): string {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'HttpOnly',
    'SameSite=Lax',
    'Path=/',
  ];
  if (config.cookieSecure) parts.push('Secure');
  if (typeof maxAgeSeconds === 'number') {
    parts.push(`Max-Age=${Math.max(0, Math.floor(maxAgeSeconds))}`);
  }
  return parts.join('; ');
}

async function readJsonBody(req: http.IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error('PAYLOAD_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(new Error('INVALID_JSON'));
      }
    });
    req.on('error', reject);
  });
}

function getClientIp(req: http.IncomingMessage): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'unknown';
}

interface AuthenticatedUser {
  id: string;
  fullName: string;
  email: string;
  emailVerified: boolean;
  sessionExpiresAt: string;
}

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

export function createAppServer(config: ServerConfig, db: DatabaseSync): http.Server {
  const authLimiter = new SlidingRateLimiter(20, 15 * 60 * 1000);
  const distDir = path.resolve(process.cwd(), 'dist');

  const resolveSessionUser = (req: http.IncomingMessage, res?: http.ServerResponse): AuthenticatedUser | null => {
    const cookies = parseCookies(req.headers.cookie);
    const rawToken = cookies[SESSION_COOKIE_NAME];
    if (!rawToken) return null;

    const tokenHash = sha256Hex(rawToken);
    const row = db
      .prepare(
        `SELECT s.id AS session_id, s.remember_me, s.expires_at,
                u.id AS user_id, u.full_name, u.email, u.email_verified
         FROM sessions s
         JOIN users u ON u.id = s.user_id
         WHERE s.token_hash = ?`
      )
      .get(tokenHash) as
      | {
          session_id: string;
          remember_me: number;
          expires_at: string;
          user_id: string;
          full_name: string;
          email: string;
          email_verified: number;
        }
      | undefined;

    if (!row) return null;

    const expiresMs = Date.parse(row.expires_at);
    if (!Number.isFinite(expiresMs) || expiresMs <= Date.now()) {
      db.prepare('DELETE FROM sessions WHERE id = ?').run(row.session_id);
      if (res) {
        res.setHeader('Set-Cookie', buildSessionCookie('', config, 0));
      }
      return null;
    }

    // Slide expiry cleanly when below half remaining lifetime
    const ttlMs = row.remember_me
      ? config.rememberMeTtlDays * 24 * 60 * 60 * 1000
      : config.sessionTtlHours * 60 * 60 * 1000;
    let currentExpiresAt = row.expires_at;
    if (expiresMs - Date.now() < ttlMs * 0.5) {
      currentExpiresAt = new Date(Date.now() + ttlMs).toISOString();
      db.prepare('UPDATE sessions SET expires_at = ?, last_seen_at = ? WHERE id = ?').run(
        currentExpiresAt,
        new Date().toISOString(),
        row.session_id
      );
      if (res && row.remember_me) {
        res.setHeader(
          'Set-Cookie',
          buildSessionCookie(rawToken, config, Math.floor(ttlMs / 1000))
        );
      }
    } else {
      db.prepare('UPDATE sessions SET last_seen_at = ? WHERE id = ?').run(
        new Date().toISOString(),
        row.session_id
      );
    }

    return {
      id: row.user_id,
      fullName: row.full_name,
      email: row.email,
      emailVerified: Boolean(row.email_verified),
      sessionExpiresAt: currentExpiresAt,
    };
  };

  return http.createServer(async (req, res) => {
    const method = req.method || 'GET';
    const urlObj = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const pathname = urlObj.pathname;

    try {
      // Static SPA serving when not hitting /api/*
      if (!pathname.startsWith('/api/')) {
        if (fs.existsSync(distDir)) {
          const safeRel = path.normalize(pathname === '/' ? 'index.html' : pathname.slice(1)).replace(/^(\.\.(\/|\\|$))+/, '');
          let filePath = path.join(distDir, safeRel);
          if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
            filePath = path.join(distDir, 'index.html');
          }
          const ext = path.extname(filePath);
          applySecurityHeaders(res);
          res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
          fs.createReadStream(filePath).pipe(res);
          return;
        }
        sendJson(res, 404, { error: 'Frontend build not found. Run npm run dev or npm run build.' });
        return;
      }

      // ------------------------------------------------------------------
      // GET /api/health
      // ------------------------------------------------------------------
      if (method === 'GET' && pathname === '/api/health') {
        db.prepare('SELECT 1 AS ok').get();
        sendJson(res, 200, {
          status: 'ok',
          database: 'sqlite_connected',
          smtpConfigured: config.smtp.configured,
          testOutboxEnabled: Boolean(config.testOutboxDir),
        });
        return;
      }

      // ------------------------------------------------------------------
      // POST /api/auth/signup
      // ------------------------------------------------------------------
      if (method === 'POST' && pathname === '/api/auth/signup') {
        const ip = getClientIp(req);
        const rateCheck = authLimiter.check(`signup:${ip}`);
        if (!rateCheck.allowed) {
          sendJson(res, 429, {
            error: `Too many requests. Try again in ${rateCheck.retryAfterSeconds} seconds.`,
          });
          return;
        }

        const rawBody = await readJsonBody(req);
        const parsed = SignupBodySchema.safeParse(rawBody);
        if (!parsed.success) {
          sendJson(res, 400, { error: parsed.error.issues[0]?.message || 'Invalid signup data.' });
          return;
        }

        const { fullName, email, password, confirmPassword } = parsed.data;
        if (password !== confirmPassword) {
          sendJson(res, 400, { error: 'Password and Confirm Password do not match.' });
          return;
        }

        const strength = validatePasswordStrength(password);
        if (!strength.valid) {
          sendJson(res, 400, { error: strength.errors.join(' ') });
          return;
        }

        const normalizedEmail = email.toLowerCase();
        const existing = db
          .prepare('SELECT id FROM users WHERE email = ?')
          .get(normalizedEmail) as { id: string } | undefined;

        if (existing) {
          sendJson(res, 409, {
            error: 'An account with this email address already exists.',
          });
          return;
        }

        const userId = `usr_${generateOpaqueToken(12)}`;
        const passwordHash = await hashPassword(password);
        const now = new Date().toISOString();

        db.prepare(
          `INSERT INTO users (id, full_name, email, password_hash, email_verified, terms_accepted_at, created_at, updated_at)
           VALUES (?, ?, ?, ?, 0, ?, ?, ?)`
        ).run(userId, fullName, normalizedEmail, passwordHash, now, now, now);

        const rawVerifyToken = generateOpaqueToken(24);
        const verifyExpiresAt = new Date(
          Date.now() + config.emailVerifyTtlMinutes * 60 * 1000
        ).toISOString();

        db.prepare(
          `INSERT INTO verification_tokens (id, user_id, token_hash, purpose, expires_at, created_at)
           VALUES (?, ?, ?, 'email_verify', ?, ?)`
        ).run(
          `tok_${generateOpaqueToken(8)}`,
          userId,
          sha256Hex(rawVerifyToken),
          verifyExpiresAt,
          now
        );

        const verifyUrl = `${config.appBaseUrl}/?mode=verify-email&token=${encodeURIComponent(rawVerifyToken)}`;
        const mailDelivery = await dispatchTransactionalEmail(config, {
          to: normalizedEmail,
          subject: 'Verify your Project Bala (VisaCert Studio) account',
          text: `Hello ${fullName},\n\nPlease verify your email address to activate your Project Bala CA workspace:\n${verifyUrl}\n\nVerification Token: ${rawVerifyToken}\nExpires in ${config.emailVerifyTtlMinutes} minutes.`,
          html: `<p>Hello ${fullName},</p><p>Verify your email address: <a href="${verifyUrl}">Verify Email</a></p><p>Token: <code>${rawVerifyToken}</code></p>`,
        });

        sendJson(res, 201, {
          user: {
            id: userId,
            fullName,
            email: normalizedEmail,
            emailVerified: false,
          },
          emailVerificationRequired: true,
          mailDelivery,
        });
        return;
      }

      // ------------------------------------------------------------------
      // POST /api/auth/verify-email
      // ------------------------------------------------------------------
      if (method === 'POST' && pathname === '/api/auth/verify-email') {
        const rawBody = await readJsonBody(req);
        const parsed = VerifyEmailSchema.safeParse(rawBody);
        if (!parsed.success) {
          sendJson(res, 400, { error: parsed.error.issues[0]?.message || 'Invalid token.' });
          return;
        }

        const tokenHash = sha256Hex(parsed.data.token);
        const row = db
          .prepare(
            `SELECT id, user_id, expires_at, consumed_at
             FROM verification_tokens
             WHERE token_hash = ? AND purpose = 'email_verify'`
          )
          .get(tokenHash) as
          | { id: string; user_id: string; expires_at: string; consumed_at: string | null }
          | undefined;

        if (!row || row.consumed_at) {
          sendJson(res, 400, { error: 'Verification link or token is invalid or already used.' });
          return;
        }

        if (Date.parse(row.expires_at) <= Date.now()) {
          sendJson(res, 400, { error: 'Verification token has expired. Request a new email.' });
          return;
        }

        const now = new Date().toISOString();
        db.prepare('UPDATE users SET email_verified = 1, updated_at = ? WHERE id = ?').run(
          now,
          row.user_id
        );
        db.prepare('UPDATE verification_tokens SET consumed_at = ? WHERE id = ?').run(now, row.id);

        sendJson(res, 200, { verified: true });
        return;
      }

      // ------------------------------------------------------------------
      // POST /api/auth/resend-verification
      // ------------------------------------------------------------------
      if (method === 'POST' && pathname === '/api/auth/resend-verification') {
        const rawBody = await readJsonBody(req);
        const parsed = ForgotPasswordSchema.safeParse(rawBody);
        if (!parsed.success) {
          sendJson(res, 400, { error: parsed.error.issues[0]?.message || 'Valid email required.' });
          return;
        }

        const email = parsed.data.email.toLowerCase();
        const user = db
          .prepare('SELECT id, full_name, email_verified FROM users WHERE email = ?')
          .get(email) as { id: string; full_name: string; email_verified: number } | undefined;

        if (!user || user.email_verified) {
          sendJson(res, 200, {
            ok: true,
            message: 'If the account is pending verification, a fresh link has been prepared.',
          });
          return;
        }

        const rawVerifyToken = generateOpaqueToken(24);
        const now = new Date().toISOString();
        const expiresAt = new Date(
          Date.now() + config.emailVerifyTtlMinutes * 60 * 1000
        ).toISOString();

        db.prepare(
          `INSERT INTO verification_tokens (id, user_id, token_hash, purpose, expires_at, created_at)
           VALUES (?, ?, ?, 'email_verify', ?, ?)`
        ).run(
          `tok_${generateOpaqueToken(8)}`,
          user.id,
          sha256Hex(rawVerifyToken),
          expiresAt,
          now
        );

        const verifyUrl = `${config.appBaseUrl}/?mode=verify-email&token=${encodeURIComponent(rawVerifyToken)}`;
        const mailDelivery = await dispatchTransactionalEmail(config, {
          to: email,
          subject: 'Verify your Project Bala (VisaCert Studio) account',
          text: `Hello ${user.full_name},\n\nVerify your email address:\n${verifyUrl}\n\nVerification Token: ${rawVerifyToken}`,
          html: `<p>Verify your email: <a href="${verifyUrl}">Verify</a></p>`,
        });

        sendJson(res, 200, { ok: true, mailDelivery });
        return;
      }

      // ------------------------------------------------------------------
      // POST /api/auth/login
      // ------------------------------------------------------------------
      if (method === 'POST' && pathname === '/api/auth/login') {
        const ip = getClientIp(req);
        const rawBody = await readJsonBody(req);
        const parsed = LoginBodySchema.safeParse(rawBody);
        if (!parsed.success) {
          sendJson(res, 400, { error: parsed.error.issues[0]?.message || 'Invalid credentials.' });
          return;
        }

        const email = parsed.data.email.toLowerCase();
        const rateCheck = authLimiter.check(`login:${ip}:${email}`);
        if (!rateCheck.allowed) {
          sendJson(res, 429, {
            error: `Too many login attempts. Retry in ${rateCheck.retryAfterSeconds} seconds.`,
          });
          return;
        }

        const user = db
          .prepare('SELECT id, full_name, email, password_hash, email_verified FROM users WHERE email = ?')
          .get(email) as
          | {
              id: string;
              full_name: string;
              email: string;
              password_hash: string;
              email_verified: number;
            }
          | undefined;

        const validPassword = user
          ? await verifyPassword(parsed.data.password, user.password_hash)
          : false;

        if (!user || !validPassword) {
          sendJson(res, 401, { error: 'Invalid email address or password.' });
          return;
        }

        if (!user.email_verified) {
          sendJson(res, 403, {
            code: 'EMAIL_NOT_VERIFIED',
            error: 'Please verify your email address before signing in.',
          });
          return;
        }

        const rawSessionToken = generateOpaqueToken(32);
        const rememberMe = Boolean(parsed.data.rememberMe);
        const ttlMs = rememberMe
          ? config.rememberMeTtlDays * 24 * 60 * 60 * 1000
          : config.sessionTtlHours * 60 * 60 * 1000;
        const now = new Date().toISOString();
        const expiresAt = new Date(Date.now() + ttlMs).toISOString();

        db.prepare(
          `INSERT INTO sessions (id, token_hash, user_id, remember_me, expires_at, created_at, last_seen_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        ).run(
          `ses_${generateOpaqueToken(8)}`,
          sha256Hex(rawSessionToken),
          user.id,
          rememberMe ? 1 : 0,
          expiresAt,
          now,
          now
        );

        res.setHeader(
          'Set-Cookie',
          buildSessionCookie(
            rawSessionToken,
            config,
            rememberMe ? Math.floor(ttlMs / 1000) : undefined
          )
        );
        sendJson(res, 200, {
          user: {
            id: user.id,
            fullName: user.full_name,
            email: user.email,
            emailVerified: true,
            sessionExpiresAt: expiresAt,
          },
        });
        return;
      }

      // ------------------------------------------------------------------
      // POST /api/auth/logout
      // ------------------------------------------------------------------
      if (method === 'POST' && pathname === '/api/auth/logout') {
        const cookies = parseCookies(req.headers.cookie);
        const rawToken = cookies[SESSION_COOKIE_NAME];
        if (rawToken) {
          db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256Hex(rawToken));
        }
        res.setHeader('Set-Cookie', buildSessionCookie('', config, 0));
        sendJson(res, 200, { loggedOut: true });
        return;
      }

      // ------------------------------------------------------------------
      // GET /api/auth/session
      // ------------------------------------------------------------------
      if (method === 'GET' && pathname === '/api/auth/session') {
        const user = resolveSessionUser(req, res);
        if (!user) {
          sendJson(res, 401, { authenticated: false, error: 'Authentication required.' });
          return;
        }
        sendJson(res, 200, { authenticated: true, user });
        return;
      }

      // ------------------------------------------------------------------
      // POST /api/auth/forgot-password
      // ------------------------------------------------------------------
      if (method === 'POST' && pathname === '/api/auth/forgot-password') {
        const ip = getClientIp(req);
        const rateCheck = authLimiter.check(`forgot:${ip}`);
        if (!rateCheck.allowed) {
          sendJson(res, 429, {
            error: `Too many password reset requests. Retry in ${rateCheck.retryAfterSeconds} seconds.`,
          });
          return;
        }

        const rawBody = await readJsonBody(req);
        const parsed = ForgotPasswordSchema.safeParse(rawBody);
        if (!parsed.success) {
          sendJson(res, 400, { error: parsed.error.issues[0]?.message || 'Valid email is required.' });
          return;
        }

        const email = parsed.data.email.toLowerCase();
        const user = db
          .prepare('SELECT id, full_name FROM users WHERE email = ?')
          .get(email) as { id: string; full_name: string } | undefined;

        let mailDelivery: { delivered: boolean; mode: string; reason?: string } | undefined;
        if (user) {
          const rawResetToken = generateOpaqueToken(24);
          const now = new Date().toISOString();
          const expiresAt = new Date(
            Date.now() + config.passwordResetTtlMinutes * 60 * 1000
          ).toISOString();

          db.prepare(
            `INSERT INTO verification_tokens (id, user_id, token_hash, purpose, expires_at, created_at)
             VALUES (?, ?, ?, 'password_reset', ?, ?)`
          ).run(
            `tok_${generateOpaqueToken(8)}`,
            user.id,
            sha256Hex(rawResetToken),
            expiresAt,
            now
          );

          const resetUrl = `${config.appBaseUrl}/?mode=reset-password&token=${encodeURIComponent(rawResetToken)}`;
          mailDelivery = await dispatchTransactionalEmail(config, {
            to: email,
            subject: 'Reset your Project Bala (VisaCert Studio) password',
            text: `Hello ${user.full_name},\n\nUse the link below to reset your password (expires in ${config.passwordResetTtlMinutes} minutes):\n${resetUrl}\n\nReset Token: ${rawResetToken}`,
            html: `<p>Reset your password: <a href="${resetUrl}">Reset Password</a></p>`,
          });
        }

        sendJson(res, 200, {
          ok: true,
          message: 'If an account matches this email, password reset instructions have been issued.',
          mailDelivery,
        });
        return;
      }

      // ------------------------------------------------------------------
      // POST /api/auth/reset-password
      // ------------------------------------------------------------------
      if (method === 'POST' && pathname === '/api/auth/reset-password') {
        const rawBody = await readJsonBody(req);
        const parsed = ResetPasswordSchema.safeParse(rawBody);
        if (!parsed.success) {
          sendJson(res, 400, { error: parsed.error.issues[0]?.message || 'Invalid reset request.' });
          return;
        }

        if (parsed.data.newPassword !== parsed.data.confirmPassword) {
          sendJson(res, 400, { error: 'Passwords do not match.' });
          return;
        }

        const strength = validatePasswordStrength(parsed.data.newPassword);
        if (!strength.valid) {
          sendJson(res, 400, { error: strength.errors.join(' ') });
          return;
        }

        const row = db
          .prepare(
            `SELECT id, user_id, expires_at, consumed_at
             FROM verification_tokens
             WHERE token_hash = ? AND purpose = 'password_reset'`
          )
          .get(sha256Hex(parsed.data.token)) as
          | { id: string; user_id: string; expires_at: string; consumed_at: string | null }
          | undefined;

        if (!row || row.consumed_at) {
          sendJson(res, 400, { error: 'Reset token is invalid or has already been used.' });
          return;
        }

        if (Date.parse(row.expires_at) <= Date.now()) {
          sendJson(res, 400, { error: 'Reset token has expired. Request a new reset email.' });
          return;
        }

        const now = new Date().toISOString();
        const nextHash = await hashPassword(parsed.data.newPassword);
        db.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?').run(
          nextHash,
          now,
          row.user_id
        );
        db.prepare('UPDATE verification_tokens SET consumed_at = ? WHERE id = ?').run(now, row.id);
        // Revoke all existing sessions for security
        db.prepare('DELETE FROM sessions WHERE user_id = ?').run(row.user_id);

        sendJson(res, 200, { reset: true });
        return;
      }

      // ==================================================================
      // PROTECTED WORKSPACE ROUTES (Require Verified Authenticated Session)
      // ==================================================================
      const user = resolveSessionUser(req, res);
      if (!user) {
        sendJson(res, 401, { error: 'Unauthorized: Valid session required.' });
        return;
      }

      // ------------------------------------------------------------------
      // GET /api/workspace
      // ------------------------------------------------------------------
      if (method === 'GET' && pathname === '/api/workspace') {
        const profileRow = db
          .prepare('SELECT data_json FROM ca_profiles WHERE user_id = ?')
          .get(user.id) as { data_json: string } | undefined;

        const clientRows = db
          .prepare(
            `SELECT id, display_name, primary_passport, city_or_address,
                    preferred_certificate_type, email_or_contact_note, created_at, updated_at
             FROM clients WHERE user_id = ? ORDER BY updated_at DESC`
          )
          .all(user.id) as Array<Record<string, string>>;

        const certRows = db
          .prepare(
            `SELECT id, client_id, title, certificate_type, status,
                    total_assets_inr, total_assets_fc, currency_code, currency_symbol,
                    snapshot_json, updated_at
             FROM certificates WHERE user_id = ? ORDER BY updated_at DESC`
          )
          .all(user.id) as Array<Record<string, unknown>>;

        const auditRows = db
          .prepare(
            `SELECT id, actor, action, entity_type, entity_id, summary, timestamp
             FROM audit_logs WHERE user_id = ? ORDER BY timestamp DESC LIMIT 200`
          )
          .all(user.id) as Array<Record<string, string>>;

        sendJson(res, 200, {
          caProfile: profileRow ? JSON.parse(profileRow.data_json) : null,
          clients: clientRows.map((c) => ({
            id: c.id,
            displayName: c.display_name,
            primaryPassport: c.primary_passport,
            cityOrAddress: c.city_or_address,
            preferredCertificateType: c.preferred_certificate_type,
            emailOrContactNote: c.email_or_contact_note || undefined,
            createdAt: c.created_at,
            updatedAt: c.updated_at,
          })),
          certificates: certRows.map((r) => ({
            id: r.id,
            clientId: r.client_id,
            title: r.title,
            certificateType: r.certificate_type,
            status: r.status,
            totalAssetsINR: Number(r.total_assets_inr),
            totalAssetsFC: Number(r.total_assets_fc),
            currencyCode: r.currency_code,
            currencySymbol: r.currency_symbol,
            isDemoProfile: false,
            updatedAt: r.updated_at,
            snapshot: JSON.parse(String(r.snapshot_json)),
          })),
          auditTrail: auditRows.map((a) => ({
            id: a.id,
            actor: a.actor,
            action: a.action,
            entityType: a.entity_type,
            entityId: a.entity_id,
            summary: a.summary,
            timestamp: a.timestamp,
          })),
        });
        return;
      }

      // ------------------------------------------------------------------
      // PUT /api/ca-profile
      // ------------------------------------------------------------------
      if (method === 'PUT' && pathname === '/api/ca-profile') {
        const rawBody = await readJsonBody(req);
        if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
          sendJson(res, 400, { error: 'CA profile payload must be an object.' });
          return;
        }
        const now = new Date().toISOString();
        db.prepare(
          `INSERT INTO ca_profiles (user_id, data_json, updated_at)
           VALUES (?, ?, ?)
           ON CONFLICT(user_id) DO UPDATE SET data_json = excluded.data_json, updated_at = excluded.updated_at`
        ).run(user.id, JSON.stringify(rawBody), now);

        sendJson(res, 200, { saved: true, updatedAt: now });
        return;
      }

      // ------------------------------------------------------------------
      // POST /api/clients & PUT /api/clients/:id & DELETE /api/clients/:id
      // ------------------------------------------------------------------
      if (method === 'POST' && pathname === '/api/clients') {
        const rawBody = await readJsonBody(req);
        const parsed = ClientUpsertSchema.safeParse(rawBody);
        if (!parsed.success) {
          sendJson(res, 400, { error: parsed.error.issues[0]?.message || 'Invalid client payload.' });
          return;
        }

        const c = parsed.data;
        const clientId = c.id || `cli_${generateOpaqueToken(8)}`;
        const now = new Date().toISOString();

        const existing = db
          .prepare('SELECT created_at FROM clients WHERE user_id = ? AND id = ?')
          .get(user.id, clientId) as { created_at: string } | undefined;

        const createdAt = existing?.created_at || now;
        db.prepare(
          `INSERT INTO clients (id, user_id, display_name, primary_passport, city_or_address, preferred_certificate_type, email_or_contact_note, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(user_id, id) DO UPDATE SET
             display_name = excluded.display_name,
             primary_passport = excluded.primary_passport,
             city_or_address = excluded.city_or_address,
             preferred_certificate_type = excluded.preferred_certificate_type,
             email_or_contact_note = excluded.email_or_contact_note,
             updated_at = excluded.updated_at`
        ).run(
          clientId,
          user.id,
          c.displayName,
          c.primaryPassport,
          c.cityOrAddress,
          c.preferredCertificateType,
          c.emailOrContactNote,
          createdAt,
          now
        );

        sendJson(res, existing ? 200 : 201, {
          client: {
            id: clientId,
            displayName: c.displayName,
            primaryPassport: c.primaryPassport,
            cityOrAddress: c.cityOrAddress,
            preferredCertificateType: c.preferredCertificateType,
            emailOrContactNote: c.emailOrContactNote || undefined,
            createdAt,
            updatedAt: now,
          },
        });
        return;
      }

      const clientMatch = pathname.match(/^\/api\/clients\/([^/]+)$/);
      if (clientMatch && method === 'DELETE') {
        const clientId = decodeURIComponent(clientMatch[1]);
        const info = db
          .prepare('DELETE FROM clients WHERE user_id = ? AND id = ?')
          .run(user.id, clientId);
        if (info.changes === 0) {
          sendJson(res, 404, { error: 'Client record not found.' });
          return;
        }
        const removedCerts = db
          .prepare('SELECT id FROM certificates WHERE user_id = ? AND client_id = ?')
          .all(user.id, clientId) as Array<{ id: string }>;
        db.prepare('DELETE FROM certificates WHERE user_id = ? AND client_id = ?').run(
          user.id,
          clientId
        );
        // Redact client/snapshot identifiers in audit history
        db.prepare(
          `UPDATE audit_logs SET summary = '[Redacted — deleted client record]'
           WHERE user_id = ? AND entity_id = ?`
        ).run(user.id, clientId);
        for (const r of removedCerts) {
          db.prepare(
            `UPDATE audit_logs SET summary = '[Redacted — deleted certificate record]'
             WHERE user_id = ? AND entity_id = ?`
          ).run(user.id, r.id);
        }
        sendJson(res, 200, { deleted: true });
        return;
      }

      // ------------------------------------------------------------------
      // GET/PUT/DELETE /api/certificates/:id
      // ------------------------------------------------------------------
      const certMatch = pathname.match(/^\/api\/certificates\/([^/]+)$/);
      if (certMatch) {
        const certId = decodeURIComponent(certMatch[1]);

        if (method === 'GET') {
          const row = db
            .prepare(
              `SELECT id, client_id, title, certificate_type, status,
                      total_assets_inr, total_assets_fc, currency_code, currency_symbol,
                      snapshot_json, updated_at
               FROM certificates WHERE user_id = ? AND id = ?`
            )
            .get(user.id, certId) as Record<string, unknown> | undefined;

          if (!row) {
            sendJson(res, 404, { error: 'Certificate not found or access denied.' });
            return;
          }
          sendJson(res, 200, {
            certificate: {
              id: row.id,
              clientId: row.client_id,
              title: row.title,
              certificateType: row.certificate_type,
              status: row.status,
              totalAssetsINR: Number(row.total_assets_inr),
              totalAssetsFC: Number(row.total_assets_fc),
              currencyCode: row.currency_code,
              currencySymbol: row.currency_symbol,
              isDemoProfile: false,
              updatedAt: row.updated_at,
              snapshot: JSON.parse(String(row.snapshot_json)),
            },
          });
          return;
        }

        if (method === 'PUT') {
          const rawBody = await readJsonBody(req);
          const parsed = CertificateUpsertSchema.safeParse(rawBody);
          if (!parsed.success) {
            sendJson(res, 400, {
              error: parsed.error.issues[0]?.message || 'Invalid certificate data.',
            });
            return;
          }

          const c = parsed.data;
          const now = new Date().toISOString();
          const sanitizedSnapshot = {
            ...c.snapshot,
            isDemoProfile: false,
            certificateId: certId,
            clientId: c.clientId,
          };

          const existing = db
            .prepare('SELECT created_at FROM certificates WHERE user_id = ? AND id = ?')
            .get(user.id, certId) as { created_at: string } | undefined;

          db.prepare(
            `INSERT INTO certificates (id, user_id, client_id, title, certificate_type, status, total_assets_inr, total_assets_fc, currency_code, currency_symbol, snapshot_json, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(user_id, id) DO UPDATE SET
               client_id = excluded.client_id,
               title = excluded.title,
               certificate_type = excluded.certificate_type,
               status = excluded.status,
               total_assets_inr = excluded.total_assets_inr,
               total_assets_fc = excluded.total_assets_fc,
               currency_code = excluded.currency_code,
               currency_symbol = excluded.currency_symbol,
               snapshot_json = excluded.snapshot_json,
               updated_at = excluded.updated_at`
          ).run(
            certId,
            user.id,
            c.clientId,
            c.title,
            c.certificateType,
            c.status,
            c.totalAssetsINR,
            c.totalAssetsFC,
            c.currencyCode,
            c.currencySymbol,
            JSON.stringify(sanitizedSnapshot),
            existing?.created_at || now,
            now
          );

          sendJson(res, 200, { saved: true, id: certId, updatedAt: now });
          return;
        }

        if (method === 'DELETE') {
          const info = db
            .prepare('DELETE FROM certificates WHERE user_id = ? AND id = ?')
            .run(user.id, certId);
          if (info.changes === 0) {
            sendJson(res, 404, { error: 'Certificate not found or access denied.' });
            return;
          }
          db.prepare(
            `UPDATE audit_logs SET summary = '[Redacted — deleted certificate record]'
             WHERE user_id = ? AND entity_id = ?`
          ).run(user.id, certId);
          sendJson(res, 200, { deleted: true });
          return;
        }
      }

      // ------------------------------------------------------------------
      // POST /api/audit-logs
      // ------------------------------------------------------------------
      if (method === 'POST' && pathname === '/api/audit-logs') {
        const rawBody = await readJsonBody(req);
        const parsed = AuditLogSchema.safeParse(rawBody);
        if (!parsed.success) {
          sendJson(res, 400, { error: 'Invalid audit event payload.' });
          return;
        }
        const a = parsed.data;
        const id = `aud_${generateOpaqueToken(8)}`;
        const timestamp = new Date().toISOString();
        db.prepare(
          `INSERT INTO audit_logs (id, user_id, actor, action, entity_type, entity_id, summary, timestamp)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(id, user.id, a.actor, a.action, a.entityType, a.entityId, a.summary, timestamp);
        sendJson(res, 201, {
          event: { id, ...a, timestamp },
        });
        return;
      }

      sendJson(res, 404, { error: 'API route not found.' });
    } catch (err) {
      if (err instanceof Error && err.message === 'PAYLOAD_TOO_LARGE') {
        sendJson(res, 413, { error: 'Request payload exceeds 2 MB limit.' });
        return;
      }
      if (err instanceof Error && err.message === 'INVALID_JSON') {
        sendJson(res, 400, { error: 'Malformed JSON request body.' });
        return;
      }
      sendJson(res, 500, { error: 'Internal server error.' });
    }
  });
}
