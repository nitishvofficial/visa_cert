/**
 * VisaCert Studio — Vector PDF Generation Engine (pdfmake)
 * Implements StudentVisaCertificateRenderer and TouristVisaCertificateRenderer
 * per SPEC-DES-001, SPEC-TMPL-001, and R-PDF-001.
 */

import type * as PdfMakeModule from 'pdfmake';
type TDocumentDefinitions = Parameters<typeof PdfMakeModule.createPdf>[0];
type Content = PdfMakeModule.Content;
type TableCell = PdfMakeModule.TableCell;
type Alignment = PdfMakeModule.Alignment;

function pdfCell(
  text: string,
  style: string,
  alignment?: Alignment
): TableCell {
  return alignment ? { text, style, alignment } : { text, style };
}

function emptyTableRow(colSpan: number): TableCell[] {
  return [
    { text: 'No entries recorded.', colSpan, style: 'tableCell', alignment: 'center' },
    ...Array.from({ length: colSpan - 1 }, () => ({ text: '' } as TableCell)),
  ];
}
import {
  buildCertificateContent,
  type CertificateRenderContext,
} from '../../domain/templates/certificate-builders.ts';
import {
  CERTIFICATE_STATUS_LABELS,
  formatFC,
  formatINR,
} from '../../domain/rules/certificate-rules.ts';
import { calculateOwnershipAdjustedINR } from '../../domain/calculations/financial-engine.ts';

function effectiveRowInr(amountINR: number, ownershipPercentage?: number): number {
  const { effectiveINR } = calculateOwnershipAdjustedINR(amountINR, ownershipPercentage ?? 100);
  return effectiveINR.toNumber();
}

