import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type {
  BloodBankDashboardPayload,
  BloodBankRecord,
  BloodCollectionRecord,
  BloodInventoryItem,
  BloodIssueRecord,
} from '../src/types/bloodBank.ts';
import type { BloodComponent, BloodType } from '../src/types/blood.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const PRIVATE_DATA_DIR = path.resolve(ROOT_DIR, '.private_data');
const BLOOD_BANKS_FILE = path.resolve(PRIVATE_DATA_DIR, 'blood_banks.json');

interface BloodBankStoreState {
  bloodBanks: BloodBankRecord[];
  inventory: BloodInventoryItem[];
  collections: BloodCollectionRecord[];
  issues: BloodIssueRecord[];
}

function ensureDir() {
  if (!fs.existsSync(PRIVATE_DATA_DIR)) {
    fs.mkdirSync(PRIVATE_DATA_DIR, { recursive: true });
  }
}

function getDefaultState(): BloodBankStoreState {
  const now = new Date().toISOString();
  const in14Days = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
  const in30Days = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
  return {
    bloodBanks: [
      {
        id: 'bb-seed-central',
        officialName: 'GiveBeat Central Regional Blood Bank',
        institutionType: 'Regional Blood Transfusion Centre',
        licenseNumber: 'BB-KA-2026-001',
        registrationNumber: 'REG-BB-9901',
        officialEmail: 'bloodbank@givebeat.org',
        officialPhone: '+91 80 4123 9900',
        emergencyDeskPhone: '+91 80 4123 9911',
        website: 'https://bloodbank.givebeat.org',
        address: '42 Richmond Road, Central Medical District',
        city: 'Bengaluru',
        state: 'Karnataka',
        pinCode: '560025',
        representativeName: 'Dr. Kavitha Rao',
        representativeRole: 'Chief Blood Bank Officer',
        representativePhone: '+91 98450 11223',
        representativeEmail: 'bloodbank@givebeat.org',
        status: 'Verified',
        createdAt: now,
        updatedAt: now,
      },
    ],
    inventory: [
      {
        id: 'INV-001',
        bloodBankId: 'bb-seed-central',
        bloodType: 'O+',
        component: 'Red Blood Cells (PRBC)',
        unitsAvailable: 24,
        unitsReserved: 4,
        batchNumber: 'B-2612-OP',
        expiryDate: in30Days,
        storageUnit: 'Cold Room A · Rack 2',
        updatedAt: now,
      },
      {
        id: 'INV-002',
        bloodBankId: 'bb-seed-central',
        bloodType: 'O-',
        component: 'Whole Blood',
        unitsAvailable: 9,
        unitsReserved: 2,
        batchNumber: 'B-2612-ON',
        expiryDate: in14Days,
        storageUnit: 'Cold Room A · Rack 1',
        updatedAt: now,
      },
      {
        id: 'INV-003',
        bloodBankId: 'bb-seed-central',
        bloodType: 'A+',
        component: 'Whole Blood',
        unitsAvailable: 14,
        unitsReserved: 0,
        batchNumber: 'B-2612-AP',
        expiryDate: in14Days,
        storageUnit: 'Agitator Incubator 1',
        updatedAt: now,
      },
    ],
    collections: [
      {
        id: 'COL-101',
        bloodBankId: 'bb-seed-central',
        donorAlias: 'Voluntary Donor #4821',
        bloodType: 'O+',
        component: 'Whole Blood',
        units: 1,
        collectionDate: now.slice(0, 10),
        collectedBy: 'Staff Nurse Meera',
        testingStatus: 'Cleared',
      },
    ],
    issues: [
      {
        id: 'ISS-201',
        bloodBankId: 'bb-seed-central',
        hospitalName: 'St. Martha Medical Centre',
        bloodType: 'O+',
        component: 'Red Blood Cells (PRBC)',
        unitsIssued: 2,
        issuedAt: now,
        issuedBy: 'Dr. Kavitha Rao',
        notes: 'Emergency surgical cross-match completed',
      },
    ],
  };
}

let cachedState: BloodBankStoreState | null = null;

export function getBloodBankStore(): BloodBankStoreState {
  if (cachedState) return cachedState;
  ensureDir();
  if (!fs.existsSync(BLOOD_BANKS_FILE)) {
    cachedState = getDefaultState();
    fs.writeFileSync(BLOOD_BANKS_FILE, JSON.stringify(cachedState, null, 2), 'utf8');
    return cachedState;
  }
  try {
    const raw = fs.readFileSync(BLOOD_BANKS_FILE, 'utf8');
    cachedState = JSON.parse(raw) as BloodBankStoreState;
    return cachedState;
  } catch {
    cachedState = getDefaultState();
    return cachedState;
  }
}

