import { BloodComponent, BloodType, Donor } from '../types/blood';
import { OrganizationType, PublicCampSummary, PublicOrganizationProfile } from '../types/organization';

export interface DonorPrivacySettings {
  locationSharing: 'approximate' | 'city-only';
  contactSharing: 'relay-only' | 'verified-emergency';
  notificationRadiusKm: number;
  quietHoursEnabled: boolean;
  quietHoursStart: string;
  quietHoursEnd: string;
  notifyBloodRequests: boolean;
  notifyCamps: boolean;
  notifyReminders: boolean;
  notificationFrequency?: 'instant' | 'daily_digest';
}

export interface VerifiedDonationEvent {
  id: string;
  date: string;
  hospitalName: string;
  city: string;
  component: BloodComponent;
  units: number;
  verifiedBy: string;
  certificateRef?: string;
  notes?: string;
}

export interface DonorNotificationItem {
  id: string;
  type: 'request_match' | 'camp_invite' | 'eligibility_reminder' | 'response_ack' | 'org_update';
  title: string;
  message: string;
  requestId?: string;
  orgId?: string;
  campId?: string;
  urgency?: 'Critical' | 'Urgent' | 'Standard';
  bloodTypeNeeded?: BloodType;
  hospitalName?: string;
  city?: string;
  distanceKm?: number;
  timestamp: string;
  read: boolean;
  responseStatus?: 'interested' | 'en-route' | 'declined';
}

export interface CampRsvpRecord {
  campId: string;
  campTitle: string;
  orgName: string;
  campDate: string;
  venue: string;
  city: string;
  rsvpAt: string;
  status: 'confirmed' | 'attended' | 'cancelled';
}

export interface PersonalDonorProfile {
  id: string;
  userId: string;
  identifier: string;
  name: string;
  bloodType: BloodType;
  phone: string;
  email: string;
  age: number;
  gender: 'Male' | 'Female' | 'Other';
  weightKg: number;
  country: string;
  state: string;
  district: string;
  city: string;
  locality: string;
  area: string;
  pinCode: string;
  address: string;
  latitude: number;
  longitude: number;
  lastDonationDate: string;
  isAvailable: boolean;
  eligibleForPlatelets: boolean;
  totalDonations: number;
  streakCount: number;
  badgeLevel: 'Bronze' | 'Silver' | 'Gold' | 'Platinum' | 'Champion';
  registeredAt: string;
  medicalChecklist: {
    weightValid: boolean;
    ageValid: boolean;
    noRecentTattoo: boolean;
    noRecentSurgery: boolean;
    healthyToday: boolean;
  };
  privacySettings: DonorPrivacySettings;
  donationHistory: VerifiedDonationEvent[];
  notifications: DonorNotificationItem[];
  joinedOrganizationIds: string[];
  campRsvps: CampRsvpRecord[];
  bloodBankAppointments?: BloodBankAppointmentRecord[];
}

export interface BloodBankAppointmentRecord {
  id: string;
  bloodBankId: string;
  bloodBankName: string;
  city: string;
  state: string;
  preferredDate: string;
  preferredSlot: string;
  donationType: 'Whole Blood' | 'Platelets' | 'Plasma' | 'Voluntary Walk-in';
  notes?: string;
  status: 'Requested' | 'Confirmed' | 'Cancelled' | 'Completed';
  createdAt: string;
  updatedAt: string;
}

export interface PublicBloodBankSummary {
  id: string;
  officialName: string;
  facilityType: string;
  city: string;
  state: string;
  pinCode: string;
  officialPhone: string;
  emergencyDeskPhone?: string;
  bloodBankLicenseNumber?: string;
  registrationNumber: string;
  hasInHouseBloodBank: boolean;
  status: string;
  isDemoVerified?: boolean;
  donationServices: string[];
  supportsAppointments: boolean;
  donationInstructions: string;
  upcomingCamps: PublicCampSummary[];
}

export interface OrgApplicationPayload {
  applicantEmail: string;
  applicantName: string;
  officialName: string;
  organizationType: OrganizationType;
  registrationNumber: string;
  yearOfEstablishment: number;
  officialEmail: string;
  officialPhone: string;
  registeredAddress: string;
  country: string;
  state: string;
  district: string;
  city: string;
  area: string;
  pinCode: string;
  representative: {
    fullName: string;
    designation: string;
    officialEmail: string;
    contactNumber: string;
    authorizationLetterRef: string;
    authorityProofSummary?: string;
  };
  documents: {
    id: string;
    category: string;
    title: string;
    fileName: string;
    uploadedAt: string;
  }[];
}

export interface OrgApplicationResult {
  id: string;
  status: 'PendingReview' | 'UnderClarification' | 'Approved' | 'Rejected';
  submittedAt: string;
  officialName: string;
  applicantEmail: string;
  reviewNotes?: string;
  trustVerificationId?: string;
  trustDecision?: string;
}

