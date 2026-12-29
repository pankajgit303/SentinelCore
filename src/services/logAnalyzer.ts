import type { SecurityGrade } from '../types/soc.js';

export type LogAttackRuleId =
  | 'SQLi'
  | 'XSS'
  | 'PATH_TRAVERSAL'
  | 'ADMIN_ENV_PROBE'
  | 'BRUTE_FORCE';

export interface ParsedLogEntry {
  lineNumber: number;
  ip: string;
  timestamp: string;
  method: string;
  path: string;
  status: number;
  bytes: number;
  userAgent: string;
}

export interface DetectedLogThreat {
  id: string;
  lineNumber: number;
  ip: string;
  method: string;
  path: string;
  status: number;
  rule: LogAttackRuleId;
  ruleLabel: string;
  severity: 'CRITICAL' | 'HIGH' | 'WARN';
  evidence: string;
}

export interface SuspiciousIpSummary {
  ip: string;
  hitCount: number;
  failedAuthCount: number;
  threatScore: number;
  triggeredRules: LogAttackRuleId[];
  samplePath: string;
  geo?: {
    city: string;
    country: string;
    countryCode: string;
    lat: number;
    lon: number;
    asn: string;
    isp: string;
  };
}

export interface LogAnalysisReport {
  analyzedAtIst: string;
  sourceName: string;
  totalLines: number;
  parsedEntries: number;
  uniqueIpCount: number;
  statusDistribution: {
    s2xx: number;
    s3xx: number;
    s4xx: number;
    s5xx: number;
  };
  ruleCounts: Record<LogAttackRuleId, number>;
  detections: DetectedLogThreat[];
  suspiciousIps: SuspiciousIpSummary[];
  anonymizedCopilotSummary: string;
}

export interface MonitoredAssetItem {
  domain: string;
  addedAtIst: string;
  scanning?: boolean;
  reachable: boolean | null;
  httpStatus: number | null;
  latencyMs: number | null;
  score: number | null;
  grade: SecurityGrade | null;
  sslDaysRemaining: number | null;
  serverCity: string | null;
  serverCountryCode: string | null;
  lat: number | null;
  lon: number | null;
  lastScannedIst: string | null;
  error?: string | null;
}

const WATCHLIST_STORAGE_KEY = 'sentinelcore.watchlist.v1';
export const MAX_WATCHLIST_ASSETS = 6;

const DEFAULT_SEED_DOMAINS = ['github.com', 'pankajportfolioo.vercel.app'];

export function loadWatchlistFromStorage(): MonitoredAssetItem[] {
  if (typeof window === 'undefined' || !window.localStorage) {
    return DEFAULT_SEED_DOMAINS.map((domain) => ({
      domain,
      addedAtIst: 'Boot Seed',
      reachable: null,
      httpStatus: null,
      latencyMs: null,
      score: null,
      grade: null,
      sslDaysRemaining: null,
      serverCity: null,
      serverCountryCode: null,
      lat: null,
      lon: null,
      lastScannedIst: null,
    }));
  }

  try {
    const raw = window.localStorage.getItem(WATCHLIST_STORAGE_KEY);
    if (!raw) {
      const seeded: MonitoredAssetItem[] = DEFAULT_SEED_DOMAINS.map((domain) => ({
        domain,
        addedAtIst: 'Default Watchlist',
        reachable: null,
        httpStatus: null,
        latencyMs: null,
        score: null,
        grade: null,
        sslDaysRemaining: null,
        serverCity: null,
        serverCountryCode: null,
        lat: null,
        lon: null,
        lastScannedIst: null,
      }));
      window.localStorage.setItem(WATCHLIST_STORAGE_KEY, JSON.stringify(seeded));
      return seeded;
    }
    const parsed = JSON.parse(raw) as MonitoredAssetItem[];
    if (Array.isArray(parsed)) {
      return parsed.slice(0, MAX_WATCHLIST_ASSETS);
    }
  } catch {
    // Ignore storage corruption
  }
  return [];
}

