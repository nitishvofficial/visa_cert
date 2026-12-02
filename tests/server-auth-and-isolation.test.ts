import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type http from 'node:http';
import type { AddressInfo } from 'node:net';
import { createDatabase } from '../server/db.ts';
import { createAppServer } from '../server/app.ts';
import type { ServerConfig } from '../server/config.ts';
import { TouristVisaClientDetailsSchema } from '../src/domain/validation/schemas.ts';

function buildTestConfig(outboxDir: string): ServerConfig {
  return {
    port: 0,
    host: '127.0.0.1',
    dbPath: ':memory:',
    appBaseUrl: 'http://127.0.0.1:3000',
    nodeEnv: 'test',
    cookieSecure: false,
    sessionTtlHours: 12,
    rememberMeTtlDays: 14,
    emailVerifyTtlMinutes: 60,
    passwordResetTtlMinutes: 30,
    smtp: {
      host: '',
      port: 587,
      secure: false,
      user: '',
      pass: '',
      from: '',
      configured: false,
    },
    testOutboxDir: outboxDir,
  };
}

function readLatestTokenFromOutbox(outboxDir: string, recipientEmail: string, _queryKey: 'verifyToken' | 'resetToken'): string {
  const files = fs
    .readdirSync(outboxDir)
    .filter((f) => f.includes(recipientEmail.replace(/[^a-zA-Z0-9._-]/g, '_')))
    .sort();
  assert.ok(files.length > 0, `Expected outbox email for ${recipientEmail}`);
  const latest = JSON.parse(fs.readFileSync(path.join(outboxDir, files[files.length - 1]), 'utf8')) as {
    text: string;
  };
  const match = latest.text.match(/[?&]token=([A-Za-z0-9_-]+)/);
  assert.ok(match && match[1], 'Expected token link inside email text');
  return match[1];
}

async function jsonFetch(
  baseUrl: string,
  route: string,
  options: { method?: string; body?: unknown; cookie?: string } = {}
): Promise<{ status: number; headers: Headers; data: Record<string, unknown>; setCookie: string | null }> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (options.cookie) headers.Cookie = options.cookie;
  const res = await fetch(`${baseUrl}${route}`, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const text = await res.text();
  const data = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  const setCookie = res.headers.get('set-cookie');
  return { status: res.status, headers: res.headers, data, setCookie };
}

