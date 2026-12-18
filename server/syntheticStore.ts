import fs from 'fs';
import path from 'path';
import type { BloodComponent, BloodType, Donor, EmergencyRequest, UrgencyLevel } from '../src/types/blood.ts';
import { COMPATIBLE_DONORS_FOR_RECIPIENT, checkDonorEligibility, getDonorBadge } from '../src/types/blood.ts';
import type { OrganizationType, PublicCampSummary, PublicOrganizationProfile } from '../src/types/organization.ts';
import { loadStoredDonors, toPublicDonor } from './donorStore.ts';
import { loadStoredRequests } from './requestStore.ts';
import { getStore } from './orgStore.ts';
import { getAllIndiaSeedLocations, type IndiaSeedLocationNode } from './locationData.ts';

const PRIVATE_DIR = path.resolve(process.cwd(), '.private_data');
const SYNTHETIC_FILE = path.join(PRIVATE_DIR, 'synthetic_demo.json');
const K_ANON_REAL_THRESHOLD = 5;

export interface SyntheticSeedConfig {
  donorsCount: number;
  requestsCount: number;
  orgsCount: number;
  campsCount: number;
  seed: number;
  bloodGroupWeights: Record<BloodType, number>;
}

export const DEFAULT_BLOOD_GROUP_WEIGHTS: Record<BloodType, number> = {
  'O+': 32,
  'B+': 31,
  'A+': 21,
  'AB+': 7,
  'O-': 3,
  'B-': 3,
  'A-': 2,
  'AB-': 1,
};

export const DEFAULT_SEED_CONFIG: SyntheticSeedConfig = {
  donorsCount: 10000,
  requestsCount: 500,
  orgsCount: 200,
  campsCount: 100,
  seed: 20260401,
  bloodGroupWeights: { ...DEFAULT_BLOOD_GROUP_WEIGHTS },
};

export interface SyntheticDonorRecord extends Donor {
  recordSource: 'synthetic';
  isSynthetic: true;
  donorCode: string;
}

export interface SyntheticRequestRecord extends EmergencyRequest {
  recordSource: 'synthetic';
  isSynthetic: true;
}

export interface SyntheticOrgRecord extends PublicOrganizationProfile {
  recordSource: 'synthetic';
  isSynthetic: true;
  registrationNumber: string;
  yearOfEstablishment: number;
}

export interface SyntheticCampRecord extends PublicCampSummary {
  recordSource: 'synthetic';
  isSynthetic: true;
}

interface SyntheticStoreFile {
  version: number;
  demoEnvironmentEnabled: boolean;
  config: SyntheticSeedConfig;
  lastSeededAt: string;
  donors: SyntheticDonorRecord[];
  requests: SyntheticRequestRecord[];
  organizations: SyntheticOrgRecord[];
  camps: SyntheticCampRecord[];
}

interface CachedSyntheticState {
  data: SyntheticStoreFile;
  donorsWithEligibility: Array<SyntheticDonorRecord & { _ready: boolean }>;
  uniqueStates: string[];
  uniqueCities: Array<{ state: string; district: string; city: string; latitude: number; longitude: number }>;
  cityCenterMap: Map<string, { state: string; district: string; city: string; latitude: number; longitude: number; pinCode: string }>;
}

let cachedState: CachedSyntheticState | null = null;

function ensureDir(): void {
  if (!fs.existsSync(PRIVATE_DIR)) {
    fs.mkdirSync(PRIVATE_DIR, { recursive: true, mode: 0o700 });
  }
}

function createMulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FIRST_NAMES_FEMALE = [
  'Ananya', 'Priya', 'Kavya', 'Sneha', 'Meera', 'Divya', 'Pooja', 'Niharika',
  'Shreya', 'Deepika', 'Keerthana', 'Nandini', 'Anjali', 'Bhavna', 'Rashmi',
  'Swati', 'Aishwarya', 'Pallavi', 'Rekha', 'Lakshmi', 'Neha', 'Tanvi',
  'Aditi', 'Ritika', 'Aarti', 'Vidya', 'Sakshi', 'Sanya', 'Ishita', 'Roshni',
  'Harshita', 'Meghna', 'Nitya', 'Suhani', 'Kriti', 'Shruti', 'Gayatri', 'Devika',
  'Vasudha', 'Soundarya', 'Radhika', 'Chaitra', 'Nivedita', 'Revathi',
];

const FIRST_NAMES_MALE = [
  'Aarav', 'Rohan', 'Vikram', 'Siddharth', 'Karthik', 'Arjun', 'Rahul', 'Aditya',
  'Vivek', 'Harish', 'Pranav', 'Manish', 'Tejas', 'Varun', 'Gaurav', 'Abhishek',
  'Nikhil', 'Naveen', 'Tarun', 'Suresh', 'Kiran', 'Akash', 'Deepak', 'Sanjay',
  'Rajesh', 'Ashwin', 'Prashanth', 'Chetan', 'Yash', 'Vikas', 'Anirudh', 'Rishabh',
  'Harsha', 'Nitin', 'Shashank', 'Sandeep', 'Mohit', 'Kunal', 'Devansh', 'Prateek',
  'Mahesh', 'Raghav', 'Arvind', 'Surya',
];

const LAST_NAMES = [
  'Sharma', 'Nair', 'Rao', 'Kulkarni', 'Patel', 'Reddy', 'Iyer', 'Deshmukh',
  'Menon', 'Joshi', 'Agarwal', 'Bhat', 'Verma', 'Chatterjee', 'Singh', 'Gowda',
  'Pillai', 'Krishnamurthy', 'Desai', 'Mehta', 'Kapoor', 'Shetty', 'Hegde', 'Mishra',
  'Subramanian', 'Mukherjee', 'Bose', 'Nambiar', 'Kaur', 'Gill', 'Bansal', 'Saxena',
  'Kamble', 'Jadhav', 'Pawar', 'Choudhary', 'Tiwari', 'Srinivasan', 'Ramesh', 'Venkatesh',
  'Naidu', 'Chawla', 'Malhotra', 'Khanna', 'Bhatia', 'Das', 'Sen', 'Dutta',
];

const HOSPITAL_PREFIXES = [
  'City Care', 'Apex Medical', 'Metro Lifeline', 'Sanctuary General', 'United Health',
  'St. Teresa Memorial', 'Mercy Mission', 'Bharathi Multispeciality', 'Arogya Institute',
  'Kaveri Medical Center', 'Sankara Trauma', 'Sahyadri Critical Care', 'Deccan Care',
  'Vardhaman Teaching', 'Nirmala Surgical', 'Amrita Community', 'Shanti Memorial',
];

const HOSPITAL_SUFFIXES = [
  'Hospital', 'Medical Center', 'Blood & Trauma Institute', 'Multispeciality Hospital',
  'Medical College & Hospital', 'Specialty Hospital',
];

