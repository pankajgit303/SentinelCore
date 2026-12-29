import dns from 'node:dns/promises';
import tls from 'node:tls';
import type {
  CisaKevVulnerability,
  DnsSecurityResult,
  DomainAuditReport,
  FeodoC2Entry,
  SecurityGrade,
  SecurityHeaderCheck,
  ThreatFeedsPayload,
  TlsInspectionResult,
} from '../types/soc.js';
import { formatIST } from '../utils/timeUtils.js';

export type {
  CisaKevVulnerability,
  DnsSecurityResult,
  DomainAuditReport,
  FeodoC2Entry,
  SecurityGrade,
  SecurityHeaderCheck,
  ThreatFeedsPayload,
  TlsInspectionResult,
};

/** Approximate country centroids for fast geolocation of real Feodo C2 botnet servers. */
const COUNTRY_CENTROIDS: Record<string, [number, number]> = {
  US: [38.9, -97.0],
  DE: [51.16, 10.45],
  NL: [52.37, 4.89],
  RU: [55.75, 37.61],
  CN: [35.86, 104.19],
  FR: [48.85, 2.35],
  GB: [51.5, -0.12],
  SG: [1.35, 103.82],
  IN: [20.59, 78.96],
  BR: [-23.55, -46.63],
  HK: [22.31, 114.17],
  JP: [35.68, 139.69],
  KR: [37.56, 126.97],
  CA: [45.42, -75.69],
  PL: [52.23, 21.01],
  RO: [44.42, 26.1],
  UA: [50.45, 30.52],
  BG: [42.69, 23.32],
  VN: [21.02, 105.83],
  ID: [-6.2, 106.84],
  TH: [13.75, 100.5],
  TR: [41.0, 28.97],
  AE: [25.2, 55.27],
  ZA: [-26.2, 28.04],
  AU: [-33.86, 151.2],
  AR: [-34.6, -58.38],
  CO: [4.71, -74.07],
  MX: [19.43, -99.13],
  IT: [45.46, 9.19],
  ES: [40.41, -3.7],
  CH: [47.37, 8.54],
  SE: [59.33, 18.06],
  FI: [60.17, 24.94],
  LT: [54.68, 25.27],
  LV: [56.94, 24.1],
  EE: [59.43, 24.75],
};

function jitterCentroid(cc: string, ip: string): [number, number] {
  const base = COUNTRY_CENTROIDS[cc.toUpperCase()] ?? [39.0, 22.0];
  let hash = 0;
  for (let i = 0; i < ip.length; i++) {
    hash = (hash * 31 + ip.charCodeAt(i)) | 0;
  }
  const dLat = (((hash & 0xff) / 255) - 0.5) * 2.4;
  const dLon = ((((hash >> 8) & 0xff) / 255) - 0.5) * 3.2;
  return [
    Math.max(-75, Math.min(78, Number((base[0] + dLat).toFixed(4)))),
    Number((base[1] + dLon).toFixed(4)),
  ];
}

/**
 * Checks whether an IPv4 or IPv6 address belongs to any private, loopback, link-local,
 * cloud metadata (169.254.169.254), CGNAT, multicast, or reserved range (SSRF defense).
 */
export function isPrivateOrReservedIp(rawIp: string): boolean {
  const ip = rawIp.trim().toLowerCase();
  if (!ip) return true;

  // Handle IPv4-mapped IPv6 addresses like ::ffff:127.0.0.1
  if (ip.startsWith('::ffff:')) {
    const mapped = ip.slice(7);
    if (mapped.includes('.')) {
      return isPrivateOrReservedIp(mapped);
    }
  }

  // IPv4 validation & range blocking
  const v4Match = ip.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (v4Match) {
    const a = Number(v4Match[1]);
    const b = Number(v4Match[2]);
    const c = Number(v4Match[3]);
    const d = Number(v4Match[4]);
    if ([a, b, c, d].some((n) => Number.isNaN(n) || n < 0 || n > 255)) return true;

    if (a === 0) return true; // 0.0.0.0/8
    if (a === 10) return true; // 10.0.0.0/8 RFC1918
    if (a === 127) return true; // 127.0.0.0/8 Loopback
    if (a === 169 && b === 254) return true; // 169.254.0.0/16 Link-Local & Cloud IMDS
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 RFC1918
    if (a === 192 && b === 168) return true; // 192.168.0.0/16 RFC1918
    if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
    if (a === 192 && b === 0 && (c === 0 || c === 2)) return true; // IETF / TEST-NET-1
    if (a === 198 && (b === 18 || b === 19)) return true; // Benchmarking
    if (a === 198 && b === 51 && c === 100) return true; // TEST-NET-2
    if (a === 203 && b === 0 && c === 113) return true; // TEST-NET-3
    if (a >= 224) return true; // Multicast & Reserved (224.0.0.0/4, 240.0.0.0/4)
    return false;
  }

  // IPv6 private / loopback / link-local / ULA / multicast
  if (ip.includes(':')) {
    if (ip === '::1' || ip === '::' || ip === '0:0:0:0:0:0:0:1' || ip === '0:0:0:0:0:0:0:0') {
      return true;
    }
    if (
      ip.startsWith('fe8') ||
      ip.startsWith('fe9') ||
      ip.startsWith('fea') ||
      ip.startsWith('feb')
    ) {
      return true; // fe80::/10 link-local
    }
    if (ip.startsWith('fc') || ip.startsWith('fd')) return true; // fc00::/7 Unique Local
    if (ip.startsWith('ff')) return true; // ff00::/8 Multicast
    if (ip.startsWith('2001:db8:')) return true; // Documentation
    return false;
  }

  return true;
}

