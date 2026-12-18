import type {
  BloodBankDashboardPayload,
  BloodBankRecord,
  BloodCollectionRecord,
  BloodInventoryItem,
  BloodIssueRecord,
} from '../types/bloodBank';
import type { BloodComponent, BloodType } from '../types/blood';

export async function registerBloodBankApi(
  payload: Omit<BloodBankRecord, 'id' | 'status' | 'createdAt' | 'updatedAt'>
): Promise<{ ok: boolean; bloodBank: BloodBankRecord; message: string }> {
  const res = await fetch('/api/blood-bank/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Failed to register blood bank.');
  }
  return res.json();
}

export async function fetchBloodBankDashboardApi(token: string): Promise<BloodBankDashboardPayload> {
  const res = await fetch('/api/blood-bank/dashboard', {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Failed to load blood bank dashboard.');
  }
  return res.json();
}

export async function addBloodInventoryApi(
  token: string,
  payload: {
    bloodType: BloodType;
    component: BloodComponent;
    unitsAvailable: number;
    unitsReserved?: number;
    batchNumber: string;
    expiryDate: string;
    storageUnit: string;
  }
): Promise<{ ok: boolean; item: BloodInventoryItem }> {
  const res = await fetch('/api/blood-bank/inventory', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Failed to add inventory batch.');
  }
  return res.json();
}

export async function recordBloodCollectionApi(
  token: string,
  payload: {
    donorAlias: string;
    bloodType: BloodType;
    component: BloodComponent;
    units: number;
    collectedBy?: string;
  }
): Promise<{ ok: boolean; collection: BloodCollectionRecord }> {
  const res = await fetch('/api/blood-bank/collections', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Failed to record collection.');
  }
  return res.json();
}

export async function recordBloodIssueApi(
  token: string,
  payload: {
    hospitalName: string;
    bloodType: BloodType;
    component: BloodComponent;
    unitsIssued: number;
    notes?: string;
  }
): Promise<{ ok: boolean; issue: BloodIssueRecord }> {
  const res = await fetch('/api/blood-bank/issues', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Failed to record blood issue.');
  }
  return res.json();
}
