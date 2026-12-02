import React, { useEffect, useState } from 'react';
import { Decimal } from 'decimal.js';
import { AlertTriangle, CheckCircle2, Info, RefreshCw } from 'lucide-react';
import { useAuth } from '../../../state/auth-context.tsx';
import { useWizard } from '../../../state/wizard-context.tsx';
import { useWorkspace } from '../../../state/workspace-context.tsx';
import { COUNTRY_CURRENCY_CATALOG } from '../../../domain/rules/certificate-rules.ts';
import { validateExchangeRate } from '../../../domain/calculations/currency-converter.ts';
import { workspaceApi } from '../../../infrastructure/api/client.ts';
import { Input } from '../../../components/ui/input.tsx';
import { Select } from '../../../components/ui/select.tsx';
import { Button } from '../../../components/ui/button.tsx';
import { Badge } from '../../../components/ui/badge.tsx';
import { ConfirmDialog } from '../../../components/ui/confirm-dialog.tsx';

const STANDARD_CODES = ['USD', 'GBP', 'EUR', 'CAD', 'AUD', 'NZD', 'SGD', 'INR'];

function formatRateDecimal(rate: number | string): string {
  try {
    const dec = new Decimal(rate || 0);
    if (!dec.isFinite()) return '0.00';
    return dec.decimalPlaces() > 2 ? dec.toString() : dec.toFixed(2);
  } catch {
    return '0.00';
  }
}

interface PendingFxConfirm {
  title: string;
  description: string;
  apply: () => void;
}

