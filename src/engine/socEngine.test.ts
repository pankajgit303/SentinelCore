import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DATA_CENTERS,
  GLOBE_CAMERA_PRESETS,
  GLOBE_RADIUS,
  INDIA_CENTER_LAT,
  INDIA_CENTER_LON,
  latLonToVector3,
  ORIGIN_HUBS,
} from '../data/geoData';
import { MITRE_MATRIX, MITRE_TECHNIQUE_INDEX } from '../data/mitre';
import { SCENARIO_LIST } from '../data/topology';
import { formatCertInSlaCountdown, formatIST } from '../utils/timeUtils';
import { dissectEvent } from './packetDissector';
import {
  EARTH_TEXTURE_HEIGHT,
  EARTH_TEXTURE_WIDTH,
  extractIndiaSovereignRings,
} from './three/earthTexture';
import analyzeHandler from '../../api/copilot/analyze.js';
import chatHandler from '../../api/copilot/chat.js';
import domainAuditHandler from '../../api/domain-audit.js';
import healthHandler from '../../api/health.js';
import type { ServerlessRequest, ServerlessResponse } from '../server/copilotService.js';
import {
  computeDomainSecurityGrade,
  isPrivateOrReservedIp,
  validatePublicDomain,
} from '../server/securityToolsService.js';
import {
  analyzeRawServerLogs,
  SAMPLE_NGINX_ACCESS_LOG,
} from '../services/logAnalyzer.js';
import {
  buildGreatCircleSegments,
  buildSolarTerminatorGeoJson,
  buildSubseaCablesGeoJson,
  computeHaversineKm,
  findNearestIndianHub,
  maskIpAddress,
  sanitizeOsintTarget,
} from '../services/realGeoIntel.js';
import {
  buildLiveIncidentReport,
  buildLocalCopilotReply,
  buildLocalThreatAnalysis,
  createInitialSocState,
  executePlaybook,
  formatIncidentReportJson,
  formatIncidentReportMarkdown,
  generateLiveSiemTick,
  restoreBaseline,
  triggerScenario,
} from './socEngine';

test('India Sovereign geospatial config defines 6 Indian Data Centers centered on India (21.5°N, 79.0°E) and 12 cross-border origins', () => {
  assert.equal(INDIA_CENTER_LAT, 21.5);
  assert.equal(INDIA_CENTER_LON, 79.0);
  assert.equal(GLOBE_CAMERA_PRESETS['india-focus'].lat, 21.5);
  assert.equal(GLOBE_CAMERA_PRESETS['india-focus'].lon, 79.0);

  assert.equal(DATA_CENTERS.length, 6);
  assert.equal(ORIGIN_HUBS.length, 12);
  assert.equal(DATA_CENTERS[0].id, 'dc-in-west'); // IN-West (Mumbai) default
  assert.ok(DATA_CENTERS.every((d) => d.countryCode === 'IN'));
  assert.deepEqual(
    DATA_CENTERS.map((d) => d.id),
    [
      'dc-in-west',
      'dc-in-north',
      'dc-in-south',
      'dc-in-central',
      'dc-in-southeast',
      'dc-in-east',
    ],
  );

  const mumbai = latLonToVector3(19.07, 72.87, GLOBE_RADIUS);
  assert.ok(Math.abs(Math.hypot(...mumbai) - GLOBE_RADIUS) < 1e-6);
});

test('IST formatter and CERT-In 6-Hour SLA countdown produce strict IST timestamps with zero UTC Z suffixes', () => {
  const ist = formatIST('2026-12-28T12:30:00.000Z');
  assert.equal(ist, '18:00:00 IST');

  const slaStart = 1_700_000_000_000;
  assert.equal(formatCertInSlaCountdown(slaStart, slaStart + 15_000), '05:59:45');

  const initial = createInitialSocState('2026-12-28T12:30:00.000Z');
  assert.ok(initial.siemEvents.every((e) => e.timestamp.endsWith(' IST')));
  assert.equal(initial.certInSlaStartedAtMs, null);
});

