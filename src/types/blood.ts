export type BloodType = 'O-' | 'O+' | 'A-' | 'A+' | 'B-' | 'B+' | 'AB-' | 'AB+';

export type BloodComponent =
  | 'Whole Blood'
  | 'Platelets (Fresh Donor)'
  | 'Red Blood Cells (PRBC)'
  | 'Fresh Frozen Plasma';

export type UrgencyLevel = 'Critical' | 'Urgent' | 'Standard';

export type RequestStatus = 'active' | 'in-progress' | 'fulfilled' | 'cancelled';

export type VerificationStatus = 'verified' | 'pending' | 'rejected';

export type RequestLifecycleStatus =
  | 'Draft'
  | 'Submitted'
  | 'Under Review'
  | 'Needs Correction'
  | 'Verified'
  | 'Rejected'
  | 'Matching'
  | 'Responses Received'
  | 'Coordination'
  | 'Fulfilled'
  | 'Cancelled'
  | 'Expired';

export type VerificationMethod =
  | 'institutional_confirmation'
  | 'document_verification'
  | 'reference_verification'
  | 'authorized_callback'
  | 'pending';

export type RequestDocCategory =
  | 'requisition_slip'
  | 'hospital_letter'
  | 'doctor_prescription'
  | 'identity_auth'
  | 'other';

export interface RequestDocumentMeta {
  id: string;
  requestId: string;
  category: RequestDocCategory;
  label: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  uploadedAt: string;
  retentionExpiresAt: string;
  scanStatus: 'clean' | 'quarantined';
  sha256Prefix?: string;
  isSamplePrototypeDoc: boolean;
}

export type RiskSeverity = 'low' | 'medium' | 'high';

export interface RiskIndicator {
  code: string;
  label: string;
  detail: string;
  severity: RiskSeverity;
}

export interface DuplicateRiskReport {
  riskScore: number;
  riskLevel: RiskSeverity;
  flags: RiskIndicator[];
  duplicateRequestIds: string[];
  duplicateDocMatchIds: string[];
  velocityCount24h: number;
  evaluatedAt: string;
}

export interface RequestReviewEntry {
  id: string;
  action: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  previousLifecycleStatus?: RequestLifecycleStatus;
  newLifecycleStatus?: RequestLifecycleStatus;
  method?: VerificationMethod;
  notes?: string;
  timestamp: string;
}

export interface RequestAppeal {
  id: string;
  submittedByUserId: string;
  reason: string;
  additionalContext: string;
  submittedAt: string;
  status: 'Pending' | 'Reviewed' | 'Accepted' | 'Dismissed';
  resolutionNote?: string;
  resolvedBy?: string;
  resolvedAt?: string;
}

export interface AdvisoryAiReviewResult {
  advisoryOnly: true;
  generatedAt: string;
  model: string;
  summary: string;
  missingFields: string[];
  inconsistencies: string[];
  extractedReferenceNumbers: string[];
  alterationSignals: string[];
  recommendedHumanChecks: string[];
}

export interface VerificationRecord {
  verifiedAt?: string;
  verifiedByUserId?: string;
  verifiedByRole?: string;
  institutionalReference?: string;
  callbackVerifiedNumber?: string;
  reviewerNotes?: string;
  rejectionReason?: string;
  correctionRequestedReason?: string;
  isSuspended?: boolean;
  suspensionReason?: string;
  escalated?: boolean;
  escalatedReason?: string;
  materialVersion?: number;
}

export interface MedicalChecklist {
  weightValid: boolean; // >= 50kg (110 lbs)
  ageValid: boolean; // 18 - 65
  noRecentTattoo: boolean; // No tattoo/piercing within 6 months
  noRecentSurgery: boolean; // No major surgery within 6 months
  healthyToday: boolean; // No fever, cold, or antibiotics
}

export interface DonorImpactLog {
  id: string;
  date: string;
  patientAlias: string;
  hospitalName: string;
  component: BloodComponent;
  message: string;
}

