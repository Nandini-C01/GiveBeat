import {
  type BloodType,
  COMPATIBLE_DONORS_FOR_RECIPIENT,
  type Donor,
  type EmergencyRequest,
  getDonorBadge,
} from '../src/types/blood.ts';
import { MAJOR_INDIA_CITIES, resolveCityCenter } from './locationData.ts';

export const DEMO_LABEL = 'Regional Network Directory';

export const SUPPORTED_DEMO_CITIES = MAJOR_INDIA_CITIES;
export type SupportedDemoCity = string;

interface CityConfig {
  city: string;
  state: string;
  district: string;
  defaultPin: string;
  center: { latitude: number; longitude: number };
  donors: Array<{
    name: string;
    bloodType: BloodType;
    age: number;
    gender: 'Male' | 'Female' | 'Other';
    weightKg: number;
    area: string;
    latOffset: number;
    lonOffset: number;
    daysAgo: number;
    totalDonations: number;
    eligibleForPlatelets: boolean;
    notes: string;
  }>;
  requests: Array<{
    codeSuffix: string;
    patientAlias: string;
    bloodTypeNeeded: BloodType;
    componentNeeded: EmergencyRequest['componentNeeded'];
    unitsNeeded: number;
    unitsFulfilled: number;
    hospitalName: string;
    hospitalAddress: string;
    latOffset: number;
    lonOffset: number;
    urgency: EmergencyRequest['urgency'];
    caseType: EmergencyRequest['caseType'];
    verificationStatus: EmergencyRequest['verificationStatus'];
    requisitionRef: string;
    notes: string;
    requiredInHours: number;
  }>;
}