/**
 * Strictly validates and normalizes a user-supplied domain into a safe public DNS hostname.
 * Rejects IP literals, localhost, internal TLDs, ports, credentials, or malformed URLs.
 */
export function validatePublicDomain(rawInput: unknown): {
  ok: boolean;
  domain?: string;
  error?: string;
} {
  if (typeof rawInput !== 'string') {
    return { ok: false, error: 'Domain parameter is required.' };
  }
  let candidate = rawInput.trim().toLowerCase();
  if (!candidate) {
    return { ok: false, error: 'Domain parameter cannot be empty.' };
  }

  // Allow users to paste clean https://example.com or https://example.com/ URLs, but reject credentials or weird schemes
  if (candidate.includes('://')) {
    try {
      const parsed = new URL(candidate);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        return { ok: false, error: 'Only HTTP/HTTPS public domains are permitted.' };
      }
      if (parsed.username || parsed.password || parsed.port) {
        return { ok: false, error: 'Custom ports and URL credentials are prohibited.' };
      }
      candidate = parsed.hostname.toLowerCase();
    } catch {
      return { ok: false, error: 'Malformed URL or hostname.' };
    }
  } else {
    // Reject paths, query strings, ports, or @ signs when passed as bare hostname
    if (/[/?#@:\\]/.test(candidate)) {
      return {
        ok: false,
        error: 'Enter a clean public hostname without ports, paths, or credentials (e.g., github.com).',
      };
    }
  }

  candidate = candidate.replace(/\.$/, '');
  if (candidate.length < 4 || candidate.length > 253) {
    return { ok: false, error: 'Hostname length must be between 4 and 253 characters.' };
  }

  // Reject IPv4, IPv6, octal/hex IP tricks, and reserved/internal hostnames
  if (
    /^\d+\.\d+\.\d+\.\d+$/.test(candidate) ||
    candidate.includes(':') ||
    /^0x[0-9a-f]+$/i.test(candidate) ||
    /^\d+$/.test(candidate)
  ) {
    return { ok: false, error: 'Direct IP literals are blocked for SSRF protection; enter a public domain name.' };
  }

  const forbiddenExact = new Set([
    'localhost',
    'metadata.google.internal',
    'metadata',
    'instance-data',
    'broadcasthost',
    'ip6-localhost',
    'ip6-loopback',
  ]);
  if (forbiddenExact.has(candidate)) {
    return { ok: false, error: 'Internal and loopback hostnames are prohibited.' };
  }

  const forbiddenSuffixes = [
    '.localhost',
    '.local',
    '.internal',
    '.intranet',
    '.corp',
    '.home',
    '.lan',
    '.arpa',
    '.localdomain',
  ];
  if (forbiddenSuffixes.some((sfx) => candidate.endsWith(sfx))) {
    return { ok: false, error: 'Private/internal TLD suffixes are prohibited.' };
  }

  // Strict RFC-1123 public domain check requiring at least 2 labels and an alphabetic TLD >= 2 chars
  const hostRegex = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/;
  if (!hostRegex.test(candidate)) {
    return { ok: false, error: `"${candidate}" is not a valid public domain name.` };
  }

  return { ok: true, domain: candidate };
}

/**
 * Pure deterministic security score & grade calculator (`0–100`, `A+` to `F`)
 * evaluating TLS posture, all 6 OWASP HTTP security headers, and SPF/DMARC anti-spoofing.
 */
