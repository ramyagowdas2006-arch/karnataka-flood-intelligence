import { DistrictInfo } from '../types';

export const KARNATAKA_DISTRICTS: DistrictInfo[] = [
  // North Western / Belagavi Division
  { id: 'belagavi', name: 'Belagavi', division: 'Belagavi', basin: 'Krishna', lat: 15.8497, lng: 74.4977, headquarters: 'Belagavi', vulnerabilityIndex: 0.88, warningStatus: 'HIGH' },
  { id: 'bagalkot', name: 'Bagalkot', division: 'Belagavi', basin: 'Krishna', lat: 16.1691, lng: 75.6615, headquarters: 'Bagalkot', vulnerabilityIndex: 0.82, warningStatus: 'HIGH' },
  { id: 'vijayapura', name: 'Vijayapura', division: 'Belagavi', basin: 'Krishna', lat: 16.8302, lng: 75.7100, headquarters: 'Vijayapura', vulnerabilityIndex: 0.74, warningStatus: 'MODERATE' },
  { id: 'dharwad', name: 'Dharwad', division: 'Belagavi', basin: 'Krishna', lat: 15.4589, lng: 75.0078, headquarters: 'Dharwad', vulnerabilityIndex: 0.45, warningStatus: 'LOW' },
  { id: 'gadag', name: 'Gadag', division: 'Belagavi', basin: 'Krishna', lat: 15.4319, lng: 75.6359, headquarters: 'Gadag', vulnerabilityIndex: 0.42, warningStatus: 'LOW' },
  { id: 'haveri', name: 'Haveri', division: 'Belagavi', basin: 'Tungabhadra' as any, lat: 14.7950, lng: 75.3990, headquarters: 'Haveri', vulnerabilityIndex: 0.52, warningStatus: 'LOW' },
  { id: 'uttara_kannada', name: 'Uttara Kannada', division: 'Coastal', basin: 'West Flowing', lat: 14.8100, lng: 74.1300, headquarters: 'Karwar', vulnerabilityIndex: 0.86, warningStatus: 'HIGH' },

  // North Eastern / Kalaburagi Division
  { id: 'kalaburagi', name: 'Kalaburagi', division: 'Kalaburagi', basin: 'Krishna', lat: 17.3297, lng: 76.8343, headquarters: 'Kalaburagi', vulnerabilityIndex: 0.68, warningStatus: 'MODERATE' },
  { id: 'bidar', name: 'Bidar', division: 'Kalaburagi', basin: 'Godavari', lat: 17.9104, lng: 77.5199, headquarters: 'Bidar', vulnerabilityIndex: 0.38, warningStatus: 'LOW' },
  { id: 'raichur', name: 'Raichur', division: 'Kalaburagi', basin: 'Krishna', lat: 16.2008, lng: 77.3556, headquarters: 'Raichur', vulnerabilityIndex: 0.78, warningStatus: 'MODERATE' },
  { id: 'koppal', name: 'Koppal', division: 'Kalaburagi', basin: 'Tungabhadra' as any, lat: 15.3450, lng: 76.1550, headquarters: 'Koppal', vulnerabilityIndex: 0.49, warningStatus: 'LOW' },
  { id: 'ballari', name: 'Ballari', division: 'Kalaburagi', basin: 'Tungabhadra' as any, lat: 15.1394, lng: 76.9214, headquarters: 'Ballari', vulnerabilityIndex: 0.44, warningStatus: 'LOW' },
  { id: 'vijayanagara', name: 'Vijayanagara', division: 'Kalaburagi', basin: 'Tungabhadra' as any, lat: 15.2700, lng: 76.3900, headquarters: 'Hosapete', vulnerabilityIndex: 0.58, warningStatus: 'MODERATE' },
  { id: 'yadgir', name: 'Yadgir', division: 'Kalaburagi', basin: 'Krishna', lat: 16.7700, lng: 77.1300, headquarters: 'Yadgir', vulnerabilityIndex: 0.72, warningStatus: 'MODERATE' },

  // Central & Malnad / Mysuru Division
  { id: 'shivamogga', name: 'Shivamogga', division: 'Mysuru', basin: 'Tungabhadra' as any, lat: 13.9299, lng: 75.5681, headquarters: 'Shivamogga', vulnerabilityIndex: 0.84, warningStatus: 'HIGH' },
  { id: 'chikkamagaluru', name: 'Chikkamagaluru', division: 'Mysuru', basin: 'Cauvery', lat: 13.3153, lng: 75.7754, headquarters: 'Chikkamagaluru', vulnerabilityIndex: 0.79, warningStatus: 'HIGH' },
  { id: 'dakshina_kannada', name: 'Dakshina Kannada', division: 'Coastal', basin: 'West Flowing', lat: 12.9141, lng: 74.8560, headquarters: 'Mangaluru', vulnerabilityIndex: 0.89, warningStatus: 'HIGH' },
  { id: 'udupi', name: 'Udupi', division: 'Coastal', basin: 'West Flowing', lat: 13.3400, lng: 74.7400, headquarters: 'Udupi', vulnerabilityIndex: 0.85, warningStatus: 'HIGH' },
  { id: 'kodagu', name: 'Kodagu', division: 'Mysuru', basin: 'Cauvery', lat: 12.4244, lng: 75.7382, headquarters: 'Madikeri', vulnerabilityIndex: 0.92, warningStatus: 'HIGH' },
  { id: 'hassan', name: 'Hassan', division: 'Mysuru', basin: 'Cauvery', lat: 13.0033, lng: 76.1004, headquarters: 'Hassan', vulnerabilityIndex: 0.62, warningStatus: 'MODERATE' },
  { id: 'mandya', name: 'Mandya', division: 'Mysuru', basin: 'Cauvery', lat: 12.5200, lng: 76.9000, headquarters: 'Mandya', vulnerabilityIndex: 0.55, warningStatus: 'LOW' },
  { id: 'mysuru', name: 'Mysuru', division: 'Mysuru', basin: 'Cauvery', lat: 12.2958, lng: 76.6394, headquarters: 'Mysuru', vulnerabilityIndex: 0.64, warningStatus: 'MODERATE' },
  { id: 'chamarajanagar', name: 'Chamarajanagar', division: 'Mysuru', basin: 'Cauvery', lat: 11.9261, lng: 76.9437, headquarters: 'Chamarajanagar', vulnerabilityIndex: 0.48, warningStatus: 'LOW' },

  // South Interior / Bengaluru Division
  { id: 'bengaluru_urban', name: 'Bengaluru Urban', division: 'Bengaluru', basin: 'Cauvery', lat: 12.9716, lng: 77.5946, headquarters: 'Bengaluru', vulnerabilityIndex: 0.76, warningStatus: 'MODERATE' },
  { id: 'bengaluru_rural', name: 'Bengaluru Rural', division: 'Bengaluru', basin: 'Pennar', lat: 13.2200, lng: 77.5800, headquarters: 'Bengaluru', vulnerabilityIndex: 0.41, warningStatus: 'LOW' },
  { id: 'ramanagara', name: 'Ramanagara', division: 'Bengaluru', basin: 'Cauvery', lat: 12.7209, lng: 77.2799, headquarters: 'Ramanagara', vulnerabilityIndex: 0.51, warningStatus: 'LOW' },
  { id: 'kolar', name: 'Kolar', division: 'Bengaluru', basin: 'Pennar', lat: 13.1367, lng: 78.1291, headquarters: 'Kolar', vulnerabilityIndex: 0.35, warningStatus: 'LOW' },
  { id: 'chikkaballapura', name: 'Chikkaballapura', division: 'Bengaluru', basin: 'Pennar', lat: 13.4355, lng: 77.7275, headquarters: 'Chikkaballapura', vulnerabilityIndex: 0.36, warningStatus: 'LOW' },
  { id: 'tumakuru', name: 'Tumakuru', division: 'Bengaluru', basin: 'Pennar', lat: 13.3379, lng: 77.1010, headquarters: 'Tumakuru', vulnerabilityIndex: 0.42, warningStatus: 'LOW' },
  { id: 'chitradurga', name: 'Chitradurga', division: 'Bengaluru', basin: 'Krishna', lat: 14.2251, lng: 76.3980, headquarters: 'Chitradurga', vulnerabilityIndex: 0.39, warningStatus: 'LOW' },
  { id: 'davanagere', name: 'Davanagere', division: 'Bengaluru', basin: 'Tungabhadra' as any, lat: 14.4644, lng: 75.9218, headquarters: 'Davanagere', vulnerabilityIndex: 0.47, warningStatus: 'LOW' },
];

