import type { Feature, FeatureCollection, LineString, Polygon } from 'geojson';
import { DATA_CENTERS, EARTH_RADIUS_KM } from '../data/geoData.js';
import type { GeoHub } from '../types/soc.js';

export interface VisitorGeoIntel {
  ip: string;
  city: string;
  region: string;
  country: string;
  countryCode: string;
  lat: number;
  lon: number;
  isp: string;
  asn: string;
  nearestHubId: string;
  nearestHubName: string;
  distanceToHubKm: number;
  estimatedFiberRttMs: number;
  source: 'live-geojs' | 'live-ipwhois' | 'live-ipapi' | 'offline-fallback';
  fetchedAtMs: number;
}

export interface OsintTraceResult {
  query: string;
  isDomain: boolean;
  resolvedIp: string;
  cnameChain: string[];
  dnsTtlSec: number | null;
  city: string;
  region: string;
  country: string;
  countryCode: string;
  lat: number;
  lon: number;
  isp: string;
  org: string;
  asn: string;
  originLabel: string;
  originLat: number;
  originLon: number;
  distanceKm: number;
  estimatedFiberRttMs: number;
  nearestIndianHubId: string;
  nearestIndianHubName: string;
  distanceToIndiaKm: number;
  riskPosture: 'TRUSTED_INFRA' | 'SOVEREIGN_GOV_BFSI' | 'EXTERNAL_TRANSIT';
  copilotSummary: string;
  tracedAtIst: string;
  source: 'live-osint' | 'offline-directory';
}

export interface EdgeNetworkTelemetry {
  liveRttMs: number;
  effectiveType: string;
  downlinkMbps: number | null;
  browserRttMs: number | null;
  online: boolean;
  measuredAtMs: number;
}

export interface SubseaCableSpec {
  id: string;
  name: string;
  capacityTbps: string;
  landingStations: string;
  owners: string;
  routeSummary: string;
  color: string;
  coordinates: Array<[number, number]>; // [lon, lat]
}

interface NavigatorConnectionLike {
  effectiveType?: string;
  downlink?: number;
  rtt?: number;
  saveData?: boolean;
}

/** Real approximate submarine fiber-optic cable corridors landing in Mumbai & Chennai. */
export const SUBSEA_CABLE_CORRIDORS: SubseaCableSpec[] = [
  {
    id: 'cable-smw6',
    name: 'SEA-ME-WE 6',
    capacityTbps: '126 Tbps',
    landingStations: 'Mumbai (Versova CLS) & Chennai (Santhome CLS)',
    owners: 'Bharti Airtel, Singtel, Orange, Telecom Egypt Consortium',
    routeSummary: 'Marseille → Suez / Red Sea → Djibouti → Mumbai → Chennai → Singapore',
    color: '#00F0FF',
    coordinates: [
      [5.37, 43.29], // Marseille
      [12.5, 37.9], // Sicily Strait
      [25.2, 34.1], // Eastern Med
      [32.31, 31.26], // Port Said / Suez N
      [32.56, 29.96], // Suez S
      [38.2, 21.5], // Red Sea Central
      [43.15, 11.59], // Djibouti / Bab-el-Mandeb
      [51.5, 13.8], // Gulf of Aden
      [63.0, 17.4], // Arabian Sea
      [72.8777, 19.076], // Mumbai Landing
      [72.1, 14.2], // Off Konkan Coast
      [75.4, 8.2], // Off Cape Comorin
      [80.8, 5.4], // South of Sri Lanka
      [81.6, 9.8], // SW Bay of Bengal
      [80.2707, 13.0827], // Chennai Landing
      [88.5, 10.6], // Central Bay of Bengal
      [95.4, 6.8], // North of Sumatra / Andaman Sea
      [100.2, 3.2], // Strait of Malacca
      [103.82, 1.35], // Singapore Tuas CLS
    ],
  },
  {
    id: 'cable-2africa-pearls',
    name: '2Africa Pearls',
    capacityTbps: '180 Tbps',
    landingStations: 'Mumbai (Prabhadevi / Versova CLS)',
    owners: 'Meta, Bharti Airtel, STC, Vodafone, WIOCC',
    routeSummary: 'Genoa / Barcelona → Suez → Jeddah → Muscat → Karachi Offshore → Mumbai',
    color: '#38BDF8',
    coordinates: [
      [8.93, 44.4], // Genoa
      [11.2, 39.2],
      [18.5, 35.4],
      [31.8, 31.5], // Egypt Med
      [32.56, 29.96], // Suez
      [39.17, 21.48], // Jeddah
      [43.4, 12.4], // Mandeb
      [49.5, 13.9], // Aden East
      [58.59, 23.61], // Muscat / Oman
      [64.2, 22.1], // Northern Arabian Sea
      [72.8777, 19.076], // Mumbai Landing
    ],
  },
  {
    id: 'cable-imewe',
    name: 'IMEWE (India–Middle East–Western Europe)',
    capacityTbps: '38.4 Tbps',
    landingStations: 'Mumbai (Tata Communications CLS)',
    owners: 'Tata Communications, Airtel, Etisalat, Orange, Ogero',
    routeSummary: 'Fujairah (UAE) → Gulf of Oman → Arabian Sea → Mumbai BFSI Core',
    color: '#22D3EE',
    coordinates: [
      [56.36, 25.13], // Fujairah UAE
      [59.8, 23.8], // Gulf of Oman
      [66.4, 21.0], // Arabian Sea
      [72.8777, 19.076], // Mumbai Landing
    ],
  },
  {
    id: 'cable-i2i',
    name: 'i2i Cable Network',
    capacityTbps: '32 Tbps',
    landingStations: 'Chennai (MRC Nagar CLS)',
    owners: 'Bharti Airtel & Singtel',
    routeSummary: 'Chennai → Bay of Bengal → Strait of Malacca → Singapore',
    color: '#00FF87',
    coordinates: [
      [80.2707, 13.0827], // Chennai Landing
      [85.6, 11.8], // Bay of Bengal
      [92.1, 9.2], // Near Nicobar Channel
      [97.8, 5.4], // Malacca North
      [101.2, 2.4], // Malacca South
      [103.82, 1.35], // Singapore
    ],
  },
  {
    id: 'cable-bbg',
    name: 'Bay of Bengal Gateway (BBG)',
    capacityTbps: '55 Tbps',
    landingStations: 'Mumbai & Chennai Dual-Coast CLS',
    owners: 'Reliance Jio, Vodafone, Singtel, Telekom Malaysia, Etisalat',
    routeSummary: 'Muscat / Fujairah → Mumbai → Colombo Offshore → Chennai → Penang → Singapore',
    color: '#67E8F9',
    coordinates: [
      [58.59, 23.61], // Muscat
      [66.0, 20.4],
      [72.8777, 19.076], // Mumbai
      [74.2, 12.6],
      [79.86, 6.93], // Colombo
      [81.8, 8.9],
      [80.2707, 13.0827], // Chennai
      [90.4, 9.8],
      [100.33, 5.41], // Penang
      [103.82, 1.35], // Singapore
    ],
  },
];

