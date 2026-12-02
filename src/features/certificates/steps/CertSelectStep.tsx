import React from 'react';
import { Check, Globe, GraduationCap, ShieldCheck } from 'lucide-react';
import { useWizard } from '../../../state/wizard-context.tsx';
import { Badge } from '../../../components/ui/badge.tsx';

export const CertSelectStep: React.FC = () => {
  const { state, setCertificateType } = useWizard();
  const { certificateType } = state;

  return (
    <div className="p-6 sm:p-8 space-y-6">
      <div className="border-b border-[#E5E5EA] pb-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-[#1D1D1F]">
            Select Statutory Certificate Format
          </h2>
          <p className="text-xs sm:text-sm text-[#6E6E73] mt-1">
            Choose the certificate template required for the applicant&apos;s visa submission.
          </p>
        </div>
        <Badge variant="default">ICAI Template Standard</Badge>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Student Visa Card */}
        <button
          type="button"
          onClick={() => setCertificateType('student_visa')}
          role="radio"
          aria-checked={certificateType === 'student_visa'}
          className={`text-left rounded-[16px] p-6 transition-all border flex flex-col justify-between cursor-pointer ${
            certificateType === 'student_visa'
              ? 'border-[#0071E3] bg-[#0071E3]/[0.03] ring-2 ring-[#0071E3]/15 shadow-xs'
              : 'border-[#E5E5EA] bg-white hover:border-[#C7C7CC]'
          }`}
        >
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div
                  className={`w-10 h-10 rounded-[12px] flex items-center justify-center transition-colors ${
                    certificateType === 'student_visa'
                      ? 'bg-[#0071E3] text-white'
                      : 'bg-[#F5F5F7] text-[#1D1D1F] border border-[#E5E5EA]'
                  }`}
                >
                  <GraduationCap className="w-5 h-5" />
                </div>
                <div>
                  <div className="font-semibold text-base text-[#1D1D1F]">
                    Student Visa
                  </div>
                  <div className="text-[11px] font-semibold text-[#0071E3] uppercase tracking-wide">
                    Certificate of Financial Capacity
                  </div>
                </div>
              </div>
              <div
                className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                  certificateType === 'student_visa'
                    ? 'border-[#0071E3] bg-[#0071E3]'
                    : 'border-[#D1D1D6] bg-white'
                }`}
              >
                {certificateType === 'student_visa' && (
                  <div className="w-2 h-2 rounded-full bg-white" />
                )}
              </div>
            </div>

            <p className="text-xs text-[#6E6E73] leading-relaxed">
              Certifies a student applicant&apos;s family financial capacity to fund international university tuition and living expenses.
            </p>

            <div className="flex flex-wrap gap-1.5">
              <Badge variant="outline">US Form I-20 / F-1</Badge>
              <Badge variant="outline">Canada IRCC</Badge>
              <Badge variant="outline">UKVI Student</Badge>
              <Badge variant="outline">Australia Subclass 500</Badge>
            </div>

            <ul className="pt-3 border-t border-[#E5E5EA] text-xs text-[#1D1D1F] space-y-1.5">
              <li className="flex items-center gap-2">
                <Check className="w-4 h-4 text-[#1E7E34] shrink-0" />
                <span>
                  <strong>Annexures I, II &amp; V:</strong> Property, Bank Balances &amp; Family Savings
                </span>
              </li>
              <li className="flex items-center gap-2">
                <Check className="w-4 h-4 text-[#1E7E34] shrink-0" />
                <span>
                  <strong>Annexure III:</strong> Annual Family Income (Excluded from Net Worth)
                </span>
              </li>
              <li className="flex items-center gap-2">
                <Check className="w-4 h-4 text-[#1E7E34] shrink-0" />
                <span>
                  <strong>Annexure IV:</strong> Conditional Sanctioned Education Loan (Quarantined)
                </span>
              </li>
            </ul>
          </div>
        </button>

        {/* Tourist Visa Card */}
        <button
          type="button"
          onClick={() => setCertificateType('tourist_visa')}
          role="radio"
          aria-checked={certificateType === 'tourist_visa'}
          className={`text-left rounded-[16px] p-6 transition-all border flex flex-col justify-between cursor-pointer ${
            certificateType === 'tourist_visa'
              ? 'border-[#0071E3] bg-[#0071E3]/[0.03] ring-2 ring-[#0071E3]/15 shadow-xs'
              : 'border-[#E5E5EA] bg-white hover:border-[#C7C7CC]'
          }`}
        >
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div
                  className={`w-10 h-10 rounded-[12px] flex items-center justify-center transition-colors ${
                    certificateType === 'tourist_visa'
                      ? 'bg-[#0071E3] text-white'
                      : 'bg-[#F5F5F7] text-[#1D1D1F] border border-[#E5E5EA]'
                  }`}
                >
                  <Globe className="w-5 h-5" />
                </div>
                <div>
                  <div className="font-semibold text-base text-[#1D1D1F]">
                    Tourist / Visitor Visa
                  </div>
                  <div className="text-[11px] font-semibold text-[#0071E3] uppercase tracking-wide">
                    Net Worth Certificate
                  </div>
                </div>
              </div>
              <div
                className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                  certificateType === 'tourist_visa'
                    ? 'border-[#0071E3] bg-[#0071E3]'
                    : 'border-[#D1D1D6] bg-white'
                }`}
              >
                {certificateType === 'tourist_visa' && (
                  <div className="w-2 h-2 rounded-full bg-white" />
                )}
              </div>
            </div>

            <p className="text-xs text-[#6E6E73] leading-relaxed">
              Formal Net Worth Certificate demonstrating financial standing and strong Indian economic ties for visitors and parents attending convocations.
            </p>

            <div className="flex flex-wrap gap-1.5">
              <Badge variant="outline">US B1/B2 Visitor</Badge>
              <Badge variant="outline">Schengen Visa</Badge>
              <Badge variant="outline">UK Standard Visitor</Badge>
              <Badge variant="outline">Australia Subclass 600</Badge>
            </div>

            <ul className="pt-3 border-t border-[#E5E5EA] text-xs text-[#1D1D1F] space-y-1.5">
              <li className="flex items-center gap-2">
                <Check className="w-4 h-4 text-[#1E7E34] shrink-0" />
                <span>
                  <strong>Multi-Applicant Table (R-APP-001):</strong> Joint parent/family evaluation
                </span>
              </li>
              <li className="flex items-center gap-2">
                <Check className="w-4 h-4 text-[#1E7E34] shrink-0" />
                <span>
                  <strong>Host Inviter Profile:</strong> Employed vs. Student + pronoun resolution
                </span>
              </li>
              <li className="flex items-center gap-2">
                <Check className="w-4 h-4 text-[#1E7E34] shrink-0" />
                <span>
                  <strong>Financial Data Questionnaire:</strong> Complete Part 1 &amp; Part 2 statutory text
                </span>
              </li>
            </ul>
          </div>
        </button>
      </div>

      <div className="p-4 rounded-[14px] bg-[#F5F5F7] border border-[#E5E5EA] flex items-start gap-3">
        <ShieldCheck className="w-5 h-5 text-[#1D1D1F] shrink-0 mt-0.5" />
        <div className="text-xs text-[#6E6E73] leading-relaxed">
          <strong className="text-[#1D1D1F]">Accounting Safeguards Active:</strong> Annual Family Income (Annexure III) is strictly segregated from Net Worth (<code className="font-mono">R-INC-001</code>), and Education Loans (Annexure IV) are isolated under <span className="font-semibold">[Pending CA Review]</span> (<code className="font-mono">R-LOAN-001</code>).
        </div>
      </div>
    </div>
  );
};
