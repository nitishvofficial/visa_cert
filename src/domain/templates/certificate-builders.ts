/**
 * VisaCert Studio — Statutory Certificate Document Model & Text Builders
 * Single source of truth consumed by Printable A4 Preview, Clipboard Copy, and pdfmake Renderers.
 * Strictly implements SPEC-TMPL-001 (Student Visa & Tourist Visa templates).
 */

import type {
  CADetailsInput,
  CurrencyDetailsInput,
  StudentVisaClientDetailsInput,
  TouristVisaClientDetailsInput,
} from '../validation/schemas.ts';
import type {
  AnnexureData,
} from '../../state/types.ts';
import type {
  CAReviewDecision,
  CertificateLifecycleStatus,
  ExchangeRateMetadata,
  FinancialSummaryData,
} from '../types.ts';
import { Decimal } from 'decimal.js';
import { formatFC, formatINR } from '../rules/certificate-rules.ts';

export interface CertificateRenderContext {
  certificateId: string;
  version: string;
  certificateType: 'student_visa' | 'tourist_visa';
  lifecycleStatus: CertificateLifecycleStatus;
  exportMode?: 'draft' | 'final';
  isFinalized?: boolean;
  finalizedAt?: string;
  isDemoProfile: boolean;
  caDetails: CADetailsInput;
  currencyDetails: CurrencyDetailsInput;
  exchangeRateMeta?: ExchangeRateMetadata;
  studentClientDetails: StudentVisaClientDetailsInput;
  touristClientDetails: TouristVisaClientDetailsInput;
  annexures: AnnexureData;
  summary: FinancialSummaryData;
  rowConvertedFC: Record<string, number>;
  totalAssetsWords: string;
  annualIncomeWords: string;
  reviewDecision: CAReviewDecision;
  customNotes?: string[];
}

export interface BuiltCertificateContent {
  documentTitle: string;
  subtitle: string;
  salutation: string;
  introParagraphs: string[];
  secondaryHeading?: string;
  secondaryParagraphs?: string[];
  applicantsTable?: Array<{
    fullName: string;
    relationshipToInviter: string;
    passportNumber: string;
  }>;
  notes: string[];
  prototypeBanner: string;
  prototypeFooterNotice: string;
  demoWatermark?: string;
  draftWatermark?: string;
  isFinalExport: boolean;
  isProvisionalTotal: boolean;
  netWorthHeadingLabel: string;
  capacityLabel: string;
  udinLabel: string;
}

function formatPurposeDisplay(
  purpose: 'tourist_visa' | 'convocation_ceremony' | 'others',
  other?: string
): string {
  if (purpose === 'tourist_visa') return 'Tourist Visa';
  if (purpose === 'convocation_ceremony') return 'Convocation Ceremony';
  return other?.trim() ? other.trim() : 'Personal Visit';
}

function formatRelationshipSummary(applicants: Array<{ relationshipToInviter: string }>): string {
  const rels = applicants
    .map((a) => a.relationshipToInviter.trim())
    .filter(Boolean);
  if (rels.length === 0) return 'relatives';
  const lower = rels.map((r) => r.toLowerCase());
  const isParentsOnly = lower.every((r) => r === 'father' || r === 'mother' || r === 'parent');
  if (isParentsOnly) return 'parents';
  if (rels.length === 1) return lower[0];
  return rels.join(' and ').toLowerCase();
}