export type DataSourceMode = 'demo' | 'live';

export interface Donor {
  id: string;
  name: string;
  bloodType: BloodType;
  phone: string;
  email: string;
  age: number;
  gender: 'Male' | 'Female' | 'Other';
  weightKg: number;
  country?: string;
  state?: string;
  district?: string;
  city?: string;
  locality?: string;
  pinCode?: string;
  locationId?: string;
  manualLocationEntry?: boolean;
  area: string;
  address: string;
  latitude: number;
  longitude: number;
  lastDonationDate: string; // ISO date 'YYYY-MM-DD'
  isAvailable: boolean;
  totalDonations: number;
  streakCount: number;
  eligibleForPlatelets?: boolean;
  registeredAt: string;
  badgeLevel: 'Bronze' | 'Silver' | 'Gold' | 'Platinum' | 'Champion';
  medicalChecklist: MedicalChecklist;
  impactLogs: DonorImpactLog[];
  notes?: string;
  dataSource?: DataSourceMode;
  demoLabel?: string;
  isContactHidden?: boolean;
  recordSource?: 'real' | 'synthetic';
  isSynthetic?: boolean;
  donorCode?: string;
  distanceKm?: number;
}

export interface PlatformStatsSummary {
  demoEnvironmentEnabled: boolean;
  realRegisteredDonors: number;
  verifiedActiveDonors: number;
  realRequestsCount: number;
  realApprovedOrgsCount: number;
  realApprovedCampsCount: number;
  syntheticDonorsCount: number;
  syntheticTotalSeededDonors: number;
  syntheticReadyDonorsCount: number;
  syntheticRequestsCount: number;
  syntheticTotalSeededRequests: number;
  syntheticOrgsCount: number;
  syntheticTotalSeededOrgs: number;
  syntheticCampsCount: number;
  syntheticTotalSeededCamps: number;
  lastSeededAt: string;
}

