import React, { Suspense, lazy, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  Settings,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo.tsx';
import { useWizard } from '../state/wizard-context.tsx';
import { useWorkspace, type WorkspaceSection } from '../state/workspace-context.tsx';
import { useAuth } from '../state/auth-context.tsx';
import { CERTIFICATE_STATUS_LABELS } from '../domain/rules/certificate-rules.ts';
import { Badge } from '../components/ui/badge.tsx';
import { Button } from '../components/ui/button.tsx';

// Route/Section-level code splitting
const DashboardView = lazy(() =>
  import('../features/dashboard/DashboardView.tsx').then((m) => ({
    default: m.DashboardView,
  }))
);
const ClientsView = lazy(() =>
  import('../features/clients/ClientsView.tsx').then((m) => ({
    default: m.ClientsView,
  }))
);
const CertificateWizard = lazy(() =>
  import('../features/certificates/CertificateWizard.tsx').then((m) => ({
    default: m.CertificateWizard,
  }))
);
const FinancialRecordsAndEvidenceView = lazy(() =>
  import('../features/evidence/FinancialRecordsAndEvidenceView.tsx').then((m) => ({
    default: m.FinancialRecordsAndEvidenceView,
  }))
);
const ReviewApprovalView = lazy(() =>
  import('../features/review/ReviewApprovalView.tsx').then((m) => ({
    default: m.ReviewApprovalView,
  }))
);
const TemplatesView = lazy(() =>
  import('../features/templates/TemplatesView.tsx').then((m) => ({
    default: m.TemplatesView,
  }))
);
const AiGuideView = lazy(() =>
  import('../features/ai-guide/AiGuideView.tsx').then((m) => ({
    default: m.AiGuideView,
  }))
);
const SettingsView = lazy(() =>
  import('../features/settings/SettingsView.tsx').then((m) => ({
    default: m.SettingsView,
  }))
);

interface NavItem {
  id: WorkspaceSection;
  label: string;
  icon: React.FC<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'clients', label: 'Clients', icon: Users },
  { id: 'certificates', label: 'Certificates', icon: FileText },
  { id: 'financial_records', label: 'Financial Records', icon: FileSpreadsheet },
  { id: 'review', label: 'Review & Approval', icon: ClipboardCheck },
  { id: 'templates', label: 'Templates', icon: FolderOpen },
  { id: 'ai_guide', label: 'AI Guide', icon: Sparkles },
  { id: 'settings', label: 'Settings', icon: Settings },
];

const SectionLoader: React.FC = () => (
  <div className="p-8 rounded-[16px] bg-[#FFFFFF] border border-[#E5E5EA] text-sm text-[#6E6E73]">
    Loading workspace module...
  </div>
);

