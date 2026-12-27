import test from 'node:test';
import assert from 'node:assert/strict';
import { GLOBE_RADIUS, latLonToVector3 } from '../data/geoData';
import {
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

test('latLonToVector3 maps cardinal geographic coordinates onto Three.js SphereGeometry UV alignment', () => {
  const northPole = latLonToVector3(90, 0, GLOBE_RADIUS);
  assert.ok(Math.abs(northPole[1] - GLOBE_RADIUS) < 1e-6);
  assert.ok(Math.abs(northPole[0]) < 1e-6 && Math.abs(northPole[2]) < 1e-6);

  const primeEquator = latLonToVector3(0, 0, GLOBE_RADIUS);
  assert.ok(Math.abs(primeEquator[0] - GLOBE_RADIUS) < 1e-6);
  assert.ok(Math.abs(primeEquator[1]) < 1e-6 && Math.abs(primeEquator[2]) < 1e-6);

  const frankfurt = latLonToVector3(50.11, 8.68, GLOBE_RADIUS);
  const mag = Math.hypot(frankfurt[0], frankfurt[1], frankfurt[2]);
  assert.ok(Math.abs(mag - GLOBE_RADIUS) < 1e-6);
  assert.ok(frankfurt[1] > 0); // Northern hemisphere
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
  assert.equal(state.metrics.sparklines.riskIndex.length, 18);
});

test('triggering ransomware escalates kill-chain, risk index, and marks lateral nodes critical', () => {
  const base = createInitialSocState('2026-01-01T00:00:00.000Z');
  const attacked = triggerScenario(base, 'ransomware', '2026-01-01T00:01:00.000Z', 1_700_000_000_000);

  assert.equal(attacked.threatLevel, 'CRITICAL BREACH');
  assert.equal(attacked.activeScenarioId, 'ransomware');
  assert.equal(attacked.killChainStep, 3);
  assert.ok(attacked.metrics.threatRiskIndex >= 70);
  assert.ok(attacked.metrics.globalTrafficGbps > base.metrics.globalTrafficGbps);
  assert.equal(attacked.nodes.find((n) => n.id === 'endpoint-fleet')?.status, 'critical');
  assert.equal(attacked.nodes.find((n) => n.id === 'core-db')?.status, 'critical');
  assert.equal(attacked.siemEvents[0].sourceAsn, 'AS4766');
});

test('executing Geo-Block Source ASN on DDoS locks kill-chain to phase 5 Contained and exports geo report', () => {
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
  assert.equal(mitigated.mitigationHubId, 'dc-eu-central');
  assert.equal(mitigated.mitigationEventNonce, 1);
  assert.ok(mitigated.lastIncidentReport !== null);
  assert.equal(mitigated.lastIncidentReport?.outcome, 'MITIGATED');
  assert.equal(mitigated.lastIncidentReport?.sourceAsn, 'AS49505');
  assert.equal(mitigated.lastIncidentReport?.targetDataCenter, 'EU-Central (Frankfurt)');

  const md = formatIncidentReportMarkdown(mitigated.lastIncidentReport!);
  assert.ok(md.includes('AS49505'));
  assert.ok(md.includes('EU-Central (Frankfurt)'));
  const parsedJson = JSON.parse(formatIncidentReportJson(mitigated.lastIncidentReport!));
  assert.equal(parsedJson.sourceAsn, 'AS49505');
});

test('dismissing real critical attack as false positive is blocked to protect network', () => {
  const base = createInitialSocState('2026-01-01T00:00:00.000Z');
  const attacked = triggerScenario(base, 'ddos', '2026-01-01T00:01:00.000Z', 1_700_000_000_000);
  const attempted = executePlaybook(
    attacked,
    'dismiss-false-positive',
    '2026-01-01T00:01:05.000Z',
    1_700_000_005_000,
  );

  assert.equal(attempted.threatLevel, 'CRITICAL BREACH');
  assert.equal(attempted.activeScenarioId, 'ddos');
  assert.ok(attempted.siemEvents[0].message.includes('Override blocked'));
});

test('benign traffic spike sets ELEVATED state and cleanly resolves when marked false positive', () => {
  const base = createInitialSocState('2026-01-01T00:00:00.000Z');
  const spike = triggerScenario(base, 'false-positive', '2026-01-01T00:01:00.000Z', 1_700_000_000_000);
  assert.equal(spike.threatLevel, 'ELEVATED');
  assert.equal(spike.killChainStep, 1);

  const dismissed = executePlaybook(
    spike,
    'dismiss-false-positive',
    '2026-01-01T00:01:06.000Z',
    1_700_000_006_000,
  );
  assert.equal(dismissed.threatLevel, 'NOMINAL');
  assert.equal(dismissed.killChainStep, 5);
  assert.equal(dismissed.lastIncidentReport?.outcome, 'DISMISSED_FALSE_POSITIVE');
});

test('restoreBaseline resets kill-chain, clears attacks, and defense posture modulates MTTD', () => {
  const base = createInitialSocState('2026-01-01T00:00:00.000Z');
  const standardAttack = triggerScenario(base, 'credential-stuffing', '2026-01-01T00:01:00.000Z', 1000, 'standard');
  const lockdownAttack = triggerScenario(base, 'credential-stuffing', '2026-01-01T00:01:00.000Z', 1000, 'lockdown');
  assert.ok(lockdownAttack.metrics.mttdSeconds < standardAttack.metrics.mttdSeconds);
  assert.ok(lockdownAttack.metrics.threatRiskIndex < standardAttack.metrics.threatRiskIndex);

  const reset = restoreBaseline(standardAttack, '2026-01-01T00:02:00.000Z');
  assert.equal(reset.threatLevel, 'NOMINAL');
  assert.equal(reset.killChainStep, 0);
  assert.equal(reset.activeScenarioId, null);
  assert.ok(reset.nodes.every((n) => n.status === 'healthy'));
});

test('live SIEM ticks advance kill-chain and local Copilot fallback cites geo-origin & ASN', () => {
  const base = createInitialSocState('2026-01-01T00:00:00.000Z');
  const attacked = triggerScenario(base, 'data-exfiltration', '2026-01-01T00:01:00.000Z', 1_700_000_000_000);
  const ticked = generateLiveSiemTick(attacked, '2026-01-01T00:01:03.000Z', 2);

  assert.equal(ticked.metrics.sparklines.trafficGbps.length, 18);
  const analysis = buildLocalThreatAnalysis('data-exfiltration');
  assert.ok(analysis.originLabel.includes('Beijing'));
  assert.ok(analysis.targetDataCenter.includes('Singapore'));

  const geoReply = buildLocalCopilotReply('Where is this attack coming from?', ticked);
  assert.ok(geoReply.includes('Beijing') && geoReply.includes('AS4134'));
});