const ORG_NAME_SUFFIXES: Record<OrganizationType, string[]> = {
  NGO: ['Blood Aid Foundation', 'Seva Blood Collective', 'Youth Life Initiative'],
  'Student Club': ['Campus Red Ribbon Club', 'University Blood Aid Society', 'Student Life Savers'],
  'College Society': ['College NSS Blood Unit', 'Medical Campus Donor Society', 'Student Health Forum'],
  'Youth Association': ['Youth Pulse Network', 'Young Donors Collective', 'Civic Youth Forum'],
  'Community Group': ['Neighborhood Blood Circle', 'Civic Welfare Collective', 'Community Care Group'],
  'Registered Volunteer Group': ['Voluntary Donor Brigade', 'Lifeline Volunteer Corps', 'Rapid Aid Volunteers'],
  'Charitable Organization': ['Charitable Relief Trust', 'Arogya Seva Foundation', 'Lifeline Foundation'],
  'Blood Donation Awareness Group': ['Red Pulse Awareness Collective', 'Voluntary Donor Drive Group', 'Donor Literacy Network'],
  'Registered Trust': ['Charitable Welfare Trust', 'Arogya Seva Trust', 'Lifeline Foundation Trust'],
  'Registered Society': ['Red Ribbon Society', 'Civic Donor Welfare Society', 'Community Health Society'],
  Other: ['Civic Blood Coordination Council', 'District Voluntary Network'],
};

const CAMP_VENUES = [
  'Tech Park Atrium', 'Municipal Community Hall', 'Medical College Auditorium', 'Civic Centre Hall',
  'University Student Union', 'Chamber of Commerce Auditorium', 'Sports Complex Pavilion',
  'Public Library Annex', 'Industrial Estate Wellness Wing', 'District Red Cross Bhavan',
];

const BLOOD_TYPES: BloodType[] = ['O+', 'B+', 'A+', 'AB+', 'O-', 'B-', 'A-', 'AB-'];
const COMPONENTS: BloodComponent[] = [
  'Whole Blood',
  'Platelets (Fresh Donor)',
  'Red Blood Cells (PRBC)',
  'Fresh Frozen Plasma',
];
const CASE_TYPES: EmergencyRequest['caseType'][] = [
  'Trauma / Emergency',
  'Surgical Case',
  'Maternal / Delivery',
  'Hematology / Oncology',
  'Pediatric Care',
  'ICU Critical',
];

function sanitizeConfig(partial?: Partial<SyntheticSeedConfig>): SyntheticSeedConfig {
  const donorsCount = Math.max(0, Math.min(50000, Math.floor(Number(partial?.donorsCount ?? DEFAULT_SEED_CONFIG.donorsCount))));
  const requestsCount = Math.max(0, Math.min(5000, Math.floor(Number(partial?.requestsCount ?? DEFAULT_SEED_CONFIG.requestsCount))));
  const orgsCount = Math.max(0, Math.min(2000, Math.floor(Number(partial?.orgsCount ?? DEFAULT_SEED_CONFIG.orgsCount))));
  const campsCount = Math.max(0, Math.min(2000, Math.floor(Number(partial?.campsCount ?? DEFAULT_SEED_CONFIG.campsCount))));
  const seed = Math.floor(Number(partial?.seed ?? DEFAULT_SEED_CONFIG.seed)) || DEFAULT_SEED_CONFIG.seed;
  const rawWeights: Partial<Record<BloodType, number>> = partial?.bloodGroupWeights || {};
  const weights: Record<BloodType, number> = { ...DEFAULT_BLOOD_GROUP_WEIGHTS };
  for (const bg of BLOOD_TYPES) {
    const val = Number(rawWeights[bg]);
    if (Number.isFinite(val) && val >= 0) {
      weights[bg] = val;
    }
  }
  const sum = Object.values(weights).reduce((a, b) => a + b, 0);
  if (sum <= 0) {
    Object.assign(weights, DEFAULT_BLOOD_GROUP_WEIGHTS);
  }
  return { donorsCount, requestsCount, orgsCount, campsCount, seed, bloodGroupWeights: weights };
}

function buildWeightedSelector<T>(items: T[], getWeight: (item: T) => number): (rng: () => number) => T {
  const cumulative: number[] = [];
  let total = 0;
  for (const item of items) {
    total += Math.max(0.01, getWeight(item));
    cumulative.push(total);
  }
  return (rng: () => number) => {
    const r = rng() * total;
    let lo = 0;
    let hi = cumulative.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (cumulative[mid] < r) lo = mid + 1;
      else hi = mid;
    }
    return items[lo];
  };
}

