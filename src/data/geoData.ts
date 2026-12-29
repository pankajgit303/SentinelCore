import type { GeoArcDefinition, GeoHub, GlobeCameraPresetId } from '../types/soc.js';

export const GLOBE_RADIUS = 10;
export const EARTH_RADIUS_KM = 6371;
export const INDIA_CENTER_LAT = 21.5;
export const INDIA_CENTER_LON = 79.0;

/**
 * Converts geographic latitude/longitude (degrees) into a 3D Cartesian coordinate
 * aligned identically with Three.js SphereGeometry equirectangular UV projection.
 */
export function latLonToVector3(
  lat: number,
  lon: number,
  radius = GLOBE_RADIUS,
): [number, number, number] {
  const phi = ((lon + 180) * Math.PI) / 180;
  const theta = ((90 - lat) * Math.PI) / 180;
  const x = -radius * Math.cos(phi) * Math.sin(theta);
  const y = radius * Math.cos(theta);
  const z = radius * Math.sin(phi) * Math.sin(theta);
  return [x, y, z];
}

/** Inverse of latLonToVector3 — returns [lat, lon] in degrees for any world-space point. */
export function vector3ToLatLon(x: number, y: number, z: number): [number, number] {
  const r = Math.hypot(x, y, z) || 1;
  const lat = 90 - (Math.acos(Math.max(-1, Math.min(1, y / r))) * 180) / Math.PI;
  let lon = (Math.atan2(z, -x) * 180) / Math.PI - 180;
  if (lon < -180) lon += 360;
  if (lon > 180) lon -= 360;
  return [lat, lon];
}

export function formatLat(lat: number): string {
  return `${Math.abs(lat).toFixed(2)}°${lat >= 0 ? 'N' : 'S'}`;
}

export function formatLon(lon: number): string {
  return `${Math.abs(lon).toFixed(2)}°${lon >= 0 ? 'E' : 'W'}`;
}

