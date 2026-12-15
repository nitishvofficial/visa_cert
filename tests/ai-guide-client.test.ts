import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { aiGuideApi, ApiError } from '../src/infrastructure/api/client.ts';

function collectSourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...collectSourceFiles(full));
    } else if (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) {
      out.push(full);
    }
  }
  return out;
}

test('frontend src contains zero Lyzr API keys, endpoints, or direct Lyzr HTTP calls', () => {
  const srcRoot = path.resolve(process.cwd(), 'src');
  const files = collectSourceFiles(srcRoot);
  assert.ok(files.length > 10);

  for (const filePath of files) {
    const text = fs.readFileSync(filePath, 'utf8');
    assert.equal(
      /studio\.lyzr\.ai|LYZR_API_KEY|VITE_LYZR|x-api-key/i.test(text),
      false,
      `Disallowed Lyzr credential/endpoint reference found in frontend file: ${filePath}`
    );
  }
});

test('AiGuideView enforces read-only boundaries and does not import wizard financial/client state', () => {
  const viewPath = path.resolve(process.cwd(), 'src/features/ai-guide/AiGuideView.tsx');
  const shellPath = path.resolve(process.cwd(), 'src/app/WorkspaceShell.tsx');

  const viewSrc = fs.readFileSync(viewPath, 'utf8');
  const shellSrc = fs.readFileSync(shellPath, 'utf8');

  assert.match(viewSrc, /Read-Only/i);
  assert.match(viewSrc, /accessMode !== 'authenticated'/);
  assert.match(viewSrc, /Retry Last Question/);
  assert.equal(viewSrc.includes('useWizard'), false);
  assert.equal(viewSrc.includes('passportNumber'), false);
  assert.equal(viewSrc.includes('accountNumber'), false);

  assert.match(shellSrc, /id:\s*'ai_guide'.*label:\s*'AI Guide'/);
  assert.match(shellSrc, /activeSection === 'ai_guide'/);
});

test('aiGuideApi routes exclusively through FastAPI /api/ai-guide endpoints with cookies and error handling', async () => {
  const originalFetch = globalThis.fetch;
  const calls: Array<{ url: string; init?: RequestInit }> = [];

  try {
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      calls.push({ url: String(input), init });
      if (String(input) === '/api/ai-guide/status') {
        return new Response(
          JSON.stringify({ configured: true, readOnly: true, knowledgeBase: 'VisaCert Studio RAG Knowledge Base' }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(
        JSON.stringify({ reply: 'Net Worth is Annexure I + II + V.', sessionId: 'sess-123', status: 'ok' }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as typeof fetch;

    const statusRes = await aiGuideApi.getStatus();
    assert.equal(statusRes.configured, true);
    assert.equal(statusRes.readOnly, true);

    const chatRes = await aiGuideApi.chat({
      message: 'What is included in Net Worth?',
      sessionId: 'sess-123',
      contextSection: 'ai_guide',
    });
    assert.equal(chatRes.reply, 'Net Worth is Annexure I + II + V.');
    assert.equal(chatRes.sessionId, 'sess-123');

    assert.equal(calls.length, 2);
    assert.equal(calls[0].url, '/api/ai-guide/status');
    assert.equal(calls[1].url, '/api/ai-guide/chat');
    assert.equal(calls[1].init?.credentials, 'include');

    // Verify 504 timeout error maps cleanly to ApiError
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({ detail: 'VisaCert AI Guide timed out waiting for a response. Please retry.', code: 'AI_GUIDE_TIMEOUT' }),
        { status: 504, headers: { 'Content-Type': 'application/json' } }
      )) as typeof fetch;

    await assert.rejects(
      () => aiGuideApi.chat({ message: 'Trigger timeout' }),
      (err: unknown) => err instanceof ApiError && err.status === 504 && err.code === 'AI_GUIDE_TIMEOUT'
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});
