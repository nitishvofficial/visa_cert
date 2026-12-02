/**
 * VisaCert Studio — Public Financial SaaS Landing Page
 * Built following an editorial dashboard-first layout with white/ivory surfaces,
 * deep navy ink (#0F1E36 / #14243A), and restrained blue accents (#2563EB).
 */

import React, { useState } from 'react';
import {
  ArrowRight,
  Calculator,
  ChevronDown,
  ClipboardCheck,
  Database,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  History,
  KeyRound,
  Lock,
  Menu,
  Scale,
  Server,
  Users,
  X,
} from 'lucide-react';
import { BrandLogo } from '../../components/BrandLogo.tsx';
import { Badge } from '../../components/ui/badge.tsx';
import { Button } from '../../components/ui/button.tsx';
import { LandingDashboardPreview } from './LandingDashboardPreview.tsx';
import { LandingFeatureTabs } from './LandingFeatureTabs.tsx';

export interface LandingPageProps {
  onSignIn: () => void;
  onGetStarted: () => void;
}

type LegalTopic = 'privacy' | 'terms' | 'contact' | null;

const WORKFLOW_STEPS = [
  {
    step: '01',
    title: 'Enter client details',
    description:
      'Choose Student Visa or Tourist Visa, load CA firm defaults, and capture applicant, sponsor, or multi-invitee passport details.',
  },
  {
    step: '02',
    title: 'Add financial information',
    description:
      'Enter Annexures I–V manually or import structured UTF-8 .txt statements with explicit CA confirmation of INR-per-FX exchange rates.',
  },
  {
    step: '03',
    title: 'Review calculations',
    description:
      'Inspect decimal.js totals, ownership proration, rounding discrepancy checks, and automated INR & Foreign Currency amount wording.',
  },
  {
    step: '04',
    title: 'CA review',
    description:
      'Validate mandatory schema fields and calculation checks, then record explicit Chartered Accountant approval in the workspace.',
  },
  {
    step: '05',
    title: 'UDIN',
    description:
      'Enter the 18-character ICAI UDIN before finalization. Draft previews remain accessible without a UDIN; final export enforces it.',
  },
  {
    step: '06',
    title: 'Final export',
    description:
      'Persist the finalized certificate snapshot and audit event, then download the unwatermarked A4 vector PDF via pdfmake or print sheet.',
  },
];

const SECURITY_CONTROLS = [
  {
    icon: KeyRound,
    title: 'Supabase Auth & HttpOnly Sessions',
    detail:
      'Authentication runs through Supabase Auth with backend ES256/RS256 JWKS verification and HttpOnly cookies. Raw passwords and access tokens are never stored in browser localStorage.',
  },
  {
    icon: Database,
    title: 'PostgreSQL FORCE Row-Level Security',
    detail:
      'Active SQLAlchemy transactions bind the authenticated practitioner UUID (request.jwt.claim.sub) and switch to the non-bypass app_user database role across application tables.',
  },
  {
    icon: Lock,
    title: 'Private Amazon S3 Evidence Storage',
    detail:
      'Supporting PDFs and statements upload directly via short-lived presigned PUT URLs into user- and certificate-scoped keys with mandatory SSE-S3 AES256 encryption at rest.',
  },
  {
    icon: History,
    title: 'Append-Only Audit Trail & Finalization Gate',
    detail:
      'Draft saves, FX rate overrides, S3 upload confirmations, CA review decisions, and UDIN-gated finalization events are recorded with actor and timestamp history.',
  },
];