export function computeDomainSecurityGrade(params: {
  rawHeaders: Record<string, string | undefined>;
  tls: Pick<TlsInspectionResult, 'supported' | 'protocol' | 'daysRemaining' | 'authorized'>;
  dns: Pick<DnsSecurityResult, 'spfPresent' | 'dmarcPresent'>;
}): {
  score: number;
  grade: SecurityGrade;
  checks: SecurityHeaderCheck[];
} {
  const h = Object.fromEntries(
    Object.entries(params.rawHeaders).map(([k, v]) => [k.toLowerCase(), v?.trim() || undefined]),
  );

  const checks: SecurityHeaderCheck[] = [];
  let score = 0;

  // 1. TLS / HTTPS Posture (up to 28 pts)
  if (params.tls.supported && (params.tls.daysRemaining ?? 0) > 0) {
    let tlsPts = 20;
    if ((params.tls.daysRemaining ?? 0) >= 14) tlsPts += 2;
    if (params.tls.protocol === 'TLSv1.3') tlsPts += 6;
    else if (params.tls.protocol === 'TLSv1.2') tlsPts += 3;
    score += tlsPts;
  }

  // 2. Strict-Transport-Security (16 pts)
  const hsts = h['strict-transport-security'] ?? null;
  const maxAgeMatch = hsts?.match(/max-age=(\d+)/i);
  const maxAge = maxAgeMatch ? Number(maxAgeMatch[1]) : 0;
  const hstsPts = hsts ? (maxAge >= 15552000 ? 16 : 10) : 0;
  score += hstsPts;
  checks.push({
    header: 'Strict-Transport-Security',
    label: 'HSTS (HTTPS Enforcement)',
    present: Boolean(hsts),
    value: hsts,
    pointsEarned: hstsPts,
    maxPoints: 16,
    status: hstsPts === 16 ? 'pass' : hstsPts > 0 ? 'warn' : 'fail',
    recommendation:
      'max-age=63072000; includeSubDomains; preload',
  });

  // 3. Content-Security-Policy (18 pts)
  const csp = h['content-security-policy'] ?? null;
  const cspPts = csp ? (csp.includes('unsafe-inline') && !csp.includes('nonce-') ? 13 : 18) : 0;
  score += cspPts;
  checks.push({
    header: 'Content-Security-Policy',
    label: 'CSP (XSS & Injection Guard)',
    present: Boolean(csp),
    value: csp,
    pointsEarned: cspPts,
    maxPoints: 18,
    status: cspPts === 18 ? 'pass' : cspPts > 0 ? 'warn' : 'fail',
    recommendation:
      "default-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; upgrade-insecure-requests",
  });

  // 4. X-Frame-Options / frame-ancestors (10 pts)
  const xfo = h['x-frame-options'] ?? null;
  const hasFrameAncestors = Boolean(csp && /frame-ancestors/i.test(csp));
  const xfoPts = xfo || hasFrameAncestors ? 10 : 0;
  score += xfoPts;
  checks.push({
    header: 'X-Frame-Options',
    label: 'Clickjacking Defense',
    present: Boolean(xfo || hasFrameAncestors),
    value: xfo ?? (hasFrameAncestors ? 'Covered via CSP frame-ancestors' : null),
    pointsEarned: xfoPts,
    maxPoints: 10,
    status: xfoPts === 10 ? 'pass' : 'fail',
    recommendation: 'DENY',
  });

  // 5. X-Content-Type-Options (10 pts)
  const xcto = h['x-content-type-options'] ?? null;
  const xctoPts = xcto && /nosniff/i.test(xcto) ? 10 : 0;
  score += xctoPts;
  checks.push({
    header: 'X-Content-Type-Options',
    label: 'MIME-Sniffing Prevention',
    present: xctoPts === 10,
    value: xcto,
    pointsEarned: xctoPts,
    maxPoints: 10,
    status: xctoPts === 10 ? 'pass' : 'fail',
    recommendation: 'nosniff',
  });

  // 6. Referrer-Policy (6 pts)
  const refPol = h['referrer-policy'] ?? null;
  const refPts = refPol ? 6 : 0;
  score += refPts;
  checks.push({
    header: 'Referrer-Policy',
    label: 'Cross-Origin Referrer Privacy',
    present: Boolean(refPol),
    value: refPol,
    pointsEarned: refPts,
    maxPoints: 6,
    status: refPts === 6 ? 'pass' : 'fail',
    recommendation: 'strict-origin-when-cross-origin',
  });

  // 7. Permissions-Policy (6 pts)
  const permPol = h['permissions-policy'] ?? null;
  const permPts = permPol ? 6 : 0;
  score += permPts;
  checks.push({
    header: 'Permissions-Policy',
    label: 'Browser Sensor & API Lockdown',
    present: Boolean(permPol),
    value: permPol,
    pointsEarned: permPts,
    maxPoints: 6,
    status: permPts === 6 ? 'pass' : 'fail',
    recommendation: 'camera=(), microphone=(), geolocation=(), payment=()',
  });

  // 8. Email Anti-Spoofing (SPF + DMARC = 6 pts)
  if (params.dns.spfPresent) score += 3;
  if (params.dns.dmarcPresent) score += 3;

  score = Math.max(0, Math.min(100, score));
  const grade: SecurityGrade =
    score >= 92
      ? 'A+'
      : score >= 84
        ? 'A'
        : score >= 75
          ? 'B'
          : score >= 62
            ? 'C'
            : score >= 48
              ? 'D'
              : 'F';

  return { score, grade, checks };
}

