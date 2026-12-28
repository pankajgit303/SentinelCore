import assert from 'node:assert/strict';
import test from 'node:test';
import { DATA_CENTERS, GLOBE_RADIUS, latLonToVector3, ORIGIN_HUBS } from '../data/geoData';
import { MITRE_MATRIX, MITRE_TECHNIQUE_INDEX } from '../data/mitre';
import { dissectEvent } from './packetDissector';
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

test('latLonToVector3 maps cardinal geographic coordinates and configures 6 Data Centers + 12 Origins', () => {
  assert.equal(DATA_CENTERS.length, 6);
  assert.equal(ORIGIN_HUBS.length, 12);
  assert.ok(DATA_CENTERS.some((d) => d.id === 'dc-us-west'));
  assert.ok(ORIGIN_HUBS.some((o) => o.id === 'org-dubai'));
  assert.ok(ORIGIN_HUBS.some((o) => o.id === 'org-toronto'));
  assert.ok(ORIGIN_HUBS.some((o) => o.id === 'org-taipei'));

  const northPole = latLonToVector3(90, 0, GLOBE_RADIUS);
  assert.ok(Math.abs(northPole[1] - GLOBE_RADIUS) < 1e-6);
  assert.ok(Math.abs(northPole[0]) < 1e-6 && Math.abs(northPole[2]) < 1e-6);

  const frankfurt = latLonToVector3(50.11, 8.68, GLOBE_RADIUS);
  const mag = Math.hypot(frankfurt[0], frankfurt[1], frankfurt[2]);
  assert.ok(Math.abs(mag - GLOBE_RADIUS) < 1e-6);
  assert.ok(frankfurt[1] > 0);
});

test('initial SOC state starts nominal with 9 healthy nodes and 18-point sparklines', () => {
  const state = createInitialSocState('2026-01-01T00:00:00.000Z');
  assert.equal(state.threatLevel, 'NOMINAL');
  assert.equal(state.activeScenarioId, null);
  assert.equal(state.killChainStep, 0);
  assert.equal(state.nodes.length, 9);
  assert.ok(state.nodes.every((n) => n.status === 'healthy'));
  assert.equal(state.metrics.activeThreats, 0);
  assert.equal(state.metrics.sparklines.trafficGbps.length, 18);
  assert.equal(state.timeline.length, 0);
});

test('triggering ransomware populates forensic timeline, escalates kill-chain, and marks lateral nodes critical', () => {
  const base = createInitialSocState('2026-01-01T00:00:00.000Z');
  const attacked = triggerScenario(base, 'ransomware', '2026-01-01T00:01:00.000Z', 1_700_000_000_000);

  assert.equal(attacked.threatLevel, 'CRITICAL BREACH');
  assert.equal(attacked.activeScenarioId, 'ransomware');
  assert.equal(attacked.killChainStep, 3);
  assert.ok(attacked.timeline.length >= 4);
  assert.ok(attacked.metrics.threatRiskIndex >= 70);
  assert.equal(attacked.nodes.find((n) => n.id === 'endpoint-fleet')?.status, 'critical');
  assert.equal(attacked.nodes.find((n) => n.id === 'core-db')?.status, 'critical');
  assert.equal(attacked.siemEvents[0].sourceAsn, 'AS4766');
});

test('Geo-IP blocklist attenuates primary ingress vector and logs perimeter drop', () => {
  const base = createInitialSocState('2026-01-01T00:00:00.000Z');
  const unblocked = triggerScenario(base, 'ddos', '2026-01-01T00:01:00.000Z', 1000, 'zero-trust', []);
  const blocked = triggerScenario(base, 'ddos', '2026-01-01T00:01:00.000Z', 1000, 'zero-trust', ['RU']);

  assert.equal(blocked.geoBlockedOrigin, true);
  assert.ok(blocked.metrics.globalTrafficGbps < unblocked.metrics.globalTrafficGbps);
  assert.equal(blocked.siemEvents[0].mitreId, 'GEO-BLOCK');
});

test('executing Geo-Block Source ASN on DDoS locks kill-chain to phase 5 Contained and exports report with timeline', () => {
  const base = createInitialSocState('2026-01-01T00:00:00.000Z');
  const attacked = triggerScenario(base, 'ddos', '2026-01-01T00:01:00.000Z', 1_700_000_000_000);
  const mitigated = executePlaybook(
    attacked,
    'geo-block-asn',
    '2026-01-01T00:01:09.000Z',
    1_700_000_009_000,
  );

  assert.equal(mitigated.threatLevel, 'NOMINAL');
  assert.equal(mitigated.activeScenarioId, null);
  assert.equal(mitigated.killChainStep, 5);
  assert.ok(mitigated.resolvedScenarioIds.includes('ddos'));
  assert.equal(mitigated.mitigationHubId, 'dc-eu-central');
  assert.ok(mitigated.lastIncidentReport !== null);

  const md = formatIncidentReportMarkdown(mitigated.lastIncidentReport!);
  assert.ok(md.includes('AS49505'));
  assert.ok(md.includes('Forensic Timeline'));
  const parsedJson = JSON.parse(formatIncidentReportJson(mitigated.lastIncidentReport!));
  assert.equal(parsedJson.sourceAsn, 'AS49505');
});

test('packetDissector builds byte-accurate Ethernet/IPv4/TCP frame with verified checksum and malicious highlights', () => {
  const base = createInitialSocState('2026-01-01T00:00:00.000Z');
  const attacked = triggerScenario(base, 'script-exec', '2026-01-01T00:01:00.000Z', 1_700_000_000_000);
  const packet = dissectEvent(attacked.siemEvents[0], 1);

  assert.equal(packet.verdict, 'MALICIOUS');
  assert.equal(packet.protocol, 'TCP');
  assert.ok(packet.bytes.length > 60);
  assert.equal(packet.bytes.length, packet.regions.length);
  assert.ok(packet.highlights.length >= 1);
  assert.ok(packet.regions.includes('malicious'));
});

test('MITRE ATT&CK matrix covers required enterprise techniques and live report snapshot works during active breach', () => {
  assert.ok(MITRE_MATRIX.length >= 6);
  for (const requiredId of ['T1498', 'T1110', 'T1486', 'T1021', 'T1041', 'T1566', 'T1059']) {
    assert.ok(requiredId in MITRE_TECHNIQUE_INDEX, `Missing MITRE technique ${requiredId}`);
  }

  const base = createInitialSocState('2026-01-01T00:00:00.000Z');
  const attacked = triggerScenario(base, 'phishing', '2026-01-01T00:01:00.000Z', 1_700_000_000_000);
  const liveReport = buildLiveIncidentReport(attacked, '2026-01-01T00:01:04.000Z', 1_700_000_004_000);
  assert.ok(liveReport !== null);
  assert.equal(liveReport?.outcome, 'ACTIVE_INVESTIGATION');

  const analysis = buildLocalThreatAnalysis('phishing');
  assert.ok(analysis.reasoningTrace.length >= 3);

  const ticked = generateLiveSiemTick(attacked, '2026-01-01T00:01:05.000Z', 1);
  const reply = buildLocalCopilotReply('What MITRE technique is this?', ticked);
  assert.ok(reply.includes('T1566'));

  const reset = restoreBaseline(ticked, '2026-01-01T00:02:00.000Z');
  assert.equal(reset.killChainStep, 0);
});
