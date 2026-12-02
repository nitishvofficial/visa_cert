import React from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { useWizard } from '../../../state/wizard-context.tsx';
import { Input } from '../../../components/ui/input.tsx';
import { Select } from '../../../components/ui/select.tsx';
import { Button } from '../../../components/ui/button.tsx';
import { Badge } from '../../../components/ui/badge.tsx';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../../../components/ui/table.tsx';
import { generateSecureId } from '../../../infrastructure/crypto/encrypted-export.ts';

export const ClientStep: React.FC = () => {
  const {
    state,
    updateStudentClientDetails,
    updateTouristClientDetails,
  } = useWizard();

  const {
    certificateType,
    studentClientDetails,
    touristClientDetails,
    stepErrors,
  } = state;

  const errorEntries = Object.entries(stepErrors);

  return (
    <div className="p-6 sm:p-8 space-y-6">
      <div className="border-b border-[#E5E5EA] pb-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-[#1D1D1F]">
            {certificateType === 'student_visa'
              ? 'Student Applicant Information'
              : 'Tourist Visa Applicants & Host Inviter Details'}
          </h2>
          <p className="text-sm text-[#6E6E73] mt-1">
            Personal credentials, passport details, and sponsorship / inviter profile.
          </p>
        </div>
        <Badge variant="navy">
          {certificateType === 'student_visa' ? 'Student Visa' : 'Tourist Visa'}
        </Badge>
      </div>

      {errorEntries.length > 0 && (
        <div
          role="alert"
          className="p-4 rounded-[14px] border border-[#F7C6CC] bg-[#FFECEF] text-[#D70015] text-xs space-y-1"
        >
          <div className="font-semibold">
            Please resolve the following required fields before continuing:
          </div>
          <ul className="list-disc pl-5 space-y-0.5">
            {errorEntries.map(([key, msg]) => (
              <li key={key}>{msg}</li>
            ))}
          </ul>
        </div>
      )}

      {certificateType === 'student_visa' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#1D1D1F] flex justify-between" htmlFor="applicantName">
              <span>Applicant Full Name *</span>
              <span className="text-[#86868B] font-normal">As per Passport</span>
            </label>
            <Input
              id="applicantName"
              value={studentClientDetails.applicantName}
              onChange={(e) =>
                updateStudentClientDetails({ applicantName: e.target.value })
              }
              placeholder="e.g. Aarav Kumar"
              className={stepErrors['applicantName'] ? 'border-[#D70015] bg-[#FFECEF]/60' : ''}
            />
            {stepErrors['applicantName'] && (
              <p className="text-xs text-[#D70015] font-medium">{stepErrors['applicantName']}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#1D1D1F]" htmlFor="relationshipPrefix">
              Relationship Prefix *
            </label>
            <Select
              id="relationshipPrefix"
              value={studentClientDetails.relationshipPrefix}
              onChange={(e) =>
                updateStudentClientDetails({
                  relationshipPrefix: e.target.value as 'S/o' | 'D/o' | 'W/o',
                })
              }
            >
              <option value="S/o">S/o (Son of)</option>
              <option value="D/o">D/o (Daughter of)</option>
              <option value="W/o">W/o (Wife of)</option>
            </Select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#1D1D1F]" htmlFor="relativeName">
              {studentClientDetails.relationshipPrefix === 'W/o'
                ? "Husband's Full Name *"
                : "Father's Full Name *"}
            </label>
            <Input
              id="relativeName"
              value={studentClientDetails.relativeName}
              onChange={(e) =>
                updateStudentClientDetails({ relativeName: e.target.value })
              }
              placeholder={
                studentClientDetails.relationshipPrefix === 'W/o'
                  ? 'e.g. Rajesh Kumar'
                  : 'e.g. Suresh Kumar'
              }
              className={stepErrors['relativeName'] ? 'border-[#D70015] bg-[#FFECEF]/60' : ''}
            />
            {stepErrors['relativeName'] && (
              <p className="text-xs text-[#D70015] font-medium">{stepErrors['relativeName']}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#1D1D1F]" htmlFor="passportNumber">
              Passport Number *
            </label>
            <Input
              id="passportNumber"
              value={studentClientDetails.passportNumber}
              onChange={(e) =>
                updateStudentClientDetails({
                  passportNumber: e.target.value.toUpperCase(),
                })
              }
              placeholder="e.g. Z1234567"
              className={`font-mono uppercase ${
                stepErrors['passportNumber'] ? 'border-[#D70015] bg-[#FFECEF]/60' : ''
              }`}
            />
            {stepErrors['passportNumber'] && (
              <p className="text-xs text-[#D70015] font-medium">{stepErrors['passportNumber']}</p>
            )}
          </div>

          <div className="space-y-1.5 md:col-span-2">
            <label className="text-xs font-semibold text-[#1D1D1F]" htmlFor="residentialAddress">
              Permanent Indian Residential Address *
            </label>
            <Input
              id="residentialAddress"
              value={studentClientDetails.residentialAddress}
              onChange={(e) =>
                updateStudentClientDetails({ residentialAddress: e.target.value })
              }
              placeholder="e.g. Flat 402, Green Towers, Bengaluru 560001"
              className={stepErrors['residentialAddress'] ? 'border-[#D70015] bg-[#FFECEF]/60' : ''}
            />
            {stepErrors['residentialAddress'] && (
              <p className="text-xs text-[#D70015] font-medium">
                {stepErrors['residentialAddress']}
              </p>
            )}
          </div>

          <div className="md:col-span-2 p-4 rounded-[14px] border border-[#E5E5EA] bg-[#F5F5F7] flex flex-col sm:flex-row sm:items-center justify-between gap-4 mt-2">
            <div>
              <div className="text-sm font-semibold text-[#1D1D1F]">
                Sanctioned Education Loan Facility (SR-COND-001)
              </div>
              <p className="text-xs text-[#6E6E73] mt-0.5">
                If availed, enables Annexure IV quarantined under <span className="font-semibold">[Pending CA Review]</span> per R-LOAN-001.
              </p>
            </div>
            <div className="flex items-center gap-5 shrink-0">
              <label className="flex items-center gap-2 text-xs font-semibold text-[#1D1D1F] cursor-pointer">
                <input
                  type="radio"
                  name="loanAvailed"
                  checked={studentClientDetails.educationLoanAvailed}
                  onChange={() =>
                    updateStudentClientDetails({ educationLoanAvailed: true })
                  }
                />
                Yes (Enable Annexure IV)
              </label>
              <label className="flex items-center gap-2 text-xs font-semibold text-[#1D1D1F] cursor-pointer">
                <input
                  type="radio"
                  name="loanAvailed"
                  checked={!studentClientDetails.educationLoanAvailed}
                  onChange={() =>
                    updateStudentClientDetails({ educationLoanAvailed: false })
                  }
                />
                No
              </label>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Multi-Applicant Table (R-APP-001) */}
          <div className="space-y-3">
            <div className="flex flex-wrap justify-between items-center gap-2">
              <div className="flex items-center gap-2">
                <h3 className="font-semibold text-sm text-[#1D1D1F]">
                  Applicants / Invitees List (R-APP-001)
                </h3>
                <Badge variant="outline">Multi-Applicant Supported</Badge>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  updateTouristClientDetails({
                    applicants: [
                      ...touristClientDetails.applicants,
                      {
                        id: generateSecureId('app'),
                        fullName: '',
                        relationshipToInviter: 'Mother',
                        passportNumber: '',
                      },
                    ],
                  });
                }}
              >
                <Plus className="w-4 h-4" />
                Add Applicant
              </Button>
            </div>

            <Table className="min-w-[680px]">
              <TableHeader>
                <TableRow>
                  <TableHead>Applicant Full Name *</TableHead>
                  <TableHead>Relationship to Inviter *</TableHead>
                  <TableHead>Passport Number *</TableHead>
                  <TableHead className="w-16 text-center">Remove</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {touristClientDetails.applicants.map((app, idx) => (
                  <TableRow key={app.id}>
                    <TableCell>
                      <Input
                        value={app.fullName}
                        aria-label={`Applicant ${idx + 1} full name`}
                        onChange={(e) => {
                          const apps = [...touristClientDetails.applicants];
                          apps[idx] = { ...app, fullName: e.target.value };
                          updateTouristClientDetails({ applicants: apps });
                        }}
                        placeholder="e.g. Mr. Nagasiva Reddy"
                        className={`h-9 ${
                          stepErrors[`applicants.${idx}.fullName`] ? 'border-[#D70015]' : ''
                        }`}
                      />
                    </TableCell>
                    <TableCell>
                      <Input
                        value={app.relationshipToInviter}
                        aria-label={`Applicant ${idx + 1} relationship to inviter`}
                        onChange={(e) => {
                          const apps = [...touristClientDetails.applicants];
                          apps[idx] = {
                            ...app,
                            relationshipToInviter: e.target.value,
                          };
                          updateTouristClientDetails({ applicants: apps });
                        }}
                        placeholder="e.g. Father, Mother, Spouse"
                        className={`h-9 ${
                          stepErrors[`applicants.${idx}.relationshipToInviter`]
                            ? 'border-[#D70015]'
                            : ''
                        }`}
                      />
                    </TableCell>
                    <TableCell>
                      <Input
                        value={app.passportNumber}
                        aria-label={`Applicant ${idx + 1} passport number`}
                        onChange={(e) => {
                          const apps = [...touristClientDetails.applicants];
                          apps[idx] = {
                            ...app,
                            passportNumber: e.target.value.toUpperCase(),
                          };
                          updateTouristClientDetails({ applicants: apps });
                        }}
                        placeholder="e.g. T8790888"
                        className={`h-9 font-mono uppercase ${
                          stepErrors[`applicants.${idx}.passportNumber`]
                            ? 'border-[#D70015]'
                            : ''
                        }`}
                      />
                    </TableCell>
                    <TableCell className="text-center">
                      <Button
                        type="button"
                        variant="destructive"
                        size="icon"
                        disabled={touristClientDetails.applicants.length <= 1}
                        onClick={() => {
                          if (touristClientDetails.applicants.length > 1) {
                            updateTouristClientDetails({
                              applicants: touristClientDetails.applicants.filter(
                                (a) => a.id !== app.id
                              ),
                            });
                          }
                        }}
                        title="Remove Applicant"
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {/* Residence & Visit Purpose */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 border-t border-[#E5E5EA]">
            <div className="space-y-1.5 md:col-span-2">
              <label className="text-xs font-semibold text-[#1D1D1F]" htmlFor="permanentAddress">
                Permanent Residential Address in India *
              </label>
              <Input
                id="permanentAddress"
                value={touristClientDetails.permanentAddress}
                onChange={(e) =>
                  updateTouristClientDetails({ permanentAddress: e.target.value })
                }
                placeholder="e.g. 28 Indira Nagar, Adyar, Chennai 600020"
                className={stepErrors['permanentAddress'] ? 'border-[#D70015] bg-[#FFECEF]/60' : ''}
              />
              {stepErrors['permanentAddress'] && (
                <p className="text-xs text-[#D70015] font-medium">
                  {stepErrors['permanentAddress']}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#1D1D1F]" htmlFor="purposeOfVisit">
                Purpose of Visit *
              </label>
              <Select
                id="purposeOfVisit"
                value={touristClientDetails.purposeOfVisit}
                onChange={(e) =>
                  updateTouristClientDetails({
                    purposeOfVisit: e.target.value as
                      | 'tourist_visa'
                      | 'convocation_ceremony'
                      | 'others',
                  })
                }
              >
                <option value="tourist_visa">Tourist Visa / Family Visit</option>
                <option value="convocation_ceremony">Convocation Ceremony</option>
                <option value="others">Others (Specify)</option>
              </Select>
            </div>

            {touristClientDetails.purposeOfVisit === 'others' && (
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#1D1D1F]" htmlFor="purposeOfVisitOther">
                  Specify Purpose of Visit *
                </label>
                <Input
                  id="purposeOfVisitOther"
                  value={touristClientDetails.purposeOfVisitOther || ''}
                  onChange={(e) =>
                    updateTouristClientDetails({
                      purposeOfVisitOther: e.target.value,
                    })
                  }
                  placeholder="e.g. Family Wedding"
                  className={
                    stepErrors['purposeOfVisitOther']
                      ? 'border-[#D70015] bg-[#FFECEF]/60'
                      : ''
                  }
                />
                {stepErrors['purposeOfVisitOther'] && (
                  <p className="text-xs text-[#D70015] font-medium">
                    {stepErrors['purposeOfVisitOther']}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Host Inviter Profile */}
          <div className="space-y-4 pt-4 border-t border-[#E5E5EA]">
            <div className="flex items-center gap-2">
              <h3 className="font-semibold text-sm text-[#1D1D1F]">
                Host Inviter Residing Abroad
              </h3>
              <Badge variant="outline">Template Pronouns &amp; Status</Badge>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#1D1D1F]" htmlFor="inviterName">
                  Inviter Full Name *
                </label>
                <Input
                  id="inviterName"
                  value={touristClientDetails.inviterName}
                  onChange={(e) =>
                    updateTouristClientDetails({ inviterName: e.target.value })
                  }
                  placeholder="e.g. Bala Krishna Nandireddy"
                  className={stepErrors['inviterName'] ? 'border-[#D70015] bg-[#FFECEF]/60' : ''}
                />
                {stepErrors['inviterName'] && (
                  <p className="text-xs text-[#D70015] font-medium">{stepErrors['inviterName']}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#1D1D1F]" htmlFor="inviterGender">
                  Inviter Gender (Template Pronouns) *
                </label>
                <Select
                  id="inviterGender"
                  value={touristClientDetails.inviterGender}
                  onChange={(e) =>
                    updateTouristClientDetails({
                      inviterGender: e.target.value as 'male' | 'female',
                    })
                  }
                >
                  <option value="male">Male (uses &quot;his&quot; / &quot;Son&quot;)</option>
                  <option value="female">Female (uses &quot;her&quot; / &quot;Daughter&quot;)</option>
                </Select>
              </div>

              <div className="space-y-1.5 md:col-span-2">
                <label className="text-xs font-semibold text-[#1D1D1F]" htmlFor="inviterForeignAddress">
                  Inviter Residential Address Abroad *
                </label>
                <Input
                  id="inviterForeignAddress"
                  value={touristClientDetails.inviterForeignAddress}
                  onChange={(e) =>
                    updateTouristClientDetails({
                      inviterForeignAddress: e.target.value,
                    })
                  }
                  placeholder="e.g. 1200 Sunset Blvd, Los Angeles, CA 90028"
                  className={
                    stepErrors['inviterForeignAddress']
                      ? 'border-[#D70015] bg-[#FFECEF]/60'
                      : ''
                  }
                />
                {stepErrors['inviterForeignAddress'] && (
                  <p className="text-xs text-[#D70015] font-medium">
                    {stepErrors['inviterForeignAddress']}
                  </p>
                )}
              </div>

              <div className="space-y-1.5 md:col-span-2">
                <label className="text-xs font-semibold text-[#1D1D1F]" htmlFor="inviterStatus">
                  Inviter Current Status Abroad *
                </label>
                <Select
                  id="inviterStatus"
                  value={touristClientDetails.inviterStatus}
                  onChange={(e) => {
                    const status = e.target.value as 'employed' | 'student';
                    updateTouristClientDetails({
                      inviterStatus: status,
                      employmentDetails:
                        status === 'employed'
                          ? touristClientDetails.employmentDetails || {
                              designation: '',
                              companyName: '',
                              companyAddress: '',
                            }
                          : touristClientDetails.employmentDetails,
                      studentDetails:
                        status === 'student'
                          ? touristClientDetails.studentDetails || {
                              collegeName: '',
                              collegeAddress: '',
                              course: '',
                            }
                          : touristClientDetails.studentDetails,
                    });
                  }}
                >
                  <option value="employed">Employed (Working Professional)</option>
                  <option value="student">Student (Pursuing Higher Studies)</option>
                </Select>
              </div>
            </div>

            {touristClientDetails.inviterStatus === 'employed' ? (
              <div className="p-4 rounded-[14px] border border-[#E5E5EA] bg-[#F5F5F7] grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#1D1D1F]" htmlFor="empDesignation">
                    Designation *
                  </label>
                  <Input
                    id="empDesignation"
                    value={touristClientDetails.employmentDetails?.designation || ''}
                    onChange={(e) =>
                      updateTouristClientDetails({
                        employmentDetails: {
                          designation: e.target.value,
                          companyName:
                            touristClientDetails.employmentDetails?.companyName || '',
                          companyAddress:
                            touristClientDetails.employmentDetails?.companyAddress || '',
                        },
                      })
                    }
                    placeholder="e.g. Senior Software Engineer"
                    className={
                      stepErrors['employmentDetails.designation']
                        ? 'border-[#D70015] bg-[#FFECEF]/60'
                        : ''
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#1D1D1F]" htmlFor="empCompany">
                    Company Name *
                  </label>
                  <Input
                    id="empCompany"
                    value={touristClientDetails.employmentDetails?.companyName || ''}
                    onChange={(e) =>
                      updateTouristClientDetails({
                        employmentDetails: {
                          designation:
                            touristClientDetails.employmentDetails?.designation || '',
                          companyName: e.target.value,
                          companyAddress:
                            touristClientDetails.employmentDetails?.companyAddress || '',
                        },
                      })
                    }
                    placeholder="e.g. Acme Global Corp"
                    className={
                      stepErrors['employmentDetails.companyName']
                        ? 'border-[#D70015] bg-[#FFECEF]/60'
                        : ''
                    }
                  />
                </div>
                <div className="space-y-1.5 md:col-span-2">
                  <label className="text-xs font-semibold text-[#1D1D1F]" htmlFor="empAddress">
                    Company Address *
                  </label>
                  <Input
                    id="empAddress"
                    value={touristClientDetails.employmentDetails?.companyAddress || ''}
                    onChange={(e) =>
                      updateTouristClientDetails({
                        employmentDetails: {
                          designation:
                            touristClientDetails.employmentDetails?.designation || '',
                          companyName:
                            touristClientDetails.employmentDetails?.companyName || '',
                          companyAddress: e.target.value,
                        },
                      })
                    }
                    placeholder="e.g. 100 Tech Plaza, London E14 5AB"
                    className={
                      stepErrors['employmentDetails.companyAddress']
                        ? 'border-[#D70015] bg-[#FFECEF]/60'
                        : ''
                    }
                  />
                </div>
              </div>
            ) : (
              <div className="p-4 rounded-[14px] border border-[#E5E5EA] bg-[#F5F5F7] grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#1D1D1F]" htmlFor="stuCourse">
                    Course Pursued *
                  </label>
                  <Input
                    id="stuCourse"
                    value={touristClientDetails.studentDetails?.course || ''}
                    onChange={(e) =>
                      updateTouristClientDetails({
                        studentDetails: {
                          course: e.target.value,
                          collegeName:
                            touristClientDetails.studentDetails?.collegeName || '',
                          collegeAddress:
                            touristClientDetails.studentDetails?.collegeAddress || '',
                        },
                      })
                    }
                    placeholder="e.g. Master of Science in Data Science"
                    className={
                      stepErrors['studentDetails.course']
                        ? 'border-[#D70015] bg-[#FFECEF]/60'
                        : ''
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#1D1D1F]" htmlFor="stuCollege">
                    University / College Name *
                  </label>
                  <Input
                    id="stuCollege"
                    value={touristClientDetails.studentDetails?.collegeName || ''}
                    onChange={(e) =>
                      updateTouristClientDetails({
                        studentDetails: {
                          course: touristClientDetails.studentDetails?.course || '',
                          collegeName: e.target.value,
                          collegeAddress:
                            touristClientDetails.studentDetails?.collegeAddress || '',
                        },
                      })
                    }
                    placeholder="e.g. Imperial College London"
                    className={
                      stepErrors['studentDetails.collegeName']
                        ? 'border-[#D70015] bg-[#FFECEF]/60'
                        : ''
                    }
                  />
                </div>
                <div className="space-y-1.5 md:col-span-2">
                  <label className="text-xs font-semibold text-[#1D1D1F]" htmlFor="stuAddress">
                    University / College Address *
                  </label>
                  <Input
                    id="stuAddress"
                    value={touristClientDetails.studentDetails?.collegeAddress || ''}
                    onChange={(e) =>
                      updateTouristClientDetails({
                        studentDetails: {
                          course: touristClientDetails.studentDetails?.course || '',
                          collegeName:
                            touristClientDetails.studentDetails?.collegeName || '',
                          collegeAddress: e.target.value,
                        },
                      })
                    }
                    placeholder="e.g. South Kensington Campus, London SW7 2AZ"
                    className={
                      stepErrors['studentDetails.collegeAddress']
                        ? 'border-[#D70015] bg-[#FFECEF]/60'
                        : ''
                    }
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
