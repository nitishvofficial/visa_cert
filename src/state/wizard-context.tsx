/**
 * VisaCert Studio - Financial Certificate SaaS
 * Module: Wizard State Machine Context (SPEC-UI-001)
 */

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
} from 'react';
import { Decimal } from 'decimal.js';
import type {
  WizardStep,
  CertificateType,
  WizardState,
  WizardDraftPayload,
  StorageStatus,
  AnnexureData,
  ImmovablePropertyRow,
  BankBalanceRow,
  AnnualIncomeRow,
  EducationLoanRow,
  FamilySavingsRow,
} from './types.ts';
import {
  INITIAL_CA_DETAILS,
  INITIAL_CURRENCY_DETAILS,
  INITIAL_EXCHANGE_RATE_META,
  INITIAL_STUDENT_CLIENT_DETAILS,
  INITIAL_TOURIST_CLIENT_DETAILS,
  INITIAL_ANNEXURES,
  INITIAL_REVIEW_DECISION,
  INITIAL_SUMMARY,
  WIZARD_STEP_SEQUENCE,
} from './types.ts';
import {
  loadDraftFromSessionStorage,
  saveDraftToSessionStorage,
  clearDraftFromSessionStorage,
} from './storage.ts';
import {
  CADetailsSchema,
  CurrencyDetailsSchema,
  StudentVisaClientDetailsSchema,
  TouristVisaClientDetailsSchema,
} from '../domain/validation/schemas.ts';
import type {
  CADetailsInput,
  CurrencyDetailsInput,
  StudentVisaClientDetailsInput,
  TouristVisaClientDetailsInput,
} from '../domain/validation/schemas.ts';
import {
  computeCentralFinancialReport,
  convertAndRoundInrToFc,
} from '../domain/calculations/index.ts';
import {
  determineCertificateStatus,
  evaluateApprovalEligibility,
} from '../domain/rules/certificate-rules.ts';
import type {
  CAReviewDecision,
  EvidenceRecord,
  ExchangeRateMetadata,
} from '../domain/types.ts';
import {
  createStudentDemoProfile,
  createTouristDemoProfile,
} from './demo-profiles.ts';
import { generateSecureId } from '../infrastructure/crypto/encrypted-export.ts';

export interface WizardContextValue {
  state: WizardState;
  goToNextStep: () => boolean;
  goToPreviousStep: () => boolean;
  goToStep: (step: WizardStep) => void;
  setCertificateType: (type: CertificateType) => void;
  updateCADetails: (updates: Partial<CADetailsInput>) => void;
  updateCurrencyDetails: (updates: Partial<CurrencyDetailsInput>) => void;
  updateExchangeRateMeta: (updates: Partial<ExchangeRateMetadata>) => void;
  updateStudentClientDetails: (
    updates: Partial<StudentVisaClientDetailsInput>
  ) => void;
  updateTouristClientDetails: (
    updates: Partial<TouristVisaClientDetailsInput>
  ) => void;
  addAnnexureRow: (category: keyof AnnexureData) => void;
  appendAnnexureRows: (
    category: keyof AnnexureData,
    rows: Array<Record<string, unknown>>
  ) => void;
  removeAnnexureRow: (category: keyof AnnexureData, rowId: string) => void;
  updateAnnexureRow: (
    category: keyof AnnexureData,
    rowId: string,
    updates: Record<string, unknown>
  ) => void;
  loadDemoProfile: (type: CertificateType) => void;
  loadDraftSnapshot: (payload: WizardDraftPayload) => void;
  setClientAssociation: (clientId: string, certificateId?: string) => void;
  submitCAReviewDecision: (decision: CAReviewDecision) => void;
  markAsGenerated: (mode?: 'draft' | 'final', normalizedUdin?: string, finalizedAt?: string) => void;
  setEvidenceContext: (records: EvidenceRecord[]) => void;
  resetDraft: (targetStep?: WizardStep) => void;
  clearStepErrors: () => void;
  validateCurrentStep: () => boolean;
  getSerializableDraft: () => WizardDraftPayload;
}