const WELL_KNOWN_OSINT_DIRECTORY: Record<
  string,
  {
    ip: string;
    city: string;
    region: string;
    country: string;
    countryCode: string;
    lat: number;
    lon: number;
    isp: string;
    org: string;
    asn: string;
  }
> = {
  '1.1.1.1': {
    ip: '1.1.1.1',
    city: 'Sydney',
    region: 'New South Wales',
    country: 'Australia',
    countryCode: 'AU',
    lat: -33.8688,
    lon: 151.2093,
    isp: 'Cloudflare, Inc.',
    org: 'APNIC and Cloudflare DNS Resolver',
    asn: 'AS13335',
  },
  '8.8.8.8': {
    ip: '8.8.8.8',
    city: 'Mountain View',
    region: 'California',
    country: 'United States',
    countryCode: 'US',
    lat: 37.4056,
    lon: -122.0775,
    isp: 'Google LLC',
    org: 'Google Public DNS',
    asn: 'AS15169',
  },
  '9.9.9.9': {
    ip: '9.9.9.9',
    city: 'Zurich',
    region: 'Zurich',
    country: 'Switzerland',
    countryCode: 'CH',
    lat: 47.3769,
    lon: 8.5417,
    isp: 'Quad9',
    org: 'Quad9 Threat-Blocking DNS',
    asn: 'AS19281',
  },
  'github.com': {
    ip: '140.82.121.4',
    city: 'Frankfurt',
    region: 'Hesse',
    country: 'Germany',
    countryCode: 'DE',
    lat: 50.1109,
    lon: 8.6821,
    isp: 'GitHub, Inc.',
    org: 'GitHub EU Edge PoP',
    asn: 'AS36459',
  },
  'rbi.org.in': {
    ip: '103.21.58.44',
    city: 'Mumbai',
    region: 'Maharashtra',
    country: 'India',
    countryCode: 'IN',
    lat: 19.076,
    lon: 72.8777,
    isp: 'Reserve Bank Information Technology (ReBIT)',
    org: 'Reserve Bank of India Sovereign Core',
    asn: 'AS55836',
  },
  'npci.org.in': {
    ip: '103.14.120.18',
    city: 'Hyderabad',
    region: 'Telangana',
    country: 'India',
    countryCode: 'IN',
    lat: 17.385,
    lon: 78.4867,
    isp: 'National Payments Corporation of India',
    org: 'NPCI UPI / IMPS Sovereign Switch',
    asn: 'AS13335',
  },
  'cert-in.org.in': {
    ip: '164.100.115.10',
    city: 'New Delhi',
    region: 'Delhi NCR',
    country: 'India',
    countryCode: 'IN',
    lat: 28.6139,
    lon: 77.209,
    isp: 'National Informatics Centre (NIC)',
    org: 'Indian Computer Emergency Response Team (CERT-In)',
    asn: 'AS4755',
  },
};