const CITY_CONFIGS: Record<string, CityConfig> = {
  Bengaluru: {
    city: 'Bengaluru',
    state: 'Karnataka',
    district: 'Bengaluru Urban',
    defaultPin: '560001',
    center: { latitude: 12.9716, longitude: 77.5946 },
    donors: [
      {
        name: 'Aarav Nair',
        bloodType: 'O-',
        age: 28,
        gender: 'Male',
        weightKg: 72,
        area: 'Indiranagar 100ft Rd',
        latOffset: 0.008,
        lonOffset: 0.045,
        daysAgo: 140,
        totalDonations: 12,
        eligibleForPlatelets: true,
        notes: 'Fictional sample O- universal donor for demonstration.',
      },
      {
        name: 'Deepika Gowda (Demo)',
        bloodType: 'A+',
        age: 26,
        gender: 'Female',
        weightKg: 59,
        area: 'Jayanagar 4th Block',
        latOffset: -0.042,
        lonOffset: -0.011,
        daysAgo: 115,
        totalDonations: 6,
        eligibleForPlatelets: true,
        notes: 'Fictional sample platelet apheresis volunteer.',
      },
      {
        name: 'Karthik Rao (Demo)',
        bloodType: 'B+',
        age: 34,
        gender: 'Male',
        weightKg: 76,
        area: 'Koramangala 5th Block',
        latOffset: -0.036,
        lonOffset: 0.028,
        daysAgo: 165,
        totalDonations: 9,
        eligibleForPlatelets: true,
        notes: 'Fictional sample whole-blood donor.',
      },
      {
        name: 'Meera Deshpande (Demo)',
        bloodType: 'AB-',
        age: 31,
        gender: 'Female',
        weightKg: 61,
        area: 'Malleshwaram West',
        latOffset: 0.033,
        lonOffset: -0.024,
        daysAgo: 130,
        totalDonations: 7,
        eligibleForPlatelets: true,
        notes: 'Fictional rare AB- sample donor.',
      },
      {
        name: 'Suresh Shetty (Demo)',
        bloodType: 'O+',
        age: 39,
        gender: 'Male',
        weightKg: 81,
        area: 'Whitefield ITPL',
        latOffset: 0.014,
        lonOffset: 0.142,
        daysAgo: 35,
        totalDonations: 18,
        eligibleForPlatelets: false,
        notes: 'Fictional donor currently in 90-day post-donation cooldown.',
      },
      {
        name: 'Ananya Hegde (Demo)',
        bloodType: 'A-',
        age: 25,
        gender: 'Female',
        weightKg: 56,
        area: 'HSR Layout Sector 2',
        latOffset: -0.059,
        lonOffset: 0.044,
        daysAgo: 150,
        totalDonations: 4,
        eligibleForPlatelets: true,
        notes: 'Fictional A- donor available in Bengaluru South.',
      },
      {
        name: 'Pranav Kulkarni (Demo)',
        bloodType: 'B-',
        age: 32,
        gender: 'Male',
        weightKg: 74,
        area: 'Rajajinagar',
        latOffset: 0.021,
        lonOffset: -0.042,
        daysAgo: 122,
        totalDonations: 8,
        eligibleForPlatelets: true,
        notes: 'Fictional rare B- sample donor.',
      },
      {
        name: 'Divya Menon (Demo)',
        bloodType: 'AB+',
        age: 29,
        gender: 'Female',
        weightKg: 60,
        area: 'Yelahanka New Town',
        latOffset: 0.125,
        lonOffset: -0.014,
        daysAgo: 105,
        totalDonations: 3,
        eligibleForPlatelets: false,
        notes: 'Fictional AB+ campus community sample donor.',
      },
    ],
    requests: [
      {
        codeSuffix: 'BLR1',
        patientAlias: 'Sample Trauma Case #B1',
        bloodTypeNeeded: 'O-',
        componentNeeded: 'Whole Blood',
        unitsNeeded: 3,
        unitsFulfilled: 1,
        hospitalName: '[DEMO] Civic Victoria Trauma Center, Bengaluru',
        hospitalAddress: 'Sample Medical Campus, Kalasipalya, Bengaluru',
        latOffset: -0.008,
        lonOffset: -0.019,
        urgency: 'Critical',
        caseType: 'Trauma / Emergency',
        verificationStatus: 'verified',
        requisitionRef: 'DEMO-BLR-8101',
        notes: 'Fictional emergency scenario for O- universal blood dispatch testing.',
        requiredInHours: 2,
      },
      {
        codeSuffix: 'BLR2',
        patientAlias: '[DEMO] Sample Oncology Case #B2',
        bloodTypeNeeded: 'A-',
        componentNeeded: 'Platelets (Fresh Donor)',
        unitsNeeded: 2,
        unitsFulfilled: 0,
        hospitalName: '[DEMO] Indiranagar Multi-Specialty Hospital, Bengaluru',
        hospitalAddress: 'Sample 100 Feet Road Wing, Indiranagar, Bengaluru',
        latOffset: 0.009,
        lonOffset: 0.046,
        urgency: 'Urgent',
        caseType: 'Hematology / Oncology',
        verificationStatus: 'verified',
        requisitionRef: 'DEMO-BLR-8102',
        notes: 'DEMO DATA — NOT REAL. Simulated single-donor platelet shortage request.',
        requiredInHours: 4,
      },
      {
        codeSuffix: 'BLR3',
        patientAlias: '[DEMO] Sample Surgical Case #B3',
        bloodTypeNeeded: 'B+',
        componentNeeded: 'Red Blood Cells (PRBC)',
        unitsNeeded: 2,
        unitsFulfilled: 0,
        hospitalName: '[DEMO] Jayanagar Memorial Care, Bengaluru',
        hospitalAddress: 'Sample 4th Block Medical Block, Jayanagar, Bengaluru',
        latOffset: -0.044,
        lonOffset: -0.012,
        urgency: 'Standard',
        caseType: 'Surgical Case',
        verificationStatus: 'pending',
        requisitionRef: '',
        notes: 'DEMO DATA — NOT REAL. Mock request awaiting simulated requisition verification.',
        requiredInHours: 8,
      },
    ],
  },
  Mumbai: {
    city: 'Mumbai',
    state: 'Maharashtra',
    district: 'Mumbai',
    defaultPin: '400001',
    center: { latitude: 19.076, longitude: 72.8777 },
    donors: [
      {
        name: 'Rohan Joshi (Demo)',
        bloodType: 'O-',
        age: 30,
        gender: 'Male',
        weightKg: 74,
        area: 'Bandra West',
        latOffset: -0.016,
        lonOffset: -0.048,
        daysAgo: 155,
        totalDonations: 14,
        eligibleForPlatelets: true,
        notes: 'Fictional O- sample donor in Mumbai West.',
      },
      {
        name: 'Sneha Sawant (Demo)',
        bloodType: 'B+',
        age: 27,
        gender: 'Female',
        weightKg: 57,
        area: 'Dadar Shivaji Park',
        latOffset: -0.056,
        lonOffset: -0.039,
        daysAgo: 112,
        totalDonations: 5,
        eligibleForPlatelets: true,
        notes: 'Fictional B+ volunteer donor.',
      },
      {
        name: 'Kabir Malhotra (Demo)',
        bloodType: 'A+',
        age: 35,
        gender: 'Male',
        weightKg: 79,
        area: 'Powai Lakefront',
        latOffset: 0.043,
        lonOffset: 0.028,
        daysAgo: 175,
        totalDonations: 11,
        eligibleForPlatelets: true,
        notes: 'Fictional A+ donor eligible for SDP.',
      },
      {
        name: 'Zoya Merchant (Demo)',
        bloodType: 'AB+',
        age: 24,
        gender: 'Female',
        weightKg: 55,
        area: 'Andheri West',
        latOffset: 0.06,
        lonOffset: -0.044,
        daysAgo: 40,
        totalDonations: 4,
        eligibleForPlatelets: false,
        notes: 'Fictional donor in 90-day cooldown window.',
      },
      {
        name: 'Vikramaditya Patil (Demo)',
        bloodType: 'O+',
        age: 38,
        gender: 'Male',
        weightKg: 83,
        area: 'Thane West',
        latOffset: 0.142,
        lonOffset: 0.098,
        daysAgo: 135,
        totalDonations: 16,
        eligibleForPlatelets: true,
        notes: 'Fictional O+ rapid-response donor.',
      },
      {
        name: 'Neha Chavan (Demo)',
        bloodType: 'B-',
        age: 29,
        gender: 'Female',
        weightKg: 60,
        area: 'Lower Parel',
        latOffset: -0.082,
        lonOffset: -0.047,
        daysAgo: 128,
        totalDonations: 6,
        eligibleForPlatelets: true,
        notes: 'Fictional rare B- sample donor.',
      },
      {
        name: 'Arjun Kamath (Demo)',
        bloodType: 'A-',
        age: 33,
        gender: 'Male',
        weightKg: 73,
        area: 'Chembur East',
        latOffset: -0.024,
        lonOffset: 0.022,
        daysAgo: 148,
        totalDonations: 9,
        eligibleForPlatelets: true,
        notes: 'Fictional A- sample donor.',
      },
      {
        name: 'Farah Irani (Demo)',
        bloodType: 'AB-',
        age: 36,
        gender: 'Female',
        weightKg: 62,
        area: 'Colaba South',
        latOffset: -0.168,
        lonOffset: -0.061,
        daysAgo: 185,
        totalDonations: 10,
        eligibleForPlatelets: true,
        notes: 'Fictional rare AB- sample donor.',
      },
    ],
    requests: [
      {
        codeSuffix: 'MUM1',
        patientAlias: '[DEMO] Sample Emergency #M1',
        bloodTypeNeeded: 'B-',
        componentNeeded: 'Whole Blood',
        unitsNeeded: 2,
        unitsFulfilled: 0,
        hospitalName: '[DEMO] Parel Civic Care Hospital, Mumbai',
        hospitalAddress: 'Sample Medical Avenue, Parel, Mumbai',
        latOffset: -0.074,
        lonOffset: -0.036,
        urgency: 'Critical',
        caseType: 'Maternal / Delivery',
        verificationStatus: 'verified',
        requisitionRef: 'DEMO-MUM-7201',
        notes: 'DEMO DATA — NOT REAL. Simulated rare B- maternal emergency request.',
        requiredInHours: 2,
      },
      {
        codeSuffix: 'MUM2',
        patientAlias: '[DEMO] Sample Cardiac Case #M2',
        bloodTypeNeeded: 'O+',
        componentNeeded: 'Platelets (Fresh Donor)',
        unitsNeeded: 2,
        unitsFulfilled: 1,
        hospitalName: '[DEMO] Bandra Coastal Medical Center, Mumbai',
        hospitalAddress: 'Sample Reclamation Road, Bandra West, Mumbai',
        latOffset: -0.021,
        lonOffset: -0.049,
        urgency: 'Urgent',
        caseType: 'Surgical Case',
        verificationStatus: 'verified',
        requisitionRef: 'DEMO-MUM-7202',
        notes: 'DEMO DATA — NOT REAL. Fictional post-surgical fresh platelet request.',
        requiredInHours: 5,
      },
      {
        codeSuffix: 'MUM3',
        patientAlias: '[DEMO] Sample ICU Case #M3',
        bloodTypeNeeded: 'AB-',
        componentNeeded: 'Fresh Frozen Plasma',
        unitsNeeded: 2,
        unitsFulfilled: 0,
        hospitalName: '[DEMO] Powai Health Institute, Mumbai',
        hospitalAddress: 'Sample Central Ave, Hiranandani, Mumbai',
        latOffset: 0.044,
        lonOffset: 0.031,
        urgency: 'Urgent',
        caseType: 'ICU Critical',
        verificationStatus: 'pending',
        requisitionRef: '',
        notes: 'DEMO DATA — NOT REAL. Fictional plasma request pending desk confirmation.',
        requiredInHours: 6,
      },
    ],
  },
  Hyderabad: {
    city: 'Hyderabad',
    state: 'Telangana',
    district: 'Hyderabad',
    defaultPin: '500001',
    center: { latitude: 17.385, longitude: 78.4867 },
    donors: [
      {
        name: 'Siddharth Reddy (Demo)',
        bloodType: 'O+',
        age: 29,
        gender: 'Male',
        weightKg: 77,
        area: 'Banjara Hills',
        latOffset: 0.031,
        lonOffset: -0.041,
        daysAgo: 145,
        totalDonations: 10,
        eligibleForPlatelets: true,
        notes: 'Fictional O+ donor in central Hyderabad.',
      },
      {
        name: 'Harika Rao (Demo)',
        bloodType: 'O-',
        age: 26,
        gender: 'Female',
        weightKg: 58,
        area: 'Jubilee Hills',
        latOffset: 0.046,
        lonOffset: -0.079,
        daysAgo: 132,
        totalDonations: 8,
        eligibleForPlatelets: true,
        notes: 'Fictional universal O- sample donor.',
      },
      {
        name: 'Mohammed Azeem (Demo)',
        bloodType: 'B+',
        age: 34,
        gender: 'Male',
        weightKg: 75,
        area: 'HITEC City Madhapur',
        latOffset: 0.062,
        lonOffset: -0.105,
        daysAgo: 118,
        totalDonations: 7,
        eligibleForPlatelets: true,
        notes: 'Fictional B+ tech-corridor donor.',
      },
      {
        name: 'Kavya Goud (Demo)',
        bloodType: 'A+',
        age: 25,
        gender: 'Female',
        weightKg: 54,
        area: 'Secunderabad Parade Ground',
        latOffset: 0.056,
        lonOffset: 0.014,
        daysAgo: 25,
        totalDonations: 3,
        eligibleForPlatelets: false,
        notes: 'Fictional donor currently in 90-day recovery window.',
      },
      {
        name: 'Teja Varma (Demo)',
        bloodType: 'A-',
        age: 37,
        gender: 'Male',
        weightKg: 80,
        area: 'Gachibowli',
        latOffset: 0.055,
        lonOffset: -0.138,
        daysAgo: 162,
        totalDonations: 15,
        eligibleForPlatelets: true,
        notes: 'Fictional A- donor.',
      },
      {
        name: 'Lakshmi Devi (Demo)',
        bloodType: 'B-',
        age: 31,
        gender: 'Female',
        weightKg: 60,
        area: 'Kukatpally KPHB',
        latOffset: 0.109,
        lonOffset: -0.095,
        daysAgo: 121,
        totalDonations: 6,
        eligibleForPlatelets: true,
        notes: 'Fictional rare B- sample donor.',
      },
      {
        name: 'Nikhil Sharma (Demo)',
        bloodType: 'AB+',
        age: 28,
        gender: 'Male',
        weightKg: 71,
        area: 'Begumpet',
        latOffset: 0.059,
        lonOffset: -0.022,
        daysAgo: 102,
        totalDonations: 4,
        eligibleForPlatelets: true,
        notes: 'Fictional AB+ platelet donor.',
      },
      {
        name: 'Swathi Naidu (Demo)',
        bloodType: 'AB-',
        age: 33,
        gender: 'Female',
        weightKg: 63,
        area: 'LB Nagar',
        latOffset: -0.039,
        lonOffset: 0.063,
        daysAgo: 140,
        totalDonations: 9,
        eligibleForPlatelets: true,
        notes: 'Fictional rare AB- sample donor.',
      },
    ],
    requests: [
      {
        codeSuffix: 'HYD1',
        patientAlias: '[DEMO] Sample Emergency #H1',
        bloodTypeNeeded: 'O-',
        componentNeeded: 'Whole Blood',
        unitsNeeded: 2,
        unitsFulfilled: 0,
        hospitalName: '[DEMO] Jubilee Hills Trauma Institute, Hyderabad',
        hospitalAddress: 'Sample Road No. 36, Jubilee Hills, Hyderabad',
        latOffset: 0.047,
        lonOffset: -0.075,
        urgency: 'Critical',
        caseType: 'Trauma / Emergency',
        verificationStatus: 'verified',
        requisitionRef: 'DEMO-HYD-6401',
        notes: 'DEMO DATA — NOT REAL. Fictional O- trauma request for prototype testing.',
        requiredInHours: 2,
      },
      {
        codeSuffix: 'HYD2',
        patientAlias: '[DEMO] Sample Pediatric Case #H2',
        bloodTypeNeeded: 'B+',
        componentNeeded: 'Platelets (Fresh Donor)',
        unitsNeeded: 2,
        unitsFulfilled: 1,
        hospitalName: '[DEMO] Banjara Care Children Hospital, Hyderabad',
        hospitalAddress: 'Sample Road No. 12, Banjara Hills, Hyderabad',
        latOffset: 0.029,
        lonOffset: -0.043,
        urgency: 'Urgent',
        caseType: 'Pediatric Care',
        verificationStatus: 'verified',
        requisitionRef: 'DEMO-HYD-6402',
        notes: 'DEMO DATA — NOT REAL. Simulated dengue platelet support request.',
        requiredInHours: 3,
      },
    ],
  },
  Chennai: {
    city: 'Chennai',
    state: 'Tamil Nadu',
    district: 'Chennai',
    defaultPin: '600001',
    center: { latitude: 13.0827, longitude: 80.2707 },
    donors: [
      {
        name: 'Aravind Subramanian (Demo)',
        bloodType: 'O-',
        age: 31,
        gender: 'Male',
        weightKg: 75,
        area: 'Adyar Gandhi Nagar',
        latOffset: -0.076,
        lonOffset: -0.014,
        daysAgo: 150,
        totalDonations: 13,
        eligibleForPlatelets: true,
        notes: 'Fictional universal O- donor in Chennai South.',
      },
      {
        name: 'Janani Krishnan (Demo)',
        bloodType: 'A+',
        age: 26,
        gender: 'Female',
        weightKg: 57,
        area: 'T. Nagar Pondy Bazaar',
        latOffset: -0.041,
        lonOffset: -0.036,
        daysAgo: 124,
        totalDonations: 7,
        eligibleForPlatelets: true,
        notes: 'Fictional A+ regular volunteer.',
      },
      {
        name: 'Prakash Natarajan (Demo)',
        bloodType: 'B+',
        age: 36,
        gender: 'Male',
        weightKg: 79,
        area: 'Anna Nagar East',
        latOffset: 0.004,
        lonOffset: -0.056,
        daysAgo: 138,
        totalDonations: 11,
        eligibleForPlatelets: true,
        notes: 'Fictional B+ donor.',
      },
      {
        name: 'Keerthana Balasubramanian (Demo)',
        bloodType: 'A-',
        age: 24,
        gender: 'Female',
        weightKg: 55,
        area: 'Velachery Bypass',
        latOffset: -0.104,
        lonOffset: -0.049,
        daysAgo: 112,
        totalDonations: 4,
        eligibleForPlatelets: true,
        notes: 'Fictional A- donor.',
      },
      {
        name: 'Vigneshwaran Raj (Demo)',
        bloodType: 'O+',
        age: 40,
        gender: 'Male',
        weightKg: 84,
        area: 'Mylapore Luz',
        latOffset: -0.049,
        lonOffset: -0.004,
        daysAgo: 20,
        totalDonations: 21,
        eligibleForPlatelets: false,
        notes: 'Fictional veteran donor currently in cooldown.',
      },
      {
        name: 'Nithya Venkatesh (Demo)',
        bloodType: 'B-',
        age: 29,
        gender: 'Female',
        weightKg: 59,
        area: 'Nungambakkam',
        latOffset: -0.022,
        lonOffset: -0.029,
        daysAgo: 165,
        totalDonations: 8,
        eligibleForPlatelets: true,
        notes: 'Fictional rare B- sample donor.',
      },
      {
        name: 'Sathish Kumar (Demo)',
        bloodType: 'AB+',
        age: 33,
        gender: 'Male',
        weightKg: 72,
        area: 'OMR Thoraipakkam',
        latOffset: -0.141,
        lonOffset: -0.036,
        daysAgo: 109,
        totalDonations: 5,
        eligibleForPlatelets: true,
        notes: 'Fictional AB+ donor.',
      },
      {
        name: 'Divyadharshini S (Demo)',
        bloodType: 'AB-',
        age: 28,
        gender: 'Female',
        weightKg: 58,
        area: 'Guindy Industrial Hub',
        latOffset: -0.072,
        lonOffset: -0.055,
        daysAgo: 144,
        totalDonations: 6,
        eligibleForPlatelets: true,
        notes: 'Fictional rare AB- donor.',
      },
    ],
    requests: [
      {
        codeSuffix: 'CHN1',
        patientAlias: '[DEMO] Sample Emergency #C1',
        bloodTypeNeeded: 'A-',
        componentNeeded: 'Whole Blood',
        unitsNeeded: 2,
        unitsFulfilled: 0,
        hospitalName: '[DEMO] Adyar General Medical Center, Chennai',
        hospitalAddress: 'Sample Sardar Patel Rd, Adyar, Chennai',
        latOffset: -0.074,
        lonOffset: -0.019,
        urgency: 'Critical',
        caseType: 'Trauma / Emergency',
        verificationStatus: 'verified',
        requisitionRef: 'DEMO-CHN-5301',
        notes: 'DEMO DATA — NOT REAL. Simulated A- emergency unit request.',
        requiredInHours: 2,
      },
      {
        codeSuffix: 'CHN2',
        patientAlias: '[DEMO] Sample Hematology Case #C2',
        bloodTypeNeeded: 'AB+',
        componentNeeded: 'Platelets (Fresh Donor)',
        unitsNeeded: 2,
        unitsFulfilled: 0,
        hospitalName: '[DEMO] Anna Nagar Care Institute, Chennai',
        hospitalAddress: 'Sample 2nd Avenue, Anna Nagar, Chennai',
        latOffset: 0.005,
        lonOffset: -0.058,
        urgency: 'Urgent',
        caseType: 'Hematology / Oncology',
        verificationStatus: 'verified',
        requisitionRef: 'DEMO-CHN-5302',
        notes: 'DEMO DATA — NOT REAL. Fictional platelet apheresis demonstration request.',
        requiredInHours: 4,
      },
    ],
  },
};

