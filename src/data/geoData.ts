import type { GeoArcDefinition, GeoHub, GlobeCameraPresetId } from '../types/soc';

export const GLOBE_RADIUS = 10;
export const EARTH_RADIUS_KM = 6371;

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
  // ── 6 Protected Enterprise Data Centers ──────────────────────────────
  {
    id: 'dc-us-east',
    name: 'US-East (Virginia)',
    shortName: 'US-East',
    city: 'Ashburn, Virginia',
    countryCode: 'US',
    country: 'United States',
    region: 'Americas',
    lat: 39.04,
    lon: -77.49,
    type: 'datacenter',
    ip: '203.0.113.10',
    asn: 'AS14618',
    mappedNodeId: 'pub-gateway',
  },
  {
    id: 'dc-us-west',
    name: 'US-West (Oregon)',
    shortName: 'US-West',
    city: 'Boardman, Oregon',
    countryCode: 'US',
    country: 'United States',
    region: 'Americas',
    lat: 45.84,
    lon: -119.7,
    type: 'datacenter',
    ip: '203.0.113.68',
    asn: 'AS16509',
    mappedNodeId: 'edge-api',
  },
  {
    id: 'dc-eu-central',
    name: 'EU-Central (Frankfurt)',
    shortName: 'EU-Central',
    city: 'Frankfurt',
    countryCode: 'DE',
    country: 'Germany',
    region: 'EMEA',
    lat: 50.11,
    lon: 8.68,
    type: 'datacenter',
    ip: '198.51.100.24',
    asn: 'AS24940',
    mappedNodeId: 'waf-balancer',
  },
  {
    id: 'dc-ap-south',
    name: 'AP-South (Mumbai)',
    shortName: 'AP-South',
    city: 'Mumbai',
    countryCode: 'IN',
    country: 'India',
    region: 'APAC',
    lat: 19.08,
    lon: 72.88,
    type: 'datacenter',
    ip: '10.20.4.100',
    asn: 'AS16509',
    mappedNodeId: 'app-cluster',
  },
  {
    id: 'dc-ap-southeast',
    name: 'AP-Southeast (Singapore)',
    shortName: 'AP-Southeast',
    city: 'Singapore',
    countryCode: 'SG',
    country: 'Singapore',
    region: 'APAC',
    lat: 1.35,
    lon: 103.82,
    type: 'datacenter',
    ip: '10.10.99.5',
    asn: 'AS13335',
    mappedNodeId: 'core-db',
  },
  {
    id: 'dc-ap-northeast',
    name: 'AP-Northeast (Tokyo)',
    shortName: 'AP-Northeast',
    city: 'Tokyo',
    countryCode: 'JP',
    country: 'Japan',
    region: 'APAC',
    lat: 35.68,
    lon: 139.65,
    type: 'datacenter',
    ip: '10.10.2.15',
    asn: 'AS15169',
    mappedNodeId: 'iam-vault',
  },

  // ── 12 Global Traffic & Threat Origin Cities ─────────────────────────
  { id: 'org-london', name: 'London Edge IX', shortName: 'London', city: 'London', countryCode: 'GB', country: 'United Kingdom', region: 'EMEA', lat: 51.51, lon: -0.13, type: 'origin', ip: '185.44.78.22', asn: 'AS5089' },
  { id: 'org-new-york', name: 'New York Transit', shortName: 'New York', city: 'New York', countryCode: 'US', country: 'United States', region: 'Americas', lat: 40.71, lon: -74.01, type: 'origin', ip: '34.117.186.92', asn: 'AS14061' },
  { id: 'org-amsterdam', name: 'Amsterdam AMS-IX', shortName: 'Amsterdam', city: 'Amsterdam', countryCode: 'NL', country: 'Netherlands', region: 'EMEA', lat: 52.37, lon: 4.9, type: 'origin', ip: '194.26.135.212', asn: 'AS60781' },
  { id: 'org-sao-paulo', name: 'São Paulo Gateway', shortName: 'São Paulo', city: 'São Paulo', countryCode: 'BR', country: 'Brazil', region: 'Americas', lat: -23.55, lon: -46.63, type: 'origin', ip: '177.71.142.89', asn: 'AS28573' },
  { id: 'org-moscow', name: 'Moscow Relay', shortName: 'Moscow', city: 'Moscow', countryCode: 'RU', country: 'Russia', region: 'EMEA', lat: 55.76, lon: 37.62, type: 'origin', ip: '185.220.101.47', asn: 'AS49505' },
  { id: 'org-beijing', name: 'Beijing Backbone', shortName: 'Beijing', city: 'Beijing', countryCode: 'CN', country: 'China', region: 'APAC', lat: 39.9, lon: 116.41, type: 'origin', ip: '103.149.86.18', asn: 'AS4134' },
  { id: 'org-seoul', name: 'Seoul IXP', shortName: 'Seoul', city: 'Seoul', countryCode: 'KR', country: 'South Korea', region: 'APAC', lat: 37.57, lon: 126.98, type: 'origin', ip: '211.234.119.65', asn: 'AS4766' },
  { id: 'org-sydney', name: 'Sydney Core', shortName: 'Sydney', city: 'Sydney', countryCode: 'AU', country: 'Australia', region: 'APAC', lat: -33.87, lon: 151.21, type: 'origin', ip: '203.2.218.54', asn: 'AS1221' },
  { id: 'org-dubai', name: 'Dubai UAE-IX', shortName: 'Dubai', city: 'Dubai', countryCode: 'AE', country: 'United Arab Emirates', region: 'EMEA', lat: 25.2, lon: 55.27, type: 'origin', ip: '94.200.143.17', asn: 'AS5384' },
  { id: 'org-johannesburg', name: 'Johannesburg Exchange', shortName: 'Johannesburg', city: 'Johannesburg', countryCode: 'ZA', country: 'South Africa', region: 'EMEA', lat: -26.2, lon: 28.05, type: 'origin', ip: '196.25.188.34', asn: 'AS37457' },
  { id: 'org-toronto', name: 'Toronto TorIX', shortName: 'Toronto', city: 'Toronto', countryCode: 'CA', country: 'Canada', region: 'Americas', lat: 43.65, lon: -79.38, type: 'origin', ip: '142.112.54.201', asn: 'AS577' },
  { id: 'org-taipei', name: 'Taipei TWIX', shortName: 'Taipei', city: 'Taipei', countryCode: 'TW', country: 'Taiwan', region: 'APAC', lat: 25.03, lon: 121.56, type: 'origin', ip: '61.219.36.144', asn: 'AS3462' },
];