/** Exact Haversine great-circle distance in kilometers. */
export function computeHaversineKm(
  latA: number,
  lonA: number,
  latB: number,
  lonB: number,
): number {
  const toRad = Math.PI / 180;
  const dLat = (latB - latA) * toRad;
  const dLon = (lonB - lonA) * toRad;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(latA * toRad) * Math.cos(latB * toRad) * Math.sin(dLon / 2) ** 2;
  return Math.round(2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(a))));
}

/**
 * Estimates realistic round-trip optical fiber latency (ms) from geodesic distance,
 * accounting for refractive index in silica fiber (~200 km/ms) + 1.28 routing tortuosity + 4ms switching.
 */
export function estimateFiberRttMs(distanceKm: number): number {
  const effectiveFiberKm = distanceKm * 1.28;
  return Math.max(2, Math.round((2 * effectiveFiberKm) / 200 + 4));
}

/** Finds the geographically nearest Indian Sovereign Data Center to any (lat, lon). */
export function findNearestIndianHub(lat: number, lon: number): {
  hub: GeoHub;
  distanceKm: number;
  estimatedRttMs: number;
} {
  let best = DATA_CENTERS[0];
  let bestKm = computeHaversineKm(lat, lon, best.lat, best.lon);
  for (let i = 1; i < DATA_CENTERS.length; i++) {
    const candidate = DATA_CENTERS[i];
    const km = computeHaversineKm(lat, lon, candidate.lat, candidate.lon);
    if (km < bestKm) {
      best = candidate;
      bestKm = km;
    }
  }
  return {
    hub: best,
    distanceKm: bestKm,
    estimatedRttMs: estimateFiberRttMs(bestKm),
  };
}

/** Masks an IPv4 or IPv6 public IP for privacy mode while preserving network prefix context. */
export function maskIpAddress(ip: string): string {
  const trimmed = ip.trim();
  if (trimmed.includes(':')) {
    const parts = trimmed.split(':');
    return `${parts.slice(0, 2).join(':')}:••••:••••`;
  }
  const octets = trimmed.split('.');
  if (octets.length === 4) {
    return `${octets[0]}.${octets[1]}.•••.•••`;
  }
  return '•••.•••.•••.•••';
}

/** Checks if a string is a valid IPv4 or IPv6 literal. */
export function isIpLiteral(input: string): boolean {
  const v4 =
    /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;
  if (v4.test(input)) return true;
  if (input.includes(':') && /^[0-9a-fA-F:]+$/.test(input)) return true;
  return false;
}