// ============================================================================
// 1. LIVE THREAT FEEDS (CISA KEV + abuse.ch Feodo Tracker) WITH 15-MIN CACHE
// ============================================================================

const THREAT_CACHE_TTL_MS = 15 * 60 * 1000;
let cachedThreatFeeds: { expiresAtMs: number; payload: ThreatFeedsPayload } | null = null;

const FALLBACK_CISA_KEV: CisaKevVulnerability[] = [
  {
    cveID: 'CVE-2025-0282',
    vendorProject: 'Ivanti',
    product: 'Connect Secure & Policy Secure',
    vulnerabilityName: 'Ivanti Connect Secure Stack-Based Buffer Overflow Vulnerability',
    dateAdded: '2025-01-08',
    dueDate: '2025-01-15',
    requiredAction: 'Apply vendor mitigations and emergency patches per CISA BOD 22-01.',
    knownRansomwareCampaignUse: 'Known',
  },
  {
    cveID: 'CVE-2024-55591',
    vendorProject: 'Fortinet',
    product: 'FortiOS & FortiProxy',
    vulnerabilityName: 'Fortinet FortiOS Authentication Bypass Using Alternate Path Vulnerability',
    dateAdded: '2025-01-14',
    dueDate: '2025-01-21',
    requiredAction: 'Upgrade FortiOS firmware and disable exposed management interfaces.',
    knownRansomwareCampaignUse: 'Known',
  },
  {
    cveID: 'CVE-2024-50623',
    vendorProject: 'Cleo',
    product: 'Harmony, VLTrader, and LexiCom',
    vulnerabilityName: 'Cleo File Transfer Unrestricted File Upload & RCE Vulnerability',
    dateAdded: '2024-12-13',
    dueDate: '2025-01-03',
    requiredAction: 'Apply Cleo patch 5.8.0.24 and audit autorun directories for webshells.',
    knownRansomwareCampaignUse: 'Known',
  },
  {
    cveID: 'CVE-2024-49138',
    vendorProject: 'Microsoft',
    product: 'Windows Common Log File System Driver',
    vulnerabilityName: 'Microsoft Windows CLFS Driver Heap-Based Buffer Overflow Vulnerability',
    dateAdded: '2024-12-10',
    dueDate: '2024-12-31',
    requiredAction: 'Apply Microsoft December Patch Tuesday cumulative security update.',
    knownRansomwareCampaignUse: 'Known',
  },
  {
    cveID: 'CVE-2024-47575',
    vendorProject: 'Fortinet',
    product: 'FortiManager',
    vulnerabilityName: 'Fortinet FortiManager Missing Authentication for Critical FGFM Function',
    dateAdded: '2024-10-23',
    dueDate: '2024-11-13',
    requiredAction: 'Restrict FGFM port 541 to allowlisted FortiGate IPs and upgrade FortiManager.',
    knownRansomwareCampaignUse: 'Known',
  },
];

const FALLBACK_FEODO_C2: FeodoC2Entry[] = [
  {
    ip_address: '185.215.113.68',
    port: 443,
    malware: 'QakBot',
    status: 'online',
    country: 'NL',
    as_number: 204957,
    as_name: 'SERVEUR-AS',
    first_seen: '2026-12-20',
    last_online: '2026-12-28',
    lat: 52.37,
    lon: 4.89,
  },
  {
    ip_address: '45.148.10.142',
    port: 8080,
    malware: 'Pikabot',
    status: 'online',
    country: 'DE',
    as_number: 24940,
    as_name: 'HETZNER-AS',
    first_seen: '2026-12-21',
    last_online: '2026-12-28',
    lat: 50.11,
    lon: 8.68,
  },
  {
    ip_address: '103.149.86.91',
    port: 443,
    malware: 'Emotet',
    status: 'online',
    country: 'SG',
    as_number: 45899,
    as_name: 'VNPT-AS-AP',
    first_seen: '2026-12-22',
    last_online: '2026-12-28',
    lat: 1.35,
    lon: 103.82,
  },
  {
    ip_address: '194.26.135.89',
    port: 447,
    malware: 'Dridex',
    status: 'online',
    country: 'RU',
    as_number: 49505,
    as_name: 'SELECTEL-MSK',
    first_seen: '2026-12-23',
    last_online: '2026-12-28',
    lat: 55.75,
    lon: 37.61,
  },
  {
    ip_address: '138.197.142.77',
    port: 443,
    malware: 'Bumblebee',
    status: 'online',
    country: 'US',
    as_number: 14061,
    as_name: 'DIGITALOCEAN-ASN',
    first_seen: '2026-12-24',
    last_online: '2026-12-28',
    lat: 40.71,
    lon: -74.0,
  },
];