const WizardContext = createContext<WizardContextValue | null>(null);

export interface WizardProviderProps {
  children: React.ReactNode;
  initialStorage?: Storage | null;
}

export const WizardProvider: React.FC<WizardProviderProps> = ({
  children,
  initialStorage,
}) => {
  // Load from sessionStorage exactly ONCE per mount
  const initialLoadRef = useRef<ReturnType<typeof loadDraftFromSessionStorage> | null>(null);
  if (initialLoadRef.current === null) {
    initialLoadRef.current = loadDraftFromSessionStorage(initialStorage);
  }
  const loaded = initialLoadRef.current;

  const [certificateId, setCertificateId] = useState<string>(
    () => loaded.data?.certificateId || generateSecureId('cert')
  );
  const [clientId, setClientId] = useState<string>(
    () => loaded.data?.clientId || generateSecureId('client')
  );
  const [isDemoProfile, setIsDemoProfile] = useState<boolean>(
    () => Boolean(loaded.data?.isDemoProfile)
  );
  const [hasBeenGenerated, setHasBeenGenerated] = useState<boolean>(
    () => Boolean(loaded.data?.hasBeenGenerated && loaded.data?.isFinalized)
  );
  const [isFinalized, setIsFinalized] = useState<boolean>(
    () => Boolean(loaded.data?.isFinalized)
  );
  const [finalizedAt, setFinalizedAt] = useState<string | undefined>(
    () => loaded.data?.finalizedAt
  );
  const [activeStep, setActiveStep] = useState<WizardStep>(
    () => loaded.data?.activeStep || 'entry'
  );
  const [certificateType, setCertificateTypeState] = useState<CertificateType>(
    () => loaded.data?.certificateType || 'student_visa'
  );
  const [caDetails, setCADetailsState] = useState<CADetailsInput>(
    () => loaded.data?.caDetails || INITIAL_CA_DETAILS
  );
  const [currencyDetails, setCurrencyDetailsState] = useState<CurrencyDetailsInput>(
    () => loaded.data?.currencyDetails || INITIAL_CURRENCY_DETAILS
  );
  const [exchangeRateMeta, setExchangeRateMetaState] = useState<ExchangeRateMetadata>(
    () => loaded.data?.exchangeRateMeta || INITIAL_EXCHANGE_RATE_META
  );
  const [studentClientDetails, setStudentClientDetailsState] =
    useState<StudentVisaClientDetailsInput>(
      () => loaded.data?.studentClientDetails || INITIAL_STUDENT_CLIENT_DETAILS
    );
  const [touristClientDetails, setTouristClientDetailsState] =
    useState<TouristVisaClientDetailsInput>(
      () => loaded.data?.touristClientDetails || INITIAL_TOURIST_CLIENT_DETAILS
    );
  const [rawAnnexures, setAnnexuresState] = useState<AnnexureData>(
    () => loaded.data?.annexures || INITIAL_ANNEXURES
  );
  const [reviewDecision, setReviewDecision] = useState<CAReviewDecision>(
    () => loaded.data?.reviewDecision || INITIAL_REVIEW_DECISION
  );
  const [evidenceContext, setEvidenceContext] = useState<EvidenceRecord[]>([]);

  const [storageStatus, setStorageStatus] = useState<StorageStatus>(() => loaded.status);
  const [storageWarning, setStorageWarning] = useState<string | undefined>(
    () => loaded.warning
  );
  const [stepErrors, setStepErrors] = useState<Record<string, string>>({});
  const [isDirty, setIsDirty] = useState<boolean>(false);

  const clientDetails = useMemo(() => {
    return certificateType === 'student_visa'
      ? studentClientDetails
      : touristClientDetails;
  }, [certificateType, studentClientDetails, touristClientDetails]);

  // Central deterministic calculation & reconciliation engine
  const engineReport = useMemo(() => {
    const rate =
      currencyDetails.exchangeRateINR > 0 ? currencyDetails.exchangeRateINR : 84.5;
    try {
      return computeCentralFinancialReport({
        certificateType,
        isEducationLoanAvailed: Boolean(studentClientDetails.educationLoanAvailed),
        currency: {
          currencyCode: currencyDetails.currencyCode || 'USD',
          currencySymbol: currencyDetails.currencySymbol || '$',
          exchangeRateINR: rate,
        },
        exchangeRateMeta,
        udin: caDetails.udin,
        annexures: {
          immovableProperties: rawAnnexures.immovableProperties.map((r) => ({
            id: r.id,
            amountINR: r.amountINR,
            ownershipPercentage: r.ownershipPercentage,
            label: r.propertyType,
            secondaryLabel: r.address,
            ownerName: r.heldInNameOf,
          })),
          bankBalances: rawAnnexures.bankBalances.map((r) => ({
            id: r.id,
            amountINR: r.amountINR,
            ownershipPercentage: r.ownershipPercentage,
            label: r.bankName,
            secondaryLabel: r.accountNumber,
          })),
          familySavings: rawAnnexures.familySavings.map((r) => ({
            id: r.id,
            amountINR: r.amountINR,
            ownershipPercentage: r.ownershipPercentage,
            label: r.particulars || r.category,
          })),
          annualIncomes: rawAnnexures.annualIncomes.map((r) => ({
            id: r.id,
            amountINR: r.amountINR,
            ownershipPercentage: r.ownershipPercentage,
            label: r.earnedBy || r.category,
            secondaryLabel: r.description,
          })),
          educationLoans: rawAnnexures.educationLoans.map((r) => ({
            id: r.id,
            amountINR: r.amountINR,
            ownershipPercentage: r.ownershipPercentage,
            label: r.bankName,
            secondaryLabel: r.accountNumber,
            ownerName: r.loanHeldInNameOf,
          })),
        },
        evidenceRecords: evidenceContext.filter(
          (e) => e.certificateId === certificateId
        ),
      });
    } catch {
      return {
        summary: INITIAL_SUMMARY,
        rowConvertedFC: {},
        rowEffectiveINR: {},
        perAnnexure: {
          immovableProperties: { rawINR: 0, effectiveINR: 0, convertedFC: 0, rowCount: 0 },
          bankBalances: { rawINR: 0, effectiveINR: 0, convertedFC: 0, rowCount: 0 },
          annualIncomes: { rawINR: 0, effectiveINR: 0, convertedFC: 0, rowCount: 0 },
          educationLoans: { rawINR: 0, effectiveINR: 0, convertedFC: 0, rowCount: 0 },
          familySavings: { rawINR: 0, effectiveINR: 0, convertedFC: 0, rowCount: 0 },
        },
        totalAssetsWords: `${currencyDetails.currencyCode || 'USD'} Zero only`,
        annualIncomeWords: `${currencyDetails.currencyCode || 'USD'} Zero only`,
        warnings: [],
        blockingErrorCount: 0,
      };
    }
  }, [
    rawAnnexures,
    currencyDetails,
    exchangeRateMeta,
    certificateType,
    studentClientDetails.educationLoanAvailed,
    caDetails.udin,
    evidenceContext,
    certificateId,
  ]);

  // Always derive up-to-date row amountFC from active exchangeRateINR (prevents stale FX values)
  const annexures: AnnexureData = useMemo(() => {
    const syncList = <T extends { id: string; amountINR: number; amountFC: number }>(
      list: T[]
    ): T[] =>
      list.map((row) => ({
        ...row,
        amountFC: engineReport.rowConvertedFC[row.id] ?? row.amountFC,
      }));

    return {
      immovableProperties: syncList(rawAnnexures.immovableProperties),
      bankBalances: syncList(rawAnnexures.bankBalances),
      annualIncomes: syncList(rawAnnexures.annualIncomes),
      educationLoans: syncList(rawAnnexures.educationLoans),
      familySavings: syncList(rawAnnexures.familySavings),
    };
  }, [rawAnnexures, engineReport.rowConvertedFC]);

  const lifecycleStatus = useMemo(() => {
    const eligibility = evaluateApprovalEligibility({
      certificateType,
      caDetails,
      currencyDetails,
      studentClientDetails,
      touristClientDetails,
      totalAssetsINR: engineReport.summary.totalAssetsINR,
      warnings: engineReport.warnings,
    });
    return determineCertificateStatus({
      isDataComplete: eligibility.isDataComplete,
      review: reviewDecision,
      hasBeenGenerated,
    });
  }, [
    certificateType,
    caDetails,
    currencyDetails,
    studentClientDetails,
    touristClientDetails,
    engineReport.summary.totalAssetsINR,
    engineReport.warnings,
    reviewDecision,
    hasBeenGenerated,
  ]);

  const getSerializableDraft = useCallback((): WizardDraftPayload => {
    return {
      version: '2.0.0',
      lastSavedAt: new Date().toISOString(),
      certificateId,
      clientId,
      isDemoProfile,
      hasBeenGenerated,
      isFinalized,
      exportMode: isFinalized ? 'final' : 'draft',
      finalizedAt,
      udin: caDetails.udin || '',
      activeStep,
      certificateType,
      caDetails,
      currencyDetails,
      exchangeRateMeta,
      studentClientDetails,
      touristClientDetails,
      annexures,
      reviewDecision,
    };
  }, [
    certificateId,
    clientId,
    isDemoProfile,
    hasBeenGenerated,
    isFinalized,
    finalizedAt,
    activeStep,
    certificateType,
    caDetails,
    currencyDetails,
    exchangeRateMeta,
    studentClientDetails,
    touristClientDetails,
    annexures,
    reviewDecision,
  ]);

  // Persist State Changes to Session Storage (key: visacert_draft)
  useEffect(() => {
    const payload = getSerializableDraft();
    const res = saveDraftToSessionStorage(payload, initialStorage);
    setStorageStatus(res.status);
    setStorageWarning(res.warning);
  }, [getSerializableDraft, initialStorage]);

  // Step Validation Guard
  const validateCurrentStep = useCallback((): boolean => {
    const errors: Record<string, string> = {};

    if (activeStep === 'ca_details') {
      const parsed = CADetailsSchema.safeParse(caDetails);
      if (!parsed.success) {
        parsed.error.issues.forEach((issue) => {
          const key = issue.path.join('.') || 'root';
          errors[key] = issue.message;
        });
      }
    } else if (activeStep === 'currency') {
      const parsed = CurrencyDetailsSchema.safeParse(currencyDetails);
      if (!parsed.success) {
        parsed.error.issues.forEach((issue) => {
          const key = issue.path.join('.') || 'root';
          errors[key] = issue.message;
        });
      }
    } else if (activeStep === 'client') {
      if (certificateType === 'student_visa') {
        const parsed =
          StudentVisaClientDetailsSchema.safeParse(studentClientDetails);
        if (!parsed.success) {
          parsed.error.issues.forEach((issue) => {
            const key = issue.path.join('.') || 'root';
            errors[key] = issue.message;
          });
        }
      } else {
        const parsed =
          TouristVisaClientDetailsSchema.safeParse(touristClientDetails);
        if (!parsed.success) {
          parsed.error.issues.forEach((issue) => {
            const key = issue.path.join('.') || 'root';
            errors[key] = issue.message;
          });
        }
      }
    } else if (activeStep === 'annexures') {
      if (engineReport.summary.totalAssetsINR <= 0) {
        errors['annexures'] =
          'Please enter at least one positive asset valuation across Annexures I, II, or V before proceeding.';
      }
      if (engineReport.blockingErrorCount > 0) {
        errors['blocking'] =
          'Resolve blocking financial calculation issues before continuing.';
      }
    }

    setStepErrors(errors);
    return Object.keys(errors).length === 0;
  }, [
    activeStep,
    caDetails,
    currencyDetails,
    certificateType,
    studentClientDetails,
    touristClientDetails,
    engineReport.summary.totalAssetsINR,
    engineReport.blockingErrorCount,
  ]);

  const goToNextStep = useCallback((): boolean => {
    const isValid = validateCurrentStep();
    if (!isValid) return false;

    const currentIndex = WIZARD_STEP_SEQUENCE.indexOf(activeStep);
    if (currentIndex < WIZARD_STEP_SEQUENCE.length - 1) {
      setActiveStep(WIZARD_STEP_SEQUENCE[currentIndex + 1]);
      setStepErrors({});
      return true;
    }
    return false;
  }, [activeStep, validateCurrentStep]);

  const goToPreviousStep = useCallback((): boolean => {
    const currentIndex = WIZARD_STEP_SEQUENCE.indexOf(activeStep);
    if (currentIndex > 0) {
      setActiveStep(WIZARD_STEP_SEQUENCE[currentIndex - 1]);
      setStepErrors({});
      return true;
    }
    return false;
  }, [activeStep]);

  const goToStep = useCallback((step: WizardStep) => {
    setActiveStep(step);
    setStepErrors({});
  }, []);

  const invalidateApprovalIfEdited = useCallback(() => {
    setReviewDecision((prev) =>
      prev.status === 'approved'
        ? { ...prev, status: 'pending', checklistConfirmed: false }
        : prev
    );
    setHasBeenGenerated(false);
    setIsFinalized(false);
    setFinalizedAt(undefined);
  }, []);

  const setCertificateType = useCallback(
    (type: CertificateType) => {
      setCertificateTypeState(type);
      invalidateApprovalIfEdited();
      setIsDirty(true);
    },
    [invalidateApprovalIfEdited]
  );

  const updateCADetails = useCallback(
    (updates: Partial<CADetailsInput>) => {
      setCADetailsState((prev) => ({ ...prev, ...updates }));
      const onlyUdinUpdated =
        Object.keys(updates).length === 1 && Object.prototype.hasOwnProperty.call(updates, 'udin');
      if (onlyUdinUpdated) {
        setIsFinalized(false);
        setHasBeenGenerated(false);
        setFinalizedAt(undefined);
      } else {
        invalidateApprovalIfEdited();
      }
      setIsDirty(true);
    },
    [invalidateApprovalIfEdited]
  );

  const updateCurrencyDetails = useCallback(
    (updates: Partial<CurrencyDetailsInput>) => {
      setCurrencyDetailsState((prev) => {
        const next = { ...prev, ...updates };
        if (updates.currencyCode || updates.exchangeRateINR !== undefined) {
          const code = (next.currencyCode || 'USD').toUpperCase();
          let rateLabel = '0.00';
          try {
            const dec = new Decimal(next.exchangeRateINR || 0);
            if (dec.isFinite()) {
              rateLabel = dec.decimalPlaces() > 2 ? dec.toString() : dec.toFixed(2);
            }
          } catch {
            rateLabel = '0.00';
          }
          next.displayFormula = `1 ${code} = INR ${rateLabel}`;
        }
        return next;
      });
      if (updates.exchangeRateINR !== undefined || updates.currencyCode !== undefined) {
        setExchangeRateMetaState((prev) => ({
          ...prev,
          currencyCode: (updates.currencyCode || prev.currencyCode).toUpperCase(),
          exchangeRateINR:
            updates.exchangeRateINR !== undefined
              ? updates.exchangeRateINR
              : prev.exchangeRateINR,
        }));
      }
      invalidateApprovalIfEdited();
      setIsDirty(true);
    },
    [invalidateApprovalIfEdited]
  );

  const updateExchangeRateMeta = useCallback(
    (updates: Partial<ExchangeRateMetadata>) => {
      setExchangeRateMetaState((prev) => ({ ...prev, ...updates }));
      setIsDirty(true);
    },
    []
  );

  const updateStudentClientDetails = useCallback(
    (updates: Partial<StudentVisaClientDetailsInput>) => {
      setStudentClientDetailsState((prev) => ({ ...prev, ...updates }));
      setIsDemoProfile(false);
      invalidateApprovalIfEdited();
      setIsDirty(true);
    },
    [invalidateApprovalIfEdited]
  );

  const updateTouristClientDetails = useCallback(
    (updates: Partial<TouristVisaClientDetailsInput>) => {
      setTouristClientDetailsState((prev) => ({ ...prev, ...updates }));
      setIsDemoProfile(false);
      invalidateApprovalIfEdited();
      setIsDirty(true);
    },
    [invalidateApprovalIfEdited]
  );

  const addAnnexureRow = useCallback((category: keyof AnnexureData) => {
    const newId = generateSecureId(category.substring(0, 4));
    setAnnexuresState((prev) => {
      switch (category) {
        case 'immovableProperties': {
          const newRow: ImmovablePropertyRow = {
            id: newId,
            propertyType: 'Residential Flat',
            measurement: '',
            address: '',
            heldInNameOf: '',
            relationshipWithApplicant: 'Self',
            ownershipPercentage: 100,
            amountINR: 0,
            amountFC: 0,
          };
          return {
            ...prev,
            immovableProperties: [...prev.immovableProperties, newRow],
          };
        }
        case 'bankBalances': {
          const newRow: BankBalanceRow = {
            id: newId,
            accountType: 'savings_account',
            bankName: '',
            accountNumber: '',
            ownershipPercentage: 100,
            amountINR: 0,
            amountFC: 0,
          };
          return { ...prev, bankBalances: [...prev.bankBalances, newRow] };
        }
        case 'annualIncomes': {
          const newRow: AnnualIncomeRow = {
            id: newId,
            category: 'gross_total_income',
            earnedBy: '',
            ownershipPercentage: 100,
            amountINR: 0,
            amountFC: 0,
          };
          return { ...prev, annualIncomes: [...prev.annualIncomes, newRow] };
        }
        case 'educationLoans': {
          const newRow: EducationLoanRow = {
            id: newId,
            bankName: '',
            accountNumber: '',
            branch: '',
            loanHeldInNameOf: '',
            ownershipPercentage: 100,
            amountINR: 0,
            amountFC: 0,
          };
          return { ...prev, educationLoans: [...prev.educationLoans, newRow] };
        }
        case 'familySavings': {
          const newRow: FamilySavingsRow = {
            id: newId,
            category: 'gold',
            particulars: '',
            ownershipPercentage: 100,
            amountINR: 0,
            amountFC: 0,
          };
          return { ...prev, familySavings: [...prev.familySavings, newRow] };
        }
        default:
          return prev;
      }
    });
    invalidateApprovalIfEdited();
    setIsDirty(true);
  }, [invalidateApprovalIfEdited]);

  const appendAnnexureRows = useCallback(
    (category: keyof AnnexureData, rows: Array<Record<string, unknown>>) => {
      const rate =
        currencyDetails.exchangeRateINR > 0 ? currencyDetails.exchangeRateINR : 84.5;
      setAnnexuresState((prev) => {
        const mapped = rows.map((r) => {
          const amountINR = Math.max(0, Number(r.amountINR) || 0);
          return {
            ...r,
            id: generateSecureId(category.substring(0, 4)),
            ownershipPercentage:
              r.ownershipPercentage !== undefined
                ? Number(r.ownershipPercentage)
                : r.importOrigin === 'txt_import_unverified'
                  ? undefined
                  : 100,
            amountINR,
            amountFC: convertAndRoundInrToFc(amountINR, rate),
          };
        });
        return {
          ...prev,
          [category]: [...prev[category], ...mapped],
        };
      });
      invalidateApprovalIfEdited();
      setIsDirty(true);
    },
    [currencyDetails.exchangeRateINR, invalidateApprovalIfEdited]
  );

  const removeAnnexureRow = useCallback(
    (category: keyof AnnexureData, rowId: string) => {
      setAnnexuresState((prev) => ({
        ...prev,
        [category]: (prev[category] as Array<{ id: string }>).filter(
          (r) => r.id !== rowId
        ),
      }));
      invalidateApprovalIfEdited();
      setIsDirty(true);
    },
    [invalidateApprovalIfEdited]
  );

  const updateAnnexureRow = useCallback(
    (
      category: keyof AnnexureData,
      rowId: string,
      updates: Record<string, unknown>
    ) => {
      const rate =
        currencyDetails.exchangeRateINR > 0 ? currencyDetails.exchangeRateINR : 84.5;

      setAnnexuresState((prev) => {
        const rows = prev[category] as unknown as Array<
          Record<string, unknown> & { id: string; amountINR: number; amountFC: number }
        >;
        const updatedRows = rows.map((row) => {
          if (row.id !== rowId) return row;
          const merged = { ...row, ...updates };
          if ('amountINR' in updates) {
            const inr = Number(updates.amountINR);
            merged.amountINR = Number.isFinite(inr) && inr >= 0 ? inr : 0;
            merged.amountFC = convertAndRoundInrToFc(merged.amountINR, rate);
          }
          return merged;
        });
        return { ...prev, [category]: updatedRows };
      });
      invalidateApprovalIfEdited();
      setIsDirty(true);
    },
    [currencyDetails.exchangeRateINR, invalidateApprovalIfEdited]
  );

  const loadDraftSnapshot = useCallback((payload: WizardDraftPayload) => {
    setCertificateId(payload.certificateId || generateSecureId('cert'));
    setClientId(payload.clientId || generateSecureId('client'));
    setIsDemoProfile(Boolean(payload.isDemoProfile));
    const finalizedFlag = Boolean(payload.isFinalized || payload.exportMode === 'final');
    setHasBeenGenerated(Boolean(finalizedFlag || payload.hasBeenGenerated));
    setIsFinalized(finalizedFlag);
    setFinalizedAt(payload.finalizedAt);
    setActiveStep(payload.activeStep || 'cert_select');
    setCertificateTypeState(payload.certificateType || 'student_visa');
    setCADetailsState(payload.caDetails || INITIAL_CA_DETAILS);
    setCurrencyDetailsState(payload.currencyDetails || INITIAL_CURRENCY_DETAILS);
    setExchangeRateMetaState(
      payload.exchangeRateMeta || INITIAL_EXCHANGE_RATE_META
    );
    setStudentClientDetailsState(
      payload.studentClientDetails || INITIAL_STUDENT_CLIENT_DETAILS
    );
    setTouristClientDetailsState(
      payload.touristClientDetails || INITIAL_TOURIST_CLIENT_DETAILS
    );
    setAnnexuresState(payload.annexures || INITIAL_ANNEXURES);
    setReviewDecision(payload.reviewDecision || INITIAL_REVIEW_DECISION);
    setStepErrors({});
    setIsDirty(false);
  }, []);

  const loadDemoProfile = useCallback(
    (type: CertificateType) => {
      const demo =
        type === 'student_visa'
          ? createStudentDemoProfile()
          : createTouristDemoProfile();
      loadDraftSnapshot(demo);
    },
    [loadDraftSnapshot]
  );

  const setClientAssociation = useCallback(
    (nextClientId: string, nextCertId?: string) => {
      setClientId(nextClientId);
      if (nextCertId) setCertificateId(nextCertId);
    },
    []
  );

  const submitCAReviewDecision = useCallback((decision: CAReviewDecision) => {
    setReviewDecision(decision);
    setIsDirty(true);
  }, []);

  const markAsGenerated = useCallback(
    (mode: 'draft' | 'final' = 'final', normalizedUdin?: string, nextFinalizedAt?: string) => {
      if (mode !== 'final') {
        return;
      }
      if (normalizedUdin) {
        setCADetailsState((prev) => ({ ...prev, udin: normalizedUdin }));
      }
      setIsFinalized(true);
      setHasBeenGenerated(true);
      setFinalizedAt(nextFinalizedAt || new Date().toISOString());
    },
    []
  );

  const resetDraft = useCallback(
    (targetStep: WizardStep = 'cert_select') => {
      clearDraftFromSessionStorage(initialStorage);
      setCertificateId(generateSecureId('cert'));
      setClientId(generateSecureId('client'));
      setIsDemoProfile(false);
      setHasBeenGenerated(false);
      setIsFinalized(false);
      setFinalizedAt(undefined);
      setActiveStep(targetStep);
      setCertificateTypeState('student_visa');
      setCADetailsState(INITIAL_CA_DETAILS);
      setCurrencyDetailsState(INITIAL_CURRENCY_DETAILS);
      setExchangeRateMetaState(INITIAL_EXCHANGE_RATE_META);
      setStudentClientDetailsState(INITIAL_STUDENT_CLIENT_DETAILS);
      setTouristClientDetailsState(INITIAL_TOURIST_CLIENT_DETAILS);
      setAnnexuresState(INITIAL_ANNEXURES);
      setReviewDecision(INITIAL_REVIEW_DECISION);
      setStepErrors({});
      setIsDirty(false);
    },
    [initialStorage]
  );

  const clearStepErrors = useCallback(() => {
    setStepErrors({});
  }, []);

  const state: WizardState = useMemo(
    () => ({
      certificateId,
      clientId,
      isDemoProfile,
      hasBeenGenerated,
      isFinalized,
      finalizedAt,
      lifecycleStatus,
      activeStep,
      certificateType,
      caDetails,
      currencyDetails,
      exchangeRateMeta,
      studentClientDetails,
      touristClientDetails,
      clientDetails,
      annexures,
      summary: engineReport.summary,
      rowConvertedFC: engineReport.rowConvertedFC,
      totalAssetsWords: engineReport.totalAssetsWords,
      annualIncomeWords: engineReport.annualIncomeWords,
      warnings: engineReport.warnings,
      blockingErrorCount: engineReport.blockingErrorCount,
      reviewDecision,
      storageStatus,
      storageWarning,
      stepErrors,
      isDirty,
    }),
    [
      certificateId,
      clientId,
      isDemoProfile,
      hasBeenGenerated,
      isFinalized,
      finalizedAt,
      lifecycleStatus,
      activeStep,
      certificateType,
      caDetails,
      currencyDetails,
      exchangeRateMeta,
      studentClientDetails,
      touristClientDetails,
      clientDetails,
      annexures,
      engineReport,
      reviewDecision,
      storageStatus,
      storageWarning,
      stepErrors,
      isDirty,
    ]
  );

  const value: WizardContextValue = useMemo(
    () => ({
      state,
      goToNextStep,
      goToPreviousStep,
      goToStep,
      setCertificateType,
      updateCADetails,
      updateCurrencyDetails,
      updateExchangeRateMeta,
      updateStudentClientDetails,
      updateTouristClientDetails,
      addAnnexureRow,
      appendAnnexureRows,
      removeAnnexureRow,
      updateAnnexureRow,
      loadDemoProfile,
      loadDraftSnapshot,
      setClientAssociation,
      submitCAReviewDecision,
      markAsGenerated,
      setEvidenceContext,
      resetDraft,
      clearStepErrors,
      validateCurrentStep,
      getSerializableDraft,
    }),
    [
      state,
      goToNextStep,
      goToPreviousStep,
      goToStep,
      setCertificateType,
      updateCADetails,
      updateCurrencyDetails,
      updateExchangeRateMeta,
      updateStudentClientDetails,
      updateTouristClientDetails,
      addAnnexureRow,
      appendAnnexureRows,
      removeAnnexureRow,
      updateAnnexureRow,
      loadDemoProfile,
      loadDraftSnapshot,
      setClientAssociation,
      submitCAReviewDecision,
      markAsGenerated,
      resetDraft,
      clearStepErrors,
      validateCurrentStep,
      getSerializableDraft,
    ]
  );

  return (
    <WizardContext.Provider value={value}>{children}</WizardContext.Provider>
  );
};

export function useWizard(): WizardContextValue {
  const context = useContext(WizardContext);
  if (!context) {
    throw new Error('useWizard must be used within a <WizardProvider>');
  }
  return context;
}
