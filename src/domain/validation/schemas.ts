/**
 * VisaCert Studio - Financial Certificate Generation Core Engine
 * Module: Domain Validation Schemas (TASK-204 partial, Stage B)
 *
 * Governed strictly by:
 * - specs/data-schemas.md (SPEC-DATA-001)
 * - specs/requirements.md (SPEC-REQ-001)
 * - specs/open-questions.md (SPEC-QUES-001)
 *
 * Documented vs. Unsupported Constraints Policy:
 * 1. Membership Number: Enforced as a numeric string (4-8 digits, typically 5-6). We do NOT rigidly enforce exactly 6 digits to preserve compatibility with senior CAs.
 * 2. Firm Registration Number (FRN): Mandatory when capacity === 'partner', optional when 'individual'. We do NOT enforce rigid regex patterns (e.g. \d{6}[A-Z]) because ICAI firm registries contain historical variances.
 * 3. Telephone & Email: Excluded from CADetails per data-schemas.md.
 * 4. Passport Numbers: Enforced as non-empty alphanumeric strings without rigid single-country regexes to accommodate valid passport variations.
 * 5. UDIN: Flexible manual string input per R-UDIN-001. In draft stage it is optional; format is not rigidly locked to 18 characters.
 */

import { z } from 'zod';

// ============================================================================
// 0. ICAI UDIN & Annexure Row Validation Helpers
// ============================================================================

export const ICAI_UDIN_REGEX = /^[0-9]{8}[A-Z0-9]{10}$/;
export const UDIN_MANDATORY_MESSAGE = 'UDIN is mandatory for final certificate export.';

export interface UdinValidationResult {
  valid: boolean;
  reason?: 'missing' | 'format';
  message?: string;
  normalized?: string;
  membershipMatches?: boolean;
}

/**
 * Validates ICAI 18-character UDIN syntax (2-digit year + 6-digit membership block + 10 alphanumeric chars).
 * Syntax validation only; never claims live ICAI portal API verification.
 */
export function validateIcaiUdin(
  rawUdin: string | undefined | null,
  membershipNumber?: string
): UdinValidationResult {
  const normalized = (rawUdin || '').trim().toUpperCase();
  if (!normalized) {
    return {
      valid: false,
      reason: 'missing',
      message: UDIN_MANDATORY_MESSAGE,
    };
  }
  if (!ICAI_UDIN_REGEX.test(normalized)) {
    return {
      valid: false,
      reason: 'format',
      message:
        'UDIN must follow the 18-character ICAI format (2-digit year + 6-digit membership number + 10 alphanumeric characters).',
    };
  }

  let membershipMatches: boolean | undefined;
  const cleanMem = (membershipNumber || '').trim();
  if (/^\d{4,6}$/.test(cleanMem)) {
    membershipMatches = normalized.slice(2, 8) === cleanMem.padStart(6, '0');
  }

  return {
    valid: true,
    normalized,
    membershipMatches,
  };
}

const positiveAmountSchema = z
  .number()
  .finite('Amount in INR must be a finite number')
  .positive('Amount in INR must be greater than zero');

const optionalOwnershipSchema = z
  .number()
  .finite('Ownership share must be a finite number')
  .gt(0, 'Ownership share must be greater than 0%')
  .max(100, 'Ownership share cannot exceed 100%')
  .optional();

export const ImmovablePropertyImportSchema = z.object({
  propertyType: z.string().trim().min(1, 'Property Type is required'),
  measurement: z.string().trim().default(''),
  address: z.string().trim().default(''),
  heldInNameOf: z.string().trim().default(''),
  relationshipWithApplicant: z.string().trim().default(''),
  ownershipPercentage: optionalOwnershipSchema,
  amountINR: positiveAmountSchema,
});

export const BankBalanceImportSchema = z.object({
  accountType: z.enum(['fixed_deposit', 'savings_account', 'current_account']),
  bankName: z.string().trim().min(1, 'Bank Name is required'),
  accountNumber: z.string().trim().default(''),
  ownershipPercentage: optionalOwnershipSchema,
  amountINR: positiveAmountSchema,
});

export const AnnualIncomeImportSchema = z.object({
  category: z.enum([
    'gross_total_income',
    'rental_income',
    'salary_income',
    'agricultural_income',
    'business_profession_income',
    'others',
  ]),
  earnedBy: z.string().trim().min(1, 'Earned By is required'),
  description: z.string().trim().default(''),
  amountINR: positiveAmountSchema,
});

