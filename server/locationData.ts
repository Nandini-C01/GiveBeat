export interface LocalityEntry {
  name: string;
  latitude: number;
  longitude: number;
  pinCode?: string;
  district?: string;
}

export interface CityEntry {
  name: string;
  district: string;
  latitude: number;
  longitude: number;
  localities: LocalityEntry[];
}

export interface StateEntry {
  name: string;
  type: 'State' | 'Union Territory' | 'Region';
  cities: CityEntry[];
}

export interface CountryEntry {
  name: string;
  code: string;
  phonePlaceholder: string;
  postalLabel: string;
  postalPlaceholder: string;
  postalHint: string;
  postalPattern: string;
  states: StateEntry[];
}

export interface NormalizedLocationRecord {
  locationId: string;
  country: string;
  state: string;
  district: string;
  city: string;
  locality: string;
  pinCode: string;
  latitude: number;
  longitude: number;
  manualLocationEntry: boolean;
}

function dedupeLocalities(list: LocalityEntry[]): LocalityEntry[] {
  const seen = new Set<string>();
  const result: LocalityEntry[] = [];
  for (const item of list) {
    const key = item.name.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push({
      name: item.name.trim(),
      latitude: item.latitude,
      longitude: item.longitude,
      ...(item.pinCode ? { pinCode: item.pinCode } : {}),
      ...(item.district ? { district: item.district.trim() } : {}),
    });
  }
  return result;
}

function dedupeCities(list: CityEntry[]): CityEntry[] {
  const seen = new Set<string>();
  const result: CityEntry[] = [];
  for (const item of list) {
    const key = item.name.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push({
      name: item.name.trim(),
      district: (item.district || item.name).trim(),
      latitude: item.latitude,
      longitude: item.longitude,
      localities: dedupeLocalities(item.localities),
    });
  }
  return result;
}