const SAMPLE_FIRST_NAMES = [
  'Rohan Verma',
  'Priya Nair',
  'Vikram Singh',
  'Ananya Sen',
  'Aditya Patel',
  'Neha Deshmukh',
  'Sanjay Krishnan',
  'Meera Iyer',
];

const BLOOD_ROTATION: BloodType[] = ['O-', 'A+', 'B+', 'O+', 'A-', 'B-', 'AB+', 'AB-'];

function buildDynamicCityConfig(cityInput: string): CityConfig {
  const resolved = resolveCityCenter(cityInput);
  const locs = resolved.localities;
  const codePrefix = resolved.city.replace(/[^a-zA-Z]/g, '').slice(0, 3).toUpperCase() || 'IND';

  const donors = BLOOD_ROTATION.map((bt, idx) => {
    const loc = locs.length > 0 ? locs[idx % locs.length] : null;
    const latOffset = loc ? Number((loc.latitude - resolved.latitude).toFixed(4)) : Number(((idx - 3.5) * 0.012).toFixed(4));
    const lonOffset = loc ? Number((loc.longitude - resolved.longitude).toFixed(4)) : Number((((idx % 4) - 1.5) * 0.015).toFixed(4));
    return {
      name: `${SAMPLE_FIRST_NAMES[idx % SAMPLE_FIRST_NAMES.length]} (Demo)`,
      bloodType: bt,
      age: 24 + idx * 2,
      gender: (idx % 2 === 0 ? 'Male' : 'Female') as 'Male' | 'Female',
      weightKg: idx % 2 === 0 ? 72 : 58,
      area: loc ? loc.name : `${resolved.city} Central`,
      latOffset,
      lonOffset,
      daysAgo: idx === 3 ? 30 : 115 + idx * 9,
      totalDonations: 4 + idx * 2,
      eligibleForPlatelets: idx !== 3,
      notes: `Fictional ${bt} sample donor in ${loc ? loc.name : resolved.city}, ${resolved.state}.`,
    };
  });

  const loc0 = locs[0];
  const loc1 = locs[1] || locs[0];
  const requests: CityConfig['requests'] = [
    {
      codeSuffix: `${codePrefix}1`,
      patientAlias: `[DEMO] Sample Trauma Case #${codePrefix}1`,
      bloodTypeNeeded: 'O-',
      componentNeeded: 'Whole Blood',
      unitsNeeded: 2,
      unitsFulfilled: 0,
      hospitalName: `[DEMO] ${resolved.city} Civil General & Trauma Hospital`,
      hospitalAddress: `Sample Medical Campus, ${loc0 ? loc0.name : 'Central'}, ${resolved.city}`,
      latOffset: loc0 ? Number((loc0.latitude - resolved.latitude).toFixed(4)) : 0.008,
      lonOffset: loc0 ? Number((loc0.longitude - resolved.longitude).toFixed(4)) : -0.006,
      urgency: 'Critical',
      caseType: 'Trauma / Emergency',
      verificationStatus: 'verified',
      requisitionRef: `DEMO-${codePrefix}-9101`,
      notes: `DEMO DATA — NOT REAL. Fictional O- trauma request for ${resolved.city}, ${resolved.state}.`,
      requiredInHours: 2,
    },
    {
      codeSuffix: `${codePrefix}2`,
      patientAlias: `Sample Oncology Case #${codePrefix}2`,
      bloodTypeNeeded: 'B+',
      componentNeeded: 'Platelets (Fresh Donor)',
      unitsNeeded: 2,
      unitsFulfilled: 1,
      hospitalName: `${resolved.city} Multi-Specialty Blood Center`,
      hospitalAddress: `Sample Health Corridor, ${loc1 ? loc1.name : 'City Center'}, ${resolved.city}`,
      latOffset: loc1 ? Number((loc1.latitude - resolved.latitude).toFixed(4)) : -0.01,
      lonOffset: loc1 ? Number((loc1.longitude - resolved.longitude).toFixed(4)) : 0.011,
      urgency: 'Urgent',
      caseType: 'Hematology / Oncology',
      verificationStatus: 'verified',
      requisitionRef: `REQ-${codePrefix}-9102`,
      notes: `Simulated platelet support scenario in ${resolved.city}.`,
      requiredInHours: 4,
    },
  ];

  return {
    city: resolved.city,
    state: resolved.state,
    district: resolved.district,
    defaultPin: resolved.pinCode,
    center: { latitude: resolved.latitude, longitude: resolved.longitude },
    donors,
    requests,
  };
}