export const EducationLoanImportSchema = z.object({
  bankName: z.string().trim().min(1, 'Bank Name is required'),
  accountNumber: z.string().trim().default(''),
  branch: z.string().trim().default(''),
  loanHeldInNameOf: z.string().trim().default(''),
  amountINR: positiveAmountSchema,
});

export const FamilySavingsImportSchema = z.object({
  category: z.enum(['gold', 'lic_policy', 'pf_balance', 'shares', 'others']),
  particulars: z.string().trim().min(1, 'Particulars are required'),
  ownershipPercentage: optionalOwnershipSchema,
  amountINR: positiveAmountSchema,
});

// ============================================================================
// 1. CA Details Schema (SPEC-DATA-001 Section 2.1)
// ============================================================================

export const CACapacityEnum = z.enum(['individual', 'partner']);
export type CACapacity = z.infer<typeof CACapacityEnum>;

export const CADetailsBaseSchema = z.object({
  caName: z
    .string()
    .trim()
    .min(2, 'CA Name must be at least 2 characters')
    .max(100, 'CA Name cannot exceed 100 characters'),
  capacity: CACapacityEnum,
  membershipNumber: z
    .string()
    .trim()
    .regex(/^\d{4,8}$/, 'Membership Number must be a numeric string between 4 and 8 digits (typically 5 to 6 digits)'),
  firmName: z
    .string()
    .trim()
    .min(1, 'Firm Name is required'),
  firmRegistrationNumber: z
    .string()
    .trim()
    .optional()
    .default(''),
  registeredAddress: z
    .string()
    .trim()
    .min(1, 'Registered Address is required'),
  dateOfReport: z
    .string()
    .trim()
    .refine((val) => !isNaN(Date.parse(val)), {
      message: 'Date of Report must be a valid date string (e.g. YYYY-MM-DD)',
    }),
  place: z
    .string()
    .trim()
    .min(1, 'Place is required'),
  udin: z
    .string()
    .trim()
    .optional()
    .default(''),
});

/**
 * Full CADetailsSchema with conditional validation:
 * FRN is mandatory when capacity === 'partner'.
 */
export const CADetailsSchema = CADetailsBaseSchema.superRefine((data, ctx) => {
  if (data.capacity === 'partner') {
    if (!data.firmRegistrationNumber || data.firmRegistrationNumber.trim().length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['firmRegistrationNumber'],
        message: 'Firm Registration Number (FRN) is mandatory when capacity is "partner"',
      });
    }
  }
});

export type CADetailsInput = z.infer<typeof CADetailsBaseSchema>;

// ============================================================================
// 2. Currency Details Schema (SPEC-DATA-001 Section 2.2)
// ============================================================================

export const CurrencyDetailsSchema = z.object({
  proposedCountryOfVisit: z
    .string()
    .trim()
    .min(1, 'Proposed country of visit is required'),
  currencyCode: z
    .string()
    .trim()
    .length(3, 'Currency code must be a 3-letter ISO 4217 code')
    .toUpperCase(),
  currencyName: z
    .string()
    .trim()
    .min(1, 'Currency name is required'),
  currencySymbol: z
    .string()
    .trim()
    .min(1, 'Currency symbol is required'),
  exchangeRateINR: z
    .number()
    .positive('Exchange rate must be strictly positive (> 0)')
    .finite('Exchange rate must be a finite number'),
  displayFormula: z
    .string()
    .trim()
    .optional(),
});

export type CurrencyDetailsInput = z.infer<typeof CurrencyDetailsSchema>;

// ============================================================================
// 3. Client Details Models (SPEC-DATA-001 Section 2.3)
// ============================================================================

export const RelationshipPrefixEnum = z.enum(['S/o', 'D/o', 'W/o']);
export type RelationshipPrefix = z.infer<typeof RelationshipPrefixEnum>;

export const StudentVisaClientDetailsSchema = z.object({
  certificateType: z.literal('student_visa'),
  applicantName: z
    .string()
    .trim()
    .min(1, 'Applicant name is required'),
  relationshipPrefix: RelationshipPrefixEnum,
  relativeName: z
    .string()
    .trim()
    .min(1, 'Father or Husband name is required'),
  residentialAddress: z
    .string()
    .trim()
    .min(1, 'Residential address is required'),
  passportNumber: z
    .string()
    .trim()
    .min(1, 'Passport number is required'),
  educationLoanAvailed: z.boolean(),
});

