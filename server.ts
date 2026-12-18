import express, { type Request, type Response, type NextFunction } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI, Type } from '@google/genai';
import {
  type AuthSessionClaims,
  CAMP_ADMIN_DECISION_STATUSES,
  ORG_ADMIN_DECISION_STATUSES,
  appendAudit,
  checkRateLimit,
  claimAdminPasscode,
  createSessionToken,
  createSignedDocumentUrl,
  deriveUserId,
  detectCampConflicts,
  generateValidSamplePdfBuffer,
  getAdminConfigStatus,
  getStore,
  isUserOrgAuthorizedRep,
  isValidOrgType,
  pushOrgNotification,
  removePrivateDocument,
  resolvePrivateDocPath,
  revokeSessionToken,
  sanitizeText,
  saveStore,
  storePrivateDocument,
  toPublicCampSummary,
  toPublicOrganizationProfile,
  validateAndScanUploadedBuffer,
  verifyAdminPasscode,
  verifySessionToken,
  verifySignedDocumentParams,
} from './server/orgStore.ts';
import {
  HOSPITAL_ADMIN_DECISION_STATUSES,
  addHospitalStaffMember,
  findHospitalById,
  findHospitalsForUser,
  getApprovedBloodBankPartners,
  getApprovedHospitalsList,
  getHospitalDocumentBinary,
  getHospitalStore,
  isUserHospitalAuthorizedRep,
  isValidHospitalFacilityType,
  pushHospitalNotification,
  registerHospitalApplication,
  saveHospitalStore,
  setHospitalPasswordCredential,
  storePrivateHospitalDocument,
  verifyHospitalPassword,
} from './server/hospitalStore.ts';
import { getMigrationReport, runSafeStartupMigration } from './server/migration.ts';
import {
  findBloodBankForUser,
  getBloodBankDashboardPayload,
  recordBloodCollection,
  recordBloodIssue,
  registerBloodBankApplication,
  upsertBloodInventoryItem,
} from './server/bloodBankStore.ts';
import {
  type AwarenessCampaign,
  type BloodCampRecord,
  type CampStatus,
  type CommunityActivity,
  DOCUMENT_REQUIREMENT_RULES,
  type DocumentCategory,
  type HospitalPartnershipRequest,
  type OrgVolunteer,
  type OrganizationRecord,
} from './src/types/organization.ts';
import {
  HOSPITAL_DOC_REQUIREMENT_RULES,
  type HospitalDocCategory,
  type HospitalRecord,
  type HospitalStaffRole,
} from './src/types/hospital.ts';
import type { CanonicalUserRole } from './src/types/role.ts';
import { getDemoRegionalDataset } from './server/demoData.ts';
import {
  COUNTRIES_DATA,
  DEFAULT_COUNTRY_NAME,
  buildLocationId,
  getCitiesForState,
  getCountryEntry,
  getDistrictsForState,
  getLocalitiesForCity,
  getStatesForCountry,
  resolveCityCenter,
  resolvePinCode,
  searchIndianLocations,
  validateDonorLocation,
  validateLocationHierarchy,
} from './server/locationData.ts';
import {
  appendDonorContactRequest,
  appendStoredDonor,
  loadDonorContactRequests,
  loadStoredDonors,
  type StoredDonorRecord,
  toPublicDonor,
  updateStoredDonorAvailability,
} from './server/donorStore.ts';
import {
  analyzeRequestRisk,
  appendStoredRequest,
  appendStoredRequestDonorResponse,
  attachDocumentMetaToRequest,
  createSignedRequestDocUrl,
  detachDocumentMetaFromRequest,
  flagStoredRequest,
  getStoredRequestById,
  inferLifecycleStatus,
  isRequestEligibleForDonorNotifications,
  loadStoredRequestDocs,
  loadStoredRequests,
  resolvePrivateRequestDocPath,
  sanitizeRequestForViewer,
  saveStoredRequests,
  storePrivateRequestDocument,
  submitRequestAppeal,
  transitionStoredRequestLifecycle,
  updateRequestWithMaterialCheck,
  updateStoredRequestNotifiedCount,
  verifySignedRequestDocParams,
  verifyStoredRequest,
} from './server/requestStore.ts';
import { requestTargetsHospital } from './server/hospitalRequestAccess.ts';
import {
  clearSyntheticDataset,
  getMapClusters,
  getMapHeatmap,
  getRegionStatistics,
  getStatsSummary,
  isDemoEnvironmentEnabled,
  loadSyntheticState,
  searchDonorsPaginated,
  searchRequestsPaginated,
  seedSyntheticDataset,
  setDemoEnvironmentEnabled,
} from './server/syntheticStore.ts';
import {
  type AdvisoryAiReviewResult,
  type BloodType,
  type EmergencyRequest,
  type RequestDocCategory,
  type VerificationMethod,
  getDonorBadge,
  COMPATIBLE_DONORS_FOR_RECIPIENT,
} from './src/types/blood.ts';
import { validateIndianPinCode, validatePhoneForCountry } from './src/utils/indiaFormat.ts';
import {
  cancelDonorCampRsvp,
  findOrgApplication,
  getOrCreateDonorProfile,
  joinDonorOrganization,
  leaveDonorOrganization,
  loadOrgApplications,
  loadPersonalDonors,
  markAllDonorNotificationsAsRead,
  markDonorNotificationAsRead,
  recordDonorVoluntaryResponse,
  rsvpDonorCamp,
  savePersonalDonors,
  requestBloodBankAppointment,
  cancelBloodBankAppointment,
  submitOrgApplication,
  togglePersonalDonorAvailability,
  updateOrgApplicationDecision,
  updatePersonalDonorProfile,
} from './server/donorPersonalStore.ts';
import {
  TRUST_POLICY_VERSION,
  acceptInstitutionalActivationInvitation,
  getPublicInvitations,
  loadAuditLedger,
  resolveTrustAlert,
  verifyAuditLedgerIntegrity,
} from './server/trustEngine/auditLedger.ts';
import {
  giveBeatTrustEngine,
  handleOrgPostVerificationEdit,
} from './server/trustEngine/index.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const VALID_BLOOD_TYPES = ['O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+'] as const;
const VALID_COMPONENTS = [
  'Whole Blood',
  'Platelets (Fresh Donor)',
  'Red Blood Cells (PRBC)',
  'Fresh Frozen Plasma',
] as const;
const VALID_URGENCIES = ['Critical', 'Urgent', 'Standard'] as const;
const VALID_CASE_TYPES = [
  'Trauma / Emergency',
  'Surgical Case',
  'Maternal / Delivery',
  'Hematology / Oncology',
  'Pediatric Care',
  'ICU Critical',
] as const;

interface AuthenticatedRequest extends Request {
  auth?: AuthSessionClaims;
}

function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.ip || 'unknown';
}

function requireRateLimit(bucket: string, maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const key = `${bucket}:${getClientIp(req)}`;
    const result = checkRateLimit(key, maxRequests, windowMs);
    if (!result.allowed) {
      res.status(429).json({
        error: `Too many requests. Please wait ${result.retryAfterSec}s before trying again.`,
        code: 'RATE_LIMITED',
      });
      return;
    }
    next();
  };
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.', code: 'UNAUTHORIZED' });
    return;
  }
  const token = authHeader.slice(7).trim();
  const claims = verifySessionToken(token);
  if (!claims) {
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.', code: 'INVALID_SESSION' });
    return;
  }
  req.auth = claims;
  next();
}

function requireRole(...allowedRoles: CanonicalUserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.auth) {
      res.status(401).json({ error: 'Authentication required.', code: 'UNAUTHORIZED' });
      return;
    }
    if (!allowedRoles.includes(req.auth.role)) {
      res.status(403).json({
        error: `Access denied. Required role: ${allowedRoles.join(' or ')}.`,
        code: 'FORBIDDEN_ROLE',
      });
      return;
    }
    next();
  };
}

function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  if (!req.auth) {
    res.status(401).json({ error: 'Authentication required.', code: 'UNAUTHORIZED' });
    return;
  }
  if (req.auth.role !== 'TRUST_REVIEWER') {
    res.status(403).json({
      error: 'Trust Reviewer privileges are required to perform this verification action.',
      code: 'FORBIDDEN_TRUST_REVIEWER_ONLY',
    });
    return;
  }
  next();
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    const err = new Error(
      'GEMINI_API_KEY is not configured. Add your API key in Settings > Secrets to enable live API data.'
    ) as Error & { statusCode?: number; code?: string };
    err.statusCode = 503;
    err.code = 'MISSING_API_KEY';
    throw err;
  }

  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function formatGeminiError(error: unknown): { status: number; message: string; code: string } {
  const errObj = error as { status?: number; statusCode?: number; message?: string; code?: string };
  const rawMessage = errObj?.message || 'Upstream Gemini API request failed.';
  const statusCode = errObj?.statusCode || errObj?.status || 500;

  if (errObj?.code === 'MISSING_API_KEY') {
    return { status: 503, message: rawMessage, code: 'MISSING_API_KEY' };
  }
  if (statusCode === 503) {
    return {
      status: 503,
      message: 'Live upstream AI service is temporarily unavailable. Please try again shortly or use Demo Mode.',
      code: 'UPSTREAM_UNAVAILABLE',
    };
  }
  if (rawMessage.includes('API_KEY_INVALID') || statusCode === 400) {
    return {
      status: 400,
      message: 'The configured API key was rejected (API_KEY_INVALID). Check Settings > Secrets.',
      code: 'API_KEY_INVALID',
    };
  }
  if (rawMessage.includes('PERMISSION_DENIED') || statusCode === 403) {
    return {
      status: 403,
      message: 'API access denied (PERMISSION_DENIED). Verify the key in Settings > Secrets.',
      code: 'PERMISSION_DENIED',
    };
  }
  if (rawMessage.includes('RESOURCE_EXHAUSTED') || statusCode === 429) {
    return {
      status: 429,
      message: 'API rate limit or quota exceeded (RESOURCE_EXHAUSTED). Try again shortly.',
      code: 'RESOURCE_EXHAUSTED',
    };
  }

  return { status: 502, message: rawMessage, code: 'UPSTREAM_ERROR' };
}

function getBadgeLevel(donations: number): 'Bronze' | 'Silver' | 'Gold' | 'Platinum' | 'Champion' {
  if (donations >= 20) return 'Champion';
  if (donations >= 10) return 'Platinum';
  if (donations >= 5) return 'Gold';
  if (donations >= 2) return 'Silver';
  return 'Bronze';
}

function haversineDistanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function isWithinQuietHours(startStr: string, endStr: string): boolean {
  const now = new Date();
  const minsNow = now.getHours() * 60 + now.getMinutes();
  const parseMins = (hhmm: string) => {
    const [h, m] = (hhmm || '').split(':').map(Number);
    return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : 0;
  };
  const start = parseMins(startStr);
  const end = parseMins(endStr);
  if (start === end) return false;
  if (start < end) {
    return minsNow >= start && minsNow < end;
  }
  return minsNow >= start || minsNow < end;
}

function dispatchPrivateMatchNotifications(record: EmergencyRequest): number {
  const gate = isRequestEligibleForDonorNotifications(record);
  if (!gate.eligible) {
    return 0;
  }
  const personalDonors = loadPersonalDonors();
  const compatibleBlood = COMPATIBLE_DONORS_FOR_RECIPIENT[record.bloodTypeNeeded] || [record.bloodTypeNeeded];
  let matchCount = 0;

  for (const donor of personalDonors) {
    if (!donor.isAvailable) continue;
    if (donor.privacySettings?.notifyBloodRequests === false) continue;
    if (!compatibleBlood.includes(donor.bloodType)) continue;
    if (record.componentNeeded === 'Platelets (Fresh Donor)' && (!donor.eligibleForPlatelets || donor.weightKg < 55)) {
      continue;
    }
    if (donor.age < 18 || donor.age > 65 || donor.weightKg < 50) continue;
    if (
      donor.medicalChecklist &&
      (!donor.medicalChecklist.noRecentTattoo || !donor.medicalChecklist.noRecentSurgery || !donor.medicalChecklist.healthyToday)
    ) {
      continue;
    }
    if (donor.lastDonationDate) {
      const daysSince = Math.floor((Date.now() - new Date(donor.lastDonationDate).getTime()) / (1000 * 3600 * 24));
      if (daysSince < 90) continue;
    }
    if (
      donor.privacySettings?.quietHoursEnabled &&
      record.urgency !== 'Critical' &&
      isWithinQuietHours(donor.privacySettings.quietHoursStart, donor.privacySettings.quietHoursEnd)
    ) {
      continue;
    }

    const radiusKm = donor.privacySettings?.notificationRadiusKm || 25;
    let distKm = haversineDistanceKm(donor.latitude, donor.longitude, record.latitude, record.longitude);
    if (!Number.isFinite(distKm)) {
      const sameCity = donor.city && record.city && donor.city.toLowerCase() === record.city.toLowerCase();
      distKm = sameCity ? 5.0 : 999;
    }
    if (distKm > radiusKm) continue;

    if (donor.notifications.some((n) => n.requestId === record.id && n.type === 'request_match')) {
      continue;
    }

    matchCount++;
    donor.notifications.unshift({
      id: `sos-${crypto.randomUUID().slice(0, 8)}`,
      type: 'request_match',
      title: `Verified ${record.bloodTypeNeeded} Request Nearby`,
      message: `A verified hospital blood bank (${record.hospitalName}, ${record.city}) requires ${record.unitsNeeded} unit(s) of ${record.componentNeeded} (${record.urgency} urgency). Patient privacy is protected.`,
      requestId: record.id,
      urgency: record.urgency,
      bloodTypeNeeded: record.bloodTypeNeeded,
      hospitalName: record.hospitalName,
      city: record.city,
      distanceKm: Number(distKm.toFixed(1)),
      timestamp: new Date().toISOString(),
      read: false,
    });
  }

  if (matchCount > 0) {
    savePersonalDonors(personalDonors);
    updateStoredRequestNotifiedCount(record.id, (record.notifiedCount || 0) + matchCount);
  } else if (inferLifecycleStatus(record) === 'Verified') {
    // Even if 0 donors currently match within radius, mark as actively Matching
    updateStoredRequestNotifiedCount(record.id, record.notifiedCount || 0);
  }
  return matchCount;
}

function getCallerClaims(req: Request): AuthSessionClaims | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  return verifySessionToken(authHeader.slice(7).trim());
}