async function fetchJsonTimeout<T>(
  url: string,
  timeoutMs = 7800,
  headers?: Record<string, string>,
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        'User-Agent': 'SentinelCore-3D-CTI/2.5',
        Accept: 'application/json',
        ...headers,
      },
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

export async function getLiveThreatFeeds(forceRefresh = false): Promise<ThreatFeedsPayload> {
  const now = Date.now();
  if (!forceRefresh && cachedThreatFeeds && cachedThreatFeeds.expiresAtMs > now) {
    return cachedThreatFeeds.payload;
  }

  const [kevSettled, feodoSettled] = await Promise.allSettled([
    fetchJsonTimeout<{
      vulnerabilities?: Array<{
        cveID: string;
        vendorProject: string;
        product: string;
        vulnerabilityName: string;
        dateAdded: string;
        dueDate?: string;
        requiredAction: string;
        knownRansomwareCampaignUse?: string;
      }>;
    }>('https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json', 7800),
    fetchJsonTimeout<
      Array<{
        ip_address: string;
        port: number;
        malware?: string;
        status?: string;
        country?: string;
        as_number?: number | null;
        as_name?: string;
        first_seen?: string;
        last_online?: string;
      }>
    >('https://feodotracker.abuse.ch/downloads/ipblocklist_recommended.json', 7500).then(
      async (rec) => {
        const recommended = Array.isArray(rec) ? rec : [];
        if (recommended.length >= 6) return recommended;
        try {
          const full = await fetchJsonTimeout<typeof recommended>(
            'https://feodotracker.abuse.ch/downloads/ipblocklist.json',
            6500,
          );
          if (!Array.isArray(full) || full.length === 0) return recommended;
          const seen = new Set(recommended.map((x) => `${x.ip_address}:${x.port}`));
          const merged = [...recommended];
          for (const item of full) {
            const key = `${item.ip_address}:${item.port}`;
            if (!seen.has(key)) {
              seen.add(key);
              merged.push(item);
              if (merged.length >= 16) break;
            }
          }
          return merged;
        } catch {
          return recommended;
        }
      },
    ),
  ]);

  let cisaKev = FALLBACK_CISA_KEV;
  let kevSource: ThreatFeedsPayload['kevSource'] = 'fallback-snapshot';

  if (kevSettled.status === 'fulfilled' && Array.isArray(kevSettled.value.vulnerabilities)) {
    const sorted = [...kevSettled.value.vulnerabilities]
      .sort((a, b) => (b.dateAdded || '').localeCompare(a.dateAdded || ''))
      .slice(0, 15)
      .map((v) => ({
        cveID: v.cveID,
        vendorProject: v.vendorProject,
        product: v.product,
        vulnerabilityName: v.vulnerabilityName,
        dateAdded: v.dateAdded,
        dueDate: v.dueDate ?? 'Immediate',
        requiredAction: v.requiredAction,
        knownRansomwareCampaignUse: v.knownRansomwareCampaignUse ?? 'Unknown',
      }));
    if (sorted.length > 0) {
      cisaKev = sorted;
      kevSource = 'live-cisa';
    }
  }

  let feodoC2 = FALLBACK_FEODO_C2;
  let feodoSource: ThreatFeedsPayload['feodoSource'] = 'fallback-snapshot';

  if (feodoSettled.status === 'fulfilled' && Array.isArray(feodoSettled.value)) {
    const mapped = feodoSettled.value
      .filter((item) => item && typeof item.ip_address === 'string')
      .slice(0, 18)
      .map((item) => {
        const cc = (item.country || 'NL').toUpperCase();
        const [lat, lon] = jitterCentroid(cc, item.ip_address);
        return {
          ip_address: item.ip_address,
          port: Number(item.port || 443),
          malware: item.malware || 'Botnet C2',
          status: item.status || 'online',
          country: cc,
          as_number: item.as_number ?? null,
          as_name: item.as_name || 'Autonomous Transit',
          first_seen: item.first_seen || 'Recent',
          last_online: item.last_online || 'Active',
          lat,
          lon,
        };
      });
    if (mapped.length > 0) {
      feodoC2 = mapped;
      feodoSource = 'live-abusech';
    }
  }

  const payload: ThreatFeedsPayload = {
    fetchedAtIst: formatIST(),
    cachedUntilMs: now + THREAT_CACHE_TTL_MS,
    kevSource,
    feodoSource,
    abuseIpDbEnabled: Boolean(process.env.ABUSEIPDB_API_KEY?.trim()),
    cisaKev,
    feodoC2,
  };

  cachedThreatFeeds = {
    expiresAtMs: now + THREAT_CACHE_TTL_MS,
    payload,
  };

  return payload;
}

// ============================================================================
// 2. LIVE WEBSITE & DOMAIN SECURITY POSTURE SCANNER (SSRF-SAFE)
// ============================================================================

