import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Eye,
  GitCompare,
  History,
  X,
} from 'lucide-react';
import { useWizard } from '../../../state/wizard-context.tsx';
import { computeDraftFieldDiff } from '../../../domain/rules/correction-diff.ts';
import { formatFC, formatINR } from '../../../domain/rules/certificate-rules.ts';
import type { CertificateVersionRecord } from '../../../domain/types.ts';
import type { WizardDraftPayload } from '../../../state/types.ts';
import { downloadCertificatePdf } from '../../../infrastructure/pdf/pdf-renderers.ts';
import { computeCentralFinancialReport } from '../../../domain/calculations/financial-engine.ts';
import { Button } from '../../../components/ui/button.tsx';
import { Badge } from '../../../components/ui/badge.tsx';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../../components/ui/card.tsx';
import { Select } from '../../../components/ui/select.tsx';

export interface VersionHistoryPanelProps {
  onClose: () => void;
}

export const VersionHistoryPanel: React.FC<VersionHistoryPanelProps> = ({ onClose }) => {
  const { state } = useWizard();
  const versions = state.versionHistory;

  const [previewVersion, setPreviewVersion] = useState<CertificateVersionRecord | null>(null);
  const [compareFromNo, setCompareFromNo] = useState<number>(
    versions.length > 1 ? versions[versions.length - 1].versionNo : versions[0]?.versionNo || 1
  );
  const [compareToNo, setCompareToNo] = useState<number>(
    versions[0]?.versionNo || 1
  );

  const fromRecord = versions.find((v) => v.versionNo === compareFromNo);
  const toRecord = versions.find((v) => v.versionNo === compareToNo);

  const comparisonDiffs = useMemo(() => {
    if (!fromRecord || !toRecord) return [];
    return computeDraftFieldDiff(
      fromRecord.snapshot as unknown as Partial<WizardDraftPayload>,
      toRecord.snapshot as unknown as WizardDraftPayload
    );
  }, [fromRecord, toRecord]);

  const handleDownloadHistoricalPdf = async (ver: CertificateVersionRecord) => {
    const snap = ver.snapshot as unknown as WizardDraftPayload;
    const ann = snap.annexures || state.annexures;
    const cur = snap.currencyDetails || state.currencyDetails;
    const report = computeCentralFinancialReport({
      certificateType: snap.certificateType || state.certificateType,
      isEducationLoanAvailed:
        (snap.certificateType || state.certificateType) === 'student_visa'
          ? Boolean(snap.studentClientDetails?.educationLoanAvailed)
          : false,
      currency: {
        currencyCode: cur.currencyCode,
        currencySymbol: cur.currencySymbol,
        exchangeRateINR: cur.exchangeRateINR,
      },
      exchangeRateMeta: snap.exchangeRateMeta,
      annexures: {
        immovableProperties: ann.immovableProperties,
        bankBalances: ann.bankBalances,
        annualIncomes: ann.annualIncomes,
        educationLoans: ann.educationLoans,
        familySavings: ann.familySavings,
      },
    });
    await downloadCertificatePdf({
      certificateId: `${state.certificateId}-v${ver.versionNo}`,
      version: `v${ver.versionNo}`,
      certificateType: snap.certificateType || state.certificateType,
      lifecycleStatus: snap.isFinalized ? 'exported' : 'generated',
      exportMode: snap.isFinalized ? 'final' : 'draft',
      isFinalized: Boolean(snap.isFinalized),
      finalizedAt: snap.finalizedAt,
      isDemoProfile: Boolean(snap.isDemoProfile),
      caDetails: snap.caDetails || state.caDetails,
      currencyDetails: cur,
      exchangeRateMeta: snap.exchangeRateMeta,
      studentClientDetails: snap.studentClientDetails || state.studentClientDetails,
      touristClientDetails: snap.touristClientDetails || state.touristClientDetails,
      annexures: ann,
      summary: report.summary,
      rowConvertedFC: report.rowConvertedFC,
      totalAssetsWords: report.totalAssetsWords,
      annualIncomeWords: report.annualIncomeWords,
      reviewDecision: snap.reviewDecision || state.reviewDecision,
      customNotes: snap.customNotes,
    });
  };

  return (
    <div className="space-y-5 p-5 rounded-[16px] border border-[#E5E5EA] bg-[#F5F5F7]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E5EA] pb-4">
        <div>
          <div className="flex items-center gap-2">
            <Badge variant="outline">Immutable Audit Trail</Badge>
            <Badge variant="blue">{versions.length} Version(s)</Badge>
          </div>
          <h3 className="text-lg font-semibold text-[#1D1D1F] mt-1 flex items-center gap-2">
            <History className="w-4 h-4 text-[#0071E3]" />
            Certificate Version History &amp; Comparison
          </h3>
          <p className="text-xs text-[#6E6E73]">
            Every saved correction preserves the prior snapshot and records exact field diffs.
          </p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={onClose}>
          <X className="w-4 h-4" />
          Close History
        </Button>
      </div>

      {versions.length === 0 ? (
        <Card>
          <CardContent className="p-6 text-center text-xs text-[#6E6E73]">
            No version snapshots recorded yet. Generate or save a correction to start tracking version history.
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="space-y-3">
            {versions.map((ver) => (
              <Card key={ver.versionNo}>
                <CardContent className="p-4 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={ver.versionNo === state.currentVersionNo ? 'blue' : 'outline'}>
                        v{ver.versionNo}
                      </Badge>
                      <span className="font-semibold text-[#1D1D1F]">
                        {ver.correctionReason || `Version ${ver.versionNo}`}
                      </span>
                      <Badge variant={ver.validationResult.valid ? 'emerald' : 'amber'}>
                        <CheckCircle2 className="w-3 h-3 mr-1" />
                        {ver.validationResult.valid ? 'Validated' : 'Validation Issues'}
                      </Badge>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          setPreviewVersion((prev) =>
                            prev?.versionNo === ver.versionNo ? null : ver
                          )
                        }
                      >
                        <Eye className="w-3.5 h-3.5" />
                        {previewVersion?.versionNo === ver.versionNo
                          ? 'Hide Snapshot'
                          : 'View Previous Version'}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          void handleDownloadHistoricalPdf(ver);
                        }}
                      >
                        <Download className="w-3.5 h-3.5" />
                        PDF
                      </Button>
                    </div>
                  </div>
                  <div className="text-[11px] text-[#6E6E73]">
                    Saved {new Date(ver.createdAt).toLocaleString()} by {ver.createdBy}
                  </div>
                  {ver.changedFields.length > 0 && (
                    <div className="mt-2 rounded-lg border border-[#E5E5EA] bg-[#F5F5F7]/60 p-2.5 space-y-1">
                      {ver.changedFields.map((ch) => (
                        <div key={ch.field} className="text-[11px] flex flex-wrap gap-1.5">
                          <span className="font-semibold text-[#1D1D1F]">{ch.label}:</span>
                          <span className="text-[#D70015] line-through">{ch.previousValue}</span>
                          <span>→</span>
                          <span className="text-[#1E7E34] font-medium">{ch.newValue}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>

          {previewVersion && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">
                  Historical Snapshot Preview — v{previewVersion.versionNo}
                </CardTitle>
                <CardDescription className="text-xs">
                  Read-only archive preserved from {new Date(previewVersion.createdAt).toLocaleString()}
                </CardDescription>
              </CardHeader>
              <CardContent className="text-xs space-y-2">
                {(() => {
                  const snap = previewVersion.snapshot as unknown as WizardDraftPayload;
                  const totalInr = [
                    ...(snap.annexures?.immovableProperties || []),
                    ...(snap.annexures?.bankBalances || []),
                    ...(snap.annexures?.familySavings || []),
                  ].reduce((acc, r) => acc + ((r.amountINR || 0) * ((r.ownershipPercentage ?? 100) / 100)), 0);
                  const rate = snap.currencyDetails?.exchangeRateINR || 1;
                  return (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 rounded-lg bg-[#F5F5F7] border border-[#E5E5EA]">
                      <div>
                        <div className="text-[#6E6E73]">Applicant(s)</div>
                        <div className="font-semibold text-[#1D1D1F]">
                          {snap.certificateType === 'student_visa'
                            ? snap.studentClientDetails?.applicantName || '—'
                            : (snap.touristClientDetails?.applicants || [])
                                .map((a) => `${a.fullName} (${a.passportNumber})`)
                                .join(', ') || '—'}
                        </div>
                      </div>
                      <div>
                        <div className="text-[#6E6E73]">Currency &amp; FX</div>
                        <div className="font-mono font-semibold text-[#1D1D1F]">
                          1 {snap.currencyDetails?.currencyCode} = INR {rate}
                        </div>
                      </div>
                      <div>
                        <div className="text-[#6E6E73]">Confirmed Net Worth</div>
                        <div className="font-mono font-semibold text-[#1D1D1F]">
                          INR {formatINR(totalInr)} ({snap.currencyDetails?.currencySymbol}
                          {formatFC(totalInr / rate)})
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </CardContent>
            </Card>
          )}

          {versions.length > 1 && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm flex items-center gap-2">
                  <GitCompare className="w-4 h-4 text-[#0071E3]" />
                  Compare Versions
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-[#1D1D1F]" htmlFor="compareFromVer">
                      Base Version
                    </label>
                    <Select
                      id="compareFromVer"
                      value={String(compareFromNo)}
                      onChange={(e) => setCompareFromNo(Number(e.target.value))}
                      className="h-9 text-xs"
                    >
                      {versions.map((v) => (
                        <option key={v.versionNo} value={v.versionNo}>
                          v{v.versionNo} — {v.correctionReason || 'Snapshot'}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-[#1D1D1F]" htmlFor="compareToVer">
                      Target Version
                    </label>
                    <Select
                      id="compareToVer"
                      value={String(compareToNo)}
                      onChange={(e) => setCompareToNo(Number(e.target.value))}
                      className="h-9 text-xs"
                    >
                      {versions.map((v) => (
                        <option key={v.versionNo} value={v.versionNo}>
                          v{v.versionNo} — {v.correctionReason || 'Snapshot'}
                        </option>
                      ))}
                    </Select>
                  </div>
                </div>

                {comparisonDiffs.length === 0 ? (
                  <div className="text-xs text-[#6E6E73]">
                    No differences detected between v{compareFromNo} and v{compareToNo}.
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-lg border border-[#E5E5EA]">
                    <table className="w-full text-xs">
                      <thead className="bg-[#F5F5F7] text-[#6E6E73]">
                        <tr>
                          <th className="text-left p-2.5 font-semibold">Field</th>
                          <th className="text-left p-2.5 font-semibold">v{compareFromNo}</th>
                          <th className="text-left p-2.5 font-semibold">v{compareToNo}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E5E5EA]">
                        {comparisonDiffs.map((c) => (
                          <tr key={c.field}>
                            <td className="p-2.5 font-medium text-[#1D1D1F]">{c.label}</td>
                            <td className="p-2.5 text-[#D70015] font-mono">{c.previousValue}</td>
                            <td className="p-2.5 text-[#1E7E34] font-mono">{c.newValue}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  );
};