export function saveWatchlistToStorage(items: MonitoredAssetItem[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const clean = items.slice(0, MAX_WATCHLIST_ASSETS).map((item) => ({
      ...item,
      scanning: false,
    }));
    window.localStorage.setItem(WATCHLIST_STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // Ignore quota errors
  }
}

function isPublicRoutableIpv4(ip: string): boolean {
  const m = ip.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return false;
  const [a, b] = [Number(m[1]), Number(m[2])];
  if ([a, b, Number(m[3]), Number(m[4])].some((x) => x > 255)) return false;
  if (a === 10 || a === 127 || a === 0) return false;
  if (a === 192 && b === 168) return false;
  if (a === 172 && b >= 16 && b <= 31) return false;
  if (a === 169 && b === 254) return false;
  if (a >= 224) return false;
  return true;
}

const COMBINED_LOG_REGEX =
  /^(\S+)\s+\S+\s+\S+\s+\[([^\]]+)\]\s+"([A-Z]+)\s+([^\s"]+)[^"]*"\s+(\d{3})\s+(\d+|-)(?:\s+"([^"]*)"\s+"([^"]*)")?/;

function parseSingleLogLine(line: string, lineNumber: number): ParsedLogEntry | null {
  const trimmed = line.trim();
  if (!trimmed) return null;

  // 1. JSON / NDJSON log format
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const obj = JSON.parse(trimmed) as Record<string, unknown>;
      const ip = String(
        obj.ip ?? obj.remote_addr ?? obj.clientIp ?? obj.client_ip ?? obj.src_ip ?? '',
      ).trim();
      const path = String(obj.path ?? obj.url ?? obj.uri ?? obj.request_uri ?? '/').trim();
      const method = String(obj.method ?? obj.http_method ?? 'GET').toUpperCase();
      const status = Number(obj.status ?? obj.statusCode ?? obj.response_code ?? 200);
      const bytes = Number(obj.bytes ?? obj.body_bytes_sent ?? 0) || 0;
      const timestamp = String(obj.timestamp ?? obj.time ?? obj.ts ?? 'JSON-Event');
      const userAgent = String(obj.ua ?? obj.user_agent ?? obj.userAgent ?? '');
      if (ip) {
        return {
          lineNumber,
          ip,
          timestamp,
          method,
          path,
          status: Number.isFinite(status) ? status : 200,
          bytes,
          userAgent,
        };
      }
    } catch {
      return null;
    }
  }

  // 2. Nginx / Apache Combined or Common Log Format
  const match = trimmed.match(COMBINED_LOG_REGEX);
  if (!match) return null;

  return {
    lineNumber,
    ip: match[1],
    timestamp: match[2],
    method: match[3],
    path: match[4],
    status: Number(match[5]),
    bytes: match[6] === '-' ? 0 : Number(match[6]) || 0,
    userAgent: match[8] ?? '',
  };
}