test('UPI / BFSI DDoS triggers CERT-In 6h SLA timer, whereas Festive Traffic Spike false positive does NOT trigger SLA', () => {
  assert.equal(SCENARIO_LIST.length, 7);
  const base = createInitialSocState('2026-12-28T12:30:00.000Z');

  const upiDdos = triggerScenario(
    base,
    'ddos',
    '2026-12-28T12:31:00.000Z',
    1_700_000_000_000,
  );
  assert.equal(upiDdos.threatLevel, 'CRITICAL BREACH');
  assert.equal(upiDdos.certInSlaStartedAtMs, 1_700_000_000_000);
  assert.ok(upiDdos.siemEvents[0].timestamp.endsWith(' IST'));

  const festive = triggerScenario(
    base,
    'false-positive',
    '2026-12-28T12:32:00.000Z',
    1_700_000_060_000,
  );
  assert.equal(festive.threatLevel, 'ELEVATED');
  assert.equal(festive.certInSlaStartedAtMs, null);
});

test('Data Localization Lock (India Sovereign) flags and attenuates cross-border Banking API Exfiltration', () => {
  const base = createInitialSocState('2026-12-28T12:30:00.000Z');
  const unlocked = triggerScenario(
    base,
    'data-exfiltration',
    '2026-12-28T12:31:00.000Z',
    1000,
    'zero-trust',
    [],
    false,
  );
  const locked = triggerScenario(
    base,
    'data-exfiltration',
    '2026-12-28T12:31:00.000Z',
    1000,
    'zero-trust',
    [],
    true,
  );

  assert.equal(unlocked.localizationIntercepted, false);
  assert.equal(locked.localizationIntercepted, true);
  assert.equal(locked.siemEvents[0].mitreId, 'DPDP-LOCK');
  assert.ok(locked.metrics.globalTrafficGbps < unlocked.metrics.globalTrafficGbps);
  assert.ok(locked.metrics.threatRiskIndex < unlocked.metrics.threatRiskIndex);
});

test('executing containment generates structured CERT-In Mandatory Incident Report (.MD & .JSON) in IST', () => {
  const base = createInitialSocState('2026-12-28T12:30:00.000Z');
  const attacked = triggerScenario(
    base,
    'ddos',
    '2026-12-28T12:31:00.000Z',
    1_700_000_000_000,
  );
  const mitigated = executePlaybook(
    attacked,
    'geo-block-asn',
    '2026-12-28T12:31:09.000Z',
    1_700_000_009_000,
  );

  assert.equal(mitigated.threatLevel, 'NOMINAL');
  assert.equal(mitigated.certInSlaStartedAtMs, null);
  assert.equal(mitigated.killChainStep, 5);
  assert.ok(mitigated.lastIncidentReport !== null);

  const report = mitigated.lastIncidentReport!;
  assert.ok(report.incidentId.startsWith('CERTIN-2026-'));
  assert.ok(report.discoveryTimeIst.includes('IST'));
  assert.ok(report.containmentTimeIst.includes('IST'));
  assert.equal(report.targetDataCenter, 'IN-West (Mumbai)');

  const md = formatIncidentReportMarkdown(report);
  assert.ok(md.includes('CERT-In Mandatory Regulatory Cyber Incident Report'));
  assert.ok(md.includes('DPDP Act 2023 / RBI CSF'));
  const parsed = JSON.parse(formatIncidentReportJson(report));
  assert.equal(parsed.targetDataCenter, 'IN-West (Mumbai)');
});

