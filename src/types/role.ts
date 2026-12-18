export type CanonicalUserRole = 'DONOR' | 'HOSPITAL' | 'BLOOD_BANK' | 'ORGANIZATION' | 'TRUST_REVIEWER';

export interface RoleMetadata {
  role: CanonicalUserRole;
  label: string;
  shortLabel: string;
  description: string;
  defaultPath: string;
}

export const ROLE_METADATA: Record<CanonicalUserRole, RoleMetadata> = {
  DONOR: {
    role: 'DONOR',
    label: 'Donor',
    shortLabel: 'Donor',
    description: 'Individual voluntary blood donor managing personal profile, eligibility, and camp participation.',
    defaultPath: '/donor/dashboard',
  },
  HOSPITAL: {
    role: 'HOSPITAL',
    label: 'Hospital',
    shortLabel: 'Hospital',
    description: 'Authorized medical institution submitting verified patient blood requests and coordinating with blood banks.',
    defaultPath: '/hospital/dashboard',
  },
  BLOOD_BANK: {
    role: 'BLOOD_BANK',
    label: 'Blood Bank',
    shortLabel: 'Blood Bank',
    description: 'Licensed blood centre managing blood inventory, component processing, expiry monitoring, and hospital supply.',
    defaultPath: '/blood-bank/dashboard',
  },
  ORGANIZATION: {
    role: 'ORGANIZATION',
    label: 'Organization / Community',
    shortLabel: 'Organization / Community',
    description: 'NGO, student club, society, or volunteer group organizing blood camps and community awareness.',
    defaultPath: '/organization/dashboard',
  },
  TRUST_REVIEWER: {
    role: 'TRUST_REVIEWER',
    label: 'Trust Engine / Oversight',
    shortLabel: 'Trust Oversight',
    description: 'Restricted verification & trust oversight reviewing hospitals, community organizations, camps, and requests.',
    defaultPath: '/trust/dashboard',
  },
};

/**
 * Normalizes canonical and legacy role strings strictly.
 * Note: Legacy `'recipient'` is NOT silently mapped to HOSPITAL during auth checks without migration context,
 * except when migrating or formatting display labels; use `normalizeRoleStrict` for active sessions.
 */
export function normalizeRoleStrict(raw?: string | null): CanonicalUserRole | null {
  const val = String(raw || '').trim().toUpperCase();
  if (val === 'DONOR') return 'DONOR';
  if (val === 'HOSPITAL') return 'HOSPITAL';
  if (val === 'BLOOD_BANK') return 'BLOOD_BANK';
  if (val === 'ORGANIZATION' || val === 'COMMUNITY_ORG') return 'ORGANIZATION';
  if (val === 'TRUST_REVIEWER' || val === 'ADMIN' || val === 'ADMIN_REVIEWER') return 'TRUST_REVIEWER';
  return null;
}

export function getRoleDisplayLabel(raw?: string | null): string {
  const strict = normalizeRoleStrict(raw);
  if (strict) return ROLE_METADATA[strict].label;
  if (String(raw || '').toLowerCase() === 'recipient') return 'Hospital / Blood Bank (Legacy Review)';
  return 'System';
}