function generateSyntheticDatasetPayload(
  config: SyntheticSeedConfig,
  demoEnvironmentEnabled = true
): SyntheticStoreFile {
  const rng = createMulberry32(config.seed);
  const locations = getAllIndiaSeedLocations();
  const pickLocation = buildWeightedSelector<IndiaSeedLocationNode>(locations, (loc) => loc.weight);
  const pickBloodGroup = buildWeightedSelector<BloodType>(BLOOD_TYPES, (bg) => config.bloodGroupWeights[bg] ?? 1);

  const now = Date.now();
  const oneDayMs = 86_400_000;

  // 1. Donors (default 10,000)
  const donors: SyntheticDonorRecord[] = new Array(config.donorsCount);
  for (let i = 0; i < config.donorsCount; i++) {
    const loc = pickLocation(rng);
    const bloodType = pickBloodGroup(rng);
    const genderRoll = rng();
    const gender: 'Male' | 'Female' | 'Other' =
      genderRoll < 0.43 ? 'Female' : genderRoll < 0.985 ? 'Male' : 'Other';
    const firstName =
      gender === 'Female'
        ? FIRST_NAMES_FEMALE[Math.floor(rng() * FIRST_NAMES_FEMALE.length)]
        : gender === 'Male'
        ? FIRST_NAMES_MALE[Math.floor(rng() * FIRST_NAMES_MALE.length)]
        : (rng() < 0.5 ? FIRST_NAMES_FEMALE : FIRST_NAMES_MALE)[Math.floor(rng() * 40)];
    const lastName = LAST_NAMES[Math.floor(rng() * LAST_NAMES.length)];

    const age = 18 + Math.floor(rng() * 44); // 18..61
    const weightKg = 50 + Math.floor(rng() * 44); // 50..93
    const regDaysAgo = 15 + Math.floor(rng() * 900);
    const registeredAt = new Date(now - regDaysAgo * oneDayMs).toISOString().split('T')[0];

    // Last donation history: ~14% first-time (''), ~18% in 90-day cooldown (12..88d), ~68% eligible (95..520d)
    const historyRoll = rng();
    let lastDonationDate = '';
    let totalDonations = 0;
    if (historyRoll >= 0.14) {
      const daysAgo =
        historyRoll < 0.32 ? 12 + Math.floor(rng() * 76) : 95 + Math.floor(rng() * 425);
      lastDonationDate = new Date(now - daysAgo * oneDayMs).toISOString().split('T')[0];
      totalDonations = 1 + Math.floor(rng() * 18);
    }

    const isAvailable = rng() < 0.84;
    const eligibleForPlatelets = weightKg >= 55 && rng() < 0.62;
    const latOffset = (rng() - 0.5) * 0.014;
    const lonOffset = (rng() - 0.5) * 0.014;
    const donorCode = `SYN-DON-${String(i + 1).padStart(5, '0')}`;

    donors[i] = {
      id: donorCode,
      donorCode,
      name: `${firstName} ${lastName}`,
      bloodType,
      phone: '+91 90000 00000',
      email: `${donorCode.toLowerCase()}@example.invalid`,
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
      manualLocationEntry: false,
      area: `${loc.locality}, ${loc.city}`,
      address: `${loc.locality}, ${loc.city} (Approximate locality zone)`,
      latitude: Number((loc.latitude + latOffset).toFixed(3)),
      longitude: Number((loc.longitude + lonOffset).toFixed(3)),
      lastDonationDate,
      isAvailable,
      totalDonations,
      streakCount: totalDonations > 0 ? Math.min(totalDonations, 1 + Math.floor(totalDonations / 3)) : 0,
      eligibleForPlatelets,
      registeredAt,
      badgeLevel: getDonorBadge(totalDonations),
      medicalChecklist: {
        weightValid: true,
        ageValid: true,
        noRecentTattoo: true,
        noRecentSurgery: true,
        healthyToday: true,
      },
      impactLogs: [],
      notes: `${loc.locality} (${loc.pinCode})`,
      dataSource: 'demo',
      isContactHidden: true,
      recordSource: 'synthetic',
      isSynthetic: true,
    };
  }

  // 2. Organizations (default 200)
  const orgTypes: OrganizationType[] = [
    'NGO',
    'Student Club',
    'College Society',
    'Youth Association',
    'Community Group',
    'Registered Volunteer Group',
    'Charitable Organization',
    'Blood Donation Awareness Group',
    'Registered Trust',
    'Registered Society',
  ];
  const organizations: SyntheticOrgRecord[] = new Array(config.orgsCount);
  for (let i = 0; i < config.orgsCount; i++) {
    const loc = pickLocation(rng);
    const orgType = orgTypes[Math.floor(rng() * orgTypes.length)];
    const suffixes = ORG_NAME_SUFFIXES[orgType];
    const suffix = suffixes[Math.floor(rng() * suffixes.length)];
    const prefix = HOSPITAL_PREFIXES[i % HOSPITAL_PREFIXES.length];
    const officialName = `${loc.city} ${prefix} ${suffix}`.replace(/\s+/g, ' ').trim();
    const orgId = `SYN-ORG-${String(i + 1).padStart(4, '0')}`;

    organizations[i] = {
      id: orgId,
      officialName,
      organizationType: orgType,
      country: loc.country,
      state: loc.state,
      district: loc.district,
      city: loc.city,
      area: loc.locality,
      pinCode: loc.pinCode,
      locationId: loc.locationId,
      status: 'Approved',
      isDemoVerified: true,
      verifiedLabel: 'Verified Community Organization',
      participatingLicensedBloodBank: `${loc.city} Regional Blood Center`,
      complianceSummary: {
        legallyRegistered: true,
        eligibleCampOrganizer: true,
        directBloodCollectionLicensed: false,
      },
      approvedCamps: [],
      registrationNumber: `SYN-REG-${loc.pinCode.slice(0, 3)}-${String(1000 + i)}`,
      yearOfEstablishment: 1995 + Math.floor(rng() * 28),
      recordSource: 'synthetic',
      isSynthetic: true,
    };
  }

  // 3. Upcoming Blood Camps (default 100)
  const camps: SyntheticCampRecord[] = new Array(config.campsCount);
  for (let i = 0; i < config.campsCount; i++) {
    const org = organizations.length > 0 ? organizations[i % organizations.length] : null;
    const loc = pickLocation(rng);
    const city = org?.city || loc.city;
    const state = org?.state || loc.state;
    const district = org?.district || loc.district;
    const area = org?.area || loc.locality;
    const pinCode = org?.pinCode || loc.pinCode;
    const venueName = CAMP_VENUES[i % CAMP_VENUES.length];
    const daysAhead = 2 + Math.floor(rng() * 45);
    const proposedDate = new Date(now + daysAhead * oneDayMs).toISOString().split('T')[0];
    const campId = `SYN-CMP-${String(i + 1).padStart(4, '0')}`;

    camps[i] = {
      id: campId,
      orgId: org?.id || `SYN-ORG-0001`,
      orgName: org?.officialName || `${city} Voluntary Blood Network`,
      campName: `${area} Community Blood Drive #${i + 1}`,
      description: `Organized voluntary blood donation camp at ${venueName}, ${area} in partnership with licensed regional transfusion center.`,
      proposedDate,
      startTime: '09:00',
      endTime: '15:30',
      venueName: `${venueName}, ${area}`,
      venueAddress: `${area}, ${city}`,
      country: 'India',
      state,
      district,
      city,
      area,
      pinCode,
      locationId: org?.locationId || loc.locationId,
      latitude: Number((loc.latitude + (rng() - 0.5) * 0.01).toFixed(3)),
      longitude: Number((loc.longitude + (rng() - 0.5) * 0.01).toFixed(3)),
      expectedCapacity: 60 + Math.floor(rng() * 140),
      participatingBloodBank: `${city} Licensed Blood Center`,
      status: 'Approved',
      isDemoVerified: true,
      recordSource: 'synthetic',
      isSynthetic: true,
    };
  }

  // Attach camps to parent org summaries
  if (organizations.length > 0) {
    const orgMap = new Map<string, SyntheticOrgRecord>();
    for (const o of organizations) orgMap.set(o.id, o);
    for (const c of camps) {
      const parent = orgMap.get(c.orgId);
      if (parent) parent.approvedCamps.push(c);
    }
  }

  // 4. Hospital Blood Requests (default 500)
  const requests: SyntheticRequestRecord[] = new Array(config.requestsCount);
  for (let i = 0; i < config.requestsCount; i++) {
    const loc = pickLocation(rng);
    const bloodTypeNeeded = pickBloodGroup(rng);
    const componentNeeded = COMPONENTS[Math.floor(rng() * COMPONENTS.length)];
    const urgencyRoll = rng();
    const urgency: UrgencyLevel = urgencyRoll < 0.24 ? 'Critical' : urgencyRoll < 0.65 ? 'Urgent' : 'Standard';
    const unitsNeeded = 1 + Math.floor(rng() * 4);
    const statusRoll = rng();
    const status: EmergencyRequest['status'] =
      statusRoll < 0.72 ? 'active' : statusRoll < 0.88 ? 'in-progress' : 'fulfilled';
    const unitsFulfilled =
      status === 'fulfilled' ? unitsNeeded : status === 'in-progress' ? Math.max(1, unitsNeeded - 1) : 0;

    const hospPrefix = HOSPITAL_PREFIXES[i % HOSPITAL_PREFIXES.length];
    const hospSuffix = HOSPITAL_SUFFIXES[Math.floor(rng() * HOSPITAL_SUFFIXES.length)];
    const hospitalName = `${hospPrefix} ${hospSuffix}, ${loc.city}`;
    const caseType = CASE_TYPES[Math.floor(rng() * CASE_TYPES.length)];
    const createdMinutesAgo = 10 + Math.floor(rng() * 4320);
    const requiredInHours = urgency === 'Critical' ? 2 + Math.floor(rng() * 4) : 6 + Math.floor(rng() * 36);
    const reqId = `SYN-REQ-${String(i + 1).padStart(5, '0')}`;
    const requestCode = `REQ-${String(10000 + i + 1).slice(1)}`;
    const isVerified = rng() < 0.86;

    requests[i] = {
      id: reqId,
      requestCode,
      patientName: `Patient Case ${requestCode}`,
      bloodTypeNeeded,
      componentNeeded,
      unitsNeeded,
      unitsFulfilled,
      hospitalName,
      hospitalAddress: `${loc.locality}, ${loc.city}, ${loc.state} — ${loc.pinCode}`,
      hospitalContact: '+91 80000 00000',
      country: loc.country,
      state: loc.state,
      district: loc.district,
      city: loc.city,
      area: loc.locality,
      pinCode: loc.pinCode,
      locationId: loc.locationId,
      latitude: Number((loc.latitude + (rng() - 0.5) * 0.012).toFixed(3)),
      longitude: Number((loc.longitude + (rng() - 0.5) * 0.012).toFixed(3)),
      urgency,
      caseType,
      contactPerson: 'Blood Bank Duty Coordinator',
      contactPhone: '+91 90000 00000',
      verificationStatus: isVerified ? 'verified' : 'pending',
      requisitionRef: isVerified ? `BB-${loc.pinCode.slice(0, 3)}-${String(1000 + i)}` : '',
      verifiedBy: isVerified ? `${loc.city} Transfusion Desk` : undefined,
      notes: `${caseType} · ${componentNeeded} cross-match required at ${loc.locality} unit.`,
      createdAt: new Date(now - createdMinutesAgo * 60_000).toISOString(),
      requiredBy: new Date(now + requiredInHours * 3_600_000).toISOString(),
      status,
      notifiedCount: status === 'in-progress' ? 6 + Math.floor(rng() * 14) : 0,
      responses: [],
      broadcastHistory: [],
      dataSource: 'demo',
      recordSource: 'synthetic',
      isSynthetic: true,
    };
  }

  return {
    version: 1,
    demoEnvironmentEnabled,
    config,
    lastSeededAt: new Date(now).toISOString(),
    donors,
    requests,
    organizations,
    camps,
  };
}