function buildBaseCertificatePdfDefinition(
  ctx: CertificateRenderContext
): TDocumentDefinitions {
  const built = buildCertificateContent(ctx);
  const {
    caDetails,
    currencyDetails,
    exchangeRateMeta,
    summary,
    annexures,
    rowConvertedFC,
    certificateType,
    studentClientDetails,
    totalAssetsWords,
    certificateId,
    version,
  } = ctx;

  const cc = (currencyDetails.currencyCode || 'USD').toUpperCase();
  const sym = currencyDetails.currencySymbol || '$';

  const content: Content[] = [
    // Firm Letterhead Header
    {
      text: (caDetails.firmName || 'CHARTERED ACCOUNTANTS').toUpperCase(),
      style: 'firmHeader',
      alignment: 'center',
    },
    {
      text: caDetails.registeredAddress || 'Registered Office Address',
      style: 'firmSubheader',
      alignment: 'center',
      margin: [0, 2, 0, 10],
    },
    {
      canvas: [
        { type: 'line', x1: 0, y1: 0, x2: 511, y2: 0, lineWidth: 1.5, lineColor: '#0f2942' },
      ],
      margin: [0, 0, 0, 14],
    },

    // Document Title
    {
      text: built.documentTitle,
      style: 'docTitle',
      alignment: 'center',
    },
    {
      text: built.subtitle,
      style: 'docSubtitle',
      alignment: 'center',
      margin: [0, 2, 0, 12],
    },
    {
      text: built.salutation,
      style: 'salutation',
      alignment: 'center',
      margin: [0, 0, 0, 12],
    },
  ];

  // Intro Paragraphs
  built.introParagraphs.forEach((p) => {
    content.push({
      text: p,
      style: 'bodyParagraph',
      margin: [0, 0, 0, 6],
    });
  });

  // Tourist Visa Invitee Passport Table
  if (built.applicantsTable && built.applicantsTable.length > 0) {
    content.push({
      text: 'The passport details of the invitees are as follows:',
      style: 'sectionHeading',
      margin: [0, 4, 0, 4],
    });
    content.push({
      table: {
        headerRows: 1,
        dontBreakRows: true,
        widths: ['*', 130, 110],
        body: [
          [
            { text: 'Applicant Full Name', style: 'tableHeader' },
            { text: 'Relationship to Inviter', style: 'tableHeader' },
            { text: 'Passport No.', style: 'tableHeader' },
          ],
          ...built.applicantsTable.map((app) => [
            { text: app.fullName, style: 'tableCell' },
            { text: app.relationshipToInviter, style: 'tableCell' },
            { text: app.passportNumber, style: 'tableCellMono' },
          ]),
        ],
      },
      layout: 'lightHorizontalLines',
      margin: [0, 0, 0, 8],
    });
  }

  // Tourist Visa Part 2
  if (built.secondaryHeading && built.secondaryParagraphs) {
    content.push({
      text: built.secondaryHeading,
      style: 'sectionHeading',
      margin: [0, 4, 0, 4],
    });
    built.secondaryParagraphs.forEach((p) => {
      content.push({
        text: p,
        style: 'bodyParagraph',
        margin: [0, 0, 0, 6],
      });
    });
  }

  // Summary of Sources of Funds Table
  content.push({
    text: built.isProvisionalTotal
      ? 'SUMMARY OF SOURCES OF FUNDS (PROVISIONAL ASSETS — PENDING CA CONFIRMATION)'
      : 'SUMMARY OF SOURCES OF FUNDS (CONFIRMED ASSETS)',
    style: 'sectionHeading',
    margin: [0, 10, 0, 6],
  });

  content.push({
    table: {
      headerRows: 1,
      dontBreakRows: true,
      widths: [35, '*', 105, 115, 75],
      body: [
        [
          pdfCell('Sl No.', 'tableHeader', 'center'),
          pdfCell('Sources of Funds', 'tableHeader'),
          pdfCell('Amount (INR)', 'tableHeader', 'right'),
          pdfCell(`Amount (${cc})`, 'tableHeader', 'right'),
          pdfCell('Reference', 'tableHeader', 'center'),
        ],
        ...summary.summaryLines.map((line) => [
          pdfCell(String(line.slNo), 'tableCell', 'center'),
          pdfCell(line.sourceOfFunds, 'tableCell'),
          pdfCell(`Rs. ${formatINR(line.amountINR)}`, 'tableCellMono', 'right'),
          pdfCell(`${sym}${formatFC(line.amountFC)}`, 'tableCellMono', 'right'),
          pdfCell(line.referenceAnnexure, 'tableCell', 'center'),
        ]),
        [
          pdfCell('—', 'tableTotal', 'center'),
          pdfCell(built.netWorthHeadingLabel, 'tableTotal'),
          pdfCell(`Rs. ${formatINR(summary.totalAssetsINR)}`, 'tableTotalRight', 'right'),
          pdfCell(`${sym}${formatFC(summary.totalAssetsFC)} ${cc}`, 'tableTotalRight', 'right'),
          pdfCell(built.isProvisionalTotal ? 'Provisional' : 'Confirmed', 'tableTotal', 'center'),
        ],
      ],
    },
    layout: {
      hLineWidth: (i: number, node: { table: { body: unknown[] } }) =>
        i === 0 || i === 1 || i === node.table.body.length - 1 || i === node.table.body.length ? 1 : 0.5,
      vLineWidth: () => 0.5,
      hLineColor: () => '#cbd5e1',
      vLineColor: () => '#e2e8f0',
      paddingTop: () => 5,
      paddingBottom: () => 5,
    },
    margin: [0, 0, 0, 8],
  });

  // Amount in Words Callout
  content.push({
    text: [
      {
        text: built.isProvisionalTotal
          ? 'Total Provisional Net Worth in Words: '
          : 'Total Confirmed Net Worth in Words: ',
        bold: true,
      },
      { text: totalAssetsWords, italics: true },
    ],
    style: 'calloutText',
    margin: [0, 0, 0, 10],
  });

  // Rounding Discrepancy Warning or Confirmed Disclosure (UNRES-ROUND-001)
  if (summary.roundingDiscrepancy.hasDiscrepancy) {
    const rowSumLabel = `${sym}${formatFC(summary.roundingDiscrepancy.displayedRowsSumFC)}`;
    const aggLabel = `${sym}${formatFC(summary.roundingDiscrepancy.convertedAggregateFC)}`;
    const deltaLabel = `${sym}${summary.roundingDiscrepancy.discrepancyDeltaFC.toFixed(2)}`;
    const isConfirmed = Boolean(ctx.reviewDecision?.roundingPolicyConfirmed) && !built.isProvisionalTotal;
    const cleanWarn = (summary.roundingDiscrepancy.warningMessage || '').replace(/^⚠️\s*/u, 'WARNING: ');

    content.push({
      table: {
        widths: ['*'],
        body: [
          [
            {
              text: isConfirmed
                ? `ROUNDING POLICY DISCLOSURE (CA-CONFIRMED APPROACH B): Aggregate INR divided by exchange rate rounded half-up to 2 decimal places = ${aggLabel} ${cc}; sum of individually rounded rows = ${rowSumLabel} ${cc}; disclosed rounding delta = ${deltaLabel}.`
                : `${cleanWarn} (Policy: Aggregate Approach B = ${aggLabel} ${cc}; Row-level sum = ${rowSumLabel} ${cc}; Delta = ${deltaLabel})`,
              style: isConfirmed ? 'metaNote' : 'warningBoxText',
            },
          ],
        ],
      },
      layout: {
        hLineWidth: () => 1,
        vLineWidth: () => 1,
        hLineColor: () => (isConfirmed ? '#94a3b8' : '#d97706'),
        vLineColor: () => (isConfirmed ? '#94a3b8' : '#d97706'),
        fillColor: () => (isConfirmed ? '#f8fafc' : '#fffbeb'),
      },
      margin: [0, 0, 0, 8],
    });
  }

  // Segregated Annual Income (R-INC-001) — unbreakable so header never orphans
  content.push({
    unbreakable: true,
    margin: [0, 6, 0, 10],
    stack: [
      {
        text: 'ANNUAL FAMILY INCOME (P&L REFERENCE — EXCLUDED FROM NET WORTH PER R-INC-001)',
        style: 'sectionHeading',
        margin: [0, 0, 0, 5],
      },
      {
        table: {
          headerRows: 1,
          dontBreakRows: true,
          widths: [35, '*', 105, 115, 75],
          body: [
            [
              pdfCell('Sl No.', 'tableHeader', 'center'),
              pdfCell('Income Particulars', 'tableHeader'),
              pdfCell('Amount (INR)', 'tableHeader', 'right'),
              pdfCell(`Amount (${cc})`, 'tableHeader', 'right'),
              pdfCell('Reference', 'tableHeader', 'center'),
            ],
            [
              pdfCell('1', 'tableCell', 'center'),
              pdfCell('Annual Family Income (Recurring Cash Flow)', 'tableCell'),
              pdfCell(`Rs. ${formatINR(summary.annualIncomeINR)}`, 'tableCellMono', 'right'),
              pdfCell(`${sym}${formatFC(summary.annualIncomeFC)} ${cc}`, 'tableCellMono', 'right'),
              pdfCell('Annexure III', 'tableCell', 'center'),
            ],
          ],
        },
        layout: 'lightHorizontalLines',
      },
    ],
  });

  // Conditional Education Loan Quarantine (R-LOAN-001) — unbreakable so header never orphans
  if (certificateType === 'student_visa' && studentClientDetails.educationLoanAvailed) {
    content.push({
      unbreakable: true,
      margin: [0, 4, 0, 10],
      stack: [
        {
          text: 'SANCTIONED EDUCATION LOAN FACILITY (QUARANTINED — PENDING CA REVIEW PER R-LOAN-001)',
          style: 'sectionHeadingAmber',
          margin: [0, 0, 0, 5],
        },
        {
          table: {
            headerRows: 1,
            dontBreakRows: true,
            widths: [35, '*', 100, 105, 110],
            body: [
              [
                pdfCell('Sl No.', 'tableHeader', 'center'),
                pdfCell('Sanctioned Loan Facility', 'tableHeader'),
                pdfCell('Amount (INR)', 'tableHeader', 'right'),
                pdfCell(`Amount (${cc})`, 'tableHeader', 'right'),
                pdfCell('Classification', 'tableHeader', 'center'),
              ],
              [
                pdfCell('1', 'tableCell', 'center'),
                pdfCell('Sanctioned Education Loan (Annexure IV)', 'tableCell'),
                pdfCell(`Rs. ${formatINR(summary.loanTotalINR)}`, 'tableCellMono', 'right'),
                pdfCell(`${sym}${formatFC(summary.loanTotalFC)} ${cc}`, 'tableCellMono', 'right'),
                pdfCell('Pending CA Review', 'tableCell', 'center'),
              ],
            ],
          },
          layout: 'lightHorizontalLines',
        },
      ],
    });
  }

  // Notes 1–4 & Exchange Rate Metadata (flow naturally; only keep heading attached to first note)
  content.push({
    text: 'STATUTORY NOTES & EXCHANGE RATE BASIS',
    style: 'sectionHeading',
    margin: [0, 6, 0, 4],
  });
  if (exchangeRateMeta) {
    content.push({
      text: `Exchange Rate Basis: 1 ${cc} = INR ${Number(currencyDetails.exchangeRateINR).toFixed(2)} | Effective Date: ${exchangeRateMeta.effectiveDate} | Source: ${exchangeRateMeta.source}${exchangeRateMeta.manualOverrideReason ? ` | Override Reason: ${exchangeRateMeta.manualOverrideReason}` : ''}`,
      style: 'metaNote',
      margin: [0, 0, 0, 4],
    });
  }
  built.notes.forEach((n) => {
    content.push({
      text: n,
      style: 'noteText',
      margin: [0, 0, 0, 3],
    });
  });

  // Signature & Seal Block
  content.push({
    unbreakable: true,
    margin: [0, 12, 0, 0],
    columns: [
      {
        width: 140,
        table: {
          widths: [110],
          heights: [62],
          body: [
            [
              {
                text: '\nICAI\nSTATUTORY\nSEAL',
                alignment: 'center',
                fontSize: 8,
                color: '#64748b',
              },
            ],
          ],
        },
        layout: {
          hLineStyle: () => ({ dash: { length: 3, space: 2 } }),
          vLineStyle: () => ({ dash: { length: 3, space: 2 } }),
          hLineColor: () => '#94a3b8',
          vLineColor: () => '#94a3b8',
        },
      },
      {
        width: '*',
        alignment: 'right',
        stack: [
          { text: `For ${caDetails.firmName || '[Firm Name]'}`, bold: true, fontSize: 10 },
          { text: 'Chartered Accountants', fontSize: 9, margin: [0, 1, 0, 14] },
          { text: `(${caDetails.caName || '[CA Name]'})`, bold: true, fontSize: 10 },
          { text: built.capacityLabel, fontSize: 9 },
          { text: `Membership No: ${caDetails.membershipNumber || 'XXXXXX'}`, fontSize: 9 },
          ...(caDetails.capacity === 'partner' || caDetails.firmRegistrationNumber?.trim()
            ? [{ text: `FRN: ${caDetails.firmRegistrationNumber?.trim() || 'XXXXXX'}`, fontSize: 9 }]
            : []),
          { text: `Place: ${caDetails.place || '[Place]'} | Date: ${caDetails.dateOfReport || '[Date]'}`, fontSize: 9 },
          { text: `UDIN: ${built.udinLabel}`, fontSize: 9, bold: true, color: '#0f2942', margin: [0, 2, 0, 0] },
        ],
      },
    ],
  });

  // Detailed Annexures Section (smart pagination: only breaks if not near top of page)
  content.push({
    id: 'annexuresHeading',
    text: 'DETAILED FINANCIAL ANNEXURES (SUPPORTING SCHEDULES)',
    style: 'docTitle',
    margin: [0, 12, 0, 8],
  });

  // Annexure I
  content.push({
    text: 'Annexure I: Immovable Property of the Family',
    style: 'sectionHeading',
    margin: [0, 4, 0, 4],
  });
  content.push({
    table: {
      headerRows: 1,
      dontBreakRows: true,
      widths: ['*', 65, '*', 85, 80, 80],
      body: [
        [
          pdfCell('Property Type', 'tableHeader'),
          pdfCell('Measurement', 'tableHeader'),
          pdfCell('Address', 'tableHeader'),
          pdfCell('Held In Name Of', 'tableHeader'),
          pdfCell('Amount (INR)', 'tableHeader', 'right'),
          pdfCell(`Amount (${cc})`, 'tableHeader', 'right'),
        ],
        ...(annexures.immovableProperties.length > 0
          ? annexures.immovableProperties.map((r) => {
              const effInr = effectiveRowInr(r.amountINR, r.ownershipPercentage);
              const partialNote =
                r.ownershipPercentage !== undefined && r.ownershipPercentage < 100
                  ? ` — ${r.ownershipPercentage}% of Rs. ${formatINR(r.amountINR)}`
                  : '';
              return [
                pdfCell(r.propertyType || '—', 'tableCell'),
                pdfCell(r.measurement || '—', 'tableCell'),
                pdfCell(r.address || '—', 'tableCell'),
                pdfCell(
                  `${r.heldInNameOf || '—'}${r.relationshipWithApplicant ? ` (${r.relationshipWithApplicant})` : ''}${partialNote}`,
                  'tableCell'
                ),
                pdfCell(`Rs. ${formatINR(effInr)}`, 'tableCellMono', 'right'),
                pdfCell(`${sym}${formatFC(rowConvertedFC[r.id] ?? r.amountFC)}`, 'tableCellMono', 'right'),
              ];
            })
          : [emptyTableRow(6)]),
      ],
    },
    layout: 'lightHorizontalLines',
    margin: [0, 0, 0, 10],
  });

  // Annexure II
  content.push({
    text: 'Annexure II: Liquid Bank Balances',
    style: 'sectionHeading',
    margin: [0, 4, 0, 4],
  });
  content.push({
    table: {
      headerRows: 1,
      dontBreakRows: true,
      widths: [90, '*', 105, 85, 85],
      body: [
        [
          pdfCell('Account Type', 'tableHeader'),
          pdfCell('Bank Name', 'tableHeader'),
          pdfCell('Account / FDR Ref', 'tableHeader'),
          pdfCell('Amount (INR)', 'tableHeader', 'right'),
          pdfCell(`Amount (${cc})`, 'tableHeader', 'right'),
        ],
        ...(annexures.bankBalances.length > 0
          ? annexures.bankBalances.map((r) => {
              const effInr = effectiveRowInr(r.amountINR, r.ownershipPercentage);
              const partialNote =
                r.ownershipPercentage !== undefined && r.ownershipPercentage < 100
                  ? ` (${r.ownershipPercentage}% of Rs. ${formatINR(r.amountINR)})`
                  : '';
              return [
                pdfCell((r.accountType || 'bank_account').replace(/_/g, ' ').toUpperCase(), 'tableCell'),
                pdfCell(`${r.bankName || '—'}${partialNote}`, 'tableCell'),
                pdfCell(r.accountNumber || '—', 'tableCellMono'),
                pdfCell(`Rs. ${formatINR(effInr)}`, 'tableCellMono', 'right'),
                pdfCell(`${sym}${formatFC(rowConvertedFC[r.id] ?? r.amountFC)}`, 'tableCellMono', 'right'),
              ];
            })
          : [emptyTableRow(5)]),
      ],
    },
    layout: 'lightHorizontalLines',
    margin: [0, 0, 0, 10],
  });

  // Annexure III
  content.push({
    text: 'Annexure III: Annual Family Income (Strictly Excluded from Net Worth)',
    style: 'sectionHeading',
    margin: [0, 4, 0, 4],
  });
  content.push({
    table: {
      headerRows: 1,
      dontBreakRows: true,
      widths: [130, '*', 85, 85],
      body: [
        [
          pdfCell('Income Category', 'tableHeader'),
          pdfCell('Earned By / Notes', 'tableHeader'),
          pdfCell('Annual (INR)', 'tableHeader', 'right'),
          pdfCell(`Annual (${cc})`, 'tableHeader', 'right'),
        ],
        ...(annexures.annualIncomes.length > 0
          ? annexures.annualIncomes.map((r) => [
              pdfCell((r.category || 'other').replace(/_/g, ' ').toUpperCase(), 'tableCell'),
              pdfCell(r.earnedBy || r.description || '—', 'tableCell'),
              pdfCell(`Rs. ${formatINR(r.amountINR)}`, 'tableCellMono', 'right'),
              pdfCell(`${sym}${formatFC(rowConvertedFC[r.id] ?? r.amountFC)}`, 'tableCellMono', 'right'),
            ])
          : [emptyTableRow(4)]),
      ],
    },
    layout: 'lightHorizontalLines',
    margin: [0, 0, 0, 10],
  });

  // Annexure IV (Conditional)
  if (certificateType === 'student_visa' && studentClientDetails.educationLoanAvailed) {
    content.push({
      text: 'Annexure IV: Sanctioned Education Loan (Pending CA Review)',
      style: 'sectionHeadingAmber',
      margin: [0, 4, 0, 4],
    });
    content.push({
      table: {
        headerRows: 1,
        dontBreakRows: true,
        widths: [95, 75, 75, '*', 75, 75],
        body: [
          [
            pdfCell('Bank Name', 'tableHeader'),
            pdfCell('Sanction Ref', 'tableHeader'),
            pdfCell('Branch', 'tableHeader'),
            pdfCell('Borrower(s)', 'tableHeader'),
            pdfCell('Limit (INR)', 'tableHeader', 'right'),
            pdfCell(`Limit (${cc})`, 'tableHeader', 'right'),
          ],
          ...(annexures.educationLoans.length > 0
            ? annexures.educationLoans.map((r) => [
                pdfCell(r.bankName || '—', 'tableCell'),
                pdfCell(r.accountNumber || '—', 'tableCellMono'),
                pdfCell(r.branch || '—', 'tableCell'),
                pdfCell(r.loanHeldInNameOf || '—', 'tableCell'),
                pdfCell(`Rs. ${formatINR(r.amountINR)}`, 'tableCellMono', 'right'),
                pdfCell(`${sym}${formatFC(rowConvertedFC[r.id] ?? r.amountFC)}`, 'tableCellMono', 'right'),
              ])
            : [emptyTableRow(6)]),
        ],
      },
      layout: 'lightHorizontalLines',
      margin: [0, 0, 0, 10],
    });
  }

  // Annexure V
  content.push({
    text: 'Annexure V: Family Savings & Investments',
    style: 'sectionHeading',
    margin: [0, 4, 0, 4],
  });
  content.push({
    table: {
      headerRows: 1,
      dontBreakRows: true,
      widths: [105, '*', 85, 85],
      body: [
        [
          pdfCell('Category', 'tableHeader'),
          pdfCell('Particulars', 'tableHeader'),
          pdfCell('Amount (INR)', 'tableHeader', 'right'),
          pdfCell(`Amount (${cc})`, 'tableHeader', 'right'),
        ],
        ...(annexures.familySavings.length > 0
          ? annexures.familySavings.map((r) => {
              const effInr = effectiveRowInr(r.amountINR, r.ownershipPercentage);
              const partialNote =
                r.ownershipPercentage !== undefined && r.ownershipPercentage < 100
                  ? ` (${r.ownershipPercentage}% of Rs. ${formatINR(r.amountINR)})`
                  : '';
              return [
                pdfCell((r.category || 'other').replace(/_/g, ' ').toUpperCase(), 'tableCell'),
                pdfCell(`${r.particulars || '—'}${partialNote}`, 'tableCell'),
                pdfCell(`Rs. ${formatINR(effInr)}`, 'tableCellMono', 'right'),
                pdfCell(`${sym}${formatFC(rowConvertedFC[r.id] ?? r.amountFC)}`, 'tableCellMono', 'right'),
              ];
            })
          : [emptyTableRow(4)]),
      ],
    },
    layout: 'lightHorizontalLines',
    margin: [0, 0, 0, 10],
  });

  return {
    pageSize: 'A4',
    pageMargins: [40, 52, 40, 46],
    pageBreakBefore: (currentNode) => {
      const nodeId = (currentNode as unknown as { id?: string }).id;
      if (nodeId === 'annexuresHeading') {
        const topPos = currentNode.startPosition?.top ?? 0;
        return topPos > 320;
      }
      return false;
    },
    info: {
      title: `${built.documentTitle} — ${certificateId}`,
      author: caDetails.caName || 'VisaCert Studio',
      subject: `${built.subtitle} (${version})`,
      keywords: built.isFinalExport
        ? 'VisaCert Studio, Final Certificate'
        : 'VisaCert Studio, Provisional CA Draft',
    },
    watermark: (built.demoWatermark || built.draftWatermark)
      ? {
          text: (built.demoWatermark || built.draftWatermark) as string,
          color: '#cbd5e1',
          opacity: 0.25,
          bold: true,
          italics: false,
        }
      : undefined,
    header: () => ({
      margin: [40, 16, 40, 0],
      columns: [
        {
          text: built.prototypeBanner,
          fontSize: 7,
          bold: true,
          color: built.isFinalExport ? '#065f46' : '#b45309',
          width: '*',
        },
        {
          text: `ID: ${certificateId} | ${version} | ${CERTIFICATE_STATUS_LABELS[ctx.lifecycleStatus]}`,
          fontSize: 7,
          alignment: 'right',
          color: '#64748b',
          width: 175,
        },
      ],
    }),
    footer: (currentPage: number, pageCount: number) => ({
      margin: [40, 8, 40, 0],
      columns: [
        {
          text: built.prototypeFooterNotice,
          fontSize: 7,
          color: '#64748b',
          width: '*',
        },
        {
          text: `Page ${currentPage} of ${pageCount}`,
          fontSize: 8,
          alignment: 'right',
          color: '#475569',
          width: 75,
        },
      ],
    }),
    content,
    defaultStyle: {
      font: 'Roboto',
      fontSize: 9.25,
      lineHeight: 1.25,
      color: '#0f172a',
    },
    styles: {
      firmHeader: { fontSize: 14, bold: true, color: '#0f2942' },
      firmSubheader: { fontSize: 8.5, color: '#475569' },
      docTitle: { fontSize: 12.5, bold: true, decoration: 'underline', color: '#0f172a' },
      docSubtitle: { fontSize: 9, color: '#475569' },
      salutation: { fontSize: 9.5, bold: true, characterSpacing: 1 },
      bodyParagraph: { fontSize: 9.5, alignment: 'justify' },
      sectionHeading: { fontSize: 9.5, bold: true, color: '#0f2942' },
      sectionHeadingAmber: { fontSize: 9.5, bold: true, color: '#92400e' },
      tableHeader: { fontSize: 8, bold: true, color: '#334155', fillColor: '#f1f5f9' },
      tableCell: { fontSize: 8.5, color: '#0f172a' },
      tableCellMono: { fontSize: 8.5, color: '#0f172a' },
      tableTotal: { fontSize: 8.5, bold: true, color: '#0f2942', fillColor: '#eff6ff' },
      tableTotalRight: { fontSize: 8.5, bold: true, color: '#0f2942', fillColor: '#eff6ff' },
      calloutText: { fontSize: 9, color: '#0f2942' },
      warningBoxText: { fontSize: 8.5, bold: true, color: '#92400e' },
      metaNote: { fontSize: 8, color: '#334155', bold: true },
      noteText: { fontSize: 8.5, color: '#334155', alignment: 'justify' },
    },
  };
}