test('packetDissector and MITRE matrix include T1071 Subsea C2 Beacon and Indian compliance tags', () => {
  assert.ok(MITRE_MATRIX.length >= 7);
  for (const tid of ['T1498', 'T1110', 'T1486', 'T1021', 'T1041', 'T1566', 'T1071', 'T1059']) {
    assert.ok(tid in MITRE_TECHNIQUE_INDEX, `Missing MITRE technique ${tid}`);
    assert.ok(MITRE_TECHNIQUE_INDEX[tid].complianceTags.length >= 1);
  }

  const base = createInitialSocState('2026-12-28T12:30:00.000Z');
  const attacked = triggerScenario(
    base,
    'subsea-c2',
    '2026-12-28T12:31:00.000Z',
    1_700_000_000_000,
  );
  const packet = dissectEvent(attacked.siemEvents[0], 1);
  assert.equal(packet.verdict, 'MALICIOUS');
  assert.ok(packet.complianceTags.includes('CERT-In 6h Directive'));

  const liveReport = buildLiveIncidentReport(attacked, '2026-12-28T12:31:05.000Z', 1_700_000_005_000);
  assert.ok(liveReport?.targetDataCenter.includes('Chennai'));

  const analysis = buildLocalThreatAnalysis('subsea-c2');
  assert.ok(analysis.complianceTags.includes('NCIIPC CII'));

  const ticked = generateLiveSiemTick(attacked, '2026-12-28T12:31:06.000Z', 1);
  const reply = buildLocalCopilotReply('What is the CERT-In compliance impact?', ticked);
  assert.ok(reply.includes('CERT-In'));

  const reset = restoreBaseline(ticked, '2026-12-28T12:32:00.000Z');
  assert.equal(reset.killChainStep, 0);
});

test('India sovereign coastline uses high-precision Natural Earth countries-50m.json MultiPolygon geometry', () => {
  assert.equal(EARTH_TEXTURE_WIDTH, 4096);
  assert.equal(EARTH_TEXTURE_HEIGHT, 2048);

  const rings = extractIndiaSovereignRings();
  const totalVertices = rings.reduce((sum, r) => sum + r.length, 0);

  // countries-50m.json provides 14 MultiPolygon rings (~1,518 vertices including Andaman & Nicobar / Lakshadweep),
  // vs countries-110m.json which only had 1 coarse ring (< 120 vertices).
  assert.ok(
    rings.length >= 10,
    `Expected >= 10 MultiPolygon rings for India in countries-50m.json, got ${rings.length}`,
  );
  assert.ok(
    totalVertices >= 1400,
    `Expected >= 1400 coastline/boundary vertices from countries-50m.json, got ${totalVertices}`,
  );
});

test('Vercel serverless API handlers (/api/health, /api/copilot/analyze, /api/copilot/chat) return HTTP 200 with deterministic offline fallback', async () => {
  const prevKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;

  function createMockRes() {
    let statusCode = 200;
    let jsonPayload: unknown = null;
    const headers = new Map<string, string>();
    const res = {
      setHeader(k: string, v: string) {
        headers.set(k.toLowerCase(), v);
      },
      status(code: number) {
        statusCode = code;
        return res;
      },
      json(payload: unknown) {
        jsonPayload = payload;
      },
      end(raw?: string) {
        if (raw && jsonPayload === null) {
          jsonPayload = JSON.parse(raw);
        }
      },
    } as unknown as ServerlessResponse;
    return { res, getStatus: () => statusCode, getJson: () => jsonPayload };
  }

  try {
    const health = createMockRes();
    await healthHandler({ method: 'GET' } as ServerlessRequest, health.res);
    assert.equal(health.getStatus(), 200);
    const healthJson = health.getJson() as { status: string; timestamp: string };
    assert.equal(healthJson.status, 'ok');
    assert.ok(typeof healthJson.timestamp === 'string' && healthJson.timestamp.length >= 20);

    const analyze = createMockRes();
    await analyzeHandler(
      { method: 'POST', body: { scenarioId: 'ddos' } } as ServerlessRequest,
      analyze.res,
    );
    assert.equal(analyze.getStatus(), 200);
    assert.equal(
      (analyze.getJson() as { engine: string }).engine,
      'sentinel-local-engine',
    );

    const baseState = createInitialSocState('2026-12-28T12:30:00.000Z');
    const chat = createMockRes();
    await chatHandler(
      {
        method: 'POST',
        body: { question: 'Summarize CERT-In 6h SLA status', state: baseState },
      } as ServerlessRequest,
      chat.res,
    );
    assert.equal(chat.getStatus(), 200);
    assert.ok((chat.getJson() as { reply: string }).reply.length > 20);
  } finally {
    if (prevKey !== undefined) {
      process.env.GEMINI_API_KEY = prevKey;
    }
  }
});

