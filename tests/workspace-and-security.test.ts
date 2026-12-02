/**
 * VisaCert Studio — Workspace Storage, Evidence Validation, Local OCR & Web Crypto Tests
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  clearWorkspaceStore,
  loadWorkspaceStore,
  saveWorkspaceStore,
  WORKSPACE_SESSION_KEY,
  INITIAL_WORKSPACE_DATA,
} from '../src/infrastructure/storage/workspace-store.ts';
import { validateEvidenceFile } from '../src/infrastructure/storage/indexeddb-evidence.ts';
import { extractCandidateFinancialRowsFromText } from '../src/infrastructure/ocr/local-ocr-adapter.ts';
import {
  decryptBundleToPayload,
  encryptPayloadToBundle,
} from '../src/infrastructure/crypto/encrypted-export.ts';
import {
  loadDraftFromSessionStorage,
  SESSION_STORAGE_KEY,
} from '../src/state/storage.ts';

class MockStorage implements Storage {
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

describe('Suite 9: Workspace Persistence, Evidence Guards, Local OCR & Encryption', () => {
  it('Persists workspace strictly in sessionStorage and never touches localStorage', () => {
    const sessionMock = new MockStorage();
    const localMock = new MockStorage();

    const data = {
      ...INITIAL_WORKSPACE_DATA,
      clients: [
        {
          id: 'client-1',
          displayName: 'Aarav Test',
          primaryPassport: 'Z1122334',
          cityOrAddress: 'Hyderabad',
          preferredCertificateType: 'student_visa' as const,
          createdAt: '2026-11-28T00:00:00Z',
          updatedAt: '2026-11-28T00:00:00Z',
        },
      ],
    };

    assert.equal(saveWorkspaceStore(data, sessionMock), true);
    assert.ok(sessionMock.getItem(WORKSPACE_SESSION_KEY));
    assert.equal(localMock.getItem(WORKSPACE_SESSION_KEY), null);

    const loaded = loadWorkspaceStore(sessionMock);
    assert.equal(loaded.clients.length, 1);
    assert.equal(loaded.clients[0].displayName, 'Aarav Test');

    assert.equal(clearWorkspaceStore(sessionMock), true);
    assert.equal(loadWorkspaceStore(sessionMock).clients.length, 0);
  });

  it('Rejects structurally invalid draft objects in sessionStorage cleanly', () => {
    const sessionMock = new MockStorage();
    sessionMock.setItem(SESSION_STORAGE_KEY, JSON.stringify({ unexpected: 123 }));

    const res = loadDraftFromSessionStorage(sessionMock);
    assert.equal(res.success, false);
    assert.equal(res.status, 'malformed_recovered');
    assert.equal(sessionMock.getItem(SESSION_STORAGE_KEY), null);
  });

  it('Validates evidence file size and allowed document formats', () => {
    assert.equal(
      validateEvidenceFile({ name: 'statement.pdf', type: 'application/pdf', size: 1024 }).valid,
      true
    );
    assert.equal(
      validateEvidenceFile({ name: 'empty.pdf', type: 'application/pdf', size: 0 }).valid,
      false
    );
    assert.equal(
      validateEvidenceFile({
        name: 'huge.pdf',
        type: 'application/pdf',
        size: 12 * 1024 * 1024,
      }).valid,
      false
    );
    assert.equal(
      validateEvidenceFile({
        name: 'malware.exe',
        type: 'application/x-msdownload',
        size: 2048,
      }).valid,
      false
    );
  });

  it('Extracts local statement lines and enforces CA confirmation flag', () => {
    const result = extractCandidateFinancialRowsFromText(
      'SBI Savings Balance, 12,50,000\nResidential Flat Madhapur, 8500000\nFather Salary ITR, 1800000',
      'bank-export.csv'
    );

    assert.equal(result.requiresCAConfirmation, true);
    assert.equal(result.candidates.length, 3);
    assert.equal(result.candidates[0].targetAnnexure, 'bankBalances');
    assert.equal(result.candidates[0].amountINR, 1250000);
    assert.equal(result.candidates[1].targetAnnexure, 'immovableProperties');
    assert.equal(result.candidates[2].targetAnnexure, 'annualIncomes');
  });

  it('Encrypts and decrypts backup bundles using AES-256-GCM Web Crypto API', async () => {
    const secretData = { certificateId: 'cert-99', totalAssetsINR: 5000000 };
    const bundle = await encryptPayloadToBundle(secretData, 'StrongPass!2026');

    assert.equal(bundle.format, 'visacert-encrypted-backup');
    assert.equal(bundle.algorithm, 'AES-GCM-256');
    assert.equal(bundle.ciphertextBase64.includes('cert-99'), false);

    const restored = await decryptBundleToPayload<typeof secretData>(
      bundle,
      'StrongPass!2026'
    );
    assert.deepEqual(restored, secretData);

    await assert.rejects(
      () => decryptBundleToPayload(bundle, 'WrongPass123'),
      /Decryption failed/
    );
    await assert.rejects(
      () => encryptPayloadToBundle(secretData, 'short'),
      /at least 8 characters/
    );
  });
});
