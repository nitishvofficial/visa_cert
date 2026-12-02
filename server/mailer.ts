/**
 * Project Bala — Transactional Email Service (Verification & Password Reset)
 * Uses configured SMTP host/credentials via TLS/TCP socket when SMTP_HOST + SMTP_FROM are set.
 * Optionally writes to a strictly test-scoped outbox directory when MAILER_TEST_OUTBOX_DIR is set.
 * Otherwise explicitly reports deliveryStatus: 'smtp_not_configured' without faking delivery.
 */

import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import tls from 'node:tls';
import type { ServerConfig } from './config.ts';

export interface OutboundEmail {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export interface MailDispatchResult {
  delivered: boolean;
  mode: 'smtp' | 'test_outbox' | 'smtp_not_configured';
  reason?: string;
}

async function sendViaSmtp(
  smtp: ServerConfig['smtp'],
  mail: OutboundEmail
): Promise<MailDispatchResult> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (res: MailDispatchResult) => {
      if (settled) return;
      settled = true;
      resolve(res);
    };

    const socket: net.Socket | tls.TLSSocket = smtp.secure
      ? tls.connect({ host: smtp.host, port: smtp.port, servername: smtp.host })
      : net.connect({ host: smtp.host, port: smtp.port });

    socket.setTimeout(10000);

    let buffer = '';
    const steps: Array<{ expectPrefix: string; command?: () => string }> = [
      { expectPrefix: '220', command: () => `EHLO project-bala.local\r\n` },
      ...(smtp.user && smtp.pass
        ? [
            {
              expectPrefix: '250',
              command: () =>
                `AUTH PLAIN ${Buffer.from(`\0${smtp.user}\0${smtp.pass}`).toString('base64')}\r\n`,
            },
            { expectPrefix: '235', command: () => `MAIL FROM:<${smtp.from}>\r\n` },
          ]
        : [{ expectPrefix: '250', command: () => `MAIL FROM:<${smtp.from}>\r\n` }]),
      { expectPrefix: '250', command: () => `RCPT TO:<${mail.to}>\r\n` },
      { expectPrefix: '250', command: () => `DATA\r\n` },
      {
        expectPrefix: '354',
        command: () =>
          `From: <${smtp.from}>\r\nTo: <${mail.to}>\r\nSubject: ${mail.subject}\r\nMIME-Version: 1.0\r\nContent-Type: text/plain; charset=utf-8\r\n\r\n${mail.text}\r\n.\r\n`,
      },
      { expectPrefix: '250', command: () => `QUIT\r\n` },
    ];

    let stepIndex = 0;

    socket.on('data', (chunk) => {
      buffer += chunk.toString('utf8');
      const lines = buffer.split(/\r\n/);
      buffer = lines.pop() || '';
      for (const line of lines) {
        if (!line || /^\d{3}-/.test(line)) continue;
        const current = steps[stepIndex];
        if (!current) continue;
        if (!line.startsWith(current.expectPrefix)) {
          socket.destroy();
          finish({
            delivered: false,
            mode: 'smtp',
            reason: `SMTP rejected step ${stepIndex}: ${line}`,
          });
          return;
        }
        stepIndex += 1;
        if (current.command) {
          socket.write(current.command());
        }
        if (stepIndex >= steps.length) {
          socket.end();
          finish({ delivered: true, mode: 'smtp' });
          return;
        }
      }
    });

    socket.on('error', (err) => {
      finish({ delivered: false, mode: 'smtp', reason: err.message });
    });

    socket.on('timeout', () => {
      socket.destroy();
      finish({ delivered: false, mode: 'smtp', reason: 'SMTP connection timed out.' });
    });
  });
}

export async function dispatchTransactionalEmail(
  config: ServerConfig,
  mail: OutboundEmail
): Promise<MailDispatchResult> {
  if (config.testOutboxDir) {
    fs.mkdirSync(config.testOutboxDir, { recursive: true });
    const outFile = path.join(
      config.testOutboxDir,
      `${Date.now()}_${mail.to.replace(/[^a-zA-Z0-9._-]/g, '_')}.json`
    );
    fs.writeFileSync(
      outFile,
      JSON.stringify({ ...mail, sentAt: new Date().toISOString() }, null, 2)
    );
    return { delivered: true, mode: 'test_outbox' };
  }

  if (!config.smtp.configured) {
    return {
      delivered: false,
      mode: 'smtp_not_configured',
      reason: 'SMTP_HOST and SMTP_FROM environment variables are not configured.',
    };
  }

  return sendViaSmtp(config.smtp, mail);
}