export function buildCertificateContent(
  ctx: CertificateRenderContext
): BuiltCertificateContent {
  const {
    caDetails,
    currencyDetails,
    studentClientDetails,
    touristClientDetails,
    summary,
    totalAssetsWords,
    certificateType,
    isDemoProfile,
    lifecycleStatus,
  } = ctx;

  const currencyCode = (currencyDetails.currencyCode || 'USD').toUpperCase();
  let rateFormatted = '0.00';
  try {
    const rateDec = new Decimal(currencyDetails.exchangeRateINR || 0);
    if (rateDec.isFinite()) {
      rateFormatted = rateDec.decimalPlaces() > 2 ? rateDec.toString() : rateDec.toFixed(2);
    }
  } catch {
    rateFormatted = '0.00';
  }
  const caName = caDetails.caName || '[CA Name]';
  const firmName = caDetails.firmName || '[Firm Name]';
  const firmWithTitle = /chartered accountants$/i.test(firmName.trim())
    ? firmName.trim()
    : `${firmName.trim()} Chartered Accountants`;
  const country = currencyDetails.proposedCountryOfVisit || '[Country]';

  const udinDisplay = caDetails.udin?.trim()
    ? `${caDetails.udin.trim().toUpperCase()} (Manual Entry — Unverified)`
    : '[Pending Attestation] (Manual Entry — Unverified)';

  const isApproved =
    ctx.reviewDecision?.status === 'approved' &&
    (lifecycleStatus === 'approved' ||
      lifecycleStatus === 'exported' ||
      (lifecycleStatus === 'generated' && Boolean(ctx.isFinalized)));
  const isRoundingConfirmed =
    !summary.roundingDiscrepancy.hasDiscrepancy ||
    Boolean(ctx.reviewDecision?.roundingPolicyConfirmed);
  const isProvisionalTotal = !isApproved || !isRoundingConfirmed;
  const netWorthHeadingLabel = isProvisionalTotal
    ? 'TOTAL PROVISIONAL ASSETS (NET WORTH — APPROACH B)'
    : 'TOTAL CONFIRMED ASSETS (NET WORTH)';
  const isFinalExport =
    !isDemoProfile &&
    isApproved &&
    (ctx.exportMode === 'final' || Boolean(ctx.isFinalized) || lifecycleStatus === 'exported') &&
    Boolean(caDetails.udin?.trim());

  const prototypeBanner = isDemoProfile
    ? 'PROVISIONAL PROTOTYPE DEMONSTRATION — NOT A FINAL CA CERTIFICATE'
    : lifecycleStatus === 'correction_required'
      ? 'CORRECTION REQUIRED — NOT FOR FINAL SUBMISSION'
      : isFinalExport
        ? 'FINAL CERTIFICATE EXPORT — CA REVIEWED (MANUAL UDIN SYNTAX VALIDATED; NOT VERIFIED VIA ICAI PORTAL API)'
        : isApproved
          ? 'CA REVIEWED — PENDING FINAL UDIN EXPORT'
          : lifecycleStatus === 'generated'
            ? 'GENERATED PREVIEW — PENDING CA REVIEW & APPROVAL (NOT YET APPROVED)'
            : 'PROVISIONAL DRAFT — PENDING CA REVIEW, PHYSICAL SIGN-OFF & ICAI UDIN VERIFICATION';

  const prototypeFooterNotice = isDemoProfile
    ? '[PROTOTYPE NOTICE: Generated using VisaCert Studio for stakeholder review and CA verification. UDIN is manually entered and not validated via ICAI API.]'
    : isFinalExport
      ? '[Final Export — Generated using VisaCert Studio. UDIN format validated syntactically only (no live ICAI Portal API verification); confirm authenticity on the official ICAI UDIN Portal.]'
      : '[DRAFT EXPORT — VisaCert Studio. Not CA-approved for final submission; verify UDIN on the ICAI UDIN Portal before official visa submission.]';

  const demoWatermark = isDemoProfile ? 'DEMO — FICTIONAL DATA' : undefined;
  const draftWatermark =
    !isDemoProfile && ctx.exportMode === 'draft' && !isFinalExport
      ? 'DRAFT — NOT FOR FINAL SUBMISSION'
      : undefined;

  if (certificateType === 'student_visa') {
    const applicant = studentClientDetails.applicantName || '[Applicant Name]';
    const relPrefix = studentClientDetails.relationshipPrefix || 'S/o';
    const relName = studentClientDetails.relativeName || '[Father/Husband Name]';
    const address = studentClientDetails.residentialAddress || '[Residential Address]';
    const passport = studentClientDetails.passportNumber || '[Passport Number]';

    const introParagraphs = [
      `I, ${caName}, Member of the Institute of Chartered Accountants of India, practising in the name and style of ${firmWithTitle}, hereby certify that I have examined the relevant financial records, documents and information made available to me in respect of ${applicant}, ${relPrefix} ${relName} residing at ${address}. The passport number of the applicant is ${passport}.`,
      `Based on the documents and information produced before me and subject to the observations and limitations stated herein, I have reviewed the financial position and assets of the applicant's family for the purpose of assessing their financial capacity to support the proposed visit of ${applicant} to ${country} for higher studies.`,
      `Based on the records and supporting documents examined by me, the aggregate value of the family properties considered for this assessment is Foreign denominated Currency & the aggregate Ex-${currencyCode} ${formatFC(summary.totalAssetsFC)} (${totalAssetsWords}), subject to the basis of valuation and supporting documentation detailed in the accompanying statement.`,
    ];

    const defaultNotes = [
      `1. Exchange rate of Rs. ${rateFormatted} per 1 ${currencyCode} has been considered for the preparation of this report and foreign currency amounts are rounded off to two decimal places. [Note 1 wording adaptation per UNRES-NOTE-002 — pending final CA confirmation].`,
      `2. The above assessment has been made based on the information and documents furnished to me by the concerned parties, including the relevant property records and valuation/supporting documents available for my examination.`,
      `3. The values stated herein are based on the documents and information provided and should be read together with the detailed statement forming part of this certificate.`,
      `4. This certificate is issued at the request of the applicant/family solely for the purpose of demonstrating financial capacity in connection with the proposed higher studies in ${country} and should not be used for any other purpose without our prior written consent. [ADAPTATION - PENDING CA APPROVAL per UNRES-NOTE-001].`,
    ];
    const notes =
      ctx.customNotes && ctx.customNotes.length > 0 ? ctx.customNotes : defaultNotes;

    return {
      documentTitle: 'CERTIFICATE OF FINANCIAL CAPACITY',
      subtitle: 'Student Visa Financial Assessment',
      salutation: 'TO WHOMSOEVER IT MAY CONCERN',
      introParagraphs,
      notes,
      prototypeBanner,
      prototypeFooterNotice,
      demoWatermark,
      draftWatermark,
      isFinalExport,
      isProvisionalTotal,
      netWorthHeadingLabel,
      capacityLabel: caDetails.capacity === 'partner' ? 'Partner' : 'Proprietor / Individual',
      udinLabel: udinDisplay,
    };
  }

  // Tourist Visa Certificate Template (SPEC-TMPL-001 Section 3)
  const inviterName = touristClientDetails.inviterName || '[Inviter Name]';
  const inviterForeignAddr =
    touristClientDetails.inviterForeignAddress || '[Inviter Foreign Address]';
  const pronounPossessive =
    touristClientDetails.inviterGender === 'female' ? 'her' : 'his';
  const inviterRelationLabel =
    touristClientDetails.inviterGender === 'female' ? 'Daughter' : 'Son';

  const applicantsList = touristClientDetails.applicants;
  const applicantNames =
    applicantsList.map((a) => a.fullName.trim()).filter(Boolean).join(' and ') ||
    '[Applicant Name(s)]';
  const relDesc = formatRelationshipSummary(applicantsList);
  const purposeDisplay = formatPurposeDisplay(
    touristClientDetails.purposeOfVisit,
    touristClientDetails.purposeOfVisitOther
  );
  const permAddress =
    touristClientDetails.permanentAddress || '[Permanent Address in India]';

  const inviterBackground =
    touristClientDetails.inviterStatus === 'student'
      ? `${inviterName}, residing at ${inviterForeignAddr}, is currently pursuing ${touristClientDetails.studentDetails?.course || '[Course]'} from ${touristClientDetails.studentDetails?.collegeName || '[College Name]'}, located at ${touristClientDetails.studentDetails?.collegeAddress || '[College Address]'}.`
      : `${inviterName}, residing at ${inviterForeignAddr}, is currently employed as ${touristClientDetails.employmentDetails?.designation || '[Designation]'} with ${touristClientDetails.employmentDetails?.companyName || '[Company Name]'}, located at ${touristClientDetails.employmentDetails?.companyAddress || '[Company Address]'}.`;

  const introParagraphs = [
    inviterBackground,
    `${inviterName} is inviting ${pronounPossessive} ${relDesc}, ${applicantNames}, hereinafter called as the applicants/invitees, to visit ${country} for ${purposeDisplay} purposes.`,
    `${applicantNames} are permanent residents of ${permAddress}. The proposed visit to ${country} is solely for ${purposeDisplay} and to visit their ${inviterRelationLabel}, ${inviterName}. They intend to return to India upon completion of their proposed visit.`,
    `The applicants belong to an established family in India and have immovable properties, bank balances and other financial resources in India. The details of their financial position, sources of funds and assets are provided in the Financial Data Questionnaire and supporting documents enclosed herewith. The enclosed financial documents set out the various sources of funds and assets of the applicants, together with the relevant supporting documentation, for consideration in connection with their proposed visit to ${country}. [ADAPTATION - PENDING CA APPROVAL per UNRES-NOTE-001].`,
  ];

  const secondaryParagraphs = [
    `I, ${caName}, Member of the Institute of Chartered Accountants of India, practising in the name and style of ${firmWithTitle}, hereby certify that I have reviewed the financial position and supporting financial records of the applicants in connection with their proposed visit to ${country} for ${purposeDisplay} purposes.`,
    `Based on the financial records and supporting documents produced before me and examined by me, they have adequate financial resources to meet the expenses associated with their proposed visit, including round-trip airfare, accommodation, travel and other incidental expenses. The expenses relating to their proposed visit to ${country} are intended to be borne by the applicants from their own financial resources. Total confirmed Net Worth equals Ex-${currencyCode} ${formatFC(summary.totalAssetsFC)} (${totalAssetsWords}).`,
  ];

  const defaultNotes = [
    `1. Exchange rate of Rs. ${rateFormatted} per 1 ${currencyCode} has been considered for the preparation of this report and foreign currency amounts are rounded off to two decimal places. [Note 1 wording adaptation per UNRES-NOTE-002 — pending final CA confirmation].`,
    `2. This certificate is issued based on the information and documents made available to me and is intended solely for submission in connection with their proposed visit to ${country}. [ADAPTATION - PENDING CA APPROVAL per UNRES-NOTE-001].`,
  ];
  const notes =
    ctx.customNotes && ctx.customNotes.length > 0 ? ctx.customNotes : defaultNotes;

  return {
    documentTitle: 'NET WORTH CERTIFICATE',
    subtitle: 'Tourist / Visitor Visa Assessment',
    salutation: 'TO WHOMSOEVER IT MAY CONCERN',
    introParagraphs,
    secondaryHeading: 'FINANCIAL DATA QUESTIONNAIRE OF TOURIST VISA APPLICATION',
    secondaryParagraphs,
    applicantsTable: applicantsList.map((a) => ({
      fullName: a.fullName || '[Applicant Name]',
      relationshipToInviter: a.relationshipToInviter || '[Relationship]',
      passportNumber: a.passportNumber || '[Passport No.]',
    })),
    notes,
    prototypeBanner,
    prototypeFooterNotice,
    demoWatermark,
    draftWatermark,
    isFinalExport,
    isProvisionalTotal,
    netWorthHeadingLabel,
    capacityLabel: caDetails.capacity === 'partner' ? 'Partner' : 'Proprietor / Individual',
    udinLabel: udinDisplay,
  };
}