/** Sanitizes user OSINT input (strips protocol, port, path, whitespace) into a clean domain or IP. */
export function sanitizeOsintTarget(raw: string): string {
  let cleaned = raw.trim().toLowerCase();
  cleaned = cleaned.replace(/^https?:\/\//, '');
  cleaned = cleaned.split('/')[0] ?? cleaned;
  cleaned = cleaned.split('?')[0] ?? cleaned;
  if (!cleaned.includes(':') || cleaned.split(':').length === 2) {
    // Strip :port for IPv4 or domain:port
    if (!/^[0-9a-f:]+$/i.test(cleaned)) {
      cleaned = cleaned.split(':')[0] ?? cleaned;
    }
  }
  return cleaned.trim();
}

/**
 * Generates spherical great-circle `[lon, lat]` points between two coordinates,
 * splitting cleanly at the antimeridian (±180°) so MapLibre Globe never renders wrap-around streaks.
 */
export function buildGreatCircleSegments(
  startLon: number,
  startLat: number,
  endLon: number,
  endLat: number,
  steps = 64,
): Array<Array<[number, number]>> {
  const toRad = Math.PI / 180;
  const toDeg = 180 / Math.PI;

  const lat1 = startLat * toRad;
  const lon1 = startLon * toRad;
  const lat2 = endLat * toRad;
  const lon2 = endLon * toRad;

  const p1 = [
    Math.cos(lat1) * Math.cos(lon1),
    Math.cos(lat1) * Math.sin(lon1),
    Math.sin(lat1),
  ];
  const p2 = [
    Math.cos(lat2) * Math.cos(lon2),
    Math.cos(lat2) * Math.sin(lon2),
    Math.sin(lat2),
  ];

  const dot = Math.max(-1, Math.min(1, p1[0] * p2[0] + p1[1] * p2[1] + p1[2] * p2[2]));
  const omega = Math.acos(dot);

  const rawPoints: Array<[number, number]> = [];
  if (omega < 1e-5) {
    return [
      [
        [startLon, startLat],
        [endLon, endLat],
      ],
    ];
  }

  const sinOmega = Math.sin(omega);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = Math.sin((1 - t) * omega) / sinOmega;
    const b = Math.sin(t * omega) / sinOmega;
    const x = a * p1[0] + b * p2[0];
    const y = a * p1[1] + b * p2[1];
    const z = a * p1[2] + b * p2[2];
    const lat = Math.atan2(z, Math.hypot(x, y)) * toDeg;
    const lon = Math.atan2(y, x) * toDeg;
    rawPoints.push([lon, lat]);
  }

  // Split across antimeridian jumps > 180°
  const segments: Array<Array<[number, number]>> = [];
  let current: Array<[number, number]> = [rawPoints[0]];
  for (let i = 1; i < rawPoints.length; i++) {
    const prev = rawPoints[i - 1];
    const curr = rawPoints[i];
    if (Math.abs(curr[0] - prev[0]) > 180) {
      if (current.length >= 2) segments.push(current);
      current = [curr];
    } else {
      current.push(curr);
    }
  }
  if (current.length >= 2) segments.push(current);
  return segments;
}

/** Builds GeoJSON FeatureCollection for the submarine fiber cable corridors landing in Mumbai & Chennai. */
export function buildSubseaCablesGeoJson(): FeatureCollection<LineString> {
  return {
    type: 'FeatureCollection',
    features: SUBSEA_CABLE_CORRIDORS.map(
      (cable): Feature<LineString> => ({
        type: 'Feature',
        properties: {
          id: cable.id,
          name: cable.name,
          capacityTbps: cable.capacityTbps,
          landingStations: cable.landingStations,
          owners: cable.owners,
          routeSummary: cable.routeSummary,
          color: cable.color,
        },
        geometry: {
          type: 'LineString',
          coordinates: cable.coordinates,
        },
      }),
    ),
  };
}

/** Computes real-time astronomical subsolar `[lon, lat]` from a UTC Date. */
export function computeRealSubsolarPoint(now = new Date()): { sunLat: number; sunLon: number } {
  const startOfYear = Date.UTC(now.getUTCFullYear(), 0, 0);
  const dayOfYear = (now.getTime() - startOfYear) / 86_400_000;
  // Solar declination (-23.44° to +23.44°; clamped away from exact 0° to avoid tan(0) singularity)
  let sunLat = -23.44 * Math.cos(((2 * Math.PI) / 365.24) * (dayOfYear + 10));
  if (Math.abs(sunLat) < 0.15) {
    sunLat = sunLat >= 0 ? 0.15 : -0.15;
  }
  const utcHours =
    now.getUTCHours() + now.getUTCMinutes() / 60 + now.getUTCSeconds() / 3600;
  let sunLon = (12 - utcHours) * 15;
  while (sunLon > 180) sunLon -= 360;
  while (sunLon < -180) sunLon += 360;
  return { sunLat, sunLon };
}

/**
 * Builds a translucent GeoJSON night-hemisphere shadow polygon from the true UTC subsolar point
 * for the Real-Time Solar Day/Night Terminator overlay on the MapLibre 3D Globe.
 */
export function buildSolarTerminatorGeoJson(now = new Date()): FeatureCollection<Polygon> {
  const { sunLat, sunLon } = computeRealSubsolarPoint(now);
  const toRad = Math.PI / 180;
  const toDeg = 180 / Math.PI;
  const tanDec = Math.tan(sunLat * toRad);

  const curve: Array<[number, number]> = [];
  for (let lon = -180; lon <= 180; lon += 2) {
    const ha = (lon - sunLon) * toRad;
    const lat = Math.atan(-Math.cos(ha) / tanDec) * toDeg;
    curve.push([lon, Math.max(-85, Math.min(85, lat))]);
  }

  // Night pole is opposite to the sun's declination hemisphere
  const darkPoleLat = sunLat >= 0 ? -89.9 : 89.9;
  const ring: Array<[number, number]> = [
    [-180, darkPoleLat],
    ...curve,
    [180, darkPoleLat],
    [-180, darkPoleLat],
  ];

  return {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: { sunLat, sunLon },
        geometry: {
          type: 'Polygon',
          coordinates: [ring],
        },
      },
    ],
  };
}