const RULE_PATTERNS: Array<{
  id: Exclude<LogAttackRuleId, 'BRUTE_FORCE'>;
  label: string;
  severity: 'CRITICAL' | 'HIGH' | 'WARN';
  regex: RegExp;
}> = [
  {
    id: 'SQLi',
    label: 'SQL Injection Signature',
    severity: 'CRITICAL',
    regex:
      /(union\s+(all\s+)?select|union%20select|'%20or%201=1|'\s*or\s*'?1'?\s*=\s*'?1|information_schema|sleep\(\d+\)|benchmark\(|waitfor\s+delay|sqlmap)/i,
  },
  {
    id: 'PATH_TRAVERSAL',
    label: 'Directory / Path Traversal',
    severity: 'CRITICAL',
    regex: /(\.\.\/|\.\.%2f|%2e%2e\/|%2e%2e%2f|\/etc\/passwd|\/etc\/shadow|\/proc\/self\/environ|win\.ini)/i,
  },
  {
    id: 'XSS',
    label: 'Cross-Site Scripting (XSS)',
    severity: 'HIGH',
    regex: /(<script|%3cscript|javascript:|onerror\s*=|onload\s*=|<svg\/onload|alert\()/i,
  },
  {
    id: 'ADMIN_ENV_PROBE',
    label: 'Secret / Admin Endpoint Probe',
    severity: 'WARN',
    regex:
      /(\/\.env\b|\/\.git\/|\/wp-login\.php|\/xmlrpc\.php|\/phpmyadmin|\/actuator\/env|\/\.aws\/credentials|\/config\.php\.bak|\/boaform\/admin)/i,
  },
];

/**
 * Parses Nginx/Apache Combined or JSON web access logs 100% client-side in browser RAM
 * and identifies SQLi, XSS, Path Traversal, Secret/Admin Probing, and 401/403 Brute-Force bursts.
 */
export function analyzeRawServerLogs(
  rawText: string,
  sourceName = 'Pasted Access Log',
  analyzedAtIst = 'Live Client-Side',
): LogAnalysisReport {
  const lines = rawText.split(/\r?\n/);
  const entries: ParsedLogEntry[] = [];

  for (let i = 0; i < lines.length; i++) {
    const parsed = parseSingleLogLine(lines[i], i + 1);
    if (parsed) entries.push(parsed);
  }

  const statusDistribution = { s2xx: 0, s3xx: 0, s4xx: 0, s5xx: 0 };
  const ruleCounts: Record<LogAttackRuleId, number> = {
    SQLi: 0,
    XSS: 0,
    PATH_TRAVERSAL: 0,
    ADMIN_ENV_PROBE: 0,
    BRUTE_FORCE: 0,
  };

  const detections: DetectedLogThreat[] = [];
  const ipStats = new Map<
    string,
    {
      hitCount: number;
      failedAuthCount: number;
      threatScore: number;
      rules: Set<LogAttackRuleId>;
      samplePath: string;
    }
  >();

  for (const entry of entries) {
    if (entry.status >= 200 && entry.status < 300) statusDistribution.s2xx += 1;
    else if (entry.status >= 300 && entry.status < 400) statusDistribution.s3xx += 1;
    else if (entry.status >= 400 && entry.status < 500) statusDistribution.s4xx += 1;
    else if (entry.status >= 500) statusDistribution.s5xx += 1;

    let stat = ipStats.get(entry.ip);
    if (!stat) {
      stat = {
        hitCount: 0,
        failedAuthCount: 0,
        threatScore: 0,
        rules: new Set(),
        samplePath: entry.path,
      };
      ipStats.set(entry.ip, stat);
    }
    stat.hitCount += 1;
    if (entry.status === 401 || entry.status === 403 || entry.status === 429) {
      stat.failedAuthCount += 1;
    }

    const combinedTarget = `${entry.path} ${entry.userAgent}`;
    let decodedTarget = combinedTarget;
    try {
      decodedTarget = decodeURIComponent(combinedTarget);
    } catch {
      // keep raw on malformed percent encoding
    }

    for (const rule of RULE_PATTERNS) {
      if (rule.regex.test(combinedTarget) || rule.regex.test(decodedTarget)) {
        ruleCounts[rule.id] += 1;
        stat.rules.add(rule.id);
        stat.samplePath = entry.path;
        stat.threatScore +=
          rule.severity === 'CRITICAL' ? 35 : rule.severity === 'HIGH' ? 24 : 14;

        detections.push({
          id: `det-${entry.lineNumber}-${rule.id}`,
          lineNumber: entry.lineNumber,
          ip: entry.ip,
          method: entry.method,
          path: entry.path,
          status: entry.status,
          rule: rule.id,
          ruleLabel: rule.label,
          severity: rule.severity,
          evidence: `${entry.method} ${entry.path} → HTTP ${entry.status}`,
        });
      }
    }
  }

  // Evaluate High-Rate 401/403/429 Brute-Force per IP (>= 4 auth failures)
  ipStats.forEach((stat, ip) => {
    if (stat.failedAuthCount >= 4) {
      ruleCounts.BRUTE_FORCE += 1;
      stat.rules.add('BRUTE_FORCE');
      stat.threatScore += 28 + stat.failedAuthCount * 4;
      detections.push({
        id: `det-bf-${ip}`,
        lineNumber: 0,
        ip,
        method: 'BURST',
        path: stat.samplePath,
        status: 401,
        rule: 'BRUTE_FORCE',
        ruleLabel: 'High-Rate 401/403 Auth Brute-Force',
        severity: 'HIGH',
        evidence: `${stat.failedAuthCount} HTTP 401/403 auth failures across ${stat.hitCount} requests`,
      });
    }
  });

  // Top 5 suspicious public IPs ranked by threat score
  const suspiciousIps: SuspiciousIpSummary[] = Array.from(ipStats.entries())
    .filter(([ip, stat]) => stat.threatScore > 0 && isPublicRoutableIpv4(ip))
    .sort((a, b) => b[1].threatScore - a[1].threatScore)
    .slice(0, 5)
    .map(([ip, stat]) => ({
      ip,
      hitCount: stat.hitCount,
      failedAuthCount: stat.failedAuthCount,
      threatScore: Math.min(100, stat.threatScore),
      triggeredRules: Array.from(stat.rules),
      samplePath: stat.samplePath,
    }));

  const totalDetections = detections.length;
  const anonymizedCopilotSummary = `Anonymized Client-Side SIEM Log Summary (${entries.length} parsed requests across ${ipStats.size} unique IPs; HTTP 2xx=${statusDistribution.s2xx}, 4xx=${statusDistribution.s4xx}, 5xx=${statusDistribution.s5xx}): Detected ${totalDetections} malicious events — SQLi=${ruleCounts.SQLi}, PathTraversal=${ruleCounts.PATH_TRAVERSAL}, XSS=${ruleCounts.XSS}, AdminEnvProbe=${ruleCounts.ADMIN_ENV_PROBE}, AuthBruteForceBursts=${ruleCounts.BRUTE_FORCE}. Provide concise production Cloudflare WAF expression, Nginx location block, and fail2ban jail rules to block these vectors.`;

  return {
    analyzedAtIst,
    sourceName,
    totalLines: lines.filter((l) => l.trim().length > 0).length,
    parsedEntries: entries.length,
    uniqueIpCount: ipStats.size,
    statusDistribution,
    ruleCounts,
    detections: detections.slice(0, 60),
    suspiciousIps,
    anonymizedCopilotSummary,
  };
}

const OFFLINE_ATTACKER_GEO_FALLBACK: Record<
  string,
  NonNullable<SuspiciousIpSummary['geo']>
> = {
  '185.220.101.47': {
    city: 'Frankfurt',
    country: 'Germany',
    countryCode: 'DE',
    lat: 50.1109,
    lon: 8.6821,
    asn: 'AS205100',
    isp: 'F3 Netze Tor Exit Relay',
  },
  '45.155.205.233': {
    city: 'Moscow',
    country: 'Russia',
    countryCode: 'RU',
    lat: 55.7558,
    lon: 37.6173,
    asn: 'AS49505',
    isp: 'Selectel Network',
  },
  '103.149.86.18': {
    city: 'Singapore',
    country: 'Singapore',
    countryCode: 'SG',
    lat: 1.3521,
    lon: 103.8198,
    asn: 'AS45899',
    isp: 'APAC Transit Cloud',
  },
  '194.26.135.212': {
    city: 'Amsterdam',
    country: 'Netherlands',
    countryCode: 'NL',
    lat: 52.3676,
    lon: 4.9041,
    asn: 'AS60781',
    isp: 'LeaseWeb NL',
  },
  '198.51.100.24': {
    city: 'Ashburn',
    country: 'United States',
    countryCode: 'US',
    lat: 39.0438,
    lon: -77.4874,
    asn: 'AS14061',
    isp: 'Cloud Computing Transit',
  },
};

const CLIENT_COUNTRY_CENTROIDS: Record<string, { city: string; lat: number; lon: number }> = {
  US: { city: 'Ashburn', lat: 39.0438, lon: -77.4874 },
  DE: { city: 'Frankfurt', lat: 50.1109, lon: 8.6821 },
  NL: { city: 'Amsterdam', lat: 52.3676, lon: 4.9041 },
  RU: { city: 'Moscow', lat: 55.7558, lon: 37.6173 },
  CN: { city: 'Beijing', lat: 39.9042, lon: 116.4074 },
  SG: { city: 'Singapore', lat: 1.3521, lon: 103.8198 },
  GB: { city: 'London', lat: 51.5072, lon: -0.1276 },
  FR: { city: 'Paris', lat: 48.8566, lon: 2.3522 },
  IN: { city: 'Mumbai', lat: 19.076, lon: 72.8777 },
  JP: { city: 'Tokyo', lat: 35.6762, lon: 139.6503 },
  KR: { city: 'Seoul', lat: 37.5665, lon: 126.978 },
  BR: { city: 'São Paulo', lat: -23.5505, lon: -46.6333 },
  AU: { city: 'Sydney', lat: -33.8688, lon: 151.2093 },
};

/**
 * Geolocates up to the top 5 suspicious public IPs via CORS-friendly GeoIP (`get.geojs.io`)
 * with polite rate-limiting spacing (150ms) and country-centroid/TOR relay fallback so real
 * attacker arcs plot onto the 3D Satellite Globe with zero 429 console noise.
 */
export async function geolocateSuspiciousIps(
  suspects: SuspiciousIpSummary[],
): Promise<SuspiciousIpSummary[]> {
  const enriched: SuspiciousIpSummary[] = [];

  for (let i = 0; i < suspects.length; i++) {
    const item = suspects[i];
    if (i > 0) {
      await new Promise((r) => setTimeout(r, 150));
    }

    let geo: SuspiciousIpSummary['geo'] = undefined;

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4500);
      try {
        const res = await fetch(
          `https://get.geojs.io/v1/ip/geo/${encodeURIComponent(item.ip)}.json`,
          { signal: controller.signal },
        );
        if (res.ok) {
          const data = (await res.json()) as {
            city?: string;
            country?: string;
            country_code?: string;
            latitude?: string | number;
            longitude?: string | number;
            asn?: number | string;
            organization_name?: string;
            organization?: string;
          };
          const cc = (data.country_code || '').toUpperCase();
          const rawAsn = data.asn;
          const asn = rawAsn
            ? String(rawAsn).startsWith('AS')
              ? String(rawAsn)
              : `AS${rawAsn}`
            : OFFLINE_ATTACKER_GEO_FALLBACK[item.ip]?.asn || 'AS-EXT';
          const isp =
            data.organization_name ||
            data.organization?.replace(/^AS\d+\s+/i, '') ||
            OFFLINE_ATTACKER_GEO_FALLBACK[item.ip]?.isp ||
            'External Transit';

          const parsedLat = Number(data.latitude);
          const parsedLon = Number(data.longitude);
          if (Number.isFinite(parsedLat) && Number.isFinite(parsedLon)) {
            geo = {
              city: data.city || CLIENT_COUNTRY_CENTROIDS[cc]?.city || 'Foreign Relay',
              country: data.country || 'External Region',
              countryCode: cc || 'XX',
              lat: parsedLat,
              lon: parsedLon,
              asn,
              isp,
            };
          } else if (OFFLINE_ATTACKER_GEO_FALLBACK[item.ip]) {
            geo = {
              ...OFFLINE_ATTACKER_GEO_FALLBACK[item.ip],
              asn,
              isp,
            };
          } else if (cc && CLIENT_COUNTRY_CENTROIDS[cc]) {
            const c = CLIENT_COUNTRY_CENTROIDS[cc];
            geo = {
              city: data.city || c.city,
              country: data.country || cc,
              countryCode: cc,
              lat: c.lat,
              lon: c.lon,
              asn,
              isp,
            };
          }
        }
      } finally {
        clearTimeout(timer);
      }
    } catch {
      // Fall back to deterministic directory if offline
    }

    if (!geo) {
      geo = OFFLINE_ATTACKER_GEO_FALLBACK[item.ip] ?? {
        city: 'Amsterdam',
        country: 'Netherlands',
        countryCode: 'NL',
        lat: 52.37,
        lon: 4.89,
        asn: 'AS60781',
        isp: 'External Scanner Host',
      };
    }

    enriched.push({ ...item, geo });
  }

  return enriched;
}