async function queryCloudflareDoH(
  name: string,
  type: 'A' | 'AAAA' | 'MX' | 'TXT',
): Promise<Array<{ type: number; data: string }>> {
  try {
    const res = await fetchJsonTimeout<{
      Answer?: Array<{ type: number; data: string }>;
    }>(
      `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(name)}&type=${type}`,
      4500,
      { Accept: 'application/dns-json' },
    );
    return res.Answer ?? [];
  } catch {
    return [];
  }
}

async function inspectTlsCertificate(
  domain: string,
  targetHostIp?: string | null,
  timeoutMs = 7800,
): Promise<TlsInspectionResult> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (res: TlsInspectionResult) => {
      if (settled) return;
      settled = true;
      resolve(res);
    };

    const socket = tls.connect(
      {
        host: targetHostIp || domain,
        port: 443,
        servername: domain,
        rejectUnauthorized: false,
      },
      () => {
        try {
          const cert = socket.getPeerCertificate();
          const protocol = socket.getProtocol() ?? null;
          const cipherObj = socket.getCipher();
          const authorized = socket.authorized;

          if (!cert || Object.keys(cert).length === 0) {
            socket.destroy();
            finish({
              supported: true,
              protocol,
              cipher: cipherObj?.name ?? null,
              issuer: null,
              subjectCn: null,
              sanCount: 0,
              validFrom: null,
              validTo: null,
              daysRemaining: null,
              authorized,
            });
            return;
          }

          const validToMs = cert.valid_to ? Date.parse(cert.valid_to) : NaN;
          const daysRemaining = Number.isFinite(validToMs)
            ? Math.round((validToMs - Date.now()) / 86_400_000)
            : null;
          const sanList = cert.subjectaltname
            ? cert.subjectaltname.split(',').map((s) => s.trim())
            : [];
          const issuerOrg =
            (Array.isArray(cert.issuer?.O) ? cert.issuer.O[0] : cert.issuer?.O) ||
            (Array.isArray(cert.issuer?.CN) ? cert.issuer.CN[0] : cert.issuer?.CN) ||
            null;
          const subjectCn =
            (Array.isArray(cert.subject?.CN) ? cert.subject.CN[0] : cert.subject?.CN) || domain;

          socket.destroy();
          finish({
            supported: true,
            protocol,
            cipher: cipherObj?.name ?? null,
            issuer: issuerOrg,
            subjectCn,
            sanCount: sanList.length,
            validFrom: cert.valid_from ?? null,
            validTo: cert.valid_to ?? null,
            daysRemaining,
            authorized,
          });
        } catch {
          socket.destroy();
          finish({
            supported: false,
            protocol: null,
            cipher: null,
            issuer: null,
            subjectCn: null,
            sanCount: 0,
            validFrom: null,
            validTo: null,
            daysRemaining: null,
            authorized: false,
          });
        }
      },
    );

    socket.setTimeout(timeoutMs, () => {
      socket.destroy();
      finish({
        supported: false,
        protocol: null,
        cipher: null,
        issuer: null,
        subjectCn: null,
        sanCount: 0,
        validFrom: null,
        validTo: null,
        daysRemaining: null,
        authorized: false,
      });
    });

    socket.on('error', () => {
      socket.destroy();
      finish({
        supported: false,
        protocol: null,
        cipher: null,
        issuer: null,
        subjectCn: null,
        sanCount: 0,
        validFrom: null,
        validTo: null,
        daysRemaining: null,
        authorized: false,
      });
    });
  });
}

/**
 * Resolves a hostname via OS DNS + Cloudflare DoH and strictly asserts EVERY returned IP
 * is public (blocks DNS rebinding to 127.0.0.1, 10.x, 192.168.x, 169.254.169.254, ::1, etc.).
 */
async function resolveAndVerifyPublicIps(domain: string): Promise<{
  aRecords: string[];
  aaaaRecords: string[];
}> {
  const [dohA, dohAAAA, osLookup] = await Promise.all([
    queryCloudflareDoH(domain, 'A'),
    queryCloudflareDoH(domain, 'AAAA'),
    dns.lookup(domain, { all: true }).catch(() => [] as Array<{ address: string; family: number }>),
  ]);

  const aRecords = Array.from(
    new Set([
      ...dohA.filter((r) => r.type === 1).map((r) => r.data.trim()),
      ...osLookup.filter((r) => r.family === 4).map((r) => r.address.trim()),
    ]),
  );
  const aaaaRecords = Array.from(
    new Set([
      ...dohAAAA.filter((r) => r.type === 28).map((r) => r.data.trim()),
      ...osLookup.filter((r) => r.family === 6).map((r) => r.address.trim()),
    ]),
  );

  const allIps = [...aRecords, ...aaaaRecords];
  if (allIps.length === 0) {
    throw new Error(`Unable to resolve DNS A/AAAA records for "${domain}".`);
  }

  for (const ip of allIps) {
    if (isPrivateOrReservedIp(ip)) {
      throw new Error(
        `SSRF Protection triggered: "${domain}" resolved to private or reserved IP (${ip}).`,
      );
    }
  }

  return { aRecords, aaaaRecords };
}