const INDIA_STATES: StateEntry[] = [
  {
    name: 'Andhra Pradesh',
    type: 'State',
    cities: dedupeCities([
      {
        name: 'Visakhapatnam',
        district: 'Visakhapatnam',
        latitude: 17.6868,
        longitude: 83.2185,
        localities: [
          { name: 'MVP Colony', latitude: 17.7418, longitude: 83.3323, pinCode: '530017' },
          { name: 'Dwaraka Nagar', latitude: 17.7285, longitude: 83.3086, pinCode: '530016' },
          { name: 'Madhurawada', latitude: 17.8184, longitude: 83.3563, pinCode: '530048' },
          { name: 'Gajuwaka', latitude: 17.6905, longitude: 83.2096, pinCode: '530026' },
          { name: 'Seethammadhara', latitude: 17.7402, longitude: 83.3102, pinCode: '530013' },
          { name: 'Siripuram', latitude: 17.7196, longitude: 83.3156, pinCode: '530003' },
        ],
      },
      {
        name: 'Vijayawada',
        district: 'NTR',
        latitude: 16.5062,
        longitude: 80.648,
        localities: [
          { name: 'Benz Circle', latitude: 16.4979, longitude: 80.6542, pinCode: '520010' },
          { name: 'Patamata', latitude: 16.4945, longitude: 80.6691, pinCode: '520010' },
          { name: 'Governorpet', latitude: 16.5125, longitude: 80.6305, pinCode: '520002' },
          { name: 'Moghalrajpuram', latitude: 16.5038, longitude: 80.6476, pinCode: '520010' },
        ],
      },
      {
        name: 'Guntur',
        district: 'Guntur',
        latitude: 16.3067,
        longitude: 80.4365,
        localities: [
          { name: 'Brodipet', latitude: 16.3055, longitude: 80.436, pinCode: '522002' },
          { name: 'Arundelpet', latitude: 16.3031, longitude: 80.4408, pinCode: '522002' },
        ],
      },
      {
        name: 'Tirupati',
        district: 'Tirupati',
        latitude: 13.6288,
        longitude: 79.4192,
        localities: [
          { name: 'Balaji Colony', latitude: 13.6275, longitude: 79.4136, pinCode: '517502' },
          { name: 'MR Palli', latitude: 13.6194, longitude: 79.4098, pinCode: '517502' },
        ],
      },
      {
        name: 'Kakinada',
        district: 'Kakinada',
        latitude: 16.9891,
        longitude: 82.2475,
        localities: [
          { name: 'Sarpavaram', latitude: 16.9998, longitude: 82.2422, pinCode: '533005' },
          { name: 'Jagannaickpur', latitude: 16.9424, longitude: 82.2381, pinCode: '533002' },
        ],
      },
    ]),
  },
  {
    name: 'Arunachal Pradesh',
    type: 'State',
    cities: dedupeCities([
      {
        name: 'Itanagar',
        district: 'Papum Pare',
        latitude: 27.0844,
        longitude: 93.6053,
        localities: [
          { name: 'Ganga Market', latitude: 27.097, longitude: 93.615, pinCode: '791111' },
          { name: 'Naharlagun', latitude: 27.105, longitude: 93.695, pinCode: '791110' },
        ],
      },
      { name: 'Pasighat', district: 'East Siang', latitude: 28.066, longitude: 95.326, localities: [] },
      { name: 'Tawang', district: 'Tawang', latitude: 27.586, longitude: 91.8594, localities: [] },
    ]),
  },
  {
    name: 'Assam',
    type: 'State',
    cities: dedupeCities([
      {
        name: 'Guwahati',
        district: 'Kamrup Metropolitan',
        latitude: 26.1445,
        longitude: 91.7362,
        localities: [
          { name: 'Dispur', latitude: 26.1433, longitude: 91.7898, pinCode: '781006' },
          { name: 'GS Road', latitude: 26.157, longitude: 91.773, pinCode: '781005' },
          { name: 'Beltola', latitude: 26.126, longitude: 91.797, pinCode: '781028' },
          { name: 'Zoo Road', latitude: 26.173, longitude: 91.779, pinCode: '781024' },
          { name: 'Maligaon', latitude: 26.159, longitude: 91.694, pinCode: '781011' },
        ],
      },
      { name: 'Silchar', district: 'Cachar', latitude: 24.8333, longitude: 92.7789, localities: [] },
      { name: 'Dibrugarh', district: 'Dibrugarh', latitude: 27.4728, longitude: 94.912, localities: [] },
      { name: 'Jorhat', district: 'Jorhat', latitude: 26.7509, longitude: 94.2037, localities: [] },
    ]),
  },
  {
    name: 'Bihar',
    type: 'State',
    cities: dedupeCities([
      {
        name: 'Patna',
        district: 'Patna',
        latitude: 25.5941,
        longitude: 85.1376,
        localities: [
          { name: 'Boring Road', latitude: 25.6164, longitude: 85.1157, pinCode: '800001' },
          { name: 'Kankarbagh', latitude: 25.5993, longitude: 85.1611, pinCode: '800020' },
          { name: 'Fraser Road', latitude: 25.6093, longitude: 85.1394, pinCode: '800001' },
          { name: 'Rajendra Nagar', latitude: 25.602, longitude: 85.162, pinCode: '800016' },
          { name: 'Bailey Road', latitude: 25.6095, longitude: 85.093, pinCode: '800014' },
        ],
      },
      { name: 'Gaya', district: 'Gaya', latitude: 24.7914, longitude: 85.0002, localities: [] },
      { name: 'Muzaffarpur', district: 'Muzaffarpur', latitude: 26.1197, longitude: 85.391, localities: [] },
      { name: 'Bhagalpur', district: 'Bhagalpur', latitude: 25.2425, longitude: 86.9842, localities: [] },
    ]),
  },
  {
    name: 'Chhattisgarh',
    type: 'State',
    cities: dedupeCities([
      {
        name: 'Raipur',
        district: 'Raipur',
        latitude: 21.2514,
        longitude: 81.6296,
        localities: [
          { name: 'Shankar Nagar', latitude: 21.2546, longitude: 81.6594, pinCode: '492007' },
          { name: 'Civil Lines', latitude: 21.2423, longitude: 81.6447, pinCode: '492001' },
          { name: 'Telibandha', latitude: 21.2422, longitude: 81.6635, pinCode: '492006' },
          { name: 'Pandri', latitude: 21.254, longitude: 81.646, pinCode: '492004' },
        ],
      },
      { name: 'Bhilai', district: 'Durg', latitude: 21.1938, longitude: 81.3509, localities: [] },
      { name: 'Bilaspur', district: 'Bilaspur', latitude: 22.0797, longitude: 82.1409, localities: [] },
    ]),
  },
  {
    name: 'Goa',
    type: 'State',
    cities: dedupeCities([
      {
        name: 'Panaji',
        district: 'North Goa',
        latitude: 15.4909,
        longitude: 73.8278,
        localities: [
          { name: 'Miramar', latitude: 15.479, longitude: 73.808, pinCode: '403001' },
          { name: 'Altinho', latitude: 15.493, longitude: 73.825, pinCode: '403001' },
          { name: 'Dona Paula', latitude: 15.456, longitude: 73.806, pinCode: '403004' },
          { name: 'Porvorim', latitude: 15.524, longitude: 73.828, pinCode: '403521' },
        ],
      },
      { name: 'Margao', district: 'South Goa', latitude: 15.2832, longitude: 73.9862, localities: [] },
      { name: 'Vasco da Gama', district: 'South Goa', latitude: 15.3982, longitude: 73.8113, localities: [] },
      { name: 'Mapusa', district: 'North Goa', latitude: 15.5915, longitude: 73.809, localities: [] },
    ]),
  },
  {
    name: 'Gujarat',
    type: 'State',
    cities: dedupeCities([
      {
        name: 'Ahmedabad',
        district: 'Ahmedabad',
        latitude: 23.0225,
        longitude: 72.5714,
        localities: [
          { name: 'Navrangpura', latitude: 23.0365, longitude: 72.5611, pinCode: '380009' },
          { name: 'Satellite', latitude: 23.0262, longitude: 72.524, pinCode: '380015' },
          { name: 'SG Highway', latitude: 23.0419, longitude: 72.507, pinCode: '380054' },
          { name: 'Prahlad Nagar', latitude: 23.012, longitude: 72.511, pinCode: '380015' },
          { name: 'Vastrapur', latitude: 23.035, longitude: 72.529, pinCode: '380015' },
          { name: 'Maninagar', latitude: 22.996, longitude: 72.603, pinCode: '380008' },
          { name: 'Bopal', latitude: 23.033, longitude: 72.465, pinCode: '380058' },
        ],
      },
      {
        name: 'Surat',
        district: 'Surat',
        latitude: 21.1702,
        longitude: 72.8311,
        localities: [
          { name: 'Adajan', latitude: 21.1959, longitude: 72.7933, pinCode: '395009' },
          { name: 'Vesu', latitude: 21.1422, longitude: 72.7717, pinCode: '395007' },
          { name: 'Athwa Lines', latitude: 21.181, longitude: 72.809, pinCode: '395001' },
          { name: 'Piplod', latitude: 21.16, longitude: 72.778, pinCode: '395007' },
        ],
      },
      {
        name: 'Vadodara',
        district: 'Vadodara',
        latitude: 22.3072,
        longitude: 73.1812,
        localities: [
          { name: 'Alkapuri', latitude: 22.3119, longitude: 73.1714, pinCode: '390007' },
          { name: 'Akota', latitude: 22.295, longitude: 73.168, pinCode: '390020' },
          { name: 'Gotri', latitude: 22.314, longitude: 73.136, pinCode: '390021' },
        ],
      },
      {
        name: 'Rajkot',
        district: 'Rajkot',
        latitude: 22.3039,
        longitude: 70.8022,
        localities: [
          { name: 'Kalavad Road', latitude: 22.2901, longitude: 70.7712, pinCode: '360005' },
          { name: 'Yagnik Road', latitude: 22.2952, longitude: 70.7931, pinCode: '360001' },
        ],
      },
      {
        name: 'Gandhinagar',
        district: 'Gandhinagar',
        latitude: 23.2156,
        longitude: 72.6369,
        localities: [
          { name: 'Sector 11', latitude: 23.2236, longitude: 72.6463, pinCode: '382011' },
          { name: 'Infocity', latitude: 23.1924, longitude: 72.6295, pinCode: '382007' },
        ],
      },
    ]),
  },
  {
    name: 'Haryana',
    type: 'State',
    cities: dedupeCities([
      {
        name: 'Gurugram',
        district: 'Gurugram',
        latitude: 28.4595,
        longitude: 77.0266,
        localities: [
          { name: 'DLF Phase 1', latitude: 28.476, longitude: 77.102, pinCode: '122002' },
          { name: 'Cyber City', latitude: 28.495, longitude: 77.089, pinCode: '122002' },
          { name: 'Sushant Lok', latitude: 28.46, longitude: 77.081, pinCode: '122009' },
          { name: 'Sohna Road', latitude: 28.414, longitude: 77.042, pinCode: '122018' },
          { name: 'Sector 29', latitude: 28.468, longitude: 77.063, pinCode: '122002' },
        ],
      },
      {
        name: 'Faridabad',
        district: 'Faridabad',
        latitude: 28.4089,
        longitude: 77.3178,
        localities: [
          { name: 'Sector 15', latitude: 28.396, longitude: 77.323, pinCode: '121007' },
          { name: 'NIT Faridabad', latitude: 28.389, longitude: 77.298, pinCode: '121001' },
        ],
      },
      { name: 'Panchkula', district: 'Panchkula', latitude: 30.6942, longitude: 76.8606, localities: [] },
      { name: 'Karnal', district: 'Karnal', latitude: 29.6857, longitude: 76.9905, localities: [] },
    ]),
  },
  {
    name: 'Himachal Pradesh',
    type: 'State',
    cities: dedupeCities([
      {
        name: 'Shimla',
        district: 'Shimla',
        latitude: 31.1048,
        longitude: 77.1734,
        localities: [
          { name: 'Mall Road', latitude: 31.1045, longitude: 77.1711, pinCode: '171001' },
          { name: 'Sanjauli', latitude: 31.104, longitude: 77.194, pinCode: '171006' },
          { name: 'Chotta Shimla', latitude: 31.092, longitude: 77.185, pinCode: '171002' },
        ],
      },
      { name: 'Dharamshala', district: 'Kangra', latitude: 32.219, longitude: 76.3234, localities: [] },
      { name: 'Solan', district: 'Solan', latitude: 30.9084, longitude: 77.0999, localities: [] },
      { name: 'Mandi', district: 'Mandi', latitude: 31.7087, longitude: 76.932, localities: [] },
    ]),
  },
  {
    name: 'Jharkhand',
    type: 'State',
    cities: dedupeCities([
      {
        name: 'Ranchi',
        district: 'Ranchi',
        latitude: 23.3441,
        longitude: 85.3096,
        localities: [
          { name: 'Lalpur', latitude: 23.374, longitude: 85.335, pinCode: '834001' },
          { name: 'Doranda', latitude: 23.332, longitude: 85.324, pinCode: '834002' },
          { name: 'Kanke Road', latitude: 23.395, longitude: 85.316, pinCode: '834008' },
          { name: 'Harmu', latitude: 23.362, longitude: 85.297, pinCode: '834002' },
        ],
      },
      {
        name: 'Jamshedpur',
        district: 'East Singhbhum',
        latitude: 22.8046,
        longitude: 86.2029,
        localities: [
          { name: 'Bistupur', latitude: 22.792, longitude: 86.184, pinCode: '831001' },
          { name: 'Sakchi', latitude: 22.805, longitude: 86.204, pinCode: '831001' },
        ],
      },
      { name: 'Dhanbad', district: 'Dhanbad', latitude: 23.7957, longitude: 86.4304, localities: [] },
    ]),
  },
  {
    name: 'Karnataka',
    type: 'State',
    cities: dedupeCities([
      {
        name: 'Bengaluru',
        district: 'Bengaluru Urban',
        latitude: 12.9716,
        longitude: 77.5946,
        localities: [
          { name: 'Indiranagar', latitude: 12.9784, longitude: 77.6408, pinCode: '560038' },
          { name: 'Whitefield', latitude: 12.9698, longitude: 77.75, pinCode: '560066' },
          { name: 'Jayanagar', latitude: 12.9308, longitude: 77.5838, pinCode: '560041' },
          { name: 'Koramangala', latitude: 12.9352, longitude: 77.6245, pinCode: '560034' },
          { name: 'Yelahanka', latitude: 13.1007, longitude: 77.5963, pinCode: '560064' },
          { name: 'Rajajinagar', latitude: 12.9982, longitude: 77.553, pinCode: '560010' },
          { name: 'HSR Layout', latitude: 12.9121, longitude: 77.6446, pinCode: '560102' },
          { name: 'Malleshwaram', latitude: 13.0055, longitude: 77.5692, pinCode: '560003' },
          { name: 'Electronic City', latitude: 12.8452, longitude: 77.6602, pinCode: '560100' },
          { name: 'Hebbal', latitude: 13.0354, longitude: 77.5988, pinCode: '560024' },
          { name: 'Banashankari', latitude: 12.9255, longitude: 77.5468, pinCode: '560070' },
          { name: 'Marathahalli', latitude: 12.9591, longitude: 77.6974, pinCode: '560037' },
          { name: 'Basavanagudi', latitude: 12.9406, longitude: 77.5738, pinCode: '560004' },
          { name: 'JP Nagar', latitude: 12.9063, longitude: 77.5857, pinCode: '560078' },
          { name: 'RT Nagar', latitude: 13.0247, longitude: 77.5948, pinCode: '560032' },
          { name: 'Vijayanagar', latitude: 12.9719, longitude: 77.533, pinCode: '560040' },
          { name: 'BTM Layout', latitude: 12.9166, longitude: 77.6101, pinCode: '560076' },
          { name: 'Sadashivanagar', latitude: 13.0068, longitude: 77.5813, pinCode: '560080' },
          { name: 'Ulsoor', latitude: 12.9817, longitude: 77.6285, pinCode: '560008' },
          { name: 'Bellandur', latitude: 12.926, longitude: 77.6762, pinCode: '560103' },
          { name: 'Sarjapur Road', latitude: 12.9102, longitude: 77.6845, pinCode: '560035' },
          { name: 'Kengeri', latitude: 12.9077, longitude: 77.4823, pinCode: '560060' },
          { name: 'Kalyan Nagar', latitude: 13.028, longitude: 77.64, pinCode: '560043' },
          { name: 'Frazer Town', latitude: 12.9968, longitude: 77.613, pinCode: '560005' },
        ],
      },
      {
        name: 'Mysuru',
        district: 'Mysuru',
        latitude: 12.2958,
        longitude: 76.6394,
        localities: [
          { name: 'Vijayanagar', latitude: 12.3335, longitude: 76.6143, pinCode: '570017' },
          { name: 'Gokulam', latitude: 12.3264, longitude: 76.6256, pinCode: '570002' },
          { name: 'Kuvempunagar', latitude: 12.2886, longitude: 76.6253, pinCode: '570023' },
          { name: 'Saraswathipuram', latitude: 12.3016, longitude: 76.6279, pinCode: '570009' },
          { name: 'Jayalakshmipuram', latitude: 12.3175, longitude: 76.6277, pinCode: '570012' },
          { name: 'Hebbal', latitude: 12.3534, longitude: 76.6122, pinCode: '570016' },
        ],
      },
      {
        name: 'Mangaluru',
        district: 'Dakshina Kannada',
        latitude: 12.9141,
        longitude: 74.856,
        localities: [
          { name: 'Kadri', latitude: 12.8856, longitude: 74.856, pinCode: '575002' },
          { name: 'Bejai', latitude: 12.8895, longitude: 74.8434, pinCode: '575004' },
          { name: 'Hampankatta', latitude: 12.8698, longitude: 74.843, pinCode: '575001' },
          { name: 'Kankanady', latitude: 12.8685, longitude: 74.8593, pinCode: '575002' },
          { name: 'Surathkal', latitude: 13.0085, longitude: 74.7942, pinCode: '575014' },
        ],
      },
      {
        name: 'Hubballi-Dharwad',
        district: 'Dharwad',
        latitude: 15.3647,
        longitude: 75.124,
        localities: [
          { name: 'Vidyanagar', latitude: 15.3679, longitude: 75.1235, pinCode: '580021' },
          { name: 'Keshwapur', latitude: 15.3622, longitude: 75.1436, pinCode: '580023' },
          { name: 'Saptapur', latitude: 15.4601, longitude: 74.9964, pinCode: '580001' },
          { name: 'Gokul Road', latitude: 15.358, longitude: 75.098, pinCode: '580030' },
        ],
      },
      {
        name: 'Belagavi',
        district: 'Belagavi',
        latitude: 15.8497,
        longitude: 74.4977,
        localities: [
          { name: 'Tilakwadi', latitude: 15.8396, longitude: 74.5046, pinCode: '590006' },
          { name: 'Sadashiv Nagar', latitude: 15.8705, longitude: 74.5137, pinCode: '590001' },
          { name: 'Shahapur', latitude: 15.8421, longitude: 74.521, pinCode: '590003' },
        ],
      },
      {
        name: 'Kalaburagi',
        district: 'Kalaburagi',
        latitude: 17.3297,
        longitude: 76.8343,
        localities: [
          { name: 'Sedam Road', latitude: 17.319, longitude: 76.854, pinCode: '585105' },
          { name: 'Super Market', latitude: 17.333, longitude: 76.832, pinCode: '585101' },
        ],
      },
      {
        name: 'Shivamogga',
        district: 'Shivamogga',
        latitude: 13.9299,
        longitude: 75.5681,
        localities: [
          { name: 'Vidya Nagar', latitude: 13.937, longitude: 75.566, pinCode: '577203' },
          { name: 'Gopalagowda Extension', latitude: 13.941, longitude: 75.545, pinCode: '577205' },
        ],
      },
      {
        name: 'Tumakuru',
        district: 'Tumakuru',
        latitude: 13.3379,
        longitude: 77.1173,
        localities: [
          { name: 'SIT Extension', latitude: 13.329, longitude: 77.125, pinCode: '572103' },
          { name: 'Batawadi', latitude: 13.326, longitude: 77.136, pinCode: '572103' },
        ],
      },
      {
        name: 'Udupi',
        district: 'Udupi',
        latitude: 13.3409,
        longitude: 74.7421,
        localities: [
          { name: 'Manipal', latitude: 13.3525, longitude: 74.7928, pinCode: '576104' },
          { name: 'Kunjibettu', latitude: 13.3446, longitude: 74.7605, pinCode: '576102' },
        ],
      },
    ]),
  },
  {
    name: 'Kerala',
    type: 'State',
    cities: dedupeCities([
      {
        name: 'Kochi',
        district: 'Ernakulam',
        latitude: 9.9312,
        longitude: 76.2673,
        localities: [
          { name: 'Edappally', latitude: 10.0261, longitude: 76.3125, pinCode: '682024' },
          { name: 'Kakkanad', latitude: 10.0159, longitude: 76.3419, pinCode: '682030' },
          { name: 'MG Road', latitude: 9.9693, longitude: 76.2877, pinCode: '682016' },
          { name: 'Fort Kochi', latitude: 9.9658, longitude: 76.2421, pinCode: '682001' },
          { name: 'Kaloor', latitude: 9.995, longitude: 76.292, pinCode: '682017' },
          { name: 'Vyttila', latitude: 9.9675, longitude: 76.3193, pinCode: '682019' },
        ],
      },
      {
        name: 'Thiruvananthapuram',
        district: 'Thiruvananthapuram',
        latitude: 8.5241,
        longitude: 76.9366,
        localities: [
          { name: 'Technopark Kazhakkoottam', latitude: 8.5567, longitude: 76.8816, pinCode: '695581' },
          { name: 'Pattom', latitude: 8.5205, longitude: 76.9422, pinCode: '695004' },
          { name: 'Kowdiar', latitude: 8.5249, longitude: 76.9597, pinCode: '695003' },
          { name: 'Vazhuthacaud', latitude: 8.4995, longitude: 76.9585, pinCode: '695014' },
        ],
      },
      {
        name: 'Kozhikode',
        district: 'Kozhikode',
        latitude: 11.2588,
        longitude: 75.7804,
        localities: [
          { name: 'Mavoor Road', latitude: 11.2585, longitude: 75.7891, pinCode: '673004' },
          { name: 'Nadakkavu', latitude: 11.2683, longitude: 75.775, pinCode: '673011' },
        ],
      },
      {
        name: 'Thrissur',
        district: 'Thrissur',
        latitude: 10.5276,
        longitude: 76.2144,
        localities: [
          { name: 'Swaraj Round', latitude: 10.5276, longitude: 76.2144, pinCode: '680001' },
          { name: 'Punkunnam', latitude: 10.535, longitude: 76.201, pinCode: '680002' },
        ],
      },
    ]),
  },
  {
    name: 'Madhya Pradesh',
    type: 'State',
    cities: dedupeCities([
      {
        name: 'Indore',
        district: 'Indore',
        latitude: 22.7196,
        longitude: 75.8577,
        localities: [
          { name: 'Vijay Nagar', latitude: 22.7533, longitude: 75.8937, pinCode: '452010' },
          { name: 'Palasia', latitude: 22.7244, longitude: 75.8839, pinCode: '452001' },
          { name: 'Bhawarkua', latitude: 22.6924, longitude: 75.8676, pinCode: '452001' },
          { name: 'Rajwada', latitude: 22.7184, longitude: 75.8549, pinCode: '452002' },
        ],
      },
      {
        name: 'Bhopal',
        district: 'Bhopal',
        latitude: 23.2599,
        longitude: 77.4126,
        localities: [
          { name: 'Arera Colony', latitude: 23.2167, longitude: 77.4344, pinCode: '462016' },
          { name: 'MP Nagar', latitude: 23.2332, longitude: 77.4343, pinCode: '462011' },
          { name: 'Kolar Road', latitude: 23.1806, longitude: 77.4184, pinCode: '462042' },
        ],
      },
      {
        name: 'Jabalpur',
        district: 'Jabalpur',
        latitude: 23.1815,
        longitude: 79.9864,
        localities: [
          { name: 'Napier Town', latitude: 23.165, longitude: 79.936, pinCode: '482001' },
          { name: 'Wright Town', latitude: 23.163, longitude: 79.927, pinCode: '482002' },
        ],
      },
      {
        name: 'Gwalior',
        district: 'Gwalior',
        latitude: 26.2183,
        longitude: 78.1828,
        localities: [
          { name: 'City Centre', latitude: 26.208, longitude: 78.198, pinCode: '474011' },
          { name: 'Lashkar', latitude: 26.204, longitude: 78.16, pinCode: '474001' },
        ],
      },
    ]),
  },
  {
    name: 'Maharashtra',
    type: 'State',
    cities: dedupeCities([
      {
        name: 'Mumbai',
        district: 'Mumbai',
        latitude: 19.076,
        longitude: 72.8777,
        localities: [
          { name: 'Bandra West', latitude: 19.0596, longitude: 72.8295, pinCode: '400050' },
          { name: 'Andheri West', latitude: 19.1364, longitude: 72.8296, pinCode: '400053' },
          { name: 'Powai', latitude: 19.1176, longitude: 72.906, pinCode: '400076' },
          { name: 'Dadar', latitude: 19.0178, longitude: 72.8478, pinCode: '400014' },
          { name: 'Lower Parel', latitude: 18.9977, longitude: 72.8376, pinCode: '400013' },
          { name: 'Chembur', latitude: 19.0522, longitude: 72.9005, pinCode: '400071' },
          { name: 'Colaba', latitude: 18.9067, longitude: 72.8147, pinCode: '400005' },
          { name: 'Borivali West', latitude: 19.2307, longitude: 72.8567, pinCode: '400092' },
          { name: 'Malad West', latitude: 19.1874, longitude: 72.8484, pinCode: '400064' },
          { name: 'Worli', latitude: 19.0166, longitude: 72.8162, pinCode: '400018' },
        ],
      },
      {
        name: 'Pune',
        district: 'Pune',
        latitude: 18.5204,
        longitude: 73.8567,
        localities: [
          { name: 'Koregaon Park', latitude: 18.5362, longitude: 73.894, pinCode: '411001' },
          { name: 'Kothrud', latitude: 18.5074, longitude: 73.8077, pinCode: '411038' },
          { name: 'Baner', latitude: 18.559, longitude: 73.7868, pinCode: '411045' },
          { name: 'Viman Nagar', latitude: 18.5679, longitude: 73.9143, pinCode: '411014' },
          { name: 'Hinjawadi', latitude: 18.5913, longitude: 73.7389, pinCode: '411057' },
          { name: 'Shivajinagar', latitude: 18.5308, longitude: 73.8475, pinCode: '411005' },
          { name: 'Aundh', latitude: 18.558, longitude: 73.8075, pinCode: '411007' },
        ],
      },
      {
        name: 'Nagpur',
        district: 'Nagpur',
        latitude: 21.1458,
        longitude: 79.0882,
        localities: [
          { name: 'Dharampeth', latitude: 21.1424, longitude: 79.0598, pinCode: '440010' },
          { name: 'Civil Lines', latitude: 21.1539, longitude: 79.0715, pinCode: '440001' },
          { name: 'Ramdaspeth', latitude: 21.1351, longitude: 79.0762, pinCode: '440010' },
        ],
      },
      {
        name: 'Thane',
        district: 'Thane',
        latitude: 19.2183,
        longitude: 72.9781,
        localities: [
          { name: 'Ghodbunder Road', latitude: 19.2611, longitude: 72.9708, pinCode: '400607' },
          { name: 'Hiranandani Estate', latitude: 19.2546, longitude: 72.9817, pinCode: '400607' },
          { name: 'Naupada', latitude: 19.1889, longitude: 72.9747, pinCode: '400602' },
        ],
      },
      {
        name: 'Nashik',
        district: 'Nashik',
        latitude: 19.9975,
        longitude: 73.7898,
        localities: [
          { name: 'College Road', latitude: 20.004, longitude: 73.767, pinCode: '422005' },
          { name: 'Gangapur Road', latitude: 20.011, longitude: 73.758, pinCode: '422013' },
        ],
      },
      {
        name: 'Chhatrapati Sambhajinagar',
        district: 'Chhatrapati Sambhajinagar',
        latitude: 19.8762,
        longitude: 75.3433,
        localities: [
          { name: 'CIDCO N-3', latitude: 19.872, longitude: 75.357, pinCode: '431003' },
          { name: 'Samrath Nagar', latitude: 19.882, longitude: 75.324, pinCode: '431001' },
        ],
      },
    ]),
  },
  {
    name: 'Manipur',
    type: 'State',
    cities: dedupeCities([
      {
        name: 'Imphal',
        district: 'Imphal West',
        latitude: 24.817,
        longitude: 93.9368,
        localities: [
          { name: 'Thangal Bazar', latitude: 24.808, longitude: 93.936, pinCode: '795001' },
          { name: 'Lamphelpat', latitude: 24.826, longitude: 93.918, pinCode: '795004' },
        ],
      },
      { name: 'Thoubal', district: 'Thoubal', latitude: 24.6333, longitude: 94.0005, localities: [] },
    ]),
  },
  {
    name: 'Meghalaya',
    type: 'State',
    cities: dedupeCities([
      {
        name: 'Shillong',
        district: 'East Khasi Hills',
        latitude: 25.5788,
        longitude: 91.8933,
        localities: [
          { name: 'Police Bazar', latitude: 25.576, longitude: 91.883, pinCode: '793001' },
          { name: 'Laitumkhrah', latitude: 25.568, longitude: 91.897, pinCode: '793003' },
        ],
      },
      { name: 'Tura', district: 'West Garo Hills', latitude: 25.5141, longitude: 90.2032, localities: [] },
    ]),
  },
  {
    name: 'Mizoram',
    type: 'State',
    cities: dedupeCities([
      {
        name: 'Aizawl',
        district: 'Aizawl',
        latitude: 23.7271,
        longitude: 92.7176,
        localities: [
          { name: 'Dawrpui', latitude: 23.729, longitude: 92.719, pinCode: '796001' },
          { name: 'Zarkawt', latitude: 23.733, longitude: 92.716, pinCode: '796007' },
        ],
      },
      { name: 'Lunglei', district: 'Lunglei', latitude: 22.888, longitude: 92.739, localities: [] },
    ]),
  },
  {
    name: 'Nagaland',
    type: 'State',
    cities: dedupeCities([
      {
        name: 'Kohima',
        district: 'Kohima',
        latitude: 25.6751,
        longitude: 94.1086,
        localities: [
          { name: 'PR Hill', latitude: 25.662, longitude: 94.106, pinCode: '797001' },
        ],
      },
      { name: 'Dimapur', district: 'Dimapur', latitude: 25.9091, longitude: 93.7266, localities: [] },
    ]),
  },
  {
    name: 'Odisha',
    type: 'State',
    cities: dedupeCities([
      {
        name: 'Bhubaneswar',
        district: 'Khordha',
        latitude: 20.2961,
        longitude: 85.8245,
        localities: [
          { name: 'Patia', latitude: 20.3533, longitude: 85.8266, pinCode: '751024' },
          { name: 'Saheed Nagar', latitude: 20.2903, longitude: 85.8456, pinCode: '751007' },
          { name: 'Khandagiri', latitude: 20.2569, longitude: 85.7792, pinCode: '751030' },
          { name: 'Jayadev Vihar', latitude: 20.299, longitude: 85.824, pinCode: '751013' },
        ],
      },
      { name: 'Cuttack', district: 'Cuttack', latitude: 20.4625, longitude: 85.883, localities: [] },
      { name: 'Rourkela', district: 'Sundargarh', latitude: 22.2604, longitude: 84.8536, localities: [] },
    ]),
  },
  {
    name: 'Punjab',
    type: 'State',
    cities: dedupeCities([
      {
        name: 'Ludhiana',
        district: 'Ludhiana',
        latitude: 30.901,
        longitude: 75.8573,
        localities: [
          { name: 'Sarabha Nagar', latitude: 30.885, longitude: 75.815, pinCode: '141001' },
          { name: 'Model Town', latitude: 30.891, longitude: 75.839, pinCode: '141002' },
        ],
      },
      {
        name: 'Amritsar',
        district: 'Amritsar',
        latitude: 31.634,
        longitude: 74.8723,
        localities: [
          { name: 'Ranjit Avenue', latitude: 31.653, longitude: 74.861, pinCode: '143001' },
          { name: 'Lawrence Road', latitude: 31.64, longitude: 74.872, pinCode: '143001' },
        ],
      },
      { name: 'Jalandhar', district: 'Jalandhar', latitude: 31.326, longitude: 75.5762, localities: [] },
      { name: 'Mohali', district: 'SAS Nagar (Mohali)', latitude: 30.7046, longitude: 76.7179, localities: [] },
    ]),
  },
  {
    name: 'Rajasthan',
    type: 'State',
    cities: dedupeCities([
      {
        name: 'Jaipur',
        district: 'Jaipur',
        latitude: 26.9124,
        longitude: 75.7873,
        localities: [
          { name: 'Malviya Nagar', latitude: 26.8549, longitude: 75.8243, pinCode: '302017' },
          { name: 'Vaishali Nagar', latitude: 26.9114, longitude: 75.7416, pinCode: '302021' },
          { name: 'Mansarovar', latitude: 26.8505, longitude: 75.7628, pinCode: '302020' },
          { name: 'C-Scheme', latitude: 26.9056, longitude: 75.8025, pinCode: '302001' },
          { name: 'Raja Park', latitude: 26.8967, longitude: 75.8295, pinCode: '302004' },
        ],
      },
      {
        name: 'Udaipur',
        district: 'Udaipur',
        latitude: 24.5854,
        longitude: 73.7125,
        localities: [
          { name: 'Fatehpura', latitude: 24.599, longitude: 73.688, pinCode: '313001' },
          { name: 'Hiran Magri', latitude: 24.558, longitude: 73.714, pinCode: '313002' },
        ],
      },
      {
        name: 'Jodhpur',
        district: 'Jodhpur',
        latitude: 26.2389,
        longitude: 73.0243,
        localities: [
          { name: 'Sardarpura', latitude: 26.277, longitude: 73.005, pinCode: '342003' },
          { name: 'Shastri Nagar', latitude: 26.265, longitude: 72.999, pinCode: '342003' },
        ],
      },
      {
        name: 'Kota',
        district: 'Kota',
        latitude: 25.2138,
        longitude: 75.8648,
        localities: [
          { name: 'Talwandi', latitude: 25.154, longitude: 75.845, pinCode: '324005' },
          { name: 'Vigyan Nagar', latitude: 25.155, longitude: 75.859, pinCode: '324005' },
        ],
      },
    ]),
  },
  {
    name: 'Sikkim',
    type: 'State',
    cities: dedupeCities([
      {
        name: 'Gangtok',
        district: 'Gangtok',
        latitude: 27.3314,
        longitude: 88.6138,
        localities: [
          { name: 'MG Marg', latitude: 27.329, longitude: 88.612, pinCode: '737101' },
          { name: 'Tadong', latitude: 27.311, longitude: 88.6, pinCode: '737102' },
        ],
      },
      { name: 'Namchi', district: 'Namchi', latitude: 27.167, longitude: 88.3652, localities: [] },
    ]),
  },
  {
    name: 'Tamil Nadu',
    type: 'State',
    cities: dedupeCities([
      {
        name: 'Chennai',
        district: 'Chennai',
        latitude: 13.0827,
        longitude: 80.2707,
        localities: [
          { name: 'Adyar', latitude: 13.0012, longitude: 80.2565, pinCode: '600020' },
          { name: 'T. Nagar', latitude: 13.0418, longitude: 80.2341, pinCode: '600017' },
          { name: 'Anna Nagar', latitude: 13.085, longitude: 80.2101, pinCode: '600040' },
          { name: 'Velachery', latitude: 12.9815, longitude: 80.218, pinCode: '600042' },
          { name: 'Mylapore', latitude: 13.0368, longitude: 80.2676, pinCode: '600004' },
          { name: 'Nungambakkam', latitude: 13.0569, longitude: 80.2425, pinCode: '600034' },
          { name: 'Thoraipakkam (OMR)', latitude: 12.9386, longitude: 80.2377, pinCode: '600097' },
          { name: 'Guindy', latitude: 13.0067, longitude: 80.2206, pinCode: '600032' },
          { name: 'Tambaram', latitude: 12.9249, longitude: 80.1, pinCode: '600045' },
          { name: 'Besant Nagar', latitude: 13.0003, longitude: 80.2667, pinCode: '600090' },
        ],
      },
      {
        name: 'Coimbatore',
        district: 'Coimbatore',
        latitude: 11.0168,
        longitude: 76.9558,
        localities: [
          { name: 'RS Puram', latitude: 11.0085, longitude: 76.9511, pinCode: '641002' },
          { name: 'Peelamedu', latitude: 11.0285, longitude: 77.0029, pinCode: '641004' },
          { name: 'Gandhipuram', latitude: 11.0176, longitude: 76.9674, pinCode: '641012' },
          { name: 'Race Course', latitude: 11.001, longitude: 76.9718, pinCode: '641018' },
        ],
      },
      {
        name: 'Madurai',
        district: 'Madurai',
        latitude: 9.9252,
        longitude: 78.1198,
        localities: [
          { name: 'Anna Nagar', latitude: 9.9234, longitude: 78.1436, pinCode: '625020' },
          { name: 'KK Nagar', latitude: 9.9325, longitude: 78.1419, pinCode: '625020' },
        ],
      },
      { name: 'Tiruchirappalli', district: 'Tiruchirappalli', latitude: 10.7905, longitude: 78.7047, localities: [] },
      { name: 'Salem', district: 'Salem', latitude: 11.6643, longitude: 78.146, localities: [] },
    ]),
  },
  {
    name: 'Telangana',
    type: 'State',
    cities: dedupeCities([
      {
        name: 'Hyderabad',
        district: 'Hyderabad',
        latitude: 17.385,
        longitude: 78.4867,
        localities: [
          { name: 'Banjara Hills', latitude: 17.4156, longitude: 78.4347, pinCode: '500034' },
          { name: 'Jubilee Hills', latitude: 17.4319, longitude: 78.4071, pinCode: '500033' },
          { name: 'Madhapur (HITEC City)', latitude: 17.4483, longitude: 78.3915, pinCode: '500081' },
          { name: 'Gachibowli', latitude: 17.4401, longitude: 78.3489, pinCode: '500032' },
          { name: 'Kondapur', latitude: 17.4622, longitude: 78.3568, pinCode: '500084' },
          { name: 'Kukatpally', latitude: 17.4948, longitude: 78.3996, pinCode: '500072' },
          { name: 'Begumpet', latitude: 17.4436, longitude: 78.461, pinCode: '500016' },
          { name: 'Secunderabad', latitude: 17.4399, longitude: 78.4983, pinCode: '500003' },
          { name: 'LB Nagar', latitude: 17.3457, longitude: 78.5522, pinCode: '500074' },
          { name: 'Ameerpet', latitude: 17.4375, longitude: 78.4482, pinCode: '500016' },
        ],
      },
      {
        name: 'Warangal',
        district: 'Hanamkonda',
        latitude: 17.9689,
        longitude: 79.5941,
        localities: [
          { name: 'Hanamkonda Chowrastha', latitude: 18.004, longitude: 79.556, pinCode: '506001' },
          { name: 'Kazipet', latitude: 17.977, longitude: 79.512, pinCode: '506003' },
        ],
      },
      {
        name: 'Nizamabad',
        district: 'Nizamabad',
        latitude: 18.6725,
        longitude: 78.0941,
        localities: [
          { name: 'Subhash Nagar', latitude: 18.674, longitude: 78.096, pinCode: '503002' },
        ],
      },
    ]),
  },
  {
    name: 'Tripura',
    type: 'State',
    cities: dedupeCities([
      {
        name: 'Agartala',
        district: 'West Tripura',
        latitude: 23.8315,
        longitude: 91.2868,
        localities: [
          { name: 'Kunjaban', latitude: 23.848, longitude: 91.289, pinCode: '799006' },
          { name: 'Krishnanagar', latitude: 23.835, longitude: 91.275, pinCode: '799001' },
        ],
      },
      { name: 'Udaipur', district: 'Gomati', latitude: 23.5342, longitude: 91.4836, localities: [] },
    ]),
  },
  {
    name: 'Uttar Pradesh',
    type: 'State',
    cities: dedupeCities([
      {
        name: 'Lucknow',
        district: 'Lucknow',
        latitude: 26.8467,
        longitude: 80.9462,
        localities: [
          { name: 'Gomti Nagar', latitude: 26.8496, longitude: 81.0072, pinCode: '226010' },
          { name: 'Hazratganj', latitude: 26.85, longitude: 80.9499, pinCode: '226001' },
          { name: 'Indira Nagar', latitude: 26.8851, longitude: 80.9961, pinCode: '226016' },
          { name: 'Aliganj', latitude: 26.8902, longitude: 80.9429, pinCode: '226024' },
        ],
      },
      {
        name: 'Noida',
        district: 'Gautam Buddha Nagar',
        latitude: 28.5355,
        longitude: 77.391,
        localities: [
          { name: 'Sector 18', latitude: 28.5708, longitude: 77.326, pinCode: '201301' },
          { name: 'Sector 62', latitude: 28.6279, longitude: 77.3649, pinCode: '201309' },
          { name: 'Sector 137', latitude: 28.5082, longitude: 77.4106, pinCode: '201305' },
        ],
      },
      {
        name: 'Kanpur',
        district: 'Kanpur Nagar',
        latitude: 26.4499,
        longitude: 80.3319,
        localities: [
          { name: 'Swaroop Nagar', latitude: 26.4807, longitude: 80.3125, pinCode: '208002' },
          { name: 'Kakadeo', latitude: 26.4765, longitude: 80.296, pinCode: '208025' },
        ],
      },
      { name: 'Varanasi', district: 'Varanasi', latitude: 25.3176, longitude: 82.9739, localities: [] },
      { name: 'Agra', district: 'Agra', latitude: 27.1767, longitude: 78.0081, localities: [] },
      { name: 'Prayagraj', district: 'Prayagraj', latitude: 25.4358, longitude: 81.8463, localities: [] },
    ]),
  },
  {
    name: 'Uttarakhand',
    type: 'State',
    cities: dedupeCities([
      {
        name: 'Dehradun',
        district: 'Dehradun',
        latitude: 30.3165,
        longitude: 78.0322,
        localities: [
          { name: 'Rajpur Road', latitude: 30.3547, longitude: 78.0659, pinCode: '248001' },
          { name: 'Ballupur', latitude: 30.331, longitude: 78.012, pinCode: '248001' },
          { name: 'Clement Town', latitude: 30.268, longitude: 78.008, pinCode: '248002' },
        ],
      },
      { name: 'Haridwar', district: 'Haridwar', latitude: 29.9457, longitude: 78.1642, localities: [] },
      { name: 'Haldwani', district: 'Nainital', latitude: 29.2183, longitude: 79.513, localities: [] },
    ]),
  },
  {
    name: 'West Bengal',
    type: 'State',
    cities: dedupeCities([
      {
        name: 'Kolkata',
        district: 'Kolkata',
        latitude: 22.5726,
        longitude: 88.3639,
        localities: [
          { name: 'Salt Lake (Bidhannagar)', latitude: 22.5867, longitude: 88.4171, pinCode: '700091' },
          { name: 'Park Street', latitude: 22.5513, longitude: 88.3528, pinCode: '700016' },
          { name: 'Ballygunge', latitude: 22.528, longitude: 88.3659, pinCode: '700019' },
          { name: 'New Town', latitude: 22.5769, longitude: 88.4798, pinCode: '700156' },
          { name: 'Behala', latitude: 22.4997, longitude: 88.3167, pinCode: '700034' },
          { name: 'Tollygunge', latitude: 22.4989, longitude: 88.3454, pinCode: '700033' },
        ],
      },
      {
        name: 'Howrah',
        district: 'Howrah',
        latitude: 22.5958,
        longitude: 88.2636,
        localities: [
          { name: 'Shibpur', latitude: 22.567, longitude: 88.312, pinCode: '711102' },
          { name: 'Liluah', latitude: 22.617, longitude: 88.342, pinCode: '711204' },
        ],
      },
      {
        name: 'Siliguri',
        district: 'Darjeeling',
        latitude: 26.7271,
        longitude: 88.3953,
        localities: [
          { name: 'Sevoke Road', latitude: 26.737, longitude: 88.436, pinCode: '734001' },
          { name: 'Pradhan Nagar', latitude: 26.722, longitude: 88.414, pinCode: '734003' },
        ],
      },
      {
        name: 'Durgapur',
        district: 'Paschim Bardhaman',
        latitude: 23.5204,
        longitude: 87.3119,
        localities: [
          { name: 'City Centre', latitude: 23.541, longitude: 87.291, pinCode: '713216' },
          { name: 'Bidhan Nagar', latitude: 23.522, longitude: 87.335, pinCode: '713212' },
        ],
      },
    ]),
  },
  // 8 Union Territories
  {
    name: 'Andaman and Nicobar Islands',
    type: 'Union Territory',
    cities: dedupeCities([
      {
        name: 'Sri Vijaya Puram (Port Blair)',
        district: 'South Andaman',
        latitude: 11.6234,
        longitude: 92.7265,
        localities: [
          { name: 'Aberdeen Bazaar', latitude: 11.669, longitude: 92.742, pinCode: '744101' },
          { name: 'Junglighat', latitude: 11.656, longitude: 92.731, pinCode: '744103' },
        ],
      },
    ]),
  },
  {
    name: 'Chandigarh',
    type: 'Union Territory',
    cities: dedupeCities([
      {
        name: 'Chandigarh',
        district: 'Chandigarh',
        latitude: 30.7333,
        longitude: 76.7794,
        localities: [
          { name: 'Sector 17', latitude: 30.7415, longitude: 76.7832, pinCode: '160017' },
          { name: 'Sector 22', latitude: 30.7302, longitude: 76.7731, pinCode: '160022' },
          { name: 'Sector 35', latitude: 30.722, longitude: 76.759, pinCode: '160022' },
          { name: 'Manimajra', latitude: 30.7228, longitude: 76.8421, pinCode: '160101' },
        ],
      },
    ]),
  },
  {
    name: 'Dadra and Nagar Haveli and Daman and Diu',
    type: 'Union Territory',
    cities: dedupeCities([
      {
        name: 'Silvassa',
        district: 'Dadra and Nagar Haveli',
        latitude: 20.2739,
        longitude: 73.0192,
        localities: [
          { name: 'Tokarkhada', latitude: 20.268, longitude: 73.009, pinCode: '396230' },
        ],
      },
      { name: 'Daman', district: 'Daman', latitude: 20.3974, longitude: 72.8328, localities: [] },
      { name: 'Diu', district: 'Diu', latitude: 20.7144, longitude: 70.9874, localities: [] },
    ]),
  },
  {
    name: 'Delhi',
    type: 'Union Territory',
    cities: dedupeCities([
      {
        name: 'Delhi',
        district: 'New Delhi',
        latitude: 28.6139,
        longitude: 77.209,
        localities: [
          { name: 'Connaught Place', latitude: 28.6315, longitude: 77.2167, pinCode: '110001' },
          { name: 'Hauz Khas', latitude: 28.5494, longitude: 77.2001, pinCode: '110016' },
          { name: 'Saket', latitude: 28.5245, longitude: 77.2066, pinCode: '110017' },
          { name: 'Dwarka', latitude: 28.5921, longitude: 77.046, pinCode: '110075' },
          { name: 'Rohini', latitude: 28.7495, longitude: 77.0565, pinCode: '110085' },
          { name: 'Lajpat Nagar', latitude: 28.5677, longitude: 77.2433, pinCode: '110024' },
          { name: 'Karol Bagh', latitude: 28.6514, longitude: 77.1907, pinCode: '110005' },
          { name: 'Vasant Kunj', latitude: 28.5293, longitude: 77.1539, pinCode: '110070' },
          { name: 'Janakpuri', latitude: 28.6219, longitude: 77.0878, pinCode: '110058' },
          { name: 'Mayur Vihar', latitude: 28.6095, longitude: 77.2951, pinCode: '110091' },
        ],
      },
    ]),
  },
  {
    name: 'Jammu and Kashmir',
    type: 'Union Territory',
    cities: dedupeCities([
      {
        name: 'Srinagar',
        district: 'Srinagar',
        latitude: 34.0837,
        longitude: 74.7973,
        localities: [
          { name: 'Lal Chowk', latitude: 34.0725, longitude: 74.8124, pinCode: '190001' },
          { name: 'Rajbagh', latitude: 34.063, longitude: 74.816, pinCode: '190008' },
        ],
      },
      {
        name: 'Jammu',
        district: 'Jammu',
        latitude: 32.7266,
        longitude: 74.857,
        localities: [
          { name: 'Gandhi Nagar', latitude: 32.707, longitude: 74.859, pinCode: '180004' },
          { name: 'Trikuta Nagar', latitude: 32.694, longitude: 74.876, pinCode: '180012' },
        ],
      },
    ]),
  },
  {
    name: 'Ladakh',
    type: 'Union Territory',
    cities: dedupeCities([
      {
        name: 'Leh',
        district: 'Leh',
        latitude: 34.1526,
        longitude: 77.5771,
        localities: [
          { name: 'Main Bazaar', latitude: 34.164, longitude: 77.584, pinCode: '194101' },
          { name: 'Choglamsar', latitude: 34.104, longitude: 77.596, pinCode: '194104' },
        ],
      },
      { name: 'Kargil', district: 'Kargil', latitude: 34.5539, longitude: 76.1349, localities: [] },
    ]),
  },
  {
    name: 'Lakshadweep',
    type: 'Union Territory',
    cities: dedupeCities([
      {
        name: 'Kavaratti',
        district: 'Lakshadweep',
        latitude: 10.5667,
        longitude: 72.6417,
        localities: [
          { name: 'Kavaratti Island Centre', latitude: 10.5667, longitude: 72.6417, pinCode: '682555' },
        ],
      },
    ]),
  },
  {
    name: 'Puducherry',
    type: 'Union Territory',
    cities: dedupeCities([
      {
        name: 'Puducherry',
        district: 'Puducherry',
        latitude: 11.9416,
        longitude: 79.8083,
        localities: [
          { name: 'White Town', latitude: 11.9338, longitude: 79.8351, pinCode: '605001' },
          { name: 'Lawspet', latitude: 11.9547, longitude: 79.8141, pinCode: '605008' },
          { name: 'Muthialpet', latitude: 11.9469, longitude: 79.8323, pinCode: '605003' },
        ],
      },
      { name: 'Karaikal', district: 'Karaikal', latitude: 10.9254, longitude: 79.838, localities: [] },
    ]),
  },
];