async function fetchJsonWithTimeout<T>(
  url: string,
  timeoutMs = 4500,
  headers?: Record<string, string>,
): Promise<T> {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers,
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return (await res.json()) as T;
  } finally {
    globalThis.clearTimeout(timer);
  }
}

function buildVisitorIntelRecord(
  raw: {
    ip: string;
    city: string;
    region: string;
    country: string;
    countryCode: string;
    lat: number;
    lon: number;
    isp: string;
    asn: string;
  },
  source: VisitorGeoIntel['source'],
): VisitorGeoIntel {
  const nearest = findNearestIndianHub(raw.lat, raw.lon);
  return {
    ...raw,
    nearestHubId: nearest.hub.id,
    nearestHubName: nearest.hub.name,
    distanceToHubKm: nearest.distanceKm,
    estimatedFiberRttMs: nearest.estimatedRttMs,
    source,
    fetchedAtMs: Date.now(),
  };
}

let ipWhoIsRateLimited = false;

/**
 * Silently queries CORS-friendly IP geolocation (`get.geojs.io` -> `ipwho.is` -> `ipapi.co` -> graceful fallback)
 * without triggering any intrusive browser GPS permission dialog or repeated 429 errors.
 */
export async function fetchVisitorGeoIntel(): Promise<VisitorGeoIntel> {
  // Primary: GeoJS (free, HTTPS, CORS *, zero API key, high rate-limit headroom)
  try {
    const geoJs = await fetchJsonWithTimeout<{
      ip?: string;
      city?: string;
      region?: string;
      country?: string;
      country_code?: string;
      latitude?: string | number;
      longitude?: string | number;
      asn?: number | string;
      organization_name?: string;
      organization?: string;
    }>('https://get.geojs.io/v1/ip/geo.json', 4000);

    const lat = Number(geoJs?.latitude);
    const lon = Number(geoJs?.longitude);
    if (geoJs?.ip && Number.isFinite(lat) && Number.isFinite(lon)) {
      const asnRaw = geoJs.asn;
      const asn = asnRaw
        ? String(asnRaw).startsWith('AS')
          ? String(asnRaw)
          : `AS${asnRaw}`
        : 'AS45609';
      return buildVisitorIntelRecord(
        {
          ip: geoJs.ip,
          city: geoJs.city || 'Mumbai',
          region: geoJs.region || 'Maharashtra',
          country: geoJs.country || 'India',
          countryCode: (geoJs.country_code || 'IN').toUpperCase(),
          lat,
          lon,
          isp:
            geoJs.organization_name ||
            geoJs.organization?.replace(/^AS\d+\s+/i, '') ||
            'Sovereign Broadband Transit',
          asn,
        },
        'live-geojs',
      );
    }
  } catch {
    // Fall through to ipwho.is
  }

  // Secondary: ipwho.is (free, HTTPS, CORS-friendly, circuit-broken on 429)
  if (!ipWhoIsRateLimited) {
    try {
      const data = await fetchJsonWithTimeout<{
        success?: boolean;
        ip?: string;
        city?: string;
        region?: string;
        country?: string;
        country_code?: string;
        latitude?: number;
        longitude?: number;
        connection?: { asn?: number | string; isp?: string; org?: string };
      }>('https://ipwho.is/', 4200);

      if (
        data &&
        data.success !== false &&
        typeof data.latitude === 'number' &&
        typeof data.longitude === 'number' &&
        data.ip
      ) {
        const asnRaw = data.connection?.asn;
        const asn = asnRaw
          ? String(asnRaw).startsWith('AS')
            ? String(asnRaw)
            : `AS${asnRaw}`
          : 'AS45609';
        return buildVisitorIntelRecord(
          {
            ip: data.ip,
            city: data.city || 'Mumbai',
            region: data.region || 'Maharashtra',
            country: data.country || 'India',
            countryCode: (data.country_code || 'IN').toUpperCase(),
            lat: data.latitude,
            lon: data.longitude,
            isp: data.connection?.isp || data.connection?.org || 'Sovereign Broadband Transit',
            asn,
          },
          'live-ipwhois',
        );
      }
    } catch (err) {
      if (err instanceof Error && err.message.includes('429')) {
        ipWhoIsRateLimited = true;
      }
    }
  }

  // Secondary: ipapi.co/json/
  try {
    const data = await fetchJsonWithTimeout<{
      ip?: string;
      city?: string;
      region?: string;
      country_name?: string;
      country_code?: string;
      latitude?: number;
      longitude?: number;
      org?: string;
      asn?: string;
    }>('https://ipapi.co/json/', 4200);

    if (data && typeof data.latitude === 'number' && typeof data.longitude === 'number' && data.ip) {
      return buildVisitorIntelRecord(
        {
          ip: data.ip,
          city: data.city || 'Bengaluru',
          region: data.region || 'Karnataka',
          country: data.country_name || 'India',
          countryCode: (data.country_code || 'IN').toUpperCase(),
          lat: data.latitude,
          lon: data.longitude,
          isp: data.org || 'Enterprise ISP',
          asn: data.asn || 'AS55836',
        },
        'live-ipapi',
      );
    }
  } catch {
    // Fall through to deterministic sovereign enclave fallback
  }

  return buildVisitorIntelRecord(
    {
      ip: '103.84.22.108',
      city: 'Bengaluru',
      region: 'Karnataka',
      country: 'India',
      countryCode: 'IN',
      lat: 12.9716,
      lon: 77.5946,
      isp: 'National SOC Enclave (Offline Fallback)',
      asn: 'AS55836',
    },
    'offline-fallback',
  );
}