function buildIndex(data: SyntheticStoreFile): CachedSyntheticState {
  const donorsWithEligibility = data.donors.map((d) => ({
    ...d,
    _ready: d.isAvailable && checkDonorEligibility(d).isEligible,
  }));

  const stateSet = new Set<string>();
  const cityMap = new Map<string, { state: string; district: string; city: string; latitude: number; longitude: number; pinCode: string }>();

  for (const loc of getAllIndiaSeedLocations()) {
    stateSet.add(loc.state);
    const key = `${loc.state.toLowerCase()}::${loc.city.toLowerCase()}`;
    if (!cityMap.has(key)) {
      cityMap.set(key, {
        state: loc.state,
        district: loc.district,
        city: loc.city,
        latitude: loc.latitude,
        longitude: loc.longitude,
        pinCode: loc.pinCode,
      });
    }
  }

  return {
    data,
    donorsWithEligibility,
    uniqueStates: Array.from(stateSet).sort(),
    uniqueCities: Array.from(cityMap.values()).sort((a, b) => a.city.localeCompare(b.city)),
    cityCenterMap: cityMap,
  };
}

function writeSyntheticStore(data: SyntheticStoreFile): void {
  ensureDir();
  const tmpFile = `${SYNTHETIC_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(data), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmpFile, SYNTHETIC_FILE);
  cachedState = buildIndex(data);
}

export function loadSyntheticState(autoSeedIfMissing = true): CachedSyntheticState {
  if (cachedState) return cachedState;

  ensureDir();
  if (fs.existsSync(SYNTHETIC_FILE)) {
    try {
      const raw = fs.readFileSync(SYNTHETIC_FILE, 'utf8');
      const parsed = JSON.parse(raw) as SyntheticStoreFile;
      if (parsed && Array.isArray(parsed.donors)) {
        cachedState = buildIndex(parsed);
        return cachedState;
      }
    } catch {
      // fall through and re-seed cleanly
    }
  }

  if (autoSeedIfMissing) {
    const initial = generateSyntheticDatasetPayload(DEFAULT_SEED_CONFIG, true);
    writeSyntheticStore(initial);
    return cachedState!;
  }

  const empty: SyntheticStoreFile = {
    version: 1,
    demoEnvironmentEnabled: true,
    config: DEFAULT_SEED_CONFIG,
    lastSeededAt: '',
    donors: [],
    requests: [],
    organizations: [],
    camps: [],
  };
  cachedState = buildIndex(empty);
  return cachedState;
}

export function isDemoEnvironmentEnabled(): boolean {
  return loadSyntheticState().data.demoEnvironmentEnabled;
}

export function setDemoEnvironmentEnabled(enabled: boolean): { demoEnvironmentEnabled: boolean } {
  const state = loadSyntheticState();
  state.data.demoEnvironmentEnabled = enabled;
  writeSyntheticStore(state.data);
  return { demoEnvironmentEnabled: enabled };
}

export function seedSyntheticDataset(
  partialConfig?: Partial<SyntheticSeedConfig>,
  options: { force?: boolean; demoEnvironmentEnabled?: boolean } = {}
): {
  seeded: boolean;
  skippedExisting: boolean;
  counts: { donors: number; requests: number; organizations: number; camps: number };
  config: SyntheticSeedConfig;
  lastSeededAt: string;
} {
  const force = Boolean(options.force);
  const existing = fs.existsSync(SYNTHETIC_FILE) ? loadSyntheticState(false) : null;
  const targetConfig = sanitizeConfig(partialConfig || existing?.data.config);

  if (
    !force &&
    existing &&
    existing.data.donors.length > 0 &&
    existing.data.config.donorsCount === targetConfig.donorsCount &&
    existing.data.config.requestsCount === targetConfig.requestsCount &&
    existing.data.config.orgsCount === targetConfig.orgsCount &&
    existing.data.config.campsCount === targetConfig.campsCount
  ) {
    return {
      seeded: false,
      skippedExisting: true,
      counts: {
        donors: existing.data.donors.length,
        requests: existing.data.requests.length,
        organizations: existing.data.organizations.length,
        camps: existing.data.camps.length,
      },
      config: existing.data.config,
      lastSeededAt: existing.data.lastSeededAt,
    };
  }

  const demoFlag =
    typeof options.demoEnvironmentEnabled === 'boolean'
      ? options.demoEnvironmentEnabled
      : existing?.data.demoEnvironmentEnabled ?? true;

  const next = generateSyntheticDatasetPayload(targetConfig, demoFlag);
  writeSyntheticStore(next);

  return {
    seeded: true,
    skippedExisting: false,
    counts: {
      donors: next.donors.length,
      requests: next.requests.length,
      organizations: next.organizations.length,
      camps: next.camps.length,
    },
    config: next.config,
    lastSeededAt: next.lastSeededAt,
  };
}

export function clearSyntheticDataset(): {
  cleared: boolean;
  preservedRealDonors: number;
  counts: { donors: number; requests: number; organizations: number; camps: number };
} {
  const existing = loadSyntheticState(false);
  const realCount = loadStoredDonors().length;
  const clearedData: SyntheticStoreFile = {
    version: 1,
    demoEnvironmentEnabled: existing.data.demoEnvironmentEnabled,
    config: existing.data.config,
    lastSeededAt: existing.data.lastSeededAt,
    donors: [],
    requests: [],
    organizations: [],
    camps: [],
  };
  writeSyntheticStore(clearedData);
  return {
    cleared: true,
    preservedRealDonors: realCount,
    counts: { donors: 0, requests: 0, organizations: 0, camps: 0 },
  };
}

export function getStatsSummary() {
  const syn = loadSyntheticState();
  const realDonors = loadStoredDonors();
  const verifiedActiveRealDonors = realDonors.filter(
    (d) => d.isAvailable && checkDonorEligibility(d).isEligible
  ).length;
  const realRequests = loadStoredRequests();
  const orgStore = getStore();
  const realApprovedOrgs = orgStore.organizations.filter((o) => o.status === 'Approved').length;
  const realApprovedCamps = orgStore.camps.filter((c) => c.status === 'Approved').length;

  const syntheticReadyDonors = syn.data.demoEnvironmentEnabled
    ? syn.donorsWithEligibility.filter((d) => d._ready).length
    : 0;

  return {
    demoEnvironmentEnabled: syn.data.demoEnvironmentEnabled,
    realRegisteredDonors: realDonors.length,
    verifiedActiveDonors: verifiedActiveRealDonors,
    realRequestsCount: realRequests.length,
    realApprovedOrgsCount: realApprovedOrgs,
    realApprovedCampsCount: realApprovedCamps,
    syntheticDonorsCount: syn.data.demoEnvironmentEnabled ? syn.data.donors.length : 0,
    syntheticTotalSeededDonors: syn.data.donors.length,
    syntheticReadyDonorsCount: syntheticReadyDonors,
    syntheticRequestsCount: syn.data.demoEnvironmentEnabled ? syn.data.requests.length : 0,
    syntheticTotalSeededRequests: syn.data.requests.length,
    syntheticOrgsCount: syn.data.demoEnvironmentEnabled ? syn.data.organizations.length : 0,
    syntheticTotalSeededOrgs: syn.data.organizations.length,
    syntheticCampsCount: syn.data.demoEnvironmentEnabled ? syn.data.camps.length : 0,
    syntheticTotalSeededCamps: syn.data.camps.length,
    lastSeededAt: syn.data.lastSeededAt,
    config: syn.data.config,
  };
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export interface DonorSearchQuery {
  q?: string;
  state?: string;
  district?: string;
  city?: string;
  locality?: string;
  pinCode?: string;
  bloodGroup?: string;
  compatibility?: 'compatible' | 'exact';
  eligibility?: 'all' | 'ready' | 'cooldown';
  plateletOnly?: boolean;
  source?: 'all' | 'real' | 'synthetic';
  lat?: number;
  lon?: number;
  radiusKm?: number;
  sort?: 'nearest' | 'eligible' | 'donations';
  page?: number;
  pageSize?: number;
}

export function searchDonorsPaginated(params: DonorSearchQuery) {
  const syn = loadSyntheticState();
  const realDonors = loadStoredDonors().map((r) => ({
    ...toPublicDonor(r),
    recordSource: 'real' as const,
    isSynthetic: false as const,
    _ready: r.isAvailable && checkDonorEligibility(toPublicDonor(r)).isEligible,
  }));

  const sourceFilter = params.source || 'all';
  const includeReal = sourceFilter === 'all' || sourceFilter === 'real';
  const includeSynthetic =
    syn.data.demoEnvironmentEnabled && (sourceFilter === 'all' || sourceFilter === 'synthetic');

  const q = (params.q || '').trim().toLowerCase();
  const stateF = (params.state || '').trim().toLowerCase();
  const distF = (params.district || '').trim().toLowerCase();
  const cityF = (params.city || '').trim().toLowerCase();
  const locF = (params.locality || '').trim().toLowerCase();
  const pinF = (params.pinCode || '').trim().toLowerCase();
  const bg = (params.bloodGroup || 'all').trim();
  const compatMode = params.compatibility === 'exact' ? 'exact' : 'compatible';
  const eligF = params.eligibility || 'all';
  const hasOrigin = Number.isFinite(params.lat) && Number.isFinite(params.lon);
  const originLat = hasOrigin ? Number(params.lat) : 12.9716;
  const originLon = hasOrigin ? Number(params.lon) : 77.5946;
  const radiusKm = Number(params.radiusKm);
  const useRadius = hasOrigin && Number.isFinite(radiusKm) && radiusKm > 0;

  const allowedBloodTypes =
    bg && bg !== 'all'
      ? compatMode === 'compatible'
        ? new Set(COMPATIBLE_DONORS_FOR_RECIPIENT[bg as BloodType] || [bg as BloodType])
        : new Set([bg as BloodType])
      : null;

  type CandidateDonor = (Donor & { recordSource: 'real' | 'synthetic'; isSynthetic?: boolean; _ready: boolean; distanceKm?: number });
  const matched: CandidateDonor[] = [];
  let availableMatchingCount = 0;
  let realMatchingCount = 0;
  let syntheticMatchingCount = 0;

  const processList = (list: Array<Donor & { recordSource: 'real' | 'synthetic'; isSynthetic?: boolean; _ready: boolean }>, isRealList: boolean) => {
    for (let i = 0; i < list.length; i++) {
      const d = list[i];
      if (allowedBloodTypes && !allowedBloodTypes.has(d.bloodType)) continue;
      if (stateF && stateF !== 'all' && (d.state || '').toLowerCase() !== stateF) continue;
      if (distF && distF !== 'all' && (d.district || '').toLowerCase() !== distF) continue;
      if (cityF && cityF !== 'all' && (d.city || '').toLowerCase() !== cityF) continue;
      if (locF && locF !== 'all') {
        const lStr = (d.locality || d.area || '').toLowerCase();
        if (!lStr.includes(locF)) continue;
      }
      if (pinF && !(d.pinCode || '').toLowerCase().startsWith(pinF)) continue;
      if (eligF === 'ready' && !d._ready) continue;
      if (eligF === 'cooldown' && d._ready) continue;
      if (params.plateletOnly && d.eligibleForPlatelets === false) continue;

      if (q) {
        const hay =
          d.name.toLowerCase().includes(q) ||
          d.bloodType.toLowerCase() === q ||
          (d.city || '').toLowerCase().includes(q) ||
          (d.district || '').toLowerCase().includes(q) ||
          (d.state || '').toLowerCase().includes(q) ||
          (d.locality || d.area || '').toLowerCase().includes(q) ||
          (d.pinCode || '').toLowerCase().includes(q) ||
          d.id.toLowerCase().includes(q);
        if (!hay) continue;
      }

      const dist = haversineKm(originLat, originLon, d.latitude, d.longitude);
      if (useRadius && dist > radiusKm) continue;

      if (d._ready) availableMatchingCount++;
      if (isRealList) realMatchingCount++;
      else syntheticMatchingCount++;

      matched.push({
        ...d,
        distanceKm: Number(dist.toFixed(1)),
      });
    }
  };

  if (includeReal) processList(realDonors, true);
  if (includeSynthetic) {
    processList(
      syn.donorsWithEligibility as Array<Donor & { recordSource: 'real' | 'synthetic'; isSynthetic?: boolean; _ready: boolean }>,
      false
    );
  }

  const sortMode = params.sort || 'nearest';
  matched.sort((a, b) => {
    const distDiff = (a.distanceKm ?? 0) - (b.distanceKm ?? 0);
    if (sortMode === 'nearest' || Math.abs(distDiff) > 0.1) {
      if (Math.abs(distDiff) > 0.05) return distDiff;
    }
    if (sortMode === 'donations') {
      const diff = b.totalDonations - a.totalDonations;
      if (diff !== 0) return diff;
    }
    if (a._ready !== b._ready) return a._ready ? -1 : 1;
    if (a.recordSource !== b.recordSource) return a.recordSource === 'real' ? -1 : 1;
    return distDiff;
  });

  const pageSize = Math.max(1, Math.min(48, Math.floor(Number(params.pageSize) || 24)));
  const total = matched.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.max(1, Math.min(totalPages, Math.floor(Number(params.page) || 1)));
  const start = (page - 1) * pageSize;

  const items = matched.slice(start, start + pageSize).map(({ _ready, ...publicItem }) => ({
    ...publicItem,
    phone: 'Protected (Callback Relay)',
    email: 'protected@givebeat.local',
    isContactHidden: true,
  }));

  // Build available facet options scoped by current state/city
  const districtsSet = new Set<string>();
  const citiesSet = new Set<string>();
  const localitiesSet = new Set<string>();
  for (const loc of getAllIndiaSeedLocations()) {
    if (stateF && stateF !== 'all' && loc.state.toLowerCase() !== stateF) continue;
    districtsSet.add(loc.district);
    if (distF && distF !== 'all' && loc.district.toLowerCase() !== distF) continue;
    citiesSet.add(loc.city);
    if (cityF && cityF !== 'all' && loc.city.toLowerCase() !== cityF) continue;
    localitiesSet.add(loc.locality);
  }

  return {
    items,
    total,
    page,
    pageSize,
    totalPages,
    availableMatchingCount,
    realMatchingCount,
    syntheticMatchingCount,
    facets: {
      states: syn.uniqueStates,
      districts: Array.from(districtsSet).sort(),
      cities: Array.from(citiesSet).sort(),
      localities: cityF && cityF !== 'all' ? Array.from(localitiesSet).sort() : [],
    },
    stats: getStatsSummary(),
  };
}

export interface RequestSearchQuery {
  city?: string;
  state?: string;
  bloodGroup?: string;
  urgency?: string;
  status?: string;
  q?: string;
  page?: number;
  pageSize?: number;
}

export function searchRequestsPaginated(params: RequestSearchQuery) {
  const syn = loadSyntheticState();
  const realRequests = loadStoredRequests().map((r) => ({ ...r, recordSource: 'real' as const }));
  const syntheticRequests = syn.data.demoEnvironmentEnabled ? syn.data.requests : [];

  const cityF = (params.city || '').trim().toLowerCase();
  const stateF = (params.state || '').trim().toLowerCase();
  const bg = (params.bloodGroup || 'all').trim();
  const urgencyF = (params.urgency || 'all').trim().toLowerCase();
  const statusF = (params.status || 'all').trim().toLowerCase();
  const q = (params.q || '').trim().toLowerCase();

  const combined = [...realRequests, ...syntheticRequests].filter((r) => {
    if (stateF && stateF !== 'all' && (r.state || '').toLowerCase() !== stateF) return false;
    if (cityF && cityF !== 'all' && (r.city || '').toLowerCase() !== cityF) return false;
    if (bg && bg !== 'all' && r.bloodTypeNeeded !== bg) return false;
    if (urgencyF && urgencyF !== 'all' && r.urgency.toLowerCase() !== urgencyF) return false;
    if (statusF && statusF !== 'all' && r.status.toLowerCase() !== statusF) return false;
    if (q) {
      const hay =
        r.hospitalName.toLowerCase().includes(q) ||
        r.requestCode.toLowerCase().includes(q) ||
        (r.city || '').toLowerCase().includes(q) ||
        (r.district || '').toLowerCase().includes(q) ||
        (r.pinCode || '').toLowerCase().includes(q) ||
        r.bloodTypeNeeded.toLowerCase().includes(q);
      if (!hay) return false;
    }
    return true;
  });

  const pageSize = Math.max(1, Math.min(50, Math.floor(Number(params.pageSize) || 20)));
  const total = combined.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.max(1, Math.min(totalPages, Math.floor(Number(params.page) || 1)));
  const start = (page - 1) * pageSize;

  return {
    items: combined.slice(start, start + pageSize),
    total,
    page,
    pageSize,
    totalPages,
  };
}

export interface MapFilterParams {
  zoom?: number;
  south?: number;
  west?: number;
  north?: number;
  east?: number;
  state?: string;
  district?: string;
  city?: string;
  locality?: string;
  pinCode?: string;
  bloodGroup?: string;
  q?: string;
  onlyReady?: boolean;
}

function emptyBloodCounts(): Record<BloodType, number> {
  return { 'O+': 0, 'O-': 0, 'A+': 0, 'A-': 0, 'B+': 0, 'B-': 0, 'AB+': 0, 'AB-': 0 };
}

function filterSyntheticDonorsForMap(params: MapFilterParams) {
  const syn = loadSyntheticState();
  if (!syn.data.demoEnvironmentEnabled) return [];

  const hasBbox =
    Number.isFinite(params.south) &&
    Number.isFinite(params.west) &&
    Number.isFinite(params.north) &&
    Number.isFinite(params.east);
  const south = Number(params.south);
  const west = Number(params.west);
  const north = Number(params.north);
  const east = Number(params.east);
  const stateF = (params.state || '').trim().toLowerCase();
  const distF = (params.district || '').trim().toLowerCase();
  const cityF = (params.city || '').trim().toLowerCase();
  const locF = (params.locality || '').trim().toLowerCase();
  const pinF = (params.pinCode || '').trim().toLowerCase();
  const bg = (params.bloodGroup || 'all').trim();
  const q = (params.q || '').trim().toLowerCase();
  const onlyReady = Boolean(params.onlyReady);

  return syn.donorsWithEligibility.filter((d) => {
    if (hasBbox) {
      if (d.latitude < south || d.latitude > north || d.longitude < west || d.longitude > east) {
        return false;
      }
    }
    if (bg && bg !== 'all' && d.bloodType !== bg) return false;
    if (onlyReady && !d._ready) return false;
    if (stateF && stateF !== 'all' && (d.state || '').toLowerCase() !== stateF) return false;
    if (distF && distF !== 'all' && (d.district || '').toLowerCase() !== distF) return false;
    if (cityF && cityF !== 'all' && (d.city || '').toLowerCase() !== cityF) return false;
    if (locF && locF !== 'all' && !(d.locality || '').toLowerCase().includes(locF)) return false;
    if (pinF && !(d.pinCode || '').toLowerCase().startsWith(pinF)) return false;
    if (q) {
      const hay =
        (d.city || '').toLowerCase().includes(q) ||
        (d.state || '').toLowerCase().includes(q) ||
        (d.district || '').toLowerCase().includes(q) ||
        (d.locality || '').toLowerCase().includes(q) ||
        (d.pinCode || '').toLowerCase().includes(q);
      if (!hay) return false;
    }
    return true;
  });
}

export function getMapClusters(params: MapFilterParams) {
  const zoom = Math.max(3, Math.min(18, Math.floor(Number(params.zoom) || 5)));
  const filtered = filterSyntheticDonorsForMap(params);
  const level: 'state' | 'city' | 'locality' =
    zoom <= 5 ? 'state' : zoom <= 9 ? 'city' : 'locality';

  interface Accumulator {
    clusterId: string;
    level: 'state' | 'city' | 'locality';
    label: string;
    state: string;
    district: string;
    city: string;
    area: string;
    pinCode: string;
    latSum: number;
    lonSum: number;
    count: number;
    availableCount: number;
    bloodGroupCounts: Record<BloodType, number>;
  }

  const buckets = new Map<string, Accumulator>();

  for (let i = 0; i < filtered.length; i++) {
    const d = filtered[i];
    const st = d.state || 'India';
    const ct = d.city || 'Region';
    const loc = d.locality || ct;
    const key =
      level === 'state'
        ? `st:${st}`
        : level === 'city'
        ? `ct:${st}::${ct}`
        : `loc:${st}::${ct}::${loc}`;

    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = {
        clusterId: key,
        level,
        label: level === 'state' ? st : level === 'city' ? ct : `${loc}, ${ct}`,
        state: st,
        district: d.district || ct,
        city: ct,
        area: level === 'locality' ? loc : level === 'city' ? `${ct} Metro` : st,
        pinCode: level === 'locality' ? d.pinCode || '' : '',
        latSum: 0,
        lonSum: 0,
        count: 0,
        availableCount: 0,
        bloodGroupCounts: emptyBloodCounts(),
      };
      buckets.set(key, bucket);
    }

    bucket.latSum += d.latitude;
    bucket.lonSum += d.longitude;
    bucket.count += 1;
    if (d._ready) bucket.availableCount += 1;
    bucket.bloodGroupCounts[d.bloodType] = (bucket.bloodGroupCounts[d.bloodType] || 0) + 1;
  }

  const clusters = Array.from(buckets.values())
    .map((b) => ({
      clusterId: b.clusterId,
      level: b.level,
      label: b.label,
      state: b.state,
      district: b.district,
      city: b.city,
      area: b.area,
      pinCode: b.pinCode,
      latitude: Number((b.latSum / b.count).toFixed(4)),
      longitude: Number((b.lonSum / b.count).toFixed(4)),
      count: b.count,
      availableCount: b.availableCount,
      bloodGroupCounts: b.bloodGroupCounts,
      source: 'synthetic' as const,
    }))
    .sort((a, b) => b.count - a.count);

  // K-anonymity coarse aggregation for REAL donors (never exposes individual pins or < 5 donor cells)
  const realDonors = loadStoredDonors();
  const realBuckets = new Map<string, { city: string; state: string; latSum: number; lonSum: number; count: number }>();
  for (const rd of realDonors) {
    const city = rd.city || 'Bengaluru';
    const state = rd.state || 'Karnataka';
    const key = `${state}::${city}`;
    const prev = realBuckets.get(key) || { city, state, latSum: 0, lonSum: 0, count: 0 };
    prev.latSum += rd.latitude;
    prev.lonSum += rd.longitude;
    prev.count += 1;
    realBuckets.set(key, prev);
  }
  const realAggregatedZones = Array.from(realBuckets.values())
    .filter((b) => b.count >= K_ANON_REAL_THRESHOLD)
    .map((b) => ({
      clusterId: `real-city:${b.state}::${b.city}`,
      level: 'city' as const,
      label: `${b.city} (Verified Registered Pool)`,
      state: b.state,
      city: b.city,
      latitude: Number((b.latSum / b.count).toFixed(2)),
      longitude: Number((b.lonSum / b.count).toFixed(2)),
      count: b.count,
      source: 'real-aggregated' as const,
    }));

  return {
    level,
    zoom,
    totalMatched: filtered.length,
    clusters,
    realAggregatedZones,
    kAnonymityThreshold: K_ANON_REAL_THRESHOLD,
  };
}

export function getMapHeatmap(params: MapFilterParams) {
  const zoom = Math.max(3, Math.min(18, Math.floor(Number(params.zoom) || 5)));
  const filtered = filterSyntheticDonorsForMap(params);
  // Real donor coordinates NEVER feed heatmap cells; only synthetic coordinates are binned
  const cellDeg = zoom <= 5 ? 0.55 : zoom <= 8 ? 0.16 : zoom <= 11 ? 0.045 : 0.015;

  const cells = new Map<string, { latSum: number; lonSum: number; count: number; city: string; state: string }>();
  for (let i = 0; i < filtered.length; i++) {
    const d = filtered[i];
    const gx = Math.floor(d.latitude / cellDeg);
    const gy = Math.floor(d.longitude / cellDeg);
    const key = `${gx}:${gy}`;
    let cell = cells.get(key);
    if (!cell) {
      cell = { latSum: 0, lonSum: 0, count: 0, city: d.city || '', state: d.state || '' };
      cells.set(key, cell);
    }
    cell.latSum += d.latitude;
    cell.lonSum += d.longitude;
    cell.count += 1;
  }

  let maxCount = 1;
  for (const c of cells.values()) {
    if (c.count > maxCount) maxCount = c.count;
  }

  const points = Array.from(cells.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 450)
    .map((c) => ({
      latitude: Number((c.latSum / c.count).toFixed(4)),
      longitude: Number((c.lonSum / c.count).toFixed(4)),
      count: c.count,
      intensity: Number(Math.min(1, Math.max(0.18, c.count / maxCount)).toFixed(3)),
      city: c.city,
      state: c.state,
    }));

  return {
    zoom,
    totalPoints: filtered.length,
    cellCount: points.length,
    maxCellCount: maxCount,
    points,
  };
}

export function getRegionStatistics(params: {
  state?: string;
  city?: string;
  district?: string;
  locality?: string;
  pinCode?: string;
  bloodGroup?: string;
  q?: string;
}) {
  const syn = loadSyntheticState();
  const stateF = (params.state || '').trim().toLowerCase();
  const cityF = (params.city || '').trim().toLowerCase();
  const distF = (params.district || '').trim().toLowerCase();
  const locF = (params.locality || '').trim().toLowerCase();
  const pinF = (params.pinCode || '').trim().toLowerCase();
  const bgFilter = (params.bloodGroup || 'all').trim();
  const q = (params.q || '').trim().toLowerCase();

  const matchesScope = (item: {
    state?: string;
    city?: string;
    district?: string;
    locality?: string;
    area?: string;
    pinCode?: string;
  }) => {
    if (stateF && stateF !== 'all' && (item.state || '').toLowerCase() !== stateF) return false;
    if (distF && distF !== 'all' && (item.district || '').toLowerCase() !== distF) return false;
    if (cityF && cityF !== 'all' && (item.city || '').toLowerCase() !== cityF) return false;
    if (locF && locF !== 'all' && !(item.locality || item.area || '').toLowerCase().includes(locF)) return false;
    if (pinF && !(item.pinCode || '').toLowerCase().startsWith(pinF)) return false;
    if (q) {
      const hit =
        (item.city || '').toLowerCase().includes(q) ||
        (item.state || '').toLowerCase().includes(q) ||
        (item.district || '').toLowerCase().includes(q) ||
        (item.locality || item.area || '').toLowerCase().includes(q) ||
        (item.pinCode || '').toLowerCase().includes(q);
      if (!hit) return false;
    }
    return true;
  };

  const bgCounts = emptyBloodCounts();
  let donorCount = 0;
  let readyDonorCount = 0;

  if (syn.data.demoEnvironmentEnabled) {
    for (const d of syn.donorsWithEligibility) {
      if (!matchesScope(d)) continue;
      bgCounts[d.bloodType] = (bgCounts[d.bloodType] || 0) + 1;
      if (bgFilter !== 'all' && d.bloodType !== bgFilter) continue;
      donorCount++;
      if (d._ready) readyDonorCount++;
    }
  }

  const scopedRequests = (syn.data.demoEnvironmentEnabled ? syn.data.requests : []).filter(
    (r) => matchesScope(r) && (bgFilter === 'all' || r.bloodTypeNeeded === bgFilter)
  );
  const criticalRequestsCount = scopedRequests.filter((r) => r.urgency === 'Critical' && r.status !== 'fulfilled').length;
  const scopedOrgs = (syn.data.demoEnvironmentEnabled ? syn.data.organizations : []).filter((o) => matchesScope(o));
  const scopedCamps = (syn.data.demoEnvironmentEnabled ? syn.data.camps : []).filter((c) => matchesScope(c));

  // Real donors privacy-thresholded count for the region
  const realInScope = loadStoredDonors().filter((d) => matchesScope(d)).length;

  // City comparison leaderboard across India (top 12 cities)
  const cityAgg = new Map<
    string,
    { city: string; state: string; donors: number; readyDonors: number; universalOZero: number; requests: number; camps: number; latitude: number; longitude: number }
  >();

  if (syn.data.demoEnvironmentEnabled) {
    for (const d of syn.donorsWithEligibility) {
      const ct = d.city || 'Other';
      const st = d.state || 'India';
      const key = `${st}::${ct}`;
      let entry = cityAgg.get(key);
      if (!entry) {
        const center = syn.cityCenterMap.get(key.toLowerCase());
        entry = {
          city: ct,
          state: st,
          donors: 0,
          readyDonors: 0,
          universalOZero: 0,
          requests: 0,
          camps: 0,
          latitude: center?.latitude ?? d.latitude,
          longitude: center?.longitude ?? d.longitude,
        };
        cityAgg.set(key, entry);
      }
      entry.donors++;
      if (d._ready) entry.readyDonors++;
      if (d.bloodType === 'O-') entry.universalOZero++;
    }
    for (const r of syn.data.requests) {
      const key = `${r.state || 'India'}::${r.city || 'Other'}`;
      const entry = cityAgg.get(key);
      if (entry) entry.requests++;
    }
    for (const c of syn.data.camps) {
      const key = `${c.state || 'India'}::${c.city || 'Other'}`;
      const entry = cityAgg.get(key);
      if (entry) entry.camps++;
    }
  }

  const topCitiesComparison = Array.from(cityAgg.values())
    .sort((a, b) => b.donors - a.donors)
    .slice(0, 12);

  const regionLabel =
    cityF && cityF !== 'all'
      ? `${params.city}${params.state ? `, ${params.state}` : ''}`
      : stateF && stateF !== 'all'
      ? params.state!
      : pinF
      ? `PIN ${params.pinCode}`
      : 'India (All States & UTs)';

  const totalForDistribution = Object.values(bgCounts).reduce((a, b) => a + b, 0);
  const bloodGroupDistribution = BLOOD_TYPES.map((bg) => ({
    bloodType: bg,
    count: bgCounts[bg] || 0,
    percentage: totalForDistribution > 0 ? Number(((bgCounts[bg] / totalForDistribution) * 100).toFixed(1)) : 0,
  }));

  return {
    regionLabel,
    demoEnvironmentEnabled: syn.data.demoEnvironmentEnabled,
    donorCount,
    readyDonorCount,
    realDonorsCount: realInScope >= K_ANON_REAL_THRESHOLD ? realInScope : null,
    realDonorsSuppressedUnderThreshold: realInScope > 0 && realInScope < K_ANON_REAL_THRESHOLD,
    realRegisteredGlobalCount: loadStoredDonors().length,
    requestsCount: scopedRequests.length,
    criticalRequestsCount,
    orgsCount: scopedOrgs.length,
    campsCount: scopedCamps.length,
    bloodGroupDistribution,
    topCitiesComparison,
    upcomingCampsPreview: scopedCamps.slice(0, 6),
    recentRequestsPreview: scopedRequests.slice(0, 6),
  };
}