export const COUNTRIES_DATA: CountryEntry[] = [
  {
    name: 'India',
    code: 'IN',
    phonePlaceholder: '+91 98XXX XXXXX',
    postalLabel: 'PIN Code',
    postalPlaceholder: 'e.g., 560038',
    postalHint: '6-digit Indian PIN code (cannot start with 0)',
    postalPattern: '^[1-9][0-9]{5}$',
    states: INDIA_STATES,
  },
  {
    name: 'United States',
    code: 'US',
    phonePlaceholder: '+1 (555) 000-0000',
    postalLabel: 'ZIP Code',
    postalPlaceholder: 'e.g., 94105',
    postalHint: '5-digit US ZIP code (or ZIP+4)',
    postalPattern: '^\\d{5}(-\\d{4})?$',
    states: [
      {
        name: 'California',
        type: 'State',
        cities: dedupeCities([
          {
            name: 'San Francisco',
            district: 'San Francisco County',
            latitude: 37.7749,
            longitude: -122.4194,
            localities: [
              { name: 'Mission District', latitude: 37.7599, longitude: -122.4148, pinCode: '94110' },
              { name: 'SoMa (South of Market)', latitude: 37.7785, longitude: -122.4056, pinCode: '94103' },
              { name: 'Sunset District', latitude: 37.7603, longitude: -122.4944, pinCode: '94122' },
              { name: 'Marina District', latitude: 37.8037, longitude: -122.4368, pinCode: '94123' },
            ],
          },
          {
            name: 'Los Angeles',
            district: 'Los Angeles County',
            latitude: 34.0522,
            longitude: -118.2437,
            localities: [
              { name: 'Downtown LA', latitude: 34.0407, longitude: -118.2468, pinCode: '90012' },
              { name: 'Santa Monica', latitude: 34.0195, longitude: -118.4912, pinCode: '90401' },
            ],
          },
        ]),
      },
      {
        name: 'New York',
        type: 'State',
        cities: dedupeCities([
          {
            name: 'New York City',
            district: 'Manhattan',
            latitude: 40.7128,
            longitude: -74.006,
            localities: [
              { name: 'Manhattan Midtown', latitude: 40.7549, longitude: -73.984, pinCode: '10018' },
              { name: 'Brooklyn Heights', latitude: 40.696, longitude: -73.9933, pinCode: '11201' },
            ],
          },
        ]),
      },
    ],
  },
  {
    name: 'United Kingdom',
    code: 'GB',
    phonePlaceholder: '+44 7700 900077',
    postalLabel: 'Postcode',
    postalPlaceholder: 'e.g., SW1A 1AA',
    postalHint: 'Valid UK postcode (e.g., SW1A 1AA)',
    postalPattern: '^[A-Za-z]{1,2}\\d[A-Za-z\\d]?\\s*\\d[A-Za-z]{2}$',
    states: [
      {
        name: 'England',
        type: 'Region',
        cities: dedupeCities([
          {
            name: 'London',
            district: 'Greater London',
            latitude: 51.5072,
            longitude: -0.1276,
            localities: [
              { name: 'Westminster', latitude: 51.4975, longitude: -0.1357, pinCode: 'SW1A 1AA' },
              { name: 'Camden', latitude: 51.539, longitude: -0.1426, pinCode: 'NW1 8NH' },
              { name: 'Canary Wharf', latitude: 51.5054, longitude: -0.0235, pinCode: 'E14 5AB' },
            ],
          },
          { name: 'Manchester', district: 'Greater Manchester', latitude: 53.4808, longitude: -2.2426, localities: [] },
        ]),
      },
      {
        name: 'Scotland',
        type: 'Region',
        cities: dedupeCities([
          { name: 'Edinburgh', district: 'City of Edinburgh', latitude: 55.9533, longitude: -3.1883, localities: [] },
        ]),
      },
    ],
  },
  {
    name: 'Canada',
    code: 'CA',
    phonePlaceholder: '+1 (416) 555-0199',
    postalLabel: 'Postal Code',
    postalPlaceholder: 'e.g., M5V 2T6',
    postalHint: 'Canadian postal code (e.g., M5V 2T6)',
    postalPattern: '^[A-Za-z]\\d[A-Za-z]\\s*\\d[A-Za-z]\\d$',
    states: [
      {
        name: 'Ontario',
        type: 'Region',
        cities: dedupeCities([
          {
            name: 'Toronto',
            district: 'Toronto',
            latitude: 43.6532,
            longitude: -79.3832,
            localities: [
              { name: 'Downtown Toronto', latitude: 43.6544, longitude: -79.3807, pinCode: 'M5B 2H1' },
              { name: 'North York', latitude: 43.7615, longitude: -79.4111, pinCode: 'M2N 5S2' },
            ],
          },
        ]),
      },
      {
        name: 'British Columbia',
        type: 'Region',
        cities: dedupeCities([
          { name: 'Vancouver', district: 'Metro Vancouver', latitude: 49.2827, longitude: -123.1207, localities: [] },
        ]),
      },
    ],
  },
  {
    name: 'Australia',
    code: 'AU',
    phonePlaceholder: '+61 412 345 678',
    postalLabel: 'Postcode',
    postalPlaceholder: 'e.g., 2000',
    postalHint: '4-digit Australian postcode',
    postalPattern: '^\\d{4}$',
    states: [
      {
        name: 'New South Wales',
        type: 'State',
        cities: dedupeCities([
          {
            name: 'Sydney',
            district: 'Greater Sydney',
            latitude: -33.8688,
            longitude: 151.2093,
            localities: [
              { name: 'Sydney CBD', latitude: -33.8688, longitude: 151.2093, pinCode: '2000' },
              { name: 'Parramatta', latitude: -33.815, longitude: 151.0011, pinCode: '2150' },
            ],
          },
        ]),
      },
      {
        name: 'Victoria',
        type: 'State',
        cities: dedupeCities([
          { name: 'Melbourne', district: 'Greater Melbourne', latitude: -37.8136, longitude: 144.9631, localities: [] },
        ]),
      },
    ],
  },
  {
    name: 'Singapore',
    code: 'SG',
    phonePlaceholder: '+65 9123 4567',
    postalLabel: 'Postal Code',
    postalPlaceholder: 'e.g., 018956',
    postalHint: '6-digit Singapore postal code',
    postalPattern: '^\\d{6}$',
    states: [
      {
        name: 'Central Region',
        type: 'Region',
        cities: dedupeCities([
          {
            name: 'Singapore',
            district: 'Central District',
            latitude: 1.3521,
            longitude: 103.8198,
            localities: [
              { name: 'Marina Bay', latitude: 1.2834, longitude: 103.8607, pinCode: '018956' },
              { name: 'Orchard', latitude: 1.3048, longitude: 103.8318, pinCode: '238801' },
              { name: 'Outram', latitude: 1.2797, longitude: 103.8396, pinCode: '169608' },
            ],
          },
        ]),
      },
    ],
  },
  {
    name: 'United Arab Emirates',
    code: 'AE',
    phonePlaceholder: '+971 50 123 4567',
    postalLabel: 'Postal / Area Code',
    postalPlaceholder: 'e.g., 00000',
    postalHint: '5-digit area / PO box code (or 00000)',
    postalPattern: '^\\d{5,6}$',
    states: [
      {
        name: 'Dubai',
        type: 'Region',
        cities: dedupeCities([
          {
            name: 'Dubai',
            district: 'Dubai',
            latitude: 25.2048,
            longitude: 55.2708,
            localities: [
              { name: 'Downtown Dubai', latitude: 25.1972, longitude: 55.2744, pinCode: '00000' },
              { name: 'Dubai Healthcare City', latitude: 25.2309, longitude: 55.3204, pinCode: '00000' },
            ],
          },
        ]),
      },
      {
        name: 'Abu Dhabi',
        type: 'Region',
        cities: dedupeCities([
          { name: 'Abu Dhabi', district: 'Abu Dhabi', latitude: 24.4539, longitude: 54.3773, localities: [] },
        ]),
      },
    ],
  },
];