/**
 * Resolves a domain name to its real IPv4/IPv6 address using Cloudflare DNS-over-HTTPS
 * (`https://cloudflare-dns.com/dns-query`), with Google DoH fallback.
 */
export async function resolveDomainViaDoH(domain: string): Promise<{
  ip: string;
  cnameChain: string[];
  ttlSec: number | null;
}> {
  const endpoints = [
    `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(domain)}&type=A`,
    `https://dns.google/resolve?name=${encodeURIComponent(domain)}&type=A`,
  ];

  for (const url of endpoints) {
    try {
      const dns = await fetchJsonWithTimeout<{
        Status?: number;
        Answer?: Array<{ name: string; type: number; TTL: number; data: string }>;
      }>(url, 4200, { Accept: 'application/dns-json' });

      const answers = dns.Answer ?? [];
      const cnames = answers.filter((a) => a.type === 5).map((a) => a.data.replace(/\.$/, ''));
      const aRecord = answers.find((a) => a.type === 1 && isIpLiteral(a.data.trim()));
      if (aRecord) {
        return {
          ip: aRecord.data.trim(),
          cnameChain: cnames,
          ttlSec: aRecord.TTL ?? null,
        };
      }
    } catch {
      // try next DoH resolver
    }
  }

  // Fallback to AAAA (IPv6) if domain is IPv6-only
  try {
    const dns6 = await fetchJsonWithTimeout<{
      Answer?: Array<{ name: string; type: number; TTL: number; data: string }>;
    }>(
      `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(domain)}&type=AAAA`,
      3800,
      { Accept: 'application/dns-json' },
    );
    const aaaa = (dns6.Answer ?? []).find((a) => a.type === 28);
    if (aaaa) {
      return { ip: aaaa.data.trim(), cnameChain: [], ttlSec: aaaa.TTL ?? null };
    }
  } catch {
    // check well-known offline directory
  }

  const known = WELL_KNOWN_OSINT_DIRECTORY[domain];
  if (known) {
    return { ip: known.ip, cnameChain: [], ttlSec: 300 };
  }

  throw new Error(`Unable to resolve DNS A/AAAA record for "${domain}".`);
}

/**
 * Live OSINT IP & Domain Tracer:
 * 1. Resolves domains via Cloudflare DNS-over-HTTPS (`application/dns-json`).
 * 2. Fetches physical server geolocation, ISP, Org & ASN via `https://ipwho.is/<ip>`.
 * 3. Computes Haversine geodesic distance & fiber RTT from the live Analyst Terminal (or Mumbai Hub).
 */