export function StudentVisaCertificateRenderer(
  ctx: CertificateRenderContext
): TDocumentDefinitions {
  return buildBaseCertificatePdfDefinition({
    ...ctx,
    certificateType: 'student_visa',
  });
}

export function TouristVisaCertificateRenderer(
  ctx: CertificateRenderContext
): TDocumentDefinitions {
  return buildBaseCertificatePdfDefinition({
    ...ctx,
    certificateType: 'tourist_visa',
  });
}

export function renderCertificatePdfDefinition(
  ctx: CertificateRenderContext
): TDocumentDefinitions {
  return ctx.certificateType === 'student_visa'
    ? StudentVisaCertificateRenderer(ctx)
    : TouristVisaCertificateRenderer(ctx);
}

type InitializedPdfMake = {
  addVirtualFileSystem?: (vfs: Record<string, string>) => void;
  vfs?: Record<string, string>;
  createPdf: (def: TDocumentDefinitions) => {
    download: (filename: string) => void;
    getBuffer: () => Promise<Uint8Array>;
  };
};

let cachedPdfMakePromise: Promise<InitializedPdfMake> | null = null;

async function getInitializedPdfMake(): Promise<InitializedPdfMake> {
  if (!cachedPdfMakePromise) {
    cachedPdfMakePromise = (async () => {
      const [pdfMakeMod, vfsFontsMod] = await Promise.all([
        import('pdfmake/build/pdfmake.js'),
        import('pdfmake/build/vfs_fonts.js'),
      ]);
      const pdfMake = (pdfMakeMod.default || pdfMakeMod) as unknown as InitializedPdfMake;
      const vfs =
        (vfsFontsMod as unknown as { default?: Record<string, string>; vfs?: Record<string, string> })
          .default ||
        (vfsFontsMod as unknown as { vfs?: Record<string, string> }).vfs ||
        (vfsFontsMod as unknown as Record<string, string>);
      if (typeof pdfMake.addVirtualFileSystem === 'function') {
        pdfMake.addVirtualFileSystem(vfs);
      } else {
        pdfMake.vfs = vfs;
      }
      return pdfMake;
    })();
  }
  return cachedPdfMakePromise;
}

/**
 * Lazy-loads pdfmake + vfs_fonts once (cached) and triggers clean A4 PDF download.
 */
export async function downloadCertificatePdf(
  ctx: CertificateRenderContext
): Promise<void> {
  const pdfMake = await getInitializedPdfMake();
  const definition = renderCertificatePdfDefinition(ctx);
  const safeId = (ctx.certificateId || 'draft').replace(/[^a-zA-Z0-9_-]/g, '_');
  const stageSuffix = ctx.exportMode === 'final' ? 'FINAL' : 'DRAFT';
  const filename = `VisaCert_${ctx.certificateType}_${safeId}_${stageSuffix}.pdf`;
  pdfMake.createPdf(definition).download(filename);
}

/**
 * Renders a PDF buffer (usable in both browser and Node regression tests).
 */
export async function generateCertificatePdfBuffer(
  ctx: CertificateRenderContext
): Promise<Uint8Array> {
  const pdfMake = await getInitializedPdfMake();
  const definition = renderCertificatePdfDefinition(ctx);
  const buf = await pdfMake.createPdf(definition).getBuffer();
  return new Uint8Array(buf);
}
