import React from 'react';
import { useWizard } from '../../../state/wizard-context.tsx';
import { validateIcaiUdin } from '../../../domain/validation/schemas.ts';
import { Input } from '../../../components/ui/input.tsx';
import { Select } from '../../../components/ui/select.tsx';
import { Badge } from '../../../components/ui/badge.tsx';

export const CADetailsStep: React.FC = () => {
  const { state, updateCADetails } = useWizard();
  const { caDetails, stepErrors } = state;
  const udinTrimmed = (caDetails.udin || '').trim();
  const udinCheck = udinTrimmed
    ? validateIcaiUdin(udinTrimmed, caDetails.membershipNumber)
    : null;

  return (
    <div className="p-6 sm:p-8 space-y-6">
      <div className="border-b border-[#E5E5EA] pb-5">
        <h2 className="text-xl font-semibold tracking-tight text-[#1D1D1F]">
          Chartered Accountant &amp; Firm Credentials
        </h2>
        <p className="text-xs sm:text-sm text-[#6E6E73] mt-1">
          Statutory signing details mandated by the Institute of Chartered Accountants of India (ICAI).
        </p>
      </div>

      {/* Practitioner Identity */}
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <h3 className="font-semibold text-sm text-[#1D1D1F]">Practitioner Identity</h3>
          <Badge variant="outline">ICAI Member</Badge>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[#1D1D1F] flex justify-between" htmlFor="caName">
              <span>CA Signing Name *</span>
              <span className="text-[#6E6E73] font-normal">As registered with ICAI</span>
            </label>
            <Input
              id="caName"
              value={caDetails.caName}
              onChange={(e) => updateCADetails({ caName: e.target.value })}
              placeholder="e.g. CA. Rajesh Sharma"
              aria-invalid={Boolean(stepErrors['caName'])}
              className={stepErrors['caName'] ? 'border-[#D70015] bg-[#FFECEF]/60' : ''}
            />
            {stepErrors['caName'] && (
              <p className="text-xs text-[#D70015] font-medium">{stepErrors['caName']}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[#1D1D1F]" htmlFor="capacity">
              Signing Capacity *
            </label>
            <Select
              id="capacity"
              value={caDetails.capacity}
              onChange={(e) =>
                updateCADetails({ capacity: e.target.value as 'individual' | 'partner' })
              }
            >
              <option value="individual">In Individual Capacity</option>
              <option value="partner">As a Partner of a Firm</option>
            </Select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[#1D1D1F] flex justify-between" htmlFor="membershipNumber">
              <span>ICAI Membership Number *</span>
              <span className="text-[#6E6E73] font-normal">4 to 8 numeric digits</span>
            </label>
            <Input
              id="membershipNumber"
              value={caDetails.membershipNumber}
              onChange={(e) => updateCADetails({ membershipNumber: e.target.value })}
              placeholder="e.g. 123456"
              aria-invalid={Boolean(stepErrors['membershipNumber'])}
              className={`font-mono ${stepErrors['membershipNumber'] ? 'border-[#D70015] bg-[#FFECEF]/60' : ''}`}
            />
            {stepErrors['membershipNumber'] && (
              <p className="text-xs text-[#D70015] font-medium">{stepErrors['membershipNumber']}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[#1D1D1F] flex justify-between" htmlFor="firmRegistrationNumber">
              <span>
                Firm Registration Number (FRN){caDetails.capacity === 'partner' ? ' *' : ''}
              </span>
              <span className="text-[#6E6E73] font-normal">
                {caDetails.capacity === 'partner' ? 'Mandatory for Partners' : 'Optional for Sole Proprietor'}
              </span>
            </label>
            <Input
              id="firmRegistrationNumber"
              value={caDetails.firmRegistrationNumber}
              onChange={(e) => updateCADetails({ firmRegistrationNumber: e.target.value })}
              placeholder="e.g. 012345N"
              aria-invalid={Boolean(stepErrors['firmRegistrationNumber'])}
              className={`font-mono ${stepErrors['firmRegistrationNumber'] ? 'border-[#D70015] bg-[#FFECEF]/60' : ''}`}
            />
            {stepErrors['firmRegistrationNumber'] && (
              <p className="text-xs text-[#D70015] font-medium">{stepErrors['firmRegistrationNumber']}</p>
            )}
          </div>
        </div>
      </div>

      {/* Firm Registration & Office */}
      <div className="space-y-4 pt-5 border-t border-[#E5E5EA]">
        <div className="flex items-center gap-2">
          <h3 className="font-semibold text-sm text-[#1D1D1F]">Firm Registration &amp; Office</h3>
          <Badge variant="outline">Office Details</Badge>
        </div>

        <div className="grid grid-cols-1 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[#1D1D1F]" htmlFor="firmName">
              Firm Name *
            </label>
            <Input
              id="firmName"
              value={caDetails.firmName}
              onChange={(e) => updateCADetails({ firmName: e.target.value })}
              placeholder="e.g. R. Sharma & Associates"
              aria-invalid={Boolean(stepErrors['firmName'])}
              className={stepErrors['firmName'] ? 'border-[#D70015] bg-[#FFECEF]/60' : ''}
            />
            {stepErrors['firmName'] && (
              <p className="text-xs text-[#D70015] font-medium">{stepErrors['firmName']}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[#1D1D1F]" htmlFor="registeredAddress">
              Registered Office Address *
            </label>
            <Input
              id="registeredAddress"
              value={caDetails.registeredAddress}
              onChange={(e) => updateCADetails({ registeredAddress: e.target.value })}
              placeholder="e.g. 101 Corporate Chambers, Financial District, Hyderabad 500032"
              aria-invalid={Boolean(stepErrors['registeredAddress'])}
              className={stepErrors['registeredAddress'] ? 'border-[#D70015] bg-[#FFECEF]/60' : ''}
            />
            {stepErrors['registeredAddress'] && (
              <p className="text-xs text-[#D70015] font-medium">{stepErrors['registeredAddress']}</p>
            )}
          </div>
        </div>
      </div>

      {/* Issuance Metadata */}
      <div className="space-y-4 pt-5 border-t border-[#E5E5EA]">
        <div className="flex items-center gap-2">
          <h3 className="font-semibold text-sm text-[#1D1D1F]">Issuance Metadata &amp; UDIN</h3>
          <Badge variant="outline">R-UDIN-001</Badge>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[#1D1D1F]" htmlFor="place">
              Place of Issuance *
            </label>
            <Input
              id="place"
              value={caDetails.place}
              onChange={(e) => updateCADetails({ place: e.target.value })}
              placeholder="e.g. Hyderabad"
              aria-invalid={Boolean(stepErrors['place'])}
              className={stepErrors['place'] ? 'border-[#D70015] bg-[#FFECEF]/60' : ''}
            />
            {stepErrors['place'] && (
              <p className="text-xs text-[#D70015] font-medium">{stepErrors['place']}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[#1D1D1F]" htmlFor="dateOfReport">
              Date of Report *
            </label>
            <Input
              id="dateOfReport"
              type="date"
              value={caDetails.dateOfReport}
              onChange={(e) => updateCADetails({ dateOfReport: e.target.value })}
              aria-invalid={Boolean(stepErrors['dateOfReport'])}
              className={stepErrors['dateOfReport'] ? 'border-[#D70015] bg-[#FFECEF]/60' : ''}
            />
            {stepErrors['dateOfReport'] && (
              <p className="text-xs text-[#D70015] font-medium">{stepErrors['dateOfReport']}</p>
            )}
          </div>

          <div className="space-y-1.5 md:col-span-2">
            <label className="text-xs font-medium text-[#1D1D1F] flex flex-wrap justify-between gap-2" htmlFor="udin">
              <span>UDIN (Unique Document Identification Number)</span>
              <span className="text-[#6E6E73] font-normal">
                Optional in Draft Mode; mandatory 18-char ICAI format for Final Export (Manual Entry — Unverified)
              </span>
            </label>
            <Input
              id="udin"
              maxLength={18}
              value={caDetails.udin}
              onChange={(e) => updateCADetails({ udin: e.target.value.toUpperCase() })}
              placeholder="e.g. 26123456AAAA123456 (2-digit year + 6-digit membership + 10 alphanumeric)"
              className={`font-mono uppercase ${
                udinCheck && !udinCheck.valid ? 'border-[#D99B26] bg-[#FFF6E5]/50' : ''
              }`}
            />
            {udinCheck && (
              <p
                className={`text-xs font-medium ${
                  udinCheck.valid ? 'text-[#1E7E34]' : 'text-[#9A5B00]'
                }`}
              >
                {udinCheck.valid
                  ? `Syntax matches 18-character ICAI format (${udinCheck.normalized}). Not verified via ICAI UDIN Portal API.`
                  : udinCheck.message}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
