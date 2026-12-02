/**
 * VisaCert Studio — Hero Interactive Dashboard Preview
 * Reuses existing UI components (Card, Badge, Table, PrintableCertificateSheet) and live
 * financial engine computations on fictional demo records without fabricating product features.
 */

import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  LayoutDashboard,
  Lock,
  Settings,
  Users,
} from 'lucide-react';
import { BrandLogo } from '../../components/BrandLogo.tsx';
import { Badge } from '../../components/ui/badge.tsx';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui/card.tsx';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../../components/ui/table.tsx';
import { CERTIFICATE_STATUS_LABELS, formatFC, formatINR } from '../../domain/rules/certificate-rules.ts';
import { PrintableCertificateSheet } from '../certificates/components/PrintableCertificateSheet.tsx';
import { buildShowcaseModel, type ShowcaseProfileKey } from './preview-data.ts';

type PreviewTab = 'dashboard' | 'calculations' | 'certificate';

const WORKSPACE_SIDEBAR_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, tab: 'dashboard' as PreviewTab },
  { id: 'clients', label: 'Clients', icon: Users, tab: 'dashboard' as PreviewTab },
  { id: 'certificates', label: 'Certificates', icon: FileText, tab: 'certificate' as PreviewTab },
  { id: 'financial_records', label: 'Financial Records', icon: FileSpreadsheet, tab: 'calculations' as PreviewTab },
  { id: 'review', label: 'Review & Approval', icon: ClipboardCheck, tab: 'certificate' as PreviewTab },
  { id: 'templates', label: 'Templates', icon: FolderOpen, tab: 'certificate' as PreviewTab },
  { id: 'settings', label: 'Settings', icon: Settings, tab: 'dashboard' as PreviewTab },
];

