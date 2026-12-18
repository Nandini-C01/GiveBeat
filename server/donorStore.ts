import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type { Donor, DonorContactRequest } from '../src/types/blood.ts';
import { buildLocationId, DEFAULT_COUNTRY_NAME, resolveCityCenter } from './locationData.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const PRIVATE_DATA_DIR = path.resolve(ROOT_DIR, '.private_data');
const DONORS_FILE = path.resolve(PRIVATE_DATA_DIR, 'donors.json');
const CONTACT_REQUESTS_FILE = path.resolve(PRIVATE_DATA_DIR, 'contact_requests.json');

export interface StoredDonorRecord extends Donor {
  privateAddress?: string;
  privatePhone?: string;
  privateEmail?: string;
}

interface DonorStoreFile {
  version: number;
  donors: StoredDonorRecord[];
}

interface ContactRequestStoreFile {
  version: number;
  requests: DonorContactRequest[];
}

function ensureDir(): void {
  if (!fs.existsSync(PRIVATE_DATA_DIR)) {
    fs.mkdirSync(PRIVATE_DATA_DIR, { recursive: true });
  }
}

function maskPrivatePhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 4) return 'Protected (Callback Request Only)';
  const last4 = digits.slice(-4);
  return digits.startsWith('91') || digits.length === 10
    ? `+91 XXXXX-X${last4}`
    : `Protected (••• ${last4})`;
}

/**
 * Non-destructive migration for previously persisted donor records.
 * Backfills India defaults, district, and normalized locationId without altering stored values.
 */
function migrateDonorRecord(raw: StoredDonorRecord): { record: StoredDonorRecord; changed: boolean } {
  let changed = false;
  const country = raw.country || DEFAULT_COUNTRY_NAME;
  if (!raw.country) changed = true;

  let state = raw.state || '';
  let district = raw.district || '';
  const city = raw.city || '';
  if (country.toLowerCase() === 'india' && (!district || !state) && city) {
    const resolved = resolveCityCenter(city);
    if (!state) {
      state = resolved.state;
      changed = true;
    }
    if (!district) {
      district = resolved.district;
      changed = true;
    }
  }
  if (!district && city) {
    district = city;
    changed = true;
  }

  const locationId =
    raw.locationId ||
    buildLocationId(country, state, district, city, raw.locality || raw.area || '', raw.pinCode || '');
  if (!raw.locationId) changed = true;

  return {
    changed,
    record: {
      ...raw,
      country,
      state,
      district,
      locationId,
    },
  };
}

export function loadStoredDonors(): StoredDonorRecord[] {
  ensureDir();
  if (!fs.existsSync(DONORS_FILE)) {
    return [];
  }
  try {
    const raw = fs.readFileSync(DONORS_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<DonorStoreFile>;
    if (Array.isArray(parsed.donors)) {
      let anyMigrated = false;
      const migrated = parsed.donors.map((d) => {
        const res = migrateDonorRecord(d);
        if (res.changed) anyMigrated = true;
        return res.record;
      });
      if (anyMigrated) {
        saveStoredDonors(migrated);
      }
      return migrated;
    }
  } catch (err) {
    console.warn('Failed to parse donors store; returning empty list.', err);
  }
  return [];
}

export function saveStoredDonors(donors: StoredDonorRecord[]): void {
  ensureDir();
  const payload: DonorStoreFile = {
    version: 2,
    donors,
  };
  const tmpFile = `${DONORS_FILE}.${crypto.randomUUID()}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(payload, null, 2), 'utf8');
  fs.renameSync(tmpFile, DONORS_FILE);
}

/**
 * Strips private exact street address, precise coordinates (~1km rounding),
 * and raw private contact details before sending donor records to any public listing.
 */
export function toPublicDonor(record: StoredDonorRecord): Donor {
  const {
    privateAddress: _privateAddress,
    privatePhone,
    privateEmail: _privateEmail,
    ...rest
  } = record;

  const localityLabel = rest.locality || rest.area || rest.city || 'Verified Locality';
  const cityLabel = rest.city ? `${localityLabel}, ${rest.city}` : localityLabel;
  const approxLat = Number((Number(rest.latitude) || 12.9716).toFixed(2));
  const approxLon = Number((Number(rest.longitude) || 77.5946).toFixed(2));

  return {
    ...rest,
    country: rest.country || DEFAULT_COUNTRY_NAME,
    area: rest.area || cityLabel,
    address: 'Locality only (Exact street address kept private)',
    latitude: approxLat,
    longitude: approxLon,
    phone: maskPrivatePhone(privatePhone || rest.phone || ''),
    email: 'Protected (Callback Relay)',
    isContactHidden: true,
    recordSource: 'real',
    isSynthetic: false,
  };
}

export function appendStoredDonor(record: StoredDonorRecord): Donor {
  const existing = loadStoredDonors();
  const next = [record, ...existing];
  saveStoredDonors(next);
  return toPublicDonor(record);
}

export function updateStoredDonorAvailability(id: string): Donor | null {
  const existing = loadStoredDonors();
  const idx = existing.findIndex((d) => d.id === id);
  if (idx < 0) return null;
  existing[idx] = {
    ...existing[idx],
    isAvailable: !existing[idx].isAvailable,
  };
  saveStoredDonors(existing);
  return toPublicDonor(existing[idx]);
}

export function loadDonorContactRequests(): DonorContactRequest[] {
  ensureDir();
  if (!fs.existsSync(CONTACT_REQUESTS_FILE)) return [];
  try {
    const raw = fs.readFileSync(CONTACT_REQUESTS_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<ContactRequestStoreFile>;
    return Array.isArray(parsed.requests) ? parsed.requests : [];
  } catch {
    return [];
  }
}

export function appendDonorContactRequest(
  reqItem: Omit<DonorContactRequest, 'id' | 'createdAt' | 'status'>
): DonorContactRequest {
  ensureDir();
  const existing = loadDonorContactRequests();
  const created: DonorContactRequest = {
    ...reqItem,
    id: `cb-${crypto.randomUUID().slice(0, 10)}`,
    status: 'forwarded',
    createdAt: new Date().toISOString(),
  };
  const next = [created, ...existing].slice(0, 500);
  const payload: ContactRequestStoreFile = { version: 1, requests: next };
  const tmpFile = `${CONTACT_REQUESTS_FILE}.${crypto.randomUUID()}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(payload, null, 2), 'utf8');
  fs.renameSync(tmpFile, CONTACT_REQUESTS_FILE);
  return created;
}