async function fetchPublicHeadersSafe(
  initialDomain: string,
): Promise<{
  reachable: boolean;
  finalUrl: string;
  httpStatus: number | null;
  latencyMs: number;
  headers: Record<string, string | undefined>;
}> {
  let currentUrl = `https://${initialDomain}/`;
  const t0 = performance.now();

  for (let hop = 0; hop < 4; hop++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7500);
    try {
      const res = await fetch(currentUrl, {
        method: hop === 0 ? 'HEAD' : 'GET',
        redirect: 'manual',
        headers: {
          'User-Agent': 'SentinelCore-3D-SecurityAuditor/2.5',
          Accept: 'text/html,application/xhtml+xml,*/*',
        },
        signal: controller.signal,
      });

      // Some servers return 405 on HEAD — retry once with GET
      if (hop === 0 && (res.status === 405 || res.status === 403) && !res.headers.get('strict-transport-security')) {
        clearTimeout(timer);
        const getCtrl = new AbortController();
        const getTimer = setTimeout(() => getCtrl.abort(), 7000);
        try {
          const getRes = await fetch(currentUrl, {
            method: 'GET',
            redirect: 'manual',
            headers: { 'User-Agent': 'SentinelCore-3D-SecurityAuditor/2.5' },
            signal: getCtrl.signal,
          });
          if (getRes.status >= 300 && getRes.status < 400 && getRes.headers.get('location')) {
            const nextUrl = new URL(getRes.headers.get('location')!, currentUrl);
            const check = validatePublicDomain(nextUrl.hostname);
            if (!check.ok || !check.domain) {
              throw new Error('Blocked unsafe redirect target.');
            }
            await resolveAndVerifyPublicIps(check.domain);
            currentUrl = nextUrl.toString();
            continue;
          }
          const rawHeaders: Record<string, string | undefined> = {};
          getRes.headers.forEach((v, k) => {
            rawHeaders[k.toLowerCase()] = v;
          });
          return {
            reachable: true,
            finalUrl: currentUrl,
            httpStatus: getRes.status,
            latencyMs: Math.max(1, Math.round(performance.now() - t0)),
            headers: rawHeaders,
          };
        } finally {
          clearTimeout(getTimer);
        }
      }

      if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
        const nextUrl = new URL(res.headers.get('location')!, currentUrl);
        const check = validatePublicDomain(nextUrl.hostname);
        if (!check.ok || !check.domain) {
          throw new Error('Blocked unsafe redirect target.');
        }
        await resolveAndVerifyPublicIps(check.domain);
        currentUrl = nextUrl.toString();
        continue;
      }

      const rawHeaders: Record<string, string | undefined> = {};
      res.headers.forEach((v, k) => {
        rawHeaders[k.toLowerCase()] = v;
      });
      return {
        reachable: true,
        finalUrl: currentUrl,
        httpStatus: res.status,
        latencyMs: Math.max(1, Math.round(performance.now() - t0)),
        headers: rawHeaders,
      };
    } catch {
      return {
        reachable: false,
        finalUrl: currentUrl,
        httpStatus: null,
        latencyMs: Math.max(1, Math.round(performance.now() - t0)),
        headers: {},
      };
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    reachable: false,
    finalUrl: currentUrl,
    httpStatus: null,
    latencyMs: Math.max(1, Math.round(performance.now() - t0)),
    headers: {},
  };
}

function buildRemediationSnippets(checks: SecurityHeaderCheck[]): {
  vercelJson: string;
  nginxConf: string;
} {
  const missing = checks.filter((c) => c.status !== 'pass');
  const targets = missing.length > 0 ? missing : checks;

  const vercelHeaders = targets.map((c) => ({
    key: c.header,
    value: c.recommendation,
  }));

  const vercelJson = JSON.stringify(
    {
      headers: [
        {
          source: '/(.*)',
          headers: vercelHeaders,
        },
      ],
    },
    null,
    2,
  );

  const nginxConf = targets
    .map((c) => `add_header ${c.header} "${c.recommendation}" always;`)
    .join('\n');

  return { vercelJson, nginxConf };
}

