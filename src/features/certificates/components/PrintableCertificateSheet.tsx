import React from 'react';
import {
  buildCertificateContent,
  type CertificateRenderContext,
} from '../../../domain/templates/certificate-builders.ts';
import { formatFC, formatINR } from '../../../domain/rules/certificate-rules.ts';

interface Props {
  context: CertificateRenderContext;
}

export const PrintableCertificateSheet: React.FC<Props> = ({ context }) => {
  const built = buildCertificateContent(context);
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
  } = context;

  const cc = (currencyDetails.currencyCode || 'USD').toUpperCase();
  const sym = currencyDetails.currencySymbol || '$';

  return (
    <div className="print-sheet relative bg-white border border-slate-300 rounded-xl p-6 sm:p-12 max-w-4xl mx-auto shadow-sm font-serif text-slate-900 leading-relaxed space-y-5">
      {/* Prototype, Draft/Final & Demo Top Banner */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 font-sans text-[11px]">
        <span
          className={`font-bold border px-2.5 py-1 rounded ${
            built.isFinalExport
              ? 'text-emerald-900 bg-emerald-50 border-emerald-200'
              : 'text-amber-800 bg-amber-50 border-amber-200'
          }`}
        >
          {built.prototypeBanner}
        </span>
        <div className="flex items-center gap-2">
          {(built.demoWatermark || built.draftWatermark) && (
            <span className="font-bold text-rose-800 bg-rose-50 border border-rose-200 px-2.5 py-1 rounded">
              {built.demoWatermark || built.draftWatermark}
            </span>
          )}
          <span className="text-slate-500 font-mono">
            ID: {certificateId} | v{version}
          </span>
        </div>
      </div>

      {/* Formal CA Firm Letterhead Header */}
      <div className="text-center pb-5 border-b-2 border-slate-900 space-y-1">
        <div className="text-xl font-bold tracking-wider uppercase font-serif text-[#0f2942]">
          {caDetails.firmName || 'CHARTERED ACCOUNTANTS'}
        </div>
        <div className="text-xs text-slate-600 font-sans">
          {caDetails.registeredAddress || 'Registered Office Address'}
        </div>
      </div>

      {/* Document Title */}
      <div className="text-center py-1 space-y-0.5">
        <div className="text-lg font-bold underline underline-offset-4 tracking-wide uppercase">
          {built.documentTitle}
        </div>
        <div className="text-xs text-slate-600 font-sans">{built.subtitle}</div>
      </div>

      <p className="text-center font-bold tracking-widest text-xs uppercase font-sans">
        {built.salutation}
      </p>

      {/* Primary Legal Body Paragraphs */}
      <div className="text-sm space-y-3.5">
        {built.introParagraphs.map((p, idx) => (
          <p key={idx} className="text-justify indent-8">
            {p}
          </p>
        ))}
      </div>

      {/* Tourist Visa Multi-Applicant Passport Table (R-APP-001) */}
      {built.applicantsTable && built.applicantsTable.length > 0 && (
        <div className="space-y-2 pt-2 font-sans print-avoid-break">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-800">
            The passport details of the invitees are as follows:
          </div>
          <div className="overflow-x-auto print:overflow-visible">
            <table className="w-full min-w-[480px] border border-slate-300 text-xs">
            <thead className="bg-slate-100">
              <tr>
                <th className="border border-slate-300 px-3 py-1.5 text-left">Name</th>
                <th className="border border-slate-300 px-3 py-1.5 text-left">Relationship</th>
                <th className="border border-slate-300 px-3 py-1.5 text-left">Passport No.</th>
              </tr>
            </thead>
            <tbody>
              {built.applicantsTable.map((app, idx) => (
                <tr key={idx}>
                  <td className="border border-slate-300 px-3 py-1.5 font-medium">
                    {app.fullName}
                  </td>
                  <td className="border border-slate-300 px-3 py-1.5">
                    {app.relationshipToInviter}
                  </td>
                  <td className="border border-slate-300 px-3 py-1.5 font-mono">
                    {app.passportNumber}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </div>
      )}

      {/* Tourist Visa Secondary Certification Section */}
      {built.secondaryHeading && built.secondaryParagraphs && (
        <div className="space-y-3 pt-2">
          <div className="text-sm font-bold uppercase tracking-wide font-sans text-center border-t border-slate-200 pt-3">
            {built.secondaryHeading}
          </div>
          {built.secondaryParagraphs.map((p, idx) => (
            <p key={idx} className="text-sm text-justify indent-8">
              {p}
            </p>
          ))}
        </div>
      )}

      {/* Summary of Sources of Funds Table */}
      <div className="space-y-2 pt-3 font-sans print-avoid-break">
        <div className="text-xs font-bold uppercase tracking-wider text-[#0f2942]">
          Summary of Sources of Funds (Confirmed Assets)
        </div>
        <div className="overflow-x-auto print:overflow-visible">
        <table className="w-full min-w-[540px] border border-slate-300 text-xs">
          <thead className="bg-slate-100">
            <tr>
              <th className="border border-slate-300 px-2.5 py-1.5 text-center w-14">Sl No.</th>
              <th className="border border-slate-300 px-2.5 py-1.5 text-left">Sources of Funds</th>
              <th className="border border-slate-300 px-2.5 py-1.5 text-right">Amount (INR)</th>
              <th className="border border-slate-300 px-2.5 py-1.5 text-right">Amount ({cc})</th>
              <th className="border border-slate-300 px-2.5 py-1.5 text-center">Reference</th>
            </tr>
          </thead>
          <tbody>
            {summary.summaryLines.map((line) => (
              <tr key={line.slNo}>
                <td className="border border-slate-300 px-2.5 py-1.5 text-center">
                  {line.slNo}
                </td>
                <td className="border border-slate-300 px-2.5 py-1.5 font-medium">
                  {line.sourceOfFunds}
                </td>
                <td className="border border-slate-300 px-2.5 py-1.5 text-right font-mono">
                  ₹ {formatINR(line.amountINR)}
                </td>
                <td className="border border-slate-300 px-2.5 py-1.5 text-right font-mono">
                  {sym} {formatFC(line.amountFC)}
                </td>
                <td className="border border-slate-300 px-2.5 py-1.5 text-center">
                  {line.referenceAnnexure}
                </td>
              </tr>
            ))}
            <tr className="bg-slate-100 font-bold">
              <td className="border border-slate-300 px-2.5 py-2 text-center">—</td>
              <td className="border border-slate-300 px-2.5 py-2">
                {built.netWorthHeadingLabel}
              </td>
              <td className="border border-slate-300 px-2.5 py-2 text-right font-mono">
                ₹ {formatINR(summary.totalAssetsINR)}
              </td>
              <td className="border border-slate-300 px-2.5 py-2 text-right font-mono">
                {sym} {formatFC(summary.totalAssetsFC)} {cc}
              </td>
              <td className="border border-slate-300 px-2.5 py-2 text-center">
                {built.isProvisionalTotal ? 'Provisional' : 'Confirmed'}
              </td>
            </tr>
          </tbody>
        </table>
        </div>
        <div className="text-xs italic bg-slate-50 border border-slate-200 p-2.5 rounded">
          <strong>Amount in Words:</strong> {totalAssetsWords}
        </div>
      </div>

      {/* Rounding Discrepancy Alert (UNRES-ROUND-001) */}
      {summary.roundingDiscrepancy.hasDiscrepancy &&
        summary.roundingDiscrepancy.warningMessage && (
          <div className="p-3 bg-amber-50 border border-amber-300 text-amber-900 rounded text-xs font-sans print-avoid-break">
            {summary.roundingDiscrepancy.warningMessage}
          </div>
        )}

      {/* Segregated Annual Income (R-INC-001) */}
      <div className="space-y-1.5 pt-2 font-sans print-avoid-break">
        <div className="text-xs font-bold uppercase tracking-wider text-slate-800">
          Annual Family Income (P&amp;L Reference — Excluded from Net Worth per R-INC-001)
        </div>
        <div className="overflow-x-auto print:overflow-visible">
        <table className="w-full min-w-[500px] border border-slate-300 text-xs">
          <thead className="bg-slate-100">
            <tr>
              <th className="border border-slate-300 px-2.5 py-1.5 text-left">Income Particulars</th>
              <th className="border border-slate-300 px-2.5 py-1.5 text-right">Amount (INR)</th>
              <th className="border border-slate-300 px-2.5 py-1.5 text-right">Amount ({cc})</th>
              <th className="border border-slate-300 px-2.5 py-1.5 text-center">Reference</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="border border-slate-300 px-2.5 py-1.5">
                Annual Income of the Family
              </td>
              <td className="border border-slate-300 px-2.5 py-1.5 text-right font-mono">
                ₹ {formatINR(summary.annualIncomeINR)}
              </td>
              <td className="border border-slate-300 px-2.5 py-1.5 text-right font-mono">
                {sym} {formatFC(summary.annualIncomeFC)} {cc}
              </td>
              <td className="border border-slate-300 px-2.5 py-1.5 text-center">
                Annexure III
              </td>
            </tr>
          </tbody>
        </table>
        </div>
      </div>

      {/* Conditional Quarantined Education Loan (R-LOAN-001) */}
      {certificateType === 'student_visa' && studentClientDetails.educationLoanAvailed && (
        <div className="space-y-1.5 pt-2 font-sans print-avoid-break">
          <div className="text-xs font-bold uppercase tracking-wider text-amber-900">
            Sanctioned Education Loan Facility (Quarantined — [Pending CA Review] per R-LOAN-001)
          </div>
          <div className="overflow-x-auto print:overflow-visible">
          <table className="w-full min-w-[500px] border border-amber-300 bg-amber-50/40 text-xs">
            <thead className="bg-amber-100/70">
              <tr>
                <th className="border border-amber-300 px-2.5 py-1.5 text-left">Loan Facility</th>
                <th className="border border-amber-300 px-2.5 py-1.5 text-right">Limit (INR)</th>
                <th className="border border-amber-300 px-2.5 py-1.5 text-right">Limit ({cc})</th>
                <th className="border border-amber-300 px-2.5 py-1.5 text-center">Status</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="border border-amber-300 px-2.5 py-1.5">
                  Sanctioned Education Loan (Annexure IV)
                </td>
                <td className="border border-amber-300 px-2.5 py-1.5 text-right font-mono">
                  ₹ {formatINR(summary.loanTotalINR)}
                </td>
                <td className="border border-amber-300 px-2.5 py-1.5 text-right font-mono">
                  {sym} {formatFC(summary.loanTotalFC)} {cc}
                </td>
                <td className="border border-amber-300 px-2.5 py-1.5 text-center font-semibold">
                  Pending CA Review
                </td>
              </tr>
            </tbody>
          </table>
          </div>
        </div>
      )}

      {/* Statutory Notes 1-4 & Exchange Rate Metadata */}
      <div className="space-y-1.5 pt-3 border-t border-slate-200 text-xs font-sans print-avoid-break">
        <div className="font-bold uppercase tracking-wider text-slate-800">Notes:</div>
        {exchangeRateMeta && (
          <p className="text-[11px] text-slate-600 font-medium">
            Exchange Rate Basis: 1 {cc} = INR {Number(currencyDetails.exchangeRateINR).toFixed(2)} | Effective Date: {exchangeRateMeta.effectiveDate} | Source: {exchangeRateMeta.source}
          </p>
        )}
        {built.notes.map((note, idx) => (
          <p key={idx} className="text-slate-700 leading-relaxed text-justify">
            {note}
          </p>
        ))}
      </div>

      {/* Signature & ICAI Seal Block */}
      <div className="pt-6 flex justify-between items-end border-t border-slate-200 text-xs font-sans print-avoid-break">
        <div className="w-28 h-24 border-2 border-dashed border-slate-400 rounded-lg flex flex-col items-center justify-center text-[10px] text-slate-500 font-mono text-center p-2">
          <span className="font-bold">ICAI</span>
          <span>STATUTORY</span>
          <span className="font-bold">SEAL</span>
        </div>

        <div className="space-y-1 text-right text-slate-900">
          <div>
            For <strong>{caDetails.firmName || '[Firm Name]'}</strong>
          </div>
          <div>Chartered Accountants</div>
          <div className="h-6" />
          <div>
            <strong>({caDetails.caName || 'CA. Practitioner'})</strong>
          </div>
          <div>{built.capacityLabel}</div>
          <div className="font-mono text-[11px]">
            Membership No: {caDetails.membershipNumber || 'XXXXXX'}
          </div>
          {(caDetails.capacity === 'partner' || caDetails.firmRegistrationNumber?.trim()) && (
            <div className="font-mono text-[11px]">
              FRN: {caDetails.firmRegistrationNumber?.trim() || 'XXXXXX'}
            </div>
          )}
          <div>
            Place: {caDetails.place || '[Place]'} | Date: {caDetails.dateOfReport || '[Date]'}
          </div>
          <div className="font-mono font-bold text-[#0f2942]">
            UDIN: {built.udinLabel}
          </div>
        </div>
      </div>

      {/* Detailed Annexure Schedules (Page 2+ in Print) */}
      <div className="print-break-before pt-6 border-t-2 border-slate-300 space-y-5 font-sans">
        <div className="text-center font-bold text-sm uppercase tracking-wide text-[#0f2942]">
          Detailed Financial Annexures (Supporting Schedules)
        </div>

        {/* Annexure I */}
        <div className="space-y-1.5 print-avoid-break">
          <div className="text-xs font-bold text-slate-800">
            Annexure I: Immovable Property of the Family
          </div>
          <div className="overflow-x-auto print:overflow-visible">
          <table className="w-full min-w-[600px] border border-slate-300 text-[11px]">
            <thead className="bg-slate-100">
              <tr>
                <th className="border border-slate-300 px-2 py-1 text-left">Type</th>
                <th className="border border-slate-300 px-2 py-1 text-left">Measurement</th>
                <th className="border border-slate-300 px-2 py-1 text-left">Address</th>
                <th className="border border-slate-300 px-2 py-1 text-left">Owner</th>
                <th className="border border-slate-300 px-2 py-1 text-right">INR</th>
                <th className="border border-slate-300 px-2 py-1 text-right">{cc}</th>
              </tr>
            </thead>
            <tbody>
              {annexures.immovableProperties.length === 0 ? (
                <tr>
                  <td colSpan={6} className="border border-slate-300 px-2 py-2 text-center text-slate-500">
                    No entries recorded.
                  </td>
                </tr>
              ) : (
                annexures.immovableProperties.map((r) => (
                  <tr key={r.id}>
                    <td className="border border-slate-300 px-2 py-1">{r.propertyType || '—'}</td>
                    <td className="border border-slate-300 px-2 py-1">{r.measurement || '—'}</td>
                    <td className="border border-slate-300 px-2 py-1">{r.address || '—'}</td>
                    <td className="border border-slate-300 px-2 py-1">
                      {r.heldInNameOf || '—'}
                      {r.relationshipWithApplicant ? ` (${r.relationshipWithApplicant})` : ''}
                      {r.ownershipPercentage && r.ownershipPercentage < 100
                        ? ` — ${r.ownershipPercentage}%`
                        : ''}
                    </td>
                    <td className="border border-slate-300 px-2 py-1 text-right font-mono">
                      ₹ {formatINR(r.amountINR)}
                    </td>
                    <td className="border border-slate-300 px-2 py-1 text-right font-mono">
                      {sym} {formatFC(rowConvertedFC[r.id] ?? r.amountFC)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
          </div>
        </div>

        {/* Annexure II */}
        <div className="space-y-1.5 print-avoid-break">
          <div className="text-xs font-bold text-slate-800">
            Annexure II: Liquid Bank Balances
          </div>
          <div className="overflow-x-auto print:overflow-visible">
          <table className="w-full min-w-[540px] border border-slate-300 text-[11px]">
            <thead className="bg-slate-100">
              <tr>
                <th className="border border-slate-300 px-2 py-1 text-left">Type</th>
                <th className="border border-slate-300 px-2 py-1 text-left">Bank Name</th>
                <th className="border border-slate-300 px-2 py-1 text-left">Reference</th>
                <th className="border border-slate-300 px-2 py-1 text-right">INR</th>
                <th className="border border-slate-300 px-2 py-1 text-right">{cc}</th>
              </tr>
            </thead>
            <tbody>
              {annexures.bankBalances.length === 0 ? (
                <tr>
                  <td colSpan={5} className="border border-slate-300 px-2 py-2 text-center text-slate-500">
                    No entries recorded.
                  </td>
                </tr>
              ) : (
                annexures.bankBalances.map((r) => (
                  <tr key={r.id}>
                    <td className="border border-slate-300 px-2 py-1 uppercase">
                      {r.accountType.replace('_', ' ')}
                    </td>
                    <td className="border border-slate-300 px-2 py-1">{r.bankName || '—'}</td>
                    <td className="border border-slate-300 px-2 py-1 font-mono">
                      {r.accountNumber || '—'}
                    </td>
                    <td className="border border-slate-300 px-2 py-1 text-right font-mono">
                      ₹ {formatINR(r.amountINR)}
                    </td>
                    <td className="border border-slate-300 px-2 py-1 text-right font-mono">
                      {sym} {formatFC(rowConvertedFC[r.id] ?? r.amountFC)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
          </div>
        </div>

        {/* Annexure III */}
        <div className="space-y-1.5 print-avoid-break">
          <div className="text-xs font-bold text-slate-800">
            Annexure III: Annual Family Income (Excluded from Net Worth)
          </div>
          <div className="overflow-x-auto print:overflow-visible">
          <table className="w-full min-w-[500px] border border-slate-300 text-[11px]">
            <thead className="bg-slate-100">
              <tr>
                <th className="border border-slate-300 px-2 py-1 text-left">Category</th>
                <th className="border border-slate-300 px-2 py-1 text-left">Earned By</th>
                <th className="border border-slate-300 px-2 py-1 text-right">INR</th>
                <th className="border border-slate-300 px-2 py-1 text-right">{cc}</th>
              </tr>
            </thead>
            <tbody>
              {annexures.annualIncomes.length === 0 ? (
                <tr>
                  <td colSpan={4} className="border border-slate-300 px-2 py-2 text-center text-slate-500">
                    No entries recorded.
                  </td>
                </tr>
              ) : (
                annexures.annualIncomes.map((r) => (
                  <tr key={r.id}>
                    <td className="border border-slate-300 px-2 py-1 uppercase">
                      {r.category.replace(/_/g, ' ')}
                    </td>
                    <td className="border border-slate-300 px-2 py-1">{r.earnedBy || '—'}</td>
                    <td className="border border-slate-300 px-2 py-1 text-right font-mono">
                      ₹ {formatINR(r.amountINR)}
                    </td>
                    <td className="border border-slate-300 px-2 py-1 text-right font-mono">
                      {sym} {formatFC(rowConvertedFC[r.id] ?? r.amountFC)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
          </div>
        </div>

        {/* Conditional Annexure IV */}
        {certificateType === 'student_visa' && studentClientDetails.educationLoanAvailed && (
          <div className="space-y-1.5 print-avoid-break">
            <div className="text-xs font-bold text-amber-900">
              Annexure IV: Sanctioned Education Loan (Pending CA Review)
            </div>
            <div className="overflow-x-auto print:overflow-visible">
            <table className="w-full min-w-[560px] border border-amber-300 text-[11px]">
              <thead className="bg-amber-50">
                <tr>
                  <th className="border border-amber-300 px-2 py-1 text-left">Bank</th>
                  <th className="border border-amber-300 px-2 py-1 text-left">Sanction Ref</th>
                  <th className="border border-amber-300 px-2 py-1 text-left">Branch</th>
                  <th className="border border-amber-300 px-2 py-1 text-left">Borrowers</th>
                  <th className="border border-amber-300 px-2 py-1 text-right">INR</th>
                  <th className="border border-amber-300 px-2 py-1 text-right">{cc}</th>
                </tr>
              </thead>
              <tbody>
                {annexures.educationLoans.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="border border-amber-300 px-2 py-2 text-center text-slate-500">
                      No entries recorded.
                    </td>
                  </tr>
                ) : (
                  annexures.educationLoans.map((r) => (
                    <tr key={r.id}>
                      <td className="border border-amber-300 px-2 py-1">{r.bankName || '—'}</td>
                      <td className="border border-amber-300 px-2 py-1 font-mono">
                        {r.accountNumber || '—'}
                      </td>
                      <td className="border border-amber-300 px-2 py-1">{r.branch || '—'}</td>
                      <td className="border border-amber-300 px-2 py-1">
                        {r.loanHeldInNameOf || '—'}
                      </td>
                      <td className="border border-amber-300 px-2 py-1 text-right font-mono">
                        ₹ {formatINR(r.amountINR)}
                      </td>
                      <td className="border border-amber-300 px-2 py-1 text-right font-mono">
                        {sym} {formatFC(rowConvertedFC[r.id] ?? r.amountFC)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
            </div>
          </div>
        )}

        {/* Annexure V */}
        <div className="space-y-1.5 print-avoid-break">
          <div className="text-xs font-bold text-slate-800">
            Annexure V: Family Savings &amp; Investments
          </div>
          <div className="overflow-x-auto print:overflow-visible">
          <table className="w-full min-w-[500px] border border-slate-300 text-[11px]">
            <thead className="bg-slate-100">
              <tr>
                <th className="border border-slate-300 px-2 py-1 text-left">Category</th>
                <th className="border border-slate-300 px-2 py-1 text-left">Particulars</th>
                <th className="border border-slate-300 px-2 py-1 text-right">INR</th>
                <th className="border border-slate-300 px-2 py-1 text-right">{cc}</th>
              </tr>
            </thead>
            <tbody>
              {annexures.familySavings.length === 0 ? (
                <tr>
                  <td colSpan={4} className="border border-slate-300 px-2 py-2 text-center text-slate-500">
                    No entries recorded.
                  </td>
                </tr>
              ) : (
                annexures.familySavings.map((r) => (
                  <tr key={r.id}>
                    <td className="border border-slate-300 px-2 py-1 uppercase">
                      {r.category.replace(/_/g, ' ')}
                    </td>
                    <td className="border border-slate-300 px-2 py-1">{r.particulars || '—'}</td>
                    <td className="border border-slate-300 px-2 py-1 text-right font-mono">
                      ₹ {formatINR(r.amountINR)}
                    </td>
                    <td className="border border-slate-300 px-2 py-1 text-right font-mono">
                      {sym} {formatFC(rowConvertedFC[r.id] ?? r.amountFC)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
          </div>
        </div>
      </div>

      {/* Footer Notice */}
      <div className="pt-4 border-t border-slate-200 text-[10px] text-slate-500 font-sans text-center">
        {built.prototypeFooterNotice}
      </div>
    </div>
  );
};
