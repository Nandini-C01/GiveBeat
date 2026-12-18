export type OrganizationType =
  | 'NGO'
  | 'Student Club'
  | 'College Society'
  | 'Youth Association'
  | 'Community Group'
  | 'Registered Volunteer Group'
  | 'Charitable Organization'
  | 'Blood Donation Awareness Group'
  | 'Registered Trust'
  | 'Registered Society'
  | 'Other';

export type OrganizationStatus =
  | 'Draft'
  | 'Submitted'
  | 'Under Review'
  | 'Additional Documents Required'
  | 'Approved'
  | 'Rejected'
  | 'Suspended'
  | 'Expired';

export type CampStatus =
  | 'Draft'
  | 'Submitted'
  | 'Under Review'
  | 'Needs Correction'
  | 'Awaiting Medical Partner'
  | 'Awaiting Authorization'
  | 'Approved'
  | 'Scheduled'
  | 'Ongoing'
  | 'Completed'
  | 'Cancelled'
  | 'Rejected';

export type DocumentCategory =
  | 'incorporation_certificate'
  | 'org_registration_proof'
  | 'representative_authority'
  | 'address_verification'
  | 'camp_permissions'
  | 'blood_bank_affiliation'
  | 'other_jurisdiction_doc';

export interface OrgDocumentMeta {
  id: string;
  orgId: string;
  category: DocumentCategory;
  label: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  uploadedAt: string;
  expiresAt?: string;
  retentionExpiresAt: string;
  scanStatus: 'clean' | 'quarantined';
  isSamplePrototypeDoc: boolean;
}

export interface AuthorizedRepresentative {
  fullName: string;
  designation: string;
  officialEmail: string;
  contactNumber: string;
  authorizationLetterRef: string;
  authorityProofSummary: string;
}

export interface OrgVolunteer {
  id: string;
  orgId: string;
  fullName: string;
  role: 'Campus Coordinator' | 'Donor Desk' | 'Logistics Lead' | 'Awareness Ambassador' | 'Registration Volunteer';
  email: string;
  contactMasked: string;
  status: 'Active' | 'On Standby' | 'Inactive';
  assignedCampId?: string;
  joinedAt: string;
}

export interface AwarenessCampaign {
  id: string;
  orgId: string;
  title: string;
  channel: 'Campus Drive' | 'Social Media' | 'Poster & Print' | 'Workplace Talk' | 'Community Rally';
  targetAudience: string;
  startDate: string;
  endDate: string;
  goalPledges: number;
  currentPledges: number;
  status: 'Planned' | 'Active' | 'Completed';
  createdAt: string;
}

export interface CommunityActivity {
  id: string;
  orgId: string;
  title: string;
  category: 'Awareness Session' | 'Donor Orientation' | 'Volunteer Briefing' | 'Health Literacy Booth';
  date: string;
  location: string;
  volunteersCount: number;
  notes: string;
  createdAt: string;
}