export const GEO_HUBS: GeoHub[] = [
  // ── 6 Protected Indian Sovereign Enterprise & Critical Infrastructure Hubs ──
  {
    id: 'dc-in-west',
    name: 'IN-West (Mumbai)',
    shortName: 'IN-West',
    city: 'Mumbai',
    countryCode: 'IN',
    country: 'India',
    region: 'India Sovereign',
    sector: 'BFSI, FinTech & UPI/NPCI Core',
    lat: 19.076,
    lon: 72.8777,
    type: 'datacenter',
    ip: '103.21.58.10',
    asn: 'AS55836',
    mappedNodeId: 'core-db',
  },
  {
    id: 'dc-in-north',
    name: 'IN-North (Delhi NCR)',
    shortName: 'IN-North',
    city: 'Delhi NCR',
    countryCode: 'IN',
    country: 'India',
    region: 'India Sovereign',
    sector: 'National Gov & NCIIPC Defense Hub',
    lat: 28.6139,
    lon: 77.209,
    type: 'datacenter',
    ip: '103.27.9.14',
    asn: 'AS4755',
    mappedNodeId: 'iam-vault',
  },
  {
    id: 'dc-in-south',
    name: 'IN-South (Bengaluru)',
    shortName: 'IN-South',
    city: 'Bengaluru',
    countryCode: 'IN',
    country: 'India',
    region: 'India Sovereign',
    sector: 'AI Cloud & Enterprise SaaS Core',
    lat: 12.9716,
    lon: 77.5946,
    type: 'datacenter',
    ip: '103.84.22.40',
    asn: 'AS16509',
    mappedNodeId: 'k8s-workers',
  },
  {
    id: 'dc-in-central',
    name: 'IN-Central (Hyderabad)',
    shortName: 'IN-Central',
    city: 'Hyderabad',
    countryCode: 'IN',
    country: 'India',
    region: 'India Sovereign',
    sector: 'Pharma, Enterprise & Data Vault',
    lat: 17.385,
    lon: 78.4867,
    type: 'datacenter',
    ip: '103.53.41.18',
    asn: 'AS13335',
    mappedNodeId: 'app-cluster',
  },
  {
    id: 'dc-in-southeast',
    name: 'IN-Southeast (Chennai)',
    shortName: 'IN-Southeast',
    city: 'Chennai',
    countryCode: 'IN',
    country: 'India',
    region: 'India Sovereign',
    sector: 'Subsea Cable & Telecom Gateway',
    lat: 13.0827,
    lon: 80.2707,
    type: 'datacenter',
    ip: '115.114.88.5',
    asn: 'AS9498',
    mappedNodeId: 'pub-gateway',
  },
  {
    id: 'dc-in-east',
    name: 'IN-East (Kolkata)',
    shortName: 'IN-East',
    city: 'Kolkata',
    countryCode: 'IN',
    country: 'India',
    region: 'India Sovereign',
    sector: 'Eastern Banking & Power Grid SCADA',
    lat: 22.5726,
    lon: 88.3639,
    type: 'datacenter',
    ip: '103.108.62.21',
    asn: 'AS24560',
    mappedNodeId: 'waf-balancer',
  },

  // ── 12 Cross-Border Threat & Ingress Origin Cities ─────────────────────────
  { id: 'org-beijing', name: 'Beijing Backbone', shortName: 'Beijing', city: 'Beijing', countryCode: 'CN', country: 'China', region: 'APAC', lat: 39.9, lon: 116.41, type: 'origin', ip: '103.149.86.18', asn: 'AS4134' },
  { id: 'org-moscow', name: 'Moscow Relay', shortName: 'Moscow', city: 'Moscow', countryCode: 'RU', country: 'Russia', region: 'EMEA', lat: 55.76, lon: 37.62, type: 'origin', ip: '185.220.101.47', asn: 'AS49505' },
  { id: 'org-seoul', name: 'Seoul IXP', shortName: 'Seoul', city: 'Seoul', countryCode: 'KR', country: 'South Korea', region: 'APAC', lat: 37.57, lon: 126.98, type: 'origin', ip: '211.234.119.65', asn: 'AS4766' },
  { id: 'org-amsterdam', name: 'Amsterdam AMS-IX', shortName: 'Amsterdam', city: 'Amsterdam', countryCode: 'NL', country: 'Netherlands', region: 'EMEA', lat: 52.37, lon: 4.9, type: 'origin', ip: '194.26.135.212', asn: 'AS60781' },
  { id: 'org-frankfurt', name: 'Frankfurt DE-CIX', shortName: 'Frankfurt', city: 'Frankfurt', countryCode: 'DE', country: 'Germany', region: 'EMEA', lat: 50.11, lon: 8.68, type: 'origin', ip: '198.51.100.24', asn: 'AS24940' },
  { id: 'org-london', name: 'London LINX', shortName: 'London', city: 'London', countryCode: 'GB', country: 'United Kingdom', region: 'EMEA', lat: 51.51, lon: -0.13, type: 'origin', ip: '185.44.78.22', asn: 'AS5089' },
  { id: 'org-new-york', name: 'New York Transit', shortName: 'New York', city: 'New York', countryCode: 'US', country: 'United States', region: 'Americas', lat: 40.71, lon: -74.01, type: 'origin', ip: '34.117.186.92', asn: 'AS14061' },
  { id: 'org-singapore', name: 'Singapore Equinix IX', shortName: 'Singapore', city: 'Singapore', countryCode: 'SG', country: 'Singapore', region: 'APAC', lat: 1.35, lon: 103.82, type: 'origin', ip: '103.253.144.72', asn: 'AS45899' },
  { id: 'org-dubai', name: 'Dubai UAE-IX', shortName: 'Dubai', city: 'Dubai', countryCode: 'AE', country: 'United Arab Emirates', region: 'EMEA', lat: 25.2, lon: 55.27, type: 'origin', ip: '94.200.143.17', asn: 'AS5384' },
  { id: 'org-sao-paulo', name: 'São Paulo IX.br', shortName: 'São Paulo', city: 'São Paulo', countryCode: 'BR', country: 'Brazil', region: 'Americas', lat: -23.55, lon: -46.63, type: 'origin', ip: '177.71.142.89', asn: 'AS28573' },
  { id: 'org-lagos', name: 'Lagos IXPN', shortName: 'Lagos', city: 'Lagos', countryCode: 'NG', country: 'Nigeria', region: 'EMEA', lat: 6.52, lon: 3.38, type: 'origin', ip: '197.210.84.115', asn: 'AS29465' },
  { id: 'org-sydney', name: 'Sydney NSW-IX', shortName: 'Sydney', city: 'Sydney', countryCode: 'AU', country: 'Australia', region: 'APAC', lat: -33.87, lon: 151.21, type: 'origin', ip: '203.2.218.54', asn: 'AS1221' },
];

