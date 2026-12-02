/**
 * Project Bala - Financial Certificate Generation Core Engine
 * Suite 5: Domain Validation Schemas Unit Tests (CADetails, CurrencyDetails, ClientDetails)
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  CADetailsSchema,
  CurrencyDetailsSchema,
  StudentVisaClientDetailsSchema,
  TouristVisaClientDetailsSchema,
  ClientDetailsSchema,
} from '../src/domain/validation/index.ts';

describe('Suite 5: Domain Validation Schemas', () => {
  describe('CADetailsSchema Validation', () => {
    it('Validates individual CA details without FRN', () => {
      const validIndividual = {
        caName: 'CA. Rajesh Sharma',
        capacity: 'individual',
        membershipNumber: '123456',
        firmName: 'R. Sharma & Co.',
        registeredAddress: '123 Financial District, Hyderabad, Telangana',
        dateOfReport: '2026-10-17',
        place: 'Hyderabad',
        udin: '',
      };

      const result = CADetailsSchema.safeParse(validIndividual);
      assert.equal(result.success, true);
      if (result.success) {
        assert.equal(result.data.caName, 'CA. Rajesh Sharma');
        assert.equal(result.data.membershipNumber, '123456');
      }
    });

    it('Validates partner CA details with FRN', () => {
      const validPartner = {
        caName: 'CA. Priya Patel',
        capacity: 'partner',
        membershipNumber: '654321',
        firmName: 'Patel & Associates LLP',
        firmRegistrationNumber: '012345N',
        registeredAddress: '456 Nariman Point, Mumbai, Maharashtra',
        dateOfReport: '2026-10-17',
        place: 'Mumbai',
        udin: '26123456AAAAAA1234',
      };

      const result = CADetailsSchema.safeParse(validPartner);
      assert.equal(result.success, true);
      if (result.success) {
        assert.equal(result.data.firmRegistrationNumber, '012345N');
      }
    });

    it('Rejects partner CA details when FRN is missing or whitespace', () => {
      const invalidPartner = {
        caName: 'CA. Priya Patel',
        capacity: 'partner',
        membershipNumber: '654321',
        firmName: 'Patel & Associates LLP',
        firmRegistrationNumber: '   ',
        registeredAddress: '456 Nariman Point, Mumbai, Maharashtra',
        dateOfReport: '2026-10-17',
        place: 'Mumbai',
      };

      const result = CADetailsSchema.safeParse(invalidPartner);
      assert.equal(result.success, false);
      if (!result.success) {
        const frnError = result.error.issues.find(
          (issue) => issue.path[0] === 'firmRegistrationNumber'
        );
        assert.ok(frnError, 'Expected validation error on firmRegistrationNumber');
        assert.match(frnError.message, /mandatory when capacity is "partner"/);
      }
    });

    it('Validates 5-digit and 6-digit numeric membership numbers', () => {
      const base = {
        caName: 'CA. Senior Practitioner',
        capacity: 'individual',
        firmName: 'Practitioner & Co.',
        registeredAddress: 'Connaught Place, New Delhi',
        dateOfReport: '2026-10-17',
        place: 'New Delhi',
      };

      // 5 digits
      const res5 = CADetailsSchema.safeParse({ ...base, membershipNumber: '54321' });
      assert.equal(res5.success, true);

      // 6 digits
      const res6 = CADetailsSchema.safeParse({ ...base, membershipNumber: '123456' });
      assert.equal(res6.success, true);

      // Non-numeric fails
      const resAlpha = CADetailsSchema.safeParse({ ...base, membershipNumber: 'M12345' });
      assert.equal(resAlpha.success, false);

      // Too short (< 4 digits)
      const resShort = CADetailsSchema.safeParse({ ...base, membershipNumber: '12' });
      assert.equal(resShort.success, false);
    });

    it('Rejects invalid date strings for dateOfReport', () => {
      const invalidDate = {
        caName: 'CA. Rajesh Sharma',
        capacity: 'individual',
        membershipNumber: '123456',
        firmName: 'R. Sharma & Co.',
        registeredAddress: 'Hyderabad',
        dateOfReport: 'invalid-date-string',
        place: 'Hyderabad',
      };

      const result = CADetailsSchema.safeParse(invalidDate);
      assert.equal(result.success, false);
    });

    it('Flagged unsupported assumption: Telephone and Email are not present in schema', () => {
      const inputWithExtraFields = {
        caName: 'CA. Rajesh Sharma',
        capacity: 'individual',
        membershipNumber: '123456',
        firmName: 'R. Sharma & Co.',
        registeredAddress: 'Hyderabad',
        dateOfReport: '2026-10-17',
        place: 'Hyderabad',
        // Optional extras should not break parsing
        phoneNumber: '+91 9876543210',
        email: 'ca@example.com',
      };

      const result = CADetailsSchema.safeParse(inputWithExtraFields);
      assert.equal(result.success, true);
    });
  });

  describe('CurrencyDetailsSchema Validation', () => {
    it('Validates standard currency configuration', () => {
      const valid = {
        proposedCountryOfVisit: 'United States',
        currencyCode: 'USD',
        currencyName: 'US Dollar',
        currencySymbol: '$',
        exchangeRateINR: 84.5,
        displayFormula: '1 USD = INR 84.50',
      };

      const result = CurrencyDetailsSchema.safeParse(valid);
      assert.equal(result.success, true);
    });

    it('Rejects invalid currency codes (not 3 letters)', () => {
      const invalidCode = {
        proposedCountryOfVisit: 'United States',
        currencyCode: 'US', // 2 letters
        currencyName: 'US Dollar',
        currencySymbol: '$',
        exchangeRateINR: 84.5,
      };

      const result = CurrencyDetailsSchema.safeParse(invalidCode);
      assert.equal(result.success, false);
    });

    it('Rejects non-positive or non-finite exchange rates', () => {
      const base = {
        proposedCountryOfVisit: 'United States',
        currencyCode: 'USD',
        currencyName: 'US Dollar',
        currencySymbol: '$',
      };

      // Zero rate
      assert.equal(CurrencyDetailsSchema.safeParse({ ...base, exchangeRateINR: 0 }).success, false);

      // Negative rate
      assert.equal(CurrencyDetailsSchema.safeParse({ ...base, exchangeRateINR: -84.5 }).success, false);

      // NaN or Infinity
      assert.equal(CurrencyDetailsSchema.safeParse({ ...base, exchangeRateINR: NaN }).success, false);
      assert.equal(CurrencyDetailsSchema.safeParse({ ...base, exchangeRateINR: Infinity }).success, false);
    });
  });

  describe('StudentVisaClientDetailsSchema Validation', () => {
    it('Validates student client with valid prefix and details', () => {
      const valid = {
        certificateType: 'student_visa',
        applicantName: 'Aarav Kumar',
        relationshipPrefix: 'S/o',
        relativeName: 'Suresh Kumar',
        residentialAddress: 'Flat 402, Green Towers, Bengaluru, Karnataka',
        passportNumber: 'Z1234567',
        educationLoanAvailed: true,
      };

      const result = StudentVisaClientDetailsSchema.safeParse(valid);
      assert.equal(result.success, true);
    });

    it('Accepts all allowed relationship prefixes (S/o, D/o, W/o)', () => {
      const base = {
        certificateType: 'student_visa',
        applicantName: 'Applicant',
        relativeName: 'Relative',
        residentialAddress: 'Address',
        passportNumber: 'A1234567',
        educationLoanAvailed: false,
      };

      assert.equal(StudentVisaClientDetailsSchema.safeParse({ ...base, relationshipPrefix: 'S/o' }).success, true);
      assert.equal(StudentVisaClientDetailsSchema.safeParse({ ...base, relationshipPrefix: 'D/o' }).success, true);
      assert.equal(StudentVisaClientDetailsSchema.safeParse({ ...base, relationshipPrefix: 'W/o' }).success, true);
      assert.equal(StudentVisaClientDetailsSchema.safeParse({ ...base, relationshipPrefix: 'Brother of' }).success, false);
    });

    it('Rejects missing applicant name or passport number', () => {
      const invalid = {
        certificateType: 'student_visa',
        applicantName: '   ',
        relationshipPrefix: 'S/o',
        relativeName: 'Suresh Kumar',
        residentialAddress: 'Bengaluru',
        passportNumber: '',
        educationLoanAvailed: false,
      };

      const result = StudentVisaClientDetailsSchema.safeParse(invalid);
      assert.equal(result.success, false);
    });
  });

  describe('TouristVisaClientDetailsSchema Validation (R-APP-001)', () => {
    it('Validates tourist client with employed inviter and multiple applicants', () => {
      const valid = {
        certificateType: 'tourist_visa',
        applicants: [
          {
            id: 'app-1',
            fullName: 'Mr. Nandireddy Nagasiva Reddy',
            relationshipToInviter: 'Father',
            passportNumber: 'T8790888',
          },
          {
            id: 'app-2',
            fullName: 'Mrs. Nandireddy Lakshmi',
            relationshipToInviter: 'Mother',
            passportNumber: 'T8790889',
          },
        ],
        permanentAddress: 'H.No 3-45, Kadapa, Andhra Pradesh',
        inviterName: 'Nandireddy Bala Krishna',
        inviterGender: 'male',
        inviterForeignAddress: '1200 Sunset Blvd, Los Angeles, CA 90028',
        purposeOfVisit: 'convocation_ceremony',
        inviterStatus: 'employed',
        employmentDetails: {
          designation: 'Senior Software Engineer',
          companyName: 'Tech Corp Inc.',
          companyAddress: '100 Silicon Way, San Jose, CA',
        },
      };

      const result = TouristVisaClientDetailsSchema.safeParse(valid);
      assert.equal(result.success, true);
      if (result.success) {
        assert.equal(result.data.applicants.length, 2);
      }
    });

    it('Validates tourist client with student inviter', () => {
      const valid = {
        certificateType: 'tourist_visa',
        applicants: [
          {
            id: 'app-1',
            fullName: 'Mr. Sharma',
            relationshipToInviter: 'Father',
            passportNumber: 'P1234567',
          },
        ],
        permanentAddress: 'Jaipur, Rajasthan',
        inviterName: 'Rohit Sharma',
        inviterGender: 'male',
        inviterForeignAddress: 'Pittsburgh, PA',
        purposeOfVisit: 'tourist_visa',
        inviterStatus: 'student',
        studentDetails: {
          collegeName: 'Carnegie Mellon University',
          collegeAddress: '5000 Forbes Ave, Pittsburgh, PA',
          course: 'MS in Computer Science',
        },
      };

      const result = TouristVisaClientDetailsSchema.safeParse(valid);
      assert.equal(result.success, true);
    });

    it('Rejects missing employmentDetails when inviterStatus is employed', () => {
      const invalid = {
        certificateType: 'tourist_visa',
        applicants: [
          {
            id: 'app-1',
            fullName: 'Mr. Sharma',
            relationshipToInviter: 'Father',
            passportNumber: 'P1234567',
          },
        ],
        permanentAddress: 'Jaipur, Rajasthan',
        inviterName: 'Rohit Sharma',
        inviterGender: 'male',
        inviterForeignAddress: 'Pittsburgh, PA',
        purposeOfVisit: 'tourist_visa',
        inviterStatus: 'employed',
        // Missing employmentDetails
      };

      const result = TouristVisaClientDetailsSchema.safeParse(invalid);
      assert.equal(result.success, false);
      if (!result.success) {
        const issue = result.error.issues.find((i) => i.path[0] === 'employmentDetails');
        assert.ok(issue, 'Expected issue on employmentDetails');
      }
    });

    it('Requires purposeOfVisitOther when purposeOfVisit is others', () => {
      const base = {
        certificateType: 'tourist_visa',
        applicants: [
          {
            id: 'app-1',
            fullName: 'Mr. Sharma',
            relationshipToInviter: 'Father',
            passportNumber: 'P1234567',
          },
        ],
        permanentAddress: 'Jaipur, Rajasthan',
        inviterName: 'Rohit Sharma',
        inviterGender: 'male',
        inviterForeignAddress: 'Pittsburgh, PA',
        purposeOfVisit: 'others',
        inviterStatus: 'student',
        studentDetails: {
          collegeName: 'CMU',
          collegeAddress: 'Pittsburgh',
          course: 'MS',
        },
      };

      // Missing purposeOfVisitOther
      assert.equal(TouristVisaClientDetailsSchema.safeParse(base).success, false);

      // Present purposeOfVisitOther
      assert.equal(
        TouristVisaClientDetailsSchema.safeParse({
          ...base,
          purposeOfVisitOther: 'Medical consultation and family reunion',
        }).success,
        true
      );
    });

    it('Rejects empty applicants array (R-APP-001 requires at least 1 applicant)', () => {
      const invalid = {
        certificateType: 'tourist_visa',
        applicants: [],
        permanentAddress: 'Jaipur, Rajasthan',
        inviterName: 'Rohit Sharma',
        inviterGender: 'male',
        inviterForeignAddress: 'Pittsburgh, PA',
        purposeOfVisit: 'tourist_visa',
        inviterStatus: 'student',
        studentDetails: {
          collegeName: 'CMU',
          collegeAddress: 'Pittsburgh',
          course: 'MS',
        },
      };

      const result = TouristVisaClientDetailsSchema.safeParse(invalid);
      assert.equal(result.success, false);
    });
  });

  describe('ClientDetailsSchema Discriminated Union', () => {
    it('Parses student visa client via discriminated union', () => {
      const student = {
        certificateType: 'student_visa',
        applicantName: 'Aarav Kumar',
        relationshipPrefix: 'S/o',
        relativeName: 'Suresh Kumar',
        residentialAddress: 'Bengaluru',
        passportNumber: 'Z1234567',
        educationLoanAvailed: false,
      };

      const result = ClientDetailsSchema.safeParse(student);
      assert.equal(result.success, true);
      if (result.success) {
        assert.equal(result.data.certificateType, 'student_visa');
      }
    });

    it('Parses tourist visa client via discriminated union', () => {
      const tourist = {
        certificateType: 'tourist_visa',
        applicants: [
          {
            id: 'app-1',
            fullName: 'Mr. Sharma',
            relationshipToInviter: 'Father',
            passportNumber: 'P1234567',
          },
        ],
        permanentAddress: 'Jaipur',
        inviterName: 'Rohit',
        inviterGender: 'male',
        inviterForeignAddress: 'USA',
        purposeOfVisit: 'tourist_visa',
        inviterStatus: 'student',
        studentDetails: {
          collegeName: 'CMU',
          collegeAddress: 'USA',
          course: 'MS',
        },
      };

      const result = ClientDetailsSchema.safeParse(tourist);
      assert.equal(result.success, true);
      if (result.success) {
        assert.equal(result.data.certificateType, 'tourist_visa');
      }
    });

    it('Rejects invalid certificateType in discriminated union', () => {
      const invalid = {
        certificateType: 'business_visa',
      };

      const result = ClientDetailsSchema.safeParse(invalid);
      assert.equal(result.success, false);
    });
  });
});
