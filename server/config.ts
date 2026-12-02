/**
 * Project Bala — Backend Runtime Configuration
 * Reads configuration exclusively from environment variables (optional local .env file).
 * Never hardcodes production credentials or secrets.
 */

import fs from 'node:fs';
import path from 'node:path';

export function loadLocalEnvFile(envPath: string = path.resolve(process.cwd(), '.env')): void {
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    let val = line.slice(eqIndex + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = val;
    }
  }
}

loadLocalEnvFile();

export interface ServerConfig {
  port: number;
  host: string;
  dbPath: string;
  appBaseUrl: string;
  nodeEnv: string;
  cookieSecure: boolean;
  sessionTtlHours: number;
  rememberMeTtlDays: number;
  emailVerifyTtlMinutes: number;
  passwordResetTtlMinutes: number;
  smtp: {
    host: string;
    port: number;
    secure: boolean;
    user: string;
    pass: string;
    from: string;
    configured: boolean;
  };
  testOutboxDir: string;
}

export function getServerConfig(): ServerConfig {
  const smtpHost = (process.env.SMTP_HOST || '').trim();
  const smtpPort = Number(process.env.SMTP_PORT || 587);
  const smtpUser = (process.env.SMTP_USER || '').trim();
  const smtpPass = (process.env.SMTP_PASS || '').trim();
  const smtpFrom = (process.env.SMTP_FROM || '').trim();
  const nodeEnv = process.env.NODE_ENV || 'development';

  return {
    port: Number(process.env.PORT || 3001),
    host: process.env.HOST || '127.0.0.1',
    dbPath: path.resolve(
      process.cwd(),
      process.env.DATABASE_PATH || 'data/project_bala.sqlite'
    ),
    appBaseUrl: (process.env.APP_BASE_URL || 'http://localhost:3000').replace(/\/+$/, ''),
    nodeEnv,
    cookieSecure: process.env.COOKIE_SECURE === 'true' || nodeEnv === 'production',
    sessionTtlHours: Number(process.env.SESSION_TTL_HOURS || 12),
    rememberMeTtlDays: Number(process.env.REMEMBER_ME_TTL_DAYS || 14),
    emailVerifyTtlMinutes: Number(process.env.EMAIL_VERIFY_TTL_MINUTES || 60),
    passwordResetTtlMinutes: Number(process.env.PASSWORD_RESET_TTL_MINUTES || 30),
    smtp: {
      host: smtpHost,
      port: Number.isFinite(smtpPort) ? smtpPort : 587,
      secure: process.env.SMTP_SECURE === 'true' || smtpPort === 465,
      user: smtpUser,
      pass: smtpPass,
      from: smtpFrom || smtpUser,
      configured: Boolean(smtpHost && smtpFrom),
    },
    testOutboxDir: (process.env.MAILER_TEST_OUTBOX_DIR || '').trim(),
  };
}
