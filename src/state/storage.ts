/**
 * VisaCert Studio - Financial Certificate Generation Core Engine
 * Module: Session Storage Manager (R-STORE-001, SPEC-UI-001 Section 6)
 *
 * Guarantees:
 * - Scoped exclusively to sessionStorage (zero writes to localStorage).
 * - Graceful fallback to in-memory state on quota or access errors.
 * - Defensive recovery on malformed JSON payloads or structurally invalid drafts.
 */

import type {
  WizardDraftPayload,
  StorageOperationResult,
  LoadDraftResult,
} from './types.ts';

export const SESSION_STORAGE_KEY = 'visacert_draft';

export const STORAGE_WARNINGS = {
  UNAVAILABLE:
    '⚠️ Warning: Browser session storage is disabled or unavailable. Draft data will remain available while navigating, but will be lost if you refresh or close this page.',
  QUOTA_EXCEEDED:
    '⚠️ Warning: Browser session storage quota exceeded. Changes are held in volatile memory only and will not survive a page refresh.',
  MALFORMED_DATA:
    '⚠️ Notice: Previous draft data was malformed or corrupted. A fresh draft has been initialized.',
};

/**
 * Safely resolves the active sessionStorage reference.
 * Returns null if window is undefined or sessionStorage access throws a security error.
 */
export function getSafeSessionStorage(): Storage | null {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) {
      return null;
    }
    const testKey = '__visacert_storage_test__';
    window.sessionStorage.setItem(testKey, '1');
    window.sessionStorage.removeItem(testKey);
    return window.sessionStorage;
  } catch {
    return null;
  }
}

function isValidDraftStructure(val: unknown): val is WizardDraftPayload {
  if (!val || typeof val !== 'object' || Array.isArray(val)) {
    return false;
  }
  const obj = val as Record<string, unknown>;
  if (
    typeof obj.activeStep !== 'string' ||
    typeof obj.certificateType !== 'string' ||
    !obj.caDetails ||
    typeof obj.caDetails !== 'object' ||
    !obj.currencyDetails ||
    typeof obj.currencyDetails !== 'object'
  ) {
    return false;
  }
  return true;
}

/**
 * Persists draft payload to sessionStorage.
 * Handles quota exceeded and access errors gracefully without throwing.
 */
export function saveDraftToSessionStorage(
  draft: WizardDraftPayload,
  storage: Storage | null = getSafeSessionStorage()
): StorageOperationResult {
  if (!storage) {
    return {
      success: false,
      status: 'unavailable',
      warning: STORAGE_WARNINGS.UNAVAILABLE,
    };
  }

  try {
    const serialized = JSON.stringify(draft);
    storage.setItem(SESSION_STORAGE_KEY, serialized);
    return {
      success: true,
      status: 'available',
    };
  } catch (error: unknown) {
    const isQuota =
      error instanceof DOMException &&
      (error.name === 'QuotaExceededError' ||
        error.code === 22 ||
        error.code === 1014);

    if (isQuota) {
      return {
        success: false,
        status: 'quota_exceeded',
        warning: STORAGE_WARNINGS.QUOTA_EXCEEDED,
      };
    }

    return {
      success: false,
      status: 'unavailable',
      warning: STORAGE_WARNINGS.UNAVAILABLE,
    };
  }
}

/**
 * Loads and parses draft payload from sessionStorage.
 * Safely recovers on malformed JSON, structurally invalid payloads, or access errors.
 */
export function loadDraftFromSessionStorage(
  storage: Storage | null = getSafeSessionStorage()
): LoadDraftResult {
  if (!storage) {
    return {
      success: false,
      status: 'unavailable',
      warning: STORAGE_WARNINGS.UNAVAILABLE,
    };
  }

  try {
    const raw = storage.getItem(SESSION_STORAGE_KEY);
    if (!raw) {
      return {
        success: true,
        status: 'available',
        data: undefined,
      };
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      try {
        storage.removeItem(SESSION_STORAGE_KEY);
      } catch {
        // ignore secondary removal error
      }
      return {
        success: false,
        status: 'malformed_recovered',
        warning: STORAGE_WARNINGS.MALFORMED_DATA,
      };
    }

    if (!isValidDraftStructure(parsed)) {
      try {
        storage.removeItem(SESSION_STORAGE_KEY);
      } catch {
        // ignore
      }
      return {
        success: false,
        status: 'malformed_recovered',
        warning: STORAGE_WARNINGS.MALFORMED_DATA,
      };
    }

    return {
      success: true,
      status: 'available',
      data: parsed,
    };
  } catch {
    return {
      success: false,
      status: 'unavailable',
      warning: STORAGE_WARNINGS.UNAVAILABLE,
    };
  }
}

/**
 * Purges draft payload from sessionStorage.
 */
export function clearDraftFromSessionStorage(
  storage: Storage | null = getSafeSessionStorage()
): boolean {
  if (!storage) return false;
  try {
    storage.removeItem(SESSION_STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}