export const MAJOR_RIVERS = [
  { name: 'Krishna', basin: 'Krishna', color: '#38bdf8', points: [[74.0, 16.9], [74.8, 16.6], [75.8, 16.3], [76.8, 16.4], [77.4, 16.2]] },
  { name: 'Ghataprabha', basin: 'Krishna', color: '#67e8f9', points: [[74.3, 15.9], [74.8, 16.1], [75.3, 16.3], [75.8, 16.2]] },
  { name: 'Malaprabha', basin: 'Krishna', color: '#67e8f9', points: [[74.4, 15.6], [75.1, 15.7], [75.7, 15.9], [76.0, 16.1]] },
  { name: 'Bhima', basin: 'Krishna', color: '#7dd3fc', points: [[76.0, 17.5], [76.5, 17.2], [77.1, 16.7], [77.3, 16.4]] },
  { name: 'Tungabhadra', basin: 'Tungabhadra', color: '#0ea5e9', points: [[75.5, 14.0], [75.8, 14.6], [76.4, 15.3], [77.0, 15.5]] },
  { name: 'Sharavathi', basin: 'West Flowing', color: '#2dd4bf', points: [[75.2, 14.0], [74.8, 14.2], [74.4, 14.3]] },
  { name: 'Netravati', basin: 'West Flowing', color: '#2dd4bf', points: [[75.4, 13.0], [75.0, 12.9], [74.8, 12.9]] },
  { name: 'Cauvery', basin: 'Cauvery', color: '#3b82f6', points: [[75.5, 12.4], [76.0, 12.5], [76.7, 12.4], [77.0, 12.2], [77.7, 12.0]] },
  { name: 'Kabini', basin: 'Cauvery', color: '#60a5fa', points: [[76.3, 11.9], [76.7, 12.1], [76.9, 12.2]] },
];

export const COASTAL_DISTRICTS = ['Uttara Kannada', 'Udupi', 'Dakshina Kannada'];

/**
 * Checks if a station's district matches the active district filter
 * Supports 'All districts', 'Coastal Karnataka' (Uttara Kannada, Udupi, Dakshina Kannada),
 * or exact district name matching.
 */
export function matchesDistrictFilter(districtName: string, filter: string): boolean {
  if (!filter || filter === 'All districts') return true;
  if (filter === 'Coastal Karnataka') {
    return COASTAL_DISTRICTS.some((cd) => cd.toLowerCase() === districtName.toLowerCase());
  }
  return districtName.toLowerCase() === filter.toLowerCase();
}