export const DEFAULT_COUNTRY_NAME = 'India';

export const MAJOR_INDIA_CITIES: string[] = [
  'Bengaluru',
  'Mumbai',
  'Hyderabad',
  'Chennai',
  'Delhi',
  'Kolkata',
  'Pune',
  'Ahmedabad',
  'Jaipur',
  'Lucknow',
  'Kochi',
  'Coimbatore',
];

function slugSegment(val: string): string {
  return val
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function buildLocationId(
  country: string,
  state: string,
  district: string,
  city: string,
  locality = '',
  pinCode = ''
): string {
  const parts = [country, state, district, city, locality, pinCode]
    .map((p) => slugSegment(p))
    .filter(Boolean);
  return `loc-${parts.join('_')}`;
}

function normalizeCityAlias(cityName: string): string {
  const lower = cityName.trim().toLowerCase();
  if (lower === 'new delhi' || lower === 'delhi ncr') return 'delhi';
  if (lower === 'bangalore') return 'bengaluru';
  if (lower === 'bombay') return 'mumbai';
  if (lower === 'madras') return 'chennai';
  if (lower === 'calcutta') return 'kolkata';
  if (lower === 'cochin') return 'kochi';
  if (lower === 'mysore') return 'mysuru';
  if (lower === 'mangalore') return 'mangaluru';
  if (lower === 'trivandrum') return 'thiruvananthapuram';
  return lower;
}

export function getCountryEntry(countryName: string): CountryEntry | undefined {
  const q = countryName.trim().toLowerCase();
  return COUNTRIES_DATA.find((c) => c.name.toLowerCase() === q);
}

export function getStatesForCountry(countryName: string, query = ''): StateEntry[] {
  const country = getCountryEntry(countryName);
  if (!country) return [];
  const q = query.trim().toLowerCase();
  const list = country.states;
  if (!q) return list;
  return list.filter((s) => s.name.toLowerCase().includes(q));
}

export function getDistrictsForState(
  countryName: string,
  stateName: string,
  query = ''
): { name: string; cityCount: number }[] {
  const country = getCountryEntry(countryName);
  if (!country) return [];
  const state = country.states.find((s) => s.name.toLowerCase() === stateName.trim().toLowerCase());
  if (!state) return [];

  const counts = new Map<string, number>();
  for (const city of state.cities) {
    const distName = city.district || city.name;
    counts.set(distName, (counts.get(distName) || 0) + 1);
  }

  const q = query.trim().toLowerCase();
  const entries = Array.from(counts.entries()).map(([name, cityCount]) => ({ name, cityCount }));
  if (!q) return entries;
  return entries.filter((d) => d.name.toLowerCase().includes(q));
}

export function getCitiesForState(
  countryName: string,
  stateName: string,
  query = '',
  districtName = ''
): CityEntry[] {
  const country = getCountryEntry(countryName);
  if (!country) return [];
  const state = country.states.find((s) => s.name.toLowerCase() === stateName.trim().toLowerCase());
  if (!state) return [];

  const distQ = districtName.trim().toLowerCase();
  let cities = state.cities;
  if (distQ) {
    cities = cities.filter((c) => c.district.toLowerCase() === distQ);
  }

  const q = query.trim().toLowerCase();
  if (!q) return cities;
  const aliasQ = normalizeCityAlias(q);
  return cities.filter(
    (c) =>
      c.name.toLowerCase().includes(q) ||
      c.name.toLowerCase().includes(aliasQ) ||
      c.district.toLowerCase().includes(q)
  );
}

export function getLocalitiesForCity(
  countryName: string,
  stateName: string,
  cityName: string,
  query = '',
  districtName = ''
): {
  cityFound: boolean;
  district?: string;
  cityCenter?: { latitude: number; longitude: number };
  localities: LocalityEntry[];
} {
  const country = getCountryEntry(countryName);
  if (!country) return { cityFound: false, localities: [] };
  const state = country.states.find((s) => s.name.toLowerCase() === stateName.trim().toLowerCase());
  if (!state) return { cityFound: false, localities: [] };

  const targetCityKey = normalizeCityAlias(cityName);
  const distKey = districtName.trim().toLowerCase();

  const city = state.cities.find((c) => {
    const matchesCity = normalizeCityAlias(c.name) === targetCityKey;
    if (!matchesCity) return false;
    if (distKey && c.district.toLowerCase() !== distKey) return false;
    return true;
  });

  if (!city) return { cityFound: false, localities: [] };

  const q = query.trim().toLowerCase();
  const filtered = q
    ? city.localities.filter(
        (l) =>
          l.name.toLowerCase().includes(q) ||
          (l.pinCode ? l.pinCode.toLowerCase().includes(q) : false)
      )
    : city.localities;

  return {
    cityFound: true,
    district: city.district,
    cityCenter: { latitude: city.latitude, longitude: city.longitude },
    localities: filtered,
  };
}

export interface CitySearchResult {
  city: string;
  district: string;
  state: string;
  country: string;
  latitude: number;
  longitude: number;
  localityCount: number;
  samplePinCode?: string;
}

export function searchIndianLocations(
  query = '',
  stateFilter = '',
  districtFilter = ''
): CitySearchResult[] {
  const india = getCountryEntry(DEFAULT_COUNTRY_NAME);
  if (!india) return [];

  const q = query.trim().toLowerCase();
  const aliasQ = normalizeCityAlias(q);
  const stQ = stateFilter.trim().toLowerCase();
  const dtQ = districtFilter.trim().toLowerCase();
  const results: CitySearchResult[] = [];
  const seen = new Set<string>();

  for (const st of india.states) {
    if (stQ && st.name.toLowerCase() !== stQ) continue;
    for (const c of st.cities) {
      if (dtQ && c.district.toLowerCase() !== dtQ) continue;

      const localityMatches =
        q.length > 0 &&
        c.localities.some(
          (l) => l.name.toLowerCase().includes(q) || (l.pinCode ? l.pinCode.includes(q) : false)
        );
      const cityMatches =
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.name.toLowerCase().includes(aliasQ) ||
        c.district.toLowerCase().includes(q) ||
        st.name.toLowerCase().includes(q) ||
        localityMatches;

      if (!cityMatches) continue;
      const dedupeKey = `${st.name.toLowerCase()}::${c.name.toLowerCase()}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);

      results.push({
        city: c.name,
        district: c.district,
        state: st.name,
        country: india.name,
        latitude: c.latitude,
        longitude: c.longitude,
        localityCount: c.localities.length,
        samplePinCode: c.localities[0]?.pinCode,
      });
    }
  }

  return results;
}

export function resolvePinCode(pinCode: string): {
  found: boolean;
  country: string;
  state?: string;
  district?: string;
  city?: string;
  locality?: string;
  pinCode: string;
  latitude?: number;
  longitude?: number;
} {
  const cleanPin = pinCode.trim();
  const india = getCountryEntry(DEFAULT_COUNTRY_NAME);
  if (!india || !/^[1-9][0-9]{5}$/.test(cleanPin)) {
    return { found: false, country: DEFAULT_COUNTRY_NAME, pinCode: cleanPin };
  }

  for (const st of india.states) {
    for (const c of st.cities) {
      for (const loc of c.localities) {
        if (loc.pinCode === cleanPin) {
          return {
            found: true,
            country: india.name,
            state: st.name,
            district: loc.district || c.district,
            city: c.name,
            locality: loc.name,
            pinCode: cleanPin,
            latitude: loc.latitude,
            longitude: loc.longitude,
          };
        }
      }
    }
  }

  return { found: false, country: india.name, pinCode: cleanPin };
}

export function resolveCityCenter(cityName: string): {
  found: boolean;
  country: string;
  state: string;
  district: string;
  city: string;
  latitude: number;
  longitude: number;
  pinCode: string;
  localities: LocalityEntry[];
} {
  const india = getCountryEntry(DEFAULT_COUNTRY_NAME)!;
  const target = normalizeCityAlias(cityName || 'Bengaluru');

  for (const st of india.states) {
    for (const c of st.cities) {
      if (normalizeCityAlias(c.name) === target || c.district.toLowerCase() === target) {
        return {
          found: true,
          country: india.name,
          state: st.name,
          district: c.district,
          city: c.name,
          latitude: c.latitude,
          longitude: c.longitude,
          pinCode: c.localities[0]?.pinCode || '560001',
          localities: c.localities,
        };
      }
    }
  }

  // Fallback to Bengaluru (India default center — never foreign coordinates)
  return {
    found: false,
    country: 'India',
    state: 'Karnataka',
    district: 'Bengaluru Urban',
    city: cityName.trim() || 'Bengaluru',
    latitude: 12.9716,
    longitude: 77.5946,
    pinCode: '560001',
    localities: [],
  };
}

export interface LocationValidationInput {
  country?: string;
  state: string;
  district?: string;
  city: string;
  locality: string;
  pinCode: string;
  manualLocationEntry?: boolean;
}

export interface LocationValidationResult {
  valid: boolean;
  error?: string;
  normalized?: NormalizedLocationRecord;
}

export function validateLocationHierarchy(input: LocationValidationInput): LocationValidationResult {
  const countryName = (input.country || DEFAULT_COUNTRY_NAME).trim();
  const stateName = (input.state || '').trim();
  const districtInput = (input.district || '').trim();
  const cityName = (input.city || '').trim();
  const localityName = (input.locality || '').trim();
  const pinCode = (input.pinCode || '').trim().toUpperCase();
  const manual = Boolean(input.manualLocationEntry);

  const country = getCountryEntry(countryName);
  if (!country) {
    return { valid: false, error: 'Please select a supported country.' };
  }

  const state = country.states.find((s) => s.name.toLowerCase() === stateName.toLowerCase());
  if (!state) {
    return {
      valid: false,
      error: `Selected state / union territory "${stateName || '(empty)'}" is not valid for ${country.name}.`,
    };
  }

  if (!cityName || cityName.length < 2) {
    return { valid: false, error: 'Please select or enter a valid City / Town.' };
  }

  if (!localityName || localityName.length < 2) {
    return { valid: false, error: 'Please select or enter a valid Area / Locality.' };
  }

  const postalRegex = new RegExp(country.postalPattern);
  if (!postalRegex.test(pinCode)) {
    return {
      valid: false,
      error: `Invalid ${country.postalLabel} for ${country.name}. ${country.postalHint}.`,
    };
  }

  const targetCityKey = normalizeCityAlias(cityName);
  const matchedCity = state.cities.find((c) => normalizeCityAlias(c.name) === targetCityKey);

  if (!matchedCity) {
    if (!manual) {
      return {
        valid: false,
        error: `City "${cityName}" was not found under ${state.name}, ${country.name}. Enable manual entry if your town is not listed.`,
      };
    }
    const resolvedDistrict = districtInput || cityName;
    const fallbackCity = state.cities[0];
    const lat = fallbackCity ? fallbackCity.latitude : 20.5937;
    const lon = fallbackCity ? fallbackCity.longitude : 78.9629;
    return {
      valid: true,
      normalized: {
        locationId: buildLocationId(country.name, state.name, resolvedDistrict, cityName, localityName, pinCode),
        country: country.name,
        state: state.name,
        district: resolvedDistrict,
        city: cityName,
        locality: localityName,
        pinCode,
        latitude: lat,
        longitude: lon,
        manualLocationEntry: true,
      },
    };
  }

  const resolvedDistrict = districtInput || matchedCity.district;
  if (
    districtInput &&
    matchedCity.district.toLowerCase() !== districtInput.toLowerCase() &&
    !manual
  ) {
    return {
      valid: false,
      error: `City "${matchedCity.name}" belongs to "${matchedCity.district}" district, not "${districtInput}".`,
    };
  }

  const matchedLocality = matchedCity.localities.find(
    (l) => l.name.toLowerCase() === localityName.toLowerCase()
  );

  if (!matchedLocality) {
    if (!manual && matchedCity.localities.length > 0) {
      return {
        valid: false,
        error: `Area / Locality "${localityName}" does not belong to ${matchedCity.name}, ${state.name}. Select a listed locality or enable manual entry.`,
      };
    }
    return {
      valid: true,
      normalized: {
        locationId: buildLocationId(
          country.name,
          state.name,
          resolvedDistrict,
          matchedCity.name,
          localityName,
          pinCode
        ),
        country: country.name,
        state: state.name,
        district: resolvedDistrict,
        city: matchedCity.name,
        locality: localityName,
        pinCode,
        latitude: matchedCity.latitude,
        longitude: matchedCity.longitude,
        manualLocationEntry: true,
      },
    };
  }

  return {
    valid: true,
    normalized: {
      locationId: buildLocationId(
        country.name,
        state.name,
        matchedLocality.district || resolvedDistrict,
        matchedCity.name,
        matchedLocality.name,
        pinCode
      ),
      country: country.name,
      state: state.name,
      district: matchedLocality.district || resolvedDistrict,
      city: matchedCity.name,
      locality: matchedLocality.name,
      pinCode,
      latitude: matchedLocality.latitude,
      longitude: matchedLocality.longitude,
      manualLocationEntry: manual,
    },
  };
}

export function validateDonorLocation(input: LocationValidationInput): LocationValidationResult {
  return validateLocationHierarchy(input);
}

export interface IndiaSeedLocationNode {
  country: string;
  state: string;
  district: string;
  city: string;
  locality: string;
  pinCode: string;
  latitude: number;
  longitude: number;
  locationId: string;
  weight: number;
}

const CITY_WEIGHT_MAP: Record<string, number> = {
  bengaluru: 14,
  mumbai: 13,
  delhi: 12,
  hyderabad: 10,
  chennai: 10,
  kolkata: 8,
  pune: 8,
  ahmedabad: 7,
  jaipur: 6,
  kochi: 5,
  coimbatore: 5,
  lucknow: 5,
  indore: 4,
  bhopal: 4,
  visakhapatnam: 4,
  nagpur: 4,
  thiruvananthapuram: 4,
  chandigarh: 4,
  mysuru: 4,
  mangaluru: 4,
  surat: 3,
  noida: 3,
  gurugram: 3,
  patna: 3,
  bhubaneswar: 3,
  guwahati: 3,
};

const STATE_FALLBACK_PIN_PREFIX: Record<string, string> = {
  'andhra pradesh': '520',
  'arunachal pradesh': '791',
  'assam': '781',
  'bihar': '800',
  'chhattisgarh': '492',
  'goa': '403',
  'gujarat': '380',
  'haryana': '122',
  'himachal pradesh': '171',
  'jharkhand': '834',
  'karnataka': '560',
  'kerala': '682',
  'madhya pradesh': '462',
  'maharashtra': '400',
  'manipur': '795',
  'meghalaya': '793',
  'mizoram': '796',
  'nagaland': '797',
  'odisha': '751',
  'punjab': '141',
  'rajasthan': '302',
  'sikkim': '737',
  'tamil nadu': '600',
  'telangana': '500',
  'tripura': '799',
  'uttar pradesh': '226',
  'uttarakhand': '248',
  'west bengal': '700',
  'andaman and nicobar islands': '744',
  'chandigarh': '160',
  'dadra and nagar haveli and daman and diu': '396',
  'delhi': '110',
  'jammu and kashmir': '190',
  'ladakh': '194',
  'lakshadweep': '682',
  'puducherry': '605',
};

export function getAllIndiaSeedLocations(): IndiaSeedLocationNode[] {
  const india = getCountryEntry(DEFAULT_COUNTRY_NAME);
  if (!india) return [];

  const nodes: IndiaSeedLocationNode[] = [];

  for (const state of india.states) {
    const prefix = STATE_FALLBACK_PIN_PREFIX[state.name.toLowerCase()] || '560';
    for (let cityIdx = 0; cityIdx < state.cities.length; cityIdx++) {
      const city = state.cities[cityIdx];
      const baseWeight = CITY_WEIGHT_MAP[city.name.toLowerCase()] || 1;
      if (city.localities.length > 0) {
        const perLocalityWeight = Math.max(1, Math.round((baseWeight * 10) / city.localities.length));
        for (const loc of city.localities) {
          const pin = loc.pinCode || `${prefix}001`;
          const district = loc.district || city.district || city.name;
          nodes.push({
            country: india.name,
            state: state.name,
            district,
            city: city.name,
            locality: loc.name,
            pinCode: pin,
            latitude: loc.latitude,
            longitude: loc.longitude,
            locationId: buildLocationId(india.name, state.name, district, city.name, loc.name, pin),
            weight: perLocalityWeight,
          });
        }
      } else {
        const pin = `${prefix}${String((cityIdx + 1) * 10 + 1).padStart(3, '0')}`;
        const locality = `${city.name} Central`;
        nodes.push({
          country: india.name,
          state: state.name,
          district: city.district || city.name,
          city: city.name,
          locality,
          pinCode: pin,
          latitude: city.latitude,
          longitude: city.longitude,
          locationId: buildLocationId(india.name, state.name, city.district || city.name, city.name, locality, pin),
          weight: Math.max(1, baseWeight * 3),
        });
      }
    }
  }

  return nodes;
}


