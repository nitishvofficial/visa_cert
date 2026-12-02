import React, { useState } from 'react';
import { Download, Lock, Shield, Trash2, Upload } from 'lucide-react';
import { useWorkspace } from '../../state/workspace-context.tsx';
import type { EncryptedBundle } from '../../infrastructure/crypto/encrypted-export.ts';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui/card.tsx';
import { Button } from '../../components/ui/button.tsx';
import { Input } from '../../components/ui/input.tsx';
import { Badge } from '../../components/ui/badge.tsx';
import { ConfirmDialog } from '../../components/ui/confirm-dialog.tsx';

export const SettingsView: React.FC = () => {
  const {
    workspace,
    setIndexedDbConsent,
    setSessionTimeoutMinutes,
    exportEncryptedWorkspaceBackup,
    importEncryptedWorkspaceBackup,
    purgeAllWorkspaceData,
  } = useWorkspace();

  const [exportPassphrase, setExportPassphrase] = useState('');
  const [importPassphrase, setImportPassphrase] = useState('');
  const [importFile, setImportFile] = useState<File | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showPurgeDialog, setShowPurgeDialog] = useState(false);

  const handleEncryptedExport = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMessage(null);
    setErrorMessage(null);
    try {
      const bundle = await exportEncryptedWorkspaceBackup(exportPassphrase);
      const blob = new Blob([JSON.stringify(bundle, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `visacert-backup-${new Date().toISOString().slice(0, 10)}.enc.json`;
      a.click();
      URL.revokeObjectURL(url);
      setExportPassphrase('');
      setStatusMessage('Encrypted AES-256-GCM workspace backup downloaded.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Encryption failed.');
    }
  };

  const handleEncryptedImport = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMessage(null);
    setErrorMessage(null);
    if (!importFile) {
      setErrorMessage('Select an encrypted .enc.json backup file first.');
      return;
    }
    try {
      const text = await importFile.text();
      const parsed = JSON.parse(text) as EncryptedBundle;
      await importEncryptedWorkspaceBackup(parsed, importPassphrase);
      setImportPassphrase('');
      setImportFile(null);
      setStatusMessage('Encrypted workspace backup decrypted and restored into session.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Import failed.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold tracking-tight text-[#1D1D1F]">
          Security, Privacy &amp; Local Storage Settings
        </h2>
        <p className="text-xs sm:text-sm text-[#6E6E73] mt-0.5">
          Manage browser storage consent, inactivity timeout, encrypted backups, and audit history.
        </p>
      </div>

      {statusMessage && (
        <div
          role="status"
          aria-live="polite"
          className="p-3.5 rounded-[12px] bg-[#EAF7ED] border border-[#C6EBD0] text-xs text-[#1E7E34] font-medium"
        >
          {statusMessage}
        </div>
      )}
      {errorMessage && (
        <div
          role="alert"
          className="p-3.5 rounded-[12px] bg-[#FFECEF] border border-[#F7C6CC] text-xs text-[#D70015] font-medium"
        >
          {errorMessage}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Shield className="w-4 h-4 text-[#1D1D1F]" />
              <CardTitle>Privacy &amp; Storage Guarantees</CardTitle>
            </div>
            <CardDescription>
              Strict adherence to NFR-PRIV-001 and R-STORE-001.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-xs text-[#1D1D1F]">
            <ul className="space-y-1.5 list-disc pl-5 text-[#6E6E73]">
              <li>
                Active draft persists only in <code className="font-mono text-[#1D1D1F]">sessionStorage</code> (<code className="font-mono text-[#1D1D1F]">visacert_draft</code>). Zero <code className="font-mono text-[#1D1D1F]">localStorage</code> writes.
              </li>
              <li>
                <code className="font-mono text-[#1D1D1F]">sessionStorage</code> is plaintext in browser tab memory and is NOT automatically encrypted.
              </li>
              <li>
                Zero remote telemetry or external analytics tracking.
              </li>
            </ul>

            <div className="pt-3 border-t border-[#E5E5EA] flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
              <div>
                <div className="font-semibold text-[#1D1D1F]">
                  Inactivity Session Timeout (Minutes)
                </div>
                <div className="text-[#6E6E73]">
                  Automatically clears dirty drafts after inactivity.
                </div>
              </div>
              <Input
                type="number"
                min={5}
                max={240}
                aria-label="Inactivity Session Timeout (Minutes)"
                value={workspace.sessionTimeoutMinutes}
                onChange={(e) =>
                  setSessionTimeoutMinutes(Number(e.target.value) || 30)
                }
                className="w-full sm:w-24 font-mono text-right"
              />
            </div>

            <div className="pt-3 border-t border-[#E5E5EA] flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
              <div>
                <div className="font-semibold text-[#1D1D1F]">
                  IndexedDB Consent for Large Evidence Blobs
                </div>
                <div className="text-[#6E6E73]">
                  Only stores binary attachments when explicitly opted in.
                </div>
              </div>
              <Button
                type="button"
                size="sm"
                variant={workspace.indexedDbConsentGranted ? 'outline' : 'default'}
                onClick={() =>
                  setIndexedDbConsent(!workspace.indexedDbConsentGranted)
                }
                className="w-full sm:w-auto shrink-0"
              >
                {workspace.indexedDbConsentGranted ? 'Enabled' : 'Disabled'}
              </Button>
            </div>

            <div className="pt-3 border-t border-[#E5E5EA]">
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={() => setShowPurgeDialog(true)}
              >
                <Trash2 className="w-4 h-4" />
                Purge All Local Workspace &amp; Evidence Data
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Encrypted Backup Export / Import (Web Crypto API) */}
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-[#1D1D1F]" />
              <CardTitle>Encrypted Backup Export &amp; Restore</CardTitle>
            </div>
            <CardDescription>
              Client-side PBKDF2 + AES-256-GCM encryption via browser Web Crypto API.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <form onSubmit={handleEncryptedExport} className="space-y-2.5">
              <label className="text-xs font-medium text-[#1D1D1F]" htmlFor="expPass">
                Export Encrypted Backup (Passphrase ≥ 8 chars)
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <Input
                  id="expPass"
                  type="password"
                  value={exportPassphrase}
                  onChange={(e) => setExportPassphrase(e.target.value)}
                  placeholder="Enter encryption passphrase"
                />
                <Button type="submit" size="sm" className="w-full sm:w-auto shrink-0">
                  <Download className="w-4 h-4" />
                  Export
                </Button>
              </div>
            </form>

            <form
              onSubmit={handleEncryptedImport}
              className="space-y-2.5 pt-4 border-t border-[#E5E5EA]"
            >
              <label className="text-xs font-medium text-[#1D1D1F]" htmlFor="impFile">
                Restore from Encrypted Backup (.enc.json)
              </label>
              <input
                id="impFile"
                type="file"
                accept=".json"
                onChange={(e) => setImportFile(e.target.files?.[0] || null)}
                className="block w-full text-xs text-[#6E6E73] file:mr-3 file:py-1.5 file:px-3 file:rounded-[10px] file:border file:border-[#E5E5EA] file:bg-[#F5F5F7] file:text-xs file:font-medium file:text-[#1D1D1F] hover:file:bg-[#E8E8ED] cursor-pointer"
              />
              <div className="flex flex-col sm:flex-row gap-2">
                <Input
                  id="impPass"
                  type="password"
                  aria-label="Decryption passphrase for encrypted backup restore"
                  value={importPassphrase}
                  onChange={(e) => setImportPassphrase(e.target.value)}
                  placeholder="Decryption passphrase"
                />
                <Button type="submit" size="sm" variant="outline" className="w-full sm:w-auto shrink-0">
                  <Upload className="w-4 h-4" />
                  Restore
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>

      {/* Exchange Rate History & Audit Trail */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Exchange Rate History ({workspace.exchangeRateHistory.length})</CardTitle>
            <CardDescription>Logged FX configurations during this session.</CardDescription>
          </CardHeader>
          <CardContent>
            {workspace.exchangeRateHistory.length === 0 ? (
              <p className="text-xs text-[#6E6E73]">No FX rate entries logged yet.</p>
            ) : (
              <div className="divide-y divide-[#E5E5EA]/70 text-xs">
                {workspace.exchangeRateHistory.map((fx, i) => (
                  <div key={i} className="py-2.5 flex justify-between gap-2">
                    <div>
                      <span className="font-mono font-semibold text-[#1D1D1F]">
                        1 {fx.currencyCode} = ₹{fx.exchangeRateINR}
                      </span>
                      <div className="text-[#6E6E73]">{fx.source}</div>
                    </div>
                    <Badge variant="outline">{fx.effectiveDate}</Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Append-Only Audit Trail ({workspace.auditTrail.length})</CardTitle>
            <CardDescription>Traceable log of workspace and review actions.</CardDescription>
          </CardHeader>
          <CardContent className="max-h-72 overflow-y-auto">
            {workspace.auditTrail.length === 0 ? (
              <p className="text-xs text-[#6E6E73]">No audit events recorded yet.</p>
            ) : (
              <div className="divide-y divide-[#E5E5EA]/70 text-xs">
                {workspace.auditTrail.map((ev) => (
                  <div key={ev.id} className="py-2.5 space-y-0.5">
                    <div className="flex justify-between gap-2">
                      <span className="font-semibold text-[#1D1D1F]">{ev.action}</span>
                      <span className="font-mono text-[11px] text-[#6E6E73]">
                        {new Date(ev.timestamp).toLocaleString()}
                      </span>
                    </div>
                    <div className="text-[#6E6E73]">{ev.summary}</div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <ConfirmDialog
        open={showPurgeDialog}
        title="Purge All Local Workspace & Evidence Data"
        description="Permanently delete all session drafts, clients, certificates, audit logs, and IndexedDB evidence attachments?"
        confirmLabel="Purge All Data"
        variant="destructive"
        onConfirm={async () => {
          setShowPurgeDialog(false);
          await purgeAllWorkspaceData();
          setStatusMessage('All local session and IndexedDB data purged.');
        }}
        onCancel={() => setShowPurgeDialog(false)}
      />
    </div>
  );
};