export const GEO_HUB_MAP: Record<string, GeoHub> = Object.fromEntries(GEO_HUBS.map((h) => [h.id, h]));

export const DATA_CENTERS: GeoHub[] = GEO_HUBS.filter((h) => h.type === 'datacenter');
export const ORIGIN_HUBS: GeoHub[] = GEO_HUBS.filter((h) => h.type === 'origin');

/** Country codes that can be managed through the Geo-IP Blocklist (derived from origin hubs). */
export const BLOCKABLE_REGIONS: Array<{ code: string; country: string; city: string; asn: string; hubId: string }> =
  ORIGIN_HUBS.filter((h) => h.countryCode !== 'US').map((h) => ({
    code: h.countryCode,
    country: h.country,
    city: h.city,
    asn: h.asn,
    hubId: h.id,
  }));

/**
 * Lightweight unlabeled real-world metro coordinates used for ambient
 * internet traffic flows (hundreds of laser trails without visual clutter).
 */
export const AMBIENT_FLOW_CITIES: Array<{ lat: number; lon: number; cc: string }> = [
  { lat: 34.05, lon: -118.24, cc: 'US' }, { lat: 41.88, lon: -87.63, cc: 'US' }, { lat: 29.76, lon: -95.37, cc: 'US' },
  { lat: 47.61, lon: -122.33, cc: 'US' }, { lat: 25.76, lon: -80.19, cc: 'US' }, { lat: 37.77, lon: -122.42, cc: 'US' },
  { lat: 19.43, lon: -99.13, cc: 'MX' }, { lat: 4.71, lon: -74.07, cc: 'CO' }, { lat: -12.05, lon: -77.04, cc: 'PE' },
  { lat: -34.6, lon: -58.38, cc: 'AR' }, { lat: -33.45, lon: -70.67, cc: 'CL' }, { lat: 49.28, lon: -123.12, cc: 'CA' },
  { lat: 45.5, lon: -73.57, cc: 'CA' }, { lat: 48.86, lon: 2.35, cc: 'FR' }, { lat: 40.42, lon: -3.7, cc: 'ES' },
  { lat: 41.9, lon: 12.5, cc: 'IT' }, { lat: 52.52, lon: 13.4, cc: 'DE' }, { lat: 59.33, lon: 18.07, cc: 'SE' },
  { lat: 52.23, lon: 21.01, cc: 'PL' }, { lat: 50.45, lon: 30.52, cc: 'UA' }, { lat: 41.01, lon: 28.98, cc: 'TR' },
  { lat: 30.04, lon: 31.24, cc: 'EG' }, { lat: 6.52, lon: 3.38, cc: 'NG' }, { lat: -1.29, lon: 36.82, cc: 'KE' },
  { lat: 33.57, lon: -7.59, cc: 'MA' }, { lat: 24.71, lon: 46.68, cc: 'SA' }, { lat: 35.69, lon: 51.39, cc: 'IR' },
  { lat: 28.61, lon: 77.21, cc: 'IN' }, { lat: 12.97, lon: 77.59, cc: 'IN' }, { lat: 13.08, lon: 80.27, cc: 'IN' },
  { lat: 22.57, lon: 88.36, cc: 'IN' }, { lat: 23.81, lon: 90.41, cc: 'BD' }, { lat: 13.76, lon: 100.5, cc: 'TH' },
  { lat: 14.6, lon: 120.98, cc: 'PH' }, { lat: -6.21, lon: 106.85, cc: 'ID' }, { lat: 3.14, lon: 101.69, cc: 'MY' },
  { lat: 21.03, lon: 105.85, cc: 'VN' }, { lat: 31.23, lon: 121.47, cc: 'CN' }, { lat: 22.32, lon: 114.17, cc: 'HK' },
  { lat: 23.13, lon: 113.26, cc: 'CN' }, { lat: 34.69, lon: 135.5, cc: 'JP' }, { lat: 43.06, lon: 141.35, cc: 'JP' },
  { lat: -37.81, lon: 144.96, cc: 'AU' }, { lat: -31.95, lon: 115.86, cc: 'AU' }, { lat: -36.85, lon: 174.76, cc: 'NZ' },
  { lat: 60.17, lon: 24.94, cc: 'FI' }, { lat: 53.35, lon: -6.26, cc: 'IE' }, { lat: 38.72, lon: -9.14, cc: 'PT' },
  { lat: 47.5, lon: 19.04, cc: 'HU' }, { lat: 44.43, lon: 26.1, cc: 'RO' }, { lat: 59.93, lon: 30.36, cc: 'RU' },
  { lat: 55.03, lon: 82.92, cc: 'RU' }, { lat: 43.24, lon: 76.89, cc: 'KZ' }, { lat: 24.86, lon: 67.0, cc: 'PK' },
  { lat: 33.69, lon: 73.06, cc: 'PK' }, { lat: -4.32, lon: 15.31, cc: 'CD' }, { lat: -33.92, lon: 18.42, cc: 'ZA' },
  { lat: 9.03, lon: 38.74, cc: 'ET' }, { lat: 64.15, lon: -21.94, cc: 'IS' }, { lat: 21.31, lon: -157.86, cc: 'US' },
];