/** Realistic Nginx Combined Access Log sample for instant 1-click client-side log analysis testing. */
export const SAMPLE_NGINX_ACCESS_LOG = `49.37.142.18 - - [29/Dec/2026:04:41:02 +0530] "GET / HTTP/2.0" 200 18420 "https://www.google.com/" "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
49.37.142.18 - - [29/Dec/2026:04:41:03 +0530] "GET /api/v2/upi/health HTTP/2.0" 200 312 "https://sentinelcore-3d.vercel.app/" "Mozilla/5.0 (Windows NT 10.0; Win64; x64)"
185.220.101.47 - - [29/Dec/2026:04:41:09 +0530] "GET /api/v1/accounts?id=104%27%20UNION%20SELECT%20username,password_hash%20FROM%20iam_users-- HTTP/1.1" 403 564 "-" "sqlmap/1.8.2#stable (https://sqlmap.org)"
185.220.101.47 - - [29/Dec/2026:04:41:11 +0530] "GET /api/v1/ledger?acct=99%27%20OR%201=1-- HTTP/1.1" 403 564 "-" "sqlmap/1.8.2#stable"
45.155.205.233 - - [29/Dec/2026:04:41:15 +0530] "GET /static/../../../../etc/passwd HTTP/1.1" 404 162 "-" "curl/8.4.0"
45.155.205.233 - - [29/Dec/2026:04:41:16 +0530] "GET /download?file=..%2f..%2f..%2fproc%2fself%2fenviron HTTP/1.1" 403 548 "-" "Nuclei - Open-source project"
103.149.86.18 - - [29/Dec/2026:04:41:20 +0530] "GET /.env HTTP/1.1" 404 153 "-" "python-requests/2.31.0"
103.149.86.18 - - [29/Dec/2026:04:41:21 +0530] "GET /.git/config HTTP/1.1" 403 548 "-" "python-requests/2.31.0"
103.149.86.18 - - [29/Dec/2026:04:41:22 +0530] "GET /actuator/env HTTP/1.1" 404 153 "-" "Go-http-client/1.1"
106.51.72.90 - - [29/Dec/2026:04:41:25 +0530] "GET /dashboard/metrics HTTP/2.0" 200 4892 "https://sentinelcore-3d.vercel.app/" "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5)"
194.26.135.212 - - [29/Dec/2026:04:41:28 +0530] "POST /wp-login.php HTTP/1.1" 401 412 "-" "Mozilla/5.0 (Hydra Brute Scanner)"
194.26.135.212 - - [29/Dec/2026:04:41:29 +0530] "POST /wp-login.php HTTP/1.1" 401 412 "-" "Mozilla/5.0 (Hydra Brute Scanner)"
194.26.135.212 - - [29/Dec/2026:04:41:30 +0530] "POST /wp-login.php HTTP/1.1" 401 412 "-" "Mozilla/5.0 (Hydra Brute Scanner)"
194.26.135.212 - - [29/Dec/2026:04:41:31 +0530] "POST /wp-login.php HTTP/1.1" 401 412 "-" "Mozilla/5.0 (Hydra Brute Scanner)"
194.26.135.212 - - [29/Dec/2026:04:41:32 +0530] "POST /wp-login.php HTTP/1.1" 429 240 "-" "Mozilla/5.0 (Hydra Brute Scanner)"
89.248.165.52 - - [29/Dec/2026:04:41:37 +0530] "GET /search?q=%3Cscript%3Ealert(document.cookie)%3C/script%3E HTTP/1.1" 403 548 "-" "Mozilla/5.0 (X11; Linux x86_64)"
89.248.165.52 - - [29/Dec/2026:04:41:39 +0530] "GET /callback?redirect=javascript:alert(1)&img=%3Csvg/onload=fetch('//c2.bad')%3E HTTP/1.1" 403 548 "-" "Mozilla/5.0"
157.48.210.44 - - [29/Dec/2026:04:41:44 +0530] "POST /api/v2/auth/verify HTTP/2.0" 200 618 "https://sentinelcore-3d.vercel.app/" "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X)"`;