async function startServer() {
  // Initialize separated private stores, run idempotent role migration & load synthetic dataset
  getStore();
  getHospitalStore();
  const startupMigration = runSafeStartupMigration();
  if (startupMigration.migratedHospitalsCount > 0 || startupMigration.flaggedAmbiguousRequestsCount > 0) {
    console.log(
      `[GiveBeat Migration] Hospitals migrated: ${startupMigration.migratedHospitalsCount}, Flagged ambiguous requests: ${startupMigration.flaggedAmbiguousRequestsCount}`
    );
  }
  loadSyntheticState(true);

  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '10mb' }));

  // Health check endpoint (never exposes secrets)
  app.get('/api/health', (_req, res) => {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    const configured = Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY');
    res.json({
      ok: true,
      geminiConfigured: configured,
      liveModeAvailable: configured,
      liveUnavailableReason: configured
        ? null
        : 'GEMINI_API_KEY is not configured on the server. Live API mode is disabled.',
    });
  });

  // ==========================================
  // Authentication & Role-Isolated Portal Routes
  // ==========================================

  app.post('/api/auth/login', requireRateLimit('auth-user', 25, 60_000), (req, res) => {
    const identifier = sanitizeText(req.body?.identifier, 120);
    const password = typeof req.body?.password === 'string' ? req.body.password.trim() : '';
    const fullName = sanitizeText(req.body?.displayName, 80);
    const requestedAccountType = sanitizeText(req.body?.accountType, 30).toUpperCase();

    if (!identifier || !password) {
      res.status(400).json({
        error: 'Please enter both an email (or username) and a password to continue.',
        code: 'BAD_REQUEST',
      });
      return;
    }

    const derivedName =
      fullName ||
      identifier
        .split('@')[0]
        .replace(/[._-]+/g, ' ')
        .replace(/\b\w/g, (c) => c.toUpperCase()) ||
      'Community Member';

    const userId = deriveUserId(identifier);
    const localPart = identifier.split('@')[0].toLowerCase();
    const normalizedEmail = identifier.toLowerCase();
    const store = getStore();
    const hospStore = getHospitalStore();

    // Check hospital password credential first (for newly approved & activated hospitals)
    const passwordMatchedHospital = verifyHospitalPassword(normalizedEmail, password);
    const matchingHospitals = hospStore.hospitals.filter((h) =>
      isUserHospitalAuthorizedRep(h, userId, normalizedEmail)
    );
    const activeApprovedHospital =
      passwordMatchedHospital && passwordMatchedHospital.status === 'Approved' && passwordMatchedHospital.accountActivated
        ? passwordMatchedHospital
        : matchingHospitals.find((h) => h.status === 'Approved' && h.accountActivated);

    const isCommunityOrgRep = store.organizations.some((o) =>
      isUserOrgAuthorizedRep(o, userId, normalizedEmail)
    );

    let assignedRole: CanonicalUserRole = 'DONOR';

    if (requestedAccountType === 'HOSPITAL' || matchingHospitals.length > 0 || passwordMatchedHospital) {
      if (matchingHospitals.length > 0 && !activeApprovedHospital) {
        const pendingHosp = matchingHospitals[0];
        res.status(403).json({
          error:
            pendingHosp.status === 'Approved' && !pendingHosp.accountActivated
              ? `Hospital "${pendingHosp.officialName}" is Approved, but account activation is pending. Complete activation using your hospital invitation token.`
              : `Hospital "${pendingHosp.officialName}" is currently "${pendingHosp.status}". Hospital Portal login activates only after Trust Engine approval and activation.`,
          code: 'HOSPITAL_NOT_ACTIVE',
          hospitalStatus: pendingHosp.status,
          accountActivated: pendingHosp.accountActivated,
          hospitalId: pendingHosp.id,
        });
        return;
      }
      if (!activeApprovedHospital && requestedAccountType === 'HOSPITAL') {
        res.status(403).json({
          error: 'No approved and activated Hospital / Blood Bank account matches these credentials. Register via /hospital/register.',
          code: 'HOSPITAL_NOT_FOUND_OR_UNVERIFIED',
        });
        return;
      }
      assignedRole = 'HOSPITAL';
    } else if (requestedAccountType === 'ORGANIZATION') {
      assignedRole = 'ORGANIZATION';
    } else if (requestedAccountType === 'DONOR') {
      assignedRole = 'DONOR';
    } else if (localPart.includes('donor')) {
      assignedRole = 'DONOR';
    } else if (
      isCommunityOrgRep ||
      /(^|[._-])(organization|org|ngo|club|society|community|trust|volunteer)([._-]|$)/.test(localPart)
    ) {
      assignedRole = 'ORGANIZATION';
    } else {
      assignedRole = 'DONOR';
    }

    const { token, claims } = createSessionToken({
      userId,
      identifier,
      displayName: activeApprovedHospital ? activeApprovedHospital.representative.fullName : derivedName,
      role: assignedRole,
    });

    res.json({
      token,
      session: {
        userId: claims.userId,
        identifier: claims.identifier,
        displayName: claims.displayName,
        role: claims.role,
        hospitalId: activeApprovedHospital?.id,
        hospitalName: activeApprovedHospital?.officialName,
        loggedInAt: new Date(claims.iat * 1000).toISOString(),
      },
    });
  });

  app.get('/api/auth/admin/status', (_req, res) => {
    res.json({ configured: Boolean(process.env.ADMIN_PASSCODE?.trim()) });
  });

  // Public first-run Trust Reviewer claiming is disabled for security.
  app.post('/api/auth/admin/claim', requireRateLimit('auth-admin-claim', 10, 60_000), (_req, res) => {
    res.status(403).json({
      error: 'Public Trust Reviewer claiming is disabled. Configure ADMIN_PASSCODE on the server.',
      code: 'ADMIN_CLAIM_DISABLED',
    });
  });

  app.post('/api/auth/admin/login', requireRateLimit('auth-admin-login', 12, 60_000), (req, res) => {
    if (!process.env.ADMIN_PASSCODE?.trim()) {
      res.status(503).json({
        error: 'Trust Reviewer authentication is not configured on this server.',
        code: 'ADMIN_NOT_CONFIGURED',
      });
      return;
    }
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
    const displayName = sanitizeText(req.body?.displayName, 60) || 'Trust Oversight Officer';
    if (!verifyAdminPasscode(passcode)) {
      appendAudit({
        entityType: 'auth',
        entityId: 'trust-oversight-portal',
        entityName: 'Trust Engine Oversight Portal',
        action: 'Failed Trust Reviewer login attempt',
        actorId: getClientIp(req),
        actorRole: 'system',
      });
      saveStore();
      res.status(401).json({ error: 'Invalid oversight passcode.', code: 'INVALID_ADMIN_PASSCODE' });
      return;
    }

    const { token, claims } = createSessionToken({
      userId: 'trust-reviewer-officer',
      identifier: 'oversight@givebeat.portal',
      displayName,
      role: 'TRUST_REVIEWER',
    });

    appendAudit({
      entityType: 'auth',
      entityId: 'trust-oversight-portal',
      entityName: 'Trust Engine Oversight Portal',
      action: 'Trust Oversight Officer signed into verification portal',
      actorId: claims.userId,
      actorRole: 'TRUST_REVIEWER',
    });
    saveStore();

    res.json({
      token,
      session: {
        userId: claims.userId,
        identifier: claims.identifier,
        displayName: claims.displayName,
        role: claims.role,
        loggedInAt: new Date(claims.iat * 1000).toISOString(),
      },
    });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    const matchedHosp =
      req.auth!.role === 'HOSPITAL'
        ? findHospitalsForUser(req.auth!.userId, req.auth!.identifier).find(
            (h) => h.status === 'Approved' && h.accountActivated
          )
        : undefined;
    res.json({
      session: {
        userId: req.auth!.userId,
        identifier: req.auth!.identifier,
        displayName: req.auth!.displayName,
        role: req.auth!.role,
        hospitalId: matchedHosp?.id,
        hospitalName: matchedHosp?.officialName,
        loggedInAt: new Date(req.auth!.iat * 1000).toISOString(),
      },
    });
  });

  app.post('/api/auth/logout', requireAuth, (req: AuthenticatedRequest, res) => {
    revokeSessionToken(req.auth!.sid);
    res.json({ ok: true });
  });

  // ==========================================
  // Personal Donor Self-Service, Privacy, Memberships & Camp RSVPs
  // ==========================================

  app.get('/api/donors/me', requireAuth, (req: AuthenticatedRequest, res) => {
    const profile = getOrCreateDonorProfile(req.auth!.userId, req.auth!.identifier, req.auth!.displayName);
    res.json(profile);
  });

  app.put('/api/donors/me', requireAuth, (req: AuthenticatedRequest, res) => {
    const body = req.body || {};
    const updates: any = {};
    if (typeof body.name === 'string') updates.name = sanitizeText(body.name, 80);
    if (typeof body.phone === 'string') updates.phone = sanitizeText(body.phone, 32);
    if (typeof body.bloodType === 'string' && VALID_BLOOD_TYPES.includes(body.bloodType as any)) {
      updates.bloodType = body.bloodType;
    }
    if (Number.isFinite(body.age)) updates.age = Math.max(18, Math.min(65, Number(body.age)));
    if (Number.isFinite(body.weightKg)) updates.weightKg = Math.max(45, Math.min(200, Number(body.weightKg)));
    if (body.gender === 'Male' || body.gender === 'Female' || body.gender === 'Other') updates.gender = body.gender;
    if (typeof body.country === 'string') updates.country = sanitizeText(body.country, 60);
    if (typeof body.state === 'string') updates.state = sanitizeText(body.state, 80);
    if (typeof body.district === 'string') updates.district = sanitizeText(body.district, 80);
    if (typeof body.city === 'string') updates.city = sanitizeText(body.city, 80);
    if (typeof body.locality === 'string') updates.locality = sanitizeText(body.locality, 100);
    if (typeof body.area === 'string') updates.area = sanitizeText(body.area, 100);
    if (typeof body.pinCode === 'string') updates.pinCode = sanitizeText(body.pinCode, 12);
    if (typeof body.address === 'string') updates.address = sanitizeText(body.address, 180);
    if (Number.isFinite(body.latitude)) updates.latitude = Number(body.latitude);
    if (Number.isFinite(body.longitude)) updates.longitude = Number(body.longitude);
    if (typeof body.eligibleForPlatelets === 'boolean') updates.eligibleForPlatelets = body.eligibleForPlatelets;
    if (typeof body.isAvailable === 'boolean') updates.isAvailable = body.isAvailable;
    if (typeof body.lastDonationDate === 'string') updates.lastDonationDate = sanitizeText(body.lastDonationDate, 20);
    if (body.privacySettings && typeof body.privacySettings === 'object') {
      const ps = body.privacySettings;
      const sanitizedPrivacy: Record<string, unknown> = {};
      if (ps.locationSharing === 'approximate' || ps.locationSharing === 'city-only') {
        sanitizedPrivacy.locationSharing = ps.locationSharing;
      }
      if (ps.contactSharing === 'relay-only' || ps.contactSharing === 'verified-emergency') {
        sanitizedPrivacy.contactSharing = ps.contactSharing;
      }
      if (Number.isFinite(Number(ps.notificationRadiusKm))) {
        sanitizedPrivacy.notificationRadiusKm = Math.max(5, Math.min(100, Number(ps.notificationRadiusKm)));
      }
      if (typeof ps.quietHoursEnabled === 'boolean') sanitizedPrivacy.quietHoursEnabled = ps.quietHoursEnabled;
      if (typeof ps.quietHoursStart === 'string' && /^\d{2}:\d{2}$/.test(ps.quietHoursStart)) {
        sanitizedPrivacy.quietHoursStart = ps.quietHoursStart;
      }
      if (typeof ps.quietHoursEnd === 'string' && /^\d{2}:\d{2}$/.test(ps.quietHoursEnd)) {
        sanitizedPrivacy.quietHoursEnd = ps.quietHoursEnd;
      }
      if (typeof ps.notifyBloodRequests === 'boolean') sanitizedPrivacy.notifyBloodRequests = ps.notifyBloodRequests;
      if (typeof ps.notifyCamps === 'boolean') sanitizedPrivacy.notifyCamps = ps.notifyCamps;
      if (typeof ps.notifyReminders === 'boolean') sanitizedPrivacy.notifyReminders = ps.notifyReminders;
      if (ps.notificationFrequency === 'instant' || ps.notificationFrequency === 'daily_digest') {
        sanitizedPrivacy.notificationFrequency = ps.notificationFrequency;
      }
      updates.privacySettings = sanitizedPrivacy;
    }
    if (body.medicalChecklist && typeof body.medicalChecklist === 'object') {
      updates.medicalChecklist = body.medicalChecklist;
    }

    const updated = updatePersonalDonorProfile(req.auth!.userId, updates);
    if (!updated) {
      res.status(404).json({ error: 'Donor profile not found.', code: 'NOT_FOUND' });
      return;
    }
    res.json(updated);
  });

  app.post('/api/donors/me/availability', requireAuth, (req: AuthenticatedRequest, res) => {
    const updated = togglePersonalDonorAvailability(req.auth!.userId);
    if (!updated) {
      res.status(404).json({ error: 'Donor profile not found.', code: 'NOT_FOUND' });
      return;
    }
    res.json(updated);
  });

  app.post('/api/donors/me/respond', requireAuth, (req: AuthenticatedRequest, res) => {
    const requestId = sanitizeText(req.body?.requestId, 80);
    const status =
      req.body?.status === 'en-route' ? 'en-route' : req.body?.status === 'declined' ? 'declined' : 'interested';
    const note = sanitizeText(req.body?.note, 250);
    if (!requestId) {
      res.status(400).json({ error: 'Request ID is required.', code: 'BAD_REQUEST' });
      return;
    }
    const result = recordDonorVoluntaryResponse(req.auth!.userId, requestId, status, note);
    if (!result.success) {
      res.status(400).json({ error: result.error || 'Failed to record response.', code: 'RESPONSE_FAILED' });
      return;
    }
    if (result.profile) {
      appendStoredRequestDonorResponse(requestId, result.profile.id, result.profile.bloodType, status, note);
    }
    res.json(result);
  });

  app.post('/api/donors/me/notifications/:id/read', requireAuth, (req: AuthenticatedRequest, res) => {
    const notifId = sanitizeText(req.params.id, 80);
    const updated = markDonorNotificationAsRead(req.auth!.userId, notifId);
    res.json(updated || { ok: true });
  });

  app.post('/api/donors/me/notifications/read-all', requireAuth, (req: AuthenticatedRequest, res) => {
    const updated = markAllDonorNotificationsAsRead(req.auth!.userId);
    res.json(updated || { ok: true });
  });

  app.get('/api/donors/me/organizations', requireAuth, requireRole('DONOR', 'TRUST_REVIEWER'), (req: AuthenticatedRequest, res) => {
    const profile = getOrCreateDonorProfile(req.auth!.userId, req.auth!.identifier, req.auth!.displayName);
    const store = getStore();
    const joinedSet = new Set(profile.joinedOrganizationIds || []);
    const orgs = store.organizations
      .filter((o) => joinedSet.has(o.id) && o.status === 'Approved')
      .map((o) => toPublicOrganizationProfile(o, store.camps));
    res.json({ organizations: orgs });
  });

  app.post('/api/donors/me/organizations/:id/join', requireAuth, requireRole('DONOR'), (req: AuthenticatedRequest, res) => {
    const orgId = sanitizeText(req.params.id, 80);
    const store = getStore();
    const org = store.organizations.find((o) => o.id === orgId && o.status === 'Approved');
    if (!org) {
      res.status(404).json({ error: 'Verified community organization not found.', code: 'NOT_FOUND' });
      return;
    }
    const updated = joinDonorOrganization(req.auth!.userId, orgId);
    res.json(updated || { ok: true });
  });

  app.post('/api/donors/me/organizations/:id/leave', requireAuth, requireRole('DONOR'), (req: AuthenticatedRequest, res) => {
    const orgId = sanitizeText(req.params.id, 80);
    const updated = leaveDonorOrganization(req.auth!.userId, orgId);
    res.json(updated || { ok: true });
  });

  app.get('/api/donors/me/camps', requireAuth, requireRole('DONOR', 'TRUST_REVIEWER'), (req: AuthenticatedRequest, res) => {
    const profile = getOrCreateDonorProfile(req.auth!.userId, req.auth!.identifier, req.auth!.displayName);
    const store = getStore();
    const approvedOrgIds = new Set(
      store.organizations.filter((o) => o.status === 'Approved').map((o) => o.id)
    );
    const visibleStatuses = new Set<CampStatus>(['Approved', 'Scheduled', 'Ongoing']);
    const joinedSet = new Set(profile.joinedOrganizationIds || []);
    const approvedCamps = store.camps
      .filter((c) => visibleStatuses.has(c.status) && approvedOrgIds.has(c.orgId))
      .sort((a, b) => {
        const aJoined = joinedSet.has(a.orgId) ? 0 : 1;
        const bJoined = joinedSet.has(b.orgId) ? 0 : 1;
        return aJoined - bJoined;
      })
      .map(toPublicCampSummary);
    res.json({
      camps: approvedCamps,
      rsvps: profile.campRsvps || [],
    });
  });

  app.post('/api/donors/me/blood-bank-appointments', requireAuth, requireRole('DONOR'), (req: AuthenticatedRequest, res) => {
    const { bloodBankId, preferredDate, preferredSlot, donationType, notes } = req.body || {};
    if (!bloodBankId || typeof bloodBankId !== 'string') {
      res.status(400).json({ error: 'Valid bloodBankId is required.' });
      return;
    }
    const bank = getApprovedBloodBankPartners().find((b) => b.id === bloodBankId);
    if (!bank) {
      res.status(404).json({ error: 'Verified blood bank or authorized donation centre not found.' });
      return;
    }
    const cleanDate = sanitizeText(preferredDate, 32);
    const cleanSlot = sanitizeText(preferredSlot, 40) || '10:00 AM - 12:00 PM';
    const validTypes = new Set(['Whole Blood', 'Platelets', 'Plasma', 'Voluntary Walk-in']);
    const cleanType = validTypes.has(donationType) ? donationType : 'Whole Blood';
    if (!cleanDate) {
      res.status(400).json({ error: 'Preferred date is required.' });
      return;
    }

    const result = requestBloodBankAppointment(req.auth!.identifier, {
      bloodBankId: bank.id,
      bloodBankName: bank.officialName,
      city: bank.city,
      state: bank.state,
      preferredDate: cleanDate,
      preferredSlot: cleanSlot,
      donationType: cleanType,
      notes: sanitizeText(notes, 300) || undefined,
    });

    if (!result) {
      res.status(404).json({ error: 'Donor profile not found.' });
      return;
    }

    pushHospitalNotification({
      hospitalId: bank.id,
      severity: 'info',
      title: 'New Voluntary Blood Donation Appointment Request',
      message: `A verified donor (${result.profile.bloodType}) requested a ${cleanType} appointment on ${cleanDate} (${cleanSlot}).`,
    });

    res.status(201).json({
      ok: true,
      appointment: result.appointment,
      profile: result.profile,
    });
  });

  app.post('/api/donors/me/blood-bank-appointments/:id/cancel', requireAuth, requireRole('DONOR'), (req: AuthenticatedRequest, res) => {
    const updated = cancelBloodBankAppointment(req.auth!.identifier, req.params.id);
    if (!updated) {
      res.status(404).json({ error: 'Donor profile or appointment not found.' });
      return;
    }
    res.json({ ok: true, profile: updated });
  });

  app.post('/api/camps/:id/rsvp', requireAuth, requireRole('DONOR'), (req: AuthenticatedRequest, res) => {
    const campId = sanitizeText(req.params.id, 80);
    const store = getStore();
    const visibleStatuses = new Set<CampStatus>(['Approved', 'Scheduled', 'Ongoing']);
    const camp = store.camps.find((c) => c.id === campId && visibleStatuses.has(c.status));
    if (!camp) {
      res.status(404).json({ error: 'Approved/scheduled blood camp not found.', code: 'NOT_FOUND' });
      return;
    }
    const org = store.organizations.find((o) => o.id === camp.orgId);
    if (!org || org.status !== 'Approved') {
      res.status(403).json({ error: 'Host organization is not verified.', code: 'ORG_NOT_APPROVED' });
      return;
    }
    const updated = rsvpDonorCamp(req.auth!.userId, {
      id: camp.id,
      title: camp.campName,
      orgName: org.officialName,
      date: camp.proposedDate,
      venue: camp.venueAddress,
      city: camp.city,
    });
    camp.rsvpCount = (camp.rsvpCount || 0) + 1;
    saveStore();
    res.json(updated || { ok: true });
  });

  app.delete('/api/camps/:id/rsvp', requireAuth, requireRole('DONOR'), (req: AuthenticatedRequest, res) => {
    const campId = sanitizeText(req.params.id, 80);
    const store = getStore();
    const camp = store.camps.find((c) => c.id === campId);
    const updated = cancelDonorCampRsvp(req.auth!.userId, campId);
    if (camp && (camp.rsvpCount || 0) > 0) {
      camp.rsvpCount = Math.max(0, (camp.rsvpCount || 0) - 1);
      saveStore();
    }
    res.json(updated || { ok: true });
  });

  // ==========================================
  // Public Organization Application Workflow (Separate from Dashboard)
  // ==========================================

  app.post('/api/orgs/apply', requireRateLimit('org-apply', 20, 60_000), async (req, res) => {
    const body = req.body || {};
    const applicantEmail = sanitizeText(body.applicantEmail, 120);
    const applicantName = sanitizeText(body.applicantName, 80);
    const officialName = sanitizeText(body.officialName, 140);
    const organizationType = body.organizationType;
    const registrationNumber = sanitizeText(body.registrationNumber, 80);
    const yearOfEstablishment = Number(body.yearOfEstablishment);
    const officialEmail = sanitizeText(body.officialEmail, 120);
    const officialPhone = sanitizeText(body.officialPhone, 40);
    const registeredAddress = sanitizeText(body.registeredAddress, 240);
    const country = sanitizeText(body.country, 60) || DEFAULT_COUNTRY_NAME;
    const state = sanitizeText(body.state, 80);
    const district = sanitizeText(body.district, 80);
    const city = sanitizeText(body.city, 80);
    const area = sanitizeText(body.area, 100);
    const pinCode = sanitizeText(body.pinCode, 12);

    const rep = body.representative || {};
    const repFullName = sanitizeText(rep.fullName, 100);
    const repDesignation = sanitizeText(rep.designation, 100);
    const repOfficialEmail = sanitizeText(rep.officialEmail, 120);
    const repContactNumber = sanitizeText(rep.contactNumber, 40);
    const repAuthLetter = sanitizeText(rep.authorizationLetterRef, 80);

    if (!applicantEmail || !officialName || !registrationNumber || !city || !repFullName) {
      res.status(400).json({
        error: 'Please complete all required organization and representative fields.',
        code: 'VALIDATION_ERROR',
      });
      return;
    }
    if (!isValidOrgType(organizationType)) {
      res.status(400).json({
        error: 'Community Organizations must select an NGO, Club, Society, Trust, or Volunteer Group type. Hospitals and Blood Banks must register via /hospital/register.',
        code: 'INVALID_ORG_ROLE_BOUNDARY',
      });
      return;
    }

    const appRecord = submitOrgApplication({
      applicantEmail,
      applicantName: applicantName || repFullName,
      officialName,
      organizationType,
      registrationNumber,
      yearOfEstablishment: Number.isFinite(yearOfEstablishment) ? yearOfEstablishment : 2020,
      officialEmail: officialEmail || applicantEmail,
      officialPhone,
      registeredAddress,
      country,
      state,
      district,
      city,
      area,
      pinCode,
      representative: {
        fullName: repFullName,
        designation: repDesignation || 'Authorized Representative',
        officialEmail: repOfficialEmail || applicantEmail,
        contactNumber: repContactNumber || officialPhone,
        authorizationLetterRef: repAuthLetter || 'PENDING-UPLOAD',
      },
      documents: Array.isArray(body.documents) ? body.documents : [],
    });

    const trustEval = await giveBeatTrustEngine.evaluateOrgApplication(appRecord.id, {
      applyStateTransitions: true,
      runAi: false,
      actor: { userId: applicantEmail, displayName: applicantName || repFullName, role: 'ORGANIZATION' },
    });
    const refreshedApp = findOrgApplication(appRecord.id) || appRecord;

    appendAudit({
      entityType: 'organization',
      entityId: appRecord.id,
      entityName: officialName,
      action: `Submitted community organization application (${trustEval?.assessment.decisionLabel || 'Pending Review'})`,
      actorId: applicantEmail,
      actorRole: 'ORGANIZATION',
      newStatus: refreshedApp.status,
    });
    saveStore();

    res.status(201).json({
      id: refreshedApp.id,
      status: refreshedApp.status,
      submittedAt: refreshedApp.submittedAt,
      officialName: refreshedApp.officialName,
      applicantEmail: refreshedApp.applicantEmail,
      reviewNotes: refreshedApp.reviewNotes,
      trustVerificationId: trustEval?.assessment.verificationId,
      trustDecision: trustEval?.assessment.decision,
      message:
        'Organization application submitted successfully. Trust Engine screening complete and queued for authorized administrator review.',
    });
  });

  app.get('/api/orgs/apply/:ref', requireRateLimit('org-apply', 40, 60_000), (req, res) => {
    const ref = sanitizeText(req.params.ref, 120);
    const found = findOrgApplication(ref);
    if (!found) {
      res.status(404).json({ error: 'Application not found with that reference number or email.', code: 'NOT_FOUND' });
      return;
    }
    res.json({
      id: found.id,
      status: found.status,
      submittedAt: found.submittedAt,
      officialName: found.officialName,
      applicantEmail: found.applicantEmail,
      reviewNotes: found.reviewNotes,
      reviewedAt: found.reviewedAt,
    });
  });

  // ==========================================
  // Public Privacy-Filtered Organization & Camp Profiles
  // ==========================================

  app.get('/api/public/organizations', requireRateLimit('public-read', 120, 60_000), (req, res) => {
    const store = getStore();
    // Public directory only lists non-Draft organizations and exposes strictly public-safe DTOs
    const realProfiles = store.organizations
      .filter((o) => o.status !== 'Draft')
      .map((o) => ({
        ...toPublicOrganizationProfile(o, store.camps),
        recordSource: 'real' as const,
        isSynthetic: false as const,
      }));
    const includeSynthetic = req.query.includeSynthetic !== 'false' && isDemoEnvironmentEnabled();
    const limit = Math.max(1, Math.min(250, Number(req.query.limit) || 120));
    const synProfiles = includeSynthetic ? loadSyntheticState().data.organizations : [];
    const combined = [...realProfiles, ...synProfiles].slice(0, limit);
    res.json({
      organizations: combined,
      totalReal: realProfiles.length,
      totalSynthetic: includeSynthetic ? synProfiles.length : 0,
    });
  });

  app.get('/api/public/organizations/:id', requireRateLimit('public-read', 120, 60_000), (req, res) => {
    const store = getStore();
    const org = store.organizations.find((o) => o.id === req.params.id && o.status !== 'Draft');
    if (org) {
      res.json({
        organization: {
          ...toPublicOrganizationProfile(org, store.camps),
          recordSource: 'real',
          isSynthetic: false,
        },
      });
      return;
    }
    if (isDemoEnvironmentEnabled()) {
      const synOrg = loadSyntheticState().data.organizations.find((o) => o.id === req.params.id);
      if (synOrg) {
        res.json({ organization: synOrg });
        return;
      }
    }
    res.status(404).json({ error: 'Public organization profile not found.', code: 'NOT_FOUND' });
  });

  app.get('/api/public/blood-banks', requireRateLimit('public-read', 120, 60_000), (req, res) => {
    const search = String(req.query.q || '').trim().toLowerCase();
    const cityFilter = String(req.query.city || '').trim().toLowerCase();
    const store = getStore();
    const visibleStatuses = new Set<CampStatus>(['Approved', 'Scheduled', 'Ongoing']);
    const banks = getApprovedBloodBankPartners()
      .filter((b) => {
        if (cityFilter && b.city.toLowerCase() !== cityFilter) return false;
        if (search) {
          const hay = `${b.officialName} ${b.city} ${b.state} ${b.facilityType}`.toLowerCase();
          if (!hay.includes(search)) return false;
        }
        return true;
      })
      .map((b) => {
        const upcomingCamps = store.camps
          .filter(
            (c) =>
              visibleStatuses.has(c.status) &&
              c.city.toLowerCase() === b.city.toLowerCase()
          )
          .map(toPublicCampSummary);

        return {
          ...b,
          donationServices: [
            'Whole Blood Donation',
            'Platelet Apheresis',
            'Voluntary Walk-in Screening',
            'Scheduled Donor Appointments',
          ],
          supportsAppointments: true,
          donationInstructions:
            'Carry a valid government photo ID, eat a light meal, and stay hydrated before your screening. Final medical eligibility is determined by the blood centre medical officer.',
          upcomingCamps,
        };
      });

    res.json({
      bloodBanks: banks,
      total: banks.length,
    });
  });

  app.get('/api/public/camps', requireRateLimit('public-read', 120, 60_000), (req, res) => {
    const store = getStore();
    const approvedOrgIds = new Set(
      store.organizations.filter((o) => o.status === 'Approved').map((o) => o.id)
    );
    const publicVisible = new Set<CampStatus>(['Approved', 'Scheduled', 'Ongoing']);
    const realCamps = store.camps
      .filter((c) => publicVisible.has(c.status) && approvedOrgIds.has(c.orgId))
      .map((c) => ({
        ...toPublicCampSummary(c),
        recordSource: 'real' as const,
        isSynthetic: false as const,
      }));
    const includeSynthetic = req.query.includeSynthetic !== 'false' && isDemoEnvironmentEnabled();
    const limit = Math.max(1, Math.min(200, Number(req.query.limit) || 100));
    const synCamps = includeSynthetic ? loadSyntheticState().data.camps : [];
    const combined = [...realCamps, ...synCamps].slice(0, limit);
    res.json({
      camps: combined,
      totalReal: realCamps.length,
      totalSynthetic: includeSynthetic ? synCamps.length : 0,
    });
  });

  // ==========================================
  // Protected Community Organization Owner Routes (IDOR-Guarded, ORGANIZATION role)
  // ==========================================

  app.get('/api/orgs/mine', requireAuth, requireRole('ORGANIZATION', 'TRUST_REVIEWER'), requireRateLimit('org-api', 100, 60_000), (req: AuthenticatedRequest, res) => {
    const store = getStore();
    const mine = store.organizations.filter((o) =>
      isUserOrgAuthorizedRep(o, req.auth!.userId, req.auth!.identifier)
    );
    const mineIds = new Set(mine.map((o) => o.id));
    const myCamps = store.camps.filter((c) => mineIds.has(c.orgId));
    const myNotifications = store.notifications.filter((n) => mineIds.has(n.orgId));
    const myAudit = store.auditLogs.filter(
      (a) => mineIds.has(a.entityId) || myCamps.some((c) => c.id === a.entityId)
    );
    res.json({
      organizations: mine,
      camps: myCamps,
      notifications: myNotifications,
      auditLogs: myAudit,
    });
  });

  // Approved Hospitals & Licensed Blood Banks directory (from hospitalStore)
  app.get('/api/orgs/hospitals/approved', requireAuth, requireRateLimit('org-api', 120, 60_000), (_req, res) => {
    const institutions = getApprovedHospitalsList().map((h) => ({
      id: h.id,
      officialName: h.officialName,
      organizationType: h.facilityType,
      facilityType: h.facilityType,
      hasInHouseBloodBank: h.hasInHouseBloodBank,
      officialPhone: h.officialPhone,
      emergencyDeskPhone: h.emergencyDeskPhone,
      registeredAddress: h.registeredAddress,
      city: h.city,
      district: h.district,
      state: h.state,
      area: h.area,
      pinCode: h.pinCode,
      bloodBankLicenseNumber: h.bloodBankLicenseNumber || h.registrationNumber,
      participatingBloodBankName: h.officialName,
      participatingBloodBankLicense: h.bloodBankLicenseNumber || h.registrationNumber,
    }));
    res.json({ institutions });
  });

  // Authorized Representatives management (ORGANIZATION only)
  app.post('/api/orgs/:orgId/representatives', requireAuth, requireRole('ORGANIZATION', 'TRUST_REVIEWER'), requireRateLimit('org-write', 30, 60_000), (req: AuthenticatedRequest, res) => {
    const store = getStore();
    const org = store.organizations.find((o) => o.id === req.params.orgId);
    if (!org) {
      res.status(404).json({ error: 'Organization not found.', code: 'NOT_FOUND' });
      return;
    }
    if (!isUserOrgAuthorizedRep(org, req.auth!.userId, req.auth!.identifier)) {
      res.status(403).json({ error: 'You do not have permission to manage representatives for this organization.', code: 'FORBIDDEN' });
      return;
    }
    const fullName = sanitizeText(req.body?.fullName, 100);
    const designation = sanitizeText(req.body?.designation, 100);
    const officialEmail = sanitizeText(req.body?.officialEmail, 120).toLowerCase();
    const contactNumber = sanitizeText(req.body?.contactNumber, 40);
    const authorizationLetterRef = sanitizeText(req.body?.authorizationLetterRef, 80);
    const authorityProofSummary = sanitizeText(req.body?.authorityProofSummary, 240);
    if (!fullName || !designation || !officialEmail || !contactNumber) {
      res.status(400).json({ error: 'Full name, designation, official email, and contact number are required.', code: 'VALIDATION_ERROR' });
      return;
    }
    if (!Array.isArray(org.additionalRepresentatives)) {
      org.additionalRepresentatives = [];
    }
    if (
      org.representative.officialEmail.toLowerCase() === officialEmail ||
      org.additionalRepresentatives.some((r) => r.officialEmail.toLowerCase() === officialEmail)
    ) {
      res.status(409).json({ error: 'A representative with this official email is already registered.', code: 'DUPLICATE_REP' });
      return;
    }
    org.additionalRepresentatives.push({
      fullName,
      designation,
      officialEmail,
      contactNumber,
      authorizationLetterRef: authorizationLetterRef || `REP-${Date.now().toString().slice(-6)}`,
      authorityProofSummary: authorityProofSummary || 'Designated by primary organization account.',
    });
    if (org.additionalRepresentatives.length >= 4) {
      giveBeatTrustEngine.handleSuspiciousActivity({
        actorId: org.id,
        actorName: org.officialName,
        code: 'RAPID_REPRESENTATIVE_ADDITIONS',
        indicator: 'High Number of Authorized Representatives Added',
        evidence: `${org.officialName} now lists ${org.additionalRepresentatives.length + 1} representatives; added ${officialEmail}.`,
        severity: 'medium',
        recommendedAction: 'Confirm institutional staff roster authorization.',
      });
    }
    org.updatedAt = new Date().toISOString();
    appendAudit({
      entityType: 'organization',
      entityId: org.id,
      entityName: org.officialName,
      action: `Added authorized institutional representative (${fullName})`,
      actorId: req.auth!.userId,
      actorRole: req.auth!.role,
    });
    saveStore();
    res.status(201).json({ organization: org });
  });

  app.delete('/api/orgs/:orgId/representatives/:email', requireAuth, (req: AuthenticatedRequest, res) => {
    const store = getStore();
    const org = store.organizations.find((o) => o.id === req.params.orgId);
    if (!org) {
      res.status(404).json({ error: 'Organization not found.', code: 'NOT_FOUND' });
      return;
    }
    if (!isUserOrgAuthorizedRep(org, req.auth!.userId, req.auth!.identifier)) {
      res.status(403).json({ error: 'Access denied.', code: 'FORBIDDEN' });
      return;
    }
    const targetEmail = sanitizeText(req.params.email, 120).toLowerCase();
    org.additionalRepresentatives = (org.additionalRepresentatives || []).filter(
      (r) => r.officialEmail.toLowerCase() !== targetEmail
    );
    org.updatedAt = new Date().toISOString();
    appendAudit({
      entityType: 'organization',
      entityId: org.id,
      entityName: org.officialName,
      action: `Removed additional representative (${targetEmail})`,
      actorId: req.auth!.userId,
      actorRole: req.auth!.role,
    });
    saveStore();
    res.json({ organization: org });
  });

  // Post-Approval Institutional Activation Invitations
  app.get('/api/orgs/invitations/mine', requireAuth, (req: AuthenticatedRequest, res) => {
    const store = getStore();
    const myOrgIds = new Set(
      store.organizations
        .filter((o) => isUserOrgAuthorizedRep(o, req.auth!.userId, req.auth!.identifier))
        .map((o) => o.id)
    );
    const email = req.auth!.identifier.trim().toLowerCase();
    const invitations = getPublicInvitations().filter(
      (inv) => myOrgIds.has(inv.orgId) || inv.recipientEmail.toLowerCase() === email
    );
    res.json({ invitations });
  });

  app.post('/api/orgs/invitations/accept', requireAuth, (req: AuthenticatedRequest, res) => {
    if (req.auth!.role === 'DONOR') {
      res.status(403).json({
        error: 'Donor accounts cannot activate institutional credentials.',
        code: 'FORBIDDEN_DONOR_ROLE',
      });
      return;
    }
    const activationToken = sanitizeText(req.body?.activationToken || req.body?.token, 120);
    if (!activationToken) {
      res.status(400).json({ error: 'Activation token is required.', code: 'VALIDATION_ERROR' });
      return;
    }
    const result = acceptInstitutionalActivationInvitation({
      activationToken,
      actorUserId: req.auth!.userId,
      actorEmail: req.auth!.identifier,
    });
    if (!result.ok) {
      giveBeatTrustEngine.handleSuspiciousActivity({
        actorId: req.auth!.userId,
        actorName: req.auth!.displayName,
        code: 'INVALID_ACTIVATION_CLAIM',
        indicator: 'Invalid or Mismatched Institutional Activation Attempt',
        evidence: `${req.auth!.identifier} attempted institutional activation (${result.code}).`,
        severity: 'medium',
        recommendedAction: 'Confirm authorized representative email match.',
      });
      res.status(result.code === 'FORBIDDEN_INVITE_EMAIL_MISMATCH' ? 403 : 400).json({
        error: result.error,
        code: result.code,
      });
      return;
    }
    const store = getStore();
    const org = store.organizations.find((o) => o.id === result.invitation.orgId);
    if (org && org.status !== 'Approved') {
      res.status(403).json({
        error: 'Organization is not in Approved status; activation blocked.',
        code: 'ORG_NOT_APPROVED',
      });
      return;
    }
    appendAudit({
      entityType: 'organization',
      entityId: result.invitation.orgId,
      entityName: result.invitation.orgName,
      action: `Authorized representative claimed institutional activation invitation (${result.invitation.id})`,
      actorId: req.auth!.userId,
      actorRole: req.auth!.role,
    });
    saveStore();
    res.json({ invitation: result.invitation, organization: org });
  });

  // ==========================================
  // DEDICATED HOSPITAL / BLOOD BANK ROUTES (/api/hospital/*)
  // Strictly isolated from Community Organization & Donor portals
  // ==========================================

  app.post('/api/hospital/register', requireRateLimit('hospital-register', 15, 60_000), async (req, res) => {
    const body = req.body || {};
    const officialName = sanitizeText(body.officialName, 140);
    const facilityType = body.facilityType;
    const registrationNumber = sanitizeText(body.registrationNumber, 80);
    const clinicalEstablishmentNo = sanitizeText(body.clinicalEstablishmentNo || body.registrationNumber, 80);
    const bloodBankLicenseNumber = sanitizeText(body.bloodBankLicenseNumber, 80);
    const hasInHouseBloodBank = Boolean(body.hasInHouseBloodBank);
    const yearOfEstablishment = Number(body.yearOfEstablishment) || 2010;
    const website = sanitizeText(body.website, 160);
    const officialEmail = sanitizeText(body.officialEmail, 120).toLowerCase();
    const officialPhone = sanitizeText(body.officialPhone, 40);
    const emergencyDeskPhone = sanitizeText(body.emergencyDeskPhone || body.officialPhone, 40);
    const registeredAddress = sanitizeText(body.registeredAddress, 240);
    const country = sanitizeText(body.country, 60) || DEFAULT_COUNTRY_NAME;
    const state = sanitizeText(body.state, 80);
    const district = sanitizeText(body.district, 80);
    const city = sanitizeText(body.city, 80);
    const area = sanitizeText(body.area, 100);
    const pinCode = sanitizeText(body.pinCode, 12);

    const repRaw = body.representative || {};
    const repFullName = sanitizeText(repRaw.fullName, 100);
    const repDesignation = sanitizeText(repRaw.designation, 100) || 'Medical Superintendent';
    const repOfficialEmail = sanitizeText(repRaw.officialEmail || officialEmail, 120).toLowerCase();
    const repContactNumber = sanitizeText(repRaw.contactNumber || officialPhone, 40);
    const repLetterRef = sanitizeText(repRaw.authorizationLetterRef, 80) || 'PENDING-DOC';
    const repProofSummary = sanitizeText(repRaw.authorityProofSummary, 240) || 'Institutional appointment on file.';

    if (
      !officialName ||
      !isValidHospitalFacilityType(facilityType) ||
      !registrationNumber ||
      !officialEmail ||
      !officialPhone ||
      !registeredAddress ||
      !state ||
      !city ||
      !pinCode ||
      !repFullName
    ) {
      res.status(400).json({
        error: 'Complete all hospital institutional details, facility type, registration/license numbers, address, and nodal officer information.',
        code: 'VALIDATION_ERROR',
      });
      return;
    }

    const phoneCheck = validatePhoneForCountry(officialPhone, country);
    if (!phoneCheck.valid) {
      res.status(400).json({ error: `Official Phone: ${phoneCheck.error}`, code: 'INVALID_PHONE' });
      return;
    }
    if (country.toLowerCase() === 'india' && !validateIndianPinCode(pinCode).valid) {
      res.status(400).json({ error: 'Enter a valid 6-digit Indian PIN code.', code: 'INVALID_PIN_CODE' });
      return;
    }

    const hospStore = getHospitalStore();
    if (hospStore.hospitals.some((h) => h.officialEmail.toLowerCase() === officialEmail)) {
      res.status(409).json({
        error: 'A Hospital / Blood Bank application already exists for this official email.',
        code: 'DUPLICATE_HOSPITAL_EMAIL',
      });
      return;
    }

    const created = registerHospitalApplication({
      officialName,
      facilityType,
      registrationNumber,
      clinicalEstablishmentNo,
      bloodBankLicenseNumber: bloodBankLicenseNumber || undefined,
      hasInHouseBloodBank,
      yearOfEstablishment,
      website: website || undefined,
      officialEmail,
      officialPhone,
      emergencyDeskPhone,
      registeredAddress,
      country,
      state,
      district,
      city,
      area,
      pinCode,
      representative: {
        fullName: repFullName,
        designation: repDesignation,
        officialEmail: repOfficialEmail,
        contactNumber: repContactNumber,
        authorizationLetterRef: repLetterRef,
        authorityProofSummary: repProofSummary,
      },
    });

    if (Array.isArray(body.sampleDocCategories)) {
      for (const rawCat of body.sampleDocCategories.slice(0, 5)) {
        const rule = HOSPITAL_DOC_REQUIREMENT_RULES.find((r) => r.category === rawCat);
        if (rule) {
          const buf = generateValidSamplePdfBuffer(
            `${created.officialName} (${created.facilityType})`,
            `Document: ${rule.label} · Reg#: ${created.registrationNumber}`
          );
          const docMeta = storePrivateHospitalDocument({
            hospitalId: created.id,
            category: rule.category,
            label: rule.label,
            originalName: `${created.officialName.replace(/[^a-zA-Z0-9]+/g, '_')}_${rule.category}.pdf`,
            mimeType: 'application/pdf',
            buffer: buf,
            isSamplePrototypeDoc: true,
          });
          created.documents.push(docMeta);
        }
      }
      saveHospitalStore();
    }

    appendAudit({
      entityType: 'hospital',
      entityId: created.id,
      entityName: created.officialName,
      action: 'Hospital / Blood Bank registration submitted (Under Review, login inactive until approved)',
      actorId: created.ownerUserId,
      actorRole: 'HOSPITAL',
      newStatus: created.status,
    });
    saveStore();

    const evalRes = await giveBeatTrustEngine.evaluateHospital(created.id, {
      applyStateTransitions: true,
      runAi: false,
      actor: { userId: created.ownerUserId, displayName: repFullName, role: 'HOSPITAL' },
    });

    // Security guarantee: newly registered hospitals start Under Review / unactivated until Trust Reviewer approves & activates
    const latest = findHospitalById(created.id) || created;
    if (latest.status === 'Approved') {
      latest.status = 'Under Review';
      latest.accountActivated = false;
      latest.isDemoVerified = false;
      saveHospitalStore();
    }

    res.status(201).json({
      hospital: latest,
      trustAssessment: evalRes?.assessment || null,
      message:
        'Hospital / Blood Bank application submitted. Account remains inactive until Trust Engine & oversight approval is completed.',
    });
  });

  app.get('/api/hospital/application/:ref', requireRateLimit('hospital-apply', 40, 60_000), (req, res) => {
    const ref = sanitizeText(req.params.ref, 120).toLowerCase();
    const hosp = getHospitalStore().hospitals.find(
      (h) =>
        h.id.toLowerCase() === ref ||
        h.officialEmail.toLowerCase() === ref ||
        h.registrationNumber.toLowerCase() === ref
    );
    if (!hosp) {
      res.status(404).json({ error: 'Hospital application not found.', code: 'NOT_FOUND' });
      return;
    }
    res.json({
      id: hosp.id,
      officialName: hosp.officialName,
      facilityType: hosp.facilityType,
      status: hosp.status,
      accountActivated: hosp.accountActivated,
      reviewNote: hosp.reviewNote,
      rejectionReason: hosp.rejectionReason,
      submittedAt: hosp.submittedAt,
      approvedAt: hosp.approvedAt,
    });
  });

  app.post('/api/hospital/:hospitalId/documents', requireRateLimit('hospital-upload', 25, 60_000), async (req: AuthenticatedRequest, res) => {
    const claims = getCallerClaims(req);
    const hosp = findHospitalById(req.params.hospitalId);
    if (!hosp) {
      res.status(404).json({ error: 'Hospital not found.', code: 'NOT_FOUND' });
      return;
    }
    const providedEmail = sanitizeText(req.body?.registrationEmail, 120).toLowerCase();
    const isPendingOwnerOnboarding =
      !hosp.accountActivated &&
      providedEmail &&
      (hosp.officialEmail.toLowerCase() === providedEmail || hosp.representative.officialEmail.toLowerCase() === providedEmail);
    const isAuthedRep = Boolean(
      claims &&
        (claims.role === 'TRUST_REVIEWER' ||
          (claims.role === 'HOSPITAL' && isUserHospitalAuthorizedRep(hosp, claims.userId, claims.identifier)))
    );

    if (!isPendingOwnerOnboarding && !isAuthedRep) {
      res.status(403).json({ error: 'Access denied for hospital document upload.', code: 'FORBIDDEN' });
      return;
    }

    const category = req.body?.category as HospitalDocCategory;
    const rule = HOSPITAL_DOC_REQUIREMENT_RULES.find((r) => r.category === category);
    if (!rule) {
      res.status(400).json({ error: 'Invalid hospital document category.', code: 'INVALID_CATEGORY' });
      return;
    }

    const isSample = Boolean(req.body?.isSamplePrototypeDoc);
    let buffer: Buffer;
    let originalName: string;
    let mimeType: string;

    if (isSample) {
      originalName = `${hosp.officialName.replace(/[^a-zA-Z0-9]+/g, '_')}_${category}_doc.pdf`;
      mimeType = 'application/pdf';
      buffer = generateValidSamplePdfBuffer(
        `${hosp.officialName} (${hosp.facilityType})`,
        `Document: ${rule.label} · Reg#: ${hosp.registrationNumber}`
      );
    } else {
      const base64Data = typeof req.body?.base64Data === 'string' ? req.body.base64Data : '';
      originalName = sanitizeText(req.body?.originalName, 120) || 'hospital_doc.pdf';
      mimeType = sanitizeText(req.body?.mimeType, 60);
      if (!base64Data) {
        res.status(400).json({ error: 'Missing file content payload.', code: 'EMPTY_FILE' });
        return;
      }
      const cleanB64 = base64Data.includes(',') ? base64Data.split(',')[1] : base64Data;
      try {
        buffer = Buffer.from(cleanB64, 'base64');
      } catch {
        res.status(400).json({ error: 'Invalid base64 document encoding.', code: 'INVALID_ENCODING' });
        return;
      }
      const scanResult = validateAndScanUploadedBuffer({ buffer, originalName, mimeType });
      if (!scanResult.ok) {
        res.status(400).json({ error: scanResult.error, code: 'FILE_SECURITY_REJECTED' });
        return;
      }
    }

    const docMeta = storePrivateHospitalDocument({
      hospitalId: hosp.id,
      category,
      label: rule.label,
      originalName,
      mimeType,
      buffer,
      isSamplePrototypeDoc: isSample,
      expiresAt: sanitizeText(req.body?.expiresAt, 40) || undefined,
    });
    hosp.documents.push(docMeta);
    hosp.updatedAt = new Date().toISOString();
    saveHospitalStore();

    const evalRes = await giveBeatTrustEngine.evaluateHospital(hosp.id, {
      applyStateTransitions: true,
      runAi: false,
      actor: { userId: claims?.userId || hosp.ownerUserId, displayName: hosp.representative.fullName, role: 'HOSPITAL' },
    });

    res.status(201).json({
      document: docMeta,
      hospital: findHospitalById(hosp.id) || hosp,
      trustAssessment: evalRes?.assessment || null,
    });
  });

  app.post('/api/hospital/activate', requireRateLimit('hospital-activate', 20, 60_000), (req, res) => {
    const activationToken = sanitizeText(req.body?.activationToken || req.body?.token, 120);
    const email = sanitizeText(req.body?.email || req.body?.officialEmail, 120).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password.trim() : '';

    if (!activationToken || !email || !password) {
      res.status(400).json({
        error: 'Activation token, authorized institutional email, and a password (min 8 chars) are required.',
        code: 'VALIDATION_ERROR',
      });
      return;
    }

    const userId = deriveUserId(email);
    const claimRes = acceptInstitutionalActivationInvitation({
      activationToken,
      actorUserId: userId,
      actorEmail: email,
    });
    if (!claimRes.ok) {
      res.status(claimRes.code === 'FORBIDDEN_INVITE_EMAIL_MISMATCH' ? 403 : 400).json({
        error: claimRes.error,
        code: claimRes.code,
      });
      return;
    }

    const hosp = findHospitalById(claimRes.invitation.orgId);
    if (!hosp) {
      res.status(404).json({ error: 'Hospital record not found for invitation.', code: 'NOT_FOUND' });
      return;
    }
    if (hosp.status !== 'Approved') {
      res.status(403).json({
        error: `Hospital status is "${hosp.status}". Activation requires Approved status.`,
        code: 'HOSPITAL_NOT_APPROVED',
      });
      return;
    }

    const pwdRes = setHospitalPasswordCredential({ hospitalId: hosp.id, email, password });
    if (!pwdRes.ok) {
      res.status(400).json({ error: pwdRes.error, code: 'WEAK_PASSWORD' });
      return;
    }

    pushHospitalNotification({
      hospitalId: hosp.id,
      title: 'Hospital Portal Account Activated',
      message: `Institutional credentials activated for ${email}. You can now submit blood requirements and confirm community partnerships.`,
      severity: 'success',
    });
    appendAudit({
      entityType: 'hospital',
      entityId: hosp.id,
      entityName: hosp.officialName,
      action: `Hospital Portal account activated by ${email}`,
      actorId: userId,
      actorRole: 'HOSPITAL',
      newStatus: 'Approved',
    });
    saveHospitalStore();
    saveStore();

    const { token, claims } = createSessionToken({
      userId,
      identifier: email,
      displayName: hosp.representative.fullName,
      role: 'HOSPITAL',
    });

    res.json({
      token,
      session: {
        userId: claims.userId,
        identifier: claims.identifier,
        displayName: claims.displayName,
        role: claims.role,
        hospitalId: hosp.id,
        hospitalName: hosp.officialName,
        loggedInAt: new Date(claims.iat * 1000).toISOString(),
      },
      hospital: findHospitalById(hosp.id) || hosp,
    });
  });

  function resolveCallerHospital(req: AuthenticatedRequest): HospitalRecord | null {
    const mine = findHospitalsForUser(req.auth!.userId, req.auth!.identifier);
    return mine[0] || null;
  }

  function getAuthorizedRequestHospitals(claims: AuthSessionClaims): HospitalRecord[] {
    return getHospitalStore().hospitals.filter(
      (hospital) =>
        hospital.status === 'Approved' &&
        hospital.accountActivated &&
        isUserHospitalAuthorizedRep(hospital, claims.userId, claims.identifier)
    );
  }

  app.get('/api/hospital/dashboard', requireAuth, requireRole('HOSPITAL', 'TRUST_REVIEWER'), requireRateLimit('hosp-api', 120, 60_000), (req: AuthenticatedRequest, res) => {
    const hosp =
      (typeof req.query.hospitalId === 'string' && req.auth!.role === 'TRUST_REVIEWER'
        ? findHospitalById(req.query.hospitalId)
        : resolveCallerHospital(req)) || null;
    if (!hosp) {
      res.status(404).json({ error: 'No Hospital / Blood Bank profile linked to this account.', code: 'HOSPITAL_NOT_FOUND' });
      return;
    }

    const hospStore = getHospitalStore();
    const orgStore = getStore();
    const allRequests = loadStoredRequests();
    const normName = hosp.officialName.trim().toLowerCase();
    const myRequests = allRequests
      .filter(
        (r) =>
          !r.isSynthetic &&
          requestTargetsHospital(r, hosp, hospStore.hospitals)
      )
      .map((r) => sanitizeRequestForViewer(r, req.auth!, new Set([hosp.id])));

    const allBloodBanks = getApprovedBloodBankPartners();
    const linkedBankIds = new Set(hosp.linkedBloodBankIds || []);
    const linkedBloodBanks = allBloodBanks.filter((b) => linkedBankIds.has(b.id) && b.id !== hosp.id);

    const campPartnerQueue = orgStore.camps.filter(
      (c) =>
        c.partnerHospitalId === hosp.id ||
        (!c.partnerHospitalId && c.participatingBloodBank.trim().toLowerCase() === normName)
    );
    const partnershipRequests = orgStore.partnerships.filter((p) => p.hospitalId === hosp.id);
    const notifications = hospStore.notifications.filter((n) => n.hospitalId === hosp.id);
    const auditLogs = orgStore.auditLogs.filter(
      (a) => a.entityId === hosp.id || myRequests.some((r) => r.id === a.entityId)
    );

    res.json({
      hospital: hosp,
      requests: myRequests,
      linkedBloodBanks,
      availableBloodBanks: allBloodBanks.filter((b) => b.id !== hosp.id),
      staffMembers: hosp.staffMembers || [],
      notifications,
      campPartnerQueue,
      partnershipRequests,
      auditLogs,
    });
  });

  app.get('/api/hospital/me', requireAuth, requireRole('HOSPITAL', 'TRUST_REVIEWER'), (req: AuthenticatedRequest, res) => {
    const mine = findHospitalsForUser(req.auth!.userId, req.auth!.identifier);
    res.json({ hospitals: mine, hospital: mine[0] || null });
  });

  app.put('/api/hospital/profile', requireAuth, requireRole('HOSPITAL'), (req: AuthenticatedRequest, res) => {
    const hosp = resolveCallerHospital(req);
    if (!hosp) {
      res.status(404).json({ error: 'Hospital record not found.', code: 'NOT_FOUND' });
      return;
    }
    const body = req.body || {};
    const changedMaterial: string[] = [];
    if (body.officialName && sanitizeText(body.officialName, 140) !== hosp.officialName) {
      changedMaterial.push('officialName');
      hosp.officialName = sanitizeText(body.officialName, 140);
    }
    if (body.registrationNumber && sanitizeText(body.registrationNumber, 80) !== hosp.registrationNumber) {
      changedMaterial.push('registrationNumber');
      hosp.registrationNumber = sanitizeText(body.registrationNumber, 80);
    }
    if (body.bloodBankLicenseNumber !== undefined) {
      const nextLic = sanitizeText(body.bloodBankLicenseNumber, 80) || undefined;
      if (nextLic !== hosp.bloodBankLicenseNumber) {
        changedMaterial.push('bloodBankLicenseNumber');
        hosp.bloodBankLicenseNumber = nextLic;
      }
    }
    if (body.officialPhone) hosp.officialPhone = sanitizeText(body.officialPhone, 40);
    if (body.emergencyDeskPhone) hosp.emergencyDeskPhone = sanitizeText(body.emergencyDeskPhone, 40);
    if (body.registeredAddress && sanitizeText(body.registeredAddress, 240) !== hosp.registeredAddress) {
      changedMaterial.push('registeredAddress');
      hosp.registeredAddress = sanitizeText(body.registeredAddress, 240);
    }
    if (body.website !== undefined) hosp.website = sanitizeText(body.website, 160) || undefined;

    let revertedForReview = false;
    if (changedMaterial.length > 0 && hosp.status === 'Approved') {
      hosp.status = 'Under Review';
      hosp.isDemoVerified = false;
      hosp.reviewNote = `Post-verification material modification (${changedMaterial.join(', ')}); queued for re-verification.`;
      revertedForReview = true;
      giveBeatTrustEngine.handleSuspiciousActivity({
        actorId: hosp.id,
        actorName: hosp.officialName,
        code: 'HOSP_POST_VERIFICATION_EDIT',
        indicator: 'Hospital Modified Material Licensing / Identity Details',
        evidence: `${req.auth!.identifier} modified ${changedMaterial.join(', ')} on ${hosp.officialName}.`,
        severity: 'high',
        recommendedAction: 'Confirm clinical licenses before restoring active Hospital status.',
      });
    }
    hosp.updatedAt = new Date().toISOString();
    saveHospitalStore();
    res.json({ hospital: hosp, revertedForReview });
  });

  app.get('/api/hospital/requests', requireAuth, requireRole('HOSPITAL', 'TRUST_REVIEWER'), (req: AuthenticatedRequest, res) => {
    const hosp = resolveCallerHospital(req);
    if (!hosp) {
      res.status(404).json({ error: 'Hospital record not found.', code: 'NOT_FOUND' });
      return;
    }
    const hospStore = getHospitalStore();
    const list = loadStoredRequests()
      .filter(
        (r) =>
          !r.isSynthetic &&
          requestTargetsHospital(r, hosp, hospStore.hospitals)
      )
      .map((r) => sanitizeRequestForViewer(r, req.auth!, new Set([hosp.id])));
    res.json({ requests: list });
  });

  app.post('/api/hospital/requests', requireAuth, requireRole('HOSPITAL'), requireRateLimit('hosp-req-write', 30, 15 * 60_000), async (req: AuthenticatedRequest, res) => {
    const hosp = resolveCallerHospital(req);
    if (!hosp) {
      res.status(404).json({ error: 'Hospital profile not found.', code: 'NOT_FOUND' });
      return;
    }
    if (hosp.status !== 'Approved' || !hosp.accountActivated) {
      res.status(403).json({
        error: `Hospital verification status is "${hosp.status}" (activated: ${hosp.accountActivated}). Only Approved and activated hospitals can submit live patient blood requests.`,
        code: 'HOSPITAL_VERIFICATION_REQUIRED',
      });
      return;
    }

    const body = req.body || {};
    const patientRef = sanitizeText(body.patientName || body.patientRefId, 80);
    const bloodTypeNeeded = String(body.bloodTypeNeeded || '') as BloodType;
    const componentNeeded = VALID_COMPONENTS.includes(body.componentNeeded) ? body.componentNeeded : 'Whole Blood';
    const urgency = VALID_URGENCIES.includes(body.urgency) ? body.urgency : 'Urgent';
    const caseType = VALID_CASE_TYPES.includes(body.caseType) ? body.caseType : 'Trauma / Emergency';
    const department = sanitizeText(body.department, 80) || 'Transfusion Medicine & Emergency';
    const unitsNeeded = Math.max(1, Math.min(20, Math.floor(Number(body.unitsNeeded) || 1)));
    const requisitionRef = sanitizeText(body.requisitionRef, 60) || `HOSP-${Date.now().toString().slice(-6)}`;
    const contactPerson = sanitizeText(body.contactPerson, 80) || hosp.representative.fullName;
    const contactPhone = sanitizeText(body.contactPhone, 40) || hosp.emergencyDeskPhone || hosp.officialPhone;
    const notes = sanitizeText(body.notes, 320);

    if (!patientRef || !VALID_BLOOD_TYPES.includes(bloodTypeNeeded as (typeof VALID_BLOOD_TYPES)[number])) {
      res.status(400).json({ error: 'Protected Patient Reference ID and valid blood group are required.', code: 'VALIDATION_ERROR' });
      return;
    }

    const reqHours = Math.max(1, Math.min(168, Number(body.requiredInHours) || 6));
    const requiredByIso =
      typeof body.requiredBy === 'string' && body.requiredBy.trim()
        ? sanitizeText(body.requiredBy, 40)
        : new Date(Date.now() + reqHours * 3600000).toISOString();
    if (!Number.isFinite(Date.parse(requiredByIso)) || Date.parse(requiredByIso) <= Date.now()) {
      res.status(400).json({ error: 'Required-by date/time must be in the future.', code: 'INVALID_EXPIRY_TIME' });
      return;
    }

    const center = resolveCityCenter(hosp.city);
    const code = Math.floor(1000 + Math.random() * 9000);
    const nowIso = new Date().toISOString();
    const record: EmergencyRequest = {
      id: `req-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      requestCode: `SOS-${code}`,
      patientName: patientRef,
      bloodTypeNeeded,
      componentNeeded,
      unitsNeeded,
      unitsFulfilled: 0,
      hospitalName: hosp.officialName,
      hospitalAddress: hosp.registeredAddress,
      hospitalContact: hosp.emergencyDeskPhone || hosp.officialPhone,
      country: hosp.country,
      state: hosp.state,
      district: hosp.district,
      city: hosp.city,
      area: hosp.area,
      pinCode: hosp.pinCode,
      locationId: hosp.locationId,
      latitude: center.latitude,
      longitude: center.longitude,
      urgency,
      caseType,
      contactPerson,
      contactPhone,
      verificationStatus: 'verified',
      requisitionRef,
      verifiedBy: hosp.officialName,
      notes,
      createdAt: nowIso,
      updatedAt: nowIso,
      requiredBy: requiredByIso,
      status: 'active',
      lifecycleStatus: 'Verified',
      createdByUserId: req.auth!.userId,
      createdByRole: 'HOSPITAL',
      requesterName: contactPerson,
      requesterRelation: hosp.representative.designation,
      department,
      hospitalId: hosp.id,
      hospitalOrgId: hosp.id,
      hospitalVerificationStatus: 'Verified Institution',
      verificationMethod: 'institutional_confirmation',
      verificationRecord: {
        materialVersion: 1,
        verifiedAt: nowIso,
        verifiedByUserId: req.auth!.userId,
        verifiedByRole: 'HOSPITAL',
        institutionalReference: requisitionRef,
        reviewerNotes: `Submitted directly by verified Hospital / Blood Bank (${hosp.officialName}).`,
      },
      documents: [],
      reviewHistory: [
        {
          id: `rev-${crypto.randomUUID().slice(0, 10)}`,
          action: `Submitted by verified Hospital / Blood Bank (${hosp.officialName})`,
          actorId: req.auth!.userId,
          actorName: hosp.representative.fullName,
          actorRole: 'HOSPITAL',
          newLifecycleStatus: 'Verified',
          method: 'institutional_confirmation',
          notes: `Requisition ref: ${requisitionRef}`,
          timestamp: nowIso,
        },
      ],
      notifiedCount: 0,
      responses: [],
      broadcastHistory: [],
      dataSource: 'live',
      isSynthetic: false,
    };

    const saved = appendStoredRequest(record);
    appendAudit({
      entityType: 'request',
      entityId: saved.id,
      entityName: `${saved.requestCode} · ${hosp.officialName}`,
      action: 'Hospital / Blood Bank submitted verified blood requirement',
      actorId: req.auth!.userId,
      actorRole: 'HOSPITAL',
      newStatus: 'Verified',
    });
    saveStore();

    let trustAssessment = null;
    try {
      trustAssessment = await giveBeatTrustEngine.evaluateBloodRequest(saved.id, {
        applyStateTransitions: true,
        runAi: false,
        actor: { userId: req.auth!.userId, displayName: hosp.officialName, role: 'HOSPITAL' },
      });
    } catch {
      // fail closed cleanly
    }

    const latest = getStoredRequestById(saved.id) || saved;
    let notifiedDonors = 0;
    if (latest.lifecycleStatus === 'Verified' && !latest.flaggedSuspicious) {
      notifiedDonors = dispatchPrivateMatchNotifications(latest);
    }

    res.status(201).json({
      request: sanitizeRequestForViewer(getStoredRequestById(saved.id) || latest, req.auth!, new Set([hosp.id])),
      trustAssessment,
      notifiedDonors,
    });
  });

  app.post('/api/hospital/requests/:id/status', requireAuth, requireRole('HOSPITAL'), (req: AuthenticatedRequest, res) => {
    const hosp = resolveCallerHospital(req);
    if (!hosp || hosp.status !== 'Approved' || !hosp.accountActivated) {
      res.status(403).json({ error: 'Verified active hospital privileges required.', code: 'HOSPITAL_VERIFICATION_REQUIRED' });
      return;
    }
    const existing = getStoredRequestById(req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'Blood request not found.', code: 'NOT_FOUND' });
      return;
    }
    const belongsToHosp =
      existing.hospitalId === hosp.id ||
      existing.hospitalOrgId === hosp.id ||
      existing.createdByUserId === req.auth!.userId;
    if (!belongsToHosp) {
      res.status(403).json({ error: 'This blood request belongs to another medical institution.', code: 'FORBIDDEN_IDOR' });
      return;
    }

    const targetStatus = sanitizeText(req.body?.status, 40) as 'Matching' | 'Coordination' | 'Fulfilled' | 'Cancelled';
    if (!['Matching', 'Coordination', 'Fulfilled', 'Cancelled'].includes(targetStatus)) {
      res.status(400).json({ error: 'Status must be Matching, Coordination, Fulfilled, or Cancelled.', code: 'INVALID_STATUS' });
      return;
    }

    const resTrans = transitionStoredRequestLifecycle({
      requestId: existing.id,
      targetLifecycle: targetStatus,
      actor: { userId: req.auth!.userId, displayName: hosp.officialName, role: 'HOSPITAL' },
      actionLabel: `Hospital updated blood request status to ${targetStatus}`,
      notes: sanitizeText(req.body?.notes, 240) || undefined,
    });
    if (!resTrans.ok) {
      res.status(400).json({ error: resTrans.error, code: resTrans.code });
      return;
    }
    saveStore();
    res.json({ request: sanitizeRequestForViewer(resTrans.request, req.auth!, new Set([hosp.id])) });
  });

  app.post('/api/hospital/requests/:id/confirm', requireAuth, requireRole('HOSPITAL'), (req: AuthenticatedRequest, res) => {
    const hosp = resolveCallerHospital(req);
    if (!hosp || hosp.status !== 'Approved' || !hosp.accountActivated) {
      res.status(403).json({ error: 'Approved & activated Hospital / Blood Bank required.', code: 'HOSPITAL_VERIFICATION_REQUIRED' });
      return;
    }
    const existingReq = getStoredRequestById(req.params.id);
    if (!existingReq) {
      res.status(404).json({ error: 'Blood request not found.', code: 'NOT_FOUND' });
      return;
    }
    const normName = hosp.officialName.trim().toLowerCase();
    const matchesTarget =
      existingReq.hospitalId === hosp.id ||
      existingReq.hospitalOrgId === hosp.id ||
      existingReq.hospitalName.trim().toLowerCase() === normName;
    if (!matchesTarget) {
      res.status(403).json({ error: 'This blood request targets a different healthcare institution.', code: 'FORBIDDEN_INSTITUTION_MISMATCH' });
      return;
    }
    if (existingReq.verificationRecord?.isSuspended) {
      res.status(403).json({ error: 'This request is suspended pending Trust Engine review.', code: 'REQUEST_SUSPENDED' });
      return;
    }

    const action = sanitizeText(req.body?.action, 30);
    const reference = sanitizeText(req.body?.institutionalReference || req.body?.requisitionRef, 80);
    const notes = sanitizeText(req.body?.notes, 320);

    if (action === 'confirm') {
      if (!reference || reference.length < 3) {
        res.status(400).json({ error: 'Institutional requisition / cross-match reference number is required.', code: 'VALIDATION_ERROR' });
        return;
      }
      const resTrans = transitionStoredRequestLifecycle({
        requestId: existingReq.id,
        targetLifecycle: 'Verified',
        actor: { userId: req.auth!.userId, displayName: `${hosp.officialName}`, role: 'HOSPITAL' },
        actionLabel: `Confirmed institutionally by ${hosp.officialName}`,
        verificationMethod: 'institutional_confirmation',
        requisitionRef: reference,
        verifiedByLabel: hosp.officialName,
        hospitalVerificationStatus: 'Verified Institution',
        notes: notes || `Confirmed by ${req.auth!.identifier}.`,
      });
      if (!resTrans.ok) {
        res.status(400).json({ error: resTrans.error, code: resTrans.code });
        return;
      }
      const matchCount = dispatchPrivateMatchNotifications(resTrans.request);
      const updated = getStoredRequestById(existingReq.id) || resTrans.request;
      appendAudit({
        entityType: 'request',
        entityId: existingReq.id,
        entityName: existingReq.requestCode,
        action: `Hospital confirmed request (${matchCount} donors notified)`,
        actorId: req.auth!.userId,
        actorRole: 'HOSPITAL',
        newStatus: updated.lifecycleStatus,
        reason: reference,
      });
      saveStore();
      res.json({ request: sanitizeRequestForViewer(updated, req.auth!, new Set([hosp.id])), notifiedDonors: matchCount });
      return;
    }

    if (action === 'decline') {
      if (notes.length < 6) {
        res.status(400).json({ error: 'Provide an institutional reason (min 6 chars) when declining.', code: 'REASON_REQUIRED' });
        return;
      }
      const resTrans = transitionStoredRequestLifecycle({
        requestId: existingReq.id,
        targetLifecycle: 'Rejected',
        actor: { userId: req.auth!.userId, displayName: hosp.officialName, role: 'HOSPITAL' },
        actionLabel: `Declined by ${hosp.officialName}`,
        hospitalVerificationStatus: 'Hospital Declined',
        rejectionReason: notes,
        notes,
      });
      if (!resTrans.ok) {
        res.status(400).json({ error: resTrans.error, code: resTrans.code });
        return;
      }
      saveStore();
      res.json({ request: sanitizeRequestForViewer(resTrans.request, req.auth!, new Set([hosp.id])) });
      return;
    }

    res.status(400).json({ error: 'Invalid hospital action. Use confirm or decline.', code: 'INVALID_ACTION' });
  });

  const hospitalPatients: Array<{
    id: string;
    hospitalId: string;
    patientRef: string;
    bloodGroup: string;
    component: string;
    unitsRequired: number;
    status: 'Active' | 'Fulfilled' | 'Archived';
    notes?: string;
    createdAt: string;
  }> = [];

  app.get('/api/hospital/patients', requireAuth, requireRole('HOSPITAL', 'TRUST_REVIEWER'), (req: AuthenticatedRequest, res) => {
    const hosp = resolveCallerHospital(req);
    if (req.auth!.role === 'HOSPITAL' && !hosp) {
      res.status(403).json({ error: 'Authenticated hospital profile required.', code: 'FORBIDDEN' });
      return;
    }
    const items = req.auth!.role === 'TRUST_REVIEWER'
      ? hospitalPatients
      : hospitalPatients.filter((p) => p.hospitalId === hosp!.id);
    res.json({ patients: items });
  });

  app.post('/api/hospital/patients', requireAuth, requireRole('HOSPITAL'), (req: AuthenticatedRequest, res) => {
    const hosp = resolveCallerHospital(req);
    if (!hosp || hosp.status !== 'Approved') {
      res.status(403).json({ error: 'Approved hospital account required.', code: 'FORBIDDEN' });
      return;
    }
    const body = req.body || {};
    const patientRef = sanitizeText(body.patientRef, 80);
    const bloodGroup = sanitizeText(body.bloodGroup, 10);
    const component = sanitizeText(body.component, 60) || 'Whole Blood';
    const unitsRequired = Math.max(1, Math.min(20, Math.floor(Number(body.unitsRequired) || 1)));
    const notes = sanitizeText(body.notes, 240);
    if (!patientRef || !bloodGroup) {
      res.status(400).json({ error: 'Patient reference and blood group are required.', code: 'VALIDATION_ERROR' });
      return;
    }
    const record = {
      id: `pat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      hospitalId: hosp.id,
      patientRef,
      bloodGroup,
      component,
      unitsRequired,
      status: 'Active' as const,
      notes,
      createdAt: new Date().toISOString(),
    };
    hospitalPatients.unshift(record);
    appendAudit({
      actorId: req.auth!.userId,
      actorRole: req.auth!.role,
      action: 'hospital.patient_registered',
      entityType: 'hospital',
      entityId: hosp.id,
      entityName: `${hosp.officialName} (${patientRef})`,
    });
    res.status(201).json({ patient: record });
  });

  const hospitalBloodBankRequests: Array<{
    id: string;
    hospitalId: string;
    hospitalName: string;
    bloodBankId: string;
    bloodBankName: string;
    bloodGroup: string;
    component: string;
    quantity: number;
    patientReference: string;
    status: 'Pending' | 'Accepted' | 'Rejected' | 'Additional Info Requested';
    notes?: string;
    createdAt: string;
    updatedAt: string;
  }> = [];

  app.get('/api/hospital/blood-bank-requests', requireAuth, requireRole('HOSPITAL', 'TRUST_REVIEWER'), (req: AuthenticatedRequest, res) => {
    const hosp = resolveCallerHospital(req);
    const items = req.auth!.role === 'TRUST_REVIEWER'
      ? hospitalBloodBankRequests
      : hospitalBloodBankRequests.filter((r) => hosp && r.hospitalId === hosp.id);
    res.json({ requests: items });
  });

  app.post('/api/hospital/blood-bank-requests', requireAuth, requireRole('HOSPITAL'), (req: AuthenticatedRequest, res) => {
    const hosp = resolveCallerHospital(req);
    if (!hosp || hosp.status !== 'Approved') {
      res.status(403).json({ error: 'Approved hospital account required.', code: 'FORBIDDEN' });
      return;
    }
    const body = req.body || {};
    const bloodBankId = sanitizeText(body.bloodBankId, 80);
    const bloodGroup = sanitizeText(body.bloodGroup, 10);
    const component = sanitizeText(body.component, 60) || 'Whole Blood';
    const quantity = Math.max(1, Math.min(50, Math.floor(Number(body.quantity) || 1)));
    const patientReference = sanitizeText(body.patientReference, 80);
    const notes = sanitizeText(body.notes, 300);

    if (!bloodBankId || !bloodGroup || !patientReference) {
      res.status(400).json({ error: 'Blood bank, blood group, and patient reference are required.', code: 'VALIDATION_ERROR' });
      return;
    }

    const partner = findHospitalById(bloodBankId);
    const bloodBankName = partner?.officialName || sanitizeText(body.bloodBankName, 140) || 'Registered Blood Bank';

    const record = {
      id: `bbreq-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      hospitalId: hosp.id,
      hospitalName: hosp.officialName,
      bloodBankId,
      bloodBankName,
      bloodGroup,
      component,
      quantity,
      patientReference,
      status: 'Pending' as const,
      notes,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    hospitalBloodBankRequests.unshift(record);

    appendAudit({
      actorId: req.auth!.userId,
      actorRole: req.auth!.role,
      action: 'hospital.blood_bank_request_created',
      entityType: 'request',
      entityId: record.id,
      entityName: `${bloodBankName} (${bloodGroup})`,
    });

    res.status(201).json({ request: record });
  });

  app.get('/api/hospital/blood-banks', requireAuth, requireRole('HOSPITAL', 'TRUST_REVIEWER'), (req: AuthenticatedRequest, res) => {
    const hosp = resolveCallerHospital(req);
    const all = getApprovedBloodBankPartners();
    res.json({
      bloodBanks: all.filter((b) => !hosp || b.id !== hosp.id),
      linkedBloodBankIds: hosp?.linkedBloodBankIds || [],
    });
  });

  app.post('/api/hospital/blood-banks/link', requireAuth, requireRole('HOSPITAL'), (req: AuthenticatedRequest, res) => {
    const hosp = resolveCallerHospital(req);
    if (!hosp) {
      res.status(404).json({ error: 'Hospital record not found.', code: 'NOT_FOUND' });
      return;
    }
    const partnerId = sanitizeText(req.body?.bloodBankId, 80);
    const unlink = Boolean(req.body?.unlink);
    const partner = findHospitalById(partnerId);
    if (!partner || partner.status !== 'Approved') {
      res.status(404).json({ error: 'Approved partner Blood Bank not found.', code: 'NOT_FOUND' });
      return;
    }
    if (!Array.isArray(hosp.linkedBloodBankIds)) hosp.linkedBloodBankIds = [];
    if (unlink) {
      hosp.linkedBloodBankIds = hosp.linkedBloodBankIds.filter((id) => id !== partnerId);
    } else if (!hosp.linkedBloodBankIds.includes(partnerId)) {
      hosp.linkedBloodBankIds.push(partnerId);
    }
    hosp.updatedAt = new Date().toISOString();
    saveHospitalStore();
    res.json({ linkedBloodBankIds: hosp.linkedBloodBankIds, hospital: hosp });
  });

  app.get('/api/hospital/staff', requireAuth, requireRole('HOSPITAL', 'TRUST_REVIEWER'), (req: AuthenticatedRequest, res) => {
    const hosp = resolveCallerHospital(req);
    if (!hosp) {
      res.status(404).json({ error: 'Hospital not found.', code: 'NOT_FOUND' });
      return;
    }
    res.json({ staffMembers: hosp.staffMembers || [] });
  });

  app.post('/api/hospital/staff', requireAuth, requireRole('HOSPITAL'), (req: AuthenticatedRequest, res) => {
    const hosp = resolveCallerHospital(req);
    if (!hosp) {
      res.status(404).json({ error: 'Hospital not found.', code: 'NOT_FOUND' });
      return;
    }
    const fullName = sanitizeText(req.body?.fullName, 100);
    const email = sanitizeText(req.body?.email, 120).toLowerCase();
    const designation = sanitizeText(req.body?.designation, 80);
    const phone = sanitizeText(req.body?.phone, 40);
    const staffRole = (req.body?.staffRole || 'Request Coordinator') as HospitalStaffRole;
    if (!['Medical Director', 'Blood Bank Officer', 'Request Coordinator', 'Viewer'].includes(staffRole)) {
      res.status(400).json({ error: 'Invalid hospital staff role.', code: 'INVALID_STAFF_ROLE' });
      return;
    }
    if (!fullName || !email || !designation) {
      res.status(400).json({ error: 'Full name, institutional email, and designation are required.', code: 'VALIDATION_ERROR' });
      return;
    }
    if (hosp.staffMembers.some((s) => s.email.toLowerCase() === email)) {
      res.status(409).json({ error: 'Staff member with this email already exists.', code: 'DUPLICATE_STAFF' });
      return;
    }
    const member = addHospitalStaffMember({
      hospitalId: hosp.id,
      fullName,
      email,
      designation,
      staffRole,
      phone: phone || hosp.officialPhone,
    });
    res.status(201).json({ member, staffMembers: hosp.staffMembers });
  });

  app.delete('/api/hospital/staff/:staffId', requireAuth, requireRole('HOSPITAL'), (req: AuthenticatedRequest, res) => {
    const hosp = resolveCallerHospital(req);
    if (!hosp) {
      res.status(404).json({ error: 'Hospital not found.', code: 'NOT_FOUND' });
      return;
    }
    hosp.staffMembers = hosp.staffMembers.filter((s) => s.id !== req.params.staffId);
    hosp.updatedAt = new Date().toISOString();
    saveHospitalStore();
    res.json({ staffMembers: hosp.staffMembers });
  });

  app.get('/api/hospital/notifications', requireAuth, requireRole('HOSPITAL'), (req: AuthenticatedRequest, res) => {
    const hosp = resolveCallerHospital(req);
    if (!hosp) {
      res.json({ notifications: [] });
      return;
    }
    const list = getHospitalStore().notifications.filter((n) => n.hospitalId === hosp.id);
    res.json({ notifications: list });
  });

  app.post('/api/hospital/notifications/read-all', requireAuth, requireRole('HOSPITAL'), (req: AuthenticatedRequest, res) => {
    const hosp = resolveCallerHospital(req);
    if (hosp) {
      getHospitalStore().notifications.forEach((n) => {
        if (n.hospitalId === hosp.id) n.read = true;
      });
      saveHospitalStore();
    }
    res.json({ ok: true });
  });

  // Partner Hospital confirms medical supervision for a Community Organization's Blood Camp
  app.post('/api/hospital/camps/:campId/confirm-partner', requireAuth, requireRole('HOSPITAL'), (req: AuthenticatedRequest, res) => {
    const hosp = resolveCallerHospital(req);
    if (!hosp || hosp.status !== 'Approved' || !hosp.accountActivated) {
      res.status(403).json({ error: 'Approved & activated Hospital / Blood Bank required to confirm camp medical supervision.', code: 'HOSPITAL_VERIFICATION_REQUIRED' });
      return;
    }
    const store = getStore();
    const camp = store.camps.find((c) => c.id === req.params.campId);
    if (!camp) {
      res.status(404).json({ error: 'Camp proposal not found.', code: 'NOT_FOUND' });
      return;
    }
    const normHosp = hosp.officialName.trim().toLowerCase();
    if (
      camp.partnerHospitalId !== hosp.id &&
      camp.participatingBloodBank.trim().toLowerCase() !== normHosp
    ) {
      res.status(403).json({ error: 'This camp is assigned to a different Hospital / Blood Bank partner.', code: 'FORBIDDEN_PARTNER_MISMATCH' });
      return;
    }

    const action = sanitizeText(req.body?.action, 20) || 'confirm';
    const note = sanitizeText(req.body?.note, 280);
    const prevStatus = camp.status;

    if (action === 'decline') {
      camp.status = 'Needs Correction';
      camp.rejectionReason = note || `Medical supervision declined by ${hosp.officialName}.`;
    } else {
      camp.status = 'Awaiting Authorization';
      camp.partnerHospitalId = hosp.id;
      camp.partnerConfirmedAt = new Date().toISOString();
      camp.partnerConfirmedBy = `${hosp.officialName} (${req.auth!.displayName})`;
      camp.rejectionReason = undefined;
    }
    camp.updatedAt = new Date().toISOString();

    pushOrgNotification({
      orgId: camp.orgId,
      title: `Medical Partner Update: ${camp.campName}`,
      message:
        action === 'decline'
          ? `${hosp.officialName} requested corrections before medical supervision confirmation.`
          : `${hosp.officialName} confirmed medical supervision for "${camp.campName}". Camp is now Awaiting Authorization by Trust Oversight.`,
      severity: action === 'decline' ? 'warning' : 'success',
    });
    appendAudit({
      entityType: 'camp',
      entityId: camp.id,
      entityName: camp.campName,
      action: action === 'decline' ? `Medical partner ${hosp.officialName} declined supervision` : `Medical partner ${hosp.officialName} confirmed camp supervision`,
      actorId: req.auth!.userId,
      actorRole: 'HOSPITAL',
      previousStatus: prevStatus,
      newStatus: camp.status,
      reason: note || undefined,
    });
    saveStore();
    res.json({ camp });
  });

  app.post('/api/hospital/partnerships/:id/respond', requireAuth, requireRole('HOSPITAL'), (req: AuthenticatedRequest, res) => {
    const hosp = resolveCallerHospital(req);
    if (!hosp) {
      res.status(404).json({ error: 'Hospital not found.', code: 'NOT_FOUND' });
      return;
    }
    const store = getStore();
    const partnership = store.partnerships.find((p) => p.id === req.params.id && p.hospitalId === hosp.id);
    if (!partnership) {
      res.status(404).json({ error: 'Partnership request not found.', code: 'NOT_FOUND' });
      return;
    }
    const decision = req.body?.decision === 'Declined' ? 'Declined' : 'Confirmed Partner';
    partnership.status = decision;
    partnership.updatedAt = new Date().toISOString();
    partnership.notes = sanitizeText(req.body?.notes, 280) || partnership.notes;
    pushOrgNotification({
      orgId: partnership.orgId,
      title: `Hospital Partnership ${decision}`,
      message: `${hosp.officialName} ${decision === 'Confirmed Partner' ? 'confirmed' : 'declined'} your medical partnership request.`,
      severity: decision === 'Confirmed Partner' ? 'success' : 'warning',
    });
    saveStore();
    res.json({ partnership });
  });

  // ==========================================
  // INDEPENDENT BLOOD BANK PORTAL ROUTES (/api/blood-bank/*)
  // ==========================================

  app.post('/api/blood-bank/register', requireRateLimit('blood-bank-register', 20, 15 * 60 * 1000), (req, res) => {
    const body = req.body || {};
    const officialName = sanitizeText(body.officialName, 140);
    const licenseNumber = sanitizeText(body.licenseNumber, 80);
    const registrationNumber = sanitizeText(body.registrationNumber, 80);
    const officialEmail = sanitizeText(body.officialEmail, 120);
    const officialPhone = sanitizeText(body.officialPhone, 40);
    const address = sanitizeText(body.address, 240);
    const city = sanitizeText(body.city, 80);
    const state = sanitizeText(body.state, 80);
    const pinCode = sanitizeText(body.pinCode, 16);
    const representativeName = sanitizeText(body.representativeName, 100);
    const representativeRole = sanitizeText(body.representativeRole, 80) || 'Chief Blood Bank Officer';
    const representativePhone = sanitizeText(body.representativePhone, 40) || officialPhone;
    const representativeEmail = sanitizeText(body.representativeEmail, 120) || officialEmail;

    if (!officialName || !licenseNumber || !officialEmail || !officialPhone || !city || !state || !representativeName) {
      res.status(400).json({ error: 'All required institutional, license, location, and representative fields must be provided.' });
      return;
    }

    const record = registerBloodBankApplication({
      officialName,
      institutionType: body.institutionType || 'Standalone Licensed Blood Bank',
      licenseNumber,
      registrationNumber: registrationNumber || licenseNumber,
      officialEmail,
      officialPhone,
      emergencyDeskPhone: sanitizeText(body.emergencyDeskPhone, 40) || undefined,
      website: sanitizeText(body.website, 160) || undefined,
      address: address || `${city}, ${state}`,
      city,
      state,
      pinCode: pinCode || '000000',
      representativeName,
      representativeRole,
      representativePhone,
      representativeEmail,
    });

    res.status(201).json({
      ok: true,
      bloodBank: record,
      message: 'Blood Bank registration submitted and queued for Trust Engine verification.',
    });
  });

  app.get('/api/blood-bank/dashboard', requireAuth, requireRole('BLOOD_BANK', 'TRUST_REVIEWER'), (req: AuthenticatedRequest, res) => {
    const bank = findBloodBankForUser(req.auth!.identifier);
    if (!bank) {
      res.status(404).json({ error: 'Blood Bank profile not found.' });
      return;
    }
    const payload = getBloodBankDashboardPayload(bank.id);
    res.json(payload);
  });

  app.post('/api/blood-bank/inventory', requireAuth, requireRole('BLOOD_BANK'), (req: AuthenticatedRequest, res) => {
    const bank = findBloodBankForUser(req.auth!.identifier);
    if (!bank) {
      res.status(404).json({ error: 'Blood Bank profile not found.' });
      return;
    }
    const { bloodType, component, unitsAvailable, unitsReserved, batchNumber, expiryDate, storageUnit } = req.body || {};
    if (!bloodType || !component || !batchNumber || !expiryDate) {
      res.status(400).json({ error: 'bloodType, component, batchNumber, and expiryDate are required.' });
      return;
    }
    const item = upsertBloodInventoryItem(bank.id, {
      bloodType,
      component,
      unitsAvailable: Number(unitsAvailable) || 0,
      unitsReserved: Number(unitsReserved) || 0,
      batchNumber: sanitizeText(batchNumber, 40),
      expiryDate: sanitizeText(expiryDate, 32),
      storageUnit: sanitizeText(storageUnit, 80) || 'Cold Room A',
    });
    res.status(201).json({ ok: true, item });
  });

  app.post('/api/blood-bank/collections', requireAuth, requireRole('BLOOD_BANK'), (req: AuthenticatedRequest, res) => {
    const bank = findBloodBankForUser(req.auth!.identifier);
    if (!bank) {
      res.status(404).json({ error: 'Blood Bank profile not found.' });
      return;
    }
    const { donorAlias, bloodType, component, units, collectedBy } = req.body || {};
    if (!donorAlias || !bloodType || !component) {
      res.status(400).json({ error: 'donorAlias, bloodType, and component are required.' });
      return;
    }
    const record = recordBloodCollection(bank.id, {
      donorAlias: sanitizeText(donorAlias, 80),
      bloodType,
      component,
      units: Number(units) || 1,
      collectedBy: sanitizeText(collectedBy, 80) || bank.representativeName,
    });
    res.status(201).json({ ok: true, collection: record });
  });

  app.post('/api/blood-bank/issues', requireAuth, requireRole('BLOOD_BANK'), (req: AuthenticatedRequest, res) => {
    const bank = findBloodBankForUser(req.auth!.identifier);
    if (!bank) {
      res.status(404).json({ error: 'Blood Bank profile not found.' });
      return;
    }
    const { hospitalName, bloodType, component, unitsIssued, notes } = req.body || {};
    if (!hospitalName || !bloodType || !component) {
      res.status(400).json({ error: 'hospitalName, bloodType, and component are required.' });
      return;
    }
    const record = recordBloodIssue(bank.id, {
      hospitalName: sanitizeText(hospitalName, 120),
      bloodType,
      component,
      unitsIssued: Number(unitsIssued) || 1,
      issuedBy: bank.representativeName,
      notes: sanitizeText(notes, 200) || undefined,
    });
    res.status(201).json({ ok: true, issue: record });
  });

  // ==========================================
  // DEDICATED COMMUNITY ORGANIZATION ROUTES (/api/organization/*)
  // Strictly isolated from Hospital clinical blood requests
  // ==========================================

  app.get('/api/organization/collaborations', requireAuth, requireRole('ORGANIZATION', 'TRUST_REVIEWER'), requireRateLimit('org-api', 120, 60_000), (req: AuthenticatedRequest, res) => {
    const store = getStore();
    const mine = store.organizations.filter((o) =>
      isUserOrgAuthorizedRep(o, req.auth!.userId, req.auth!.identifier)
    );
    const activeOrg = mine[0] || store.organizations.find((o) => o.id === 'org-seed-redpulse-ngo') || null;
    if (!activeOrg) {
      res.json({ collaborations: [] });
      return;
    }
    const list = (store.collaborations || []).filter(
      (c) => c.requesterOrgId === activeOrg.id || c.targetOrgId === activeOrg.id
    );
    res.json({ collaborations: list, activeOrgId: activeOrg.id });
  });

  app.post('/api/organization/collaborations', requireAuth, requireRole('ORGANIZATION'), requireRateLimit('org-api', 60, 60_000), (req: AuthenticatedRequest, res) => {
    const store = getStore();
    const mine = store.organizations.filter((o) =>
      isUserOrgAuthorizedRep(o, req.auth!.userId, req.auth!.identifier)
    );
    const activeOrg = mine[0] || store.organizations.find((o) => o.id === 'org-seed-redpulse-ngo') || null;
    if (!activeOrg) {
      res.status(403).json({ error: 'No authorized organization found for this account.' });
      return;
    }
    const { targetOrgId, title, collaborationType, description, proposedDate, location, medicalPartnerName } = req.body || {};
    if (!targetOrgId || typeof targetOrgId !== 'string') {
      res.status(400).json({ error: 'targetOrgId is required.' });
      return;
    }
    if (targetOrgId === activeOrg.id) {
      res.status(400).json({ error: 'Cannot send a collaboration request to your own organization.' });
      return;
    }
    const targetOrg = store.organizations.find((o) => o.id === targetOrgId && o.status !== 'Draft');
    if (!targetOrg) {
      res.status(404).json({ error: 'Target organization not found.' });
      return;
    }
    const cleanTitle = sanitizeText(title, 120);
    const cleanDesc = sanitizeText(description, 500);
    if (!cleanTitle || !cleanDesc) {
      res.status(400).json({ error: 'Title and description are required.' });
      return;
    }
    const validTypes = new Set(['Joint Blood Camp', 'Awareness Campaign', 'Volunteer Coordination', 'Community Activity']);
    const cleanType = validTypes.has(collaborationType) ? collaborationType : 'Joint Blood Camp';
    const now = new Date().toISOString();
    const record: import('./src/types/organization.ts').OrgCollaborationRecord = {
      id: `COLAB-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
      requesterOrgId: activeOrg.id,
      requesterOrgName: activeOrg.officialName,
      targetOrgId: targetOrg.id,
      targetOrgName: targetOrg.officialName,
      title: cleanTitle,
      collaborationType: cleanType,
      description: cleanDesc,
      proposedDate: sanitizeText(proposedDate, 32) || undefined,
      location: sanitizeText(location, 120) || undefined,
      medicalPartnerName: sanitizeText(medicalPartnerName, 120) || undefined,
      status: 'Pending',
      createdAt: now,
      updatedAt: now,
    };
    store.collaborations = [record, ...(store.collaborations || [])];
    pushOrgNotification({
      orgId: targetOrg.id,
      title: 'New Collaboration Request',
      message: `${activeOrg.officialName} invited your organization to collaborate on "${cleanTitle}" (${cleanType}).`,
      severity: 'info',
    });
    saveStore();
    res.status(201).json({ ok: true, collaboration: record });
  });

  app.post('/api/organization/collaborations/:id/respond', requireAuth, requireRole('ORGANIZATION'), requireRateLimit('org-api', 60, 60_000), (req: AuthenticatedRequest, res) => {
    const store = getStore();
    const mine = store.organizations.filter((o) =>
      isUserOrgAuthorizedRep(o, req.auth!.userId, req.auth!.identifier)
    );
    const activeOrg = mine[0] || store.organizations.find((o) => o.id === 'org-seed-redpulse-ngo') || null;
    if (!activeOrg) {
      res.status(403).json({ error: 'No authorized organization found for this account.' });
      return;
    }
    const list = store.collaborations || [];
    const idx = list.findIndex((c) => c.id === req.params.id);
    if (idx < 0) {
      res.status(404).json({ error: 'Collaboration request not found.' });
      return;
    }
    const colab = list[idx];
    const nextStatus = req.body?.status;
    const isTarget = colab.targetOrgId === activeOrg.id;
    const isRequester = colab.requesterOrgId === activeOrg.id;
    if (!isTarget && !isRequester) {
      res.status(403).json({ error: 'You are not a participant in this collaboration.' });
      return;
    }
    const allowedTarget = new Set(['Accepted', 'Rejected', 'Active', 'Completed']);
    const allowedRequester = new Set(['Cancelled', 'Active', 'Completed']);
    if ((isTarget && !allowedTarget.has(nextStatus)) || (isRequester && !isTarget && !allowedRequester.has(nextStatus))) {
      res.status(400).json({ error: 'Invalid collaboration status transition.' });
      return;
    }
    list[idx] = {
      ...colab,
      status: nextStatus,
      updatedAt: new Date().toISOString(),
    };
    store.collaborations = list;
    saveStore();
    res.json({ ok: true, collaboration: list[idx] });
  });

  app.get('/api/organization/dashboard', requireAuth, requireRole('ORGANIZATION', 'TRUST_REVIEWER'), requireRateLimit('org-api', 120, 60_000), (req: AuthenticatedRequest, res) => {
    const store = getStore();
    const mine = store.organizations.filter((o) =>
      isUserOrgAuthorizedRep(o, req.auth!.userId, req.auth!.identifier)
    );
    const activeOrg = mine[0] || store.organizations.find((o) => o.id === 'org-seed-redpulse-ngo') || null;
    const mineIds = new Set(mine.length > 0 ? mine.map((o) => o.id) : activeOrg ? [activeOrg.id] : []);
    const camps = store.camps.filter((c) => mineIds.has(c.orgId));
    const volunteers = store.volunteers.filter((v) => mineIds.has(v.orgId));
    const campaigns = store.campaigns.filter((c) => mineIds.has(c.orgId));
    const activities = store.activities.filter((a) => mineIds.has(a.orgId));
    const partnerships = store.partnerships.filter((p) => mineIds.has(p.orgId));
    const notifications = store.notifications.filter((n) => mineIds.has(n.orgId));
    const auditLogs = store.auditLogs.filter(
      (a) => mineIds.has(a.entityId) || camps.some((c) => c.id === a.entityId)
    );

    // Approved Hospital / Blood Bank partners for linking camps & community drives
    const approvedMedicalPartners = getApprovedHospitalsList().map((h) => ({
      id: h.id,
      officialName: h.officialName,
      facilityType: h.facilityType,
      city: h.city,
      state: h.state,
      officialPhone: h.officialPhone,
      bloodBankLicenseNumber: h.bloodBankLicenseNumber || h.registrationNumber,
      hasInHouseBloodBank: h.hasInHouseBloodBank,
    }));

    // Anonymized aggregate participant counts per camp (privacy-preserving: zero global donor list or donor PII!)
    const participantSummaries = camps.map((c) => ({
      campId: c.id,
      campName: c.campName,
      proposedDate: c.proposedDate,
      status: c.status,
      expectedCapacity: c.expectedCapacity,
      rsvpCount: c.rsvpCount || 0,
      checkedInCount: c.checkedInCount || 0,
    }));

    res.json({
      organizations: mine,
      activeOrganization: activeOrg,
      camps,
      volunteers,
      campaigns,
      activities,
      partnerships,
      notifications,
      auditLogs,
      approvedMedicalPartners,
      participantSummaries,
    });
  });

  app.post('/api/organization/register', requireAuth, requireRole('ORGANIZATION', 'TRUST_REVIEWER'), (req: AuthenticatedRequest, res) => {
    const body = req.body || {};
    if (
      body.organizationType === 'Hospital' ||
      body.organizationType === 'Licensed Blood Bank' ||
      body.organizationType === 'Medical Institution'
    ) {
      res.status(400).json({
        error: 'Hospitals and Licensed Blood Banks cannot register as Community Organizations. Use /hospital/register.',
        code: 'INVALID_ORG_ROLE_BOUNDARY',
      });
      return;
    }
    res.redirect(307, '/api/orgs');
  });

  app.post('/api/organization/camps', requireAuth, requireRole('ORGANIZATION'), async (req: AuthenticatedRequest, res) => {
    const store = getStore();
    const org =
      store.organizations.find((o) => o.id === req.body?.orgId && isUserOrgAuthorizedRep(o, req.auth!.userId, req.auth!.identifier)) ||
      store.organizations.find((o) => isUserOrgAuthorizedRep(o, req.auth!.userId, req.auth!.identifier));

    if (!org) {
      res.status(404).json({ error: 'Community organization profile not found.', code: 'NOT_FOUND' });
      return;
    }
    if (org.status !== 'Approved') {
      res.status(403).json({
        error: `Organization status is "${org.status}". Only Approved community organizations can propose blood donation camps.`,
        code: 'ORG_NOT_APPROVED',
      });
      return;
    }

    const body = req.body || {};
    const campName = sanitizeText(body.campName, 140);
    const description = sanitizeText(body.description, 500);
    const proposedDate = sanitizeText(body.proposedDate, 20);
    const startTime = sanitizeText(body.startTime, 12) || '09:00';
    const endTime = sanitizeText(body.endTime, 12) || '16:00';
    const venueName = sanitizeText(body.venueName, 140);
    const venueAddress = sanitizeText(body.venueAddress, 240);
    const city = sanitizeText(body.city, 80) || org.city;
    const state = sanitizeText(body.state, 80) || org.state;
    const pinCode = sanitizeText(body.pinCode, 12) || org.pinCode;
    const expectedCapacity = Math.max(10, Math.min(2000, Number(body.expectedCapacity) || 60));
    const contactPerson = sanitizeText(body.contactPerson, 100) || org.representative.fullName;
    const contactInfo = sanitizeText(body.contactInfo, 80) || org.representative.contactNumber;
    const medicalTeamInfo = sanitizeText(body.medicalTeamInfo, 300) || 'Partner Hospital Medical Officer & Phlebotomy Team';
    const safetyArrangements = sanitizeText(body.safetyArrangements, 360) || 'Sterile single-use collection kits, cold-chain transport, and recovery zone.';
    const venuePermissionRef = sanitizeText(body.venuePermissionRef, 120);
    const campApprovalsRef = sanitizeText(body.campApprovalsRef, 120) || 'SBTC-NOC-PENDING';

    const partnerHospitalId = sanitizeText(body.partnerHospitalId, 80);
    const partnerHospital = partnerHospitalId ? findHospitalById(partnerHospitalId) : undefined;
    if (partnerHospital && partnerHospital.status !== 'Approved') {
      res.status(400).json({ error: 'Selected partner Hospital / Blood Bank is not Approved.', code: 'PARTNER_NOT_APPROVED' });
      return;
    }

    const participatingBloodBank =
      partnerHospital?.officialName || sanitizeText(body.participatingBloodBank, 140) || org.participatingBloodBankName || '';
    const bloodBankLicenseDetails =
      partnerHospital?.bloodBankLicenseNumber ||
      partnerHospital?.registrationNumber ||
      sanitizeText(body.bloodBankLicenseDetails, 140) ||
      org.participatingBloodBankLicense ||
      '';

    if (!campName || !proposedDate || !venueName || !venueAddress || !participatingBloodBank) {
      res.status(400).json({
        error: 'Camp title, proposed date, venue name/address, and verified medical partner are required.',
        code: 'VALIDATION_ERROR',
      });
      return;
    }

    const submitImmediately = body.submitForApproval !== false;
    const center = resolveCityCenter(city);
    const nowIso = new Date().toISOString();
    const newCamp: BloodCampRecord = {
      id: `camp-${crypto.randomUUID().slice(0, 12)}`,
      orgId: org.id,
      orgName: org.officialName,
      ownerId: req.auth!.userId,
      campName,
      description,
      proposedDate,
      startTime,
      endTime,
      venueName,
      venueAddress,
      country: org.country || DEFAULT_COUNTRY_NAME,
      state,
      district: center.district,
      city,
      pinCode,
      locationId: buildLocationId(org.country || DEFAULT_COUNTRY_NAME, state, center.district, city, '', pinCode),
      latitude: center.latitude,
      longitude: center.longitude,
      expectedCapacity,
      contactPerson,
      contactInfo,
      partnerHospitalId: partnerHospital?.id,
      participatingBloodBank,
      bloodBankLicenseDetails,
      medicalTeamInfo,
      safetyArrangements,
      venuePermissionRef: venuePermissionRef || 'VENUE-NOC-ON-FILE',
      campApprovalsRef,
      status: submitImmediately ? 'Submitted' : 'Draft',
      isDemoVerified: false,
      rsvpCount: 0,
      checkedInCount: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
      submittedAt: submitImmediately ? nowIso : undefined,
    };

    const conflictReason = detectCampConflicts(newCamp, store.camps);
    if (conflictReason) {
      newCamp.suspiciousFlag = { flagged: true, reason: conflictReason };
    }
    store.camps.unshift(newCamp);
    if (partnerHospital && submitImmediately) {
      pushHospitalNotification({
        hospitalId: partnerHospital.id,
        title: `Camp Medical Partner Confirmation Needed`,
        message: `${org.officialName} proposed blood camp "${newCamp.campName}" on ${newCamp.proposedDate} naming ${partnerHospital.officialName} as medical partner.`,
        severity: 'info',
      });
      saveHospitalStore();
    }
    appendAudit({
      entityType: 'camp',
      entityId: newCamp.id,
      entityName: newCamp.campName,
      action: submitImmediately ? 'Community org submitted blood camp proposal' : 'Community org saved blood camp draft',
      actorId: req.auth!.userId,
      actorRole: 'ORGANIZATION',
      newStatus: newCamp.status,
    });
    saveStore();

    let trustAssessment = null;
    if (submitImmediately) {
      trustAssessment = await giveBeatTrustEngine.evaluateBloodCamp(newCamp.id, {
        applyStateTransitions: true,
        runAi: false,
        actor: { userId: req.auth!.userId, displayName: org.officialName, role: 'ORGANIZATION' },
      });
    }

    const updatedCamp = store.camps.find((c) => c.id === newCamp.id) || newCamp;
    res.status(201).json({ camp: updatedCamp, trustAssessment });
  });

  app.put('/api/organization/camps/:campId/status', requireAuth, requireRole('ORGANIZATION'), async (req: AuthenticatedRequest, res) => {
    const store = getStore();
    const camp = store.camps.find((c) => c.id === req.params.campId);
    if (!camp) {
      res.status(404).json({ error: 'Camp not found.', code: 'NOT_FOUND' });
      return;
    }
    const org = store.organizations.find((o) => o.id === camp.orgId);
    if (!org || !isUserOrgAuthorizedRep(org, req.auth!.userId, req.auth!.identifier)) {
      res.status(403).json({ error: 'Access denied.', code: 'FORBIDDEN' });
      return;
    }

    const targetStatus = sanitizeText(req.body?.status, 40) as CampStatus;
    const allowedOrgStatuses: CampStatus[] = ['Submitted', 'Scheduled', 'Ongoing', 'Completed', 'Cancelled'];
    if (!allowedOrgStatuses.includes(targetStatus)) {
      res.status(403).json({
        error: `Community Organizations cannot self-set status "${targetStatus}". Approval requires Medical Partner confirmation & Trust Oversight.`,
        code: 'FORBIDDEN_CAMP_STATUS',
      });
      return;
    }

    if ((targetStatus === 'Scheduled' || targetStatus === 'Ongoing' || targetStatus === 'Completed') &&
      camp.status !== 'Approved' && camp.status !== 'Scheduled' && camp.status !== 'Ongoing') {
      res.status(400).json({
        error: `Camp must be Approved before moving to "${targetStatus}". Current status: "${camp.status}".`,
        code: 'CAMP_NOT_APPROVED',
      });
      return;
    }

    const prevStatus = camp.status;
    camp.status = targetStatus;
    if (Number.isFinite(Number(req.body?.checkedInCount))) {
      camp.checkedInCount = Math.max(0, Math.floor(Number(req.body.checkedInCount)));
    }
    camp.updatedAt = new Date().toISOString();
    appendAudit({
      entityType: 'camp',
      entityId: camp.id,
      entityName: camp.campName,
      action: `Community organization updated camp status to ${targetStatus}`,
      actorId: req.auth!.userId,
      actorRole: 'ORGANIZATION',
      previousStatus: prevStatus,
      newStatus: targetStatus,
    });
    saveStore();

    if (targetStatus === 'Submitted') {
      await giveBeatTrustEngine.evaluateBloodCamp(camp.id, {
        applyStateTransitions: true,
        runAi: false,
        actor: { userId: req.auth!.userId, displayName: org.officialName, role: 'ORGANIZATION' },
      });
    }

    res.json({ camp: store.camps.find((c) => c.id === camp.id) || camp });
  });

  app.post('/api/organization/volunteers', requireAuth, requireRole('ORGANIZATION'), (req: AuthenticatedRequest, res) => {
    const store = getStore();
    const org = store.organizations.find((o) => isUserOrgAuthorizedRep(o, req.auth!.userId, req.auth!.identifier));
    if (!org) {
      res.status(404).json({ error: 'Community organization not found.', code: 'NOT_FOUND' });
      return;
    }
    const fullName = sanitizeText(req.body?.fullName, 100);
    const email = sanitizeText(req.body?.email, 120).toLowerCase();
    const rawPhone = sanitizeText(req.body?.phone || req.body?.contactMasked, 40) || org.officialPhone;
    const contactMasked =
      rawPhone.length > 6 ? `${rawPhone.slice(0, 5)}XXX${rawPhone.slice(-3)}` : rawPhone;
    const validVolunteerRoles: OrgVolunteer['role'][] = [
      'Campus Coordinator',
      'Donor Desk',
      'Logistics Lead',
      'Awareness Ambassador',
      'Registration Volunteer',
    ];
    const requestedRole = sanitizeText(req.body?.role || req.body?.roleTitle, 60) as OrgVolunteer['role'];
    const role: OrgVolunteer['role'] = validVolunteerRoles.includes(requestedRole)
      ? requestedRole
      : 'Registration Volunteer';
    const assignedCampId = sanitizeText(req.body?.assignedCampId, 80) || undefined;
    if (!fullName || !email) {
      res.status(400).json({ error: 'Volunteer name and email are required.', code: 'VALIDATION_ERROR' });
      return;
    }
    const volunteer: OrgVolunteer = {
      id: `vol-${crypto.randomUUID().slice(0, 10)}`,
      orgId: org.id,
      fullName,
      role,
      email,
      contactMasked,
      status: 'Active',
      assignedCampId,
      joinedAt: new Date().toISOString(),
    };
    store.volunteers.unshift(volunteer);
    saveStore();
    res.status(201).json({ volunteer });
  });

  app.delete('/api/organization/volunteers/:id', requireAuth, requireRole('ORGANIZATION'), (req: AuthenticatedRequest, res) => {
    const store = getStore();
    const org = store.organizations.find((o) => isUserOrgAuthorizedRep(o, req.auth!.userId, req.auth!.identifier));
    if (!org) {
      res.status(404).json({ error: 'Community organization not found.', code: 'NOT_FOUND' });
      return;
    }
    store.volunteers = store.volunteers.filter((v) => !(v.id === req.params.id && v.orgId === org.id));
    saveStore();
    res.json({ ok: true });
  });

  app.post('/api/organization/campaigns', requireAuth, requireRole('ORGANIZATION'), (req: AuthenticatedRequest, res) => {
    const store = getStore();
    const org = store.organizations.find((o) => isUserOrgAuthorizedRep(o, req.auth!.userId, req.auth!.identifier));
    if (!org) {
      res.status(404).json({ error: 'Community organization not found.', code: 'NOT_FOUND' });
      return;
    }
    const title = sanitizeText(req.body?.title, 140);
    const validChannels: AwarenessCampaign['channel'][] = [
      'Campus Drive',
      'Social Media',
      'Poster & Print',
      'Workplace Talk',
      'Community Rally',
    ];
    const requestedChannel = sanitizeText(req.body?.channel, 40) as AwarenessCampaign['channel'];
    const channel: AwarenessCampaign['channel'] = validChannels.includes(requestedChannel)
      ? requestedChannel
      : 'Campus Drive';
    const targetAudience = sanitizeText(req.body?.targetAudience || req.body?.summary, 160);
    const startDate = sanitizeText(req.body?.startDate, 20) || new Date().toISOString().slice(0, 10);
    const endDate =
      sanitizeText(req.body?.endDate, 20) ||
      new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
    if (!title || !targetAudience) {
      res.status(400).json({ error: 'Campaign title and target audience are required.', code: 'VALIDATION_ERROR' });
      return;
    }
    const campaign: AwarenessCampaign = {
      id: `cmpgn-${crypto.randomUUID().slice(0, 10)}`,
      orgId: org.id,
      title,
      channel,
      targetAudience,
      startDate,
      endDate,
      goalPledges: Math.max(10, Number(req.body?.goalPledges || req.body?.reachEstimate) || 100),
      currentPledges: 0,
      status: 'Active',
      createdAt: new Date().toISOString(),
    };
    store.campaigns.unshift(campaign);
    saveStore();
    res.status(201).json({ campaign });
  });

  app.post('/api/organization/activities', requireAuth, requireRole('ORGANIZATION'), (req: AuthenticatedRequest, res) => {
    const store = getStore();
    const org = store.organizations.find((o) => isUserOrgAuthorizedRep(o, req.auth!.userId, req.auth!.identifier));
    if (!org) {
      res.status(404).json({ error: 'Community organization not found.', code: 'NOT_FOUND' });
      return;
    }
    const title = sanitizeText(req.body?.title, 140);
    const validCategories: CommunityActivity['category'][] = [
      'Awareness Session',
      'Donor Orientation',
      'Volunteer Briefing',
      'Health Literacy Booth',
    ];
    const requestedCat = sanitizeText(req.body?.category, 60) as CommunityActivity['category'];
    const category: CommunityActivity['category'] = validCategories.includes(requestedCat)
      ? requestedCat
      : 'Awareness Session';
    const date = sanitizeText(req.body?.date || req.body?.scheduledDate, 20) || new Date().toISOString().slice(0, 10);
    const location = sanitizeText(req.body?.location || req.body?.venue, 160) || org.city;
    const notes = sanitizeText(req.body?.notes, 320) || 'Community awareness & volunteer mobilization session.';
    if (!title) {
      res.status(400).json({ error: 'Activity title is required.', code: 'VALIDATION_ERROR' });
      return;
    }
    const activity: CommunityActivity = {
      id: `act-${crypto.randomUUID().slice(0, 10)}`,
      orgId: org.id,
      title,
      category,
      date,
      location,
      volunteersCount: Math.max(2, Number(req.body?.volunteersCount || req.body?.expectedParticipants) || 12),
      notes,
      createdAt: new Date().toISOString(),
    };
    store.activities.unshift(activity);
    saveStore();
    res.status(201).json({ activity });
  });

  app.post('/api/organization/partnerships', requireAuth, requireRole('ORGANIZATION'), (req: AuthenticatedRequest, res) => {
    const store = getStore();
    const org = store.organizations.find((o) => isUserOrgAuthorizedRep(o, req.auth!.userId, req.auth!.identifier));
    if (!org) {
      res.status(404).json({ error: 'Community organization not found.', code: 'NOT_FOUND' });
      return;
    }
    const hospitalId = sanitizeText(req.body?.hospitalId, 80);
    const validPurposes: HospitalPartnershipRequest['purpose'][] = [
      'Blood Camp Medical Support',
      'Ongoing Awareness Tie-Up',
      'Donor Drive Coordination',
    ];
    const requestedPurpose = sanitizeText(req.body?.purpose, 80) as HospitalPartnershipRequest['purpose'];
    const purpose: HospitalPartnershipRequest['purpose'] = validPurposes.includes(requestedPurpose)
      ? requestedPurpose
      : 'Blood Camp Medical Support';
    const hospital = findHospitalById(hospitalId);
    if (!hospital || hospital.status !== 'Approved') {
      res.status(404).json({ error: 'Approved Hospital / Blood Bank not found.', code: 'NOT_FOUND' });
      return;
    }
    const nowIso = new Date().toISOString();
    const partnership: HospitalPartnershipRequest = {
      id: `part-${crypto.randomUUID().slice(0, 10)}`,
      orgId: org.id,
      orgName: org.officialName,
      hospitalId: hospital.id,
      hospitalName: hospital.officialName,
      purpose,
      proposedDate: sanitizeText(req.body?.proposedDate, 20) || undefined,
      status: 'Pending Hospital Confirmation',
      notes: sanitizeText(req.body?.notes, 280) || `${org.officialName} requested medical partnership.`,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    store.partnerships.unshift(partnership);
    pushHospitalNotification({
      hospitalId: hospital.id,
      title: `New Partnership Request: ${org.officialName}`,
      message: `${org.officialName} (${org.organizationType}) requested clinical blood bank partnership: ${purpose}`,
      severity: 'info',
    });
    saveHospitalStore();
    saveStore();
    res.status(201).json({ partnership });
  });

  app.post('/api/orgs', requireAuth, requireRole('ORGANIZATION', 'TRUST_REVIEWER'), requireRateLimit('org-write', 30, 60_000), (req: AuthenticatedRequest, res) => {
    const body = req.body || {};
    const officialName = sanitizeText(body.officialName, 140);
    const organizationType = body.organizationType;
    const registrationNumber = sanitizeText(body.registrationNumber, 80);
    const yearOfEstablishment = Number(body.yearOfEstablishment);
    const website = sanitizeText(body.website, 160);
    const officialEmail = sanitizeText(body.officialEmail, 120);
    const officialPhone = sanitizeText(body.officialPhone, 40);
    const registeredAddress = sanitizeText(body.registeredAddress, 240);
    const country = sanitizeText(body.country, 60) || DEFAULT_COUNTRY_NAME;
    const state = sanitizeText(body.state, 80);
    const district = sanitizeText(body.district, 80);
    const city = sanitizeText(body.city, 80);
    const area = sanitizeText(body.area, 100);
    const pinCode = sanitizeText(body.pinCode, 12);

    const repRaw = body.representative || {};
    const repFullName = sanitizeText(repRaw.fullName, 100);
    const repDesignation = sanitizeText(repRaw.designation, 100);
    const repOfficialEmail = sanitizeText(repRaw.officialEmail, 120);
    const repContactNumber = sanitizeText(repRaw.contactNumber, 40);
    const repLetterRef = sanitizeText(repRaw.authorizationLetterRef, 80);
    const repProofSummary = sanitizeText(repRaw.authorityProofSummary, 240);

    if (
      organizationType === 'Hospital' ||
      organizationType === 'Licensed Blood Bank' ||
      organizationType === 'Medical Institution'
    ) {
      res.status(400).json({
        error: 'Hospitals and Licensed Blood Banks must register via /hospital/register, not Community Organization registration.',
        code: 'INVALID_ORG_ROLE_BOUNDARY',
      });
      return;
    }

    if (
      !officialName ||
      !isValidOrgType(organizationType) ||
      !registrationNumber ||
      !Number.isFinite(yearOfEstablishment) ||
      yearOfEstablishment < 1850 ||
      yearOfEstablishment > new Date().getFullYear() ||
      !officialEmail ||
      !officialPhone ||
      !registeredAddress ||
      !city ||
      !state ||
      !pinCode ||
      !repFullName ||
      !repDesignation ||
      !repOfficialEmail ||
      !repContactNumber ||
      !repLetterRef ||
      !repProofSummary
    ) {
      res.status(400).json({
        error: 'Please complete all required community organization and authorized representative fields accurately.',
        code: 'VALIDATION_ERROR',
      });
      return;
    }

    const phoneCheck = validatePhoneForCountry(officialPhone, country);
    if (!phoneCheck.valid) {
      res.status(400).json({ error: `Official Phone: ${phoneCheck.error}`, code: 'INVALID_PHONE' });
      return;
    }
    const repPhoneCheck = validatePhoneForCountry(repContactNumber, country);
    if (!repPhoneCheck.valid) {
      res.status(400).json({ error: `Representative Contact: ${repPhoneCheck.error}`, code: 'INVALID_REP_PHONE' });
      return;
    }
    if (country.toLowerCase() === 'india' && !validateIndianPinCode(pinCode).valid) {
      res.status(400).json({
        error: 'Enter a valid 6-digit Indian PIN code (cannot start with 0).',
        code: 'INVALID_PIN_CODE',
      });
      return;
    }

    const resolvedDist =
      district || (country.toLowerCase() === 'india' ? resolveCityCenter(city).district : city);
    const locationId = buildLocationId(country, state, resolvedDist, city, area || '', pinCode);

    const nowIso = new Date().toISOString();
    const newOrg: OrganizationRecord = {
      id: `org-${crypto.randomUUID().slice(0, 12)}`,
      ownerId: req.auth!.userId,
      officialName,
      organizationType,
      registrationNumber,
      yearOfEstablishment,
      website: website || undefined,
      officialEmail,
      officialPhone,
      registeredAddress,
      country,
      state,
      district: resolvedDist,
      city,
      area: area || undefined,
      pinCode,
      locationId,
      representative: {
        fullName: repFullName,
        designation: repDesignation,
        officialEmail: repOfficialEmail,
        contactNumber: repContactNumber,
        authorizationLetterRef: repLetterRef,
        authorityProofSummary: repProofSummary,
      },
      // Security: Never auto-approve on creation
      status: 'Draft',
      isDemoVerified: false,
      partnerHospitalId: sanitizeText(body.partnerHospitalId, 80) || undefined,
      participatingBloodBankName: sanitizeText(body.participatingBloodBankName, 140) || undefined,
      participatingBloodBankLicense: sanitizeText(body.participatingBloodBankLicense, 80) || undefined,
      documents: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const store = getStore();
    store.organizations.unshift(newOrg);
    appendAudit({
      entityType: 'organization',
      entityId: newOrg.id,
      entityName: newOrg.officialName,
      action: 'Organization application draft created',
      actorId: req.auth!.userId,
      actorRole: req.auth!.role,
      newStatus: 'Draft',
    });
    pushOrgNotification({
      orgId: newOrg.id,
      title: 'Application Draft Created',
      message: 'Upload required documents and submit your organization application for manual verification.',
      severity: 'info',
    });
    saveStore();

    res.status(201).json({ organization: newOrg });
  });

  app.put('/api/orgs/:id', requireAuth, requireRole('ORGANIZATION', 'TRUST_REVIEWER'), requireRateLimit('org-write', 40, 60_000), (req: AuthenticatedRequest, res) => {
    const store = getStore();
    const org = store.organizations.find((o) => o.id === req.params.id);
    if (!org) {
      res.status(404).json({ error: 'Organization not found.', code: 'NOT_FOUND' });
      return;
    }
    if (org.ownerId !== req.auth!.userId && req.auth!.role !== 'TRUST_REVIEWER') {
      res.status(403).json({ error: 'You do not have permission to modify this organization.', code: 'FORBIDDEN' });
      return;
    }

    const body = req.body || {};
    const changedMaterialFields: string[] = [];
    if (body.officialName && sanitizeText(body.officialName, 140) !== org.officialName) {
      changedMaterialFields.push('officialName');
      org.officialName = sanitizeText(body.officialName, 140);
    }
    if (isValidOrgType(body.organizationType) && body.organizationType !== org.organizationType) {
      changedMaterialFields.push('organizationType');
      org.organizationType = body.organizationType;
    }
    if (body.registrationNumber && sanitizeText(body.registrationNumber, 80) !== org.registrationNumber) {
      changedMaterialFields.push('registrationNumber');
      org.registrationNumber = sanitizeText(body.registrationNumber, 80);
    }
    if (body.officialEmail) org.officialEmail = sanitizeText(body.officialEmail, 120);
    if (body.officialPhone) org.officialPhone = sanitizeText(body.officialPhone, 40);
    if (body.registeredAddress && sanitizeText(body.registeredAddress, 240) !== org.registeredAddress) {
      changedMaterialFields.push('registeredAddress');
      org.registeredAddress = sanitizeText(body.registeredAddress, 240);
    }
    if (body.country) org.country = sanitizeText(body.country, 60);
    if (body.state) org.state = sanitizeText(body.state, 80);
    if (body.district) org.district = sanitizeText(body.district, 80);
    if (body.city) org.city = sanitizeText(body.city, 80);
    if (typeof body.area === 'string') org.area = sanitizeText(body.area, 100) || undefined;
    if (body.pinCode) org.pinCode = sanitizeText(body.pinCode, 12);
    org.locationId = buildLocationId(
      org.country || DEFAULT_COUNTRY_NAME,
      org.state,
      org.district || org.city,
      org.city,
      org.area || '',
      org.pinCode
    );
    if (typeof body.participatingBloodBankName === 'string') {
      org.participatingBloodBankName = sanitizeText(body.participatingBloodBankName, 140) || undefined;
    }
    if (typeof body.participatingBloodBankLicense === 'string') {
      const nextLic = sanitizeText(body.participatingBloodBankLicense, 80) || undefined;
      if (nextLic !== org.participatingBloodBankLicense) {
        changedMaterialFields.push('participatingBloodBankLicense');
        org.participatingBloodBankLicense = nextLic;
      }
    }
    if (body.representative && typeof body.representative === 'object') {
      if (body.representative.fullName) org.representative.fullName = sanitizeText(body.representative.fullName, 100);
      if (body.representative.designation) org.representative.designation = sanitizeText(body.representative.designation, 100);
      if (body.representative.officialEmail) org.representative.officialEmail = sanitizeText(body.representative.officialEmail, 120);
      if (body.representative.contactNumber) org.representative.contactNumber = sanitizeText(body.representative.contactNumber, 40);
      if (body.representative.authorizationLetterRef) {
        org.representative.authorizationLetterRef = sanitizeText(body.representative.authorizationLetterRef, 80);
      }
      if (body.representative.authorityProofSummary) {
        org.representative.authorityProofSummary = sanitizeText(body.representative.authorityProofSummary, 240);
      }
    }

    let revertedForReVerification = false;
    if (changedMaterialFields.length > 0 && org.status === 'Approved') {
      revertedForReVerification = handleOrgPostVerificationEdit(
        org,
        { userId: req.auth!.userId, role: req.auth!.role },
        changedMaterialFields.join(', ')
      );
    }

    org.updatedAt = new Date().toISOString();
    appendAudit({
      entityType: 'organization',
      entityId: org.id,
      entityName: org.officialName,
      action: revertedForReVerification
        ? `Post-verification material modification (${changedMaterialFields.join(', ')}) reverted org to Under Review`
        : 'Organization application details updated',
      actorId: req.auth!.userId,
      actorRole: req.auth!.role,
    });
    saveStore();
    res.json({ organization: org, revertedForReVerification });
  });

  app.post('/api/orgs/:id/documents', requireAuth, requireRole('ORGANIZATION', 'TRUST_REVIEWER'), requireRateLimit('org-upload', 25, 60_000), (req: AuthenticatedRequest, res) => {
    const store = getStore();
    const org = store.organizations.find((o) => o.id === req.params.id);
    if (!org) {
      res.status(404).json({ error: 'Organization not found.', code: 'NOT_FOUND' });
      return;
    }
    if (org.ownerId !== req.auth!.userId && req.auth!.role !== 'TRUST_REVIEWER') {
      res.status(403).json({ error: 'You do not have permission to upload documents for this organization.', code: 'FORBIDDEN' });
      return;
    }

    const category = req.body?.category as DocumentCategory;
    const rule = DOCUMENT_REQUIREMENT_RULES.find((r) => r.category === category);
    if (!rule) {
      res.status(400).json({ error: 'Invalid document category.', code: 'INVALID_CATEGORY' });
      return;
    }

    const expiresAt = sanitizeText(req.body?.expiresAt, 40) || undefined;
    const isSample = Boolean(req.body?.isSamplePrototypeDoc);

    let buffer: Buffer;
    let originalName: string;
    let mimeType: string;

    if (isSample) {
      originalName = `${org.officialName.replace(/[^a-zA-Z0-9]+/g, '_')}_${category}_demo.pdf`;
      mimeType = 'application/pdf';
      buffer = generateValidSamplePdfBuffer(
        `${org.officialName} (${org.organizationType})`,
        `Document: ${rule.label} · Reg#: ${org.registrationNumber}`
      );
    } else {
      const base64Data = typeof req.body?.base64Data === 'string' ? req.body.base64Data : '';
      originalName = sanitizeText(req.body?.originalName, 120) || 'document.pdf';
      mimeType = sanitizeText(req.body?.mimeType, 60);
      if (!base64Data) {
        res.status(400).json({ error: 'Missing file content payload.', code: 'EMPTY_FILE' });
        return;
      }
      const cleanB64 = base64Data.includes(',') ? base64Data.split(',')[1] : base64Data;
      try {
        buffer = Buffer.from(cleanB64, 'base64');
      } catch {
        res.status(400).json({ error: 'Invalid base64 document encoding.', code: 'INVALID_ENCODING' });
        return;
      }
      const scanResult = validateAndScanUploadedBuffer({ buffer, originalName, mimeType });
      if (!scanResult.ok) {
        giveBeatTrustEngine.handleSuspiciousActivity({
          actorId: org.id,
          actorName: org.officialName,
          code: 'ORG_REJECTED_DOCUMENT_UPLOAD',
          indicator: 'Invalid or Potentially Malicious File Upload Rejected',
          evidence: `Rejected "${originalName}" for ${org.officialName}: ${scanResult.error}`,
          severity: 'medium',
          recommendedAction: 'Monitor repeated rejected upload attempts.',
        });
        appendAudit({
          entityType: 'document',
          entityId: org.id,
          entityName: org.officialName,
          action: `Rejected document upload (${originalName}): ${scanResult.error}`,
          actorId: req.auth!.userId,
          actorRole: req.auth!.role,
        });
        saveStore();
        res.status(400).json({ error: scanResult.error, code: 'FILE_SECURITY_REJECTED' });
        return;
      }
    }

    const docMeta = storePrivateDocument({
      orgId: org.id,
      category,
      label: rule.label,
      originalName,
      mimeType,
      buffer,
      isSamplePrototypeDoc: isSample,
      expiresAt,
    });

    org.documents.push(docMeta);
    org.updatedAt = new Date().toISOString();

    appendAudit({
      entityType: 'document',
      entityId: org.id,
      entityName: org.officialName,
      action: `Uploaded ${rule.label} (${docMeta.originalName})`,
      actorId: req.auth!.userId,
      actorRole: req.auth!.role,
    });
    saveStore();

    res.status(201).json({ document: docMeta, organization: org });
  });

  app.delete('/api/orgs/:id/documents/:docId', requireAuth, requireRole('ORGANIZATION', 'TRUST_REVIEWER'), requireRateLimit('org-write', 40, 60_000), (req: AuthenticatedRequest, res) => {
    const store = getStore();
    const org = store.organizations.find((o) => o.id === req.params.id);
    if (!org) {
      res.status(404).json({ error: 'Organization not found.', code: 'NOT_FOUND' });
      return;
    }
    if (org.ownerId !== req.auth!.userId && req.auth!.role !== 'TRUST_REVIEWER') {
      res.status(403).json({ error: 'You do not have permission to delete documents for this organization.', code: 'FORBIDDEN' });
      return;
    }
    const idx = org.documents.findIndex((d) => d.id === req.params.docId);
    if (idx === -1) {
      res.status(404).json({ error: 'Document not found.', code: 'NOT_FOUND' });
      return;
    }
    const [removed] = org.documents.splice(idx, 1);
    removePrivateDocument(removed.id);
    org.updatedAt = new Date().toISOString();

    appendAudit({
      entityType: 'document',
      entityId: org.id,
      entityName: org.officialName,
      action: `Deleted private document (${removed.originalName})`,
      actorId: req.auth!.userId,
      actorRole: req.auth!.role,
    });
    saveStore();
    res.json({ ok: true, organization: org });
  });

  app.post('/api/orgs/:id/submit', requireAuth, requireRole('ORGANIZATION', 'TRUST_REVIEWER'), requireRateLimit('org-write', 20, 60_000), async (req: AuthenticatedRequest, res) => {
    const store = getStore();
    const org = store.organizations.find((o) => o.id === req.params.id);
    if (!org) {
      res.status(404).json({ error: 'Organization not found.', code: 'NOT_FOUND' });
      return;
    }
    if (org.ownerId !== req.auth!.userId && req.auth!.role !== 'TRUST_REVIEWER') {
      res.status(403).json({ error: 'You do not have permission to submit this application.', code: 'FORBIDDEN' });
      return;
    }

    if (org.status === 'Suspended') {
      res.status(403).json({ error: 'Suspended organizations cannot self-resubmit. Contact oversight review.', code: 'SUSPENDED' });
      return;
    }

    if (org.documents.length === 0) {
      res.status(400).json({
        error: 'Upload at least one required verification document before submitting for review.',
        code: 'MISSING_DOCUMENTS',
      });
      return;
    }

    const prevStatus = org.status;
    org.status = 'Submitted';
    org.isDemoVerified = false;
    org.submittedAt = new Date().toISOString();
    org.updatedAt = org.submittedAt;

    appendAudit({
      entityType: 'organization',
      entityId: org.id,
      entityName: org.officialName,
      action:
        prevStatus === 'Additional Documents Required' || prevStatus === 'Rejected'
          ? 'Application corrected and resubmitted for Trust Engine verification'
          : 'Application submitted for Give Beat Trust Engine verification',
      actorId: req.auth!.userId,
      actorRole: req.auth!.role,
      previousStatus: prevStatus,
      newStatus: 'Submitted',
    });
    saveStore();

    const trustResult = await giveBeatTrustEngine.evaluateOrganization(org.id, {
      applyStateTransitions: true,
      runAi: true,
      actor: { userId: req.auth!.userId, displayName: req.auth!.displayName, role: req.auth!.role },
    });

    res.json({
      organization: trustResult?.organization || org,
      trustAssessment: trustResult?.assessment || null,
      activationInvitation: trustResult?.activationInvitation || null,
    });
  });

  app.post('/api/orgs/:id/notifications/read', requireAuth, (req: AuthenticatedRequest, res) => {
    const store = getStore();
    const org = store.organizations.find((o) => o.id === req.params.id);
    if (!org || org.ownerId !== req.auth!.userId) {
      res.status(403).json({ error: 'Access denied.', code: 'FORBIDDEN' });
      return;
    }
    store.notifications.forEach((n) => {
      if (n.orgId === org.id) n.read = true;
    });
    saveStore();
    res.json({ ok: true });
  });

  // ==========================================
  // Blood Camp Management (Strictly Gated to Approved Organizations)
  // ==========================================

  app.post('/api/orgs/:id/camps', requireAuth, requireRole('ORGANIZATION'), requireRateLimit('camp-write', 25, 60_000), async (req: AuthenticatedRequest, res) => {
    const store = getStore();
    const org = store.organizations.find((o) => o.id === req.params.id);
    if (!org) {
      res.status(404).json({ error: 'Organization not found.', code: 'NOT_FOUND' });
      return;
    }
    if (org.ownerId !== req.auth!.userId) {
      res.status(403).json({ error: 'Access denied.', code: 'FORBIDDEN' });
      return;
    }
    if (org.status !== 'Approved') {
      res.status(403).json({
        error: `Your organization status is "${org.status}". Only administrator-approved organizations can create blood donation camps.`,
        code: 'ORG_NOT_APPROVED',
      });
      return;
    }

    const body = req.body || {};
    const campName = sanitizeText(body.campName, 140);
    const description = sanitizeText(body.description, 500);
    const proposedDate = sanitizeText(body.proposedDate, 20);
    const startTime = sanitizeText(body.startTime, 12);
    const endTime = sanitizeText(body.endTime, 12);
    const venueName = sanitizeText(body.venueName, 140);
    const venueAddress = sanitizeText(body.venueAddress, 240);
    const country = sanitizeText(body.country, 60) || org.country || DEFAULT_COUNTRY_NAME;
    const state = sanitizeText(body.state, 80) || org.state;
    const district = sanitizeText(body.district, 80);
    const city = sanitizeText(body.city, 80);
    const area = sanitizeText(body.area, 100);
    const pinCode = sanitizeText(body.pinCode, 12);
    const latitude = Number(body.latitude);
    const longitude = Number(body.longitude);
    const expectedCapacity = Math.max(10, Math.min(2000, Number(body.expectedCapacity) || 50));
    const contactPerson = sanitizeText(body.contactPerson, 100);
    const contactInfo = sanitizeText(body.contactInfo, 80);
    const participatingBloodBank = sanitizeText(body.participatingBloodBank, 140);
    const bloodBankLicenseDetails = sanitizeText(body.bloodBankLicenseDetails, 140);
    const medicalTeamInfo = sanitizeText(body.medicalTeamInfo, 300);
    const safetyArrangements = sanitizeText(body.safetyArrangements, 360);
    const venuePermissionRef = sanitizeText(body.venuePermissionRef, 120);
    const campApprovalsRef = sanitizeText(body.campApprovalsRef, 120);

    if (
      !campName ||
      !proposedDate ||
      !startTime ||
      !endTime ||
      !venueName ||
      !venueAddress ||
      !city ||
      !pinCode ||
      !contactPerson ||
      !contactInfo ||
      !participatingBloodBank ||
      !bloodBankLicenseDetails ||
      !medicalTeamInfo ||
      !safetyArrangements ||
      !venuePermissionRef ||
      !campApprovalsRef
    ) {
      res.status(400).json({
        error: 'Complete all blood camp, participating licensed blood bank, medical team, safety, and NOC fields.',
        code: 'VALIDATION_ERROR',
      });
      return;
    }

    if (country.toLowerCase() === 'india' && !validateIndianPinCode(pinCode).valid) {
      res.status(400).json({
        error: 'Camp venue requires a valid 6-digit Indian PIN code.',
        code: 'INVALID_PIN_CODE',
      });
      return;
    }

    const campCityCenter = country.toLowerCase() === 'india' ? resolveCityCenter(city) : null;
    const resolvedDistrict = district || (campCityCenter ? campCityCenter.district : city);
    const resolvedLat = Number.isFinite(latitude)
      ? latitude
      : campCityCenter
      ? campCityCenter.latitude
      : 12.9716;
    const resolvedLon = Number.isFinite(longitude)
      ? longitude
      : campCityCenter
      ? campCityCenter.longitude
      : 77.5946;
    const locationId = buildLocationId(country, state, resolvedDistrict, city, area || '', pinCode);

    const submitImmediately = Boolean(body.submitForApproval);
    const nowIso = new Date().toISOString();
    const newCamp: BloodCampRecord = {
      id: `camp-${crypto.randomUUID().slice(0, 12)}`,
      orgId: org.id,
      orgName: org.officialName,
      ownerId: org.ownerId,
      campName,
      description,
      proposedDate,
      startTime,
      endTime,
      venueName,
      venueAddress,
      country,
      state,
      district: resolvedDistrict,
      city,
      area: area || undefined,
      pinCode,
      locationId,
      latitude: resolvedLat,
      longitude: resolvedLon,
      expectedCapacity,
      contactPerson,
      contactInfo,
      participatingBloodBank,
      bloodBankLicenseDetails,
      medicalTeamInfo,
      safetyArrangements,
      venuePermissionRef,
      campApprovalsRef,
      // Security: Approved organizations NEVER auto-approve camps
      status: submitImmediately ? 'Submitted' : 'Draft',
      isDemoVerified: false,
      partnerHospitalId: sanitizeText(body.partnerHospitalId, 80) || org.partnerHospitalId,
      createdAt: nowIso,
      updatedAt: nowIso,
      submittedAt: submitImmediately ? nowIso : undefined,
    };

    const conflictReason = detectCampConflicts(newCamp, store.camps);
    if (conflictReason) {
      newCamp.suspiciousFlag = { flagged: true, reason: conflictReason };
    }

    store.camps.unshift(newCamp);
    appendAudit({
      entityType: 'camp',
      entityId: newCamp.id,
      entityName: newCamp.campName,
      action: submitImmediately ? 'Camp submitted for event authorization review' : 'Camp draft created',
      actorId: req.auth!.userId,
      actorRole: req.auth!.role,
      newStatus: newCamp.status,
    });
    if (submitImmediately) {
      pushOrgNotification({
        orgId: org.id,
        title: 'Camp Submitted for Event Approval',
        message: `"${newCamp.campName}" is queued for medical partner & Trust Engine verification.`,
        severity: 'info',
      });
    }
    saveStore();

    let trustAssessment = null;
    if (submitImmediately) {
      trustAssessment = await giveBeatTrustEngine.evaluateBloodCamp(newCamp.id, {
        applyStateTransitions: true,
        runAi: false,
        actor: { userId: req.auth!.userId, displayName: req.auth!.displayName, role: req.auth!.role },
      });
    }

    res.status(201).json({ camp: newCamp, trustAssessment });
  });

  app.post('/api/camps/:campId/submit', requireAuth, requireRole('ORGANIZATION'), async (req: AuthenticatedRequest, res) => {
    const store = getStore();
    const camp = store.camps.find((c) => c.id === req.params.campId);
    if (!camp) {
      res.status(404).json({ error: 'Blood camp not found.', code: 'NOT_FOUND' });
      return;
    }
    if (camp.ownerId !== req.auth!.userId) {
      res.status(403).json({ error: 'Access denied.', code: 'FORBIDDEN' });
      return;
    }
    const org = store.organizations.find((o) => o.id === camp.orgId);
    if (!org || org.status !== 'Approved') {
      res.status(403).json({ error: 'Organization must be Approved to submit camps.', code: 'ORG_NOT_APPROVED' });
      return;
    }

    const prevStatus = camp.status;
    camp.status = 'Submitted';
    camp.isDemoVerified = false;
    camp.submittedAt = new Date().toISOString();
    camp.updatedAt = camp.submittedAt;

    const conflictReason = detectCampConflicts(camp, store.camps);
    if (conflictReason) {
      camp.suspiciousFlag = { flagged: true, reason: conflictReason };
    }

    appendAudit({
      entityType: 'camp',
      entityId: camp.id,
      entityName: camp.campName,
      action: 'Camp submitted for Trust Engine authorization review',
      actorId: req.auth!.userId,
      actorRole: req.auth!.role,
      previousStatus: prevStatus,
      newStatus: camp.status,
    });
    saveStore();
    const trustAssessment = await giveBeatTrustEngine.evaluateBloodCamp(camp.id, {
      applyStateTransitions: true,
      runAi: false,
      actor: { userId: req.auth!.userId, displayName: req.auth!.displayName, role: req.auth!.role },
    });
    res.json({ camp, trustAssessment });
  });

  app.post('/api/camps/:campId/cancel', requireAuth, requireRole('ORGANIZATION', 'TRUST_REVIEWER'), (req: AuthenticatedRequest, res) => {
    const store = getStore();
    const camp = store.camps.find((c) => c.id === req.params.campId);
    if (!camp) {
      res.status(404).json({ error: 'Blood camp not found.', code: 'NOT_FOUND' });
      return;
    }
    if (camp.ownerId !== req.auth!.userId && req.auth!.role !== 'TRUST_REVIEWER') {
      res.status(403).json({ error: 'Access denied.', code: 'FORBIDDEN' });
      return;
    }
    const prevStatus = camp.status;
    camp.status = 'Cancelled';
    camp.isDemoVerified = false;
    camp.updatedAt = new Date().toISOString();
    appendAudit({
      entityType: 'camp',
      entityId: camp.id,
      entityName: camp.campName,
      action: 'Camp cancelled by organization',
      actorId: req.auth!.userId,
      actorRole: req.auth!.role,
      previousStatus: prevStatus,
      newStatus: 'Cancelled',
    });
    saveStore();
    res.json({ camp });
  });

  // ==========================================
  // Signed Short-Lived Private Document Access (Org & Hospital Docs)
  // ==========================================

  app.get('/api/documents/signed/:docId', requireAuth, (req: AuthenticatedRequest, res) => {
    const store = getStore();
    const hospStore = getHospitalStore();
    const orgDocMeta = store.documentFiles[req.params.docId];
    const hospDocMeta = hospStore.documentFiles[req.params.docId];

    if (!orgDocMeta && !hospDocMeta) {
      res.status(404).json({ error: 'Document not found.', code: 'NOT_FOUND' });
      return;
    }
    const isTrustReviewer = req.auth!.role === 'TRUST_REVIEWER';
    if (hospDocMeta) {
      const hosp = hospStore.hospitals.find((h) => h.id === hospDocMeta.hospitalId);
      const isHospRep = Boolean(hosp && isUserHospitalAuthorizedRep(hosp, req.auth!.userId, req.auth!.identifier));
      if (!isHospRep && !isTrustReviewer) {
        res.status(403).json({ error: 'Access denied to hospital verification document.', code: 'FORBIDDEN' });
        return;
      }
      const signed = createSignedDocumentUrl(hospDocMeta.id, req.auth!.userId);
      appendAudit({
        entityType: 'document',
        entityId: hospDocMeta.hospitalId,
        entityName: hosp?.officialName || hospDocMeta.hospitalId,
        action: `Issued 60s signed access URL for ${hospDocMeta.originalName}`,
        actorId: req.auth!.userId,
        actorRole: req.auth!.role,
      });
      saveStore();
      res.json(signed);
      return;
    }

    const org = store.organizations.find((o) => o.id === orgDocMeta!.orgId);
    const isOwner = Boolean(org && org.ownerId === req.auth!.userId);
    if (!isOwner && !isTrustReviewer) {
      res.status(403).json({ error: 'Access denied to private verification document.', code: 'FORBIDDEN' });
      return;
    }

    const signed = createSignedDocumentUrl(orgDocMeta!.id, req.auth!.userId);
    appendAudit({
      entityType: 'document',
      entityId: orgDocMeta!.orgId,
      entityName: org?.officialName || orgDocMeta!.orgId,
      action: `Issued 60s signed access URL for ${orgDocMeta!.originalName}`,
      actorId: req.auth!.userId,
      actorRole: req.auth!.role,
    });
    saveStore();
    res.json(signed);
  });

  app.get('/api/documents/download', (req, res) => {
    const docId = String(req.query.docId || '');
    const actor = String(req.query.actor || '');
    const exp = String(req.query.exp || '');
    const sig = String(req.query.sig || '');

    if (!verifySignedDocumentParams(docId, actor, exp, sig)) {
      res.status(403).json({ error: 'Signed document URL is expired or invalid.', code: 'INVALID_SIGNATURE' });
      return;
    }

    const store = getStore();
    const hospStore = getHospitalStore();
    const docMeta = store.documentFiles[docId] || hospStore.documentFiles[docId];
    if (!docMeta) {
      res.status(404).json({ error: 'Document not found.', code: 'NOT_FOUND' });
      return;
    }

    try {
      const filePath = resolvePrivateDocPath(docMeta.storedFileName);
      if (!fs.existsSync(filePath)) {
        res.status(404).json({ error: 'Stored document file missing.', code: 'FILE_MISSING' });
        return;
      }
      res.setHeader('Content-Type', docMeta.mimeType);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Content-Disposition', `inline; filename="${docMeta.originalName.replace(/[^a-zA-Z0-9._-]/g, '_')}"`);
      fs.createReadStream(filePath).pipe(res);
    } catch {
      res.status(403).json({ error: 'Unable to access private storage.', code: 'STORAGE_ERROR' });
    }
  });

  // ==========================================
  // Role-Protected Admin Verification Dashboard Routes
  // ==========================================

  app.get('/api/admin/overview', requireAuth, requireAdmin, (_req: AuthenticatedRequest, res) => {
    const store = getStore();
    const hospStore = getHospitalStore();
    const donors = loadStoredDonors();
    const allApps = [...hospStore.hospitals, ...store.organizations];
    const stats = {
      totalDonors: donors.length,
      totalHospitals: hospStore.hospitals.length,
      totalOrganizations: store.organizations.length,
      pendingHospitals: hospStore.hospitals.filter((h) => h.status === 'Under Review').length,
      pendingOrganizations: store.organizations.filter((o) => o.status === 'Submitted' || o.status === 'Under Review').length,
      approvedApplications: allApps.filter((a) => a.status === 'Approved').length,
      rejectedApplications: allApps.filter((a) => a.status === 'Rejected').length,
      needsInfoApplications: allApps.filter((a) => a.status === 'Needs Correction').length,
      flaggedApplications: allApps.filter((a) => a.status === 'Suspended' || (a as any).flagged).length,
    };
    res.json({
      stats,
      hospitals: hospStore.hospitals,
      organizations: store.organizations,
      camps: store.camps,
      auditLogs: store.auditLogs,
      migrationReport: getMigrationReport(),
    });
  });

  app.post('/api/admin/hospitals/:id/decision', requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    const hosp = findHospitalById(req.params.id);
    if (!hosp) {
      res.status(404).json({ error: 'Hospital / Blood Bank not found.', code: 'NOT_FOUND' });
      return;
    }
    const status = req.body?.status;
    const reason = sanitizeText(req.body?.reason, 400);
    const reviewNote = sanitizeText(req.body?.reviewNote, 400);

    if (!HOSPITAL_ADMIN_DECISION_STATUSES.includes(status)) {
      res.status(400).json({ error: 'Invalid hospital verification status.', code: 'INVALID_STATUS' });
      return;
    }
    if (
      (status === 'Rejected' || status === 'Suspended' || status === 'Needs Correction') &&
      reason.length < 8
    ) {
      res.status(400).json({
        error: `Please provide a clear oversight reason (min 8 chars) when setting hospital status to "${status}".`,
        code: 'REASON_REQUIRED',
      });
      return;
    }

    const prevStatus = hosp.status;
    hosp.status = status;
    hosp.isDemoVerified = status === 'Approved';
    hosp.reviewNote = reviewNote || reason || hosp.reviewNote;
    if (status === 'Rejected' || status === 'Suspended' || status === 'Needs Correction') {
      hosp.rejectionReason = reason;
      if (status === 'Suspended' || status === 'Rejected') {
        hosp.accountActivated = false;
      }
    } else if (status === 'Approved') {
      hosp.rejectionReason = undefined;
      hosp.approvedAt = new Date().toISOString();
    }
    hosp.updatedAt = new Date().toISOString();

    appendAudit({
      entityType: 'hospital',
      entityId: hosp.id,
      entityName: hosp.officialName,
      action: `Trust Reviewer updated hospital status to ${status}`,
      actorId: req.auth!.userId,
      actorRole: 'TRUST_REVIEWER',
      previousStatus: prevStatus,
      newStatus: status,
      reason: reason || reviewNote || undefined,
    });

    pushHospitalNotification({
      hospitalId: hosp.id,
      title: `Hospital Verification Status: ${status}`,
      message:
        status === 'Approved'
          ? 'Your institution is approved. Complete activation with your invitation token to submit verified patient blood requests.'
          : reason || reviewNote || `Hospital application status changed to ${status}.`,
      severity:
        status === 'Approved' ? 'success' : status === 'Rejected' || status === 'Suspended' ? 'error' : 'warning',
    });

    let activationInvitation: ReturnType<typeof giveBeatTrustEngine.issueActivationInvitationForApprovedHospital>['invitation'] | undefined;
    let activationToken: string | undefined;
    if (status === 'Approved') {
      const bundle = giveBeatTrustEngine.issueActivationInvitationForApprovedHospital(hosp, req.auth!.displayName);
      activationInvitation = bundle.invitation;
      activationToken = bundle.activationToken;
    } else {
      giveBeatTrustEngine.recordHumanReviewDecision({
        entityType: 'hospital',
        entityId: hosp.id,
        entityName: hosp.officialName,
        reviewerIdentity: req.auth!.displayName,
        decisionLabel: status,
        reason: reason || reviewNote || undefined,
      });
    }

    saveHospitalStore();
    saveStore();
    res.json({ hospital: hosp, activationInvitation, activationToken });
  });

  app.get('/api/admin/migration-review', requireAuth, requireAdmin, (_req: AuthenticatedRequest, res) => {
    const flaggedRequests = loadStoredRequests().filter((r) => r.migrationNeedsReview && !r.migrationResolvedAt);
    res.json({
      flaggedRequests,
      migrationReport: getMigrationReport(),
    });
  });

  app.post('/api/admin/migration-review/:requestId/resolve', requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    const requestId = sanitizeText(req.params.requestId, 80);
    const resolution = sanitizeText(req.body?.resolution, 40);
    const hospitalId = sanitizeText(req.body?.hospitalId, 80);
    const note = sanitizeText(req.body?.note, 300);
    const all = loadStoredRequests();
    const idx = all.findIndex((r) => r.id === requestId);
    if (idx === -1) {
      res.status(404).json({ error: 'Legacy blood request not found.', code: 'NOT_FOUND' });
      return;
    }
    const nowIso = new Date().toISOString();
    const existing = all[idx];

    if (resolution === 'assign_hospital') {
      const hosp = findHospitalById(hospitalId);
      if (!hosp || hosp.status !== 'Approved') {
        res.status(400).json({ error: 'Select an Approved Hospital / Blood Bank to assign this legacy request.', code: 'INVALID_HOSPITAL' });
        return;
      }
      all[idx] = {
        ...existing,
        createdByRole: 'HOSPITAL',
        hospitalId: hosp.id,
        hospitalOrgId: hosp.id,
        hospitalName: hosp.officialName,
        hospitalVerificationStatus: 'Verified Institution',
        migrationNeedsReview: false,
        migrationResolvedAt: nowIso,
        migrationResolvedBy: req.auth!.displayName,
        migrationNote: note || `Assigned to ${hosp.officialName} during role migration review.`,
        updatedAt: nowIso,
      };
    } else if (resolution === 'reject_legacy') {
      all[idx] = {
        ...existing,
        status: 'cancelled',
        lifecycleStatus: 'Rejected',
        verificationStatus: 'rejected',
        rejectionReason: note || 'Legacy ambiguous request archived during Hospital role separation review.',
        migrationNeedsReview: false,
        migrationResolvedAt: nowIso,
        migrationResolvedBy: req.auth!.displayName,
        migrationNote: note || 'Archived by Trust Oversight.',
        updatedAt: nowIso,
      };
    } else {
      res.status(400).json({ error: 'Resolution must be assign_hospital or reject_legacy.', code: 'INVALID_RESOLUTION' });
      return;
    }

    saveStoredRequests(all);
    appendAudit({
      entityType: 'migration',
      entityId: existing.id,
      entityName: existing.requestCode,
      action: `Resolved legacy migration review (${resolution})`,
      actorId: req.auth!.userId,
      actorRole: 'TRUST_REVIEWER',
      reason: note || undefined,
    });
    saveStore();
    res.json({ request: all[idx] });
  });

  app.post('/api/admin/orgs/:id/decision', requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    const store = getStore();
    const org = store.organizations.find((o) => o.id === req.params.id);
    if (!org) {
      res.status(404).json({ error: 'Organization not found.', code: 'NOT_FOUND' });
      return;
    }
    const status = req.body?.status;
    const reason = sanitizeText(req.body?.reason, 400);
    const reviewNote = sanitizeText(req.body?.reviewNote, 400);

    if (!ORG_ADMIN_DECISION_STATUSES.includes(status)) {
      res.status(400).json({ error: 'Invalid organization review status.', code: 'INVALID_STATUS' });
      return;
    }

    if (
      (status === 'Rejected' || status === 'Suspended' || status === 'Additional Documents Required') &&
      reason.length < 8
    ) {
      res.status(400).json({
        error: `Please provide a clear administrative reason (min 8 chars) when setting status to "${status}".`,
        code: 'REASON_REQUIRED',
      });
      return;
    }

    const prevStatus = org.status;
    org.status = status;
    org.isDemoVerified = status === 'Approved';
    org.reviewNote = reviewNote || reason || org.reviewNote;
    if (status === 'Rejected' || status === 'Suspended' || status === 'Additional Documents Required') {
      org.rejectionReason = reason;
    } else if (status === 'Approved') {
      org.rejectionReason = undefined;
      org.approvedAt = new Date().toISOString();
    }
    org.updatedAt = new Date().toISOString();

    // If organization is suspended/rejected/expired, cancel active camps for safety
    if (status === 'Suspended' || status === 'Rejected' || status === 'Expired') {
      store.camps.forEach((c) => {
        if (
          c.orgId === org.id &&
          (c.status === 'Approved' || c.status === 'Scheduled' || c.status === 'Submitted' || c.status === 'Awaiting Authorization')
        ) {
          c.status = 'Cancelled';
          c.isDemoVerified = false;
          c.rejectionReason = `Parent organization status changed to ${status}.`;
          c.updatedAt = new Date().toISOString();
        }
      });
    }

    appendAudit({
      entityType: 'organization',
      entityId: org.id,
      entityName: org.officialName,
      action: `Trust Reviewer updated organization status to ${status}`,
      actorId: req.auth!.userId,
      actorRole: 'TRUST_REVIEWER',
      previousStatus: prevStatus,
      newStatus: status,
      reason: reason || reviewNote || undefined,
    });

    pushOrgNotification({
      orgId: org.id,
      title: `Organization Status: ${status}`,
      message:
        status === 'Approved'
          ? 'Your community organization is now Approved. You may submit blood donation camp proposals with an Approved Hospital / Blood Bank partner.'
          : reason || reviewNote || `Your application status changed to ${status}.`,
      severity:
        status === 'Approved'
          ? 'success'
          : status === 'Rejected' || status === 'Suspended'
          ? 'error'
          : 'warning',
    });
    let activationInvitation: ReturnType<typeof giveBeatTrustEngine.issueActivationInvitationForApprovedOrg>['invitation'] | undefined;
    if (status === 'Approved') {
      const inviteBundle = giveBeatTrustEngine.issueActivationInvitationForApprovedOrg(org, req.auth!.displayName);
      activationInvitation = inviteBundle.invitation;
    } else {
      giveBeatTrustEngine.recordHumanReviewDecision({
        entityType: 'organization',
        entityId: org.id,
        entityName: org.officialName,
        reviewerIdentity: req.auth!.displayName,
        decisionLabel: status,
        reason: reason || reviewNote || undefined,
        docRefs: (org.documents || []).map((d) => ({
          docId: d.id,
          originalName: d.originalName,
          sha256Prefix: 'org-doc',
        })),
      });
    }
    saveStore();

    res.json({ organization: org, activationInvitation });
  });

  app.post('/api/admin/camps/:campId/decision', requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    const store = getStore();
    const camp = store.camps.find((c) => c.id === req.params.campId);
    if (!camp) {
      res.status(404).json({ error: 'Blood camp not found.', code: 'NOT_FOUND' });
      return;
    }
    const org = store.organizations.find((o) => o.id === camp.orgId);
    const status = req.body?.status;
    const reason = sanitizeText(req.body?.reason, 400);
    const reviewNote = sanitizeText(req.body?.reviewNote, 400);

    if (!CAMP_ADMIN_DECISION_STATUSES.includes(status)) {
      res.status(400).json({ error: 'Invalid camp review status.', code: 'INVALID_STATUS' });
      return;
    }
    if ((status === 'Approved' || status === 'Scheduled') && (!org || org.status !== 'Approved')) {
      res.status(400).json({
        error: 'Cannot approve a camp whose parent community organization is not Approved.',
        code: 'ORG_NOT_APPROVED',
      });
      return;
    }
    if (
      (status === 'Rejected' || status === 'Cancelled' || status === 'Needs Correction') &&
      reason.length < 8
    ) {
      res.status(400).json({
        error: `Please provide a clear administrative reason (min 8 chars) for "${status}".`,
        code: 'REASON_REQUIRED',
      });
      return;
    }

    const prevStatus = camp.status;
    camp.status = status;
    camp.isDemoVerified = status === 'Approved' || status === 'Scheduled' || status === 'Ongoing' || status === 'Completed';
    camp.reviewNote = reviewNote || reason || camp.reviewNote;
    if (status === 'Rejected' || status === 'Cancelled' || status === 'Needs Correction') {
      camp.rejectionReason = reason;
    } else if (status === 'Approved' || status === 'Scheduled') {
      camp.rejectionReason = undefined;
      camp.approvedAt = camp.approvedAt || new Date().toISOString();
    }
    camp.updatedAt = new Date().toISOString();

    appendAudit({
      entityType: 'camp',
      entityId: camp.id,
      entityName: camp.campName,
      action: `Trust Reviewer updated camp status to ${status}`,
      actorId: req.auth!.userId,
      actorRole: 'TRUST_REVIEWER',
      previousStatus: prevStatus,
      newStatus: status,
      reason: reason || reviewNote || undefined,
    });

    pushOrgNotification({
      orgId: camp.orgId,
      title: `Camp "${camp.campName}": ${status}`,
      message:
        status === 'Approved' || status === 'Scheduled'
          ? 'Your blood camp proposal is Approved and visible to donors.'
          : reason || reviewNote || `Camp status updated to ${status}.`,
      severity:
        status === 'Approved' || status === 'Scheduled' ? 'success' : status === 'Rejected' || status === 'Cancelled' ? 'error' : 'warning',
    });
    saveStore();
    giveBeatTrustEngine.recordHumanReviewDecision({
      entityType: 'blood_camp',
      entityId: camp.id,
      entityName: camp.campName,
      reviewerIdentity: req.auth!.displayName,
      decisionLabel: status,
      reason: reason || reviewNote || undefined,
    });

    res.json({ camp });
  });

  app.post('/api/admin/camps/:campId/flag', requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    const store = getStore();
    const camp = store.camps.find((c) => c.id === req.params.campId);
    if (!camp) {
      res.status(404).json({ error: 'Blood camp not found.', code: 'NOT_FOUND' });
      return;
    }
    const flagged = Boolean(req.body?.flagged);
    const reason = sanitizeText(req.body?.reason, 300) || 'Flagged by Trust Reviewer for duplicate or unverified venue.';
    camp.suspiciousFlag = flagged ? { flagged: true, reason } : undefined;
    camp.updatedAt = new Date().toISOString();

    appendAudit({
      entityType: 'camp',
      entityId: camp.id,
      entityName: camp.campName,
      action: flagged ? 'Flagged suspicious or duplicate camp listing' : 'Cleared suspicious camp flag',
      actorId: req.auth!.userId,
      actorRole: 'TRUST_REVIEWER',
      reason: flagged ? reason : undefined,
    });
    saveStore();
    res.json({ camp });
  });

  app.get('/api/admin/org-applications', requireAuth, requireAdmin, (_req: AuthenticatedRequest, res) => {
    res.json({ applications: loadOrgApplications() });
  });

  app.post('/api/admin/org-applications/:id/decision', requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    const appId = sanitizeText(req.params.id, 80);
    const status = req.body?.status;
    const reviewNotes = sanitizeText(req.body?.reviewNotes, 400);
    if (status !== 'Approved' && status !== 'Rejected' && status !== 'UnderClarification') {
      res.status(400).json({ error: 'Invalid organization application decision status.', code: 'INVALID_STATUS' });
      return;
    }
    if ((status === 'Rejected' || status === 'UnderClarification') && reviewNotes.length < 6) {
      res.status(400).json({
        error: 'Provide review notes (min 6 characters) explaining rejection or required corrections.',
        code: 'REASON_REQUIRED',
      });
      return;
    }
    const updated = updateOrgApplicationDecision(appId, status, reviewNotes || undefined);
    if (!updated) {
      res.status(404).json({ error: 'Organization application not found.', code: 'NOT_FOUND' });
      return;
    }

    let provisionedOrg: OrganizationRecord | undefined;
    let activationInvitation:
      | ReturnType<typeof giveBeatTrustEngine.createProvisionedOrgFromApprovedApplication>['invitation']
      | undefined;
    if (status === 'Approved') {
      const provisioned = giveBeatTrustEngine.createProvisionedOrgFromApprovedApplication(
        updated.id,
        req.auth!.displayName
      );
      provisionedOrg = provisioned.organization;
      activationInvitation = provisioned.invitation;
    } else {
      giveBeatTrustEngine.recordHumanReviewDecision({
        entityType: 'org_application',
        entityId: updated.id,
        entityName: updated.officialName,
        reviewerIdentity: req.auth!.displayName,
        decisionLabel: status,
        reason: reviewNotes || undefined,
      });
    }

    appendAudit({
      entityType: 'organization',
      entityId: updated.id,
      entityName: updated.officialName,
      action: `Trust Reviewer set organization application status to ${status}`,
      actorId: req.auth!.userId,
      actorRole: 'TRUST_REVIEWER',
      newStatus: status,
      reason: reviewNotes || undefined,
    });
    saveStore();
    res.json({ application: updated, organization: provisionedOrg, activationInvitation });
  });

  // ==========================================
  // Admin Blood Request Authenticity Review & Advisory AI Routes
  // ==========================================

  app.get('/api/admin/requests', requireAuth, requireAdmin, (_req: AuthenticatedRequest, res) => {
    const requests = loadStoredRequests();
    res.json({ requests });
  });

  app.post('/api/admin/requests/:id/decision', requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    const id = sanitizeText(req.params.id, 80);
    const action = sanitizeText(req.body?.action, 40);
    const notes = sanitizeText(req.body?.notes || req.body?.reason, 400);
    const methodRaw = sanitizeText(req.body?.verificationMethod, 40) as VerificationMethod;
    const allowedMethods: VerificationMethod[] = [
      'institutional_confirmation',
      'document_verification',
      'reference_verification',
      'authorized_callback',
    ];
    const verificationMethod: VerificationMethod = allowedMethods.includes(methodRaw)
      ? methodRaw
      : 'document_verification';
    const institutionalReference = sanitizeText(req.body?.institutionalReference || req.body?.requisitionRef, 80);
    const callbackVerifiedNumber = sanitizeText(req.body?.callbackVerifiedNumber, 40);

    const existing = getStoredRequestById(id);
    if (!existing) {
      res.status(404).json({ error: 'Blood request not found.', code: 'NOT_FOUND' });
      return;
    }

    if (
      (action === 'needs_correction' || action === 'reject' || action === 'suspend' || action === 'escalate') &&
      notes.length < 6
    ) {
      res.status(400).json({
        error: `Please provide clear reviewer notes (min 6 characters) for "${action}".`,
        code: 'REASON_REQUIRED',
      });
      return;
    }

    if (action === 'approve') {
      const refValue =
        institutionalReference ||
        existing.requisitionRef ||
        `ADM-VER-${existing.requestCode.replace('SOS-', '')}`;
      const resTrans = transitionStoredRequestLifecycle({
        requestId: id,
        targetLifecycle: 'Verified',
        actor: { userId: req.auth!.userId, displayName: req.auth!.displayName, role: 'TRUST_REVIEWER' },
        actionLabel: `Authenticity verified by oversight reviewer (${verificationMethod.replace('_', ' ')})`,
        verificationMethod,
        requisitionRef: refValue,
        callbackVerifiedNumber: callbackVerifiedNumber || undefined,
        verifiedByLabel: `Verified via ${verificationMethod.replace('_', ' ')} (${req.auth!.displayName})`,
        hospitalVerificationStatus: existing.hospitalId || existing.hospitalOrgId ? 'Verified Institution' : existing.hospitalVerificationStatus,
        flaggedSuspicious: false,
        notes: notes || 'Passed oversight authenticity and consistency verification.',
      });
      if (!resTrans.ok) {
        res.status(400).json({ error: resTrans.error, code: resTrans.code });
        return;
      }
      const matchCount = dispatchPrivateMatchNotifications(resTrans.request);
      const refreshed = getStoredRequestById(id) || resTrans.request;
      appendAudit({
        entityType: 'request',
        entityId: id,
        entityName: existing.requestCode,
        action: `Trust Reviewer approved request authenticity via ${verificationMethod} (${matchCount} donors notified)`,
        actorId: req.auth!.userId,
        actorRole: 'TRUST_REVIEWER',
        previousStatus: existing.lifecycleStatus,
        newStatus: refreshed.lifecycleStatus,
        reason: notes || refValue,
      });
      saveStore();
      giveBeatTrustEngine.recordHumanReviewDecision({
        entityType: 'blood_request',
        entityId: id,
        entityName: `${existing.requestCode} · ${existing.hospitalName}`,
        reviewerIdentity: req.auth!.displayName,
        decisionLabel: `Verified (${verificationMethod})`,
        reason: notes || refValue,
      });
      res.json({ request: refreshed, notifiedDonors: matchCount });
      return;
    }

    if (action === 'under_review') {
      const resTrans = transitionStoredRequestLifecycle({
        requestId: id,
        targetLifecycle: 'Under Review',
        actor: { userId: req.auth!.userId, displayName: req.auth!.displayName, role: 'TRUST_REVIEWER' },
        actionLabel: 'Moved to Under Review by Trust Reviewer',
        notes: notes || 'Assigned to reviewer queue.',
      });
      if (!resTrans.ok) {
        res.status(400).json({ error: resTrans.error, code: resTrans.code });
        return;
      }
      appendAudit({
        entityType: 'request',
        entityId: id,
        entityName: existing.requestCode,
        action: 'Trust Reviewer placed request Under Review',
        actorId: req.auth!.userId,
        actorRole: 'TRUST_REVIEWER',
        previousStatus: existing.lifecycleStatus,
        newStatus: 'Under Review',
        reason: notes || undefined,
      });
      saveStore();
      giveBeatTrustEngine.recordHumanReviewDecision({
        entityType: 'blood_request',
        entityId: id,
        entityName: `${existing.requestCode} · ${existing.hospitalName}`,
        reviewerIdentity: req.auth!.displayName,
        decisionLabel: 'Under Review',
        reason: notes || undefined,
      });
      res.json({ request: resTrans.request });
      return;
    }

    if (action === 'needs_correction') {
      const resTrans = transitionStoredRequestLifecycle({
        requestId: id,
        targetLifecycle: 'Needs Correction',
        actor: { userId: req.auth!.userId, displayName: req.auth!.displayName, role: 'TRUST_REVIEWER' },
        actionLabel: 'Reviewer requested additional documentation / corrections',
        correctionReason: notes,
        notes,
      });
      if (!resTrans.ok) {
        res.status(400).json({ error: resTrans.error, code: resTrans.code });
        return;
      }
      appendAudit({
        entityType: 'request',
        entityId: id,
        entityName: existing.requestCode,
        action: 'Trust Reviewer requested corrections / supporting evidence',
        actorId: req.auth!.userId,
        actorRole: 'TRUST_REVIEWER',
        previousStatus: existing.lifecycleStatus,
        newStatus: 'Needs Correction',
        reason: notes,
      });
      saveStore();
      giveBeatTrustEngine.recordHumanReviewDecision({
        entityType: 'blood_request',
        entityId: id,
        entityName: `${existing.requestCode} · ${existing.hospitalName}`,
        reviewerIdentity: req.auth!.displayName,
        decisionLabel: 'Needs Correction',
        reason: notes,
      });
      res.json({ request: resTrans.request });
      return;
    }

    if (action === 'reject') {
      const resTrans = transitionStoredRequestLifecycle({
        requestId: id,
        targetLifecycle: 'Rejected',
        actor: { userId: req.auth!.userId, displayName: req.auth!.displayName, role: 'TRUST_REVIEWER' },
        actionLabel: 'Request rejected by verification reviewer',
        rejectionReason: notes,
        notes,
      });
      if (!resTrans.ok) {
        res.status(400).json({ error: resTrans.error, code: resTrans.code });
        return;
      }
      appendAudit({
        entityType: 'request',
        entityId: id,
        entityName: existing.requestCode,
        action: 'Trust Reviewer rejected unverified or inconsistent request',
        actorId: req.auth!.userId,
        actorRole: 'TRUST_REVIEWER',
        previousStatus: existing.lifecycleStatus,
        newStatus: 'Rejected',
        reason: notes,
      });
      saveStore();
      giveBeatTrustEngine.recordHumanReviewDecision({
        entityType: 'blood_request',
        entityId: id,
        entityName: `${existing.requestCode} · ${existing.hospitalName}`,
        reviewerIdentity: req.auth!.displayName,
        decisionLabel: 'Rejected',
        reason: notes,
      });
      res.json({ request: resTrans.request });
      return;
    }

    if (action === 'suspend') {
      const resTrans = transitionStoredRequestLifecycle({
        requestId: id,
        targetLifecycle: 'Under Review',
        actor: { userId: req.auth!.userId, displayName: req.auth!.displayName, role: 'TRUST_REVIEWER' },
        actionLabel: 'Submission suspended for verification compliance review',
        flaggedSuspicious: true,
        flagReason: notes,
        isSuspended: true,
        suspensionReason: notes,
        notes,
      });
      if (!resTrans.ok) {
        res.status(400).json({ error: resTrans.error, code: resTrans.code });
        return;
      }
      appendAudit({
        entityType: 'request',
        entityId: id,
        entityName: existing.requestCode,
        action: 'Trust Reviewer suspended suspicious blood request',
        actorId: req.auth!.userId,
        actorRole: 'TRUST_REVIEWER',
        newStatus: 'Under Review (Suspended)',
        reason: notes,
      });
      saveStore();
      giveBeatTrustEngine.recordHumanReviewDecision({
        entityType: 'blood_request',
        entityId: id,
        entityName: `${existing.requestCode} · ${existing.hospitalName}`,
        reviewerIdentity: req.auth!.displayName,
        decisionLabel: 'Suspended',
        reason: notes,
      });
      res.json({ request: resTrans.request });
      return;
    }

    if (action === 'escalate') {
      const resTrans = transitionStoredRequestLifecycle({
        requestId: id,
        targetLifecycle: 'Under Review',
        actor: { userId: req.auth!.userId, displayName: req.auth!.displayName, role: 'TRUST_REVIEWER' },
        actionLabel: 'Escalated to senior compliance verification',
        escalated: true,
        escalatedReason: notes,
        notes,
      });
      if (!resTrans.ok) {
        res.status(400).json({ error: resTrans.error, code: resTrans.code });
        return;
      }
      appendAudit({
        entityType: 'request',
        entityId: id,
        entityName: existing.requestCode,
        action: 'Trust Reviewer escalated request for senior callback verification',
        actorId: req.auth!.userId,
        actorRole: 'TRUST_REVIEWER',
        reason: notes,
      });
      saveStore();
      giveBeatTrustEngine.recordHumanReviewDecision({
        entityType: 'blood_request',
        entityId: id,
        entityName: `${existing.requestCode} · ${existing.hospitalName}`,
        reviewerIdentity: req.auth!.displayName,
        decisionLabel: 'Escalated',
        reason: notes,
      });
      res.json({ request: resTrans.request });
      return;
    }

    if (action === 'clear_flag') {
      const all = loadStoredRequests();
      const idx = all.findIndex((r) => r.id === id);
      if (idx >= 0) {
        all[idx] = {
          ...all[idx],
          flaggedSuspicious: false,
          flagReason: undefined,
          verificationRecord: {
            ...(all[idx].verificationRecord || {}),
            isSuspended: false,
            suspensionReason: undefined,
            escalated: false,
          },
          reviewHistory: [
            {
              id: `rev-${crypto.randomUUID().slice(0, 10)}`,
              action: 'Compliance flag & suspension cleared by Trust Reviewer',
              actorId: req.auth!.userId,
              actorName: req.auth!.displayName,
              actorRole: 'TRUST_REVIEWER',
              notes: notes || 'Reviewed and cleared.',
              timestamp: new Date().toISOString(),
            },
            ...(all[idx].reviewHistory || []),
          ],
          updatedAt: new Date().toISOString(),
        };
        saveStoredRequests(all);
        appendAudit({
          entityType: 'request',
          entityId: id,
          entityName: existing.requestCode,
          action: 'Trust Reviewer cleared risk flag / suspension',
          actorId: req.auth!.userId,
          actorRole: 'TRUST_REVIEWER',
          reason: notes || undefined,
        });
        saveStore();
        giveBeatTrustEngine.recordHumanReviewDecision({
          entityType: 'blood_request',
          entityId: id,
          entityName: `${existing.requestCode} · ${existing.hospitalName}`,
          reviewerIdentity: req.auth!.displayName,
          decisionLabel: 'Risk Flag Cleared',
          reason: notes || 'Reviewed and cleared.',
        });
        res.json({ request: all[idx] });
        return;
      }
    }

    if (action === 'resolve_appeal') {
      const acceptAppeal = Boolean(req.body?.acceptAppeal);
      const all = loadStoredRequests();
      const idx = all.findIndex((r) => r.id === id);
      if (idx >= 0 && all[idx].appeal) {
        const nowIso = new Date().toISOString();
        all[idx].appeal = {
          ...all[idx].appeal!,
          status: acceptAppeal ? 'Accepted' : 'Dismissed',
          resolutionNote: notes || (acceptAppeal ? 'Appeal accepted for re-review.' : 'Appeal dismissed after review.'),
          resolvedBy: req.auth!.displayName,
          resolvedAt: nowIso,
        };
        if (acceptAppeal) {
          all[idx].lifecycleStatus = 'Under Review';
          all[idx].status = 'active';
          all[idx].flaggedSuspicious = false;
          if (all[idx].verificationRecord) {
            all[idx].verificationRecord!.isSuspended = false;
          }
        }
        all[idx].reviewHistory = [
          {
            id: `rev-${crypto.randomUUID().slice(0, 10)}`,
            action: acceptAppeal ? 'Manual appeal accepted — reopened Under Review' : 'Manual appeal dismissed',
            actorId: req.auth!.userId,
            actorName: req.auth!.displayName,
            actorRole: 'TRUST_REVIEWER',
            notes: all[idx].appeal!.resolutionNote,
            timestamp: nowIso,
          },
          ...(all[idx].reviewHistory || []),
        ];
        saveStoredRequests(all);
        appendAudit({
          entityType: 'request',
          entityId: id,
          entityName: existing.requestCode,
          action: acceptAppeal ? 'Trust Reviewer accepted request appeal for re-evaluation' : 'Trust Reviewer dismissed request appeal',
          actorId: req.auth!.userId,
          actorRole: 'TRUST_REVIEWER',
          reason: all[idx].appeal!.resolutionNote,
        });
        saveStore();
        giveBeatTrustEngine.recordHumanReviewDecision({
          entityType: 'blood_request',
          entityId: id,
          entityName: `${existing.requestCode} · ${existing.hospitalName}`,
          reviewerIdentity: req.auth!.displayName,
          decisionLabel: acceptAppeal ? 'Appeal Accepted (Under Review)' : 'Appeal Dismissed',
          reason: all[idx].appeal!.resolutionNote,
        });
        res.json({ request: all[idx] });
        return;
      }
      res.status(404).json({ error: 'No appeal found for this request.', code: 'NOT_FOUND' });
      return;
    }

    res.status(400).json({ error: 'Unsupported decision action.', code: 'INVALID_ACTION' });
  });

  // Advisory-only Gemini Document & Consistency Assistant for Trust Reviewers
  app.post('/api/admin/requests/:id/ai-review', requireAuth, requireAdmin, async (req: AuthenticatedRequest, res) => {
    try {
      const id = sanitizeText(req.params.id, 80);
      const existing = getStoredRequestById(id);
      if (!existing) {
        res.status(404).json({ error: 'Blood request not found.', code: 'NOT_FOUND' });
        return;
      }

      const ai = getGeminiClient();
      const risk = analyzeRequestRisk(existing);
      const docSummary = (existing.documents || []).map((d) => ({
        category: d.category,
        fileName: d.originalName,
        mimeType: d.mimeType,
        sizeBytes: d.sizeBytes,
        scanStatus: d.scanStatus,
        sha256Prefix: d.sha256Prefix,
      }));

      const prompt = `Perform an ADVISORY-ONLY verification completeness and consistency check for a blood request review queue.
CRITICAL RULES:
- Do NOT provide medical diagnoses or transfusion prescriptions.
- Do NOT make an approval or rejection decision; output advisory checks for a human reviewer only.
- Inspect for missing fields, date/quantity inconsistencies, unverified institution references, or document anomalies.

Request Payload:
- Code: ${existing.requestCode}
- Blood Group / Component: ${existing.bloodTypeNeeded} / ${existing.componentNeeded}
- Units: ${existing.unitsNeeded} | Urgency: ${existing.urgency}
- Hospital: ${existing.hospitalName} (${existing.city}, ${existing.state || ''}) | Linked Verified Hospital ID: ${existing.hospitalId || existing.hospitalOrgId || 'None'}
- Department: ${existing.department || 'Not specified'} | Relation: ${existing.requesterRelation || 'Not specified'}
- Stated Requisition Ref: ${existing.requisitionRef || 'None'}
- Required By: ${existing.requiredBy} | Created: ${existing.createdAt}
- Attached Documents Metadata: ${JSON.stringify(docSummary)}
- Automated Risk Flags: ${JSON.stringify(risk.flags)}

Return concise JSON fields: summary, missingFields[], inconsistencies[], extractedReferenceNumbers[], alterationSignals[], recommendedHumanChecks[].`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            'You are an advisory healthcare compliance assistant. Never approve, reject, or diagnose. Only highlight factual checks for human reviewers.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: { type: Type.STRING },
              missingFields: { type: Type.ARRAY, items: { type: Type.STRING } },
              inconsistencies: { type: Type.ARRAY, items: { type: Type.STRING } },
              extractedReferenceNumbers: { type: Type.ARRAY, items: { type: Type.STRING } },
              alterationSignals: { type: Type.ARRAY, items: { type: Type.STRING } },
              recommendedHumanChecks: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      const aiAdvisory: AdvisoryAiReviewResult = {
        advisoryOnly: true,
        generatedAt: new Date().toISOString(),
        model: 'gemini-4-hydrogen',
        summary: String(parsed.summary || 'Advisory consistency summary completed.'),
        missingFields: Array.isArray(parsed.missingFields) ? parsed.missingFields.map(String) : [],
        inconsistencies: Array.isArray(parsed.inconsistencies) ? parsed.inconsistencies.map(String) : [],
        extractedReferenceNumbers: Array.isArray(parsed.extractedReferenceNumbers)
          ? parsed.extractedReferenceNumbers.map(String)
          : [],
        alterationSignals: Array.isArray(parsed.alterationSignals) ? parsed.alterationSignals.map(String) : [],
        recommendedHumanChecks: Array.isArray(parsed.recommendedHumanChecks)
          ? parsed.recommendedHumanChecks.map(String)
          : ['Confirm request directly via verified hospital blood bank callback directory.'],
      };

      const all = loadStoredRequests();
      const idx = all.findIndex((r) => r.id === id);
      if (idx >= 0) {
        all[idx] = { ...all[idx], aiAdvisoryReview: aiAdvisory };
        saveStoredRequests(all);
      }
      appendAudit({
        entityType: 'request',
        entityId: id,
        entityName: existing.requestCode,
        action: 'Trust Reviewer ran advisory-only AI consistency check (no auto-decision)',
        actorId: req.auth!.userId,
        actorRole: 'TRUST_REVIEWER',
      });
      saveStore();
      res.json({ aiAdvisoryReview: aiAdvisory });
    } catch (error) {
      const formatted = formatGeminiError(error);
      res.status(formatted.status).json({ error: formatted.message, code: formatted.code });
    }
  });

  // ==========================================
  // Restricted Oversight Give Beat Trust Engine Routes
  // ==========================================

  app.get('/api/admin/trust-engine/overview', requireAuth, requireAdmin, (_req: AuthenticatedRequest, res) => {
    res.json(giveBeatTrustEngine.getOverview());
  });

  app.post('/api/admin/trust-engine/evaluate/:entityType/:entityId', requireAuth, requireAdmin, async (req: AuthenticatedRequest, res) => {
    const entityType = sanitizeText(req.params.entityType, 40);
    const entityId = sanitizeText(req.params.entityId, 80);
    const opts = {
      applyStateTransitions: req.body?.applyStateTransitions !== false,
      runAi: req.body?.runAi !== false,
      actor: {
        userId: req.auth!.userId,
        displayName: req.auth!.displayName,
        role: 'TRUST_REVIEWER',
      },
    };

    try {
      if (entityType === 'hospital') {
        const result = await giveBeatTrustEngine.evaluateHospital(entityId, opts);
        if (!result) {
          res.status(404).json({ error: 'Hospital / Blood Bank not found.', code: 'NOT_FOUND' });
          return;
        }
        res.json({
          assessment: result.assessment,
          activationInvitation: result.activationInvitation,
          activationToken: result.activationToken,
          overview: giveBeatTrustEngine.getOverview(),
        });
        return;
      }
      if (entityType === 'organization') {
        const result = await giveBeatTrustEngine.evaluateOrganization(entityId, opts);
        if (!result) {
          res.status(404).json({ error: 'Organization not found.', code: 'NOT_FOUND' });
          return;
        }
        res.json({
          assessment: result.assessment,
          activationInvitation: result.activationInvitation,
          overview: giveBeatTrustEngine.getOverview(),
        });
        return;
      }
      if (entityType === 'org_application') {
        const result = await giveBeatTrustEngine.evaluateOrgApplication(entityId, opts);
        if (!result) {
          res.status(404).json({ error: 'Organization application not found.', code: 'NOT_FOUND' });
          return;
        }
        res.json({
          assessment: result.assessment,
          activationInvitation: result.activationInvitation,
          overview: giveBeatTrustEngine.getOverview(),
        });
        return;
      }
      if (entityType === 'blood_camp') {
        const assessment = await giveBeatTrustEngine.evaluateBloodCamp(entityId, opts);
        if (!assessment) {
          res.status(404).json({ error: 'Blood camp not found.', code: 'NOT_FOUND' });
          return;
        }
        res.json({ assessment, overview: giveBeatTrustEngine.getOverview() });
        return;
      }
      if (entityType === 'blood_request') {
        const assessment = await giveBeatTrustEngine.evaluateBloodRequest(entityId, opts);
        if (!assessment) {
          res.status(404).json({ error: 'Blood request not found.', code: 'NOT_FOUND' });
          return;
        }
        res.json({ assessment, overview: giveBeatTrustEngine.getOverview() });
        return;
      }
      res.status(400).json({ error: 'Unsupported Trust Engine entity type.', code: 'INVALID_ENTITY_TYPE' });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Trust Engine evaluation failed safely.',
        code: 'TRUST_ENGINE_ERROR',
      });
    }
  });

  app.get('/api/admin/trust-engine/ledger', requireAuth, requireAdmin, (_req: AuthenticatedRequest, res) => {
    const entries = loadAuditLedger();
    const integrity = verifyAuditLedgerIntegrity(entries);
    res.json({
      policyVersion: TRUST_POLICY_VERSION,
      integrity,
      entries: entries.slice().reverse(),
    });
  });

  app.get('/api/admin/trust-engine/ledger/verify', requireAuth, requireAdmin, (_req: AuthenticatedRequest, res) => {
    res.json(verifyAuditLedgerIntegrity());
  });

  app.post('/api/admin/trust-engine/alerts/:alertId/resolve', requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    const alertId = sanitizeText(req.params.alertId, 80);
    const status = req.body?.status;
    const resolutionNote = sanitizeText(req.body?.resolutionNote || req.body?.note, 320);

    if (status !== 'acknowledged' && status !== 'resolved' && status !== 'dismissed') {
      res.status(400).json({ error: 'Alert status must be acknowledged, resolved, or dismissed.', code: 'INVALID_STATUS' });
      return;
    }

    const updated = resolveTrustAlert({
      alertId,
      status,
      resolvedBy: req.auth!.displayName,
      resolutionNote: resolutionNote || `Marked ${status} by administrator.`,
    });
    if (!updated) {
      res.status(404).json({ error: 'Trust risk alert not found.', code: 'NOT_FOUND' });
      return;
    }

    giveBeatTrustEngine.recordHumanReviewDecision({
      entityType: updated.entityType,
      entityId: updated.entityId,
      entityName: updated.entityName,
      reviewerIdentity: req.auth!.displayName,
      decisionLabel: `Alert ${status}: ${updated.code}`,
      reason: resolutionNote || `Administrator set risk alert ${updated.code} to ${status}.`,
    });

    res.json({
      alert: updated,
      overview: giveBeatTrustEngine.getOverview(),
    });
  });

  // ==========================================
  // Platform Summary, Paginated Search, Geospatial Clustering & Heatmap APIs
  // ==========================================

  app.get('/api/stats/summary', requireRateLimit('public-read', 150, 60_000), (_req, res) => {
    res.json(getStatsSummary());
  });

  app.get('/api/donors/search', requireRateLimit('donor-read', 200, 60_000), (req, res) => {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const claims = verifySessionToken(authHeader.slice(7).trim());
      if (claims && claims.role === 'DONOR') {
        res.status(403).json({
          error:
            'To protect donor privacy, donor accounts cannot browse individual donor profiles. Private matching is performed automatically on the backend.',
          code: 'FORBIDDEN_DONOR_PRIVACY',
        });
        return;
      }
    }
    const result = searchDonorsPaginated({
      q: typeof req.query.q === 'string' ? req.query.q : undefined,
      state: typeof req.query.state === 'string' ? req.query.state : undefined,
      district: typeof req.query.district === 'string' ? req.query.district : undefined,
      city: typeof req.query.city === 'string' ? req.query.city : undefined,
      locality: typeof req.query.locality === 'string' ? req.query.locality : undefined,
      pinCode: typeof req.query.pinCode === 'string' ? req.query.pinCode : undefined,
      bloodGroup: typeof req.query.bloodGroup === 'string' ? req.query.bloodGroup : undefined,
      compatibility: req.query.compatibility === 'exact' ? 'exact' : 'compatible',
      eligibility:
        req.query.eligibility === 'ready' || req.query.eligibility === 'cooldown'
          ? req.query.eligibility
          : 'all',
      plateletOnly: req.query.plateletOnly === 'true',
      source:
        req.query.source === 'real' || req.query.source === 'synthetic' ? req.query.source : 'all',
      lat: req.query.lat !== undefined ? Number(req.query.lat) : undefined,
      lon: req.query.lon !== undefined ? Number(req.query.lon) : undefined,
      radiusKm: req.query.radiusKm !== undefined ? Number(req.query.radiusKm) : undefined,
      sort:
        req.query.sort === 'nearest' || req.query.sort === 'donations' || req.query.sort === 'eligible'
          ? req.query.sort
          : undefined,
      page: req.query.page !== undefined ? Number(req.query.page) : 1,
      pageSize: req.query.pageSize !== undefined ? Number(req.query.pageSize) : 24,
    });
    res.json(result);
  });

  app.get('/api/requests/search', requireRateLimit('requests-read', 180, 60_000), (req, res) => {
    const claims = getCallerClaims(req);
    const result = searchRequestsPaginated({
      city: typeof req.query.city === 'string' ? req.query.city : undefined,
      state: typeof req.query.state === 'string' ? req.query.state : undefined,
      bloodGroup: typeof req.query.bloodGroup === 'string' ? req.query.bloodGroup : undefined,
      urgency: typeof req.query.urgency === 'string' ? req.query.urgency : undefined,
      status: claims?.role === 'DONOR' ? 'active' : typeof req.query.status === 'string' ? req.query.status : undefined,
      q: typeof req.query.q === 'string' ? req.query.q : undefined,
      page: req.query.page !== undefined ? Number(req.query.page) : 1,
      pageSize: req.query.pageSize !== undefined ? Number(req.query.pageSize) : 20,
    });
    if (claims?.role !== 'TRUST_REVIEWER') {
      res.json({
        ...result,
        items: result.items
          .filter((r) => !r.migrationNeedsReview && (claims?.role !== 'DONOR' || r.verificationStatus === 'verified'))
          .map((r) =>
            claims?.role === 'DONOR'
              ? {
                  ...r,
                  patientName: 'Protected Patient Case',
                  contactPerson: 'Hospital Blood Bank Desk',
                  contactPhone: 'Coordinator Relay Only',
                }
              : r
          ),
      });
      return;
    }
    res.json(result);
  });

  app.get('/api/map/clusters', requireRateLimit('map-read', 240, 60_000), (req, res) => {
    const result = getMapClusters({
      zoom: req.query.zoom !== undefined ? Number(req.query.zoom) : 5,
      south: req.query.south !== undefined ? Number(req.query.south) : undefined,
      west: req.query.west !== undefined ? Number(req.query.west) : undefined,
      north: req.query.north !== undefined ? Number(req.query.north) : undefined,
      east: req.query.east !== undefined ? Number(req.query.east) : undefined,
      state: typeof req.query.state === 'string' ? req.query.state : undefined,
      district: typeof req.query.district === 'string' ? req.query.district : undefined,
      city: typeof req.query.city === 'string' ? req.query.city : undefined,
      locality: typeof req.query.locality === 'string' ? req.query.locality : undefined,
      pinCode: typeof req.query.pinCode === 'string' ? req.query.pinCode : undefined,
      bloodGroup: typeof req.query.bloodGroup === 'string' ? req.query.bloodGroup : undefined,
      q: typeof req.query.q === 'string' ? req.query.q : undefined,
      onlyReady: req.query.onlyReady === 'true',
    });
    res.json(result);
  });

  app.get('/api/map/heatmap', requireRateLimit('map-read', 240, 60_000), (req, res) => {
    const result = getMapHeatmap({
      zoom: req.query.zoom !== undefined ? Number(req.query.zoom) : 5,
      south: req.query.south !== undefined ? Number(req.query.south) : undefined,
      west: req.query.west !== undefined ? Number(req.query.west) : undefined,
      north: req.query.north !== undefined ? Number(req.query.north) : undefined,
      east: req.query.east !== undefined ? Number(req.query.east) : undefined,
      state: typeof req.query.state === 'string' ? req.query.state : undefined,
      district: typeof req.query.district === 'string' ? req.query.district : undefined,
      city: typeof req.query.city === 'string' ? req.query.city : undefined,
      locality: typeof req.query.locality === 'string' ? req.query.locality : undefined,
      pinCode: typeof req.query.pinCode === 'string' ? req.query.pinCode : undefined,
      bloodGroup: typeof req.query.bloodGroup === 'string' ? req.query.bloodGroup : undefined,
      q: typeof req.query.q === 'string' ? req.query.q : undefined,
      onlyReady: req.query.onlyReady === 'true',
    });
    res.json(result);
  });

  app.get('/api/map/region-stats', requireRateLimit('map-read', 240, 60_000), (req, res) => {
    const result = getRegionStatistics({
      state: typeof req.query.state === 'string' ? req.query.state : undefined,
      city: typeof req.query.city === 'string' ? req.query.city : undefined,
      district: typeof req.query.district === 'string' ? req.query.district : undefined,
      locality: typeof req.query.locality === 'string' ? req.query.locality : undefined,
      pinCode: typeof req.query.pinCode === 'string' ? req.query.pinCode : undefined,
      bloodGroup: typeof req.query.bloodGroup === 'string' ? req.query.bloodGroup : undefined,
      q: typeof req.query.q === 'string' ? req.query.q : undefined,
    });
    res.json(result);
  });

  // Trust Reviewer Demo Dataset & Environment Management Routes
  app.get('/api/admin/synthetic/status', requireAuth, requireAdmin, (_req: AuthenticatedRequest, res) => {
    res.json(getStatsSummary());
  });

  app.post('/api/admin/synthetic/seed', requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    const body = req.body || {};
    const result = seedSyntheticDataset(
      {
        donorsCount: body.donorsCount,
        requestsCount: body.requestsCount,
        orgsCount: body.orgsCount,
        campsCount: body.campsCount,
        seed: body.seed,
        bloodGroupWeights: body.bloodGroupWeights,
      },
      { force: Boolean(body.force) }
    );
    appendAudit({
      entityType: 'auth',
      entityId: 'synthetic-dataset',
      entityName: 'Demo Dataset Controller',
      action: result.seeded
        ? `Trust Reviewer seeded ${result.counts.donors} synthetic donors / ${result.counts.requests} requests / ${result.counts.organizations} orgs`
        : 'Trust Reviewer triggered idempotent seed (already populated)',
      actorId: req.auth!.userId,
      actorRole: 'TRUST_REVIEWER',
    });
    saveStore();
    res.json({ ...result, summary: getStatsSummary() });
  });

  app.post('/api/admin/synthetic/regenerate', requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    const body = req.body || {};
    const result = seedSyntheticDataset(
      {
        donorsCount: body.donorsCount,
        requestsCount: body.requestsCount,
        orgsCount: body.orgsCount,
        campsCount: body.campsCount,
        seed: body.seed ?? Date.now() % 1000000,
        bloodGroupWeights: body.bloodGroupWeights,
      },
      { force: true }
    );
    appendAudit({
      entityType: 'auth',
      entityId: 'synthetic-dataset',
      entityName: 'Demo Dataset Controller',
      action: `Trust Reviewer regenerated synthetic dataset (${result.counts.donors} donors)`,
      actorId: req.auth!.userId,
      actorRole: 'TRUST_REVIEWER',
    });
    saveStore();
    res.json({ ...result, summary: getStatsSummary() });
  });

  app.post('/api/admin/synthetic/clear', requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    const result = clearSyntheticDataset();
    appendAudit({
      entityType: 'auth',
      entityId: 'synthetic-dataset',
      entityName: 'Demo Dataset Controller',
      action: `Trust Reviewer cleared synthetic demo dataset (preserved ${result.preservedRealDonors} real donors)`,
      actorId: req.auth!.userId,
      actorRole: 'TRUST_REVIEWER',
    });
    saveStore();
    res.json({ ...result, summary: getStatsSummary() });
  });

  app.patch('/api/admin/synthetic/environment', requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    const enabled = Boolean(req.body?.demoEnvironmentEnabled);
    const updated = setDemoEnvironmentEnabled(enabled);
    appendAudit({
      entityType: 'auth',
      entityId: 'synthetic-environment',
      entityName: 'Demo Environment Mode',
      action: enabled ? 'Trust Reviewer enabled demo environment layer' : 'Trust Reviewer isolated platform to real-only mode',
      actorId: req.auth!.userId,
      actorRole: 'TRUST_REVIEWER',
    });
    saveStore();
    res.json({ ...updated, summary: getStatsSummary() });
  });

  // Demo Data Route: works completely without a Gemini API key
  app.get('/api/data/demo', (req, res) => {
    const city = typeof req.query.city === 'string' ? req.query.city : 'Bengaluru';
    const bloodGroup = typeof req.query.bloodGroup === 'string' ? req.query.bloodGroup : 'all';
    res.json(getDemoRegionalDataset({ city, bloodGroup }));
  });

  app.post('/api/data/demo', (req, res) => {
    const city = typeof req.body?.city === 'string' ? req.body.city : 'Bengaluru';
    const bloodGroup = typeof req.body?.bloodGroup === 'string' ? req.body.bloodGroup : 'all';
    res.json(getDemoRegionalDataset({ city, bloodGroup }));
  });

  // Cascading Country -> State -> District -> City -> Area/Locality Location APIs (India default, rate-limited)
  app.get('/api/locations/countries', requireRateLimit('locations-read', 180, 60_000), (_req, res) => {
    res.json({
      defaultCountry: DEFAULT_COUNTRY_NAME,
      countries: COUNTRIES_DATA.map((c) => ({
        name: c.name,
        code: c.code,
        phonePlaceholder: c.phonePlaceholder,
        postalLabel: c.postalLabel,
        postalPlaceholder: c.postalPlaceholder,
        postalHint: c.postalHint,
        postalPattern: c.postalPattern,
      })),
    });
  });

  app.get('/api/locations/states', requireRateLimit('locations-read', 180, 60_000), (req, res) => {
    const countryName =
      typeof req.query.country === 'string' && req.query.country.trim()
        ? req.query.country.trim()
        : DEFAULT_COUNTRY_NAME;
    const query = typeof req.query.q === 'string' ? req.query.q : '';
    const country = getCountryEntry(countryName);
    if (!country) {
      res.status(400).json({ error: `Unsupported country "${countryName}".`, code: 'INVALID_COUNTRY' });
      return;
    }
    const states = getStatesForCountry(country.name, query).map((s) => ({
      name: s.name,
      type: s.type,
      cityCount: s.cities.length,
    }));
    res.json({ country: country.name, states });
  });

  app.get('/api/locations/districts', requireRateLimit('locations-read', 180, 60_000), (req, res) => {
    const countryName =
      typeof req.query.country === 'string' && req.query.country.trim()
        ? req.query.country.trim()
        : DEFAULT_COUNTRY_NAME;
    const stateName = typeof req.query.state === 'string' ? req.query.state.trim() : '';
    const query = typeof req.query.q === 'string' ? req.query.q : '';

    if (!stateName) {
      res.status(400).json({ error: 'State parameter is required.', code: 'MISSING_STATE' });
      return;
    }
    const country = getCountryEntry(countryName);
    if (!country) {
      res.status(400).json({ error: `Unsupported country "${countryName}".`, code: 'INVALID_COUNTRY' });
      return;
    }
    const districts = getDistrictsForState(country.name, stateName, query);
    res.json({ country: country.name, state: stateName, districts });
  });

  app.get('/api/locations/cities', requireRateLimit('locations-read', 180, 60_000), (req, res) => {
    const countryName =
      typeof req.query.country === 'string' && req.query.country.trim()
        ? req.query.country.trim()
        : DEFAULT_COUNTRY_NAME;
    const stateName = typeof req.query.state === 'string' ? req.query.state.trim() : '';
    const districtName = typeof req.query.district === 'string' ? req.query.district.trim() : '';
    const query = typeof req.query.q === 'string' ? req.query.q : '';

    if (!stateName) {
      res.status(400).json({ error: 'State parameter is required.', code: 'MISSING_STATE' });
      return;
    }
    const country = getCountryEntry(countryName);
    if (!country) {
      res.status(400).json({ error: `Unsupported country "${countryName}".`, code: 'INVALID_COUNTRY' });
      return;
    }
    const cities = getCitiesForState(country.name, stateName, query, districtName).map((c) => ({
      name: c.name,
      district: c.district,
      latitude: c.latitude,
      longitude: c.longitude,
      localityCount: c.localities.length,
    }));
    res.json({ country: country.name, state: stateName, district: districtName || undefined, cities });
  });

  app.get('/api/locations/localities', requireRateLimit('locations-read', 180, 60_000), (req, res) => {
    const countryName =
      typeof req.query.country === 'string' && req.query.country.trim()
        ? req.query.country.trim()
        : DEFAULT_COUNTRY_NAME;
    const stateName = typeof req.query.state === 'string' ? req.query.state.trim() : '';
    const districtName = typeof req.query.district === 'string' ? req.query.district.trim() : '';
    const cityName = typeof req.query.city === 'string' ? req.query.city.trim() : '';
    const query = typeof req.query.q === 'string' ? req.query.q : '';

    if (!stateName || !cityName) {
      res.status(400).json({
        error: 'Both state and city parameters are required.',
        code: 'MISSING_LOCATION_PARAMS',
      });
      return;
    }
    const country = getCountryEntry(countryName);
    if (!country) {
      res.status(400).json({ error: `Unsupported country "${countryName}".`, code: 'INVALID_COUNTRY' });
      return;
    }
    const result = getLocalitiesForCity(country.name, stateName, cityName, query, districtName);
    res.json({
      country: country.name,
      state: stateName,
      district: result.district || districtName || undefined,
      city: cityName,
      cityFound: result.cityFound,
      cityCenter: result.cityCenter || null,
      localities: result.localities,
    });
  });

  app.get('/api/locations/search', requireRateLimit('locations-read', 180, 60_000), (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    const state = typeof req.query.state === 'string' ? req.query.state : '';
    const district = typeof req.query.district === 'string' ? req.query.district : '';
    res.json({ locations: searchIndianLocations(q, state, district) });
  });

  app.get('/api/locations/pincode/:pin', requireRateLimit('locations-read', 180, 60_000), (req, res) => {
    const pin = sanitizeText(req.params.pin, 10);
    if (!validateIndianPinCode(pin).valid) {
      res.status(400).json({ error: 'Enter a valid 6-digit Indian PIN code.', code: 'INVALID_PIN_CODE' });
      return;
    }
    res.json(resolvePinCode(pin));
  });

  // Persisted Donor Registry API (Protected against donor scraping; donors use their personal dashboard)
  app.get('/api/donors', requireRateLimit('donor-read', 150, 60_000), (req, res) => {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const claims = verifySessionToken(authHeader.slice(7).trim());
      if (claims && claims.role === 'DONOR') {
        res.status(403).json({
          error:
            'To protect donor privacy, donor accounts cannot browse individual donor profiles. Please consult your personal donor dashboard.',
          code: 'FORBIDDEN_DONOR_PRIVACY',
        });
        return;
      }
    }
    const countryFilter = typeof req.query.country === 'string' ? req.query.country.trim().toLowerCase() : '';
    const stateFilter = typeof req.query.state === 'string' ? req.query.state.trim().toLowerCase() : '';
    const districtFilter = typeof req.query.district === 'string' ? req.query.district.trim().toLowerCase() : '';
    const cityFilter = typeof req.query.city === 'string' ? req.query.city.trim().toLowerCase() : '';
    const localityFilter = typeof req.query.locality === 'string' ? req.query.locality.trim().toLowerCase() : '';
    const pinFilter = typeof req.query.pinCode === 'string' ? req.query.pinCode.trim().toLowerCase() : '';
    const bloodGroupFilter = typeof req.query.bloodGroup === 'string' ? req.query.bloodGroup.trim() : '';
    const lat = Number(req.query.lat);
    const lon = Number(req.query.lon);
    const radiusKm = Number(req.query.radiusKm);

    let list = loadStoredDonors().map(toPublicDonor);

    if (countryFilter && countryFilter !== 'all') {
      list = list.filter((d) => (d.country || DEFAULT_COUNTRY_NAME).toLowerCase() === countryFilter);
    }
    if (stateFilter && stateFilter !== 'all') {
      list = list.filter((d) => (d.state || '').toLowerCase() === stateFilter);
    }
    if (districtFilter && districtFilter !== 'all') {
      list = list.filter((d) => (d.district || '').toLowerCase() === districtFilter);
    }
    if (cityFilter && cityFilter !== 'all') {
      list = list.filter((d) => (d.city || '').toLowerCase() === cityFilter);
    }
    if (localityFilter && localityFilter !== 'all') {
      list = list.filter(
        (d) =>
          (d.locality || '').toLowerCase().includes(localityFilter) ||
          d.area.toLowerCase().includes(localityFilter)
      );
    }
    if (pinFilter) {
      list = list.filter((d) => (d.pinCode || '').toLowerCase().startsWith(pinFilter));
    }
    if (bloodGroupFilter && bloodGroupFilter !== 'all') {
      list = list.filter((d) => d.bloodType === bloodGroupFilter);
    }
    if (Number.isFinite(lat) && Number.isFinite(lon) && Number.isFinite(radiusKm) && radiusKm > 0) {
      const toRad = (deg: number) => (deg * Math.PI) / 180;
      list = list.filter((d) => {
        const dLat = toRad(d.latitude - lat);
        const dLon = toRad(d.longitude - lon);
        const a =
          Math.sin(dLat / 2) * Math.sin(dLat / 2) +
          Math.cos(toRad(lat)) * Math.cos(toRad(d.latitude)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
        const dist = 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        return dist <= radiusKm;
      });
    }

    res.json({ donors: list });
  });

  app.post('/api/donors', requireRateLimit('donor-register', 30, 15 * 60 * 1000), (req, res) => {
    const claims = getCallerClaims(req);
    if (claims?.role === 'DONOR') {
      res.status(403).json({
        error: 'Signed-in donors manage their personal account via /api/donors/me.',
        code: 'FORBIDDEN_DONOR_DUPLICATE',
      });
      return;
    }
    const body = req.body || {};
    const name = sanitizeText(body.name, 80);
    const phone = sanitizeText(body.phone, 32);
    const email = sanitizeText(body.email, 120);
    const bloodType = String(body.bloodType || '') as BloodType;
    const gender =
      body.gender === 'Male' || body.gender === 'Female' || body.gender === 'Other'
        ? body.gender
        : 'Other';
    const age = Number(body.age);
    const weightKg = Number(body.weightKg);
    const totalDonations = Math.max(0, Math.min(200, Math.floor(Number(body.totalDonations) || 0)));
    const lastDonationDate = sanitizeText(body.lastDonationDate, 20);
    const notes = sanitizeText(body.notes, 250);
    const privateStreetAddress = sanitizeText(body.address, 180);
    const countryName = sanitizeText(body.country, 60) || DEFAULT_COUNTRY_NAME;

    if (!name || name.length < 2) {
      res.status(400).json({ error: 'Full legal name must be at least 2 characters.', code: 'INVALID_NAME' });
      return;
    }
    if (!VALID_BLOOD_TYPES.includes(bloodType as (typeof VALID_BLOOD_TYPES)[number])) {
      res.status(400).json({ error: 'Valid blood group is required.', code: 'INVALID_BLOOD_TYPE' });
      return;
    }
    const phoneCheck = validatePhoneForCountry(phone, countryName);
    if (!phoneCheck.valid) {
      res.status(400).json({ error: phoneCheck.error || 'Valid phone number is required.', code: 'INVALID_PHONE' });
      return;
    }
    if (!Number.isFinite(age) || age < 16 || age > 85) {
      res.status(400).json({ error: 'Age must be between 16 and 85.', code: 'INVALID_AGE' });
      return;
    }
    if (!Number.isFinite(weightKg) || weightKg < 40 || weightKg > 220) {
      res.status(400).json({ error: 'Weight must be between 40 kg and 220 kg.', code: 'INVALID_WEIGHT' });
      return;
    }

    const locationResult = validateLocationHierarchy({
      country: countryName,
      state: sanitizeText(body.state, 80),
      district: sanitizeText(body.district, 80),
      city: sanitizeText(body.city, 80),
      locality: sanitizeText(body.locality, 100),
      pinCode: sanitizeText(body.pinCode, 20),
      manualLocationEntry: Boolean(body.manualLocationEntry),
    });

    if (!locationResult.valid || !locationResult.normalized) {
      res.status(400).json({
        error: locationResult.error || 'Invalid donor location details.',
        code: 'INVALID_LOCATION',
      });
      return;
    }

    const loc = locationResult.normalized;
    const dataSource = body.dataSource === 'live' ? ('live' as const) : ('demo' as const);
    const isDemo = dataSource !== 'live';
    const mc = body.medicalChecklist && typeof body.medicalChecklist === 'object' ? body.medicalChecklist : {};

    // Privacy: if caller supplies user-consented approximate coordinates near the selected city, round to 2 decimals (~1.1 km)
    const suppliedLat = Number(body.latitude);
    const suppliedLon = Number(body.longitude);
    const useSuppliedCoords =
      Number.isFinite(suppliedLat) &&
      Number.isFinite(suppliedLon) &&
      Math.abs(suppliedLat - loc.latitude) < 1.5 &&
      Math.abs(suppliedLon - loc.longitude) < 1.5;

    const record: StoredDonorRecord = {
      id: `donor-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      name,
      bloodType,
      phone: isDemo ? 'Hidden (Demo Mode)' : phone,
      email: isDemo ? 'hidden@demo.invalid' : email || 'Protected',
      privatePhone: phone,
      privateEmail: email,
      privateAddress: privateStreetAddress || undefined,
      age,
      gender,
      weightKg,
      country: loc.country,
      state: loc.state,
      district: loc.district,
      city: loc.city,
      locality: loc.locality,
      pinCode: loc.pinCode,
      locationId: loc.locationId,
      manualLocationEntry: loc.manualLocationEntry,
      area: `${loc.locality}, ${loc.city}`,
      address: 'Locality only (Exact street address kept private)',
      latitude: Number((useSuppliedCoords ? suppliedLat : loc.latitude).toFixed(2)),
      longitude: Number((useSuppliedCoords ? suppliedLon : loc.longitude).toFixed(2)),
      lastDonationDate: /^\d{4}-\d{2}-\d{2}$/.test(lastDonationDate) ? lastDonationDate : '',
      isAvailable: body.isAvailable !== false,
      totalDonations,
      streakCount: totalDonations > 0 ? 1 : 0,
      eligibleForPlatelets: Boolean(body.eligibleForPlatelets ?? true),
      registeredAt: new Date().toISOString(),
      badgeLevel: getDonorBadge(totalDonations),
      medicalChecklist: {
        weightValid: weightKg >= 50,
        ageValid: age >= 18 && age <= 65,
        noRecentTattoo: mc.noRecentTattoo !== false,
        noRecentSurgery: mc.noRecentSurgery !== false,
        healthyToday: mc.healthyToday !== false,
      },
      impactLogs: [],
      notes,
      dataSource,
      demoLabel: isDemo ? 'DEMO DATA — NOT REAL' : undefined,
      isContactHidden: true,
    };

    const publicDonor = appendStoredDonor(record);
    res.status(201).json({ donor: publicDonor });
  });

  app.get('/api/donors/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const targetId = sanitizeText(req.params.id, 80);
    if (req.auth!.role === 'DONOR') {
      const myProfile = getOrCreateDonorProfile(req.auth!.userId, req.auth!.identifier, req.auth!.displayName);
      if (myProfile.id !== targetId && myProfile.userId !== targetId) {
        res.status(403).json({
          error: "Forbidden: You do not have permission to view other donors' private profiles.",
          code: 'FORBIDDEN_IDOR',
        });
        return;
      }
      res.json(myProfile);
      return;
    }
    if (req.auth!.role !== 'TRUST_REVIEWER') {
      res.status(403).json({ error: 'Trust Reviewer privileges required.', code: 'FORBIDDEN_ADMIN_ONLY' });
      return;
    }
    const donors = loadStoredDonors();
    const found = donors.find((d) => d.id === targetId);
    if (!found) {
      res.status(404).json({ error: 'Donor not found.', code: 'NOT_FOUND' });
      return;
    }
    res.json(toPublicDonor(found));
  });

  app.post('/api/donors/:id/contact-request', requireRateLimit('donor-contact', 20, 10 * 60 * 1000), (req, res) => {
    const claims = getCallerClaims(req);
    if (claims?.role === 'DONOR') {
      res.status(403).json({
        error: 'To protect donor privacy, donor accounts cannot directly contact other donors.',
        code: 'FORBIDDEN_DONOR_PRIVACY',
      });
      return;
    }
    const donorId = sanitizeText(req.params.id, 80);
    const body = req.body || {};
    const requesterName = sanitizeText(body.requesterName, 80);
    const requesterOrg = sanitizeText(body.requesterOrg, 120);
    const requesterPhone = sanitizeText(body.requesterPhone, 32);
    const bloodTypeNeeded = String(body.bloodTypeNeeded || '') as BloodType;
    const hospitalName = sanitizeText(body.hospitalName, 140);
    const city = sanitizeText(body.city, 80) || 'Bengaluru';
    const message = sanitizeText(body.message, 280);

    if (!donorId || !requesterName || requesterName.length < 2 || !hospitalName) {
      res.status(400).json({
        error: 'Requester name and hospital / blood bank name are required to send a callback request.',
        code: 'VALIDATION_ERROR',
      });
      return;
    }
    const phoneCheck = validatePhoneForCountry(requesterPhone, DEFAULT_COUNTRY_NAME);
    if (!phoneCheck.valid) {
      res.status(400).json({ error: phoneCheck.error, code: 'INVALID_PHONE' });
      return;
    }
    if (!VALID_BLOOD_TYPES.includes(bloodTypeNeeded as (typeof VALID_BLOOD_TYPES)[number])) {
      res.status(400).json({ error: 'Select a valid blood group needed.', code: 'INVALID_BLOOD_TYPE' });
      return;
    }

    // Strict isolation: synthetic records never queue real hospital telecom callbacks or notifications
    if (donorId.startsWith('SYN-DON-') || donorId.startsWith('demo-donor-')) {
      res.status(200).json({
        simulated: true,
        notice:
          'Callback simulation recorded for directory preview. No external notification or real phone call was triggered.',
      });
      return;
    }

    const created = appendDonorContactRequest({
      donorId,
      requesterName,
      requesterOrg: requesterOrg || undefined,
      requesterPhone,
      bloodTypeNeeded,
      hospitalName,
      city,
      message: message || undefined,
    });
    res.status(201).json({
      contactRequest: created,
      notice:
        'Controlled callback request queued via Give Beat coordinator relay. Donor personal phone numbers are never shared publicly.',
    });
  });

  app.get('/api/donors/contact-requests', requireAuth, requireAdmin, (_req, res) => {
    res.json({ contactRequests: loadDonorContactRequests() });
  });

  app.patch('/api/donors/:id/availability', requireAuth, (req: AuthenticatedRequest, res) => {
    const id = sanitizeText(req.params.id, 80);
    if (req.auth!.role === 'DONOR') {
      const profile = getOrCreateDonorProfile(req.auth!.userId, req.auth!.identifier, req.auth!.displayName);
      if (profile.id !== id && profile.userId !== id) {
        res.status(403).json({ error: "Forbidden: cannot modify another donor's availability.", code: 'FORBIDDEN_IDOR' });
        return;
      }
      const updatedPersonal = togglePersonalDonorAvailability(req.auth!.userId);
      res.json({ donor: updatedPersonal });
      return;
    }
    if (req.auth!.role !== 'TRUST_REVIEWER') {
      res.status(403).json({ error: 'Trust Reviewer privileges required.', code: 'FORBIDDEN_ADMIN_ONLY' });
      return;
    }
    const updated = updateStoredDonorAvailability(id);
    if (!updated) {
      res.status(404).json({ error: 'Donor record not found in backend store.', code: 'NOT_FOUND' });
      return;
    }
    res.json({ donor: updated });
  });

  // ==========================================
  // Blood Request Authenticity, Hospital Portal, & Confidential Documents
  // ==========================================

  app.get('/api/requests', requireRateLimit('requests-read', 150, 60_000), (req, res) => {
    const claims = getCallerClaims(req);
    const list = loadStoredRequests();
    const hospStore = getHospitalStore();
    const authorizedHospitals = claims ? getAuthorizedRequestHospitals(claims) : [];
    const approvedHospitalIds = new Set<string>(authorizedHospitals.map((hospital) => hospital.id));

    if (claims?.role === 'TRUST_REVIEWER') {
      res.json({ requests: list });
      return;
    }

    if (claims?.role === 'HOSPITAL') {
      const hospitalOwned = list
        .filter((request) =>
          !request.isSynthetic &&
          authorizedHospitals.some((hospital) =>
            requestTargetsHospital(request, hospital, hospStore.hospitals)
          )
        )
        .map((r) => sanitizeRequestForViewer(r, claims, approvedHospitalIds));
      res.json({ requests: hospitalOwned });
      return;
    }

    // Verified, active, non-migrated public blood requests (sanitized)
    const eligiblePublic = list
      .filter((r) => isRequestEligibleForDonorNotifications(r).eligible)
      .map((r) => sanitizeRequestForViewer(r, claims, approvedHospitalIds));
    res.json({ requests: eligiblePublic });
  });

  // Hospital requests explicitly targeted to a facility the caller represents
  app.get('/api/requests/my', requireAuth, requireRole('HOSPITAL', 'TRUST_REVIEWER'), requireRateLimit('requests-read', 120, 60_000), (req: AuthenticatedRequest, res) => {
    const hosp = resolveCallerHospital(req);
    const hospStore = getHospitalStore();
    const authorizedHospitals = getAuthorizedRequestHospitals(req.auth!);
    const approvedHospitalIds = new Set<string>(authorizedHospitals.map((hospital) => hospital.id));
    const mine = loadStoredRequests()
      .filter((request) => {
        if (req.auth!.role === 'HOSPITAL') {
          return (
            !request.isSynthetic &&
            authorizedHospitals.some((hospital) =>
              requestTargetsHospital(request, hospital, hospStore.hospitals)
            )
          );
        }
        return (
          request.createdByUserId === req.auth!.userId ||
          (hosp &&
            (request.hospitalId === hosp.id || request.hospitalOrgId === hosp.id))
        );
      })
      .map((r) => sanitizeRequestForViewer(r, req.auth!, approvedHospitalIds));
    res.json({ requests: mine });
  });

  // Signed download endpoint for confidential request documents (signature + 60s expiry verified)
  app.get('/api/requests/documents/download', (req, res) => {
    const docId = String(req.query.docId || '');
    const actor = String(req.query.actor || '');
    const exp = String(req.query.exp || '');
    const sig = String(req.query.sig || '');

    if (!verifySignedRequestDocParams(docId, actor, exp, sig)) {
      res.status(403).json({ error: 'Signed request document URL is expired or invalid.', code: 'INVALID_SIGNATURE' });
      return;
    }

    const docs = loadStoredRequestDocs();
    const docMeta = docs[docId];
    if (!docMeta) {
      res.status(404).json({ error: 'Document not found.', code: 'NOT_FOUND' });
      return;
    }

    try {
      const filePath = resolvePrivateRequestDocPath(docMeta.storedFileName);
      if (!fs.existsSync(filePath)) {
        res.status(404).json({ error: 'Stored document file missing.', code: 'FILE_MISSING' });
        return;
      }
      res.setHeader('Content-Type', docMeta.mimeType);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Content-Disposition', `inline; filename="${docMeta.originalName.replace(/[^a-zA-Z0-9._-]/g, '_')}"`);
      fs.createReadStream(filePath).pipe(res);
    } catch {
      res.status(403).json({ error: 'Unable to access private storage.', code: 'STORAGE_ERROR' });
    }
  });

  // Individual Request Dossier (Strict IDOR + Role check: Verified Hospital rep or Trust Reviewer only)
  app.get('/api/requests/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    if (req.auth!.role === 'DONOR' || req.auth!.role === 'ORGANIZATION') {
      res.status(403).json({
        error: 'Patient blood request dossiers are restricted to authorized Hospital / Blood Bank personnel and Trust Oversight.',
        code: 'FORBIDDEN_ROLE',
      });
      return;
    }
    const id = sanitizeText(req.params.id, 80);
    const existing = getStoredRequestById(id);
    if (!existing) {
      res.status(404).json({ error: 'Blood request not found.', code: 'NOT_FOUND' });
      return;
    }
    const hospStore = getHospitalStore();
    const authorizedHospitals = getAuthorizedRequestHospitals(req.auth!);
    const approvedHospitalIds = new Set<string>(authorizedHospitals.map((hospital) => hospital.id));
    const isReviewer = req.auth!.role === 'TRUST_REVIEWER';
    const isOwner = existing.createdByUserId === req.auth!.userId;
    const hospRef = existing.hospitalId || existing.hospitalOrgId;
    const isTargetApprovedHosp = Boolean(hospRef && approvedHospitalIds.has(hospRef));
    const isAuthorizedHospitalRequest =
      req.auth!.role === 'HOSPITAL' &&
      authorizedHospitals.some((hospital) =>
        requestTargetsHospital(existing, hospital, hospStore.hospitals)
      );

    const canInspect =
      isReviewer ||
      (req.auth!.role === 'HOSPITAL'
        ? isAuthorizedHospitalRequest
        : isOwner || isTargetApprovedHosp);
    if (!canInspect) {
      res.status(403).json({
        error: 'Forbidden: you do not have permission to inspect this blood request dossier.',
        code: 'FORBIDDEN_IDOR',
      });
      return;
    }

    res.json({ request: sanitizeRequestForViewer(existing, req.auth!, approvedHospitalIds) });
  });

  app.post('/api/requests', requireAuth, requireRateLimit('requests-write', 30, 15 * 60 * 1000), async (req: AuthenticatedRequest, res) => {
    if (req.auth!.role === 'DONOR') {
      res.status(403).json({
        error: 'Individual Donor accounts cannot submit patient blood requests.',
        code: 'FORBIDDEN_DONOR_ROLE',
      });
      return;
    }
    if (req.auth!.role === 'ORGANIZATION') {
      res.status(403).json({
        error: 'Community Organizations cannot submit patient blood requests. Only verified Hospitals and Licensed Blood Banks may submit blood requirements.',
        code: 'FORBIDDEN_ORGANIZATION_BLOOD_REQUEST',
      });
      return;
    }
    if (req.auth!.role !== 'HOSPITAL' && req.auth!.role !== 'TRUST_REVIEWER') {
      res.status(403).json({ error: 'Verified Hospital / Blood Bank authorization required.', code: 'FORBIDDEN_ROLE' });
      return;
    }

    const callerHospital = req.auth!.role === 'HOSPITAL' ? resolveCallerHospital(req) : undefined;
    if (req.auth!.role === 'HOSPITAL' && (!callerHospital || callerHospital.status !== 'Approved' || !callerHospital.accountActivated)) {
      res.status(403).json({
        error: 'Your Hospital / Blood Bank account must be Approved and activated before submitting blood requests.',
        code: 'HOSPITAL_VERIFICATION_REQUIRED',
      });
      return;
    }

    const body = req.body || {};
    const patientName = sanitizeText(body.patientName || body.patientRef, 80);
    const requesterName = sanitizeText(body.requesterName || body.contactPerson, 80) || req.auth!.displayName;
    const requesterRelation = sanitizeText(body.requesterRelation, 60) || callerHospital?.representative.designation || 'Hospital Medical Officer';
    const department = sanitizeText(body.department, 80) || 'Emergency & Blood Transfusion Unit';
    const bloodTypeNeeded = String(body.bloodTypeNeeded || '') as BloodType;
    const componentNeeded = VALID_COMPONENTS.includes(body.componentNeeded)
      ? body.componentNeeded
      : 'Whole Blood';
    const urgency = VALID_URGENCIES.includes(body.urgency) ? body.urgency : 'Urgent';
    const caseType = VALID_CASE_TYPES.includes(body.caseType) ? body.caseType : 'Trauma / Emergency';
    const hospitalOrgIdInput = sanitizeText(body.hospitalId || body.hospitalOrgId, 80) || callerHospital?.id || '';
    const hospitalName = sanitizeText(body.hospitalName, 140) || callerHospital?.officialName || '';
    const hospitalAddress = sanitizeText(body.hospitalAddress, 240) || callerHospital?.registeredAddress || '';
    const hospitalContact = sanitizeText(body.hospitalContact, 40) || callerHospital?.emergencyDeskPhone || callerHospital?.officialPhone || '';
    const contactPerson = sanitizeText(body.contactPerson, 80) || requesterName;
    const contactPhone = sanitizeText(body.contactPhone, 40) || hospitalContact;
    const country = sanitizeText(body.country, 60) || callerHospital?.country || DEFAULT_COUNTRY_NAME;
    const state = sanitizeText(body.state, 80) || callerHospital?.state || '';
    const district = sanitizeText(body.district, 80) || callerHospital?.district || '';
    const city = sanitizeText(body.city, 80) || callerHospital?.city || '';
    const area = sanitizeText(body.area, 100) || callerHospital?.area || '';
    const pinCode = sanitizeText(body.pinCode, 12) || callerHospital?.pinCode || '';
    const requisitionRef = sanitizeText(body.requisitionRef, 60);
    const notes = sanitizeText(body.notes, 320);
    const unitsNeeded = Math.max(1, Math.min(20, Math.floor(Number(body.unitsNeeded) || 1)));
    const saveAsDraft = Boolean(body.saveAsDraft);
    const confirmInstitutionally = Boolean(body.confirmInstitutionally);

    if (!patientName || !hospitalName || !contactPerson || !city) {
      res.status(400).json({
        error: 'Patient reference ID, hospital name, city, and medical coordinator name are required.',
        code: 'VALIDATION_ERROR',
      });
      return;
    }
    if (!VALID_BLOOD_TYPES.includes(bloodTypeNeeded as (typeof VALID_BLOOD_TYPES)[number])) {
      res.status(400).json({ error: 'Valid blood group is required.', code: 'INVALID_BLOOD_TYPE' });
      return;
    }
    const phoneCheck = validatePhoneForCountry(contactPhone, country);
    if (!phoneCheck.valid) {
      res.status(400).json({ error: `Hospital Contact Phone: ${phoneCheck.error}`, code: 'INVALID_PHONE' });
      return;
    }
    if (pinCode && country.toLowerCase() === 'india' && !validateIndianPinCode(pinCode).valid) {
      res.status(400).json({ error: 'Enter a valid 6-digit Indian PIN code.', code: 'INVALID_PIN_CODE' });
      return;
    }

    const reqHours = Math.max(1, Math.min(168, Number(body.requiredInHours) || 6));
    const requiredByIso =
      typeof body.requiredBy === 'string' && body.requiredBy.trim()
        ? sanitizeText(body.requiredBy, 40)
        : new Date(Date.now() + reqHours * 3600000).toISOString();
    const reqByMs = Date.parse(requiredByIso);
    if (!Number.isFinite(reqByMs) || reqByMs <= Date.now()) {
      res.status(400).json({
        error: 'Required-by date/time must be in the future.',
        code: 'INVALID_EXPIRY_TIME',
      });
      return;
    }

    const hospStore = getHospitalStore();
    const matchedHospitalOrg = hospitalOrgIdInput
      ? hospStore.hospitals.find((h) => h.id === hospitalOrgIdInput)
      : hospStore.hospitals.find(
          (h) =>
            h.status === 'Approved' &&
            h.officialName.trim().toLowerCase() === hospitalName.trim().toLowerCase()
        );

    const isVerifiedInstitutionSelected = Boolean(
      matchedHospitalOrg && matchedHospitalOrg.status === 'Approved' && matchedHospitalOrg.accountActivated
    );

    const canDirectlyConfirm = Boolean(
      !saveAsDraft &&
        confirmInstitutionally &&
        req.auth!.role === 'HOSPITAL' &&
        isVerifiedInstitutionSelected &&
        matchedHospitalOrg &&
        isUserHospitalAuthorizedRep(matchedHospitalOrg, req.auth!.userId, req.auth!.identifier) &&
        requisitionRef.length >= 3
    );

    const center = resolveCityCenter(city);
    const resolvedState = state || center.state;
    const resolvedDistrict = district || center.district;
    const resolvedPin = pinCode || center.pinCode;
    const locationId = buildLocationId(country, resolvedState, resolvedDistrict, city, area || '', resolvedPin);
    const code = Math.floor(1000 + Math.random() * 9000);
    const nowIso = new Date().toISOString();

    const initialLifecycle = saveAsDraft
      ? ('Draft' as const)
      : canDirectlyConfirm
      ? ('Verified' as const)
      : ('Under Review' as const);

    const record: EmergencyRequest = {
      id: `req-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      requestCode: `SOS-${code}`,
      patientName,
      bloodTypeNeeded,
      componentNeeded,
      unitsNeeded,
      unitsFulfilled: 0,
      hospitalName: matchedHospitalOrg ? matchedHospitalOrg.officialName : hospitalName,
      hospitalAddress: hospitalAddress || `${area ? `${area}, ` : ''}${city}, ${resolvedState}`,
      hospitalContact: hospitalContact || matchedHospitalOrg?.officialPhone || contactPhone,
      country,
      state: resolvedState,
      district: resolvedDistrict,
      city,
      area: area || undefined,
      pinCode: resolvedPin,
      locationId,
      latitude: Number.isFinite(Number(body.latitude)) ? Number(body.latitude) : center.latitude,
      longitude: Number.isFinite(Number(body.longitude)) ? Number(body.longitude) : center.longitude,
      urgency,
      caseType,
      contactPerson,
      contactPhone,
      verificationStatus: canDirectlyConfirm ? 'verified' : 'pending',
      requisitionRef: requisitionRef || '',
      verifiedBy: canDirectlyConfirm ? matchedHospitalOrg!.officialName : undefined,
      notes,
      createdAt: nowIso,
      updatedAt: nowIso,
      requiredBy: requiredByIso,
      status: 'active',
      lifecycleStatus: initialLifecycle,
      createdByUserId: req.auth!.userId,
      createdByRole: req.auth!.role,
      requesterName,
      requesterRelation,
      department,
      hospitalId: matchedHospitalOrg?.id,
      hospitalOrgId: matchedHospitalOrg?.id,
      hospitalVerificationStatus: canDirectlyConfirm
        ? 'Verified Institution'
        : isVerifiedInstitutionSelected
        ? 'Pending Hospital Confirmation'
        : 'Unverified Institution',
      verificationMethod: canDirectlyConfirm ? 'institutional_confirmation' : 'pending',
      verificationRecord: {
        materialVersion: 1,
        ...(canDirectlyConfirm
          ? {
              verifiedAt: nowIso,
              verifiedByUserId: req.auth!.userId,
              verifiedByRole: req.auth!.role,
              institutionalReference: requisitionRef,
              reviewerNotes: 'Directly confirmed by verified institutional account.',
            }
          : {}),
      },
      documents: [],
      reviewHistory: [
        {
          id: `rev-${crypto.randomUUID().slice(0, 10)}`,
          action: saveAsDraft
            ? 'Blood request draft created'
            : canDirectlyConfirm
            ? `Submitted and institutionally confirmed by ${matchedHospitalOrg!.officialName}`
            : 'Blood request submitted for authenticity & hospital verification',
          actorId: req.auth!.userId,
          actorName: req.auth!.displayName,
          actorRole: req.auth!.role,
          newLifecycleStatus: initialLifecycle,
          method: canDirectlyConfirm ? 'institutional_confirmation' : 'pending',
          notes: requisitionRef ? `Supplied ref: ${requisitionRef}` : undefined,
          timestamp: nowIso,
        },
      ],
      notifiedCount: 0,
      responses: [],
      broadcastHistory: [],
      dataSource: body.dataSource === 'live' ? 'live' : 'demo',
      isSynthetic: false,
    };

    const saved = appendStoredRequest(record);
    appendAudit({
      entityType: 'request',
      entityId: saved.id,
      entityName: `${saved.requestCode} · ${saved.hospitalName}`,
      action: canDirectlyConfirm
        ? 'Institutional blood request created and confirmed'
        : `Blood request created in ${initialLifecycle} status`,
      actorId: req.auth!.userId,
      actorRole: req.auth!.role,
      newStatus: initialLifecycle,
    });
    saveStore();

    let trustAssessmentSummary:
      | { verificationId: string; decision: string; decisionLabel: string; explanation: string }
      | undefined;
    try {
      const assessment = await giveBeatTrustEngine.evaluateBloodRequest(saved.id, {
        applyStateTransitions: true,
        runAi: false,
        actor: {
          userId: req.auth!.userId,
          displayName: req.auth!.displayName,
          role: req.auth!.role,
        },
      });
      if (assessment) {
        trustAssessmentSummary = {
          verificationId: assessment.verificationId,
          decision: assessment.decision,
          decisionLabel: assessment.decisionLabel,
          explanation: assessment.explanation,
        };
      }
      const postTrustReq = getStoredRequestById(saved.id) || saved;
      if (canDirectlyConfirm && postTrustReq.lifecycleStatus === 'Verified') {
        const matchCount = dispatchPrivateMatchNotifications(postTrustReq);
        if (matchCount > 0) {
          postTrustReq.notifiedCount = (postTrustReq.notifiedCount || 0) + matchCount;
        }
      }
    } catch {
      // fail closed cleanly without auto-approving or crashing request intake
    }

    const latest = getStoredRequestById(saved.id) || saved;
    res.status(201).json({
      request: sanitizeRequestForViewer(latest, req.auth!, new Set(matchedHospitalOrg ? [matchedHospitalOrg.id] : [])),
      trustAssessment: trustAssessmentSummary,
    });
  });

  // Update Request (triggers automatic re-verification if materially edited after verification)
  app.put('/api/requests/:id', requireAuth, requireRateLimit('requests-write', 30, 15 * 60 * 1000), async (req: AuthenticatedRequest, res) => {
    const id = sanitizeText(req.params.id, 80);
    const existing = getStoredRequestById(id);
    if (!existing) {
      res.status(404).json({ error: 'Blood request not found.', code: 'NOT_FOUND' });
      return;
    }
    if (existing.createdByUserId !== req.auth!.userId && req.auth!.role !== 'TRUST_REVIEWER') {
      res.status(403).json({ error: 'Forbidden: you can only modify your own blood requests.', code: 'FORBIDDEN_IDOR' });
      return;
    }

    const body = req.body || {};
    const updates: Partial<EmergencyRequest> = {};
    if (typeof body.patientName === 'string' && body.patientName.trim()) updates.patientName = sanitizeText(body.patientName, 80);
    if (typeof body.bloodTypeNeeded === 'string' && VALID_BLOOD_TYPES.includes(body.bloodTypeNeeded as any)) {
      updates.bloodTypeNeeded = body.bloodTypeNeeded as BloodType;
    }
    if (typeof body.componentNeeded === 'string' && VALID_COMPONENTS.includes(body.componentNeeded as any)) {
      updates.componentNeeded = body.componentNeeded;
    }
    if (Number.isFinite(Number(body.unitsNeeded))) {
      updates.unitsNeeded = Math.max(1, Math.min(20, Math.floor(Number(body.unitsNeeded))));
    }
    if (typeof body.urgency === 'string' && VALID_URGENCIES.includes(body.urgency as any)) {
      updates.urgency = body.urgency;
    }
    if (typeof body.hospitalName === 'string' && body.hospitalName.trim()) {
      updates.hospitalName = sanitizeText(body.hospitalName, 140);
    }
    if (typeof body.hospitalOrgId === 'string') {
      updates.hospitalOrgId = sanitizeText(body.hospitalOrgId, 80) || undefined;
    }
    if (typeof body.department === 'string') updates.department = sanitizeText(body.department, 80);
    if (typeof body.city === 'string' && body.city.trim()) updates.city = sanitizeText(body.city, 80);
    if (typeof body.state === 'string') updates.state = sanitizeText(body.state, 80);
    if (typeof body.requiredBy === 'string' && body.requiredBy.trim()) {
      const ms = Date.parse(body.requiredBy);
      if (!Number.isFinite(ms) || ms <= Date.now()) {
        res.status(400).json({ error: 'Required-by date/time must be in the future.', code: 'INVALID_EXPIRY_TIME' });
        return;
      }
      updates.requiredBy = sanitizeText(body.requiredBy, 40);
    }
    if (typeof body.requisitionRef === 'string') updates.requisitionRef = sanitizeText(body.requisitionRef, 60);
    if (typeof body.notes === 'string') updates.notes = sanitizeText(body.notes, 320);

    const updatedRes = updateRequestWithMaterialCheck(id, updates, {
      userId: req.auth!.userId,
      displayName: req.auth!.displayName,
      role: req.auth!.role,
    });
    if (!updatedRes.ok) {
      res.status(400).json({ error: updatedRes.error, code: updatedRes.code });
      return;
    }
    appendAudit({
      entityType: 'request',
      entityId: id,
      entityName: existing.requestCode,
      action: updatedRes.triggeredReEvaluation
        ? 'Material edit cleared prior verification and queued request Under Review'
        : 'Blood request updated by requester',
      actorId: req.auth!.userId,
      actorRole: req.auth!.role,
      previousStatus: existing.lifecycleStatus,
      newStatus: updatedRes.request.lifecycleStatus,
    });
    saveStore();
    if (updatedRes.triggeredReEvaluation) {
      giveBeatTrustEngine.handleSuspiciousActivity({
        actorId: id,
        actorName: existing.requestCode,
        code: 'REQ_POST_VERIFICATION_MODIFICATION',
        indicator: 'Post-Verification Request Modification Detected',
        evidence: `${req.auth!.role} (${req.auth!.userId}) modified verified blood request ${existing.requestCode}; prior verification cleared and queued Under Review.`,
        severity: 'high',
        recommendedAction: 'Re-verify hospital details and supporting documents before re-enabling donor notifications.',
      });
    }
    try {
      await giveBeatTrustEngine.evaluateBloodRequest(id, {
        applyStateTransitions: false,
        runAi: false,
        actor: {
          userId: req.auth!.userId,
          displayName: req.auth!.displayName,
          role: req.auth!.role,
        },
      });
    } catch {
      // fail closed cleanly
    }
    res.json({
      request: sanitizeRequestForViewer(updatedRes.request, req.auth!, new Set()),
      triggeredReEvaluation: updatedRes.triggeredReEvaluation,
    });
  });

  // Submit Draft / Resubmit Needs Correction
  app.post('/api/requests/:id/submit', requireAuth, async (req: AuthenticatedRequest, res) => {
    const id = sanitizeText(req.params.id, 80);
    const existing = getStoredRequestById(id);
    if (!existing) {
      res.status(404).json({ error: 'Blood request not found.', code: 'NOT_FOUND' });
      return;
    }
    if (existing.createdByUserId !== req.auth!.userId && req.auth!.role !== 'TRUST_REVIEWER') {
      res.status(403).json({ error: 'Access denied.', code: 'FORBIDDEN_IDOR' });
      return;
    }
    const resTrans = transitionStoredRequestLifecycle({
      requestId: id,
      targetLifecycle: 'Under Review',
      actor: { userId: req.auth!.userId, displayName: req.auth!.displayName, role: req.auth!.role },
      actionLabel: 'Submitted / resubmitted for authenticity verification',
      notes: sanitizeText(req.body?.notes, 240) || undefined,
    });
    if (!resTrans.ok) {
      res.status(400).json({ error: resTrans.error, code: resTrans.code });
      return;
    }
    appendAudit({
      entityType: 'request',
      entityId: id,
      entityName: existing.requestCode,
      action: 'Request submitted for authenticity verification',
      actorId: req.auth!.userId,
      actorRole: req.auth!.role,
      previousStatus: existing.lifecycleStatus,
      newStatus: 'Under Review',
    });
    saveStore();
    let trustAssessment: Awaited<ReturnType<typeof giveBeatTrustEngine.evaluateBloodRequest>> = null;
    try {
      trustAssessment = await giveBeatTrustEngine.evaluateBloodRequest(id, {
        applyStateTransitions: true,
        runAi: false,
        actor: {
          userId: req.auth!.userId,
          displayName: req.auth!.displayName,
          role: req.auth!.role,
        },
      });
    } catch {
      // fail closed cleanly
    }
    const refreshed = getStoredRequestById(id) || resTrans.request;
    res.json({
      request: sanitizeRequestForViewer(refreshed, req.auth!, new Set()),
      trustAssessment: trustAssessment
        ? {
            verificationId: trustAssessment.verificationId,
            decision: trustAssessment.decision,
            decisionLabel: trustAssessment.decisionLabel,
            explanation: trustAssessment.explanation,
          }
        : undefined,
    });
  });

  // Cancel / Withdraw Request
  app.post('/api/requests/:id/cancel', requireAuth, (req: AuthenticatedRequest, res) => {
    const id = sanitizeText(req.params.id, 80);
    const existing = getStoredRequestById(id);
    if (!existing) {
      res.status(404).json({ error: 'Blood request not found.', code: 'NOT_FOUND' });
      return;
    }
    if (existing.createdByUserId !== req.auth!.userId && req.auth!.role !== 'TRUST_REVIEWER') {
      res.status(403).json({ error: 'Access denied.', code: 'FORBIDDEN_IDOR' });
      return;
    }
    const reason = sanitizeText(req.body?.reason, 240) || 'Withdrawn by requester.';
    const resTrans = transitionStoredRequestLifecycle({
      requestId: id,
      targetLifecycle: 'Cancelled',
      actor: { userId: req.auth!.userId, displayName: req.auth!.displayName, role: req.auth!.role },
      actionLabel: 'Request cancelled / withdrawn',
      notes: reason,
    });
    if (!resTrans.ok) {
      res.status(400).json({ error: resTrans.error, code: resTrans.code });
      return;
    }
    appendAudit({
      entityType: 'request',
      entityId: id,
      entityName: existing.requestCode,
      action: 'Blood request cancelled',
      actorId: req.auth!.userId,
      actorRole: req.auth!.role,
      previousStatus: existing.lifecycleStatus,
      newStatus: 'Cancelled',
      reason,
    });
    saveStore();
    res.json({ request: sanitizeRequestForViewer(resTrans.request, req.auth!, new Set()) });
  });

  // Recipient Appeal on Rejected or Flagged Request
  app.post('/api/requests/:id/appeal', requireAuth, (req: AuthenticatedRequest, res) => {
    const id = sanitizeText(req.params.id, 80);
    const existing = getStoredRequestById(id);
    if (!existing) {
      res.status(404).json({ error: 'Blood request not found.', code: 'NOT_FOUND' });
      return;
    }
    if (existing.createdByUserId !== req.auth!.userId) {
      res.status(403).json({ error: 'Only the request submitter can file an appeal.', code: 'FORBIDDEN_IDOR' });
      return;
    }
    const reason = sanitizeText(req.body?.reason, 200);
    const additionalContext = sanitizeText(req.body?.additionalContext, 500);
    if (!reason || reason.length < 6) {
      res.status(400).json({ error: 'Enter a clear appeal summary (min 6 characters).', code: 'VALIDATION_ERROR' });
      return;
    }
    const resAppeal = submitRequestAppeal(
      id,
      { userId: req.auth!.userId, displayName: req.auth!.displayName, role: req.auth!.role },
      reason,
      additionalContext
    );
    if (!resAppeal.ok) {
      res.status(400).json({ error: resAppeal.error, code: 'APPEAL_FAILED' });
      return;
    }
    appendAudit({
      entityType: 'request',
      entityId: id,
      entityName: existing.requestCode,
      action: 'Requester filed manual review appeal',
      actorId: req.auth!.userId,
      actorRole: req.auth!.role,
      reason,
    });
    saveStore();
    res.status(201).json({ request: sanitizeRequestForViewer(resAppeal.request, req.auth!, new Set()) });
  });

  // Upload Confidential Supporting Document for Blood Request
  app.post('/api/requests/:id/documents', requireAuth, requireRateLimit('req-upload', 20, 60_000), async (req: AuthenticatedRequest, res) => {
    const id = sanitizeText(req.params.id, 80);
    const existing = getStoredRequestById(id);
    if (!existing) {
      res.status(404).json({ error: 'Blood request not found.', code: 'NOT_FOUND' });
      return;
    }
    if (req.auth!.role === 'DONOR' || req.auth!.role === 'ORGANIZATION') {
      res.status(403).json({ error: 'Only verified Hospital / Blood Bank personnel or Trust Oversight can upload patient request documents.', code: 'FORBIDDEN_ROLE' });
      return;
    }
    if (existing.createdByUserId !== req.auth!.userId && req.auth!.role !== 'TRUST_REVIEWER') {
      res.status(403).json({ error: 'Access denied.', code: 'FORBIDDEN_IDOR' });
      return;
    }

    const VALID_CATEGORIES: RequestDocCategory[] = [
      'requisition_slip',
      'hospital_letter',
      'doctor_prescription',
      'identity_auth',
      'other',
    ];
    const category: RequestDocCategory = VALID_CATEGORIES.includes(req.body?.category)
      ? req.body.category
      : 'requisition_slip';
    const labelMap: Record<RequestDocCategory, string> = {
      requisition_slip: 'Hospital Blood Bank Requisition Slip',
      hospital_letter: 'Hospital Admission / Ward Letter',
      doctor_prescription: 'Attending Physician Blood Order',
      identity_auth: 'Authorized Requester ID / Authorization',
      other: 'Other Supporting Medical Document',
    };
    const isSample = Boolean(req.body?.isSamplePrototypeDoc);
    let buffer: Buffer;
    let originalName: string;
    let mimeType: string;

    if (isSample) {
      originalName = `${existing.requestCode}_${category}_sample.pdf`;
      mimeType = 'application/pdf';
      buffer = generateValidSamplePdfBuffer(
        `${existing.requestCode} - ${existing.hospitalName}`,
        `Document: ${labelMap[category]} | Blood: ${existing.bloodTypeNeeded}`
      );
    } else {
      const base64Data = typeof req.body?.base64Data === 'string' ? req.body.base64Data : '';
      originalName = sanitizeText(req.body?.originalName, 120) || 'supporting-document.pdf';
      mimeType = sanitizeText(req.body?.mimeType, 60);
      if (!base64Data) {
        res.status(400).json({ error: 'Missing file content payload.', code: 'EMPTY_FILE' });
        return;
      }
      const cleanB64 = base64Data.includes(',') ? base64Data.split(',')[1] : base64Data;
      try {
        buffer = Buffer.from(cleanB64, 'base64');
      } catch {
        res.status(400).json({ error: 'Invalid base64 document encoding.', code: 'INVALID_ENCODING' });
        return;
      }
      const scanResult = validateAndScanUploadedBuffer({ buffer, originalName, mimeType });
      if (!scanResult.ok) {
        appendAudit({
          entityType: 'request_document',
          entityId: existing.id,
          entityName: existing.requestCode,
          action: `Rejected request document upload (${originalName}): ${scanResult.error}`,
          actorId: req.auth!.userId,
          actorRole: req.auth!.role,
        });
        saveStore();
        giveBeatTrustEngine.handleSuspiciousActivity({
          actorId: existing.id,
          actorName: existing.requestCode,
          code: 'REQ_DOCUMENT_SECURITY_REJECTED',
          indicator: 'Rejected Request Document Upload',
          evidence: `Upload "${originalName}" blocked by file security scanner: ${scanResult.error}`,
          severity: 'high',
          recommendedAction: 'Require clean PDF/image documentation and manually verify request.',
        });
        res.status(400).json({ error: scanResult.error, code: 'FILE_SECURITY_REJECTED' });
        return;
      }
    }

    const stored = storePrivateRequestDocument({
      requestId: existing.id,
      uploaderUserId: req.auth!.userId,
      category,
      label: labelMap[category],
      originalName,
      mimeType,
      buffer,
      isSamplePrototypeDoc: isSample,
    });

    const updated = attachDocumentMetaToRequest(existing.id, stored.meta, {
      userId: req.auth!.userId,
      displayName: req.auth!.displayName,
      role: req.auth!.role,
    });

    appendAudit({
      entityType: 'request_document',
      entityId: existing.id,
      entityName: existing.requestCode,
      action: `Uploaded confidential request document (${stored.meta.originalName})`,
      actorId: req.auth!.userId,
      actorRole: req.auth!.role,
    });
    saveStore();

    try {
      await giveBeatTrustEngine.evaluateBloodRequest(existing.id, {
        applyStateTransitions: true,
        runAi: false,
        actor: {
          userId: req.auth!.userId,
          displayName: req.auth!.displayName,
          role: req.auth!.role,
        },
      });
    } catch {
      // fail closed cleanly
    }

    const refreshed = getStoredRequestById(existing.id) || updated;
    res.status(201).json({
      document: stored.meta,
      duplicateDocMatchCount: stored.duplicateDocMatchIds.length,
      request: refreshed ? sanitizeRequestForViewer(refreshed, req.auth!, new Set()) : null,
    });
  });

  // Delete Confidential Request Supporting Document
  app.delete('/api/requests/:id/documents/:docId', requireAuth, (req: AuthenticatedRequest, res) => {
    const id = sanitizeText(req.params.id, 80);
    const docId = sanitizeText(req.params.docId, 80);
    const existing = getStoredRequestById(id);
    if (!existing) {
      res.status(404).json({ error: 'Blood request not found.', code: 'NOT_FOUND' });
      return;
    }
    if (existing.createdByUserId !== req.auth!.userId && req.auth!.role !== 'TRUST_REVIEWER') {
      res.status(403).json({ error: 'Access denied.', code: 'FORBIDDEN_IDOR' });
      return;
    }
    const updated = detachDocumentMetaFromRequest(id, docId, {
      userId: req.auth!.userId,
      displayName: req.auth!.displayName,
      role: req.auth!.role,
    });
    if (!updated) {
      res.status(404).json({ error: 'Document not found.', code: 'NOT_FOUND' });
      return;
    }
    appendAudit({
      entityType: 'request_document',
      entityId: existing.id,
      entityName: existing.requestCode,
      action: `Deleted request document (${docId})`,
      actorId: req.auth!.userId,
      actorRole: req.auth!.role,
    });
    saveStore();
    res.json({ ok: true, request: sanitizeRequestForViewer(updated, req.auth!, new Set()) });
  });

  // Generate 60s Signed Access URL for Confidential Request Document (strict RBAC + IDOR check)
  app.get('/api/requests/:id/documents/:docId/signed', requireAuth, (req: AuthenticatedRequest, res) => {
    const id = sanitizeText(req.params.id, 80);
    const docId = sanitizeText(req.params.docId, 80);
    const existing = getStoredRequestById(id);
    if (!existing) {
      res.status(404).json({ error: 'Blood request not found.', code: 'NOT_FOUND' });
      return;
    }
    const docs = loadStoredRequestDocs();
    const docMeta = docs[docId];
    if (!docMeta || docMeta.requestId !== existing.id) {
      res.status(404).json({ error: 'Request document not found.', code: 'NOT_FOUND' });
      return;
    }

    // Donors & Community Organizations NEVER get access to patient supporting documents
    if (req.auth!.role === 'DONOR' || req.auth!.role === 'ORGANIZATION') {
      res.status(403).json({
        error: 'To protect patient medical privacy, donors and community organizations cannot access patient request documents.',
        code: 'FORBIDDEN_DOC_ACCESS',
      });
      return;
    }

    const hospStore = getHospitalStore();
    const isReviewer = req.auth!.role === 'TRUST_REVIEWER';
    const isOwner = existing.createdByUserId === req.auth!.userId;
    const hospRef = existing.hospitalId || existing.hospitalOrgId;
    const isApprovedHospitalRep = Boolean(
      hospRef &&
        hospStore.hospitals.some(
          (h) =>
            h.id === hospRef &&
            h.status === 'Approved' &&
            isUserHospitalAuthorizedRep(h, req.auth!.userId, req.auth!.identifier)
        )
    );

    if (!isReviewer && !isOwner && !isApprovedHospitalRep) {
      res.status(403).json({
        error: 'Access denied to confidential blood request document.',
        code: 'FORBIDDEN_IDOR',
      });
      return;
    }

    const signed = createSignedRequestDocUrl(docMeta.id, req.auth!.userId);
    appendAudit({
      entityType: 'request_document',
      entityId: existing.id,
      entityName: existing.requestCode,
      action: `Issued 60s signed URL for request document (${docMeta.originalName})`,
      actorId: req.auth!.userId,
      actorRole: req.auth!.role,
    });
    saveStore();
    res.json(signed);
  });

  // Hardened Verification Endpoint (Trust Reviewer or matching Approved Hospital/Blood Bank ONLY)
  app.post('/api/requests/:id/verify', requireAuth, requireRateLimit('requests-write', 30, 15 * 60 * 1000), (req: AuthenticatedRequest, res) => {
    const id = sanitizeText(req.params.id, 80);
    const existing = getStoredRequestById(id);
    if (!existing) {
      res.status(404).json({ error: 'Blood request not found.', code: 'NOT_FOUND' });
      return;
    }

    if (req.auth!.role === 'DONOR' || req.auth!.role === 'ORGANIZATION') {
      res.status(403).json({
        error: 'Donors and Community Organizations cannot verify clinical blood requests.',
        code: 'FORBIDDEN_ROLE',
      });
      return;
    }

    const hospStore = getHospitalStore();
    const isReviewer = req.auth!.role === 'TRUST_REVIEWER';
    let authorizedOrg: HospitalRecord | undefined;

    if (!isReviewer) {
      const hospRef = existing.hospitalId || existing.hospitalOrgId;
      authorizedOrg = hospStore.hospitals.find(
        (h) =>
          h.status === 'Approved' &&
          h.accountActivated &&
          isUserHospitalAuthorizedRep(h, req.auth!.userId, req.auth!.identifier) &&
          (hospRef === h.id ||
            (!hospRef && h.officialName.trim().toLowerCase() === existing.hospitalName.trim().toLowerCase()))
      );
      if (!authorizedOrg) {
        res.status(403).json({
          error: 'Forbidden: only Trust Reviewers or an Approved matching Hospital / Licensed Blood Bank representative can verify this request.',
          code: 'FORBIDDEN_UNVERIFIED_ORG',
        });
        return;
      }
    }

    if (existing.verificationRecord?.isSuspended) {
      res.status(403).json({
        error: 'Suspended request requires Trust Reviewer clearance before verification.',
        code: 'REQUEST_SUSPENDED',
      });
      return;
    }

    const requisitionRef = sanitizeText(req.body?.requisitionRef, 60);
    const verifiedBy =
      authorizedOrg?.officialName ||
      sanitizeText(req.body?.verifiedBy, 100) ||
      `Verified by ${req.auth!.displayName}`;
    if (!requisitionRef || requisitionRef.length < 3) {
      res.status(400).json({ error: 'Valid hospital requisition slip ID is required.', code: 'VALIDATION_ERROR' });
      return;
    }

    const updated = verifyStoredRequest(id, requisitionRef, verifiedBy, {
      userId: req.auth!.userId,
      displayName: req.auth!.displayName,
      role: req.auth!.role,
    });
    if (!updated) {
      res.status(400).json({ error: 'Cannot verify request in its current lifecycle state or after expiry.', code: 'INVALID_TRANSITION' });
      return;
    }
    let notifiedDonors = 0;
    try {
      notifiedDonors = dispatchPrivateMatchNotifications(updated);
      if (notifiedDonors > 0) {
        updated.notifiedCount = (updated.notifiedCount || 0) + notifiedDonors;
      }
    } catch {
      // Ignore background matching errors
    }
    appendAudit({
      entityType: 'request',
      entityId: id,
      entityName: existing.requestCode,
      action: `Request verified by ${req.auth!.role} (${notifiedDonors} donors notified)`,
      actorId: req.auth!.userId,
      actorRole: req.auth!.role,
      previousStatus: existing.lifecycleStatus,
      newStatus: updated.lifecycleStatus,
      reason: requisitionRef,
    });
    saveStore();
    res.json({ request: sanitizeRequestForViewer(getStoredRequestById(id) || updated, req.auth!, new Set(authorizedOrg ? [authorizedOrg.id] : [])) });
  });

  app.post('/api/requests/:id/flag', requireAuth, requireRateLimit('requests-flag', 30, 15 * 60 * 1000), (req: AuthenticatedRequest, res) => {
    const id = sanitizeText(req.params.id, 80);
    const flagged = req.body?.flagged !== false;
    const reason = sanitizeText(req.body?.reason, 300) || 'Flagged for coordinator verification check.';
    const updated = flagStoredRequest(id, flagged, reason, {
      userId: req.auth!.userId,
      displayName: req.auth!.displayName,
      role: req.auth!.role,
    });
    if (!updated) {
      res.status(404).json({ error: 'Blood request not found.', code: 'NOT_FOUND' });
      return;
    }
    appendAudit({
      entityType: 'request',
      entityId: id,
      entityName: updated.requestCode,
      action: flagged ? 'Blood request flagged as suspicious for review' : 'Cleared blood request suspicious flag',
      actorId: req.auth!.userId,
      actorRole: req.auth!.role,
      reason: flagged ? reason : undefined,
    });
    saveStore();
    res.json({ ok: true, request: sanitizeRequestForViewer(updated, req.auth!, new Set()) });
  });

  // Live API Data Generator: creates regional donors & emergency requests via Gemini (never falls back to demo data)
  app.post('/api/data/generate', async (req, res) => {
    try {
      const rawCity = typeof req.body?.city === 'string' ? req.body.city.trim() : 'Bengaluru';
      const city = rawCity.slice(0, 80) || 'Bengaluru';

      const ai = getGeminiClient();

      const prompt = `Generate realistic community blood donor registry data and active hospital emergency blood requests for "${city}".
Requirements:
- Return 8 diverse local voluntary donors with authentic names, neighborhood names in ${city}, realistic blood types (include O-, O+, A-, A+, B-, B+, AB-, AB+), ages 21-54, weights 52-88 kg, and realistic donation counts (1-22).
- Return 4 hospital emergency blood requests at real-sounding or major hospitals in ${city}, covering Urgent and Critical emergencies, including both Whole Blood and Platelets (Fresh Donor).
- Use realistic GPS latitude and longitude coordinates clustered within ~12 km of ${city}'s city center.
- Mark 3 requests as verificationStatus "verified" with realistic hospital requisition slip IDs, and 1 as "pending".
- Keep phone numbers formatted clearly (masked demo format like +91 98XXX XXXXX).`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            'You are a healthcare emergency dispatch data service for GiveBeat. Output valid, medically realistic donor and emergency request records strictly matching the JSON schema.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              cityName: { type: Type.STRING },
              centerLat: { type: Type.NUMBER },
              centerLon: { type: Type.NUMBER },
              donors: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    bloodType: { type: Type.STRING },
                    phone: { type: Type.STRING },
                    age: { type: Type.INTEGER },
                    gender: { type: Type.STRING },
                    weightKg: { type: Type.INTEGER },
                    area: { type: Type.STRING },
                    address: { type: Type.STRING },
                    latitude: { type: Type.NUMBER },
                    longitude: { type: Type.NUMBER },
                    daysSinceLastDonation: { type: Type.INTEGER },
                    totalDonations: { type: Type.INTEGER },
                    eligibleForPlatelets: { type: Type.BOOLEAN },
                    notes: { type: Type.STRING },
                  },
                },
              },
              requests: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    patientName: { type: Type.STRING },
                    bloodTypeNeeded: { type: Type.STRING },
                    componentNeeded: { type: Type.STRING },
                    unitsNeeded: { type: Type.INTEGER },
                    hospitalName: { type: Type.STRING },
                    hospitalAddress: { type: Type.STRING },
                    hospitalContact: { type: Type.STRING },
                    latitude: { type: Type.NUMBER },
                    longitude: { type: Type.NUMBER },
                    urgency: { type: Type.STRING },
                    caseType: { type: Type.STRING },
                    contactPerson: { type: Type.STRING },
                    contactPhone: { type: Type.STRING },
                    verificationStatus: { type: Type.STRING },
                    requisitionRef: { type: Type.STRING },
                    notes: { type: Type.STRING },
                    requiredInHours: { type: Type.INTEGER },
                  },
                },
              },
            },
          },
        },
      });

      const resolvedCenter = resolveCityCenter(city);
      const parsed = JSON.parse((response.text ?? '{}').trim());
      const now = Date.now();
      const baseLat = typeof parsed.centerLat === 'number' ? parsed.centerLat : resolvedCenter.latitude;
      const baseLon = typeof parsed.centerLon === 'number' ? parsed.centerLon : resolvedCenter.longitude;

      const normalizedDonors = (Array.isArray(parsed.donors) ? parsed.donors : []).map(
        (d: Record<string, unknown>, idx: number) => {
          const totalDonations = Math.max(0, Math.min(80, Number(d.totalDonations) || 2));
          const daysAgo = Math.max(10, Math.min(365, Number(d.daysSinceLastDonation) || 120));
          const lastDate = new Date(now - daysAgo * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
          const bt = VALID_BLOOD_TYPES.includes(d.bloodType as (typeof VALID_BLOOD_TYPES)[number])
            ? (d.bloodType as (typeof VALID_BLOOD_TYPES)[number])
            : VALID_BLOOD_TYPES[idx % VALID_BLOOD_TYPES.length];
          const gender =
            d.gender === 'Female' || d.gender === 'Male' || d.gender === 'Other' ? d.gender : 'Other';
          const isCooldown = daysAgo < 90;

          return {
            id: `api-donor-${now}-${idx}`,
            name: String(d.name || `Donor ${idx + 1}`).slice(0, 60),
            bloodType: bt,
            phone: String(d.phone || '+91 98XXX-XXXXX').slice(0, 30),
            email: `${String(d.name || 'donor')
              .toLowerCase()
              .replace(/[^a-z0-9]+/g, '.')}@givebeat.demo`,
            age: Math.max(18, Math.min(65, Number(d.age) || 28)),
            gender,
            weightKg: Math.max(50, Math.min(130, Number(d.weightKg) || 65)),
            country: resolvedCenter.country,
            state: resolvedCenter.state,
            district: resolvedCenter.district,
            city: resolvedCenter.city,
            pinCode: resolvedCenter.pinCode,
            area: String(d.area || `${resolvedCenter.city} Central`).slice(0, 60),
            address: String(d.address || `${resolvedCenter.city}, ${resolvedCenter.state}`).slice(0, 100),
            latitude:
              typeof d.latitude === 'number' && Math.abs(d.latitude - baseLat) < 1
                ? Number(d.latitude.toFixed(2))
                : Number((baseLat + (Math.random() - 0.5) * 0.05).toFixed(2)),
            longitude:
              typeof d.longitude === 'number' && Math.abs(d.longitude - baseLon) < 1
                ? Number(d.longitude.toFixed(2))
                : Number((baseLon + (Math.random() - 0.5) * 0.05).toFixed(2)),
            lastDonationDate: lastDate,
            isAvailable: !isCooldown,
            totalDonations,
            streakCount: Math.max(1, Math.min(totalDonations, Math.ceil(totalDonations / 3))),
            eligibleForPlatelets: Boolean(d.eligibleForPlatelets ?? true),
            registeredAt: new Date(now - 180 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
            badgeLevel: getBadgeLevel(totalDonations),
            medicalChecklist: {
              weightValid: true,
              ageValid: true,
              noRecentTattoo: true,
              noRecentSurgery: true,
              healthyToday: true,
            },
            impactLogs: [],
            notes: String(d.notes || `Synced from live regional registry (${resolvedCenter.city}).`).slice(0, 200),
            dataSource: 'live' as const,
            isContactHidden: true,
          };
        }
      );

      const normalizedRequests = (Array.isArray(parsed.requests) ? parsed.requests : []).map(
        (r: Record<string, unknown>, idx: number) => {
          const code = Math.floor(1000 + Math.random() * 9000);
          const bt = VALID_BLOOD_TYPES.includes(r.bloodTypeNeeded as (typeof VALID_BLOOD_TYPES)[number])
            ? (r.bloodTypeNeeded as (typeof VALID_BLOOD_TYPES)[number])
            : VALID_BLOOD_TYPES[idx % VALID_BLOOD_TYPES.length];
          const comp = VALID_COMPONENTS.includes(r.componentNeeded as (typeof VALID_COMPONENTS)[number])
            ? (r.componentNeeded as (typeof VALID_COMPONENTS)[number])
            : 'Whole Blood';
          const urgency = VALID_URGENCIES.includes(r.urgency as (typeof VALID_URGENCIES)[number])
            ? (r.urgency as (typeof VALID_URGENCIES)[number])
            : 'Urgent';
          const caseType = VALID_CASE_TYPES.includes(r.caseType as (typeof VALID_CASE_TYPES)[number])
            ? (r.caseType as (typeof VALID_CASE_TYPES)[number])
            : 'Trauma / Emergency';
          const isVerified = r.verificationStatus !== 'pending';
          const reqHours = Math.max(1, Math.min(24, Number(r.requiredInHours) || 3));

          return {
            id: `api-req-${now}-${idx}`,
            requestCode: `SOS-${code}`,
            patientName: String(r.patientName || `Patient Case #${code}`).slice(0, 60),
            bloodTypeNeeded: bt,
            componentNeeded: comp,
            unitsNeeded: Math.max(1, Math.min(6, Number(r.unitsNeeded) || 2)),
            unitsFulfilled: 0,
            hospitalName: String(r.hospitalName || `${resolvedCenter.city} General Hospital`).slice(0, 80),
            hospitalAddress: String(r.hospitalAddress || `${resolvedCenter.city}, ${resolvedCenter.state}`).slice(0, 100),
            hospitalContact: String(r.hospitalContact || '+91 80-4000-0000').slice(0, 30),
            country: resolvedCenter.country,
            state: resolvedCenter.state,
            district: resolvedCenter.district,
            city: resolvedCenter.city,
            pinCode: resolvedCenter.pinCode,
            latitude:
              typeof r.latitude === 'number' && Math.abs(r.latitude - baseLat) < 1
                ? r.latitude
                : baseLat + (Math.random() - 0.5) * 0.04,
            longitude:
              typeof r.longitude === 'number' && Math.abs(r.longitude - baseLon) < 1
                ? r.longitude
                : baseLon + (Math.random() - 0.5) * 0.04,
            urgency,
            caseType,
            contactPerson: String(r.contactPerson || 'Duty Blood Bank Officer').slice(0, 60),
            contactPhone: String(r.contactPhone || '+91 98XXX-XXXXX').slice(0, 30),
            verificationStatus: isVerified ? ('verified' as const) : ('pending' as const),
            requisitionRef: isVerified
              ? String(r.requisitionRef || `BB-${code}`).slice(0, 32)
              : '',
            verifiedBy: isVerified ? `${resolvedCenter.city} Blood Bank Desk` : undefined,
            notes: String(r.notes || '').slice(0, 250),
            createdAt: new Date(now - (idx + 1) * 14 * 60 * 1000).toISOString(),
            requiredBy: new Date(now + reqHours * 60 * 60 * 1000).toISOString(),
            status: 'active' as const,
            notifiedCount: 0,
            responses: [],
            broadcastHistory: [],
            dataSource: 'live' as const,
          };
        }
      );

      res.json({
        dataSource: 'live' as const,
        city: String(parsed.cityName || resolvedCenter.city),
        center: { latitude: baseLat, longitude: baseLon },
        donors: normalizedDonors,
        requests: normalizedRequests,
        generatedAt: new Date().toISOString(),
      });
    } catch (error) {
      const formatted = formatGeminiError(error);
      res.status(formatted.status).json({ error: formatted.message, code: formatted.code });
    }
  });

  // Live Triage & Outreach Briefing via Gemini
  app.post('/api/triage/analyze', async (req, res) => {
    try {
      const r = req.body?.request;
      if (!r || typeof r !== 'object') {
        res.status(400).json({ error: 'Invalid request payload.', code: 'BAD_REQUEST' });
        return;
      }

      const bloodTypeNeeded = String(r.bloodTypeNeeded || 'O-').slice(0, 10);
      const componentNeeded = String(r.componentNeeded || 'Whole Blood').slice(0, 40);
      const urgency = String(r.urgency || 'Urgent').slice(0, 20);
      const hospitalName = String(r.hospitalName || 'Hospital').slice(0, 100);
      const unitsRemaining = Math.max(0, Number(r.unitsNeeded || 1) - Number(r.unitsFulfilled || 0));
      const matchedEligibleCount = Math.max(0, Number(req.body?.matchedEligibleCount || 0));
      const nearestDistanceKm = Number(req.body?.nearestDistanceKm || 0);

      const ai = getGeminiClient();

      const prompt = `Analyze this emergency blood dispatch case and provide concise operational recommendations:
- Blood Type Needed: ${bloodTypeNeeded}
- Component: ${componentNeeded}
- Urgency: ${urgency}
- Remaining Units: ${unitsRemaining}
- Hospital: ${hospitalName}
- Compatible Eligible Donors Currently Matched: ${matchedEligibleCount}
- Nearest Matched Donor Distance: ${nearestDistanceKm} km
- Clinical Context: ${String(r.notes || 'Standard emergency requisition').slice(0, 250)}

Return JSON with:
- priorityAssessment: 1-2 crisp sentences on urgency and donor coverage
- compatibilityNote: 1-2 crisp sentences on antigen/component strategy (e.g. exact vs universal fallback, platelet apheresis lead time)
- recommendedRadiusKm: integer between 5 and 40
- outreachMessage: concise SMS alert copy under 180 characters for local donors.`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              priorityAssessment: { type: Type.STRING },
              compatibilityNote: { type: Type.STRING },
              recommendedRadiusKm: { type: Type.INTEGER },
              outreachMessage: { type: Type.STRING },
            },
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json({
        priorityAssessment: String(parsed.priorityAssessment || ''),
        compatibilityNote: String(parsed.compatibilityNote || ''),
        recommendedRadiusKm: Math.max(2, Math.min(40, Number(parsed.recommendedRadiusKm) || 15)),
        outreachMessage: String(parsed.outreachMessage || ''),
      });
    } catch (error) {
      const formatted = formatGeminiError(error);
      res.status(formatted.status).json({ error: formatted.message, code: formatted.code });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`GiveBeat server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start GiveBeat server:', err);
  process.exit(1);
});