export interface HospitalPartnershipRequest {
  id: string;
  orgId: string;
  orgName: string;
  hospitalId: string;
  hospitalName: string;
  purpose: 'Blood Camp Medical Support' | 'Ongoing Awareness Tie-Up' | 'Donor Drive Coordination';
  proposedDate?: string;
  status: 'Pending Hospital Confirmation' | 'Confirmed Partner' | 'Declined';
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface OrganizationRecord {
  id: string;
  ownerId: string;
  officialName: string;
  organizationType: OrganizationType;
  registrationNumber: string;
  yearOfEstablishment: number;
  website?: string;
  officialEmail: string;
  officialPhone: string;
  registeredAddress: string;
  country?: string;
  state: string;
  district?: string;
  city: string;
  area?: string;
  pinCode: string;
  locationId?: string;
  representative: AuthorizedRepresentative;
  additionalRepresentatives?: AuthorizedRepresentative[];
  status: OrganizationStatus;
  isDemoVerified: boolean;
  reviewNote?: string;
  rejectionReason?: string;
  participatingBloodBankName?: string;
  participatingBloodBankLicense?: string;
  partnerHospitalId?: string;
  documents: OrgDocumentMeta[];
  createdAt: string;
  updatedAt: string;
  submittedAt?: string;
  approvedAt?: string;
}

export interface PublicOrganizationProfile {
  id: string;
  officialName: string;
  organizationType: OrganizationType;
  country?: string;
  state: string;
  district?: string;
  city: string;
  area?: string;
  pinCode?: string;
  locationId?: string;
  status: OrganizationStatus;
  isDemoVerified: boolean;
  verifiedLabel: string;
  participatingLicensedBloodBank: string | null;
  complianceSummary: {
    legallyRegistered: boolean;
    eligibleCampOrganizer: boolean;
    directBloodCollectionLicensed: boolean;
  };
  approvedCamps: PublicCampSummary[];
  recordSource?: 'real' | 'synthetic';
  isSynthetic?: boolean;
}

export interface PublicCampSummary {
  id: string;
  orgId: string;
  orgName: string;
  campName: string;
  description: string;
  proposedDate: string;
  startTime: string;
  endTime: string;
  venueName: string;
  venueAddress: string;
  country?: string;
  state?: string;
  district?: string;
  city: string;
  area?: string;
  pinCode: string;
  locationId?: string;
  latitude: number;
  longitude: number;
  expectedCapacity: number;
  participatingBloodBank: string;
  partnerHospitalId?: string;
  status: CampStatus;
  isDemoVerified: boolean;
  rsvpCount?: number;
  recordSource?: 'real' | 'synthetic';
  isSynthetic?: boolean;
}

export interface BloodCampRecord {
  id: string;
  orgId: string;
  orgName: string;
  ownerId: string;
  campName: string;
  description: string;
  proposedDate: string;
  startTime: string;
  endTime: string;
  venueName: string;
  venueAddress: string;
  country?: string;
  state?: string;
  district?: string;
  city: string;
  area?: string;
  pinCode: string;
  locationId?: string;
  latitude: number;
  longitude: number;
  expectedCapacity: number;
  contactPerson: string;
  contactInfo: string;
  partnerHospitalId?: string;
  participatingBloodBank: string;
  bloodBankLicenseDetails: string;
  partnerConfirmedAt?: string;
  partnerConfirmedBy?: string;
  medicalTeamInfo: string;
  safetyArrangements: string;
  venuePermissionRef: string;
  campApprovalsRef: string;
  status: CampStatus;
  isDemoVerified: boolean;
  rsvpCount?: number;
  checkedInCount?: number;
  suspiciousFlag?: {
    flagged: boolean;
    reason: string;
  };
  reviewNote?: string;
  rejectionReason?: string;
  createdAt: string;
  updatedAt: string;
  submittedAt?: string;
  approvedAt?: string;
}

export interface AuditLogEntry {
  id: string;
  entityType: 'organization' | 'hospital' | 'camp' | 'document' | 'auth' | 'request' | 'request_document' | 'migration';
  entityId: string;
  entityName: string;
  action: string;
  actorId: string;
  actorRole:
    | 'user'
    | 'admin'
    | 'system'
    | 'donor'
    | 'recipient'
    | 'organization'
    | 'DONOR'
    | 'HOSPITAL'
    | 'BLOOD_BANK'
    | 'ORGANIZATION'
    | 'TRUST_REVIEWER';
  previousStatus?: string;
  newStatus?: string;
  reason?: string;
  timestamp: string;
}

export interface OrgNotification {
  id: string;
  orgId: string;
  title: string;
  message: string;
  severity: 'info' | 'success' | 'warning' | 'error';
  read: boolean;
  createdAt: string;
}

export interface DocumentRequirementRule {
  category: DocumentCategory;
  label: string;
  description: string;
  requiredFor: OrganizationType[] | 'all';
  recommendedFor?: OrganizationType[];
}

export const DOCUMENT_REQUIREMENT_RULES: DocumentRequirementRule[] = [
  {
    category: 'incorporation_certificate',
    label: 'NGO / Society / Trust Registration or College Charter',
    description: 'Formation proof under Societies Registration Act, Indian Trusts Act, NGO Darpan, or institutional student club charter.',
    requiredFor: ['NGO', 'Registered Trust', 'Registered Society', 'Charitable Organization'],
    recommendedFor: ['Student Club', 'College Society', 'Youth Association', 'Community Group', 'Registered Volunteer Group', 'Blood Donation Awareness Group', 'Other'],
  },
  {
    category: 'org_registration_proof',
    label: 'Community / Organizational Verification Proof',
    description: 'Darpan ID, university authorization letter, civic group registration, or community bylaws.',
    requiredFor: 'all',
  },
  {
    category: 'representative_authority',
    label: 'Authorized Coordinator Letter & Proof of Authority',
    description: 'Signed authorization letter or office-bearer confirmation empowering the representative.',
    requiredFor: 'all',
  },
  {
    category: 'address_verification',
    label: 'Official Address / Campus Office Verification',
    description: 'Utility bill, campus/office letter, or registered address document matching organization location.',
    requiredFor: 'all',
  },
  {
    category: 'camp_permissions',
    label: 'Voluntary Blood Camp Conduct Undertaking / Guidelines Compliance',
    description: 'Signed pledge confirming camps only collect blood through a licensed Hospital / Blood Bank medical team.',
    requiredFor: 'all',
  },
  {
    category: 'blood_bank_affiliation',
    label: 'Partnership / Affiliation MoU with a Licensed Hospital or Blood Bank',
    description: 'Mandatory before hosting a blood collection camp (not required for awareness-only onboarding).',
    requiredFor: [],
    recommendedFor: ['NGO', 'Student Club', 'College Society', 'Youth Association', 'Community Group', 'Registered Volunteer Group', 'Charitable Organization', 'Blood Donation Awareness Group', 'Registered Trust', 'Registered Society', 'Other'],
  },
  {
    category: 'other_jurisdiction_doc',
    label: 'Other Community / Municipal Clearance Documents',
    description: 'Additional local municipal or campus permission documents if applicable.',
    requiredFor: [],
  },
];

export type CollaborationStatus =
  | 'Pending'
  | 'Accepted'
  | 'Rejected'
  | 'Active'
  | 'Completed'
  | 'Cancelled';

export interface OrgCollaborationRecord {
  id: string;
  requesterOrgId: string;
  requesterOrgName: string;
  targetOrgId: string;
  targetOrgName: string;
  title: string;
  collaborationType: 'Joint Blood Camp' | 'Awareness Campaign' | 'Volunteer Coordination' | 'Community Activity';
  description: string;
  proposedDate?: string;
  location?: string;
  medicalPartnerName?: string;
  status: CollaborationStatus;
  createdAt: string;
  updatedAt: string;
}
