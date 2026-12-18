// Haversine formula to compute great-circle distance between two GPS coordinates in kilometers
export function calculateDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371; // Earth's radius in kilometers
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const d = R * c;
  return Math.round(d * 10) / 10; // 1 decimal place
}

function toRad(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

export function formatDistance(distanceKm: number): string {
  if (distanceKm < 1) {
    return `${Math.round(distanceKm * 1000)} m`;
  }
  return `${distanceKm.toFixed(1)} km`;
}

// Estimated driving travel time based on urban road speeds
export function estimateTravelTimeMinutes(distanceKm: number): number {
  // Average 30 km/h in urban emergency transit + 5 mins buffer
  const mins = Math.round((distanceKm / 30) * 60) + 5;
  return Math.max(5, mins);
}

// Default India hub reference coordinates (Bengaluru hub — never foreign defaults)
export const DEFAULT_INDIA_CENTER = {
  name: 'Give Beat Bengaluru Central Hub',
  address: 'Victoria Trauma Wing, Kalasipalya, Bengaluru, Karnataka 560002',
  latitude: 12.9716,
  longitude: 77.5946,
};

export const METRO_CENTER = DEFAULT_INDIA_CENTER;

// Indian sample referral hospitals & blood center hubs (no foreign defaults)
export const INDIAN_HOSPITALS = [
  {
    id: 'hosp-blr-1',
    name: 'Civic Victoria Trauma & Blood Center',
    hospitalType: 'Government' as const,
    hasInHouseBloodBank: true,
    address: 'Fort Road, Kalasipalya, Bengaluru',
    state: 'Karnataka',
    district: 'Bengaluru Urban',
    city: 'Bengaluru',
    area: 'Basavanagudi',
    pinCode: '560004',
    latitude: 12.9636,
    longitude: 77.5756,
    phone: '+91 80 2670 1150',
  },
  {
    id: 'hosp-blr-2',
    name: '[DEMO] Indiranagar Multi-Specialty & Platelet Unit',
    hospitalType: 'Private' as const,
    hasInHouseBloodBank: true,
    address: '100 Feet Road, Indiranagar, Bengaluru',
    state: 'Karnataka',
    district: 'Bengaluru Urban',
    city: 'Bengaluru',
    area: 'Indiranagar',
    pinCode: '560038',
    latitude: 12.9784,
    longitude: 77.6408,
    phone: '+91 80 2528 4100',
  },
  {
    id: 'hosp-mum-1',
    name: '[DEMO] Sahyadri Civic Care & Blood Center',
    hospitalType: 'Trust / Charitable' as const,
    hasInHouseBloodBank: true,
    address: 'Dr. Ambedkar Road, Parel, Mumbai',
    state: 'Maharashtra',
    district: 'Mumbai',
    city: 'Mumbai',
    area: 'Lower Parel',
    pinCode: '400013',
    latitude: 18.9977,
    longitude: 72.8376,
    phone: '+91 22 2413 6051',
  },
  {
    id: 'hosp-hyd-1',
    name: '[DEMO] Deccan Critical Care & Transfusion Hub',
    hospitalType: 'Private' as const,
    hasInHouseBloodBank: true,
    address: 'Road No. 1, Banjara Hills, Hyderabad',
    state: 'Telangana',
    district: 'Hyderabad',
    city: 'Hyderabad',
    area: 'Banjara Hills',
    pinCode: '500034',
    latitude: 17.4156,
    longitude: 78.4347,
    phone: '+91 40 2335 8800',
  },
  {
    id: 'hosp-che-1',
    name: '[DEMO] Coromandel Teaching Medical Hospital',
    hospitalType: 'Teaching / Medical College' as const,
    hasInHouseBloodBank: true,
    address: 'Sardar Patel Road, Adyar, Chennai',
    state: 'Tamil Nadu',
    district: 'Chennai',
    city: 'Chennai',
    area: 'Adyar',
    pinCode: '600020',
    latitude: 13.0012,
    longitude: 80.2565,
    phone: '+91 44 2441 7200',
  },
  {
    id: 'hosp-del-1',
    name: '[DEMO] Indraprastha Emergency Trauma Care',
    hospitalType: 'Government' as const,
    hasInHouseBloodBank: true,
    address: 'Ansari Nagar West, Hauz Khas, Delhi',
    state: 'Delhi',
    district: 'New Delhi',
    city: 'Delhi',
    area: 'Hauz Khas',
    pinCode: '110016',
    latitude: 28.5494,
    longitude: 77.2001,
    phone: '+91 11 2658 8500',
  },
];

export const LOCAL_HOSPITALS = INDIAN_HOSPITALS;