export const GEO_HUB_MAP: Record<string, GeoHub> = Object.fromEntries(GEO_HUBS.map((h) => [h.id, h]));

export const DATA_CENTERS: GeoHub[] = GEO_HUBS.filter((h) => h.type === 'datacenter');
export const ORIGIN_HUBS: GeoHub[] = GEO_HUBS.filter((h) => h.type === 'origin');

/** Cross-border regions manageable through the Sovereign Geo-IP Blocklist. */
export const BLOCKABLE_REGIONS: Array<{
  code: string;
  country: string;
  city: string;
  asn: string;
  hubId: string;
}> = ORIGIN_HUBS.map((h) => ({
  code: h.countryCode,
  country: h.country,
  city: h.city,
  asn: h.asn,
  hubId: h.id,
}));

/**
 * Global & regional metro coordinates generating high-arcing cross-border & domestic
 * telemetry laser trails converging into the 6 Indian Sovereign Data Centers.
 */
export const AMBIENT_FLOW_CITIES: Array<{ lat: number; lon: number; cc: string }> = [
  // Domestic Indian Tier-1/Tier-2 edge telemetry feeds
  { lat: 23.02, lon: 72.57, cc: 'IN' }, // Ahmedabad GIFT City
  { lat: 18.52, lon: 73.86, cc: 'IN' }, // Pune
  { lat: 26.91, lon: 75.79, cc: 'IN' }, // Jaipur
  { lat: 26.85, lon: 80.95, cc: 'IN' }, // Lucknow
  { lat: 9.93, lon: 76.27, cc: 'IN' },  // Kochi Subsea Landing
  { lat: 26.14, lon: 91.74, cc: 'IN' }, // Guwahati NE Grid
  { lat: 30.73, lon: 76.78, cc: 'IN' }, // Chandigarh
  { lat: 20.3, lon: 85.82, cc: 'IN' },  // Bhubaneswar
  // Cross-border global cities arcing into India
  { lat: 37.77, lon: -122.42, cc: 'US' }, { lat: 39.04, lon: -77.49, cc: 'US' },
  { lat: 43.65, lon: -79.38, cc: 'CA' }, { lat: 19.43, lon: -99.13, cc: 'MX' },
  { lat: -34.6, lon: -58.38, cc: 'AR' }, { lat: 48.86, lon: 2.35, cc: 'FR' },
  { lat: 40.42, lon: -3.7, cc: 'ES' }, { lat: 41.9, lon: 12.5, cc: 'IT' },
  { lat: 59.33, lon: 18.07, cc: 'SE' }, { lat: 52.23, lon: 21.01, cc: 'PL' },
  { lat: 41.01, lon: 28.98, cc: 'TR' }, { lat: 30.04, lon: 31.24, cc: 'EG' },
  { lat: -1.29, lon: 36.82, cc: 'KE' }, { lat: -26.2, lon: 28.05, cc: 'ZA' },
  { lat: 24.71, lon: 46.68, cc: 'SA' }, { lat: 25.28, lon: 51.53, cc: 'QA' },
  { lat: 35.69, lon: 51.39, cc: 'IR' }, { lat: 43.24, lon: 76.89, cc: 'KZ' },
  { lat: 23.81, lon: 90.41, cc: 'BD' }, { lat: 6.93, lon: 79.86, cc: 'LK' },
  { lat: 27.72, lon: 85.32, cc: 'NP' }, { lat: 13.76, lon: 100.5, cc: 'TH' },
  { lat: 3.14, lon: 101.69, cc: 'MY' }, { lat: -6.21, lon: 106.85, cc: 'ID' },
  { lat: 14.6, lon: 120.98, cc: 'PH' }, { lat: 21.03, lon: 105.85, cc: 'VN' },
  { lat: 22.32, lon: 114.17, cc: 'HK' }, { lat: 31.23, lon: 121.47, cc: 'CN' },
  { lat: 25.03, lon: 121.56, cc: 'TW' }, { lat: 35.68, lon: 139.65, cc: 'JP' },
  { lat: 34.69, lon: 135.5, cc: 'JP' }, { lat: -37.81, lon: 144.96, cc: 'AU' },
  { lat: -36.85, lon: 174.76, cc: 'NZ' }, { lat: 59.93, lon: 30.36, cc: 'RU' },
];