const FAQ_ITEMS = [
  {
    q: 'Can I prepare drafts and preview PDFs before generating a UDIN?',
    a: 'Yes. Draft saving, Annexures I–V calculations, and provisional Draft PDF previews are available without a UDIN. Entering a valid 18-character UDIN alongside explicit CA approval is enforced strictly at Final Export on both the frontend and FastAPI backend.',
  },
  {
    q: 'Does VisaCert Studio verify UDINs against ICAI automatically?',
    a: 'No. VisaCert Studio validates UDIN presence and ICAI character/length format (18 characters) before final export and stores the UDIN in the finalized snapshot and audit trail. Practitioners remain responsible for generating and verifying UDINs directly on the ICAI portal.',
  },
  {
    q: 'How are Annual Family Income and Education Loans treated in calculations?',
    a: 'Annexure III (Annual Income) is segregated from Liquid / Net Worth totals, and Annexure IV (Education Loan) is quarantined in its own table so sanctioned debt and annual earnings never inflate certified assets.',
  },
  {
    q: 'Are foreign exchange rates fetched automatically?',
    a: 'No automatic market rates overwrite your work. The Chartered Accountant enters and confirms the exact INR-per-foreign-currency rate for the certificate, with an optional non-overwriting offline catalog for starter reference and manual override logging.',
  },
  {
    q: 'Where are uploaded supporting documents stored?',
    a: 'For signed-in accounts, evidence files upload directly to a private Amazon S3 bucket via time-limited presigned URLs using server-side AES256 encryption under practitioner-scoped object paths. Ephemeral Guest sessions stay strictly inside the browser tab.',
  },
  {
    q: 'Can I test the workspace before creating a practitioner account?',
    a: 'Yes. From the Sign In screen you can choose "Continue as Guest" to run the calculator, wizard, and draft PDF generator in a single-tab ephemeral session without server persistence.',
  },
];