function buildCityPayload(config: CityConfig, nowMs: number): { donors: Donor[]; requests: EmergencyRequest[] } {
  const slugCity = config.city.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const donors: Donor[] = config.donors.map((d, idx) => {
    const lastDate = new Date(nowMs - d.daysAgo * 86400000).toISOString().split('T')[0];
    const isCooldown = d.daysAgo < 90;
    return {
      id: `demo-donor-${slugCity}-${idx + 1}`,
      name: d.name,
      bloodType: d.bloodType,
      // Privacy: hide all private donor contact details in demo listings
      phone: 'Protected (Callback Relay)',
      email: 'protected@givebeat.local',
      age: d.age,
      gender: d.gender,
      weightKg: d.weightKg,
      country: 'India',
      state: config.state,
      district: config.district,
      city: config.city,
      locality: d.area,
      pinCode: config.defaultPin,
      area: `${d.area}, ${config.city}`,
      address: 'Approximate locality zone (exact address kept private)',
      latitude: Number((config.center.latitude + d.latOffset).toFixed(2)),
      longitude: Number((config.center.longitude + d.lonOffset).toFixed(2)),
      lastDonationDate: lastDate,
      isAvailable: !isCooldown,
      totalDonations: d.totalDonations,
      streakCount: Math.max(1, Math.min(d.totalDonations, Math.ceil(d.totalDonations / 3))),
      eligibleForPlatelets: d.eligibleForPlatelets,
      registeredAt: '2025-01-15',
      badgeLevel: getDonorBadge(d.totalDonations),
      medicalChecklist: {
        weightValid: true,
        ageValid: true,
        noRecentTattoo: true,
        noRecentSurgery: true,
        healthyToday: true,
      },
      impactLogs: [],
      notes: `${DEMO_LABEL} · ${d.notes}`,
      dataSource: 'demo',
      demoLabel: DEMO_LABEL,
      isContactHidden: true,
    };
  });

  const requests: EmergencyRequest[] = config.requests.map((r, idx) => ({
    id: `demo-req-${slugCity}-${idx + 1}`,
    requestCode: `DEMO-${r.codeSuffix}`,
    patientName: r.patientAlias,
    bloodTypeNeeded: r.bloodTypeNeeded,
    componentNeeded: r.componentNeeded,
    unitsNeeded: r.unitsNeeded,
    unitsFulfilled: r.unitsFulfilled,
    hospitalName: r.hospitalName,
    hospitalAddress: r.hospitalAddress,
    hospitalContact: 'Hospital Transfusion Desk',
    country: 'India',
    state: config.state,
    district: config.district,
    city: config.city,
    area: config.donors[idx]?.area || config.city,
    pinCode: config.defaultPin,
    latitude: Number((config.center.latitude + r.latOffset).toFixed(4)),
    longitude: Number((config.center.longitude + r.lonOffset).toFixed(4)),
    urgency: r.urgency,
    caseType: r.caseType,
    contactPerson: 'Duty Coordinator',
    contactPhone: 'Hidden (Demo Mode)',
    verificationStatus: r.verificationStatus,
    requisitionRef: r.requisitionRef,
    verifiedBy: r.verificationStatus === 'verified' ? `${config.city} Demo Desk` : undefined,
    notes: r.notes,
    createdAt: new Date(nowMs - (idx + 1) * 18 * 60 * 1000).toISOString(),
    requiredBy: new Date(nowMs + r.requiredInHours * 60 * 60 * 1000).toISOString(),
    status: 'active',
    notifiedCount: 0,
    responses: [],
    broadcastHistory: [],
    dataSource: 'demo',
    demoLabel: DEMO_LABEL,
  }));

  return { donors, requests };
}