export const LandingDashboardPreview: React.FC = () => {
  const [activeTab, setActiveTab] = useState<PreviewTab>('dashboard');
  const [selectedProfile, setSelectedProfile] = useState<ShowcaseProfileKey>('student_visa');
  const [rateBump, setRateBump] = useState<boolean>(false);

  const studentModel = useMemo(() => buildShowcaseModel('student_visa'), []);
  const touristModel = useMemo(() => buildShowcaseModel('tourist_visa'), []);

  const baseRate = selectedProfile === 'student_visa' ? 84.5 : 108.2;
  const activeRate = rateBump ? Number((baseRate + 1.5).toFixed(2)) : baseRate;

  const activeModel = useMemo(
    () => buildShowcaseModel(selectedProfile, activeRate),
    [selectedProfile, activeRate]
  );

  const previewCertificates = [
    {
      id: studentModel.draft.certificateId,
      title: `${studentModel.draft.studentClientDetails.applicantName} (Student Visa)`,
      status: 'pending_ca_review' as const,
      totalAssetsINR: studentModel.report.summary.totalAssetsINR,
      totalAssetsFC: studentModel.report.summary.totalAssetsFC,
      currencyCode: studentModel.draft.currencyDetails.currencyCode,
      currencySymbol: studentModel.draft.currencyDetails.currencySymbol,
      profileKey: 'student_visa' as ShowcaseProfileKey,
    },
    {
      id: touristModel.draft.certificateId,
      title: `${touristModel.draft.touristClientDetails.applicants[0]?.fullName} (+1 Invitees)`,
      status: 'draft' as const,
      totalAssetsINR: touristModel.report.summary.totalAssetsINR,
      totalAssetsFC: touristModel.report.summary.totalAssetsFC,
      currencyCode: touristModel.draft.currencyDetails.currencyCode,
      currencySymbol: touristModel.draft.currencyDetails.currencySymbol,
      profileKey: 'tourist_visa' as ShowcaseProfileKey,
    },
  ];

  return (
    <div className="rounded-[18px] border border-[#E5E5EA] bg-white shadow-[0_12px_40px_-16px_rgba(0,0,0,0.08)] overflow-hidden text-left">
      {/* macOS-Inspired Window Chrome + Workspace View Switcher */}
      <div className="bg-[#F5F5F7] border-b border-[#E5E5EA] px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex items-center gap-1.5" aria-hidden="true">
            <span className="w-2.5 h-2.5 rounded-full bg-[#D1D1D6]" />
            <span className="w-2.5 h-2.5 rounded-full bg-[#D1D1D6]" />
            <span className="w-2.5 h-2.5 rounded-full bg-[#D1D1D6]" />
          </div>
          <span className="hidden sm:inline-block text-[11px] font-mono text-[#6E6E73] bg-white border border-[#E5E5EA] rounded-[8px] px-2.5 py-0.5">
            visacert.studio / workspace
          </span>
          <Badge variant="amber" className="text-[10px] py-0 px-2">
            Preview — Fictional Demo Data
          </Badge>
        </div>

        <div
          role="tablist"
          aria-label="Workspace preview views"
          className="w-full sm:w-auto inline-flex items-center overflow-x-auto rounded-[10px] bg-[#E8E8ED] p-0.5 border border-[#E5E5EA]"
        >
          {(
            [
              { id: 'dashboard', label: 'CA Dashboard' },
              { id: 'calculations', label: 'Annexures & Engine' },
              { id: 'certificate', label: 'Certificate Sheet' },
            ] as const
          ).map((item) => {
            const selected = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setActiveTab(item.id)}
                className={`flex-1 sm:flex-none whitespace-nowrap px-3 py-1.5 rounded-[8px] text-xs font-medium transition-all cursor-pointer ${
                  selected
                    ? 'bg-white text-[#1D1D1F] shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
                    : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Actual Workspace Shell Frame (Light Sidebar + Canvas) */}
      <div className="flex min-h-0 md:min-h-[500px] bg-[#F5F5F7]">
        {/* Light Practice Sidebar (mirrors WorkspaceShell) */}
        <aside
          aria-label="Preview Workspace Navigation"
          className="hidden md:flex w-52 shrink-0 bg-[#FFFFFF] text-[#1D1D1F] flex-col justify-between border-r border-[#E5E5EA]"
        >
          <div>
            <div className="h-14 px-4 flex items-center gap-2.5 border-b border-[#E5E5EA]">
              <BrandLogo size="xs" tone="light" />
              <div className="truncate">
                <div className="text-xs font-semibold tracking-tight text-[#1D1D1F]">
                  VisaCert Studio
                </div>
                <div className="text-[10px] text-[#6E6E73] truncate">
                  CA Certification Suite
                </div>
              </div>
            </div>
            <nav className="p-2.5 space-y-1">
              {WORKSPACE_SIDEBAR_ITEMS.map((item) => {
                const Icon = item.icon;
                const active =
                  (activeTab === 'dashboard' && item.id === 'dashboard') ||
                  (activeTab === 'calculations' && item.id === 'financial_records') ||
                  (activeTab === 'certificate' && item.id === 'certificates');
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.tab)}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-[10px] text-[12px] transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#0071E3]/10 text-[#0071E3] font-semibold'
                        : 'text-[#6E6E73] font-medium hover:bg-[#F5F5F7] hover:text-[#1D1D1F]'
                    }`}
                  >
                    <Icon
                      className={`w-3.5 h-3.5 shrink-0 ${
                        active ? 'text-[#0071E3]' : 'text-[#6E6E73]'
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>
          <div className="p-3 border-t border-[#E5E5EA] bg-[#FBFBFD] flex items-center gap-1.5 text-[10px] text-[#6E6E73]">
            <Lock className="w-3 h-3 text-[#1E7E34] shrink-0" />
            <span className="truncate">CA. Vikramaditya Rao (Demo)</span>
          </div>
        </aside>

        {/* Main Workspace Canvas */}
        <div className="flex-1 min-w-0 flex flex-col">
          {/* Top Bar */}
          <div className="min-h-14 py-2 bg-white border-b border-[#E5E5EA] px-4 sm:px-5 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[#1D1D1F] truncate">
                {activeTab === 'dashboard'
                  ? 'CA Practice Dashboard'
                  : activeTab === 'calculations'
                    ? 'Financial Annexures I–V & Deterministic Engine'
                    : 'Statutory A4 Certificate Preview'}
              </div>
              <div className="text-[11px] text-[#6E6E73] font-mono truncate">
                Certificate Ref: {activeModel.draft.certificateId}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Badge variant="amber">
                {CERTIFICATE_STATUS_LABELS['pending_ca_review']}
              </Badge>
              <Badge variant="outline" className="hidden sm:inline-flex font-mono text-[11px] text-[#6E6E73]">
                {activeModel.draft.currencyDetails.currencyCode} 1 = ₹{activeRate.toFixed(2)}
              </Badge>
            </div>
          </div>

          {/* Preview Body */}
          <div className="p-3 sm:p-5 flex-1 min-w-0">
            {activeTab === 'dashboard' && (
              <div className="landing-tab-panel space-y-4">
                {/* 4 KPI Cards mirroring DashboardView */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <Card>
                    <CardContent className="p-3.5 flex items-center justify-between gap-2">
                      <div>
                        <div className="text-[11px] font-medium text-[#6E6E73]">
                          Total Certificates
                        </div>
                        <div className="text-xl font-semibold text-[#1D1D1F] mt-0.5 tabular-nums">
                          2
                        </div>
                      </div>
                      <div className="w-8 h-8 rounded-[10px] bg-[#F5F5F7] border border-[#E5E5EA] text-[#1D1D1F] flex items-center justify-center shrink-0">
                        <FileText className="w-4 h-4" />
                      </div>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent className="p-3.5 flex items-center justify-between gap-2">
                      <div>
                        <div className="text-[11px] font-medium text-[#6E6E73]">
                          Drafts
                        </div>
                        <div className="text-xl font-semibold text-[#1D1D1F] mt-0.5 tabular-nums">
                          1
                        </div>
                      </div>
                      <div className="w-8 h-8 rounded-[10px] bg-[#0071E3]/10 text-[#0071E3] flex items-center justify-center shrink-0">
                        <Clock className="w-4 h-4" />
                      </div>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent className="p-3.5 flex items-center justify-between gap-2">
                      <div>
                        <div className="text-[11px] font-medium text-[#6E6E73]">
                          Pending Review
                        </div>
                        <div className="text-xl font-semibold text-[#9A5B00] mt-0.5 tabular-nums">
                          1
                        </div>
                      </div>
                      <div className="w-8 h-8 rounded-[10px] bg-[#FFF6E5] border border-[#F2DCB1] text-[#9A5B00] flex items-center justify-center shrink-0">
                        <Users className="w-4 h-4" />
                      </div>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent className="p-3.5 flex items-center justify-between gap-2">
                      <div>
                        <div className="text-[11px] font-medium text-[#6E6E73]">
                          UDIN Gate
                        </div>
                        <div className="text-xs font-semibold text-[#1E7E34] mt-1">
                          Final Enforced
                        </div>
                      </div>
                      <div className="w-8 h-8 rounded-[10px] bg-[#EAF7ED] border border-[#C6EBD0] text-[#1E7E34] flex items-center justify-center shrink-0">
                        <CheckCircle2 className="w-4 h-4" />
                      </div>
                    </CardContent>
                  </Card>
                </div>

                {/* Certificates Table + Client/Audit Sidebar mirroring DashboardView */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                  <Card className="lg:col-span-2">
                    <CardHeader className="p-4 pb-2.5 flex flex-row items-center justify-between gap-2">
                      <div>
                        <CardTitle className="text-sm">Certificates &amp; Active Drafts</CardTitle>
                        <CardDescription className="text-xs">
                          Computed live from demo profiles via decimal.js engine
                        </CardDescription>
                      </div>
                      <Badge variant="blue">Annexures I–V</Badge>
                    </CardHeader>
                    <CardContent className="p-4 pt-3 space-y-2.5">
                      <div className="divide-y divide-[#E5E5EA]/70 border border-[#E5E5EA] rounded-[12px] overflow-hidden bg-white">
                        {previewCertificates.map((cert) => (
                          <div
                            key={cert.id}
                            className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 hover:bg-[#F5F5F7]/70 transition-colors"
                          >
                            <div className="space-y-1 min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-semibold text-xs text-[#1D1D1F]">
                                  {cert.title}
                                </span>
                                <Badge variant={cert.status === 'pending_ca_review' ? 'amber' : 'blue'}>
                                  {CERTIFICATE_STATUS_LABELS[cert.status]}
                                </Badge>
                              </div>
                              <div className="text-[11px] text-[#6E6E73] font-mono tabular-nums">
                                ₹ {formatINR(cert.totalAssetsINR)} ({cert.currencySymbol}
                                {formatFC(cert.totalAssetsFC)} {cert.currencyCode})
                              </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedProfile(cert.profileKey);
                                  setActiveTab('calculations');
                                }}
                                className="px-2.5 py-1 rounded-[8px] border border-[#E5E5EA] bg-white text-[11px] font-medium text-[#1D1D1F] hover:bg-[#F5F5F7] cursor-pointer"
                              >
                                Inspect Math
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedProfile(cert.profileKey);
                                  setActiveTab('certificate');
                                }}
                                className="px-2.5 py-1 rounded-[8px] bg-[#0071E3] text-white text-[11px] font-medium hover:bg-[#0077ED] cursor-pointer"
                              >
                                View Sheet
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </CardContent>
                  </Card>

                  <div className="space-y-3">
                    <Card>
                      <CardHeader className="p-3.5 pb-2">
                        <CardTitle className="text-xs font-semibold">Recent Clients</CardTitle>
                      </CardHeader>
                      <CardContent className="p-3.5 pt-0">
                        <ul className="divide-y divide-[#E5E5EA]/70 text-[11px]">
                          <li className="py-2 flex items-center justify-between gap-2">
                            <div>
                              <div className="font-semibold text-[#1D1D1F]">Aarav Demo Verma</div>
                              <div className="text-[#6E6E73] font-mono">Z9901122</div>
                            </div>
                            <Badge variant="outline" className="text-[10px]">Student</Badge>
                          </li>
                          <li className="py-2 flex items-center justify-between gap-2">
                            <div>
                              <div className="font-semibold text-[#1D1D1F]">Subramanian Demo Krishnan</div>
                              <div className="text-[#6E6E73] font-mono">T9911001</div>
                            </div>
                            <Badge variant="outline" className="text-[10px]">Tourist</Badge>
                          </li>
                        </ul>
                      </CardContent>
                    </Card>

                    <Card>
                      <CardHeader className="p-3.5 pb-2">
                        <CardTitle className="text-xs font-semibold">Activity Timeline</CardTitle>
                      </CardHeader>
                      <CardContent className="p-3.5 pt-1">
                        <ul className="space-y-2.5 text-[11px]">
                          <li className="relative pl-3.5">
                            <span aria-hidden="true" className="absolute left-0 top-1.5 w-1.5 h-1.5 rounded-full bg-[#0071E3]" />
                            <div className="font-medium text-[#1D1D1F]">FX rate confirmed (1 USD = ₹84.50)</div>
                            <div className="text-[10px] text-[#6E6E73] font-mono">CA Practice • Session</div>
                          </li>
                          <li className="relative pl-3.5">
                            <span aria-hidden="true" className="absolute left-0 top-1.5 w-1.5 h-1.5 rounded-full bg-[#D1D1D6]" />
                            <div className="font-medium text-[#1D1D1F]">Annexure IV loan isolated from Net Worth</div>
                            <div className="text-[10px] text-[#6E6E73] font-mono">Financial Engine</div>
                          </li>
                        </ul>
                      </CardContent>
                    </Card>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'calculations' && (
              <div className="landing-tab-panel space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-[#E5E5EA] rounded-[14px] p-3.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedProfile('student_visa')}
                      className={`px-3 py-1.5 rounded-[10px] text-xs font-medium cursor-pointer transition-colors ${
                        selectedProfile === 'student_visa'
                          ? 'bg-[#0071E3] text-white'
                          : 'bg-[#F5F5F7] text-[#1D1D1F] hover:bg-[#E8E8ED]'
                      }`}
                    >
                      Student Visa (USD)
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedProfile('tourist_visa')}
                      className={`px-3 py-1.5 rounded-[10px] text-xs font-medium cursor-pointer transition-colors ${
                        selectedProfile === 'tourist_visa'
                          ? 'bg-[#0071E3] text-white'
                          : 'bg-[#F5F5F7] text-[#1D1D1F] hover:bg-[#E8E8ED]'
                      }`}
                    >
                      Tourist Visa (GBP)
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => setRateBump((b) => !b)}
                    className="px-3 py-1.5 rounded-[10px] border border-[#0071E3]/25 bg-[#0071E3]/10 text-[#0071E3] text-xs font-medium hover:bg-[#0071E3]/15 cursor-pointer transition-colors"
                  >
                    Simulate FX Rate: 1 {activeModel.draft.currencyDetails.currencyCode} = ₹{activeRate.toFixed(2)} (Toggle)
                  </button>
                </div>

                <Card>
                  <CardContent className="p-0 overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Annexure Component</TableHead>
                          <TableHead>Treatment</TableHead>
                          <TableHead className="text-right">Amount (INR)</TableHead>
                          <TableHead className="text-right">
                            Equivalent ({activeModel.draft.currencyDetails.currencyCode})
                          </TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody className="tabular-nums text-xs">
                        <TableRow>
                          <TableCell className="font-medium">Annexure I — Immovable Property</TableCell>
                          <TableCell><Badge variant="emerald">Included in Net Worth</Badge></TableCell>
                          <TableCell className="text-right font-mono">
                            ₹ {formatINR(activeModel.report.perAnnexure.immovableProperties.effectiveINR)}
                          </TableCell>
                          <TableCell className="text-right font-mono">
                            {activeModel.draft.currencyDetails.currencySymbol}{' '}
                            {formatFC(activeModel.report.perAnnexure.immovableProperties.convertedFC)}
                          </TableCell>
                        </TableRow>
                        <TableRow>
                          <TableCell className="font-medium">Annexure II — Bank Balances &amp; FDs</TableCell>
                          <TableCell><Badge variant="emerald">Included in Net Worth</Badge></TableCell>
                          <TableCell className="text-right font-mono">
                            ₹ {formatINR(activeModel.report.perAnnexure.bankBalances.effectiveINR)}
                          </TableCell>
                          <TableCell className="text-right font-mono">
                            {activeModel.draft.currencyDetails.currencySymbol}{' '}
                            {formatFC(activeModel.report.perAnnexure.bankBalances.convertedFC)}
                          </TableCell>
                        </TableRow>
                        <TableRow>
                          <TableCell className="font-medium">Annexure V — Family Savings &amp; Securities</TableCell>
                          <TableCell><Badge variant="emerald">Included in Net Worth</Badge></TableCell>
                          <TableCell className="text-right font-mono">
                            ₹ {formatINR(activeModel.report.perAnnexure.familySavings.effectiveINR)}
                          </TableCell>
                          <TableCell className="text-right font-mono">
                            {activeModel.draft.currencyDetails.currencySymbol}{' '}
                            {formatFC(activeModel.report.perAnnexure.familySavings.convertedFC)}
                          </TableCell>
                        </TableRow>
                        <TableRow className="bg-[#0071E3]/[0.05] font-semibold">
                          <TableCell>Certified Total Sources / Net Worth (I + II + V)</TableCell>
                          <TableCell><Badge variant="blue">Deterministic Total</Badge></TableCell>
                          <TableCell className="text-right font-mono text-[#1D1D1F]">
                            ₹ {formatINR(activeModel.report.summary.totalAssetsINR)}
                          </TableCell>
                          <TableCell className="text-right font-mono text-[#0071E3]">
                            {activeModel.draft.currencyDetails.currencySymbol}{' '}
                            {formatFC(activeModel.report.summary.totalAssetsFC)}
                          </TableCell>
                        </TableRow>
                        <TableRow>
                          <TableCell className="font-medium">Annexure III — Annual Family Income</TableCell>
                          <TableCell><Badge variant="outline">Segregated (Excluded)</Badge></TableCell>
                          <TableCell className="text-right font-mono">
                            ₹ {formatINR(activeModel.report.summary.annualIncomeINR)}
                          </TableCell>
                          <TableCell className="text-right font-mono">
                            {activeModel.draft.currencyDetails.currencySymbol}{' '}
                            {formatFC(activeModel.report.summary.annualIncomeFC)}
                          </TableCell>
                        </TableRow>
                        <TableRow>
                          <TableCell className="font-medium">Annexure IV — Education Loan (Sanctioned)</TableCell>
                          <TableCell><Badge variant="amber">Quarantined</Badge></TableCell>
                          <TableCell className="text-right font-mono">
                            ₹ {formatINR(activeModel.report.summary.loanTotalINR)}
                          </TableCell>
                          <TableCell className="text-right font-mono">
                            {activeModel.draft.currencyDetails.currencySymbol}{' '}
                            {formatFC(activeModel.report.summary.loanTotalFC)}
                          </TableCell>
                        </TableRow>
                      </TableBody>
                    </Table>
                  </CardContent>
                </Card>

                <div className="rounded-[12px] border border-[#E5E5EA] bg-white px-4 py-3 text-xs text-[#6E6E73] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <span className="font-semibold text-[#1D1D1F]">Amount in Words: </span>
                    <span className="font-serif italic">{activeModel.report.totalAssetsWords}</span>
                  </div>
                  <Badge variant="blue" className="shrink-0">decimal.js Half-Up Precision</Badge>
                </div>
              </div>
            )}

            {activeTab === 'certificate' && (
              <div className="landing-tab-panel space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedProfile('student_visa')}
                      className={`px-3 py-1.5 rounded-[10px] text-xs font-medium cursor-pointer transition-colors ${
                        selectedProfile === 'student_visa'
                          ? 'bg-[#0071E3] text-white'
                          : 'bg-white border border-[#E5E5EA] text-[#1D1D1F] hover:bg-[#F5F5F7]'
                      }`}
                    >
                      Student Visa Certificate
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedProfile('tourist_visa')}
                      className={`px-3 py-1.5 rounded-[10px] text-xs font-medium cursor-pointer transition-colors ${
                        selectedProfile === 'tourist_visa'
                          ? 'bg-[#0071E3] text-white'
                          : 'bg-white border border-[#E5E5EA] text-[#1D1D1F] hover:bg-[#F5F5F7]'
                      }`}
                    >
                      Tourist / Net Worth Certificate
                    </button>
                  </div>
                  <span className="text-[11px] text-[#6E6E73]">
                    Live A4 component rendered directly from <code className="font-mono text-[#1D1D1F]">PrintableCertificateSheet</code>
                  </span>
                </div>

                <div className="max-h-[440px] overflow-y-auto rounded-[14px] border border-[#E5E5EA] bg-[#E8E8ED] p-3 sm:p-5">
                  <div className="origin-top">
                    <PrintableCertificateSheet context={activeModel.renderContext} />
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