export interface DonorSearchResponse {
  items: Donor[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  availableMatchingCount: number;
  realMatchingCount: number;
  syntheticMatchingCount: number;
  facets: {
    states: string[];
    districts: string[];
    cities: string[];
    localities: string[];
  };
  stats: PlatformStatsSummary;
}

export interface MapClusterItem {
  clusterId: string;
  level: 'state' | 'city' | 'locality';
  label: string;
  state: string;
  district?: string;
  city: string;
  area?: string;
  pinCode?: string;
  latitude: number;
  longitude: number;
  count: number;
  availableCount?: number;
  bloodGroupCounts?: Record<BloodType, number>;
  source: 'synthetic' | 'real-aggregated';
}

export interface MapClustersResponse {
  level: 'state' | 'city' | 'locality';
  zoom: number;
  totalMatched: number;
  clusters: MapClusterItem[];
  realAggregatedZones: MapClusterItem[];
  kAnonymityThreshold: number;
}

export interface MapHeatmapPoint {
  latitude: number;
  longitude: number;
  count: number;
  intensity: number;
  city: string;
  state: string;
}

export interface MapHeatmapResponse {
  zoom: number;
  totalPoints: number;
  cellCount: number;
  maxCellCount: number;
  points: MapHeatmapPoint[];
}

export interface RegionCityComparison {
  city: string;
  state: string;
  donors: number;
  readyDonors: number;
  universalOZero: number;
  requests: number;
  camps: number;
  latitude: number;
  longitude: number;
}

export interface RegionStatisticsResponse {
  regionLabel: string;
  demoEnvironmentEnabled: boolean;
  donorCount: number;
  readyDonorCount: number;
  realDonorsCount: number | null;
  realDonorsSuppressedUnderThreshold: boolean;
  realRegisteredGlobalCount: number;
  requestsCount: number;
  criticalRequestsCount: number;
  orgsCount: number;
  campsCount: number;
  bloodGroupDistribution: Array<{
    bloodType: BloodType;
    count: number;
    percentage: number;
  }>;
  topCitiesComparison: RegionCityComparison[];
  upcomingCampsPreview: Array<{
    id: string;
    campName: string;
    orgName: string;
    city: string;
    area?: string;
    proposedDate: string;
    expectedCapacity: number;
  }>;
  recentRequestsPreview: EmergencyRequest[];
}

export interface DonorContactRequest {
  id: string;
  donorId: string;
  requesterName: string;
  requesterOrg?: string;
  requesterPhone: string;
  bloodTypeNeeded: BloodType;
  hospitalName: string;
  city: string;
  message?: string;
  status: 'queued' | 'forwarded' | 'acknowledged';
  createdAt: string;
}

export interface DonorResponse {
  donorId: string;
  donorName: string;
  donorPhone: string;
  donorBloodType: BloodType;
  status: 'notified' | 'accepted' | 'en-route' | 'arrived' | 'donated';
  etaMinutes?: number;
  timestamp: string;
  note?: string;
}

export interface EmergencyRequest {
  id: string;
  requestCode: string;
  patientName: string;
  bloodTypeNeeded: BloodType;
  componentNeeded: BloodComponent;
  unitsNeeded: number;
  unitsFulfilled: number;
  hospitalName: string;
  hospitalAddress: string;
  hospitalContact: string;
  country?: string;
  state?: string;
  district?: string;
  city?: string;
  area?: string;
  pinCode?: string;
  locationId?: string;
  latitude: number;
  longitude: number;
  urgency: UrgencyLevel;
  caseType: 'Trauma / Emergency' | 'Surgical Case' | 'Maternal / Delivery' | 'Hematology / Oncology' | 'Pediatric Care' | 'ICU Critical';
  contactPerson: string;
  contactPhone: string;
  verificationStatus: VerificationStatus;
  requisitionRef?: string;
  verifiedBy?: string;
  flaggedSuspicious?: boolean;
  flagReason?: string;
  flaggedAt?: string;
  notes?: string;
  createdAt: string;
  requiredBy: string; // ISO string
  status: RequestStatus;
  notifiedCount: number;
  responses: DonorResponse[];
  broadcastHistory: {
    timestamp: string;
    radiusKm: number;
    matchedDonorsCount: number;
    channels: ('SMS' | 'Push Notification' | 'Automated Call')[];
  }[];
  dataSource?: DataSourceMode;
  demoLabel?: string;
  recordSource?: 'real' | 'synthetic';
  isSynthetic?: boolean;
  migratedFromRole?: string;
  migrationNeedsReview?: boolean;
  migrationResolvedAt?: string;
  migrationResolvedBy?: string;
  migrationNote?: string;
  rejectionReason?: string;
  hospitalConfirmation?: {
    confirmed?: boolean;
    action?: string;
    institutionalReference?: string;
    confirmedAt?: string;
    confirmedBy?: string;
    notes?: string;
  };

