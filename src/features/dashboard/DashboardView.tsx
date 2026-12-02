import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  FilePlus2,
  FileText,
  Search,
  Trash2,
  Users,
} from 'lucide-react';
import { useWizard } from '../../state/wizard-context.tsx';
import { useWorkspace } from '../../state/workspace-context.tsx';
import { useAuth } from '../../state/auth-context.tsx';
import { Button } from '../../components/ui/button.tsx';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui/card.tsx';
import { Badge } from '../../components/ui/badge.tsx';
import { Input } from '../../components/ui/input.tsx';
import { Select } from '../../components/ui/select.tsx';
import { ConfirmDialog } from '../../components/ui/confirm-dialog.tsx';
import {
  CERTIFICATE_STATUS_LABELS,
  formatFC,
  formatINR,
} from '../../domain/rules/certificate-rules.ts';

export const DashboardView: React.FC = () => {
  const { state: wizardState, resetDraft } = useWizard();
  const { accessMode, user } = useAuth();
  const {
    workspace,
    setActiveSection,
    openCertificateInWizard,
    saveActiveCertificateToWorkspace,
    deleteCertificate,
    syncError,
  } = useWorkspace();

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [certToDelete, setCertToDelete] = useState<{ id: string; title: string } | null>(null);

  // Combine saved workspace certificates with active unsaved draft if not yet saved
  const allCertificates = useMemo(() => {
    const saved = workspace.certificates;
    const hasActiveSaved = saved.some((c) => c.id === wizardState.certificateId);
    if (hasActiveSaved || (!wizardState.isDirty && wizardState.summary.totalAssetsINR === 0)) {
      return saved;
    }
    const activeClientName =
      wizardState.certificateType === 'student_visa'
        ? wizardState.studentClientDetails.applicantName || 'Unsaved Student Draft'
        : wizardState.touristClientDetails.applicants[0]?.fullName || 'Unsaved Tourist Draft';

    return [
      {
        id: wizardState.certificateId,
        clientId: wizardState.clientId,
        title: `${activeClientName} (Current Active Session)`,
        certificateType: wizardState.certificateType,
        status: wizardState.lifecycleStatus,
        totalAssetsINR: wizardState.summary.totalAssetsINR,
        totalAssetsFC: wizardState.summary.totalAssetsFC,
        currencyCode: wizardState.currencyDetails.currencyCode || 'USD',
        currencySymbol: wizardState.currencyDetails.currencySymbol || '$',
        isDemoProfile: wizardState.isDemoProfile,
        updatedAt: new Date().toISOString(),
        snapshot: undefined as never,
      },
      ...saved,
    ];
  }, [workspace.certificates, wizardState]);

  const metrics = useMemo(() => {
    const total = allCertificates.length;
    const draft = allCertificates.filter(
      (c) => c.status === 'draft' || c.status === 'data_complete'
    ).length;
    const pendingReview = allCertificates.filter(
      (c) => c.status === 'pending_ca_review'
    ).length;
    const approved = allCertificates.filter(
      (c) => c.status === 'approved' || c.status === 'generated'
    ).length;
    return { total, draft, pendingReview, approved };
  }, [allCertificates]);

  const filteredCertificates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allCertificates.filter((cert) => {
      const matchesQuery =
        !q ||
        cert.title.toLowerCase().includes(q) ||
        cert.id.toLowerCase().includes(q) ||
        cert.currencyCode.toLowerCase().includes(q);
      const matchesStatus =
        statusFilter === 'all' || cert.status === statusFilter;
      return matchesQuery && matchesStatus;
    });
  }, [allCertificates, searchQuery, statusFilter]);

  const startNewCertificate = () => {
    resetDraft('cert_select');
    setActiveSection('certificates');
  };

  return (
    <div className="space-y-6">
      {/* Spacious Apple Wallet-Inspired Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-[#1D1D1F]">
            CA Practice Dashboard
          </h2>
          <p className="text-xs sm:text-sm text-[#6E6E73] mt-0.5">
            {accessMode === 'authenticated' && user
              ? `Signed in as ${user.fullName} — Saved certificates and clients sync to your encrypted practitioner account.`
              : 'Guest session active — Metrics reflect your current browser tab only.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            type="button"
            onClick={() => startNewCertificate()}
          >
            <FilePlus2 className="w-4 h-4" />
            New Certificate
          </Button>
        </div>
      </div>

      {syncError && (
        <div
          role="alert"
          className="p-3.5 rounded-[14px] border border-[#F7C6CC] bg-[#FFECEF] text-xs text-[#D70015] font-medium"
        >
          {syncError}
        </div>
      )}

      {/* Four Clean KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-5 flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-medium text-[#6E6E73]">
                Total Certificates
              </div>
              <div className="text-2xl font-semibold tracking-tight text-[#1D1D1F] mt-1 tabular-nums">
                {metrics.total}
              </div>
            </div>
            <div className="w-10 h-10 rounded-[12px] bg-[#F5F5F7] border border-[#E5E5EA] text-[#1D1D1F] flex items-center justify-center shrink-0">
              <FileText className="w-[18px] h-[18px]" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5 flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-medium text-[#6E6E73]">
                Drafts &amp; Complete
              </div>
              <div className="text-2xl font-semibold tracking-tight text-[#1D1D1F] mt-1 tabular-nums">
                {metrics.draft}
              </div>
            </div>
            <div className="w-10 h-10 rounded-[12px] bg-[#0071E3]/10 text-[#0071E3] flex items-center justify-center shrink-0">
              <Clock className="w-[18px] h-[18px]" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5 flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-medium text-[#6E6E73]">
                Pending CA Review
              </div>
              <div className="text-2xl font-semibold tracking-tight text-[#9A5B00] mt-1 tabular-nums">
                {metrics.pendingReview}
              </div>
            </div>
            <div className="w-10 h-10 rounded-[12px] bg-[#FFF6E5] border border-[#F2DCB1] text-[#9A5B00] flex items-center justify-center shrink-0">
              <Users className="w-[18px] h-[18px]" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5 flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-medium text-[#6E6E73]">
                Approved &amp; Exported
              </div>
              <div className="text-2xl font-semibold tracking-tight text-[#1E7E34] mt-1 tabular-nums">
                {metrics.approved}
              </div>
            </div>
            <div className="w-10 h-10 rounded-[12px] bg-[#EAF7ED] border border-[#C6EBD0] text-[#1E7E34] flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-[18px] h-[18px]" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Certificates Wallet List + Recent Clients & Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <CardTitle>Certificates &amp; Active Drafts</CardTitle>
              <CardDescription>
                Search and resume saved certificates or save your active session draft.
              </CardDescription>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => saveActiveCertificateToWorkspace()}
            >
              Save Current Session Draft
            </Button>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#86868B] absolute left-3.5 top-3" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search by applicant name, certificate ID, or currency..."
                  className="pl-9"
                />
              </div>
              <Select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="sm:w-48"
              >
                <option value="all">All Statuses</option>
                <option value="draft">Draft</option>
                <option value="data_complete">Data Complete</option>
                <option value="pending_ca_review">Pending CA Review</option>
                <option value="approved">Approved by CA</option>
                <option value="generated">Generated</option>
              </Select>
            </div>

            {filteredCertificates.length === 0 ? (
              <div className="text-center py-12 px-4 border border-dashed border-[#E5E5EA] rounded-[14px] bg-[#F5F5F7]/40 space-y-3">
                <div className="w-10 h-10 rounded-full bg-white border border-[#E5E5EA] flex items-center justify-center mx-auto text-[#6E6E73]">
                  <FileText className="w-4 h-4" />
                </div>
                <p className="text-sm font-medium text-[#1D1D1F]">
                  No certificates match your current filter
                </p>
                <p className="text-xs text-[#6E6E73]">
                  Start a new certificate or clear your search filter to view drafts.
                </p>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setActiveSection('certificates')}
                >
                  Open Certificate Wizard
                  <ArrowRight className="w-4 h-4" />
                </Button>
              </div>
            ) : (
              <div className="divide-y divide-[#E5E5EA]/70 border border-[#E5E5EA] rounded-[14px] overflow-hidden bg-white">
                {filteredCertificates.map((cert) => (
                  <div
                    key={cert.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#F5F5F7]/70 transition-colors"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-sm text-[#1D1D1F] truncate">
                          {cert.title}
                        </span>
                        <Badge
                          variant={
                            cert.status === 'approved' || cert.status === 'generated'
                              ? 'emerald'
                              : cert.status === 'pending_ca_review'
                                ? 'amber'
                                : 'blue'
                          }
                        >
                          {CERTIFICATE_STATUS_LABELS[cert.status]}
                        </Badge>
                      </div>
                      <div className="text-xs text-[#6E6E73] font-mono tabular-nums">
                        ID: {cert.id} • ₹ {formatINR(cert.totalAssetsINR)} ({cert.currencySymbol}
                        {formatFC(cert.totalAssetsFC)} {cert.currencyCode})
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          if (cert.snapshot) {
                            openCertificateInWizard(cert.id);
                          } else {
                            setActiveSection('certificates');
                          }
                        }}
                      >
                        Open
                      </Button>
                      {cert.snapshot && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => setCertToDelete({ id: cert.id, title: cert.title })}
                          aria-label={`Delete certificate ${cert.title}`}
                          title="Delete Certificate"
                        >
                          <Trash2 className="w-4 h-4 text-[#D70015]" />
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Recent Clients & Activity Timeline */}
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Recent Clients</CardTitle>
              <CardDescription>
                {workspace.clients.length} client profile(s) in session
              </CardDescription>
            </CardHeader>
            <CardContent>
              {workspace.clients.length === 0 ? (
                <p className="text-xs text-[#6E6E73] py-2">
                  Clients appear here once created or saved from a certificate draft.
                </p>
              ) : (
                <ul className="divide-y divide-[#E5E5EA]/70 text-xs">
                  {workspace.clients.slice(0, 5).map((client) => (
                    <li
                      key={client.id}
                      className="py-2.5 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-[#1D1D1F] truncate">
                          {client.displayName}
                        </div>
                        <div className="text-[#6E6E73] font-mono">
                          {client.primaryPassport || 'Passport pending'}
                        </div>
                      </div>
                      <Badge variant="outline">
                        {client.preferredCertificateType === 'student_visa'
                          ? 'Student'
                          : 'Tourist'}
                      </Badge>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Recent Activity</CardTitle>
              <CardDescription>Append-only session timeline</CardDescription>
            </CardHeader>
            <CardContent>
              {workspace.auditTrail.length === 0 ? (
                <p className="text-xs text-[#6E6E73] py-2">
                  No workspace events logged yet in this session.
                </p>
              ) : (
                <ul className="space-y-3 text-xs">
                  {workspace.auditTrail.slice(0, 6).map((ev, index) => (
                    <li key={ev.id} className="relative pl-4">
                      <span
                        aria-hidden="true"
                        className={`absolute left-0 top-1.5 w-2 h-2 rounded-full ${
                          index === 0 ? 'bg-[#0071E3]' : 'bg-[#D1D1D6]'
                        }`}
                      />
                      <div className="font-medium text-[#1D1D1F] leading-snug">
                        {ev.summary}
                      </div>
                      <div className="text-[11px] text-[#6E6E73] font-mono mt-0.5">
                        {ev.actor} • {new Date(ev.timestamp).toLocaleTimeString()}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(certToDelete)}
        title="Delete Saved Certificate"
        description={
          certToDelete
            ? `Permanently delete "${certToDelete.title}"? This action removes the saved certificate record.`
            : ''
        }
        confirmLabel="Delete Certificate"
        variant="destructive"
        onConfirm={() => {
          if (certToDelete) {
            deleteCertificate(certToDelete.id);
            setCertToDelete(null);
          }
        }}
        onCancel={() => setCertToDelete(null)}
      />
    </div>
  );
};