async function lookupServerGeo(primaryIp: string): Promise<DomainAuditReport['serverGeo']> {
  try {
    const g = await fetchJsonTimeout<{
      city?: string;
      country?: string;
      country_code?: string;
      latitude?: string | number;
      longitude?: string | number;
      asn?: number | string;
      organization_name?: string;
      organization?: string;
    }>(`https://get.geojs.io/v1/ip/geo/${encodeURIComponent(primaryIp)}.json`, 4500);
    const lat = Number(g.latitude);
    const lon = Number(g.longitude);
    if (Number.isFinite(lat) && Number.isFinite(lon)) {
      const rawAsn = g.asn;
      return {
        city: g.city || 'Edge PoP',
        country: g.country || 'Global',
        countryCode: (g.country_code || 'US').toUpperCase(),
        lat,
        lon,
        isp:
          g.organization_name ||
          g.organization?.replace(/^AS\d+\s+/i, '') ||
          'Cloud Transit',
        asn: rawAsn
          ? String(rawAsn).startsWith('AS')
            ? String(rawAsn)
            : `AS${rawAsn}`
          : 'AS-EDGE',
      };
    }
  } catch {
    // Fall back to ipwho.is
  }

  try {
    const w = await fetchJsonTimeout<{
      success?: boolean;
      city?: string;
      country?: string;
      country_code?: string;
      latitude?: number;
      longitude?: number;
      connection?: { isp?: string; org?: string; asn?: number | string };
    }>(`https://ipwho.is/${encodeURIComponent(primaryIp)}`, 4200);
    if (w && w.success !== false && typeof w.latitude === 'number' && typeof w.longitude === 'number') {
      const rawAsn = w.connection?.asn;
      return {
        city: w.city || 'Edge PoP',
        country: w.country || 'Global',
        countryCode: (w.country_code || 'US').toUpperCase(),
        lat: w.latitude,
        lon: w.longitude,
        isp: w.connection?.isp || w.connection?.org || 'Cloud Transit',
        asn: rawAsn
          ? String(rawAsn).startsWith('AS')
            ? String(rawAsn)
            : `AS${rawAsn}`
          : 'AS-EDGE',
      };
    }
  } catch {
    // Ignore GeoIP failure
  }
  return null;
}

export async function runLiveDomainSecurityAudit(domain: string): Promise<DomainAuditReport> {
  const validation = validatePublicDomain(domain);
  if (!validation.ok || !validation.domain) {
    throw new Error(validation.error ?? 'Invalid domain.');
  }
  const cleanDomain = validation.domain;

  // Step 1: SSRF & DNS Rebinding verification before opening any HTTP or TLS sockets
  const { aRecords, aaaaRecords } = await resolveAndVerifyPublicIps(cleanDomain);
  const primaryIp = aRecords[0] ?? aaaaRecords[0] ?? null;

  // Step 2: Parallel HTTP headers, pinned-IP TLS X.509 handshake, SPF/DMARC DoH, and Server GeoIP lookup
  const [httpRes, tlsRes, mxAnswers, txtAnswers, dmarcAnswers, serverGeo] = await Promise.all([
    fetchPublicHeadersSafe(cleanDomain),
    inspectTlsCertificate(cleanDomain, aRecords[0] ?? null, 7800),
    queryCloudflareDoH(cleanDomain, 'MX'),
    queryCloudflareDoH(cleanDomain, 'TXT'),
    queryCloudflareDoH(`_dmarc.${cleanDomain}`, 'TXT'),
    primaryIp ? lookupServerGeo(primaryIp) : Promise.resolve(null),
  ]);

  const cleanTxt = (raw: string) => raw.replace(/^"|"$/g, '').replace(/"\s*"/g, '');
  const txtStrings = txtAnswers.map((a) => cleanTxt(a.data));
  const dmarcStrings = dmarcAnswers.map((a) => cleanTxt(a.data));

  const spfRecord = txtStrings.find((t) => /^v=spf1\b/i.test(t)) ?? null;
  const dmarcRecord = dmarcStrings.find((t) => /^v=DMARC1\b/i.test(t)) ?? null;
  const mxRecords = mxAnswers.map((m) => m.data.replace(/\.$/, '')).slice(0, 6);

  const dnsResult: DnsSecurityResult = {
    aRecords: aRecords.slice(0, 6),
    aaaaRecords: aaaaRecords.slice(0, 4),
    mxRecords,
    spfPresent: Boolean(spfRecord),
    spfRecord,
    dmarcPresent: Boolean(dmarcRecord),
    dmarcRecord,
  };

  const graded = computeDomainSecurityGrade({
    rawHeaders: httpRes.headers,
    tls: tlsRes,
    dns: dnsResult,
  });

  return {
    domain: cleanDomain,
    scannedAtIst: formatIST(),
    reachable: httpRes.reachable || tlsRes.supported,
    finalUrl: httpRes.finalUrl,
    httpStatus: httpRes.httpStatus,
    latencyMs: httpRes.latencyMs,
    serverBanner: httpRes.headers['server'] ?? null,
    score: graded.score,
    grade: graded.grade,
    resolvedIp: primaryIp,
    serverGeo,
    tls: tlsRes,
    dns: dnsResult,
    headers: graded.checks,
    remediationSnippets: buildRemediationSnippets(graded.checks),
  };
}
