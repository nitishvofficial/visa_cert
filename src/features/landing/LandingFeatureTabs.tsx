/**
 * VisaCert Studio — Interactive Certificate Format Feature Tabs
 * Demonstrates Student Visa, Tourist Visa, and Net Worth Certificate workflows using
 * actual certificate builders and decimal.js calculations.
 */

import React, { useMemo, useState } from 'react';
import { Check, FileText, Globe, GraduationCap, Landmark } from 'lucide-react';
import { Badge } from '../../components/ui/badge.tsx';
import { buildCertificateContent } from '../../domain/templates/certificate-builders.ts';
import { formatFC, formatINR } from '../../domain/rules/certificate-rules.ts';
import { buildShowcaseModel } from './preview-data.ts';

type FormatTabKey = 'student_visa' | 'tourist_visa' | 'net_worth';

interface FormatTabConfig {
  id: FormatTabKey;
  label: string;
  tag: string;
  icon: React.FC<{ className?: string }>;
  heading: string;
  summary: string;
  bullets: string[];
}

const FORMAT_TABS: FormatTabConfig[] = [
  {
    id: 'student_visa',
    label: 'Student Visa',
    tag: 'Financial Capacity',
    icon: GraduationCap,
    heading: 'Student Visa — Certificate of Financial Capacity',
    summary:
      'Built for individual applicants with sponsor relationship framing (S/o, D/o, W/o), INR and destination currency totals, and strict separation of annual family income and sanctioned education loans.',
    bullets: [
      'Supports US F-1 / Form I-20, Canada IRCC, UKVI Student, and Australia Subclass 500 formatting',
      'Keeps Annexure III annual income outside Liquid / Net Worth totals',
      'Quarantines Annexure IV sanctioned education loans in a dedicated disclosure table',
      'Draft PDF preview works without UDIN; final export requires CA approval + 18-character UDIN',
    ],
  },
  {
    id: 'tourist_visa',
    label: 'Tourist Visa',
    tag: 'Visitor & Invitee',
    icon: Globe,
    heading: 'Tourist / Visitor Visa — Inviter & Multi-Applicant Statement',
    summary:
      'Captures multiple co-travelling family invitees in a passport schedule alongside the foreign host inviter’s employment or university status, automatic pronoun resolution, and return-intent wording.',
    bullets: [
      'Multi-applicant invitee table (Name, Relationship to Inviter, Passport No.)',
      'Employed or Student foreign host inviter block with dynamic his/her resolution',
      'Integrated Part 2 Financial Data Questionnaire for visitor visa submissions',
      'Links verifiable Annexures I–V and supporting PDF records scoped per certificate',
    ],
  },
  {
    id: 'net_worth',
    label: 'Net Worth Certificate',
    tag: 'Sources of Funds',
    icon: Landmark,
    heading: 'Net Worth Certificate — Consolidated Assets & Statutory Notes',
    summary:
      'Aggregates immovable property, bank deposits, and family savings with ownership-percentage proration, rounding reconciliation checks, Indian/International amount wording, and Statutory Notes 1–4.',
    bullets: [
      'Ownership-adjusted asset aggregation across Annexures I, II, and V via decimal.js',
      'Automated INR and foreign currency totals plus Indian Lakhs/Crores & International Million wording',
      'Rounding & discrepancy engine flags FX mismatches before CA review sign-off',
      'Exported with crisp CA firm letterhead, UDIN field, and Draft/Final watermark discipline',
    ],
  },
];

