import React from 'react';
import { FileText, Globe, GraduationCap } from 'lucide-react';
import { useWizard } from '../../state/wizard-context.tsx';
import { useWorkspace } from '../../state/workspace-context.tsx';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui/card.tsx';
import { Button } from '../../components/ui/button.tsx';
import { Badge } from '../../components/ui/badge.tsx';

export const TemplatesView: React.FC = () => {
  const { setCertificateType, goToStep } = useWizard();
  const { setActiveSection } = useWorkspace();

  const startWithTemplate = (type: 'student_visa' | 'tourist_visa') => {
    setCertificateType(type);
    goToStep('ca_details');
    setActiveSection('certificates');
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold tracking-tight text-[#1D1D1F]">
          Statutory Certificate Templates (SPEC-TMPL-001)
        </h2>
        <p className="text-xs sm:text-sm text-[#6E6E73] mt-0.5">
          Verbatim ICAI-aligned draft templates with explicit adaptation tags for unresolved legal wording.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <GraduationCap className="w-5 h-5 text-[#1D1D1F] shrink-0" />
                <CardTitle>Student Visa — Certificate of Financial Capacity</CardTitle>
              </div>
              <Badge variant="blue">Template 1</Badge>
            </div>
            <CardDescription>
              Single student applicant with sponsor relationship prefix (S/o, D/o, W/o) and optional quarantined Education Loan (Annexure IV).
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-xs text-[#1D1D1F]">
            <div className="p-4 rounded-[12px] bg-[#F5F5F7] border border-[#E5E5EA] font-serif space-y-2 leading-relaxed">
              <p className="font-bold text-center">CERTIFICATE OF FINANCIAL CAPACITY</p>
              <p>
                I, <strong>[CA Name]</strong>, Member of the Institute of Chartered Accountants of India, practising in the name and style of <strong>[Firm Name]</strong> Chartered Accountants, hereby certify that I have examined the relevant financial records...
              </p>
              <p>
                Includes: Summary of Sources of Funds (Annexures I + II + V), Amount in Words with Cents/Pence, Segregated Annual Income (Annexure III), Conditional Loan Disclosure (Annexure IV), and Statutory Notes 1–4.
              </p>
            </div>
            <Button
              type="button"
              onClick={() => startWithTemplate('student_visa')}
            >
              <FileText className="w-4 h-4" />
              Use Student Visa Template
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Globe className="w-5 h-5 text-[#1D1D1F] shrink-0" />
                <CardTitle>Tourist Visa — Net Worth Certificate</CardTitle>
              </div>
              <Badge variant="blue">Template 2</Badge>
            </div>
            <CardDescription>
              Multi-applicant invitee table (R-APP-001), employed/student host inviter profile abroad, pronoun resolution, and Financial Data Questionnaire.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-xs text-[#1D1D1F]">
            <div className="p-4 rounded-[12px] bg-[#F5F5F7] border border-[#E5E5EA] font-serif space-y-2 leading-relaxed">
              <p className="font-bold text-center">NET WORTH CERTIFICATE</p>
              <p>
                <strong>Part 1:</strong> Inviter background (Employed / Student), dynamic pronoun resolution (<em>his / her</em>), Invitee Passport Table, permanent residence, and return intent to India.
              </p>
              <p>
                <strong>Part 2:</strong> Financial Data Questionnaire certification, Summary of Sources of Funds &amp; Net Worth, Segregated Annual Income, Notes 1–4, and Detailed Annexures.
              </p>
            </div>
            <Button
              type="button"
              onClick={() => startWithTemplate('tourist_visa')}
            >
              <FileText className="w-4 h-4" />
              Use Tourist Visa Template
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};