export function getDemoRegionalDataset(params: {
  city?: string;
  bloodGroup?: string;
}): {
  dataSource: 'demo';
  demoLabel: string;
  city: string;
  state: string;
  district: string;
  supportedCities: readonly string[];
  bloodGroupFilter: string;
  compatibleDonorGroups: BloodType[] | null;
  center: { latitude: number; longitude: number };
  donors: Donor[];
  requests: EmergencyRequest[];
  generatedAt: string;
} {
  const nowMs = Date.now();
  const rawCity = (params.city || 'Bengaluru').trim();
  const isAllCities = rawCity.toLowerCase() === 'all' || rawCity.toLowerCase() === 'all cities';

  const getCityConfig = (name: string): CityConfig => {
    const exactKey = Object.keys(CITY_CONFIGS).find((k) => k.toLowerCase() === name.toLowerCase());
    if (exactKey) return CITY_CONFIGS[exactKey];
    return buildDynamicCityConfig(name);
  };

  const targetConfigs = isAllCities
    ? SUPPORTED_DEMO_CITIES.map((c) => getCityConfig(c))
    : [getCityConfig(rawCity)];

  let allDonors: Donor[] = [];
  let allRequests: EmergencyRequest[] = [];
  for (const cfg of targetConfigs) {
    const built = buildCityPayload(cfg, nowMs);
    allDonors = allDonors.concat(built.donors);
    allRequests = allRequests.concat(built.requests);
  }

  const rawBg = (params.bloodGroup || 'all').trim() as BloodType | 'all';
  const isSpecificGroup =
    rawBg !== 'all' && Object.prototype.hasOwnProperty.call(COMPATIBLE_DONORS_FOR_RECIPIENT, rawBg);

  const compatibleGroups = isSpecificGroup
    ? COMPATIBLE_DONORS_FOR_RECIPIENT[rawBg as BloodType]
    : null;

  if (compatibleGroups) {
    allDonors = allDonors.filter((d) => compatibleGroups.includes(d.bloodType));
    allRequests = allRequests.filter((r) => r.bloodTypeNeeded === rawBg);
  }

  const center = isAllCities
    ? CITY_CONFIGS.Bengaluru.center
    : targetConfigs[0].center;

  return {
    dataSource: 'demo',
    demoLabel: DEMO_LABEL,
    city: isAllCities ? 'All 12 Indian Hub Cities' : targetConfigs[0].city,
    state: isAllCities ? 'India' : targetConfigs[0].state,
    district: isAllCities ? 'Pan-India Hubs' : targetConfigs[0].district,
    supportedCities: SUPPORTED_DEMO_CITIES,
    bloodGroupFilter: isSpecificGroup ? rawBg : 'all',
    compatibleDonorGroups: compatibleGroups,
    center,
    donors: allDonors,
    requests: allRequests,
    generatedAt: new Date(nowMs).toISOString(),
  };
}