export const BASELINE_GEO_ARCS: GeoArcDefinition[] = [
  { id: 'garc-use-usw', sourceHubId: 'dc-us-east', targetHubId: 'dc-us-west', protocol: 'mTLS Backbone' },
  { id: 'garc-us-eu', sourceHubId: 'dc-us-east', targetHubId: 'dc-eu-central', protocol: 'mTLS Backbone' },
  { id: 'garc-eu-in', sourceHubId: 'dc-eu-central', targetHubId: 'dc-ap-south', protocol: 'mTLS Backbone' },
  { id: 'garc-in-sg', sourceHubId: 'dc-ap-south', targetHubId: 'dc-ap-southeast', protocol: 'mTLS Backbone' },
  { id: 'garc-sg-jp', sourceHubId: 'dc-ap-southeast', targetHubId: 'dc-ap-northeast', protocol: 'mTLS Backbone' },
  { id: 'garc-jp-usw', sourceHubId: 'dc-ap-northeast', targetHubId: 'dc-us-west', protocol: 'Trans-Pacific TLS' },
];

/** Haversine great-circle distance in km. */
export function greatCircleKm(latA: number, lonA: number, latB: number, lonB: number): number {
  const toRad = Math.PI / 180;
  const dLat = (latB - latA) * toRad;
  const dLon = (lonB - lonA) * toRad;
  const a =
    Math.sin(dLat / 2) ** 2 + Math.cos(latA * toRad) * Math.cos(latB * toRad) * Math.sin(dLon / 2) ** 2;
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
  'global-orbit': { label: 'Global Orbit', lat: 20, lon: 20, distance: 37.0 },
  americas: { label: 'Americas', lat: 25, lon: -92, distance: 25.0 },
  emea: { label: 'EMEA', lat: 40, lon: 16, distance: 24.5 },
  apac: { label: 'APAC', lat: 18, lon: 114, distance: 25.0 },
  'focus-threat': { label: 'Focus Threat', lat: 38, lon: 14, distance: 22.0 },
};