test('realGeoIntel computes Haversine distances, nearest Indian hub, subsea cable GeoJSON, solar terminator, and IP masking', () => {
  // Mumbai (19.0760, 72.8777) to Delhi NCR (28.6139, 77.2090) ~ 1,148 km
  const mumDelKm = computeHaversineKm(19.076, 72.8777, 28.6139, 77.209);
  assert.ok(mumDelKm > 1100 && mumDelKm < 1220, `Unexpected Mumbai-Delhi distance: ${mumDelKm}`);

  const nearestToPune = findNearestIndianHub(18.5204, 73.8567);
  assert.equal(nearestToPune.hub.id, 'dc-in-west');

  assert.equal(maskIpAddress('103.21.58.10'), '103.21.•••.•••');
  assert.equal(sanitizeOsintTarget('https://RBI.org.in/scripts/index.aspx'), 'rbi.org.in');

  const cables = buildSubseaCablesGeoJson();
  assert.ok(cables.features.length >= 4);

  const solar = buildSolarTerminatorGeoJson(new Date('2026-06-21T12:00:00Z'));
  assert.equal(solar.features.length, 1);
  assert.equal(solar.features[0].geometry.type, 'Polygon');

  // Trans-Pacific arc splits cleanly across antimeridian without >180° jump
  const transPacific = buildGreatCircleSegments(139.69, 35.68, -122.41, 37.77, 48);
  assert.ok(transPacific.length >= 2);
});

test('Phase 5 SSRF validator and /api/domain-audit strictly reject localhost, private IPs, cloud IMDS, and malformed URLs', async () => {
  for (const blockedIp of [
    '127.0.0.1',
    '127.0.1.5',
    '0.0.0.0',
    '10.0.0.1',
    '172.16.0.1',
    '172.31.255.254',
    '192.168.1.1',
    '100.64.10.2',
    '169.254.169.254',
    '224.0.0.1',
    '::1',
    '::',
    '::ffff:127.0.0.1',
    '::ffff:169.254.169.254',
    'fe80::1',
    'fc00::1',
    'fd12:3456::1',
  ]) {
    assert.equal(
      isPrivateOrReservedIp(blockedIp),
      true,
      `Expected IP ${blockedIp} to be blocked as private/reserved`,
    );
  }

  for (const publicIp of ['1.1.1.1', '8.8.8.8', '140.82.121.4', '2606:4700:4700::1111']) {
    assert.equal(
      isPrivateOrReservedIp(publicIp),
      false,
      `Expected public IP ${publicIp} to be permitted`,
    );
  }

  for (const invalidDomain of [
    'localhost',
    '127.0.0.1',
    '169.254.169.254',
    'http://127.0.0.1:8080/admin',
    'https://admin:secret@github.com',
    'github.com:8443',
    'metadata.google.internal',
    'nas.local',
    'vault.corp',
    '0x7f000001',
    'file:///etc/passwd',
  ]) {
    const res = validatePublicDomain(invalidDomain);
    assert.equal(res.ok, false, `Expected "${invalidDomain}" to fail public domain validation`);
  }

  assert.deepEqual(validatePublicDomain('https://PankajPortfolioo.vercel.app/'), {
    ok: true,
    domain: 'pankajportfolioo.vercel.app',
  });
  assert.deepEqual(validatePublicDomain('github.com'), {
    ok: true,
    domain: 'github.com',
  });

  function mockRes() {
    let statusCode = 200;
    let payload: unknown = null;
    const res = {
      setHeader() {},
      status(code: number) {
        statusCode = code;
        return res;
      },
      json(data: unknown) {
        payload = data;
      },
      end(raw?: string) {
        if (raw && payload === null) payload = JSON.parse(raw);
      },
    } as unknown as ServerlessResponse;
    return { res, getStatus: () => statusCode, getJson: () => payload };
  }

  for (const ssrfQuery of [
    '/api/domain-audit?domain=localhost',
    '/api/domain-audit?domain=169.254.169.254',
    '/api/domain-audit?domain=http://10.0.0.1:3000',
  ]) {
    const r = mockRes();
    await domainAuditHandler({ method: 'GET', url: ssrfQuery } as ServerlessRequest, r.res);
    assert.equal(r.getStatus(), 400, `Expected HTTP 400 for SSRF query ${ssrfQuery}`);
  }

  const badMethod = mockRes();
  await domainAuditHandler(
    { method: 'POST', url: '/api/domain-audit?domain=github.com' } as ServerlessRequest,
    badMethod.res,
  );
  assert.equal(badMethod.getStatus(), 405);
});