test('Suite 10: Domain Tourist Schema Fix (DEFECT-01) & Real Backend Auth + Multi-User Isolation', async (t) => {
  await t.test('TouristVisaClientDetailsSchema accepts employed inviter with empty studentDetails, and student inviter with empty employmentDetails (DEFECT-01)', () => {
    const employedWithEmptyStudent = TouristVisaClientDetailsSchema.safeParse({
      certificateType: 'tourist_visa',
      applicants: [
        {
          id: 'app-1',
          fullName: 'Ramesh Kulkarni',
          relationshipToInviter: 'Father',
          passportNumber: 'K9012345',
        },
      ],
      permanentAddress: '14 MG Road, Pune, Maharashtra',
      inviterName: 'Suresh Kulkarni',
      inviterGender: 'male',
      inviterForeignAddress: '45 King St, Toronto, Canada',
      purposeOfVisit: 'tourist_visa',
      inviterStatus: 'employed',
      employmentDetails: {
        designation: 'Senior Engineer',
        companyName: 'Maple Tech Inc',
        companyAddress: '100 Queen St, Toronto',
      },
      studentDetails: {
        collegeName: '',
        collegeAddress: '',
        course: '',
      },
    });
    assert.equal(employedWithEmptyStudent.success, true);

    const studentWithEmptyEmployment = TouristVisaClientDetailsSchema.safeParse({
      certificateType: 'tourist_visa',
      applicants: [
        {
          id: 'app-1',
          fullName: 'Ramesh Kulkarni',
          relationshipToInviter: 'Father',
          passportNumber: 'K9012345',
        },
      ],
      permanentAddress: '14 MG Road, Pune, Maharashtra',
      inviterName: 'Suresh Kulkarni',
      inviterGender: 'male',
      inviterForeignAddress: '45 King St, Toronto, Canada',
      purposeOfVisit: 'convocation_ceremony',
      inviterStatus: 'student',
      employmentDetails: {
        designation: '',
        companyName: '',
        companyAddress: '',
      },
      studentDetails: {
        collegeName: 'University of Toronto',
        collegeAddress: '27 King College Cir, Toronto',
        course: 'MS Computer Science',
      },
    });
    assert.equal(studentWithEmptyEmployment.success, true);
  });

  await t.test('TouristVisaClientDetailsSchema still requires employment details when inviterStatus is employed', () => {
    const parsed = TouristVisaClientDetailsSchema.safeParse({
      certificateType: 'tourist_visa',
      applicants: [
        {
          id: 'app-1',
          fullName: 'Ramesh Kulkarni',
          relationshipToInviter: 'Father',
          passportNumber: 'K9012345',
        },
      ],
      permanentAddress: '14 MG Road, Pune, Maharashtra',
      inviterName: 'Suresh Kulkarni',
      inviterGender: 'male',
      inviterForeignAddress: '45 King St, Toronto, Canada',
      purposeOfVisit: 'tourist_visa',
      inviterStatus: 'employed',
      employmentDetails: {
        designation: '',
        companyName: '',
        companyAddress: '',
      },
    });
    assert.equal(parsed.success, false);
  });

  const tmpOutbox = fs.mkdtempSync(path.join(os.tmpdir(), 'bala-mail-outbox-'));
  const config = buildTestConfig(tmpOutbox);
  const db = createDatabase(':memory:');
  const server: http.Server = createAppServer(config, db);

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  t.after(() => {
    server.close();
    db.close();
    fs.rmSync(tmpOutbox, { recursive: true, force: true });
  });

  await t.test('Unauthenticated requests to protected endpoints fail closed with 401', async () => {
    const ws = await jsonFetch(baseUrl, '/api/workspace');
    assert.equal(ws.status, 401);
    const cert = await jsonFetch(baseUrl, '/api/certificates/any-id');
    assert.equal(cert.status, 401);
    const client = await jsonFetch(baseUrl, '/api/clients', {
      method: 'POST',
      body: { displayName: 'Unauthorized Client' },
    });
    assert.equal(client.status, 401);
  });

  let userACookie = '';
  let userBCookie = '';
  const userAEmail = 'ca.sharma@example.com';
  const userBEmail = 'ca.patel@example.com';
  const passwordA = 'StrongCaPass!2026';
  const newPasswordA = 'RotatedCaPass!2027';

  await t.test('Signup enforces password policy & T&C, dispatches verification token, and blocks unverified login', async () => {
    const weakRes = await jsonFetch(baseUrl, '/api/auth/signup', {
      method: 'POST',
      body: {
        fullName: 'CA Sharma',
        email: userAEmail,
        password: 'weak',
        confirmPassword: 'weak',
        acceptedTerms: true,
      },
    });
    assert.equal(weakRes.status, 400);

    const noTermsRes = await jsonFetch(baseUrl, '/api/auth/signup', {
      method: 'POST',
      body: {
        fullName: 'CA Sharma',
        email: userAEmail,
        password: passwordA,
        confirmPassword: passwordA,
        acceptedTerms: false,
      },
    });
    assert.equal(noTermsRes.status, 400);

    const okSignup = await jsonFetch(baseUrl, '/api/auth/signup', {
      method: 'POST',
      body: {
        fullName: 'CA Anand Sharma',
        email: userAEmail,
        password: passwordA,
        confirmPassword: passwordA,
        acceptedTerms: true,
      },
    });
    assert.equal(okSignup.status, 201);
    assert.equal(okSignup.data.emailVerificationRequired, true);
    assert.equal((okSignup.data.user as { emailVerified: boolean }).emailVerified, false);

    // Unverified login blocked
    const blockedLogin = await jsonFetch(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: userAEmail, password: passwordA, rememberMe: false },
    });
    assert.equal(blockedLogin.status, 403);
    assert.equal(blockedLogin.data.code, 'EMAIL_NOT_VERIFIED');

    // Verify email with outbox token
    const verifyToken = readLatestTokenFromOutbox(tmpOutbox, userAEmail, 'verifyToken');
    const verifyRes = await jsonFetch(baseUrl, '/api/auth/verify-email', {
      method: 'POST',
      body: { token: verifyToken },
    });
    assert.equal(verifyRes.status, 200);
    assert.equal(verifyRes.data.verified, true);

    // Token cannot be reused
    const reuseRes = await jsonFetch(baseUrl, '/api/auth/verify-email', {
      method: 'POST',
      body: { token: verifyToken },
    });
    assert.equal(reuseRes.status, 400);
  });

  await t.test('Login rejects bad password, sets HttpOnly cookie on success, and supports session & logout', async () => {
    const badPw = await jsonFetch(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: userAEmail, password: 'WrongPassword!1', rememberMe: false },
    });
    assert.equal(badPw.status, 401);

    const goodLogin = await jsonFetch(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: userAEmail, password: passwordA, rememberMe: true },
    });
    assert.equal(goodLogin.status, 200);
    assert.ok(goodLogin.setCookie, 'Expected Set-Cookie header');
    assert.match(goodLogin.setCookie!, /bala_session=/);
    assert.match(goodLogin.setCookie!, /HttpOnly/i);
    assert.match(goodLogin.setCookie!, /SameSite=Lax/i);
    assert.equal('password_hash' in (goodLogin.data.user as object), false);

    userACookie = goodLogin.setCookie!.split(';')[0];

    const sessionRes = await jsonFetch(baseUrl, '/api/auth/session', { cookie: userACookie });
    assert.equal(sessionRes.status, 200);
    assert.equal(sessionRes.data.authenticated, true);

    // Logout destroys session cleanly
    const logoutRes = await jsonFetch(baseUrl, '/api/auth/logout', {
      method: 'POST',
      cookie: userACookie,
    });
    assert.equal(logoutRes.status, 200);

    const postLogoutSession = await jsonFetch(baseUrl, '/api/auth/session', { cookie: userACookie });
    assert.equal(postLogoutSession.status, 401);
  });

  await t.test('Forgot & reset password rotates password and allows fresh login', async () => {
    const forgotRes = await jsonFetch(baseUrl, '/api/auth/forgot-password', {
      method: 'POST',
      body: { email: userAEmail },
    });
    assert.equal(forgotRes.status, 200);

    const resetToken = readLatestTokenFromOutbox(tmpOutbox, userAEmail, 'resetToken');
    const resetRes = await jsonFetch(baseUrl, '/api/auth/reset-password', {
      method: 'POST',
      body: {
        token: resetToken,
        newPassword: newPasswordA,
        confirmPassword: newPasswordA,
      },
    });
    assert.equal(resetRes.status, 200);

    const oldLogin = await jsonFetch(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: userAEmail, password: passwordA, rememberMe: false },
    });
    assert.equal(oldLogin.status, 401);

    const newLogin = await jsonFetch(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: userAEmail, password: newPasswordA, rememberMe: false },
    });
    assert.equal(newLogin.status, 200);
    userACookie = newLogin.setCookie!.split(';')[0];
  });

  await t.test('Strict multi-user isolation prevents User B from reading or deleting User A records', async () => {
    // User A stores CA profile, client, and certificate
    const caSave = await jsonFetch(baseUrl, '/api/ca-profile', {
      method: 'PUT',
      cookie: userACookie,
      body: { caName: 'CA Anand Sharma', membershipNumber: '123456', practiceType: 'individual' },
    });
    assert.equal(caSave.status, 200);

    const clientRes = await jsonFetch(baseUrl, '/api/clients', {
      method: 'POST',
      cookie: userACookie,
      body: {
        id: 'client-user-a-1',
        displayName: 'Confidential Student Client',
        primaryPassport: 'Z9991112',
        cityOrAddress: 'Pune',
        preferredCertificateType: 'student_visa',
      },
    });
    assert.equal(clientRes.status, 201);

    const certRes = await jsonFetch(baseUrl, '/api/certificates/cert-user-a-1', {
      method: 'PUT',
      cookie: userACookie,
      body: {
        clientId: 'client-user-a-1',
        title: 'Confidential Student Client — Student Financial Capacity',
        certificateType: 'student_visa',
        status: 'draft',
        totalAssetsINR: 5000000,
        totalAssetsFC: 58823.53,
        currencyCode: 'USD',
        currencySymbol: '$',
        snapshot: { certificateId: 'cert-user-a-1', clientId: 'client-user-a-1' },
      },
    });
    assert.equal(certRes.status, 200);

    // Signup + verify + login User B
    await jsonFetch(baseUrl, '/api/auth/signup', {
      method: 'POST',
      body: {
        fullName: 'CA Meera Patel',
        email: userBEmail,
        password: 'AnotherStrongPass!99',
        confirmPassword: 'AnotherStrongPass!99',
        acceptedTerms: true,
      },
    });
    const tokenB = readLatestTokenFromOutbox(tmpOutbox, userBEmail, 'verifyToken');
    await jsonFetch(baseUrl, '/api/auth/verify-email', {
      method: 'POST',
      body: { token: tokenB },
    });
    const loginB = await jsonFetch(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: userBEmail, password: 'AnotherStrongPass!99', rememberMe: false },
    });
    assert.equal(loginB.status, 200);
    userBCookie = loginB.setCookie!.split(';')[0];

    // User B sees clean isolated empty workspace
    const wsB = await jsonFetch(baseUrl, '/api/workspace', { cookie: userBCookie });
    assert.equal(wsB.status, 200);
    assert.equal(wsB.data.caProfile, null);
    assert.deepEqual(wsB.data.clients, []);
    assert.deepEqual(wsB.data.certificates, []);

    // Cross-tenant GET & DELETE return 404
    const getCross = await jsonFetch(baseUrl, '/api/certificates/cert-user-a-1', {
      cookie: userBCookie,
    });
    assert.equal(getCross.status, 404);

    const delCrossCert = await jsonFetch(baseUrl, '/api/certificates/cert-user-a-1', {
      method: 'DELETE',
      cookie: userBCookie,
    });
    assert.equal(delCrossCert.status, 404);

    const delCrossClient = await jsonFetch(baseUrl, '/api/clients/client-user-a-1', {
      method: 'DELETE',
      cookie: userBCookie,
    });
    assert.equal(delCrossClient.status, 404);

    // User A still has full intact records
    const wsA = await jsonFetch(baseUrl, '/api/workspace', { cookie: userACookie });
    assert.equal((wsA.data.clients as unknown[]).length, 1);
    assert.equal((wsA.data.certificates as unknown[]).length, 1);
  });
});