  // Extended Blood Request Authenticity & Recipient Verification Metadata
  lifecycleStatus?: RequestLifecycleStatus;
  createdByUserId?: string;
  createdByRole?: string;
  requesterName?: string;
  requesterRelation?: string;
  department?: string;
  hospitalOrgId?: string;
  hospitalVerificationStatus?:
    | 'Verified Institution'
    | 'Unverified Institution'
    | 'Pending Hospital Confirmation'
    | 'Hospital Declined';
  verificationMethod?: VerificationMethod;
  verificationRecord?: VerificationRecord;
  documents?: RequestDocumentMeta[];
  riskAnalysis?: DuplicateRiskReport;
  reviewHistory?: RequestReviewEntry[];
  appeal?: RequestAppeal;
  aiAdvisoryReview?: AdvisoryAiReviewResult;
  anonymizedResponseCount?: number;
  updatedAt?: string;
  hospitalId?: string;
}

export interface NotificationAlert {
  id: string;
  requestId: string;
  requestCode: string;
  patientName: string;
  hospitalName: string;
  bloodType: BloodType;
  urgency: UrgencyLevel;
  timestamp: string;
  unitsNeeded: number;
  distanceKm?: number;
  read: boolean;
  dataSource?: DataSourceMode;
}

// Blood compatibility matrices based on international transfusion guidelines
// Who can GIVE to a patient of this blood type (Recipient -> Eligible Donors)
export const COMPATIBLE_DONORS_FOR_RECIPIENT: Record<BloodType, BloodType[]> = {
  'O-': ['O-'],
  'O+': ['O-', 'O+'],
  'A-': ['O-', 'A-'],
  'A+': ['O-', 'O+', 'A-', 'A+'],
  'B-': ['O-', 'B-'],
  'B+': ['O-', 'O+', 'B-', 'B+'],
  'AB-': ['O-', 'A-', 'B-', 'AB-'],
  'AB+': ['O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+'], // Universal Recipient
};

// Who a donor of this blood type can GIVE to (Donor -> Eligible Recipients)
export const COMPATIBLE_RECIPIENTS_FOR_DONOR: Record<BloodType, BloodType[]> = {
  'O-': ['O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+'], // Universal Donor
  'O+': ['O+', 'A+', 'B+', 'AB+'],
  'A-': ['A-', 'A+', 'AB-', 'AB+'],
  'A+': ['A+', 'AB+'],
  'B-': ['B-', 'B+', 'AB-', 'AB+'],
  'B+': ['B+', 'AB+'],
  'AB-': ['AB-', 'AB+'],
  'AB+': ['AB+'],
};

// Check eligibility: minimum 90 days (12 weeks for whole blood) cooldown, age 18-65, weight >= 50kg
export function checkDonorEligibility(donor: Donor, targetDate = new Date()): {
  isEligible: boolean;
  daysRemaining: number;
  reason: string;
} {
  // Check age
  if (donor.age < 18 || donor.age > 65) {
    return {
      isEligible: false,
      daysRemaining: 0,
      reason: `Age ${donor.age} is outside the safe donation bracket (18-65 years).`,
    };
  }

  // Check weight
  if (donor.weightKg < 50) {
    return {
      isEligible: false,
      daysRemaining: 0,
      reason: `Weight (${donor.weightKg}kg) is below safe donation minimum (50kg).`,
    };
  }

  // Check last donation date
  if (donor.lastDonationDate) {
    const lastDate = new Date(donor.lastDonationDate);
    const diffTime = targetDate.getTime() - lastDate.getTime();
    const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
    const cooldownDays = 90; // Standard 90 days cooldown

    if (diffDays < cooldownDays) {
      const daysLeft = cooldownDays - diffDays;
      return {
        isEligible: false,
        daysRemaining: daysLeft,
        reason: `Donation cooldown active: ${daysLeft} days until next eligible donation.`,
      };
    }
  }

  // Check medical checklist
  if (!donor.medicalChecklist.healthyToday) {
    return {
      isEligible: false,
      daysRemaining: 7,
      reason: 'Currently marked as feeling unwell or taking temporary medication.',
    };
  }

  if (!donor.medicalChecklist.noRecentTattoo) {
    return {
      isEligible: false,
      daysRemaining: 60,
      reason: 'Recent tattoo or body piercing cooldown period.',
    };
  }

  if (!donor.medicalChecklist.noRecentSurgery) {
    return {
      isEligible: false,
      daysRemaining: 90,
      reason: 'Recent medical or dental surgery recovery period.',
    };
  }

  return {
    isEligible: true,
    daysRemaining: 0,
    reason: 'Fully eligible for blood donation.',
  };
}

// Calculate badge according to donations
export function getDonorBadge(donations: number): Donor['badgeLevel'] {
  if (donations >= 20) return 'Champion';
  if (donations >= 10) return 'Platinum';
  if (donations >= 5) return 'Gold';
  if (donations >= 2) return 'Silver';
  return 'Bronze';
}