export function saveBloodBankStore(): void {
  ensureDir();
  if (cachedState) {
    fs.writeFileSync(BLOOD_BANKS_FILE, JSON.stringify(cachedState, null, 2), 'utf8');
  }
}

export function findBloodBankForUser(identifier: string): BloodBankRecord | null {
  const store = getBloodBankStore();
  const clean = identifier.trim().toLowerCase();
  return (
    store.bloodBanks.find(
      (b) =>
        b.officialEmail.toLowerCase() === clean ||
        b.representativeEmail.toLowerCase() === clean
    ) ||
    store.bloodBanks[0] ||
    null
  );
}

export function registerBloodBankApplication(
  params: Omit<BloodBankRecord, 'id' | 'status' | 'createdAt' | 'updatedAt'>
): BloodBankRecord {
  const store = getBloodBankStore();
  const now = new Date().toISOString();
  const record: BloodBankRecord = {
    ...params,
    id: `BB-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
    status: 'Pending Review',
    createdAt: now,
    updatedAt: now,
  };
  store.bloodBanks.unshift(record);
  saveBloodBankStore();
  return record;
}

export function getBloodBankDashboardPayload(bloodBankId: string): BloodBankDashboardPayload | null {
  const store = getBloodBankStore();
  const bank = store.bloodBanks.find((b) => b.id === bloodBankId);
  if (!bank) return null;
  return {
    bloodBank: bank,
    inventory: store.inventory.filter((i) => i.bloodBankId === bloodBankId),
    collections: store.collections.filter((c) => c.bloodBankId === bloodBankId),
    issues: store.issues.filter((i) => i.bloodBankId === bloodBankId),
  };
}

export function upsertBloodInventoryItem(
  bloodBankId: string,
  params: {
    bloodType: BloodType;
    component: BloodComponent;
    unitsAvailable: number;
    unitsReserved?: number;
    batchNumber: string;
    expiryDate: string;
    storageUnit: string;
  }
): BloodInventoryItem {
  const store = getBloodBankStore();
  const item: BloodInventoryItem = {
    id: `INV-${crypto.randomUUID().slice(0, 6).toUpperCase()}`,
    bloodBankId,
    bloodType: params.bloodType,
    component: params.component,
    unitsAvailable: Math.max(0, Number(params.unitsAvailable) || 0),
    unitsReserved: Math.max(0, Number(params.unitsReserved) || 0),
    batchNumber: params.batchNumber,
    expiryDate: params.expiryDate,
    storageUnit: params.storageUnit,
    updatedAt: new Date().toISOString(),
  };
  store.inventory.unshift(item);
  saveBloodBankStore();
  return item;
}

export function recordBloodCollection(
  bloodBankId: string,
  params: {
    donorAlias: string;
    bloodType: BloodType;
    component: BloodComponent;
    units: number;
    collectedBy: string;
  }
): BloodCollectionRecord {
  const store = getBloodBankStore();
  const record: BloodCollectionRecord = {
    id: `COL-${crypto.randomUUID().slice(0, 6).toUpperCase()}`,
    bloodBankId,
    donorAlias: params.donorAlias,
    bloodType: params.bloodType,
    component: params.component,
    units: Math.max(1, Number(params.units) || 1),
    collectionDate: new Date().toISOString().slice(0, 10),
    collectedBy: params.collectedBy,
    testingStatus: 'Pending Testing',
  };
  store.collections.unshift(record);
  saveBloodBankStore();
  return record;
}

export function recordBloodIssue(
  bloodBankId: string,
  params: {
    hospitalName: string;
    bloodType: BloodType;
    component: BloodComponent;
    unitsIssued: number;
    issuedBy: string;
    notes?: string;
  }
): BloodIssueRecord {
  const store = getBloodBankStore();
  const record: BloodIssueRecord = {
    id: `ISS-${crypto.randomUUID().slice(0, 6).toUpperCase()}`,
    bloodBankId,
    hospitalName: params.hospitalName,
    bloodType: params.bloodType,
    component: params.component,
    unitsIssued: Math.max(1, Number(params.unitsIssued) || 1),
    issuedAt: new Date().toISOString(),
    issuedBy: params.issuedBy,
    notes: params.notes,
  };
  store.issues.unshift(record);
  saveBloodBankStore();
  return record;
}
