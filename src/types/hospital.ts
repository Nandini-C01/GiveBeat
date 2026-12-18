export type HospitalFacilityType =
  | 'Government Hospital'
  | 'Private Hospital'
  | 'Trust / Charitable Hospital'
  | 'Medical College Hospital'
  | 'Licensed Blood Bank';

export type HospitalStatus =
  | 'Pending Application'
  | 'Under Review'
  | 'Needs Correction'
  | 'Approved'
  | 'Rejected'
  | 'Suspended'
  | 'Expired';

export type HospitalStaffRole =
  | 'Medical Director'
  | 'Blood Bank Officer'
  | 'Request Coordinator'
  | 'Viewer';

export type HospitalDocCategory =
  | 'hospital_registration'
  | 'blood_bank_license'
  | 'clinical_establishment'
  | 'authorized_signatory'
  | 'address_verification'
  | 'other_medical_doc';

export interface HospitalDocumentMeta {
  id: string;
  hospitalId: string;
  category: HospitalDocCategory;
  label: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  uploadedAt: string;
  expiresAt?: string;
  retentionExpiresAt: string;
  scanStatus: 'clean' | 'quarantined';
  sha256Prefix?: string;
  isSamplePrototypeDoc: boolean;
}

export interface HospitalRepresentative {
  fullName: string;
  designation: string;
  officialEmail: string;
  contactNumber: string;
  authorizationLetterRef: string;
  authorityProofSummary: string;
}

export interface HospitalStaffMember {
  id: string;
  hospitalId: string;
  fullName: string;
  email: string;
  designation: string;
  staffRole: HospitalStaffRole;
  phone: string;
  status: 'Active' | 'Invited' | 'Suspended';
  addedAt: string;
}

export interface HospitalNotification {
  id: string;
  hospitalId: string;
  title: string;
  message: string;
  severity: 'info' | 'success' | 'warning' | 'error';
  read: boolean;
  createdAt: string;
}

export interface HospitalRecord {
  id: string;
  ownerUserId: string;
  officialName: string;
  facilityType: HospitalFacilityType;
  registrationNumber: string;
  clinicalEstablishmentNo?: string;
  bloodBankLicenseNumber?: string;
  hasInHouseBloodBank: boolean;
  yearOfEstablishment: number;
  website?: string;
  officialEmail: string;
  officialPhone: string;
  emergencyDeskPhone: string;
  registeredAddress: string;
  country: string;
  state: string;
  district: string;
  city: string;
  area?: string;
  pinCode: string;
  locationId?: string;
  representative: HospitalRepresentative;
  staffMembers: HospitalStaffMember[];
  linkedBloodBankIds: string[];
  status: HospitalStatus;
  accountActivated: boolean;
  activationTokenId?: string;
  activatedAt?: string;
  isDemoVerified: boolean;
  reviewNote?: string;
  rejectionReason?: string;
  documents: HospitalDocumentMeta[];
  migratedFrom?: string;
  migrationVerified?: boolean;
  createdAt: string;
  updatedAt: string;
  submittedAt?: string;
  approvedAt?: string;
}

export interface BloodBankPartnerSummary {
  id: string;
  officialName: string;
  facilityType: HospitalFacilityType;
  city: string;
  state: string;
  pinCode: string;
  officialPhone: string;
  emergencyDeskPhone: string;
  bloodBankLicenseNumber: string;
  registrationNumber: string;
  hasInHouseBloodBank: boolean;
  status: HospitalStatus;
  isDemoVerified: boolean;
}

export interface HospitalDocumentRequirementRule {
  category: HospitalDocCategory;
  label: string;
  description: string;
  requiredFor: 'all' | HospitalFacilityType[];
  recommendedFor?: HospitalFacilityType[];
}

export const HOSPITAL_DOC_REQUIREMENT_RULES: HospitalDocumentRequirementRule[] = [
  {
    category: 'hospital_registration',
    label: 'Hospital / Clinical Establishment Registration Certificate',
    description: 'State Clinical Establishments Act or municipal hospital registration certificate.',
    requiredFor: [
      'Government Hospital',
      'Private Hospital',
      'Trust / Charitable Hospital',
      'Medical College Hospital',
    ],
  },
  {
    category: 'blood_bank_license',
    label: 'Valid Blood Bank License (CDSCO / State FDA Form 28-C / 26-G)',
    description: 'Mandatory for Licensed Blood Banks and Hospitals operating an in-house blood center.',
    requiredFor: ['Licensed Blood Bank'],
    recommendedFor: [
      'Government Hospital',
      'Private Hospital',
      'Trust / Charitable Hospital',
      'Medical College Hospital',
    ],
  },
  {
    category: 'authorized_signatory',
    label: 'Medical Superintendent / Institutional Authorization Letter',
    description: 'Signed authorization letter empowering the medical officer or request coordinator.',
    requiredFor: 'all',
  },
  {
    category: 'address_verification',
    label: 'Institutional Premise & Address Proof',
    description: 'Official utility bill or institutional registration proof matching hospital address.',
    requiredFor: 'all',
  },
  {
    category: 'clinical_establishment',
    label: 'NABH / State Health Facility Compliance Certificate (Optional)',
    description: 'Accreditation or clinical quality recognition certificate if held.',
    requiredFor: [],
  },
];