export async function traceLiveOsintTarget(
  rawInput: string,
  visitor: VisitorGeoIntel | null,
  tracedAtIst: string,
): Promise<OsintTraceResult> {
  const query = sanitizeOsintTarget(rawInput);
  if (!query || query.length < 3) {
    throw new Error('Enter a valid IPv4/IPv6 address or domain (e.g., 1.1.1.1, github.com, rbi.org.in).');
  }

  const isDomain = !isIpLiteral(query);
  let resolvedIp = query;
  let cnameChain: string[] = [];
  let dnsTtlSec: number | null = null;

  if (isDomain) {
    if (!/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(query)) {
      throw new Error(`"${query}" is not a valid domain or IP address.`);
    }
    const dnsResult = await resolveDomainViaDoH(query);
    resolvedIp = dnsResult.ip;
    cnameChain = dnsResult.cnameChain;
    dnsTtlSec = dnsResult.ttlSec;
  }

  let geo: {
    city: string;
    region: string;
    country: string;
    countryCode: string;
    lat: number;
    lon: number;
    isp: string;
    org: string;
    asn: string;
    source: 'live-osint' | 'offline-directory';
  } | null = null;

  try {
    const geoJs = await fetchJsonWithTimeout<{
      city?: string;
      region?: string;
      country?: string;
      country_code?: string;
      latitude?: string | number;
      longitude?: string | number;
      asn?: number | string;
      organization_name?: string;
      organization?: string;
    }>(`https://get.geojs.io/v1/ip/geo/${encodeURIComponent(resolvedIp)}.json`, 4200);

    const lat = Number(geoJs?.latitude);
    const lon = Number(geoJs?.longitude);
    if (geoJs && Number.isFinite(lat) && Number.isFinite(lon)) {
      const rawAsn = geoJs.asn;
      const asn = rawAsn
        ? String(rawAsn).startsWith('AS')
          ? String(rawAsn)
          : `AS${rawAsn}`
        : 'AS-UNMAPPED';
      const orgClean =
        geoJs.organization_name ||
        geoJs.organization?.replace(/^AS\d+\s+/i, '') ||
        'Autonomous Transit ISP';
      geo = {
        city: geoJs.city || 'Unknown City',
        region: geoJs.region || geoJs.country || 'Unknown Region',
        country: geoJs.country || 'Unknown',
        countryCode: (geoJs.country_code || 'XX').toUpperCase(),
        lat,
        lon,
        isp: orgClean,
        org: orgClean,
        asn,
        source: 'live-osint',
      };
    }
  } catch {
    // Fall through to ipwho.is
  }

  if (!geo && !ipWhoIsRateLimited) {
    try {
      const ipData = await fetchJsonWithTimeout<{
        success?: boolean;
        message?: string;
        city?: string;
        region?: string;
        country?: string;
        country_code?: string;
        latitude?: number;
        longitude?: number;
        connection?: { asn?: number | string; isp?: string; org?: string };
      }>(`https://ipwho.is/${encodeURIComponent(resolvedIp)}`, 4500);

      if (
        ipData &&
        ipData.success !== false &&
        typeof ipData.latitude === 'number' &&
        typeof ipData.longitude === 'number'
      ) {
        const rawAsn = ipData.connection?.asn;
        const asn = rawAsn
          ? String(rawAsn).startsWith('AS')
            ? String(rawAsn)
            : `AS${rawAsn}`
          : 'AS-UNMAPPED';
        geo = {
          city: ipData.city || 'Unknown City',
          region: ipData.region || ipData.country || 'Unknown Region',
          country: ipData.country || 'Unknown',
          countryCode: (ipData.country_code || 'XX').toUpperCase(),
          lat: ipData.latitude,
          lon: ipData.longitude,
          isp: ipData.connection?.isp || 'Autonomous Transit ISP',
          org: ipData.connection?.org || ipData.connection?.isp || 'Network Operator',
          asn,
          source: 'live-osint',
        };
      }
    } catch (err) {
      if (err instanceof Error && err.message.includes('429')) {
        ipWhoIsRateLimited = true;
      }
    }
  }

  if (!geo) {
    try {
      const ipApi = await fetchJsonWithTimeout<{
        error?: boolean;
        city?: string;
        region?: string;
        country_name?: string;
        country_code?: string;
        latitude?: number;
        longitude?: number;
        org?: string;
        asn?: string;
      }>(`https://ipapi.co/${encodeURIComponent(resolvedIp)}/json/`, 4200);

      if (
        ipApi &&
        !ipApi.error &&
        typeof ipApi.latitude === 'number' &&
        typeof ipApi.longitude === 'number'
      ) {
        geo = {
          city: ipApi.city || 'Unknown City',
          region: ipApi.region || 'Unknown Region',
          country: ipApi.country_name || 'Unknown',
          countryCode: (ipApi.country_code || 'XX').toUpperCase(),
          lat: ipApi.latitude,
          lon: ipApi.longitude,
          isp: ipApi.org || 'Autonomous Transit ISP',
          org: ipApi.org || 'Network Operator',
          asn: ipApi.asn || 'AS-UNMAPPED',
          source: 'live-osint',
        };
      }
    } catch {
      // Check well-known directory
    }
  }

  if (!geo) {
    const known = WELL_KNOWN_OSINT_DIRECTORY[query] ?? WELL_KNOWN_OSINT_DIRECTORY[resolvedIp];
    if (known) {
      geo = {
        city: known.city,
        region: known.region,
        country: known.country,
        countryCode: known.countryCode,
        lat: known.lat,
        lon: known.lon,
        isp: known.isp,
        org: known.org,
        asn: known.asn,
        source: 'offline-directory',
      };
    }
  }

  if (!geo) {
    throw new Error(`Geolocation lookup unavailable for ${resolvedIp} (private/bogon IP or rate-limited).`);
  }

  const originLat = visitor ? visitor.lat : DATA_CENTERS[0].lat;
  const originLon = visitor ? visitor.lon : DATA_CENTERS[0].lon;
  const originLabel = visitor ? `Analyst Terminal (${visitor.city})` : DATA_CENTERS[0].name;

  const distanceKm = computeHaversineKm(originLat, originLon, geo.lat, geo.lon);
  const estimatedFiberRttMs = estimateFiberRttMs(distanceKm);
  const nearestIndia = findNearestIndianHub(geo.lat, geo.lon);

  const isIndianSovereign =
    geo.countryCode === 'IN' ||
    query.endsWith('.gov.in') ||
    query.endsWith('.nic.in') ||
    query.endsWith('.org.in');
  const isTrustedAnycast = ['AS13335', 'AS15169', 'AS16509', 'AS8075', 'AS36459', 'AS54113', 'AS19281'].includes(
    geo.asn,
  );
  const riskPosture: OsintTraceResult['riskPosture'] = isIndianSovereign
    ? 'SOVEREIGN_GOV_BFSI'
    : isTrustedAnycast
      ? 'TRUSTED_INFRA'
      : 'EXTERNAL_TRANSIT';

  const postureNote =
    riskPosture === 'SOVEREIGN_GOV_BFSI'
      ? `Resides within India's domestic sovereign routing perimeter (${geo.countryCode}) — compliant with DPDP Act 2023 & RBI data-localization residency.`
      : riskPosture === 'TRUSTED_INFRA'
        ? `Verified global Tier-1 Anycast / cloud infrastructure (${geo.asn} · ${geo.org}). Cross-border egress from Indian hubs remains subject to CERT-In & DPDP telemetry auditing.`
        : `External cross-border autonomous system (${geo.asn} · ${geo.country}). Inspect TLS SNI / egress payload before allowing privileged API peering with ${nearestIndia.hub.shortName}.`;

  const copilotSummary = `LIVE OSINT TRACE [${query}${isDomain ? ` → ${resolvedIp}` : ''}]: Hosted in ${geo.city}, ${geo.country} (${geo.countryCode}) on ${geo.asn} (${geo.org}). Geodesic path from ${originLabel} spans ${distanceKm.toLocaleString()} km (~${estimatedFiberRttMs} ms optical RTT; ${nearestIndia.distanceKm.toLocaleString()} km to ${nearestIndia.hub.name}). ${postureNote}`;

  return {
    query,
    isDomain,
    resolvedIp,
    cnameChain,
    dnsTtlSec,
    city: geo.city,
    region: geo.region,
    country: geo.country,
    countryCode: geo.countryCode,
    lat: geo.lat,
    lon: geo.lon,
    isp: geo.isp,
    org: geo.org,
    asn: geo.asn,
    originLabel,
    originLat,
    originLon,
    distanceKm,
    estimatedFiberRttMs,
    nearestIndianHubId: nearestIndia.hub.id,
    nearestIndianHubName: nearestIndia.hub.name,
    distanceToIndiaKm: nearestIndia.distanceKm,
    riskPosture,
    copilotSummary,
    tracedAtIst,
    source: geo.source,
  };
}

