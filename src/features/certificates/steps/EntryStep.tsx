import React from 'react';
import {
  ArrowRight,
  Cpu,
  FileText,
  LogOut,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { useWizard } from '../../../state/wizard-context.tsx';
import { useAuth } from '../../../state/auth-context.tsx';
import { Button } from '../../../components/ui/button.tsx';
import { Badge } from '../../../components/ui/badge.tsx';

export const EntryStep: React.FC = () => {
  const { goToNextStep } = useWizard();
  const { accessMode, user, logout } = useAuth();

  return (
    <div className="p-6 sm:p-8 space-y-7">
      <div className="border-b border-[#E5E5EA] pb-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2">
            <Badge variant="blue">ICAI Attestation Workspace</Badge>
            <Badge variant="emerald">
              {accessMode === 'authenticated'
                ? 'Authenticated Cloud Sync'
                : 'Ephemeral Guest Tab'}
            </Badge>
          </div>
          <h2 className="text-xl font-semibold tracking-tight text-[#1D1D1F]">
            Statutory Financial Capacity &amp; Net Worth Workspace
          </h2>
          <p className="text-xs sm:text-sm text-[#6E6E73] max-w-2xl leading-relaxed">
            Prepare, verify, review, and export A4 certificates for Student Visa Financial Capacity and Tourist Visa Net Worth applications using deterministic Decimal arithmetic.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="p-5 rounded-[14px] border border-[#E5E5EA] bg-[#F5F5F7]/65 space-y-2.5">
          <div className="w-9 h-9 rounded-[10px] bg-white border border-[#E5E5EA] text-[#1D1D1F] flex items-center justify-center">
            <ShieldCheck className="w-[18px] h-[18px]" />
          </div>
          <h3 className="text-sm font-semibold text-[#1D1D1F]">
            Account-Scoped Privacy
          </h3>
          <p className="text-xs text-[#6E6E73] leading-relaxed">
            Authenticated practitioner records are scoped per user ID on PostgreSQL Row-Level Security with HttpOnly cookie sessions and zero password exposure in browser storage.
          </p>
        </div>

        <div className="p-5 rounded-[14px] border border-[#E5E5EA] bg-[#F5F5F7]/65 space-y-2.5">
          <div className="w-9 h-9 rounded-[10px] bg-[#0071E3]/10 border border-[#0071E3]/20 text-[#0071E3] flex items-center justify-center">
            <Cpu className="w-[18px] h-[18px]" />
          </div>
          <h3 className="text-sm font-semibold text-[#1D1D1F]">
            Deterministic Decimal Engine
          </h3>
          <p className="text-xs text-[#6E6E73] leading-relaxed">
            All conversions, ownership adjustments, and rounding discrepancy checks execute via <code className="font-mono text-[11px] text-[#1D1D1F]">decimal.js</code> with 2-decimal commercial half-up precision.
          </p>
        </div>

        <div className="p-5 rounded-[14px] border border-[#E5E5EA] bg-[#F5F5F7]/65 space-y-2.5">
          <div className="w-9 h-9 rounded-[10px] bg-[#EAF7ED] border border-[#C6EBD0] text-[#1E7E34] flex items-center justify-center">
            <FileText className="w-[18px] h-[18px]" />
          </div>
          <h3 className="text-sm font-semibold text-[#1D1D1F]">
            CA Review &amp; Vector PDF
          </h3>
          <p className="text-xs text-[#6E6E73] leading-relaxed">
            Segregates Annual Income (Annexure III), isolates Education Loans (Annexure IV), enforces explicit CA approval gates, and exports A4 vector PDFs.
          </p>
        </div>
      </div>

      {accessMode === 'authenticated' && user ? (
        <div className="p-5 rounded-[14px] border border-[#C6EBD0] bg-[#EAF7ED] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#1D1D1F]">
              <UserCheck className="w-4 h-4 text-[#1E7E34]" />
              <span>Signed In: {user.fullName} ({user.email})</span>
            </div>
            <p className="text-xs text-[#1E7E34]">
              Your client records, CA defaults, and certificate drafts save directly to your account workspace.
            </p>
          </div>
          <Button type="button" onClick={goToNextStep} size="lg" className="shrink-0">
            Select Certificate Format
            <ArrowRight className="w-4 h-4" />
          </Button>
        </div>
      ) : (
        <div className="p-5 rounded-[14px] border border-[#F2DCB1] bg-[#FFF6E5] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-sm font-semibold text-[#1D1D1F]">
              Guest Session Active (No Account Persistence)
            </div>
            <p className="text-xs text-[#9A5B00]">
              Sign up now to save your information for future usage across sessions, or continue temporarily as a guest in this browser tab.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="default"
              onClick={() => void logout()}
            >
              <LogOut className="w-4 h-4" />
              Sign In / Sign Up
            </Button>
            <Button type="button" onClick={goToNextStep} size="default">
              Continue as Guest
              <ArrowRight className="w-4 h-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
};