export const LandingPage: React.FC<LandingPageProps> = ({
  onSignIn,
  onGetStarted,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);
  const [legalTopic, setLegalTopic] = useState<LegalTopic>(null);

  const handleNavClick = () => {
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-[#F5F5F7] text-[#1D1D1F] flex flex-col">
      {/* Translucent Apple-Inspired Header */}
      <header className="sticky top-0 z-40 border-b border-[#E5E5EA] bg-[#F5F5F7]/85 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <a
            href="#product"
            className="flex items-center gap-2.5 text-[#1D1D1F] hover:text-[#1D1D1F] hover:no-underline shrink-0"
          >
            <BrandLogo size="sm" tone="light" />
            <div className="flex flex-col">
              <span className="text-sm sm:text-[15px] font-semibold tracking-tight leading-none">
                VisaCert Studio
              </span>
              <span className="text-[10px] text-[#6E6E73] font-medium tracking-wide uppercase mt-0.5">
                CA Certification Suite
              </span>
            </div>
          </a>

          {/* Desktop Nav */}
          <nav
            aria-label="Primary Landing Navigation"
            className="hidden md:flex items-center gap-7 text-[13px] font-medium text-[#6E6E73]"
          >
            <a href="#product" className="text-[#6E6E73] hover:text-[#1D1D1F] hover:no-underline">
              Product
            </a>
            <a href="#features" className="text-[#6E6E73] hover:text-[#1D1D1F] hover:no-underline">
              Features
            </a>
            <a href="#security" className="text-[#6E6E73] hover:text-[#1D1D1F] hover:no-underline">
              Security
            </a>
            <a href="#faq" className="text-[#6E6E73] hover:text-[#1D1D1F] hover:no-underline">
              FAQ
            </a>
          </nav>

          {/* Desktop Auth Actions */}
          <div className="hidden md:flex items-center gap-2.5 shrink-0">
            <Button type="button" variant="ghost" size="sm" onClick={onSignIn}>
              Sign In
            </Button>
            <Button type="button" variant="default" size="sm" onClick={onGetStarted}>
              Get Started
              <ArrowRight className="w-3.5 h-3.5" />
            </Button>
          </div>

          {/* Mobile Hamburger */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((o) => !o)}
            className="md:hidden p-2 rounded-[10px] border border-[#E5E5EA] bg-white text-[#1D1D1F]"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {/* Mobile Nav Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-[#E5E5EA] bg-white px-4 py-4 space-y-3">
            <nav className="flex flex-col space-y-1.5 text-sm font-medium">
              <a
                href="#product"
                onClick={handleNavClick}
                className="px-2.5 py-2 rounded-[10px] text-[#1D1D1F] hover:bg-[#F5F5F7] hover:no-underline"
              >
                Product
              </a>
              <a
                href="#features"
                onClick={handleNavClick}
                className="px-2.5 py-2 rounded-[10px] text-[#1D1D1F] hover:bg-[#F5F5F7] hover:no-underline"
              >
                Features
              </a>
              <a
                href="#security"
                onClick={handleNavClick}
                className="px-2.5 py-2 rounded-[10px] text-[#1D1D1F] hover:bg-[#F5F5F7] hover:no-underline"
              >
                Security
              </a>
              <a
                href="#faq"
                onClick={handleNavClick}
                className="px-2.5 py-2 rounded-[10px] text-[#1D1D1F] hover:bg-[#F5F5F7] hover:no-underline"
              >
                FAQ
              </a>
            </nav>
            <div className="pt-2 border-t border-[#E5E5EA] flex flex-col gap-2">
              <Button type="button" variant="outline" onClick={onSignIn} className="w-full">
                Sign In
              </Button>
              <Button type="button" variant="default" onClick={onGetStarted} className="w-full">
                Get Started
              </Button>
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">
        {/* 1. Hero Section + Live Dashboard Preview */}
        <section
          id="product"
          className="relative overflow-hidden border-b border-[#E5E5EA] bg-gradient-to-b from-[#F5F5F7] via-[#FFFFFF] to-[#F5F5F7]"
        >
          <div
            aria-hidden="true"
            className="landing-editorial-grid absolute inset-0 pointer-events-none opacity-60"
          />

          <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-14 sm:pt-20 pb-16 sm:pb-24">
            <div className="max-w-3xl mx-auto text-center space-y-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#E5E5EA] bg-white px-3.5 py-1 text-xs font-medium text-[#1D1D1F] shadow-2xs">
                <Scale className="w-3.5 h-3.5 text-[#0071E3]" />
                <span>For Indian Chartered Accountants • Visa &amp; Net Worth Certification</span>
              </div>

              <h1 className="text-3xl sm:text-4xl lg:text-[2.75rem] font-semibold tracking-tight text-[#1D1D1F] leading-[1.12]">
                Financial Certificates. Prepared with clarity and control.
              </h1>

              <p className="text-base sm:text-[17px] text-[#6E6E73] leading-relaxed max-w-2xl mx-auto">
                A structured certification workspace for Indian CA practices to organize client
                schedules across Annexures I–V, compute exact INR and foreign currency equivalents,
                enforce CA review and UDIN gates, and export crisp A4 PDFs.
              </p>

              <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
                <Button type="button" variant="default" size="lg" onClick={onGetStarted} className="w-full sm:w-auto">
                  Get Started
                  <ArrowRight className="w-4 h-4" />
                </Button>
                <Button type="button" variant="outline" size="lg" onClick={onSignIn} className="w-full sm:w-auto">
                  Sign In to Practice Portal
                </Button>
              </div>

              <div className="pt-2 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-[#6E6E73]">
                <span>Student &amp; Tourist Visa Formats</span>
                <span aria-hidden="true">•</span>
                <span>Annexures I–V Separation</span>
                <span aria-hidden="true">•</span>
                <span>Deterministic decimal.js Engine</span>
                <span aria-hidden="true">•</span>
                <span>UDIN-Gated Final Export</span>
              </div>
            </div>

            {/* Interactive Application Window Preview */}
            <div className="mt-12 sm:mt-16">
              <LandingDashboardPreview />
            </div>
          </div>
        </section>

        {/* 2. Bento Feature Grid */}
        <section id="features" className="py-20 sm:py-24 bg-[#F5F5F7] border-b border-[#E5E5EA]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
            <div className="max-w-2xl space-y-3">
              <Badge variant="blue">Core Capabilities</Badge>
              <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#1D1D1F]">
                Every working paper schedule structured in one place
              </h2>
              <p className="text-sm sm:text-base text-[#6E6E73] leading-relaxed">
                Designed around real Chartered Accountant documentation workflows rather than generic spreadsheet templates.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-6 gap-5">
              {/* Bento 1: Client Management */}
              <div className="md:col-span-3 rounded-[18px] border border-[#E5E5EA] bg-white p-6 sm:p-7 flex flex-col justify-between gap-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
                <div className="space-y-3">
                  <div className="w-10 h-10 rounded-[12px] bg-[#F5F5F7] border border-[#E5E5EA] text-[#1D1D1F] flex items-center justify-center">
                    <Users className="w-5 h-5" />
                  </div>
                  <h3 className="text-base sm:text-lg font-semibold text-[#1D1D1F]">Client Management</h3>
                  <p className="text-sm text-[#6E6E73] leading-relaxed">
                    Maintain client directories linked directly to certificate drafts — supporting single student applicants with sponsor relationships (`S/o`, `D/o`, `W/o`) as well as multi-applicant family invitee passport tables for visitor visas.
                  </p>
                </div>
                <div className="rounded-[12px] border border-[#E5E5EA] bg-[#F5F5F7] p-3.5 text-xs space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-[#6E6E73] uppercase">
                    <span>Passport Schedule Example</span>
                    <Badge variant="outline">R-APP-001</Badge>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 sm:gap-2 font-mono text-[11px] text-[#1D1D1F] bg-white border border-[#E5E5EA] rounded-[10px] px-3 py-2">
                    <span className="font-sans font-medium truncate">Applicant 1</span>
                    <span className="text-[#6E6E73]">Father</span>
                    <span className="sm:text-right">T9911001</span>
                  </div>
                </div>
              </div>

              {/* Bento 2: Annexures I–V */}
              <div className="md:col-span-3 rounded-[18px] border border-[#E5E5EA] bg-white p-6 sm:p-7 flex flex-col justify-between gap-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
                <div className="space-y-3">
                  <div className="w-10 h-10 rounded-[12px] bg-[#0071E3]/10 text-[#0071E3] flex items-center justify-center">
                    <FileSpreadsheet className="w-5 h-5" />
                  </div>
                  <h3 className="text-base sm:text-lg font-semibold text-[#1D1D1F]">Annexures I–V &amp; Local .txt Import</h3>
                  <p className="text-sm text-[#6E6E73] leading-relaxed">
                    Strict schedule boundaries keep Immovable Property (I), Bank Balances (II), and Family Savings (V) inside Net Worth while isolating Annual Income (III) and quarantining Education Loans (IV). Includes structured UTF-8 `.txt` statement parsing with row-by-row review before acceptance.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Badge variant="emerald">I. Property</Badge>
                  <Badge variant="emerald">II. Bank Balances</Badge>
                  <Badge variant="outline">III. Annual Income (Excluded)</Badge>
                  <Badge variant="amber">IV. Education Loan (Quarantined)</Badge>
                  <Badge variant="emerald">V. Family Savings</Badge>
                </div>
              </div>

              {/* Bento 3: Currency Conversion */}
              <div className="md:col-span-2 rounded-[18px] border border-[#E5E5EA] bg-white p-6 flex flex-col justify-between gap-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
                <div className="space-y-3">
                  <div className="w-10 h-10 rounded-[12px] bg-[#0071E3]/10 text-[#0071E3] flex items-center justify-center">
                    <Scale className="w-5 h-5" />
                  </div>
                  <h3 className="text-base font-semibold text-[#1D1D1F]">Currency Conversion</h3>
                  <p className="text-sm text-[#6E6E73] leading-relaxed">
                    Manual CA-confirmed `INR per FC` rate entry with clear conversion formulas, effective date, rate source notes, and manual override history logging.
                  </p>
                </div>
                <div className="rounded-[10px] bg-[#F5F5F7] border border-[#E5E5EA] px-3 py-2 text-xs font-mono text-[#1D1D1F]">
                  1 USD = INR 84.50 • CA Confirmed
                </div>
              </div>

              {/* Bento 4: Financial Calculations */}
              <div className="md:col-span-2 rounded-[18px] border border-[#E5E5EA] bg-white p-6 flex flex-col justify-between gap-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
                <div className="space-y-3">
                  <div className="w-10 h-10 rounded-[12px] bg-[#F5F5F7] border border-[#E5E5EA] text-[#1D1D1F] flex items-center justify-center">
                    <Calculator className="w-5 h-5" />
                  </div>
                  <h3 className="text-base font-semibold text-[#1D1D1F]">Financial Calculations</h3>
                  <p className="text-sm text-[#6E6E73] leading-relaxed">
                    Executed in `decimal.js` with 2-decimal half-up rounding, joint ownership proration, discrepancy checks, and Indian/International amount-in-words output.
                  </p>
                </div>
                <div className="rounded-[10px] bg-[#F5F5F7] border border-[#E5E5EA] px-3 py-2 text-xs font-mono text-[#6E6E73]">
                  Zero binary float drift
                </div>
              </div>

              {/* Bento 5: PDF Generation */}
              <div className="md:col-span-2 rounded-[18px] border border-[#E5E5EA] bg-white p-6 flex flex-col justify-between gap-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
                <div className="space-y-3">
                  <div className="w-10 h-10 rounded-[12px] bg-[#EAF7ED] border border-[#C6EBD0] text-[#1E7E34] flex items-center justify-center">
                    <FileText className="w-5 h-5" />
                  </div>
                  <h3 className="text-base font-semibold text-[#1D1D1F]">A4 PDF Generation</h3>
                  <p className="text-sm text-[#6E6E73] leading-relaxed">
                    Generates crisp A4 vector PDFs through `pdfmake` plus printable certificate sheets — watermarked as Provisional Draft until approved and UDIN-stamped.
                  </p>
                </div>
                <div className="rounded-[10px] bg-[#F5F5F7] border border-[#E5E5EA] px-3 py-2 text-xs font-mono text-[#6E6E73]">
                  Draft Preview / Final A4 Export
                </div>
              </div>

              {/* Bento 6: Audit Trail */}
              <div className="md:col-span-6 rounded-[18px] border border-[#E5E5EA] bg-white p-6 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
                <div className="space-y-2 max-w-2xl">
                  <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#0071E3]">
                    <History className="w-4 h-4" />
                    <span>Append-Only Practice Audit Trail</span>
                  </div>
                  <h3 className="text-base sm:text-lg font-semibold text-[#1D1D1F]">
                    Traceable lifecycle from first draft save to UDIN finalization
                  </h3>
                  <p className="text-sm text-[#6E6E73] leading-relaxed">
                    Every certificate draft change, manual FX confirmation, S3 evidence attachment confirmation, CA approval decision, and final UDIN export generates an immutable audit entry scoped to your practitioner account.
                  </p>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 shrink-0 text-[11px] font-mono">
                  <div className="rounded-[10px] bg-[#F5F5F7] border border-[#E5E5EA] px-3 py-2 text-[#1D1D1F]">
                    FX_CONFIRMED
                  </div>
                  <div className="rounded-[10px] bg-[#F5F5F7] border border-[#E5E5EA] px-3 py-2 text-[#1D1D1F]">
                    DOC_UPLOADED
                  </div>
                  <div className="rounded-[10px] bg-[#EAF7ED] border border-[#C6EBD0] px-3 py-2 text-[#1E7E34]">
                    CA_APPROVED
                  </div>
                  <div className="rounded-[10px] bg-[#0071E3]/10 border border-[#0071E3]/20 px-3 py-2 text-[#0071E3]">
                    FINAL_EXPORTED
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 3. Feature Tabs: Student Visa, Tourist Visa, Net Worth Certificate */}
        <section className="py-20 sm:py-24 bg-white border-b border-[#E5E5EA]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
            <div className="text-center max-w-2xl mx-auto space-y-3">
              <Badge variant="default">Statutory Formats</Badge>
              <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#1D1D1F]">
                Structured templates for every certification type
              </h2>
              <p className="text-sm sm:text-base text-[#6E6E73]">
                Switch between certificate modes to inspect how client intake fields, currency totals, and annexures map directly to printable output.
              </p>
            </div>

            <LandingFeatureTabs />
          </div>
        </section>

        {/* 4. How It Works */}
        <section className="py-20 sm:py-24 bg-[#F5F5F7] border-b border-[#E5E5EA]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div className="max-w-2xl space-y-3">
                <Badge variant="blue">Practice Workflow</Badge>
                <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#1D1D1F]">
                  Six controlled steps from intake to final export
                </h2>
                <p className="text-sm sm:text-base text-[#6E6E73]">
                  Drafts stay flexible for staff preparation while CA approval and UDIN checks gate final issuance.
                </p>
              </div>
              <div className="inline-flex items-center gap-2 rounded-[12px] border border-[#F2DCB1] bg-[#FFF6E5] px-3.5 py-2 text-xs text-[#9A5B00] max-w-full sm:shrink-0">
                <FileCheck2 className="w-4 h-4 shrink-0 text-[#9A5B00]" />
                <span>UDIN format is validated locally; ICAI verification remains practitioner-led.</span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {WORKFLOW_STEPS.map((item) => (
                <div
                  key={item.step}
                  className="rounded-[16px] border border-[#E5E5EA] bg-white p-6 space-y-3 shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
                >
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center justify-center px-2.5 py-1 rounded-[8px] bg-[#F5F5F7] border border-[#E5E5EA] text-[#1D1D1F] font-mono text-xs font-semibold">
                      Step {item.step}
                    </span>
                    <ClipboardCheck className="w-4 h-4 text-[#0071E3]" />
                  </div>
                  <h3 className="text-base font-semibold text-[#1D1D1F]">{item.title}</h3>
                  <p className="text-sm text-[#6E6E73] leading-relaxed">{item.description}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 5. Security & Storage Controls */}
        <section id="security" className="py-20 sm:py-24 bg-[#1D1D1F] text-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
            <div className="max-w-2xl space-y-3">
              <div className="inline-flex items-center gap-2 rounded-full bg-white/10 border border-white/15 px-3 py-1 text-xs font-medium text-[#A1A1A6]">
                <Server className="w-3.5 h-3.5 text-[#0071E3]" />
                <span>Implemented Privacy &amp; Storage Controls</span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">
                Practitioner isolation enforced at auth, database, and object storage
              </h2>
              <p className="text-sm sm:text-base text-[#A1A1A6] leading-relaxed">
                Financial statements and client identity files are sensitive practitioner records. Every storage boundary is isolated per authenticated account ID, with optional zero-persistence Guest mode for single-tab evaluation.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {SECURITY_CONTROLS.map((ctrl) => {
                const Icon = ctrl.icon;
                return (
                  <div
                    key={ctrl.title}
                    className="rounded-[18px] border border-white/12 bg-white/5 p-6 sm:p-7 space-y-3"
                  >
                    <div className="w-10 h-10 rounded-[12px] bg-[#0071E3]/20 border border-[#0071E3]/35 text-[#64B5F6] flex items-center justify-center">
                      <Icon className="w-5 h-5" />
                    </div>
                    <h3 className="text-base sm:text-lg font-semibold text-white">{ctrl.title}</h3>
                    <p className="text-sm text-[#A1A1A6] leading-relaxed">{ctrl.detail}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* 6. FAQ */}
        <section id="faq" className="py-20 sm:py-24 bg-white border-b border-[#E5E5EA]">
          <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
            <div className="text-center space-y-3">
              <Badge variant="outline">FAQ</Badge>
              <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#1D1D1F]">
                Frequently asked practice questions
              </h2>
            </div>

            <div className="divide-y divide-[#E5E5EA] rounded-[18px] border border-[#E5E5EA] bg-[#F5F5F7]/50">
              {FAQ_ITEMS.map((item, idx) => {
                const isOpen = openFaqIndex === idx;
                return (
                  <div key={item.q} className="p-5 sm:p-6">
                    <button
                      type="button"
                      onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                      aria-expanded={isOpen}
                      className="w-full flex items-center justify-between gap-4 text-left cursor-pointer"
                    >
                      <span className="text-sm sm:text-base font-semibold text-[#1D1D1F]">
                        {item.q}
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 text-[#6E6E73] shrink-0 transition-transform duration-200 ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <p className="mt-3 text-sm text-[#6E6E73] leading-relaxed pr-6">
                        {item.a}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* 7. Bottom CTA */}
        <section className="py-16 sm:py-20 bg-[#F5F5F7]">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="rounded-[18px] border border-[#E5E5EA] bg-white p-8 sm:p-12 text-center space-y-6 shadow-[0_2px_10px_rgba(0,0,0,0.03)]">
              <Badge variant="blue">Practice Access</Badge>
              <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#1D1D1F]">
                Prepare your next Student or Tourist Visa certificate in VisaCert Studio
              </h2>
              <p className="text-sm sm:text-base text-[#6E6E73] max-w-2xl mx-auto">
                Sign in with your verified practitioner account for cloud PostgreSQL persistence and private S3 evidence storage, or open an ephemeral Guest session.
              </p>
              <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
                <Button type="button" variant="default" size="lg" onClick={onGetStarted} className="w-full sm:w-auto">
                  Get Started
                  <ArrowRight className="w-4 h-4" />
                </Button>
                <Button type="button" variant="outline" size="lg" onClick={onSignIn} className="w-full sm:w-auto">
                  Sign In
                </Button>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-[#E5E5EA] bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
            <div className="md:col-span-2 space-y-3">
              <div className="flex items-center gap-2.5 text-[#1D1D1F]">
                <BrandLogo size="xs" tone="light" />
                <span className="text-base font-semibold tracking-tight">VisaCert Studio</span>
              </div>
              <p className="text-xs text-[#6E6E73] max-w-md leading-relaxed">
                Financial Capacity &amp; Net Worth Certification workspace built for Indian Chartered Accountants with deterministic calculations, Annexures I–V separation, and UDIN-gated final PDF export.
              </p>
            </div>

            <div className="space-y-2.5 text-xs">
              <div className="font-semibold text-[#1D1D1F] uppercase tracking-wider text-[11px]">
                Platform
              </div>
              <ul className="space-y-2 text-[#6E6E73]">
                <li>
                  <a href="#product" className="text-[#6E6E73] hover:text-[#1D1D1F]">
                    Overview
                  </a>
                </li>
                <li>
                  <a href="#features" className="text-[#6E6E73] hover:text-[#1D1D1F]">
                    Features
                  </a>
                </li>
                <li>
                  <a href="#security" className="text-[#6E6E73] hover:text-[#1D1D1F]">
                    Security &amp; Storage
                  </a>
                </li>
                <li>
                  <a href="#faq" className="text-[#6E6E73] hover:text-[#1D1D1F]">
                    FAQ
                  </a>
                </li>
              </ul>
            </div>

            <div className="space-y-2.5 text-xs">
              <div className="font-semibold text-[#1D1D1F] uppercase tracking-wider text-[11px]">
                Legal &amp; Contact
              </div>
              <ul className="space-y-2 text-[#6E6E73]">
                <li>
                  <button
                    type="button"
                    onClick={() => setLegalTopic('privacy')}
                    className="text-[#6E6E73] hover:text-[#1D1D1F] hover:underline cursor-pointer"
                  >
                    Privacy Notice
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => setLegalTopic('terms')}
                    className="text-[#6E6E73] hover:text-[#1D1D1F] hover:underline cursor-pointer"
                  >
                    Terms of Use
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => setLegalTopic('contact')}
                    className="text-[#6E6E73] hover:text-[#1D1D1F] hover:underline cursor-pointer"
                  >
                    Contact &amp; Support
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={onSignIn}
                    className="text-[#0071E3] font-medium hover:underline cursor-pointer"
                  >
                    Practitioner Sign In
                  </button>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-10 pt-6 border-t border-[#E5E5EA] flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#6E6E73]">
            <span>VisaCert Studio • Chartered Accountant Practice Workspace</span>
            <span>Practitioner retains sole responsibility for ICAI compliance &amp; UDIN verification.</span>
          </div>
        </div>
      </footer>

      {/* Legal & Contact Info Modal */}
      {legalTopic && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="legal-modal-title"
          className="fixed inset-0 z-50 bg-black/30 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setLegalTopic(null)}
        >
          <div
            className="w-full max-w-lg rounded-[18px] border border-[#E5E5EA] bg-white p-6 space-y-4 shadow-[0_20px_50px_rgba(0,0,0,0.12)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b border-[#E5E5EA] pb-3">
              <h3 id="legal-modal-title" className="text-base font-semibold text-[#1D1D1F]">
                {legalTopic === 'privacy'
                  ? 'Privacy & Data Isolation Notice'
                  : legalTopic === 'terms'
                    ? 'Practitioner Terms of Use'
                    : 'Contact & Workspace Support'}
              </h3>
              <button
                type="button"
                onClick={() => setLegalTopic(null)}
                aria-label="Close modal"
                className="p-1 rounded-[8px] text-[#6E6E73] hover:text-[#1D1D1F] hover:bg-[#F5F5F7] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="text-sm text-[#6E6E73] space-y-3 leading-relaxed">
              {legalTopic === 'privacy' && (
                <>
                  <p>
                    Authenticated VisaCert Studio sessions store client details, certificate snapshots, and audit events scoped strictly to your Supabase Auth user ID behind PostgreSQL FORCE Row-Level Security.
                  </p>
                  <p>
                    Uploaded supporting documents reside in a private Amazon S3 bucket with server-side AES256 encryption and short-lived presigned access URLs. Ephemeral Guest sessions remain inside browser tab sessionStorage only.
                  </p>
                </>
              )}
              {legalTopic === 'terms' && (
                <>
                  <p>
                    VisaCert Studio assists Chartered Accountants and practice staff in preparing structured draft and final financial certificates.
                  </p>
                  <p>
                    All exchange rates, underlying property valuations, bank balance verifications, and ICAI UDIN generation/authenticity checks remain the sole professional responsibility of the signing Chartered Accountant.
                  </p>
                </>
              )}
              {legalTopic === 'contact' && (
                <>
                  <p>
                    To access the practice workspace, sign in using your verified Supabase practitioner account or launch an ephemeral Guest tab from the Sign In screen.
                  </p>
                  <p className="text-xs font-mono bg-[#F5F5F7] border border-[#E5E5EA] rounded-[10px] p-3 text-[#1D1D1F]">
                    Workspace Portal: /login • Guest evaluation available on Auth screen
                  </p>
                </>
              )}
            </div>
            <div className="pt-2 flex justify-end">
              <Button type="button" variant="default" size="sm" onClick={() => setLegalTopic(null)}>
                Close
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
