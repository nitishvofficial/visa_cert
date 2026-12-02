import React, { useMemo, useState } from 'react';
import { FilePlus2, Pencil, Plus, Search, Trash2, User } from 'lucide-react';
import { useWorkspace } from '../../state/workspace-context.tsx';
import type { CertificateType } from '../../state/types.ts';
import type { ClientProfile } from '../../infrastructure/storage/workspace-store.ts';
import { Button } from '../../components/ui/button.tsx';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui/card.tsx';
import { Input } from '../../components/ui/input.tsx';
import { Select } from '../../components/ui/select.tsx';
import { Badge } from '../../components/ui/badge.tsx';
import { ConfirmDialog } from '../../components/ui/confirm-dialog.tsx';
import { CERTIFICATE_STATUS_LABELS, formatFC } from '../../domain/rules/certificate-rules.ts';

export const ClientsView: React.FC = () => {
  const {
    workspace,
    createOrUpdateClient,
    deleteClient,
    createCertificateForClient,
    openCertificateInWizard,
  } = useWorkspace();

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | CertificateType>('all');
  const [selectedClientId, setSelectedClientId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [clientToDelete, setClientToDelete] = useState<{ id: string; displayName: string } | null>(null);

  const [displayName, setDisplayName] = useState('');
  const [primaryPassport, setPrimaryPassport] = useState('');
  const [cityOrAddress, setCityOrAddress] = useState('');
  const [preferredCertificateType, setPreferredCertificateType] =
    useState<CertificateType>('student_visa');
  const [formOpen, setFormOpen] = useState(false);

  const filteredClients = useMemo(() => {
    const q = search.trim().toLowerCase();
    return workspace.clients.filter((c) => {
      const matchesQ =
        !q ||
        c.displayName.toLowerCase().includes(q) ||
        c.primaryPassport.toLowerCase().includes(q) ||
        c.cityOrAddress.toLowerCase().includes(q);
      const matchesType =
        typeFilter === 'all' || c.preferredCertificateType === typeFilter;
      return matchesQ && matchesType;
    });
  }, [workspace.clients, search, typeFilter]);

  const selectedClient = workspace.clients.find((c) => c.id === selectedClientId) || null;
  const selectedClientCerts = workspace.certificates.filter(
    (cert) => cert.clientId === selectedClientId
  );

  const openCreateForm = () => {
    setEditingId(undefined);
    setDisplayName('');
    setPrimaryPassport('');
    setCityOrAddress('');
    setPreferredCertificateType('student_visa');
    setFormOpen(true);
  };

  const openEditForm = (client: ClientProfile) => {
    setEditingId(client.id);
    setDisplayName(client.displayName);
    setPrimaryPassport(client.primaryPassport);
    setCityOrAddress(client.cityOrAddress);
    setPreferredCertificateType(client.preferredCertificateType);
    setFormOpen(true);
  };

  const handleSaveClient = (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) return;
    const saved = createOrUpdateClient({
      id: editingId,
      displayName: displayName.trim(),
      primaryPassport: primaryPassport.trim().toUpperCase(),
      cityOrAddress: cityOrAddress.trim(),
      preferredCertificateType,
    });
    setSelectedClientId(saved.id);
    setFormOpen(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-[#1D1D1F]">
            Client Directory
          </h2>
          <p className="text-xs sm:text-sm text-[#6E6E73] mt-0.5">
            Manage client profiles and maintain independent financial snapshots per certificate.
          </p>
        </div>
        <Button type="button" onClick={openCreateForm}>
          <Plus className="w-4 h-4" />
          Add Client
        </Button>
      </div>

      {formOpen && (
        <Card>
          <CardHeader>
            <CardTitle>{editingId ? 'Edit Client Profile' : 'New Client Profile'}</CardTitle>
            <CardDescription>
              Stored in session workspace (synced to your practitioner account when signed in).
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSaveClient} className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#1D1D1F]" htmlFor="cName">
                  Applicant / Family Name *
                </label>
                <Input
                  id="cName"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="e.g. Aarav Verma"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#1D1D1F]" htmlFor="cPassport">
                  Primary Passport Number
                </label>
                <Input
                  id="cPassport"
                  value={primaryPassport}
                  onChange={(e) => setPrimaryPassport(e.target.value.toUpperCase())}
                  placeholder="e.g. Z1234567"
                  className="font-mono uppercase"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#1D1D1F]" htmlFor="cAddr">
                  Residential Address / City
                </label>
                <Input
                  id="cAddr"
                  value={cityOrAddress}
                  onChange={(e) => setCityOrAddress(e.target.value)}
                  placeholder="e.g. Madhapur, Hyderabad"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#1D1D1F]" htmlFor="cType">
                  Primary Certificate Type
                </label>
                <Select
                  id="cType"
                  value={preferredCertificateType}
                  onChange={(e) =>
                    setPreferredCertificateType(e.target.value as CertificateType)
                  }
                >
                  <option value="student_visa">Student Visa (Financial Capacity)</option>
                  <option value="tourist_visa">Tourist Visa (Net Worth)</option>
                </Select>
              </div>
              <div className="md:col-span-2 flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit">Save Client</Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2">
          <CardHeader>
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#86868B] absolute left-3.5 top-3" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search clients by name, passport, or address..."
                  className="pl-9"
                />
              </div>
              <Select
                value={typeFilter}
                onChange={(e) =>
                  setTypeFilter(e.target.value as 'all' | CertificateType)
                }
                className="sm:w-48"
              >
                <option value="all">All Certificate Types</option>
                <option value="student_visa">Student Visa</option>
                <option value="tourist_visa">Tourist Visa</option>
              </Select>
            </div>
          </CardHeader>
          <CardContent>
            {filteredClients.length === 0 ? (
              <div className="py-10 text-center text-sm text-[#6E6E73] border border-dashed border-[#E5E5EA] rounded-[14px] bg-[#F5F5F7]/40">
                No matching clients found. Add a client or save an active certificate draft.
              </div>
            ) : (
              <div className="divide-y divide-[#E5E5EA]/70 border border-[#E5E5EA] rounded-[14px] overflow-hidden">
                {filteredClients.map((client) => (
                  <div
                    key={client.id}
                    onClick={() => setSelectedClientId(client.id)}
                    className={`p-4 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 cursor-pointer transition-colors ${
                      selectedClientId === client.id
                        ? 'bg-[#0071E3]/8'
                        : 'hover:bg-[#F5F5F7]/70'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-[10px] bg-[#F5F5F7] border border-[#E5E5EA] text-[#1D1D1F] flex items-center justify-center shrink-0">
                        <User className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="font-semibold text-sm text-[#1D1D1F] truncate">
                          {client.displayName}
                        </div>
                        <div className="text-xs text-[#6E6E73] truncate">
                          {client.primaryPassport || 'No passport'} •{' '}
                          {client.cityOrAddress || 'No address'}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <Badge variant="outline">
                        {client.preferredCertificateType === 'student_visa'
                          ? 'Student'
                          : 'Tourist'}
                      </Badge>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={(e) => {
                          e.stopPropagation();
                          openEditForm(client);
                        }}
                        title="Edit Client"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={(e) => {
                          e.stopPropagation();
                          setClientToDelete({ id: client.id, displayName: client.displayName });
                        }}
                        aria-label={`Delete client ${client.displayName}`}
                        title="Delete Client"
                      >
                        <Trash2 className="w-3.5 h-3.5 text-[#D70015]" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Client Details &amp; Certificates</CardTitle>
            <CardDescription>
              Select a client to view or start certificates.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {!selectedClient ? (
              <p className="text-xs text-[#6E6E73]">
                Click any client row on the left to inspect associated certificates.
              </p>
            ) : (
              <div className="space-y-4">
                <div className="p-3.5 rounded-[12px] bg-[#F5F5F7] border border-[#E5E5EA] space-y-1 text-xs">
                  <div className="font-semibold text-sm text-[#1D1D1F]">
                    {selectedClient.displayName}
                  </div>
                  <div className="font-mono text-[#6E6E73]">
                    Passport: {selectedClient.primaryPassport || '—'}
                  </div>
                  <div className="text-[#6E6E73]">
                    Address: {selectedClient.cityOrAddress || '—'}
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    onClick={() =>
                      createCertificateForClient(selectedClient.id, 'student_visa')
                    }
                  >
                    <FilePlus2 className="w-3.5 h-3.5" />
                    New Student Cert
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      createCertificateForClient(selectedClient.id, 'tourist_visa')
                    }
                  >
                    <FilePlus2 className="w-3.5 h-3.5" />
                    New Tourist Cert
                  </Button>
                </div>

                <div className="space-y-2 pt-3 border-t border-[#E5E5EA]">
                  <div className="text-xs font-semibold text-[#1D1D1F]">
                    Associated Certificates ({selectedClientCerts.length})
                  </div>
                  {selectedClientCerts.length === 0 ? (
                    <p className="text-xs text-[#6E6E73]">
                      No saved certificate snapshots yet for this client.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {selectedClientCerts.map((cert) => (
                        <div
                          key={cert.id}
                          className="p-3 rounded-[12px] border border-[#E5E5EA] bg-white flex items-center justify-between gap-2 text-xs"
                        >
                          <div>
                            <div className="font-medium text-[#1D1D1F]">
                              {CERTIFICATE_STATUS_LABELS[cert.status]}
                            </div>
                            <div className="font-mono text-[#6E6E73] tabular-nums">
                              {cert.currencySymbol}
                              {formatFC(cert.totalAssetsFC)} {cert.currencyCode}
                            </div>
                          </div>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => openCertificateInWizard(cert.id)}
                          >
                            Open
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <ConfirmDialog
        open={Boolean(clientToDelete)}
        title="Delete Client Profile"
        description={
          clientToDelete
            ? `Delete client "${clientToDelete.displayName}" and their saved snapshots?`
            : ''
        }
        confirmLabel="Delete Client"
        variant="destructive"
        onConfirm={() => {
          if (clientToDelete) {
            deleteClient(clientToDelete.id);
            setClientToDelete(null);
          }
        }}
        onCancel={() => setClientToDelete(null)}
      />
    </div>
  );
};
