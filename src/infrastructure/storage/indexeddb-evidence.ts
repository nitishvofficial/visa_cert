/**
 * VisaCert Studio — Local Evidence Binary Store (IndexedDB)
 * Used strictly for large supporting document attachments (never localStorage or remote uploads).
 * Requires explicit user consent and provides explicit deletion controls.
 */

const DB_NAME = 'visacert_evidence_db';
const DB_VERSION = 1;
const STORE_NAME = 'evidence_files';

export const ALLOWED_EVIDENCE_MIME_TYPES = [
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'text/csv',
  'text/plain',
];

export const MAX_EVIDENCE_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

export function validateEvidenceFile(file: {
  name: string;
  type: string;
  size: number;
}): { valid: boolean; error?: string } {
  if (!file || !file.name) {
    return { valid: false, error: 'File name is required.' };
  }
  if (file.size <= 0) {
    return { valid: false, error: 'File appears to be empty.' };
  }
  if (file.size > MAX_EVIDENCE_FILE_BYTES) {
    return {
      valid: false,
      error: `File size exceeds maximum limit of 10 MB (${(file.size / (1024 * 1024)).toFixed(2)} MB).`,
    };
  }
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  const allowedExts = ['pdf', 'png', 'jpg', 'jpeg', 'webp', 'csv', 'txt'];
  const mimeOk =
    file.type === ''
      ? allowedExts.includes(ext)
      : ALLOWED_EVIDENCE_MIME_TYPES.includes(file.type) || allowedExts.includes(ext);

  if (!mimeOk) {
    return {
      valid: false,
      error: 'Unsupported file format. Allowed: PDF, PNG, JPG, WEBP, CSV, TXT.',
    };
  }
  return { valid: true };
}

function openEvidenceDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this environment.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open IndexedDB.'));
  });
}

export async function saveEvidenceBlob(
  id: string,
  fileName: string,
  mimeType: string,
  blob: Blob
): Promise<boolean> {
  try {
    const db = await openEvidenceDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put({
        id,
        fileName,
        mimeType,
        blob,
        savedAt: new Date().toISOString(),
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
    return true;
  } catch {
    return false;
  }
}

export async function loadEvidenceBlob(
  id: string
): Promise<{ fileName: string; mimeType: string; blob: Blob } | null> {
  try {
    const db = await openEvidenceDb();
    const record = await new Promise<{
      fileName: string;
      mimeType: string;
      blob: Blob;
    } | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return record;
  } catch {
    return null;
  }
}

export async function deleteEvidenceBlob(id: string): Promise<boolean> {
  try {
    const db = await openEvidenceDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
    return true;
  } catch {
    return false;
  }
}

export async function purgeAllEvidenceBlobs(): Promise<boolean> {
  try {
    const db = await openEvidenceDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
    return true;
  } catch {
    return false;
  }
}