test('Phase 5 deterministic Domain Security Score Grader evaluates TLS, 6 OWASP headers, and SPF/DMARC from A+ to F', () => {
  const hardened = computeDomainSecurityGrade({
    rawHeaders: {
      'Strict-Transport-Security': 'max-age=63072000; includeSubDomains; preload',
      'Content-Security-Policy': "default-src 'self'; object-src 'none'; frame-ancestors 'none'",
      'X-Frame-Options': 'DENY',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    },
    tls: {
      supported: true,
      protocol: 'TLSv1.3',
      daysRemaining: 120,
      authorized: true,
    },
    dns: {
      spfPresent: true,
      dmarcPresent: true,
    },
  });

  assert.equal(hardened.score, 100);
  assert.equal(hardened.grade, 'A+');
  assert.equal(hardened.checks.length, 6);
  assert.ok(hardened.checks.every((c) => c.status === 'pass'));

  const unhardened = computeDomainSecurityGrade({
    rawHeaders: {},
    tls: {
      supported: false,
      protocol: null,
      daysRemaining: null,
      authorized: false,
    },
    dns: {
      spfPresent: false,
      dmarcPresent: false,
    },
  });

  assert.equal(unhardened.score, 0);
  assert.equal(unhardened.grade, 'F');
  assert.ok(unhardened.checks.every((c) => c.status === 'fail'));
  assert.ok(unhardened.checks.every((c) => c.recommendation.length >= 4));
  assert.equal(
    unhardened.checks.find((c) => c.header === 'X-Frame-Options')?.recommendation,
    'DENY',
  );
  assert.equal(
    unhardened.checks.find((c) => c.header === 'X-Content-Type-Options')?.recommendation,
    'nosniff',
  );
});

test('Phase 5 client-side SIEM Log Analyzer parses Nginx Combined & JSON logs, detects all 5 attack classes, and anonymizes AI summary', () => {
  const report = analyzeRawServerLogs(
    SAMPLE_NGINX_ACCESS_LOG,
    'sample-nginx-access.log',
    '05:10:00 IST',
  );

  assert.equal(report.parsedEntries, 18);
  assert.equal(report.statusDistribution.s2xx, 4);
  assert.equal(report.statusDistribution.s4xx, 14);
  assert.ok(report.ruleCounts.SQLi >= 2, 'Expected SQLi detections');
  assert.ok(report.ruleCounts.PATH_TRAVERSAL >= 2, 'Expected Path Traversal detections');
  assert.ok(report.ruleCounts.ADMIN_ENV_PROBE >= 3, 'Expected Admin/.env Probe detections');
  assert.ok(report.ruleCounts.BRUTE_FORCE >= 1, 'Expected High-Rate 401/403 Brute-Force detection');
  assert.ok(report.ruleCounts.XSS >= 2, 'Expected XSS detections');
  assert.equal(report.suspiciousIps.length, 5);

  // Privacy invariant: anonymized Copilot prompt must NOT leak raw attacker IPs or query secrets
  assert.ok(!report.anonymizedCopilotSummary.includes('185.220.101.47'));
  assert.ok(!report.anonymizedCopilotSummary.includes('iam_users'));
  assert.ok(report.anonymizedCopilotSummary.includes('18 parsed requests'));

  // Verify NDJSON structured log support
  const jsonReport = analyzeRawServerLogs(
    JSON.stringify({
      ip: '203.0.114.77',
      method: 'GET',
      path: '/.aws/credentials',
      status: 403,
      ua: 'curl/8.4.0',
    }),
    'cloud-access.json',
    '05:12:00 IST',
  );
  assert.equal(jsonReport.parsedEntries, 1);
  assert.equal(jsonReport.ruleCounts.ADMIN_ENV_PROBE, 1);
  assert.equal(jsonReport.suspiciousIps[0]?.ip, '203.0.114.77');
});