export async function fetchMyDonorProfile(token: string): Promise<PersonalDonorProfile> {
  const res = await fetch('/api/donors/me', {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Failed to load personal donor profile.');
  }
  return res.json();
}

export async function updateMyDonorProfile(
  token: string,
  updates: Partial<PersonalDonorProfile>
): Promise<PersonalDonorProfile> {
  const res = await fetch('/api/donors/me', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(updates),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Failed to update donor profile.');
  }
  return res.json();
}

export async function toggleMyAvailabilityApi(token: string): Promise<PersonalDonorProfile> {
  const res = await fetch('/api/donors/me/availability', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Failed to update availability.');
  }
  return res.json();
}

export async function respondToEmergencyRequestApi(
  token: string,
  requestId: string,
  status: 'interested' | 'en-route' | 'declined',
  note?: string
): Promise<PersonalDonorProfile> {
  const res = await fetch('/api/donors/me/respond', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ requestId, status, note }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Failed to record response.');
  }
  const data = await res.json();
  return data.profile;
}

export async function markDonorNotificationReadApi(
  token: string,
  notifId: string
): Promise<PersonalDonorProfile> {
  const res = await fetch(`/api/donors/me/notifications/${notifId}/read`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Failed to mark notification as read.');
  }
  return res.json();
}

export async function markAllDonorNotificationsReadApi(token: string): Promise<PersonalDonorProfile> {
  const res = await fetch('/api/donors/me/notifications/read-all', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Failed to mark all as read.');
  }
  return res.json();
}

export async function fetchMyJoinedOrganizationsApi(
  token: string
): Promise<{ organizations: PublicOrganizationProfile[] }> {
  const res = await fetch('/api/donors/me/organizations', {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Failed to load joined organizations.');
  }
  return res.json();
}

export async function joinOrganizationApi(token: string, orgId: string): Promise<PersonalDonorProfile> {
  const res = await fetch(`/api/donors/me/organizations/${orgId}/join`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Failed to join organization.');
  }
  return res.json();
}

export async function leaveOrganizationApi(token: string, orgId: string): Promise<PersonalDonorProfile> {
  const res = await fetch(`/api/donors/me/organizations/${orgId}/leave`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Failed to leave organization.');
  }
  return res.json();
}

export async function fetchMyCampsApi(
  token: string
): Promise<{ camps: PublicCampSummary[]; rsvps: CampRsvpRecord[] }> {
  const res = await fetch('/api/donors/me/camps', {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Failed to load camps.');
  }
  return res.json();
}

export async function rsvpCampApi(
  token: string,
  campId: string,
  campDetails: { title: string; orgName: string; date: string; venue: string; city: string }
): Promise<PersonalDonorProfile> {
  const res = await fetch(`/api/camps/${campId}/rsvp`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(campDetails),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Failed to confirm camp RSVP.');
  }
  return res.json();
}

export async function cancelCampRsvpApi(token: string, campId: string): Promise<PersonalDonorProfile> {
  const res = await fetch(`/api/camps/${campId}/rsvp`, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Failed to cancel RSVP.');
  }
  return res.json();
}

export async function submitOrgApplicationApi(payload: OrgApplicationPayload): Promise<OrgApplicationResult> {
  const res = await fetch('/api/orgs/apply', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Failed to submit organization application.');
  }
  return res.json();
}

export async function checkOrgApplicationStatusApi(ref: string): Promise<OrgApplicationResult> {
  const res = await fetch(`/api/orgs/apply/${encodeURIComponent(ref.trim())}`);
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Application not found.');
  }
  return res.json();
}

export async function fetchPublicBloodBanksApi(
  q?: string,
  city?: string
): Promise<{ bloodBanks: PublicBloodBankSummary[]; total: number }> {
  const params = new URLSearchParams();
  if (q) params.set('q', q);
  if (city) params.set('city', city);
  const queryStr = params.toString();
  const res = await fetch(`/api/public/blood-banks${queryStr ? `?${queryStr}` : ''}`);
  if (!res.ok) {
    throw new Error('Failed to load verified blood banks.');
  }
  return res.json();
}

export async function requestBloodBankAppointmentApi(
  token: string,
  payload: {
    bloodBankId: string;
    preferredDate: string;
    preferredSlot: string;
    donationType: 'Whole Blood' | 'Platelets' | 'Plasma' | 'Voluntary Walk-in';
    notes?: string;
  }
): Promise<{ ok: boolean; appointment: BloodBankAppointmentRecord; profile: PersonalDonorProfile }> {
  const res = await fetch('/api/donors/me/blood-bank-appointments', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Failed to request blood bank appointment.');
  }
  return res.json();
}

export async function cancelBloodBankAppointmentApi(
  token: string,
  appointmentId: string
): Promise<{ ok: boolean; profile: PersonalDonorProfile }> {
  const res = await fetch(`/api/donors/me/blood-bank-appointments/${encodeURIComponent(appointmentId)}/cancel`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Failed to cancel appointment.');
  }
  return res.json();
}
