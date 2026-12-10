import React, { useRef, useState } from 'react';
import { Decimal } from 'decimal.js';
import {
  AlertTriangle,
  Check,
  FileSpreadsheet,
  FileText,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useWizard } from '../../../state/wizard-context.tsx';
import { Input } from '../../../components/ui/input.tsx';
import { Select } from '../../../components/ui/select.tsx';
import { Button } from '../../../components/ui/button.tsx';
import { Badge } from '../../../components/ui/badge.tsx';
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from '../../../components/ui/table.tsx';
import {
  describeINRScale,
  formatFC,
  formatINR,
} from '../../../domain/rules/certificate-rules.ts';
import {
  buildRowPayloadFromCandidate,
  candidateFingerprint,
  parseStructuredFinancialTextImport,
  validateAndDecodeTxtBytes,
  validateStructuredCandidateWithZod,
  type ImportTargetAnnexure,
  type StructuredImportedCandidate,
  type StructuredTxtImportResult,
} from '../../../infrastructure/ocr/local-ocr-adapter.ts';
import { EntryEvidenceSection } from '../../evidence/EntryEvidenceSection.tsx';

const ANNEXURE_LABELS: Record<ImportTargetAnnexure, string> = {
  immovableProperties: 'Annexure I — Immovable Property',
  bankBalances: 'Annexure II — Bank Balances',
  annualIncomes: 'Annexure III — Annual Income (Excluded)',
  educationLoans: 'Annexure IV — Education Loan (Quarantined)',
  familySavings: 'Annexure V — Family Savings',
};

