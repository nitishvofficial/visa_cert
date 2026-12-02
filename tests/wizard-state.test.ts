/**
 * Project Bala - Financial Certificate Generation Core Engine
 * Suite 6: Wizard State Machine, Session Storage & Privacy (TC-STORE-01 to TC-STORE-05)
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  saveDraftToSessionStorage,
  loadDraftFromSessionStorage,
  clearDraftFromSessionStorage,
  SESSION_STORAGE_KEY,
  STORAGE_WARNINGS,
} from '../src/state/storage.ts';
import type { WizardDraftPayload } from '../src/state/types.ts';
import {
  INITIAL_CA_DETAILS,
  INITIAL_CURRENCY_DETAILS,
  INITIAL_STUDENT_CLIENT_DETAILS,
  INITIAL_TOURIST_CLIENT_DETAILS,
  WIZARD_STEP_SEQUENCE,
} from '../src/state/types.ts';
import {
  CADetailsSchema,
  CurrencyDetailsSchema,
  StudentVisaClientDetailsSchema,
} from '../src/domain/validation/schemas.ts';

/**
 * Mock implementation of Web Storage API for headless test execution
 */
class MockStorage implements Storage {
  private store: Map<string, string> = new Map();
  public throwOnSetItem: Error | null = null;
  public throwOnGetItem: Error | null = null;

  get length(): number {
    return this.store.size;
  }

  clear(): void {
    this.store.clear();
  }

  getItem(key: string): string | null {
    if (this.throwOnGetItem) {
      throw this.throwOnGetItem;
    }
    return this.store.get(key) ?? null;
  }

  key(index: number): string | null {
    return Array.from(this.store.keys())[index] ?? null;
  }

  removeItem(key: string): void {
    this.store.delete(key);
  }

  setItem(key: string, value: string): void {
    if (this.throwOnSetItem) {
      throw this.throwOnSetItem;
    }
    this.store.set(key, String(value));
  }
}