export const LandingFeatureTabs: React.FC = () => {
  const [activeTab, setActiveTab] = useState<FormatTabKey>('student_visa');

  const studentModel = useMemo(() => buildShowcaseModel('student_visa'), []);
  const touristModel = useMemo(() => buildShowcaseModel('tourist_visa'), []);

  const currentTab = FORMAT_TABS.find((t) => t.id === activeTab) || FORMAT_TABS[0];

  const activeShowcase = activeTab === 'student_visa' ? studentModel : touristModel;
  const builtContent = useMemo(
    () => buildCertificateContent(activeShowcase.renderContext),
    [activeShowcase.renderContext]
  );

  return (
    <div className="space-y-8">
      {/* Apple-Style Segmented Control */}
      <div className="flex justify-center">
        <div
          role="tablist"
          aria-label="Certificate format workflows"
          className="inline-flex flex-wrap justify-center gap-1 rounded-[14px] border border-[#E5E5EA] bg-[#F5F5F7] p-1"
        >
          {FORMAT_TABS.map((tab) => {
            const Icon = tab.icon;
            const isSelected = tab.id === activeTab;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-[10px] text-xs sm:text-sm font-medium transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-white text-[#1D1D1F] shadow-[0_1px_3px_rgba(0,0,0,0.08)]'
                    : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${isSelected ? 'text-[#0071E3]' : 'text-[#6E6E73]'}`} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Animated Tab Panel */}
      <div
        key={activeTab}
        role="tabpanel"
        className="landing-tab-panel rounded-[18px] border border-[#E5E5EA] bg-white shadow-[0_2px_10px_rgba(0,0,0,0.03)] overflow-hidden"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12">
          {/* Left Editorial Description */}
          <div className="lg:col-span-5 p-6 sm:p-8 lg:p-10 border-b lg:border-b-0 lg:border-r border-[#E5E5EA] flex flex-col justify-between gap-6 bg-[#F5F5F7]/50">
            <div className="space-y-4">
              <Badge variant="blue">{currentTab.tag}</Badge>
              <h3 className="text-xl font-semibold tracking-tight text-[#1D1D1F]">
                {currentTab.heading}
              </h3>
              <p className="text-sm text-[#6E6E73] leading-relaxed">
                {currentTab.summary}
              </p>
              <ul className="space-y-3 pt-2">
                {currentTab.bullets.map((item) => (
                  <li key={item} className="flex items-start gap-2.5 text-xs sm:text-sm text-[#1D1D1F]">
                    <span className="mt-0.5 w-5 h-5 rounded-full bg-[#0071E3]/10 text-[#0071E3] flex items-center justify-center shrink-0">
                      <Check className="w-3 h-3" />
                    </span>
                    <span className="leading-relaxed">{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="pt-4 border-t border-[#E5E5EA] flex items-center justify-between text-xs text-[#6E6E73]">
              <span>Generated from template builder</span>
              <span className="font-mono text-[#1D1D1F] font-medium">
                {activeShowcase.draft.currencyDetails.displayFormula}
              </span>
            </div>
          </div>

          {/* Right Live Structured Preview Card */}
          <div className="lg:col-span-7 p-6 sm:p-8 lg:p-10 bg-white flex flex-col justify-center">
            {activeTab === 'student_visa' && (
              <div className="rounded-[16px] border border-[#E5E5EA] bg-[#F5F5F7] p-5 sm:p-6 space-y-4">
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E5E5EA]">
                  <div className="flex items-center gap-2">
                    <FileText className="w-4 h-4 text-[#1D1D1F]" />
                    <span className="text-xs font-semibold uppercase tracking-wider text-[#1D1D1F]">
                      {builtContent.documentTitle}
                    </span>
                  </div>
                  <Badge variant="amber">Draft Mode Preview</Badge>
                </div>

                <div className="p-4 rounded-[12px] bg-white border border-[#E5E5EA] font-serif text-xs text-[#1D1D1F] space-y-2.5 leading-relaxed">
                  <p className="font-bold text-center text-[#1D1D1F]">
                    {studentModel.draft.caDetails.firmName.toUpperCase()}
                  </p>
                  <p className="text-justify">{builtContent.introParagraphs[0]}</p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs tabular-nums">
                  <div className="p-3.5 rounded-[12px] bg-white border border-[#E5E5EA]">
                    <div className="text-[11px] font-medium text-[#6E6E73]">
                      Total Funds (I+II+V)
                    </div>
                    <div className="text-sm font-semibold text-[#1D1D1F] mt-1 font-mono">
                      ₹ {formatINR(studentModel.report.summary.totalAssetsINR)}
                    </div>
                    <div className="text-[11px] text-[#0071E3] font-mono">
                      $ {formatFC(studentModel.report.summary.totalAssetsFC)} USD
                    </div>
                  </div>
                  <div className="p-3.5 rounded-[12px] bg-white border border-[#E5E5EA]">
                    <div className="text-[11px] font-medium text-[#6E6E73]">
                      Annual Income (III)
                    </div>
                    <div className="text-sm font-semibold text-[#1D1D1F] mt-1 font-mono">
                      ₹ {formatINR(studentModel.report.summary.annualIncomeINR)}
                    </div>
                    <div className="text-[11px] text-[#6E6E73]">Excluded from Net Worth</div>
                  </div>
                  <div className="p-3.5 rounded-[12px] bg-white border border-[#E5E5EA]">
                    <div className="text-[11px] font-medium text-[#6E6E73]">
                      Education Loan (IV)
                    </div>
                    <div className="text-sm font-semibold text-[#9A5B00] mt-1 font-mono">
                      ₹ {formatINR(studentModel.report.summary.loanTotalINR)}
                    </div>
                    <div className="text-[11px] text-[#6E6E73]">Quarantined Table</div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'tourist_visa' && (
              <div className="rounded-[16px] border border-[#E5E5EA] bg-[#F5F5F7] p-5 sm:p-6 space-y-4">
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E5E5EA]">
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wider text-[#1D1D1F]">
                      Part 1 — Inviter &amp; Multi-Applicant Passport Schedule
                    </div>
                    <div className="text-[11px] text-[#6E6E73]">
                      Host Inviter: {touristModel.draft.touristClientDetails.inviterName} (Employed — London, UK)
                    </div>
                  </div>
                  <Badge variant="blue">2 Applicants</Badge>
                </div>

                <div className="rounded-[12px] border border-[#E5E5EA] bg-white overflow-x-auto">
                  <table className="w-full min-w-[440px] text-xs">
                    <thead className="bg-[#F5F5F7] border-b border-[#E5E5EA] text-[#6E6E73]">
                      <tr>
                        <th className="px-3.5 py-2 text-left font-semibold">Applicant Name</th>
                        <th className="px-3.5 py-2 text-left font-semibold">Relationship</th>
                        <th className="px-3.5 py-2 text-left font-semibold">Passport No.</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E5EA]/70">
                      {(builtContent.applicantsTable || []).map((row) => (
                        <tr key={row.passportNumber}>
                          <td className="px-3.5 py-2.5 font-medium text-[#1D1D1F]">{row.fullName}</td>
                          <td className="px-3.5 py-2.5 text-[#6E6E73]">{row.relationshipToInviter}</td>
                          <td className="px-3.5 py-2.5 font-mono text-[#1D1D1F]">{row.passportNumber}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="p-3.5 rounded-[12px] bg-white border border-[#E5E5EA] text-xs text-[#1D1D1F] font-serif leading-relaxed">
                  <div className="font-sans text-[10px] font-semibold uppercase tracking-wider text-[#0071E3] mb-1">
                    {builtContent.secondaryHeading}
                  </div>
                  <p>{builtContent.introParagraphs[0]}</p>
                </div>
              </div>
            )}

            {activeTab === 'net_worth' && (
              <div className="rounded-[16px] border border-[#E5E5EA] bg-[#F5F5F7] p-5 sm:p-6 space-y-4">
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E5E5EA]">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[#1D1D1F]">
                    Consolidated Summary of Sources of Funds &amp; Net Worth
                  </span>
                  <Badge variant="default">GBP (£ 108.20 / GBP)</Badge>
                </div>

                <div className="rounded-[12px] border border-[#E5E5EA] bg-white overflow-x-auto text-xs tabular-nums">
                  <table className="w-full min-w-[460px]">
                    <thead className="bg-[#F5F5F7] border-b border-[#E5E5EA] text-[#6E6E73]">
                      <tr>
                        <th className="px-3.5 py-2 text-left font-semibold">Particulars</th>
                        <th className="px-3.5 py-2 text-right font-semibold">Amount (INR)</th>
                        <th className="px-3.5 py-2 text-right font-semibold">Equivalent (GBP)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E5EA]/70">
                      <tr>
                        <td className="px-3.5 py-2.5 font-medium text-[#1D1D1F]">A. Immovable Properties (Annexure I)</td>
                        <td className="px-3.5 py-2.5 text-right font-mono">
                          ₹ {formatINR(touristModel.report.perAnnexure.immovableProperties.effectiveINR)}
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-mono">
                          £ {formatFC(touristModel.report.perAnnexure.immovableProperties.convertedFC)}
                        </td>
                      </tr>
                      <tr>
                        <td className="px-3.5 py-2.5 font-medium text-[#1D1D1F]">B. Bank Balances &amp; FDs (Annexure II)</td>
                        <td className="px-3.5 py-2.5 text-right font-mono">
                          ₹ {formatINR(touristModel.report.perAnnexure.bankBalances.effectiveINR)}
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-mono">
                          £ {formatFC(touristModel.report.perAnnexure.bankBalances.convertedFC)}
                        </td>
                      </tr>
                      <tr>
                        <td className="px-3.5 py-2.5 font-medium text-[#1D1D1F]">C. Family Savings &amp; Shares (Annexure V)</td>
                        <td className="px-3.5 py-2.5 text-right font-mono">
                          ₹ {formatINR(touristModel.report.perAnnexure.familySavings.effectiveINR)}
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-mono">
                          £ {formatFC(touristModel.report.perAnnexure.familySavings.convertedFC)}
                        </td>
                      </tr>
                      <tr className="bg-[#0071E3]/[0.06] font-semibold">
                        <td className="px-3.5 py-2.5 text-[#1D1D1F]">Total Certified Net Worth (A + B + C)</td>
                        <td className="px-3.5 py-2.5 text-right font-mono text-[#1D1D1F]">
                          ₹ {formatINR(touristModel.report.summary.totalAssetsINR)}
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-mono text-[#0071E3]">
                          £ {formatFC(touristModel.report.summary.totalAssetsFC)}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                <div className="p-3.5 rounded-[12px] bg-white border border-[#E5E5EA] text-[11px] text-[#6E6E73] space-y-1">
                  <div className="font-semibold text-[#1D1D1F]">Included Statutory Notes:</div>
                  <p className="font-serif">{builtContent.notes[0]}</p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