/**
 * Measures real browser-to-edge round-trip latency (`performance.now()`) against `/api/health`
 * and reads `navigator.connection` (`NetworkInformation` API) when supported.
 */
export async function measureLiveEdgeTelemetry(): Promise<EdgeNetworkTelemetry> {
  const nav = typeof navigator !== 'undefined' ? navigator : undefined;
  const conn = (nav as unknown as { connection?: NavigatorConnectionLike } | undefined)?.connection;

  let liveRttMs = conn?.rtt && conn.rtt > 0 ? conn.rtt : 18;
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  try {
    const controller = new AbortController();
    const timer = globalThis.setTimeout(() => controller.abort(), 2800);
    try {
      await fetch(`/api/health?_t=${Date.now()}`, {
        method: 'GET',
        cache: 'no-store',
        signal: controller.signal,
      });
      const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
      liveRttMs = Math.max(1, Math.round(t1 - t0));
    } finally {
      globalThis.clearTimeout(timer);
    }
  } catch {
    // Keep browser NetworkInformation RTT or nominal fallback
  }

  return {
    liveRttMs,
    effectiveType: conn?.effectiveType ? conn.effectiveType.toUpperCase() : 'WIFI/ETH',
    downlinkMbps: typeof conn?.downlink === 'number' && conn.downlink > 0 ? conn.downlink : null,
    browserRttMs: typeof conn?.rtt === 'number' && conn.rtt > 0 ? conn.rtt : null,
    online: nav ? nav.onLine : true,
    measuredAtMs: Date.now(),
  };
}