export type StudentVisaClientDetailsInput = z.infer<typeof StudentVisaClientDetailsSchema>;

export const TouristApplicantSchema = z.object({
  id: z
    .string()
    .trim()
    .min(1, 'Applicant ID is required'),
  fullName: z
    .string()
    .trim()
    .min(1, 'Applicant full name is required'),
  relationshipToInviter: z
    .string()
    .trim()
    .min(1, 'Relationship to inviter is required'),
  passportNumber: z
    .string()
    .trim()
    .min(1, 'Passport number is required'),
});

export type TouristApplicantInput = z.infer<typeof TouristApplicantSchema>;

export const InviterGenderEnum = z.enum(['male', 'female']);
export const InviterStatusEnum = z.enum(['employed', 'student']);
export const PurposeOfVisitEnum = z.enum(['tourist_visa', 'convocation_ceremony', 'others']);

export const InviterEmploymentDetailsSchema = z.object({
  designation: z
    .string()
    .trim()
    .min(1, 'Designation is required'),
  companyName: z
    .string()
    .trim()
    .min(1, 'Company name is required'),
  companyAddress: z
    .string()
    .trim()
    .min(1, 'Company address is required'),
});

export const InviterStudentDetailsSchema = z.object({
  collegeName: z
    .string()
    .trim()
    .min(1, 'College name is required'),
  collegeAddress: z
    .string()
    .trim()
    .min(1, 'College address is required'),
  course: z
    .string()
    .trim()
    .min(1, 'Course is required'),
});

export const TouristVisaClientDetailsBaseSchema = z.object({
  certificateType: z.literal('tourist_visa'),
  applicants: z
    .array(TouristApplicantSchema)
    .min(1, 'At least one applicant is required (R-APP-001)'),
  permanentAddress: z
    .string()
    .trim()
    .min(1, 'Permanent address is required'),
  inviterName: z
    .string()
    .trim()
    .min(1, 'Inviter name is required'),
  inviterGender: InviterGenderEnum,
  inviterForeignAddress: z
    .string()
    .trim()
    .min(1, 'Inviter foreign address is required'),
  purposeOfVisit: PurposeOfVisitEnum,
  purposeOfVisitOther: z
    .string()
    .trim()
    .optional(),
  inviterStatus: InviterStatusEnum,
  employmentDetails: z
    .object({
      designation: z.string().trim(),
      companyName: z.string().trim(),
      companyAddress: z.string().trim(),
    })
    .optional(),
  studentDetails: z
    .object({
      collegeName: z.string().trim(),
      collegeAddress: z.string().trim(),
      course: z.string().trim(),
    })
    .optional(),
});

function applyTouristConditionalValidation(
  data: z.infer<typeof TouristVisaClientDetailsBaseSchema>,
  ctx: z.RefinementCtx
): void {
  if (data.purposeOfVisit === 'others') {
    if (!data.purposeOfVisitOther || data.purposeOfVisitOther.trim().length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['purposeOfVisitOther'],
        message: 'Please specify other purpose of visit',
      });
    }
  }

  if (data.inviterStatus === 'employed') {
    const empRes = InviterEmploymentDetailsSchema.safeParse(data.employmentDetails);
    if (!empRes.success) {
      if (!data.employmentDetails) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['employmentDetails'],
          message: 'Employment details are required when inviter status is "employed"',
        });
      } else {
        empRes.error.issues.forEach((issue) => {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['employmentDetails', ...issue.path],
            message: issue.message,
          });
        });
      }
    }
  } else if (data.inviterStatus === 'student') {
    const stuRes = InviterStudentDetailsSchema.safeParse(data.studentDetails);
    if (!stuRes.success) {
      if (!data.studentDetails) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['studentDetails'],
          message: 'Student details are required when inviter status is "student"',
        });
      } else {
        stuRes.error.issues.forEach((issue) => {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['studentDetails', ...issue.path],
            message: issue.message,
          });
        });
      }
    }
  }
}

export const TouristVisaClientDetailsSchema =
  TouristVisaClientDetailsBaseSchema.superRefine(applyTouristConditionalValidation);

export type TouristVisaClientDetailsInput = z.infer<typeof TouristVisaClientDetailsBaseSchema>;

export const ClientDetailsSchema = z.discriminatedUnion('certificateType', [
  StudentVisaClientDetailsSchema,
  TouristVisaClientDetailsBaseSchema.superRefine(applyTouristConditionalValidation),
]);

export type ClientDetailsInput = z.infer<typeof ClientDetailsSchema>;
