import type { BloodComponent, BloodType } from './blood';

export type BloodBankVerificationStatus = 'Pending Review' | 'Verified' | 'Rejected' | 'Suspended';

export interface BloodBankRecord {
  id: string;
  officialName: string;
  institutionType: 'Standalone Licensed Blood Bank' | 'Regional Blood Transfusion Centre' | 'Red Cross Blood Centre' | 'Charitable Blood Centre';
  licenseNumber: string;
  registrationNumber: string;
  officialEmail: string;
  officialPhone: string;
  emergencyDeskPhone?: string;
  website?: string;
  address: string;
  city: string;
  state: string;
  pinCode: string;
  representativeName: string;
  representativeRole: string;
  representativePhone: string;
  representativeEmail: string;
  status: BloodBankVerificationStatus;
  createdAt: string;
  updatedAt: string;
}

export interface BloodInventoryItem {
  id: string;
  bloodBankId: string;
  bloodType: BloodType;
  component: BloodComponent;
  unitsAvailable: number;
  unitsReserved: number;
  batchNumber: string;
  expiryDate: string;
  storageUnit: string;
  updatedAt: string;
}

export interface BloodCollectionRecord {
  id: string;
  bloodBankId: string;
  donorAlias: string;
  bloodType: BloodType;
  component: BloodComponent;
  units: number;
  collectionDate: string;
  collectedBy: string;
  testingStatus: 'Pending Testing' | 'Cleared' | 'Quarantined';
}

export interface BloodIssueRecord {
  id: string;
  bloodBankId: string;
  hospitalName: string;
  bloodType: BloodType;
  component: BloodComponent;
  unitsIssued: number;
  issuedAt: string;
  issuedBy: string;
  notes?: string;
}

export interface BloodBankDashboardPayload {
  bloodBank: BloodBankRecord;
  inventory: BloodInventoryItem[];
  collections: BloodCollectionRecord[];
  issues: BloodIssueRecord[];
}