export const WorkspaceShell: React.FC = () => {
  const { state: wizardState } = useWizard();
  const { accessMode, user, logout } = useAuth();
  const {
    activeSection,
    setActiveSection,
    sessionLockedNotice,
    dismissSessionLockNotice,
  } = useWorkspace();

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleSelectNav = (id: WorkspaceSection) => {
    setActiveSection(id);
    setMobileMenuOpen(false);
  };

  const displayName =
    accessMode === 'authenticated' && user ? user.fullName : 'Guest Session';
  const initials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('') || 'VS';

  return (
    <div className="min-h-screen flex bg-[#F5F5F7] text-[#1D1D1F]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:px-4 focus:py-2 focus:rounded-[12px] focus:bg-[#0071E3] focus:text-white focus:text-xs focus:font-semibold"
      >
        Skip to main content
      </a>

      {/* Mobile Sidebar Overlay */}
      {mobileMenuOpen && (
        <div
          className="no-print fixed inset-0 bg-black/25 backdrop-blur-xs z-40 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Light macOS-Inspired Collapsible Sidebar */}
      <aside
        aria-label="Workspace Sidebar"
        className={`no-print fixed lg:sticky top-0 left-0 z-50 h-screen bg-[#FFFFFF] text-[#1D1D1F] flex flex-col justify-between transition-all duration-200 border-r border-[#E5E5EA] ${
          sidebarCollapsed ? 'lg:w-[76px]' : 'lg:w-64'
        } ${mobileMenuOpen ? 'w-64 translate-x-0 shadow-xl' : '-translate-x-full lg:translate-x-0'}`}
      >
        <div className="flex flex-col flex-1 overflow-y-auto">
          {/* Brand Logo */}
          <div className="h-16 px-4 flex items-center justify-between border-b border-[#E5E5EA] shrink-0">
            <div className="flex items-center gap-2.5 overflow-hidden">
              <BrandLogo size="sm" tone="light" />
              {!sidebarCollapsed && (
                <div className="truncate">
                  <div className="text-[14px] font-semibold tracking-tight text-[#1D1D1F] leading-tight">
                    VisaCert Studio
                  </div>
                  <div className="text-[11px] text-[#6E6E73] truncate">
                    CA Certification Suite
                  </div>
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="lg:hidden p-1.5 rounded-lg text-[#6E6E73] hover:text-[#1D1D1F] hover:bg-[#F5F5F7]"
              aria-label="Close navigation menu"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Navigation Links */}
          <nav className="p-3 space-y-1 flex-1" aria-label="Primary Workspace Navigation">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectNav(item.id)}
                  title={sidebarCollapsed ? item.label : undefined}
                  aria-current={isActive ? 'page' : undefined}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-[12px] text-[13px] transition-all cursor-pointer ${
                    isActive
                      ? 'bg-[#0071E3]/10 text-[#0071E3] font-semibold'
                      : 'text-[#6E6E73] font-medium hover:bg-[#F5F5F7] hover:text-[#1D1D1F]'
                  }`}
                >
                  <Icon
                    className={`w-[17px] h-[17px] shrink-0 ${
                      isActive ? 'text-[#0071E3]' : 'text-[#6E6E73]'
                    }`}
                  />
                  {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Compact User Profile & Collapse Footer */}
        <div className="p-3 border-t border-[#E5E5EA] bg-[#FBFBFD] flex items-center justify-between gap-2">
          {!sidebarCollapsed ? (
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-[#F5F5F7] border border-[#E5E5EA] text-[#1D1D1F] text-[11px] font-semibold flex items-center justify-center shrink-0">
                {initials}
              </div>
              <div className="min-w-0">
                <div className="text-xs font-medium text-[#1D1D1F] truncate">
                  {displayName}
                </div>
                <div className="flex items-center gap-1 text-[10px] text-[#6E6E73] truncate">
                  <Lock className="w-2.5 h-2.5 text-[#1E7E34] shrink-0" />
                  <span className="truncate">
                    {accessMode === 'authenticated' ? 'Secured Account' : 'Guest Tab'}
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <div
              title={displayName}
              className="w-8 h-8 rounded-full bg-[#F5F5F7] border border-[#E5E5EA] text-[#1D1D1F] text-[11px] font-semibold flex items-center justify-center mx-auto"
            >
              {initials}
            </div>
          )}
          <button
            type="button"
            onClick={() => setSidebarCollapsed((c) => !c)}
            className="hidden lg:inline-flex p-1.5 rounded-[10px] hover:bg-[#F5F5F7] text-[#6E6E73] hover:text-[#1D1D1F] shrink-0 cursor-pointer transition-colors"
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={!sidebarCollapsed}
          >
            {sidebarCollapsed ? (
              <ChevronRight className="w-4 h-4" />
            ) : (
              <ChevronLeft className="w-4 h-4" />
            )}
          </button>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Navigation Bar */}
        <header className="no-print sticky top-0 z-30 min-h-16 py-2 bg-[#FFFFFF]/85 backdrop-blur-md border-b border-[#E5E5EA] px-4 sm:px-6 lg:px-8 flex flex-wrap items-center justify-between gap-2 sm:gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-[10px] border border-[#E5E5EA] bg-[#FFFFFF] text-[#1D1D1F] hover:bg-[#F5F5F7]"
              aria-label="Open navigation menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <h1 className="text-[15px] font-semibold tracking-tight text-[#1D1D1F] truncate">
                {NAV_ITEMS.find((n) => n.id === activeSection)?.label || 'Workspace'}
              </h1>
              <p className="text-[11px] text-[#6E6E73] hidden sm:block truncate">
                Certificate Ref: <span className="font-mono text-[#1D1D1F]">{wizardState.certificateId}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Badge
              variant={
                wizardState.lifecycleStatus === 'approved' ||
                wizardState.lifecycleStatus === 'generated'
                  ? 'emerald'
                  : 'blue'
              }
            >
              {CERTIFICATE_STATUS_LABELS[wizardState.lifecycleStatus]}
            </Badge>
            <Badge variant="outline" className="hidden md:inline-flex text-[#6E6E73]">
              {accessMode === 'authenticated' && user
                ? user.email
                : 'Guest Session'}
            </Badge>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void logout()}
              aria-label={accessMode === 'authenticated' ? 'Logout' : 'Sign In'}
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">
                {accessMode === 'authenticated' ? 'Logout' : 'Sign In'}
              </span>
            </Button>
          </div>
        </header>

        {/* Session Inactivity Timeout Notice */}
        {sessionLockedNotice && (
          <div
            role="alert"
            className="no-print bg-[#FFF6E5] border-b border-[#F2DCB1] px-4 sm:px-6 py-2.5 text-xs text-[#9A5B00] flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-4"
          >
            <span>{sessionLockedNotice}</span>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={dismissSessionLockNotice}
            >
              Dismiss
            </Button>
          </div>
        )}

        {/* Active Workspace Section */}
        <main
          id="main-content"
          tabIndex={-1}
          className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto focus:outline-none"
        >
          <Suspense fallback={<SectionLoader />}>
            {activeSection === 'dashboard' && <DashboardView />}
            {activeSection === 'clients' && <ClientsView />}
            {activeSection === 'certificates' && <CertificateWizard />}
            {activeSection === 'financial_records' && (
              <FinancialRecordsAndEvidenceView />
            )}
            {activeSection === 'review' && <ReviewApprovalView />}
            {activeSection === 'templates' && <TemplatesView />}
            {activeSection === 'ai_guide' && <AiGuideView />}
            {activeSection === 'settings' && <SettingsView />}
          </Suspense>
        </main>
      </div>
    </div>
  );
};