/**
 * Generates clean plain-text statutory output for Clipboard copy.
 */
export function buildPlainTextCertificate(ctx: CertificateRenderContext): string {
  const content = buildCertificateContent(ctx);
  const { caDetails, currencyDetails, summary } = ctx;
  const cc = (currencyDetails.currencyCode || 'USD').toUpperCase();
  const sym = currencyDetails.currencySymbol || '$';

  const lines: string[] = [
    content.prototypeBanner,
    ...(content.demoWatermark ? [content.demoWatermark] : []),
    '',
    caDetails.firmName || '[Firm Name]',
    caDetails.registeredAddress || '[Registered Office Address]',
    '',
    content.documentTitle,
    content.salutation,
    '',
    ...content.introParagraphs.flatMap((p) => [p, '']),
  ];

  if (content.applicantsTable && content.applicantsTable.length > 0) {
    lines.push('PASSPORT DETAILS OF INVITEES:');
    content.applicantsTable.forEach((a, idx) => {
      lines.push(`${idx + 1}. ${a.fullName} | ${a.relationshipToInviter} | Passport: ${a.passportNumber}`);
    });
    lines.push('');
  }

  if (content.secondaryHeading && content.secondaryParagraphs) {
    lines.push(content.secondaryHeading);
    content.secondaryParagraphs.forEach((p) => {
      lines.push(p, '');
    });
  }

  lines.push('SUMMARY OF SOURCES OF FUNDS (CONFIRMED ASSETS):');
  summary.summaryLines.forEach((l) => {
    lines.push(
      `${l.slNo}. ${l.sourceOfFunds} (${l.referenceAnnexure}): INR ${formatINR(l.amountINR)} | ${sym}${formatFC(l.amountFC)} ${cc}`
    );
  });
  lines.push(
    `${content.netWorthHeadingLabel}: INR ${formatINR(summary.totalAssetsINR)} | ${sym}${formatFC(summary.totalAssetsFC)} ${cc}`,
    `Amount in Words: ${ctx.totalAssetsWords}`,
    '',
    `ANNUAL FAMILY INCOME (P&L Reference — Annexure III, Excluded from Net Worth): INR ${formatINR(summary.annualIncomeINR)} | ${sym}${formatFC(summary.annualIncomeFC)} ${cc}`,
    ''
  );

  if (ctx.certificateType === 'student_visa' && ctx.studentClientDetails.educationLoanAvailed) {
    lines.push(
      `SANCTIONED EDUCATION LOAN (Annexure IV — [Pending CA Review]): INR ${formatINR(summary.loanTotalINR)} | ${sym}${formatFC(summary.loanTotalFC)} ${cc}`,
      ''
    );
  }

  if (summary.roundingDiscrepancy.hasDiscrepancy && summary.roundingDiscrepancy.warningMessage) {
    lines.push(summary.roundingDiscrepancy.warningMessage, '');
  }

  lines.push('NOTES:', ...content.notes, '');
  lines.push(
    `For ${caDetails.firmName || '[Firm Name]'}`,
    'Chartered Accountants',
    `(${caDetails.caName || '[CA Name]'})`,
    content.capacityLabel,
    `Membership No: ${caDetails.membershipNumber || 'XXXXXX'}`,
    ...(caDetails.capacity === 'partner'
      ? [`FRN: ${caDetails.firmRegistrationNumber || 'XXXXXX'}`]
      : []),
    `Place: ${caDetails.place || '[Place]'}`,
    `Date: ${caDetails.dateOfReport || '[Date]'}`,
    `UDIN: ${content.udinLabel}`,
    '',
    content.prototypeFooterNotice
  );

  return lines.join('\n');
}