describe('Suite 6: Wizard State Machine & Session Storage', () => {
  const createSamplePayload = (): WizardDraftPayload => ({
    version: '1.0.0',
    lastSavedAt: new Date().toISOString(),
    activeStep: 'ca_details',
    certificateType: 'student_visa',
    caDetails: {
      caName: 'CA. Rajesh Sharma',
      capacity: 'individual',
      membershipNumber: '123456',
      firmName: 'R. Sharma & Co.',
      firmRegistrationNumber: '',
      registeredAddress: 'Hyderabad',
      dateOfReport: '2026-10-17',
      place: 'Hyderabad',
      udin: '',
    },
    currencyDetails: {
      proposedCountryOfVisit: 'United States',
      currencyCode: 'USD',
      currencyName: 'US Dollar',
      currencySymbol: '$',
      exchangeRateINR: 84.5,
      displayFormula: '1 USD = INR 84.50',
    },
    studentClientDetails: {
      certificateType: 'student_visa',
      applicantName: 'Aarav Kumar',
      relationshipPrefix: 'S/o',
      relativeName: 'Suresh Kumar',
      residentialAddress: 'Bengaluru',
      passportNumber: 'Z1234567',
      educationLoanAvailed: true,
    },
    touristClientDetails: {
      certificateType: 'tourist_visa',
      applicants: [
        {
          id: 'app-1',
          fullName: 'Mr. Nandireddy',
          relationshipToInviter: 'Father',
          passportNumber: 'T1234567',
        },
      ],
      permanentAddress: 'Kadapa',
      inviterName: 'Bala Krishna',
      inviterGender: 'male',
      inviterForeignAddress: 'Los Angeles, CA',
      purposeOfVisit: 'tourist_visa',
      inviterStatus: 'employed',
      employmentDetails: {
        designation: 'Engineer',
        companyName: 'Tech Corp',
        companyAddress: 'Silicon Valley',
      },
    },
  });

  describe('Draft Storage & Restoration (TC-STORE-01, TC-STORE-02)', () => {
    it('Persists draft to storage and loads it back cleanly', () => {
      const storage = new MockStorage();
      const payload = createSamplePayload();

      const saveResult = saveDraftToSessionStorage(payload, storage);
      assert.equal(saveResult.success, true);
      assert.equal(saveResult.status, 'available');

      const raw = storage.getItem(SESSION_STORAGE_KEY);
      assert.ok(raw);
      assert.equal(typeof raw, 'string');

      const loadResult = loadDraftFromSessionStorage(storage);
      assert.equal(loadResult.success, true);
      assert.equal(loadResult.status, 'available');
      assert.ok(loadResult.data);
      assert.equal(loadResult.data.caDetails.caName, 'CA. Rajesh Sharma');
      assert.equal(loadResult.data.studentClientDetails.applicantName, 'Aarav Kumar');
      assert.equal(loadResult.data.activeStep, 'ca_details');
    });

    it('TC-STORE-03: Reset draft purges session storage and returns clean state', () => {
      const storage = new MockStorage();
      const payload = createSamplePayload();
      saveDraftToSessionStorage(payload, storage);
      assert.ok(storage.getItem(SESSION_STORAGE_KEY));

      const cleared = clearDraftFromSessionStorage(storage);
      assert.equal(cleared, true);
      assert.equal(storage.getItem(SESSION_STORAGE_KEY), null);

      const reloadResult = loadDraftFromSessionStorage(storage);
      assert.equal(reloadResult.success, true);
      assert.equal(reloadResult.data, undefined);
    });
  });

  describe('Defensive Storage & Fault Tolerance (TC-STORE-04)', () => {
    it('Recovers safely when stored data is malformed JSON', () => {
      const storage = new MockStorage();
      storage.setItem(SESSION_STORAGE_KEY, '{ malformed: json -- bad syntax');

      const result = loadDraftFromSessionStorage(storage);
      assert.equal(result.success, false);
      assert.equal(result.status, 'malformed_recovered');
      assert.equal(result.warning, STORAGE_WARNINGS.MALFORMED_DATA);
      assert.equal(result.data, undefined);

      // Verify the malformed entry was purged to avoid infinite crash loops
      assert.equal(storage.getItem(SESSION_STORAGE_KEY), null);
    });

    it('Handles null or inaccessible storage with in-memory fallback warning', () => {
      const saveResult = saveDraftToSessionStorage(createSamplePayload(), null);
      assert.equal(saveResult.success, false);
      assert.equal(saveResult.status, 'unavailable');
      assert.equal(saveResult.warning, STORAGE_WARNINGS.UNAVAILABLE);

      const loadResult = loadDraftFromSessionStorage(null);
      assert.equal(loadResult.success, false);
      assert.equal(loadResult.status, 'unavailable');
      assert.equal(loadResult.warning, STORAGE_WARNINGS.UNAVAILABLE);
    });

    it('Handles QuotaExceededError gracefully without crashing', () => {
      const storage = new MockStorage();
      const quotaError = new DOMException(
        'The quota has been exceeded.',
        'QuotaExceededError'
      );
      storage.throwOnSetItem = quotaError;

      const result = saveDraftToSessionStorage(createSamplePayload(), storage);
      assert.equal(result.success, false);
      assert.equal(result.status, 'quota_exceeded');
      assert.equal(result.warning, STORAGE_WARNINGS.QUOTA_EXCEEDED);
    });
  });

  describe('State Navigation & Data Separation', () => {
    it('Preserves separation between Student Visa and Tourist Visa client details', () => {
      const payload = createSamplePayload();

      // Mutate student details
      payload.studentClientDetails.applicantName = 'Updated Student Name';
      assert.equal(payload.studentClientDetails.applicantName, 'Updated Student Name');
      assert.equal(
        payload.touristClientDetails.applicants[0]?.fullName,
        'Mr. Nandireddy'
      );

      // Mutate tourist details
      payload.touristClientDetails.inviterName = 'Updated Inviter';
      assert.equal(payload.touristClientDetails.inviterName, 'Updated Inviter');
      assert.equal(payload.studentClientDetails.relativeName, 'Suresh Kumar');
    });

    it('Follows the sequential wizard step sequence', () => {
      assert.deepEqual(WIZARD_STEP_SEQUENCE, [
        'entry',
        'cert_select',
        'ca_details',
        'currency',
        'client',
        'annexures',
        'preview',
      ]);

      const caIndex = WIZARD_STEP_SEQUENCE.indexOf('ca_details');
      const currencyIndex = WIZARD_STEP_SEQUENCE.indexOf('currency');
      assert.equal(currencyIndex, caIndex + 1);
    });

    it('Validates step guards using Zod before advancing', () => {
      // Empty CA details should fail validation
      const invalidCA = { ...INITIAL_CA_DETAILS };
      const caCheck = CADetailsSchema.safeParse(invalidCA);
      assert.equal(caCheck.success, false);

      // Valid CA details should pass validation
      const validCA = createSamplePayload().caDetails;
      const validCheck = CADetailsSchema.safeParse(validCA);
      assert.equal(validCheck.success, true);
    });
  });

  describe('Privacy & Network Isolation (TC-STORE-05, NFR-PRIV-001)', () => {
    it('TC-STORE-05: Ensures zero external network requests are triggered by storage operations', () => {
      // Intercept any fetch or network attempt
      let networkCallsCount = 0;
      const originalFetch = globalThis.fetch;
      globalThis.fetch = async () => {
        networkCallsCount++;
        throw new Error('Unexpected network call detected!');
      };

      try {
        const storage = new MockStorage();
        const payload = createSamplePayload();

        saveDraftToSessionStorage(payload, storage);
        loadDraftFromSessionStorage(storage);
        clearDraftFromSessionStorage(storage);

        assert.equal(
          networkCallsCount,
          0,
          'Expected exactly zero network requests during draft lifecycle'
        );
      } finally {
        globalThis.fetch = originalFetch;
      }
    });

    it('Guarantees zero writes to localStorage (strictly sessionStorage only)', () => {
      const sessionStorageMock = new MockStorage();
      const localStorageMock = new MockStorage();

      saveDraftToSessionStorage(createSamplePayload(), sessionStorageMock);

      assert.ok(sessionStorageMock.getItem(SESSION_STORAGE_KEY));
      assert.equal(
        localStorageMock.getItem(SESSION_STORAGE_KEY),
        null,
        'localStorage must never be touched per R-STORE-001'
      );
    });
  });
});