export const CurrencyStep: React.FC = () => {
  const { accessMode } = useAuth();
  const {
    state,
    updateCurrencyDetails,
    updateExchangeRateMeta,
  } = useWizard();
  const { recordExchangeRateHistory, saveActiveCertificateToWorkspace } = useWorkspace();
  const { currencyDetails, exchangeRateMeta, annexures, stepErrors } = state;

  const currencyCode = (currencyDetails.currencyCode || 'USD').toUpperCase();
  const [manualOverrideMode, setManualOverrideMode] = useState<boolean>(
    () => !STANDARD_CODES.includes(currencyCode)
  );

  const [rateDraft, setRateDraft] = useState<string>(() =>
    String(currencyDetails.exchangeRateINR ?? '')
  );
  const [rateInputError, setRateInputError] = useState<string | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<PendingFxConfirm | null>(null);
  const [rateUpdateNotice, setRateUpdateNotice] = useState<string | null>(null);
  const [referenceInfo, setReferenceInfo] = useState<{
    referenceRateINR: string | null;
    liveAvailable: boolean;
    sourceLabel: string;
  }>(() => {
    const match = COUNTRY_CURRENCY_CATALOG.find((c) => c.currencyCode === currencyCode);
    return {
      referenceRateINR: match ? match.indicativeRateINR.toFixed(2) : null,
      liveAvailable: false,
      sourceLabel: match
        ? 'Indicative Offline Catalog (Non-Overwriting)'
        : 'No reference rate configured',
    };
  });

  const existingFinancialRowCount =
    annexures.immovableProperties.length +
    annexures.bankBalances.length +
    annexures.annualIncomes.length +
    annexures.educationLoans.length +
    annexures.familySavings.length;

  useEffect(() => {
    setRateDraft(String(currencyDetails.exchangeRateINR ?? ''));
  }, [currencyDetails.exchangeRateINR]);

  useEffect(() => {
    const fallback = COUNTRY_CURRENCY_CATALOG.find((c) => c.currencyCode === currencyCode);
    if (accessMode !== 'authenticated') {
      setReferenceInfo({
        referenceRateINR: fallback ? fallback.indicativeRateINR.toFixed(2) : null,
        liveAvailable: false,
        sourceLabel: fallback
          ? 'Indicative Offline Catalog (Non-Overwriting)'
          : 'No reference rate configured',
      });
      return;
    }
    let cancelled = false;
    void workspaceApi
      .getReferenceRate(currencyCode)
      .then((res) => {
        if (cancelled) return;
        setReferenceInfo({
          referenceRateINR: res.referenceRateINR,
          liveAvailable: res.liveAvailable,
          sourceLabel:
            res.source ||
            (fallback
              ? 'Indicative Offline Catalog (Non-Overwriting)'
              : 'No reference rate available'),
        });
      })
      .catch(() => {
        if (cancelled) return;
        setReferenceInfo({
          referenceRateINR: fallback ? fallback.indicativeRateINR.toFixed(2) : null,
          liveAvailable: false,
          sourceLabel: fallback
            ? 'Indicative Offline Catalog (Non-Overwriting)'
            : 'No reference rate available',
        });
      });
    return () => {
      cancelled = true;
    };
  }, [currencyCode, accessMode]);

  const commitManualRate = (rawValue: string, nextCode: string = currencyCode) => {
    setRateInputError(null);
    let validDec: Decimal;
    try {
      validDec = validateExchangeRate(rawValue);
    } catch (err) {
      setRateInputError(
        err instanceof Error ? err.message : 'Exchange rate must be a positive finite decimal.'
      );
      return false;
    }

    const numericRate = validDec.toNumber();
    const todayIso = exchangeRateMeta.effectiveDate || new Date().toISOString().split('T')[0];
    const isChanged =
      !new Decimal(currencyDetails.exchangeRateINR || 0).equals(validDec) ||
      nextCode !== currencyCode;

    const performCommit = () => {
      updateCurrencyDetails({
        currencyCode: nextCode,
        exchangeRateINR: numericRate,
      });
      const nextMeta = {
        ...exchangeRateMeta,
        currencyCode: nextCode,
        exchangeRateINR: numericRate,
        effectiveDate: todayIso,
        source: 'Manual Entry',
      };
      updateExchangeRateMeta(nextMeta);
      recordExchangeRateHistory(nextMeta);
      setRateDraft(validDec.toString());
      setRateUpdateNotice(
        `Applied Manual Entry rate: 1 ${nextCode} = ₹${formatRateDecimal(validDec.toString())} (effective ${todayIso}).`
      );
    };

    if (existingFinancialRowCount > 0 && isChanged) {
      setPendingConfirm({
        title: 'Confirm Exchange Rate Change & Recalculation',
        description: `Changing the FX rate from 1 ${currencyCode} = ₹${formatRateDecimal(currencyDetails.exchangeRateINR)} to 1 ${nextCode} = ₹${formatRateDecimal(validDec.toString())} will recalculate ${existingFinancialRowCount} existing financial entr${existingFinancialRowCount === 1 ? 'y' : 'ies'} across Annexures I–V, subtotals, net worth, and discrepancy status using decimal arithmetic.`,
        apply: () => {
          performCommit();
          setPendingConfirm(null);
        },
      });
      return true;
    }

    performCommit();
    return true;
  };

  const handleCatalogCountrySelect = (countryName: string) => {
    const found = COUNTRY_CURRENCY_CATALOG.find((c) => c.country === countryName);
    if (!found) return;

    const applyCountry = (keepExistingManualRate: boolean) => {
      setManualOverrideMode(false);
      const nextRate = keepExistingManualRate
        ? currencyDetails.exchangeRateINR
        : found.indicativeRateINR;
      const nextSource = keepExistingManualRate
        ? 'Manual Entry'
        : 'Indicative Offline Default — Verify Rate';
      updateCurrencyDetails({
        proposedCountryOfVisit: found.country,
        currencyCode: found.currencyCode,
        currencyName: found.currencyName,
        currencySymbol: found.currencySymbol,
        exchangeRateINR: nextRate,
      });
      updateExchangeRateMeta({
        currencyCode: found.currencyCode,
        exchangeRateINR: nextRate,
        source: nextSource,
      });
      setRateDraft(String(nextRate));
    };

    const isManuallyEnteredSameCurrency =
      exchangeRateMeta.source === 'Manual Entry' && found.currencyCode === currencyCode;

    if (isManuallyEnteredSameCurrency) {
      // Never silently overwrite a manually entered rate for the same currency
      updateCurrencyDetails({ proposedCountryOfVisit: found.country });
      return;
    }

    if (existingFinancialRowCount > 0 && found.currencyCode !== currencyCode) {
      setPendingConfirm({
        title: 'Confirm Currency & Exchange Rate Switch',
        description: `Switching currency to ${found.currencyCode} (${found.country}) at indicative rate ₹${found.indicativeRateINR.toFixed(2)} will recalculate ${existingFinancialRowCount} existing financial entries.`,
        apply: () => {
          applyCountry(false);
          setPendingConfirm(null);
        },
      });
      return;
    }

    applyCountry(false);
  };

  const handleCurrencyDropdownChange = (code: string) => {
    if (code === 'CUSTOM') {
      setManualOverrideMode(true);
      return;
    }
    const match = COUNTRY_CURRENCY_CATALOG.find((c) => c.currencyCode === code);
    if (!match) return;

    const applyMatch = () => {
      // Preserve manually entered rate if user keeps same code; otherwise apply catalog default only cleanly
      const keepManual = exchangeRateMeta.source === 'Manual Entry' && code === currencyCode;
      const nextRate = keepManual ? currencyDetails.exchangeRateINR : match.indicativeRateINR;
      updateCurrencyDetails({
        currencyCode: match.currencyCode,
        currencyName: match.currencyName,
        currencySymbol: match.currencySymbol,
        exchangeRateINR: nextRate,
      });
      updateExchangeRateMeta({
        currencyCode: match.currencyCode,
        exchangeRateINR: nextRate,
        source: keepManual ? 'Manual Entry' : 'Indicative Offline Default — Verify Rate',
      });
      setRateDraft(String(nextRate));
    };

    if (existingFinancialRowCount > 0 && code !== currencyCode) {
      setPendingConfirm({
        title: 'Confirm Currency Change & Recalculation',
        description: `Switching currency from ${currencyCode} to ${code} will recalculate ${existingFinancialRowCount} existing financial entries across Annexures I–V.`,
        apply: () => {
          applyMatch();
          setPendingConfirm(null);
        },
      });
      return;
    }
    applyMatch();
  };

  const unappliedPendingRate = (() => {
    try {
      const d = new Decimal(rateDraft.trim() || 0);
      return d.isFinite() && d.gt(0) && !d.equals(new Decimal(currencyDetails.exchangeRateINR || 0));
    } catch {
      return Boolean(rateDraft.trim());
    }
  })();

  const formattedCommittedRate = formatRateDecimal(currencyDetails.exchangeRateINR);

  return (
    <div className="p-6 sm:p-8 space-y-6">
      <div className="border-b border-[#E5E5EA] pb-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-[#1D1D1F]">
            Destination Currency &amp; Exchange Rate Management
          </h2>
          <p className="text-sm text-[#6E6E73] mt-1">
            Enter and confirm manual INR conversion rates using exact decimal precision. Live or indicative reference rates never overwrite manual CA entries.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge
            variant={exchangeRateMeta.source === 'Manual Entry' ? 'emerald' : 'outline'}
          >
            Source: {exchangeRateMeta.source || 'Manual Entry'}
          </Badge>
          <Badge variant="outline" className="font-mono">
            1 {currencyCode} = ₹{formattedCommittedRate}
          </Badge>
        </div>
      </div>

      {/* Quick Country Selector (Offline Catalog) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-[#1D1D1F]" htmlFor="countryPresetSelect">
            Proposed Country Dropdown (Auto-Suggests Currency)
          </label>
          <Select
            id="countryPresetSelect"
            value={
              COUNTRY_CURRENCY_CATALOG.some(
                (c) => c.country === currencyDetails.proposedCountryOfVisit
              )
                ? currencyDetails.proposedCountryOfVisit
                : ''
            }
            onChange={(e) => {
              if (e.target.value) handleCatalogCountrySelect(e.target.value);
            }}
          >
            <option value="">-- Select country to auto-fill currency --</option>
            {COUNTRY_CURRENCY_CATALOG.map((item) => (
              <option key={item.country} value={item.country}>
                {item.country} ({item.currencySymbol} {item.currencyCode})
              </option>
            ))}
          </Select>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-[#1D1D1F]" htmlFor="proposedCountry">
            Proposed Country of Visit *
          </label>
          <Input
            id="proposedCountry"
            value={currencyDetails.proposedCountryOfVisit}
            onChange={(e) =>
              updateCurrencyDetails({ proposedCountryOfVisit: e.target.value })
            }
            placeholder="e.g. United States"
            className={stepErrors['proposedCountryOfVisit'] ? 'border-[#D70015] bg-[#FFECEF]/60' : ''}
          />
          {stepErrors['proposedCountryOfVisit'] && (
            <p className="text-xs text-[#D70015] font-medium">
              {stepErrors['proposedCountryOfVisit']}
            </p>
          )}
        </div>
      </div>

      {/* Currency Selection + Manual Exchange Rate Entry */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-[#1D1D1F]">
            Currency Configuration &amp; Manual FX Rate Entry
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setManualOverrideMode((v) => !v)}
          >
            {manualOverrideMode
              ? 'Use Currency Dropdown'
              : 'Manual Currency Override'}
          </Button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#1D1D1F]" htmlFor="currencyCode">
              {manualOverrideMode ? 'Custom ISO Code (3 Letters) *' : 'Destination Currency *'}
            </label>
            {manualOverrideMode ? (
              <Input
                id="currencyCode"
                maxLength={3}
                value={currencyDetails.currencyCode}
                onChange={(e) =>
                  updateCurrencyDetails({
                    currencyCode: e.target.value.toUpperCase(),
                  })
                }
                placeholder="e.g. AED, JPY, CHF"
                className={`font-mono uppercase ${
                  stepErrors['currencyCode'] ? 'border-[#D70015] bg-[#FFECEF]/60' : ''
                }`}
              />
            ) : (
              <Select
                id="currencyCode"
                value={
                  STANDARD_CODES.includes(currencyCode) ? currencyCode : 'CUSTOM'
                }
                onChange={(e) => handleCurrencyDropdownChange(e.target.value)}
              >
                <option value="USD">USD — US Dollar ($)</option>
                <option value="GBP">GBP — British Pound (£)</option>
                <option value="EUR">EUR — Euro (€)</option>
                <option value="CAD">CAD — Canadian Dollar (C$)</option>
                <option value="AUD">AUD — Australian Dollar (A$)</option>
                <option value="NZD">NZD — New Zealand Dollar (NZ$)</option>
                <option value="SGD">SGD — Singapore Dollar (S$)</option>
                <option value="INR">INR — Indian Rupee (₹)</option>
                <option value="CUSTOM">Custom / Manual Override...</option>
              </Select>
            )}
            {stepErrors['currencyCode'] && (
              <p className="text-xs text-[#D70015] font-medium">
                {stepErrors['currencyCode']}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#1D1D1F]" htmlFor="currencyName">
              Currency Name *
            </label>
            <Input
              id="currencyName"
              value={currencyDetails.currencyName}
              onChange={(e) => updateCurrencyDetails({ currencyName: e.target.value })}
              placeholder="e.g. US Dollar"
              className={stepErrors['currencyName'] ? 'border-[#D70015] bg-[#FFECEF]/60' : ''}
            />
            {stepErrors['currencyName'] && (
              <p className="text-xs text-[#D70015] font-medium">{stepErrors['currencyName']}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#1D1D1F]" htmlFor="currencySymbol">
              Symbol *
            </label>
            <Input
              id="currencySymbol"
              value={currencyDetails.currencySymbol}
              onChange={(e) => updateCurrencyDetails({ currencySymbol: e.target.value })}
              placeholder="$"
              className={`font-mono ${stepErrors['currencySymbol'] ? 'border-[#D70015] bg-[#FFECEF]/60' : ''}`}
            />
            {stepErrors['currencySymbol'] && (
              <p className="text-xs text-[#D70015] font-medium">{stepErrors['currencySymbol']}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#1D1D1F]" htmlFor="exchangeRateINR">
              Manual Rate (INR per 1 {currencyCode}) *
            </label>
            <div className="relative flex flex-col sm:flex-row sm:items-center gap-2">
              <div className="relative flex-1 flex items-center">
                <span className="absolute left-3 text-[#6E6E73] font-semibold text-sm pointer-events-none">
                  ₹
                </span>
                <Input
                  id="exchangeRateINR"
                  type="text"
                  inputMode="decimal"
                  value={rateDraft}
                  onChange={(e) => {
                    const raw = e.target.value;
                    setRateDraft(raw);
                    setRateInputError(null);
                    setRateUpdateNotice(null);
                    if (existingFinancialRowCount === 0) {
                      try {
                        const dec = validateExchangeRate(raw);
                        updateCurrencyDetails({ exchangeRateINR: dec.toNumber() });
                        updateExchangeRateMeta({
                          currencyCode,
                          exchangeRateINR: dec.toNumber(),
                          source: 'Manual Entry',
                        });
                      } catch (err) {
                        if (raw.trim() !== '') {
                          setRateInputError(
                            err instanceof Error ? err.message : 'Invalid decimal rate.'
                          );
                        }
                      }
                    }
                  }}
                  placeholder="e.g. 108.45"
                  className={`pl-7 font-mono ${
                    rateInputError || stepErrors['exchangeRateINR']
                      ? 'border-[#D70015] bg-[#FFECEF]/60'
                      : ''
                  }`}
                />
              </div>
              <Button
                type="button"
                variant={unappliedPendingRate ? 'accent' : 'outline'}
                size="sm"
                onClick={() => commitManualRate(rateDraft)}
              >
                Apply Rate
              </Button>
            </div>
            {(rateInputError || stepErrors['exchangeRateINR']) && (
              <p className="text-xs text-[#D70015] font-medium">
                {rateInputError || stepErrors['exchangeRateINR']}
              </p>
            )}
          </div>
        </div>
      </div>

      {unappliedPendingRate && existingFinancialRowCount > 0 && (
        <div
          role="status"
          className="p-3.5 rounded-[14px] border border-[#F2DCB1] bg-[#FFF6E5] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#9A5B00]"
        >
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#9A5B00]" />
            <span>
              You entered a new rate (<strong className="font-mono">₹{rateDraft}</strong>) while{' '}
              <strong>{existingFinancialRowCount}</strong> financial row(s) already exist. Click{' '}
              <strong>Apply Rate</strong> to confirm recalculation, or revert to{' '}
              <strong className="font-mono">₹{formattedCommittedRate}</strong>.
            </span>
          </div>
          <div className="flex gap-2 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setRateDraft(String(currencyDetails.exchangeRateINR));
                setRateInputError(null);
              }}
            >
              Revert
            </Button>
            <Button type="button" variant="accent" size="sm" onClick={() => commitManualRate(rateDraft)}>
              Confirm Rate Change
            </Button>
          </div>
        </div>
      )}

      {rateUpdateNotice && (
        <div
          role="status"
          className="p-3 rounded-[14px] border border-[#C6EBD0] bg-[#EAF7ED] text-xs text-[#1E7E34] flex items-center gap-2 font-medium"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{rateUpdateNotice}</span>
        </div>
      )}

      {/* Optional Separate Reference Rate (Never Overwrites Manual Rate) */}
      <div className="p-4 rounded-[14px] border border-[#E5E5EA] bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-0.5 text-xs">
          <div className="font-semibold text-[#1D1D1F] flex items-center gap-2">
            <span>Reference Rate Check ({currencyCode})</span>
            <Badge variant="outline">
              {referenceInfo.liveAvailable ? 'Live Feed' : 'Offline Reference'}
            </Badge>
          </div>
          <p className="text-[#6E6E73]">
            {referenceInfo.referenceRateINR
              ? `Reference: 1 ${currencyCode} = ₹${referenceInfo.referenceRateINR} INR (${referenceInfo.sourceLabel}). Displayed for comparison only; never overwrites manual entries.`
              : `No live or catalog reference available for ${currencyCode}. Enter manual rate above.`}
          </p>
        </div>
        {referenceInfo.referenceRateINR && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => commitManualRate(referenceInfo.referenceRateINR as string)}
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Use Reference Rate (₹{referenceInfo.referenceRateINR})
          </Button>
        )}
      </div>

      {/* Exchange Rate Provenance Metadata */}
      <div className="p-5 rounded-[14px] border border-[#E5E5EA] bg-[#F5F5F7] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-[#1D1D1F]">
              Exchange Rate Audit Metadata
            </h3>
            <p className="text-xs text-[#6E6E73]">
              Selected rate, source (&ldquo;Manual Entry&rdquo; when entered manually), and effective date persist in certificate snapshots &amp; audit logs.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              recordExchangeRateHistory(exchangeRateMeta);
              saveActiveCertificateToWorkspace();
              setRateUpdateNotice('Exchange rate metadata saved to snapshot & audit trail.');
            }}
          >
            Save &amp; Log Rate to Audit Trail
          </Button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#1D1D1F]" htmlFor="fxEffectiveDate">
              Effective Date
            </label>
            <Input
              id="fxEffectiveDate"
              type="date"
              value={exchangeRateMeta.effectiveDate}
              onChange={(e) =>
                updateExchangeRateMeta({ effectiveDate: e.target.value })
              }
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#1D1D1F]" htmlFor="fxSource">
              Rate Source Label
            </label>
            <Input
              id="fxSource"
              value={exchangeRateMeta.source}
              onChange={(e) => updateExchangeRateMeta({ source: e.target.value })}
              placeholder="Manual Entry"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#1D1D1F]" htmlFor="fxOverrideReason">
              Manual Override / Bank Rate Note (Optional)
            </label>
            <Input
              id="fxOverrideReason"
              value={exchangeRateMeta.manualOverrideReason || ''}
              onChange={(e) =>
                updateExchangeRateMeta({ manualOverrideReason: e.target.value })
              }
              placeholder="e.g. RBI Reference Rate / SBI TT Buying"
            />
          </div>
        </div>
      </div>

      {/* Conversion Basis Banner */}
      <div className="p-4 rounded-[14px] border border-[#0071E3]/20 bg-[#0071E3]/[0.05] flex items-center gap-3">
        <Info className="w-5 h-5 text-[#0071E3] shrink-0" />
        <div>
          <div className="text-sm font-semibold text-[#1D1D1F] font-mono">
            1 {currencyCode} = ₹ {formattedCommittedRate} INR ({exchangeRateMeta.source || 'Manual Entry'} • Effective {exchangeRateMeta.effectiveDate})
          </div>
          <p className="text-xs text-[#6E6E73]">
            Frontend calculations use <code className="font-mono">decimal.js</code> and server persistence recalculates via Python <code className="font-mono">Decimal</code> from the stored rate.
          </p>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(pendingConfirm)}
        title={pendingConfirm?.title || 'Confirm Exchange Rate Change'}
        description={pendingConfirm?.description || ''}
        confirmLabel="Confirm & Recalculate"
        cancelLabel="Cancel"
        variant="default"
        onConfirm={() => pendingConfirm?.apply()}
        onCancel={() => {
          setRateDraft(String(currencyDetails.exchangeRateINR));
          setPendingConfirm(null);
        }}
      />
    </div>
  );
};