/** Indian Sovereign Optical mTLS Backbone Mesh connecting the 6 hubs. */
export const BASELINE_GEO_ARCS: GeoArcDefinition[] = [
  { id: 'garc-mum-del', sourceHubId: 'dc-in-west', targetHubId: 'dc-in-north', protocol: 'Sovereign mTLS' },
  { id: 'garc-del-kol', sourceHubId: 'dc-in-north', targetHubId: 'dc-in-east', protocol: 'NCIIPC Optical' },
  { id: 'garc-kol-maa', sourceHubId: 'dc-in-east', targetHubId: 'dc-in-southeast', protocol: 'East-Coast DWDM' },
  { id: 'garc-maa-blr', sourceHubId: 'dc-in-southeast', targetHubId: 'dc-in-south', protocol: 'Subsea Backhaul' },
  { id: 'garc-blr-mum', sourceHubId: 'dc-in-south', targetHubId: 'dc-in-west', protocol: 'UPI Core Mesh' },
  { id: 'garc-hyd-mum', sourceHubId: 'dc-in-central', targetHubId: 'dc-in-west', protocol: 'BFSI Replication' },
  { id: 'garc-hyd-blr', sourceHubId: 'dc-in-central', targetHubId: 'dc-in-south', protocol: 'Cloud Sync' },
  { id: 'garc-hyd-del', sourceHubId: 'dc-in-central', targetHubId: 'dc-in-north', protocol: 'Gov Vault Mesh' },
];

/** Haversine great-circle distance in km. */
export function greatCircleKm(latA: number, lonA: number, latB: number, lonB: number): number {
  const toRad = Math.PI / 180;
  const dLat = (latB - latA) * toRad;
  const dLon = (lonB - lonA) * toRad;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(latA * toRad) * Math.cos(latB * toRad) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(a)));
}

export function nearestDataCenters(lat: number, lon: number, count = 1): GeoHub[] {
  return [...DATA_CENTERS]
    .sort((a, b) => greatCircleKm(lat, lon, a.lat, a.lon) - greatCircleKm(lat, lon, b.lat, b.lon))
    .slice(0, count);
}

export const GLOBE_CAMERA_PRESETS: Record<
  GlobeCameraPresetId,
  { label: string; lat: number; lon: number; distance: number }
> = {
  'india-focus': { label: 'India Focus', lat: 21.5, lon: 79.0, distance: 23.2 },
  'global-orbit': { label: 'Global Orbit', lat: 21.5, lon: 79.0, distance: 36.5 },
  'west-bfsi': { label: 'West/BFSI', lat: 18.9, lon: 72.87, distance: 18.2 },
  'north-gov': { label: 'North/Gov', lat: 28.5, lon: 77.2, distance: 18.2 },
  'south-cloud': { label: 'South/Cloud', lat: 13.8, lon: 78.9, distance: 18.4 },
  'focus-threat': { label: 'Threat', lat: 21.5, lon: 79.0, distance: 18.5 },
};