export const AnnexuresStep: React.FC = () => {
  const {
    state,
    addAnnexureRow,
    appendAnnexureRows,
    removeAnnexureRow,
    updateAnnexureRow,
  } = useWizard();

  const {
    certificateType,
    studentClientDetails,
    currencyDetails,
    annexures,
    rowConvertedFC,
    summary,
    stepErrors,
  } = state;

  const currencyCode = (currencyDetails.currencyCode || 'USD').toUpperCase();
  const currencySymbol = currencyDetails.currencySymbol || '$';

  // Local UTF-8 .txt / structured text import preview state (ephemeral; never auto-saved or persisted until reviewed & accepted)
  const [showExtractor, setShowExtractor] = useState(false);
  const [rawStatementText, setRawStatementText] = useState('');
  const [importFileName, setImportFileName] = useState<string>('pasted-statement.txt');
  const [importError, setImportError] = useState<string | null>(null);
  const [importResult, setImportResult] = useState<StructuredTxtImportResult | null>(null);
  const [importedNotice, setImportedNotice] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const runStructuredParse = (text: string, sourceName: string) => {
    setImportError(null);
    setImportedNotice(null);
    const parsed = parseStructuredFinancialTextImport(text, sourceName, annexures);
    if (!parsed.ok) {
      setImportResult(null);
      setImportError(parsed.fatalError || 'Unable to parse financial details from the provided text.');
      return;
    }
    setImportResult(parsed);
  };

  const handleTxtFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setImportError(null);
    setImportedNotice(null);
    if (!file) return;

    try {
      const buffer = await file.arrayBuffer();
      const decoded = validateAndDecodeTxtBytes({
        fileName: file.name,
        mimeType: file.type,
        bytes: buffer,
      });
      if (!decoded.ok) {
        setImportResult(null);
        setImportError(decoded.error);
        return;
      }
      setImportFileName(file.name);
      setRawStatementText(decoded.text);
      runStructuredParse(decoded.text, file.name);
    } catch {
      setImportResult(null);
      setImportError('Unable to read the selected local text file.');
    } finally {
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const updatePreviewCandidate = (
    candId: string,
    updater: (prev: StructuredImportedCandidate) => StructuredImportedCandidate
  ) => {
    setImportResult((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        candidates: prev.candidates.map((c) => {
          if (c.id !== candId) return c;
          const updated = updater(c);
          const errors = validateStructuredCandidateWithZod(updated);
          return {
            ...updated,
            validationErrors: errors,
          };
        }),
      };
    });
  };

  const handleAcceptCandidate = (cand: StructuredImportedCandidate) => {
    const errors = validateStructuredCandidateWithZod(cand);
    if (errors.length > 0) {
      updatePreviewCandidate(cand.id, (c) => ({ ...c, validationErrors: errors }));
      return;
    }
    const acceptedFp = candidateFingerprint(
      cand.targetAnnexure,
      cand.primaryLabel,
      cand.amountINR,
      cand.fields.accountNumber
    );
    appendAnnexureRows(cand.targetAnnexure, [buildRowPayloadFromCandidate(cand)]);
    setImportResult((prev) =>
      prev
        ? {
            ...prev,
            candidates: prev.candidates
              .filter((c) => c.id !== cand.id)
              .map((c) => {
                const fp = candidateFingerprint(
                  c.targetAnnexure,
                  c.primaryLabel,
                  c.amountINR,
                  c.fields.accountNumber
                );
                if (!c.isDuplicate && c.amountINR !== null && fp === acceptedFp) {
                  return {
                    ...c,
                    isDuplicate: true,
                    selected: false,
                    warnings: [
                      ...c.warnings,
                      'Duplicate detected: matching row was just accepted into the annexure.',
                    ],
                  };
                }
                return c;
              }),
          }
        : null
    );
    setImportedNotice(
      `Accepted 1 user-provided (unverified) row into ${ANNEXURE_LABELS[cand.targetAnnexure]}. Review values and attach supporting evidence before final approval.`
    );
  };

  const handleRejectCandidate = (candId: string) => {
    setImportResult((prev) =>
      prev
        ? { ...prev, candidates: prev.candidates.filter((c) => c.id !== candId) }
        : null
    );
  };

  const handleAcceptAllValid = () => {
    if (!importResult) return;
    const validCands = importResult.candidates.filter(
      (c) => c.validationErrors.length === 0 && !c.isDuplicate && !c.isAmbiguous
    );
    if (validCands.length === 0) return;

    const grouped = new Map<ImportTargetAnnexure, Array<Record<string, unknown>>>();
    const acceptedFingerprints = new Set<string>();
    validCands.forEach((cand) => {
      const list = grouped.get(cand.targetAnnexure) || [];
      list.push(buildRowPayloadFromCandidate(cand));
      grouped.set(cand.targetAnnexure, list);
      acceptedFingerprints.add(
        candidateFingerprint(
          cand.targetAnnexure,
          cand.primaryLabel,
          cand.amountINR,
          cand.fields.accountNumber
        )
      );
    });
    grouped.forEach((rows, target) => appendAnnexureRows(target, rows));

    const acceptedIds = new Set(validCands.map((c) => c.id));
    setImportResult((prev) =>
      prev
        ? {
            ...prev,
            candidates: prev.candidates
              .filter((c) => !acceptedIds.has(c.id))
              .map((c) => {
                const fp = candidateFingerprint(
                  c.targetAnnexure,
                  c.primaryLabel,
                  c.amountINR,
                  c.fields.accountNumber
                );
                if (!c.isDuplicate && c.amountINR !== null && acceptedFingerprints.has(fp)) {
                  return {
                    ...c,
                    isDuplicate: true,
                    selected: false,
                    warnings: [
                      ...c.warnings,
                      'Duplicate detected: matching row was accepted into the annexure.',
                    ],
                  };
                }
                return c;
              }),
          }
        : null
    );
    setImportedNotice(
      `Accepted ${validCands.length} user-provided (unverified) row(s). Verify values against original documents.`
    );
  };

  const unverifiedImportedCount = [
    ...annexures.immovableProperties,
    ...annexures.bankBalances,
    ...annexures.annualIncomes,
    ...annexures.educationLoans,
    ...annexures.familySavings,
  ].filter((r) => r.importOrigin === 'txt_import_unverified').length;

  const propSumINR = annexures.immovableProperties.reduce((s, r) => s + (r.amountINR || 0), 0);
  const bankSumINR = annexures.bankBalances.reduce((s, r) => s + (r.amountINR || 0), 0);
  const incSumINR = annexures.annualIncomes.reduce((s, r) => s + (r.amountINR || 0), 0);
  const loanSumINR = annexures.educationLoans.reduce((s, r) => s + (r.amountINR || 0), 0);
  const savSumINR = annexures.familySavings.reduce((s, r) => s + (r.amountINR || 0), 0);

  return (
    <div className="p-6 sm:p-8 space-y-8">
      <div className="border-b border-[#E5E5EA] pb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-[#1D1D1F]">
            Financial Annexures — Sources of Funds
          </h2>
          <p className="text-sm text-[#6E6E73] mt-1">
            Add unbounded asset, income, and savings rows. INR figures convert automatically to {currencyCode} at 1 {currencyCode} = ₹{(() => {
              try {
                const d = new Decimal(currencyDetails.exchangeRateINR || 0);
                return d.decimalPlaces() > 2 ? d.toString() : d.toFixed(2);
              } catch {
                return '0.00';
              }
            })()}.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setShowExtractor((v) => !v)}
        >
          <FileSpreadsheet className="w-4 h-4" />
          {showExtractor ? 'Hide Local Statement Parser' : 'Import from Local Statement Text'}
        </Button>
      </div>

      {Object.values(stepErrors).length > 0 && (
        <div
          role="alert"
          className="p-4 rounded-[14px] border border-[#F7C6CC] bg-[#FFECEF] text-[#D70015] text-xs space-y-1"
        >
          {Object.values(stepErrors).map((err, i) => (
            <div key={i} className="font-medium">
              {err}
            </div>
          ))}
        </div>
      )}

      {unverifiedImportedCount > 0 && (
        <div className="p-3.5 rounded-[14px] border border-[#F2DCB1] bg-[#FFF6E5] text-xs text-[#9A5B00] flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 text-[#9A5B00]" />
          <span>
            <strong>{unverifiedImportedCount}</strong> row(s) were imported from local user-provided text and are marked <strong>Unverified</strong>. Imported text does not constitute authentic bank statements or supporting evidence.
          </span>
        </div>
      )}

      {showExtractor && (
        <div className="p-5 rounded-[14px] border border-[#0071E3]/20 bg-[#0071E3]/[0.04] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-sm font-semibold text-[#1D1D1F] flex items-center gap-2">
              <FileText className="w-4 h-4 text-[#0071E3]" />
              Local Structured Text Import (UTF-8 .txt — Client-Side Only)
            </div>
            <div className="flex items-center gap-2">
              <Badge variant="amber">User-Provided • Unverified</Badge>
              <Badge variant="blue">Preview Before Accept</Badge>
            </div>
          </div>

          <p className="text-xs text-[#1D1D1F]">
            Select a UTF-8 <code className="font-mono">.txt</code> file or paste structured lines (<code className="font-mono">Label: Value</code>) covering Annexures I–V (e.g., <code className="font-mono">Property Type</code>, <code className="font-mono">Measurement</code>, <code className="font-mono">Address</code>, <code className="font-mono">Held In Name Of</code>, <code className="font-mono">Relationship</code>, <code className="font-mono">Ownership Share</code>, <code className="font-mono">Amount INR</code>, <code className="font-mono">Account Type</code>, <code className="font-mono">Bank Name</code>, <code className="font-mono">Account Reference</code>, <code className="font-mono">Income Category</code>, <code className="font-mono">Earned By</code>, <code className="font-mono">Annual Amount</code>, <code className="font-mono">Asset Category</code>, <code className="font-mono">Particulars</code>). Nothing is inserted or saved until you review and accept rows below.
          </p>

          <div className="flex flex-col sm:flex-row sm:items-center gap-3 p-3 rounded-lg bg-white border border-[#E5E5EA]">
            <div className="flex-1 space-y-1">
              <label className="text-xs font-semibold text-[#1D1D1F] flex items-center gap-1.5" htmlFor="txtImportFile">
                <Upload className="w-3.5 h-3.5" />
                Upload UTF-8 Text File (.txt ≤ 2 MB)
              </label>
              <input
                ref={fileInputRef}
                id="txtImportFile"
                type="file"
                accept=".txt,text/plain"
                onChange={handleTxtFileChange}
                className="block w-full text-xs text-[#6E6E73] file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border file:border-[#E5E5EA] file:bg-[#F5F5F7] file:text-xs file:font-semibold file:text-[#1D1D1F] hover:file:bg-slate-100"
              />
            </div>
            <div className="text-[11px] text-[#6E6E73]">
              Active source: <span className="font-mono text-[#1D1D1F]">{importFileName}</span>
            </div>
          </div>

          <textarea
            id="txtImportRaw"
            aria-label="Structured statement text input"
            value={rawStatementText}
            onChange={(e) => setRawStatementText(e.target.value)}
            rows={5}
            placeholder={'[Annexure I]\nProperty Type: Residential Flat\nMeasurement: 1450 sq.ft\nAddress: Banjara Hills, Hyderabad\nHeld In Name Of: Rajesh Rao\nRelationship: Father\nOwnership Share: 100\nAmount INR: 8500000'}
            className="w-full rounded-lg border border-[#E5E5EA] bg-white p-3 text-xs font-mono text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
          />

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              onClick={() => runStructuredParse(rawStatementText, importFileName)}
            >
              Preview Parsed Rows
            </Button>
            {importResult && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setImportResult(null);
                  setImportError(null);
                }}
              >
                Discard Preview
              </Button>
            )}
          </div>

          {importError && (
            <div
              role="alert"
              className="p-3 rounded-lg border border-[#F7C6CC] bg-[#FFECEF] text-xs text-[#D70015] font-medium"
            >
              {importError}
            </div>
          )}

          {importedNotice && (
            <div
              role="status"
              className="p-3 rounded-lg border border-[#C6EBD0] bg-[#EAF7ED] text-xs text-[#1E7E34] font-medium"
            >
              {importedNotice}
            </div>
          )}

          {importResult && (
            <div className="space-y-3 pt-2 border-t border-[#E5E5EA]">
              <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-[#9A5B00] font-medium">
                {importResult.disclaimer}
              </div>

              {importResult.globalWarnings.length > 0 && (
                <div className="p-2.5 rounded-lg bg-white border border-amber-200 text-[11px] text-[#9A5B00] space-y-0.5">
                  <div className="font-semibold">Parsing Warnings:</div>
                  {importResult.globalWarnings.map((w, i) => (
                    <div key={i}>• {w}</div>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-semibold text-[#1D1D1F]">
                  Parsed Preview ({importResult.candidates.length} candidate row(s) — Unreviewed)
                </div>
                {importResult.candidates.some(
                  (c) => c.validationErrors.length === 0 && !c.isDuplicate && !c.isAmbiguous
                ) && (
                  <Button type="button" size="sm" variant="accent" onClick={handleAcceptAllValid}>
                    <Check className="w-3.5 h-3.5" />
                    Accept All Valid Non-Duplicate Rows
                  </Button>
                )}
              </div>

              {importResult.candidates.length === 0 && (
                <div className="p-3 rounded-lg bg-white border border-[#E5E5EA] text-xs text-[#6E6E73]">
                  0 financial candidate rows extracted from this document.
                </div>
              )}

              {importResult.candidates.map((cand) => (
                <div
                  key={cand.id}
                  data-import-candidate={cand.id}
                  className="p-3.5 rounded-lg bg-white border border-[#E5E5EA] space-y-2.5 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant="outline">{ANNEXURE_LABELS[cand.targetAnnexure]}</Badge>
                      <Badge variant="amber">User-Provided • Unverified</Badge>
                      {cand.isAmbiguous && <Badge variant="amber">Needs Manual Review</Badge>}
                      {cand.isDuplicate && <Badge variant="destructive">Duplicate Detected</Badge>}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="accent"
                        disabled={cand.validationErrors.length > 0}
                        onClick={() => handleAcceptCandidate(cand)}
                      >
                        <Check className="w-3.5 h-3.5" />
                        Accept Row
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => handleRejectCandidate(cand.id)}
                      >
                        <X className="w-3.5 h-3.5" />
                        Reject
                      </Button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-[#6E6E73]">
                        Target Annexure
                      </label>
                      <Select
                        aria-label={`Target annexure for ${cand.id}`}
                        className="h-8 text-xs"
                        value={cand.targetAnnexure}
                        onChange={(e) => {
                          const nextTarget = e.target.value as ImportTargetAnnexure;
                          updatePreviewCandidate(cand.id, (prev) => ({
                            ...prev,
                            targetAnnexure: nextTarget,
                          }));
                        }}
                      >
                        <option value="immovableProperties">Annexure I — Property</option>
                        <option value="bankBalances">Annexure II — Bank</option>
                        <option value="annualIncomes">Annexure III — Income</option>
                        <option value="educationLoans">Annexure IV — Loan</option>
                        <option value="familySavings">Annexure V — Savings</option>
                      </Select>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-[#6E6E73]">
                        Primary Label
                      </label>
                      <Input
                        aria-label={`Imported label for ${cand.id}`}
                        className="h-8 text-xs"
                        value={cand.primaryLabel}
                        onChange={(e) => {
                          const val = e.target.value;
                          updatePreviewCandidate(cand.id, (prev) => ({
                            ...prev,
                            primaryLabel: val,
                            fields: {
                              ...prev.fields,
                              propertyType: prev.targetAnnexure === 'immovableProperties' ? val : prev.fields.propertyType || '',
                              bankName:
                                prev.targetAnnexure === 'bankBalances' || prev.targetAnnexure === 'educationLoans'
                                  ? val
                                  : prev.fields.bankName || '',
                              earnedBy: prev.targetAnnexure === 'annualIncomes' ? val : prev.fields.earnedBy || '',
                              particulars: prev.targetAnnexure === 'familySavings' ? val : prev.fields.particulars || '',
                            },
                          }));
                        }}
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-[#6E6E73]">
                        Ownership Share % (Optional)
                      </label>
                      <Input
                        aria-label={`Imported ownership share for ${cand.id}`}
                        type="number"
                        min={1}
                        max={100}
                        placeholder="Not set"
                        disabled={cand.targetAnnexure === 'annualIncomes' || cand.targetAnnexure === 'educationLoans'}
                        className="h-8 text-xs font-mono"
                        value={cand.ownershipPercentage ?? ''}
                        onChange={(e) => {
                          const raw = e.target.value.trim();
                          const num = raw === '' ? undefined : Number(raw);
                          updatePreviewCandidate(cand.id, (prev) => ({
                            ...prev,
                            ownershipPercentage:
                              num !== undefined && Number.isFinite(num) ? num : undefined,
                          }));
                        }}
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-[#6E6E73]">
                        Amount (INR ₹)
                      </label>
                      <Input
                        aria-label={`Imported INR amount for ${cand.id}`}
                        type="number"
                        min={0}
                        className="h-8 text-xs font-mono"
                        value={cand.amountINR ?? ''}
                        onChange={(e) => {
                          const raw = e.target.value.trim();
                          const num = raw === '' ? null : Number(raw);
                          updatePreviewCandidate(cand.id, (prev) => ({
                            ...prev,
                            amountINR: num !== null && Number.isFinite(num) ? num : null,
                          }));
                        }}
                      />
                    </div>
                  </div>

                  {cand.secondaryDetail && (
                    <div className="text-[11px] text-[#6E6E73]">{cand.secondaryDetail}</div>
                  )}

                  {cand.rawBlock && (
                    <details className="text-[11px] text-[#6E6E73]">
                      <summary className="cursor-pointer select-none font-medium text-[#1D1D1F] hover:text-[#0071E3]">
                        View Original Source Text
                      </summary>
                      <pre className="mt-1 whitespace-pre-wrap rounded bg-[#F5F5F7] border border-[#E5E5EA] p-2 font-mono text-[10px] text-[#1D1D1F]">
                        {cand.rawBlock}
                      </pre>
                    </details>
                  )}

                  {cand.warnings.length > 0 && (
                    <div className="text-[11px] text-[#9A5B00] bg-amber-50/70 border border-amber-200 rounded px-2.5 py-1.5 space-y-0.5">
                      {cand.warnings.map((w, wi) => (
                        <div key={wi}>Warning: {w}</div>
                      ))}
                    </div>
                  )}

                  {cand.validationErrors.length > 0 && (
                    <div className="text-[11px] text-[#D70015] bg-rose-50 border border-rose-200 rounded px-2.5 py-1.5 space-y-0.5">
                      {cand.validationErrors.map((errMsg, ei) => (
                        <div key={ei}>Validation error: {errMsg}</div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Annexure I: Immovable Property */}
      <section id="annexure-1" className="space-y-3">
        <div className="flex flex-wrap justify-between items-center gap-2">
          <div className="flex items-center gap-2">
            <h3 className="font-semibold text-sm text-[#1D1D1F]">
              Annexure I: Immovable Property of the Family
            </h3>
            <Badge variant="emerald">Net Worth Asset</Badge>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => addAnnexureRow('immovableProperties')}
          >
            <Plus className="w-4 h-4" />
            Add Property Row
          </Button>
        </div>

        <Table className="min-w-[1060px]">
          <TableHeader>
            <TableRow>
              <TableHead className="min-w-[175px]">Property Type</TableHead>
              <TableHead className="min-w-[120px]">Measurement</TableHead>
              <TableHead className="min-w-[150px]">Address</TableHead>
              <TableHead className="min-w-[140px]">Held In Name Of</TableHead>
              <TableHead className="min-w-[115px]">Relationship</TableHead>
              <TableHead className="w-24 min-w-[84px] text-right">Share %</TableHead>
              <TableHead className="w-40 text-right">Amount (INR ₹)</TableHead>
              <TableHead className="w-36 text-right">
                Amount ({currencyCode})
              </TableHead>
              <TableHead className="w-12 text-center">Del</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {annexures.immovableProperties.length === 0 ? (
              <TableRow>
                <TableCell colSpan={9} className="text-center py-6 text-xs text-[#6E6E73]">
                  No immovable property rows added yet. Click &quot;Add Property Row&quot; to add an entry.
                </TableCell>
              </TableRow>
            ) : (
              annexures.immovableProperties.map((row) => {
                const scale = describeINRScale(row.amountINR);
                const propertyPresets = [
                  'Residential Flat',
                  'Open Plot',
                  'Independent House',
                  'Residential Villa',
                  'Agricultural Land',
                  'Commercial Property',
                ];
                const isPresetProp = propertyPresets.includes(row.propertyType);
                return (
                  <React.Fragment key={row.id}>
                    <TableRow>
                    <TableCell className="space-y-1">
                      <Select
                        aria-label="Property type"
                        className="h-9 text-xs"
                        value={isPresetProp ? row.propertyType : 'Other'}
                        onChange={(e) => {
                          const val = e.target.value;
                          updateAnnexureRow('immovableProperties', row.id, {
                            propertyType: val === 'Other' ? '' : val,
                          });
                        }}
                      >
                        {propertyPresets.map((p) => (
                          <option key={p} value={p}>
                            {p}
                          </option>
                        ))}
                        <option value="Other">Other (Specify)</option>
                      </Select>
                      {!isPresetProp && (
                        <Input
                          aria-label="Custom property type"
                          value={row.propertyType}
                          onChange={(e) =>
                            updateAnnexureRow('immovableProperties', row.id, {
                              propertyType: e.target.value,
                            })
                          }
                          placeholder="Specify property type"
                          className="h-8 text-xs"
                        />
                      )}
                    </TableCell>
                    <TableCell>
                      <Input
                        aria-label="Property measurement"
                        value={row.measurement}
                        onChange={(e) =>
                          updateAnnexureRow('immovableProperties', row.id, {
                            measurement: e.target.value,
                          })
                        }
                        placeholder="e.g. 1500 sq.ft"
                        className="h-9"
                      />
                    </TableCell>
                    <TableCell>
                      <Input
                        aria-label="Property address"
                        value={row.address}
                        onChange={(e) =>
                          updateAnnexureRow('immovableProperties', row.id, {
                            address: e.target.value,
                          })
                        }
                        placeholder="Location"
                        className="h-9"
                      />
                    </TableCell>
                    <TableCell>
                      <Input
                        aria-label="Property held in name of"
                        value={row.heldInNameOf}
                        onChange={(e) =>
                          updateAnnexureRow('immovableProperties', row.id, {
                            heldInNameOf: e.target.value,
                          })
                        }
                        placeholder="Owner Name(s)"
                        className="h-9"
                      />
                    </TableCell>
                    <TableCell>
                      <Select
                        aria-label="Relationship with applicant"
                        className="h-9 text-xs"
                        value={row.relationshipWithApplicant || 'Self'}
                        onChange={(e) =>
                          updateAnnexureRow('immovableProperties', row.id, {
                            relationshipWithApplicant: e.target.value,
                          })
                        }
                      >
                        <option value="Self">Self</option>
                        <option value="Father">Father</option>
                        <option value="Mother">Mother</option>
                        <option value="Spouse">Spouse</option>
                        <option value="Other">Other</option>
                        {row.relationshipWithApplicant &&
                          !['Self', 'Father', 'Mother', 'Spouse', 'Other'].includes(
                            row.relationshipWithApplicant
                          ) && (
                            <option value={row.relationshipWithApplicant}>
                              {row.relationshipWithApplicant}
                            </option>
                          )}
                      </Select>
                    </TableCell>
                    <TableCell>
                      <Input
                        type="number"
                        min={1}
                        max={100}
                        aria-label="Property ownership percentage"
                        placeholder="100"
                        value={row.ownershipPercentage ?? ''}
                        onChange={(e) =>
                          updateAnnexureRow('immovableProperties', row.id, {
                            ownershipPercentage: e.target.value === '' ? undefined : Number(e.target.value) || 0,
                          })
                        }
                        className="h-9 text-right font-mono"
                      />
                    </TableCell>
                    <TableCell>
                      <Input
                        type="number"
                        min="0"
                        aria-label="Property market value in INR"
                        value={row.amountINR || ''}
                        onChange={(e) =>
                          updateAnnexureRow('immovableProperties', row.id, {
                            amountINR: parseFloat(e.target.value) || 0,
                          })
                        }
                        placeholder="₹ 0"
                        className="h-9 text-right font-mono"
                      />
                      {scale && (
                        <div className="text-[10px] text-[#6E6E73] text-right mt-0.5 font-mono">
                          ₹ {formatINR(row.amountINR)} ({scale})
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="text-right font-mono font-semibold text-[#1D1D1F]">
                      {currencySymbol} {formatFC(rowConvertedFC[row.id] ?? row.amountFC)}
                    </TableCell>
                    <TableCell className="text-center">
                      <Button
                        type="button"
                        variant="destructive"
                        size="icon"
                        onClick={() =>
                          removeAnnexureRow('immovableProperties', row.id)
                        }
                        title="Delete Row"
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                  <TableRow className="bg-[#FBFBFD]/60 hover:bg-[#FBFBFD]/60">
                    <TableCell colSpan={9} className="pt-0 pb-3">
                      <EntryEvidenceSection
                        compact
                        certificateId={state.certificateId}
                        clientId={state.clientId}
                        annexureKey="immovableProperties"
                        rowId={row.id}
                        rowLabel={row.propertyType || row.address || 'Immovable Property'}
                        reviewDecision={state.reviewDecision}
                      />
                    </TableCell>
                  </TableRow>
                  </React.Fragment>
                );
              })
            )}
          </TableBody>
          {annexures.immovableProperties.length > 0 && (
            <TableFooter>
              <TableRow>
                <TableCell colSpan={6} className="text-xs text-[#6E6E73]">
                  Annexure I Subtotal (raw INR ₹ {formatINR(propSumINR)})
                </TableCell>
                <TableCell className="text-right font-mono text-xs">
                  ₹ {formatINR(summary.summaryLines[0]?.amountINR ?? 0)}
                </TableCell>
                <TableCell className="text-right font-mono text-xs text-[#1D1D1F]">
                  {currencySymbol} {formatFC(summary.summaryLines[0]?.amountFC ?? 0)}
                </TableCell>
                <TableCell />
              </TableRow>
            </TableFooter>
          )}
        </Table>
      </section>

      {/* Annexure II: Liquid Bank Balances */}
      <section id="annexure-2" className="space-y-3 pt-5 border-t border-[#E5E5EA]">
        <div className="flex flex-wrap justify-between items-center gap-2">
          <div className="flex items-center gap-2">
            <h3 className="font-semibold text-sm text-[#1D1D1F]">
              Annexure II: Liquid Bank Balances
            </h3>
            <Badge variant="emerald">Liquid Funds</Badge>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => addAnnexureRow('bankBalances')}
          >
            <Plus className="w-4 h-4" />
            Add Bank Account
          </Button>
        </div>

        <Table className="min-w-[880px]">
          <TableHeader>
            <TableRow>
              <TableHead className="min-w-[165px]">Account Type</TableHead>
              <TableHead className="min-w-[170px]">Bank Name</TableHead>
              <TableHead className="min-w-[150px]">Account / FDR Ref</TableHead>
              <TableHead className="w-24 min-w-[84px] text-right">Share %</TableHead>
              <TableHead className="w-40 text-right">Amount (INR ₹)</TableHead>
              <TableHead className="w-36 text-right">
                Amount ({currencyCode})
              </TableHead>
              <TableHead className="w-12 text-center">Del</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {annexures.bankBalances.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="text-center py-6 text-xs text-[#6E6E73]">
                  No bank balances added yet. Click &quot;Add Bank Account&quot; to add an entry.
                </TableCell>
              </TableRow>
            ) : (
              annexures.bankBalances.map((row) => {
                const scale = describeINRScale(row.amountINR);
                return (
                  <React.Fragment key={row.id}>
                    <TableRow>
                    <TableCell>
                      <Select
                        aria-label="Bank account type"
                        className="h-9 text-xs"
                        value={row.accountType}
                        onChange={(e) =>
                          updateAnnexureRow('bankBalances', row.id, {
                            accountType: e.target.value,
                          })
                        }
                      >
                        <option value="savings_account">Savings Account</option>
                        <option value="fixed_deposit">Fixed Deposit</option>
                        <option value="current_account">Current Account</option>
                      </Select>
                    </TableCell>
                    <TableCell>
                      <Input
                        aria-label="Bank name"
                        value={row.bankName}
                        onChange={(e) =>
                          updateAnnexureRow('bankBalances', row.id, {
                            bankName: e.target.value,
                          })
                        }
                        placeholder="e.g. State Bank of India"
                        className="h-9"
                      />
                    </TableCell>
                    <TableCell>
                      <Input
                        aria-label="Bank account or FDR reference"
                        value={row.accountNumber || ''}
                        onChange={(e) =>
                          updateAnnexureRow('bankBalances', row.id, {
                            accountNumber: e.target.value,
                          })
                        }
                        placeholder="Account / FDR Ref"
                        className="h-9 font-mono"
                      />
                    </TableCell>
                    <TableCell>
                      <Input
                        type="number"
                        min={1}
                        max={100}
                        aria-label="Bank account ownership percentage"
                        placeholder="100"
                        value={row.ownershipPercentage ?? ''}
                        onChange={(e) =>
                          updateAnnexureRow('bankBalances', row.id, {
                            ownershipPercentage: e.target.value === '' ? undefined : Number(e.target.value) || 0,
                          })
                        }
                        className="h-9 text-right font-mono"
                      />
                    </TableCell>
                    <TableCell>
                      <Input
                        type="number"
                        min="0"
                        aria-label="Bank balance amount in INR"
                        value={row.amountINR || ''}
                        onChange={(e) =>
                          updateAnnexureRow('bankBalances', row.id, {
                            amountINR: parseFloat(e.target.value) || 0,
                          })
                        }
                        placeholder="₹ 0"
                        className="h-9 text-right font-mono"
                      />
                      {scale && (
                        <div className="text-[10px] text-[#6E6E73] text-right mt-0.5 font-mono">
                          ₹ {formatINR(row.amountINR)} ({scale})
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="text-right font-mono font-semibold text-[#1D1D1F]">
                      {currencySymbol} {formatFC(rowConvertedFC[row.id] ?? row.amountFC)}
                    </TableCell>
                    <TableCell className="text-center">
                      <Button
                        type="button"
                        variant="destructive"
                        size="icon"
                        onClick={() => removeAnnexureRow('bankBalances', row.id)}
                        title="Delete Row"
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                  <TableRow className="bg-[#FBFBFD]/60 hover:bg-[#FBFBFD]/60">
                    <TableCell colSpan={7} className="pt-0 pb-3">
                      <EntryEvidenceSection
                        compact
                        certificateId={state.certificateId}
                        clientId={state.clientId}
                        annexureKey="bankBalances"
                        rowId={row.id}
                        rowLabel={row.bankName || row.accountNumber || 'Bank Account'}
                        rowMeta={{ accountType: row.accountType }}
                        reviewDecision={state.reviewDecision}
                      />
                    </TableCell>
                  </TableRow>
                  </React.Fragment>
                );
              })
            )}
          </TableBody>
          {annexures.bankBalances.length > 0 && (
            <TableFooter>
              <TableRow>
                <TableCell colSpan={4} className="text-xs text-[#6E6E73]">
                  Annexure II Subtotal (raw INR ₹ {formatINR(bankSumINR)})
                </TableCell>
                <TableCell className="text-right font-mono text-xs">
                  ₹ {formatINR(summary.summaryLines[1]?.amountINR ?? 0)}
                </TableCell>
                <TableCell className="text-right font-mono text-xs text-[#1D1D1F]">
                  {currencySymbol} {formatFC(summary.summaryLines[1]?.amountFC ?? 0)}
                </TableCell>
                <TableCell />
              </TableRow>
            </TableFooter>
          )}
        </Table>
      </section>

      {/* Annexure III: Annual Family Income (R-INC-001) */}
      <section id="annexure-3" className="space-y-3 pt-5 border-t border-[#E5E5EA]">
        <div className="flex flex-wrap justify-between items-center gap-2">
          <div className="flex items-center gap-2">
            <h3 className="font-semibold text-sm text-[#1D1D1F]">
              Annexure III: Annual Income of the Family
            </h3>
            <Badge variant="amber">Segregated P&amp;L (R-INC-001)</Badge>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => addAnnexureRow('annualIncomes')}
          >
            <Plus className="w-4 h-4" />
            Add Income Source
          </Button>
        </div>

        <Table className="min-w-[980px]">
          <TableHeader>
            <TableRow>
              <TableHead>Income Category</TableHead>
              <TableHead>Earned By / Description</TableHead>
              <TableHead className="w-40 text-right">Annual Amount (INR ₹)</TableHead>
              <TableHead className="w-36 text-right">
                Annual ({currencyCode})
              </TableHead>
              <TableHead className="w-12 text-center">Del</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {annexures.annualIncomes.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="text-center py-6 text-xs text-[#6E6E73]">
                  No annual income rows added. Recurring income is excluded from Net Worth.
                </TableCell>
              </TableRow>
            ) : (
              annexures.annualIncomes.map((row) => (
                <React.Fragment key={row.id}>
                <TableRow>
                  <TableCell className="space-y-1">
                    <Select
                      aria-label="Annual income category"
                      className="h-9 text-xs"
                      value={row.category}
                      onChange={(e) =>
                        updateAnnexureRow('annualIncomes', row.id, {
                          category: e.target.value,
                        })
                      }
                    >
                      <option value="gross_total_income">Gross Total Income</option>
                      <option value="salary_income">Salary Income</option>
                      <option value="rental_income">Rental Income</option>
                      <option value="agricultural_income">Agricultural Income</option>
                      <option value="business_profession_income">Business / Profession</option>
                      <option value="others">Other Income (Specify)</option>
                    </Select>
                    {row.category === 'others' && (
                      <Input
                        aria-label="Other annual income source description"
                        value={row.description || ''}
                        onChange={(e) =>
                          updateAnnexureRow('annualIncomes', row.id, {
                            description: e.target.value,
                          })
                        }
                        placeholder="Specify income source"
                        className="h-8 text-xs"
                      />
                    )}
                  </TableCell>
                  <TableCell>
                    <Input
                      aria-label="Annual income earned by"
                      value={row.earnedBy || ''}
                      onChange={(e) =>
                        updateAnnexureRow('annualIncomes', row.id, {
                          earnedBy: e.target.value,
                        })
                      }
                      placeholder="e.g. Father (ITR AY 2026-27)"
                      className="h-9"
                    />
                  </TableCell>
                  <TableCell>
                    <Input
                      type="number"
                      min="0"
                      aria-label="Annual income amount in INR"
                      value={row.amountINR || ''}
                      onChange={(e) =>
                        updateAnnexureRow('annualIncomes', row.id, {
                          amountINR: parseFloat(e.target.value) || 0,
                        })
                      }
                      placeholder="₹ 0"
                      className="h-9 text-right font-mono"
                    />
                  </TableCell>
                  <TableCell className="text-right font-mono font-semibold text-[#1D1D1F]">
                    {currencySymbol} {formatFC(rowConvertedFC[row.id] ?? row.amountFC)}
                  </TableCell>
                  <TableCell className="text-center">
                    <Button
                      type="button"
                      variant="destructive"
                      size="icon"
                      onClick={() => removeAnnexureRow('annualIncomes', row.id)}
                      title="Delete Row"
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </TableCell>
                </TableRow>
                <TableRow className="bg-[#FBFBFD]/60 hover:bg-[#FBFBFD]/60">
                  <TableCell colSpan={5} className="pt-0 pb-3">
                    <EntryEvidenceSection
                      compact
                      certificateId={state.certificateId}
                      clientId={state.clientId}
                      annexureKey="annualIncomes"
                      rowId={row.id}
                      rowLabel={row.earnedBy || row.description || row.category || 'Annual Income'}
                      rowMeta={{ category: row.category }}
                      reviewDecision={state.reviewDecision}
                    />
                  </TableCell>
                </TableRow>
                </React.Fragment>
              ))
            )}
          </TableBody>
          {annexures.annualIncomes.length > 0 && (
            <TableFooter>
              <TableRow>
                <TableCell colSpan={2} className="text-xs text-[#6E6E73]">
                  Annexure III Subtotal (Excluded from Net Worth)
                </TableCell>
                <TableCell className="text-right font-mono text-xs">
                  ₹ {formatINR(incSumINR)}
                </TableCell>
                <TableCell className="text-right font-mono text-xs">
                  {currencySymbol} {formatFC(summary.annualIncomeFC)}
                </TableCell>
                <TableCell />
              </TableRow>
            </TableFooter>
          )}
        </Table>
      </section>

      {/* Annexure IV: Conditional Education Loan (SR-COND-001 & R-LOAN-001) */}
      {(annexures.educationLoans.length > 0 ||
        (certificateType === 'student_visa' && studentClientDetails.educationLoanAvailed)) && (
        <section id="annexure-4" className="space-y-3 pt-5 border-t border-[#E5E5EA]">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <div className="flex items-center gap-2">
              <h3 className="font-semibold text-sm text-[#1D1D1F]">
                Annexure IV: Sanctioned Education Loan
              </h3>
              <Badge variant="amber">Quarantined [Pending CA Review]</Badge>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => addAnnexureRow('educationLoans')}
            >
              <Plus className="w-4 h-4" />
              Add Loan Facility
            </Button>
          </div>

          <Table className="min-w-[860px]">
            <TableHeader>
              <TableRow>
                <TableHead>Sanctioning Bank</TableHead>
                <TableHead>Sanction / Account No.</TableHead>
                <TableHead>Branch</TableHead>
                <TableHead>Borrower(s)</TableHead>
                <TableHead className="w-40 text-right">Sanctioned Limit (INR ₹)</TableHead>
                <TableHead className="w-36 text-right">Limit ({currencyCode})</TableHead>
                <TableHead className="w-12 text-center">Del</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {annexures.educationLoans.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-6 text-xs text-[#6E6E73]">
                    No sanctioned education loan rows entered.
                  </TableCell>
                </TableRow>
              ) : (
                annexures.educationLoans.map((row) => (
                  <React.Fragment key={row.id}>
                  <TableRow>
                    <TableCell>
                      <Input
                        aria-label="Education loan bank name"
                        value={row.bankName}
                        onChange={(e) =>
                          updateAnnexureRow('educationLoans', row.id, {
                            bankName: e.target.value,
                          })
                        }
                        placeholder="Bank Name"
                        className="h-9"
                      />
                    </TableCell>
                    <TableCell>
                      <Input
                        aria-label="Education loan sanction account number"
                        value={row.accountNumber}
                        onChange={(e) =>
                          updateAnnexureRow('educationLoans', row.id, {
                            accountNumber: e.target.value,
                          })
                        }
                        placeholder="Sanction Ref"
                        className="h-9 font-mono"
                      />
                    </TableCell>
                    <TableCell>
                      <Input
                        aria-label="Education loan bank branch"
                        value={row.branch}
                        onChange={(e) =>
                          updateAnnexureRow('educationLoans', row.id, {
                            branch: e.target.value,
                          })
                        }
                        placeholder="Branch"
                        className="h-9"
                      />
                    </TableCell>
                    <TableCell>
                      <Input
                        aria-label="Education loan held in name of"
                        value={row.loanHeldInNameOf}
                        onChange={(e) =>
                          updateAnnexureRow('educationLoans', row.id, {
                            loanHeldInNameOf: e.target.value,
                          })
                        }
                        placeholder="Borrower Names"
                        className="h-9"
                      />
                    </TableCell>
                    <TableCell>
                      <Input
                        type="number"
                        min="0"
                        aria-label="Education loan sanctioned amount in INR"
                        value={row.amountINR || ''}
                        onChange={(e) =>
                          updateAnnexureRow('educationLoans', row.id, {
                            amountINR: parseFloat(e.target.value) || 0,
                          })
                        }
                        placeholder="₹ 0"
                        className="h-9 text-right font-mono"
                      />
                    </TableCell>
                    <TableCell className="text-right font-mono font-semibold text-[#1D1D1F]">
                      {currencySymbol} {formatFC(rowConvertedFC[row.id] ?? row.amountFC)}
                    </TableCell>
                    <TableCell className="text-center">
                      <Button
                        type="button"
                        variant="destructive"
                        size="icon"
                        onClick={() => removeAnnexureRow('educationLoans', row.id)}
                        title="Delete Row"
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                  <TableRow className="bg-[#FBFBFD]/60 hover:bg-[#FBFBFD]/60">
                    <TableCell colSpan={7} className="pt-0 pb-3">
                      <EntryEvidenceSection
                        compact
                        certificateId={state.certificateId}
                        clientId={state.clientId}
                        annexureKey="educationLoans"
                        rowId={row.id}
                        rowLabel={row.bankName || row.accountNumber || 'Education Loan'}
                        reviewDecision={state.reviewDecision}
                      />
                    </TableCell>
                  </TableRow>
                  </React.Fragment>
                ))
              )}
            </TableBody>
            {annexures.educationLoans.length > 0 && (
              <TableFooter>
                <TableRow>
                  <TableCell colSpan={4} className="text-xs text-[#9A5B00]">
                    Annexure IV Quarantined Total (Never Auto-Added to Net Worth)
                  </TableCell>
                  <TableCell className="text-right font-mono text-xs">
                    ₹ {formatINR(loanSumINR)}
                  </TableCell>
                  <TableCell className="text-right font-mono text-xs">
                    {currencySymbol} {formatFC(summary.loanTotalFC)}
                  </TableCell>
                  <TableCell />
                </TableRow>
              </TableFooter>
            )}
          </Table>
        </section>
      )}

      {/* Annexure V: Family Savings & Investments */}
      <section id="annexure-5" className="space-y-3 pt-5 border-t border-[#E5E5EA]">
        <div className="flex flex-wrap justify-between items-center gap-2">
          <div className="flex items-center gap-2">
            <h3 className="font-semibold text-sm text-[#1D1D1F]">
              Annexure V: Family Savings &amp; Investments
            </h3>
            <Badge variant="emerald">Net Worth Asset</Badge>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => addAnnexureRow('familySavings')}
          >
            <Plus className="w-4 h-4" />
            Add Investment Row
          </Button>
        </div>

        <Table className="min-w-[900px]">
          <TableHeader>
            <TableRow>
              <TableHead className="min-w-[175px]">Asset Category</TableHead>
              <TableHead className="min-w-[260px]">Particulars (Gold / LIC / PF / Shares / Others)</TableHead>
              <TableHead className="w-24 min-w-[84px] text-right">Share %</TableHead>
              <TableHead className="w-40 text-right">Amount (INR ₹)</TableHead>
              <TableHead className="w-36 text-right">Amount ({currencyCode})</TableHead>
              <TableHead className="w-12 text-center">Del</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {annexures.familySavings.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="text-center py-6 text-xs text-[#6E6E73]">
                  No family savings rows added yet. Click &quot;Add Investment Row&quot; to add an entry.
                </TableCell>
              </TableRow>
            ) : (
              annexures.familySavings.map((row) => (
                <React.Fragment key={row.id}>
                <TableRow>
                  <TableCell className="w-44">
                    <Select
                      aria-label="Family savings category"
                      className="h-9 text-xs"
                      value={row.category}
                      onChange={(e) =>
                        updateAnnexureRow('familySavings', row.id, {
                          category: e.target.value,
                        })
                      }
                    >
                      <option value="pf_balance">Provident Fund (PF)</option>
                      <option value="gold">Gold Ornaments</option>
                      <option value="lic_policy">LIC / Insurance Policy</option>
                      <option value="shares">Shares &amp; Equities</option>
                      <option value="others">Other Savings</option>
                    </Select>
                  </TableCell>
                  <TableCell>
                    {row.category === 'gold' ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <Input
                          aria-label="Gold held in name of"
                          value={row.goldHeldInName ?? ''}
                          onChange={(e) => {
                            const held = e.target.value;
                            const qty = row.goldQuantityGrams ?? '';
                            updateAnnexureRow('familySavings', row.id, {
                              goldHeldInName: held,
                              particulars: `Gold — Held in: ${held || '—'} | Qty: ${qty || '—'}`,
                            });
                          }}
                          placeholder={row.particulars || 'Held in name of'}
                          className="h-9 text-xs"
                        />
                        <Input
                          aria-label="Gold quantity in grams"
                          value={row.goldQuantityGrams ?? ''}
                          onChange={(e) => {
                            const qty = e.target.value;
                            const held = row.goldHeldInName ?? '';
                            updateAnnexureRow('familySavings', row.id, {
                              goldQuantityGrams: qty,
                              particulars: `Gold — Held in: ${held || '—'} | Qty: ${qty || '—'}`,
                            });
                          }}
                          placeholder="Qty (e.g. 180 grams)"
                          className="h-9 text-xs"
                        />
                      </div>
                    ) : row.category === 'lic_policy' ? (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <Input
                          aria-label="LIC policy held in name of"
                          value={row.licHeldInName ?? ''}
                          onChange={(e) => {
                            const held = e.target.value;
                            const acc = row.licPolicyNumber ?? '';
                            const ins = row.licInsurerName ?? '';
                            updateAnnexureRow('familySavings', row.id, {
                              licHeldInName: held,
                              particulars: `LIC — Held in: ${held || '—'} | Policy/Acc: ${acc || '—'} | Insurer: ${ins || '—'}`,
                            });
                          }}
                          placeholder={row.particulars || 'Held in name'}
                          className="h-9 text-xs"
                        />
                        <Input
                          aria-label="LIC policy number"
                          value={row.licPolicyNumber ?? ''}
                          onChange={(e) => {
                            const acc = e.target.value;
                            const held = row.licHeldInName ?? '';
                            const ins = row.licInsurerName ?? '';
                            updateAnnexureRow('familySavings', row.id, {
                              licPolicyNumber: acc,
                              particulars: `LIC — Held in: ${held || '—'} | Policy/Acc: ${acc || '—'} | Insurer: ${ins || '—'}`,
                            });
                          }}
                          placeholder="Policy / Acc No."
                          className="h-9 text-xs font-mono"
                        />
                        <Input
                          aria-label="LIC insurer company name"
                          value={row.licInsurerName ?? ''}
                          onChange={(e) => {
                            const ins = e.target.value;
                            const held = row.licHeldInName ?? '';
                            const acc = row.licPolicyNumber ?? '';
                            updateAnnexureRow('familySavings', row.id, {
                              licInsurerName: ins,
                              particulars: `LIC — Held in: ${held || '—'} | Policy/Acc: ${acc || '—'} | Insurer: ${ins || '—'}`,
                            });
                          }}
                          placeholder="Insurer Company"
                          className="h-9 text-xs"
                        />
                      </div>
                    ) : row.category === 'pf_balance' ? (
                      <Input
                        aria-label="PF account number"
                        value={row.pfAccountNumber ?? row.particulars}
                        onChange={(e) =>
                          updateAnnexureRow('familySavings', row.id, {
                            pfAccountNumber: e.target.value,
                            particulars: e.target.value,
                          })
                        }
                        placeholder="PF Account Number (e.g. EPF AP/HYD/00912/44)"
                        className="h-9 text-xs font-mono"
                      />
                    ) : row.category === 'shares' ? (
                      <Input
                        aria-label="Shares and demat holdings reference"
                        value={row.sharesDetails ?? row.particulars}
                        onChange={(e) =>
                          updateAnnexureRow('familySavings', row.id, {
                            sharesDetails: e.target.value,
                            particulars: e.target.value,
                          })
                        }
                        placeholder="Company / Demat Holdings Ref"
                        className="h-9 text-xs"
                      />
                    ) : (
                      <Input
                        aria-label="Other family savings particulars"
                        value={row.particulars}
                        onChange={(e) =>
                          updateAnnexureRow('familySavings', row.id, {
                            particulars: e.target.value,
                          })
                        }
                        placeholder="Specify other savings particulars"
                        className="h-9 text-xs"
                      />
                    )}
                  </TableCell>
                  <TableCell>
                    <Input
                      type="number"
                      min={1}
                      max={100}
                      aria-label="Family savings ownership percentage"
                      placeholder="100"
                      value={row.ownershipPercentage ?? ''}
                      onChange={(e) =>
                        updateAnnexureRow('familySavings', row.id, {
                          ownershipPercentage: e.target.value === '' ? undefined : Number(e.target.value) || 0,
                        })
                      }
                      className="h-9 text-right font-mono"
                    />
                  </TableCell>
                  <TableCell>
                    <Input
                      type="number"
                      min="0"
                      aria-label="Family savings valuation in INR"
                      value={row.amountINR || ''}
                      onChange={(e) =>
                        updateAnnexureRow('familySavings', row.id, {
                          amountINR: parseFloat(e.target.value) || 0,
                        })
                      }
                      placeholder="₹ 0"
                      className="h-9 text-right font-mono"
                    />
                  </TableCell>
                  <TableCell className="text-right font-mono font-semibold text-[#1D1D1F]">
                    {currencySymbol} {formatFC(rowConvertedFC[row.id] ?? row.amountFC)}
                  </TableCell>
                  <TableCell className="text-center">
                    <Button
                      type="button"
                      variant="destructive"
                      size="icon"
                      onClick={() => removeAnnexureRow('familySavings', row.id)}
                      title="Delete Row"
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </TableCell>
                </TableRow>
                <TableRow className="bg-[#FBFBFD]/60 hover:bg-[#FBFBFD]/60">
                  <TableCell colSpan={6} className="pt-0 pb-3">
                    <EntryEvidenceSection
                      compact
                      certificateId={state.certificateId}
                      clientId={state.clientId}
                      annexureKey="familySavings"
                      rowId={row.id}
                      rowLabel={row.particulars || row.category || 'Family Savings'}
                      rowMeta={{ category: row.category }}
                      reviewDecision={state.reviewDecision}
                    />
                  </TableCell>
                </TableRow>
                </React.Fragment>
              ))
            )}
          </TableBody>
          {annexures.familySavings.length > 0 && (
            <TableFooter>
              <TableRow>
                <TableCell colSpan={3} className="text-xs text-[#6E6E73]">
                  Annexure V Subtotal (raw INR ₹ {formatINR(savSumINR)})
                </TableCell>
                <TableCell className="text-right font-mono text-xs">
                  ₹ {formatINR(summary.summaryLines[2]?.amountINR ?? 0)}
                </TableCell>
                <TableCell className="text-right font-mono text-xs text-[#1D1D1F]">
                  {currencySymbol} {formatFC(summary.summaryLines[2]?.amountFC ?? 0)}
                </TableCell>
                <TableCell />
              </TableRow>
            </TableFooter>
          )}
        </Table>
      </section>

      {/* Live Net Worth Totals Ribbon with Dynamic Discrepancy Status (NEVER hardcoded!) */}
      <div
        aria-live="polite"
        className="p-5 rounded-[14px] border border-[#E5E5EA] bg-[#F5F5F7] flex flex-col sm:flex-row sm:items-center justify-between gap-4"
      >
        <div>
          <div className="text-xs font-semibold text-[#6E6E73] uppercase tracking-wider">
            Live Calculated Net Worth (Annexures I + II + V)
          </div>
          <div className="text-2xl font-semibold tracking-tight text-[#1D1D1F] font-mono mt-1">
            ₹ {formatINR(summary.totalAssetsINR)} = {currencySymbol} {formatFC(summary.totalAssetsFC)} {currencyCode}
          </div>
        </div>

        {summary.roundingDiscrepancy.hasDiscrepancy ? (
          <Badge variant="amber" className="py-1.5 px-3">
            <AlertTriangle className="w-3.5 h-3.5" />
            Rounding Delta: {currencySymbol}
            {summary.roundingDiscrepancy.discrepancyDeltaFC.toFixed(2)} {currencyCode}
          </Badge>
        ) : (
          <Badge variant="emerald" className="py-1.5 px-3">
            <Check className="w-3.5 h-3.5" />
            No Numerical Rounding Delta ({currencySymbol}0.00)
          </Badge>
        )}
      </div>
    </div>
  );
};
