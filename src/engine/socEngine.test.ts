import test from 'node:test';
import assert from 'node:assert/strict';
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

test('initial SOC state starts nominal with 9 healthy nodes', () => {
  const state = createInitialSocState('2026-12-27T12:00:00.000Z');
  assert.equal(state.threatLevel, 'NOMINAL');
  assert.equal(state.nodes.length, 9);
  assert.equal(state.metrics.activeThreats, 0);
  assert.ok(state.metrics.systemIntegrity >= 95);
  assert.ok(state.siemEvents.length >= 3);
});

test('triggering ransomware escalates to CRITICAL BREACH and marks lateral nodes critical', () => {
  const initial = createInitialSocState('2026-12-27T12:00:00.000Z');
  const attacked = triggerScenario(initial, 'ransomware', '2026-12-27T12:01:00.000Z', 1700000000000);

  assert.equal(attacked.threatLevel, 'CRITICAL BREACH');
  assert.equal(attacked.activeScenarioId, 'ransomware');
  assert.equal(attacked.metrics.activeThreats, 3);
  assert.ok(attacked.metrics.packetsPerSec > initial.metrics.packetsPerSec);
  assert.ok(attacked.metrics.systemIntegrity < initial.metrics.systemIntegrity);

  const endpoint = attacked.nodes.find((n) => n.id === 'endpoint-fleet');
  const db = attacked.nodes.find((n) => n.id === 'core-db');
  assert.equal(endpoint?.status, 'critical');
  assert.equal(db?.status, 'critical');
  assert.ok(attacked.attackLinkIds.includes('lnk-end-app'));
  assert.ok(attacked.attackLinkIds.includes('lnk-app-db'));
});

test('executing containment playbook on ransomware shields topology and generates exportable report', () => {
  const initial = createInitialSocState('2026-12-27T12:00:00.000Z');
  const attacked = triggerScenario(initial, 'ransomware', '2026-12-27T12:01:00.000Z', 1700000000000);
  const mitigated = executePlaybook(attacked, 'isolate-host', '2026-12-27T12:01:12.000Z', 1700000012000);

  assert.equal(mitigated.threatLevel, 'NOMINAL');
  assert.equal(mitigated.activeScenarioId, null);
  assert.equal(mitigated.mitigatedScenarioId, 'ransomware');
  assert.equal(mitigated.attackLinkIds.length, 0);
  assert.equal(mitigated.mitigationEventNonce, 1);
  assert.ok(mitigated.lastIncidentReport !== null);
  assert.equal(mitigated.lastIncidentReport?.outcome, 'MITIGATED');
  assert.equal(mitigated.lastIncidentReport?.mttrSeconds, 12);

  const md = formatIncidentReportMarkdown(mitigated.lastIncidentReport!);
  assert.ok(md.includes('Ransomware Lateral Movement'));
  assert.ok(md.includes('T1486 / T1021'));

  const parsedJson = JSON.parse(formatIncidentReportJson(mitigated.lastIncidentReport!));
  assert.equal(parsedJson.outcome, 'MITIGATED');
});

test('dismissing real critical attack as false positive is blocked to protect network', () => {
  const initial = createInitialSocState('2026-12-27T12:00:00.000Z');
  const attacked = triggerScenario(initial, 'ddos', '2026-12-27T12:01:00.000Z', 1700000000000);
  const attemptedDismiss = executePlaybook(attacked, 'dismiss-false-positive', '2026-12-27T12:01:05.000Z', 1700000005000);

  assert.equal(attemptedDismiss.threatLevel, 'CRITICAL BREACH');
  assert.equal(attemptedDismiss.activeScenarioId, 'ddos');
  assert.ok(attemptedDismiss.siemEvents[0].message.includes('Override blocked'));
});

test('benign traffic spike sets ELEVATED state and cleanly resolves when dismissed as false positive', () => {
  const initial = createInitialSocState('2026-12-27T12:00:00.000Z');
  const spike = triggerScenario(initial, 'false-positive', '2026-12-27T12:02:00.000Z', 1700000000000);

  assert.equal(spike.threatLevel, 'ELEVATED');
  const edge = spike.nodes.find((n) => n.id === 'edge-api');
  assert.equal(edge?.status, 'warning');

  const dismissed = executePlaybook(spike, 'dismiss-false-positive', '2026-12-27T12:02:06.000Z', 1700000006000);
  assert.equal(dismissed.threatLevel, 'NOMINAL');
  assert.equal(dismissed.lastIncidentReport?.outcome, 'DISMISSED_FALSE_POSITIVE');
  assert.equal(dismissed.nodes.find((n) => n.id === 'edge-api')?.status, 'healthy');
});

test('restoreBaseline resets all nodes and clears active attacks', () => {
  const initial = createInitialSocState();
  const attacked = triggerScenario(initial, 'data-exfiltration');
  const restored = restoreBaseline(attacked);

  assert.equal(restored.threatLevel, 'NOMINAL');
  assert.equal(restored.activeScenarioId, null);
  assert.equal(restored.attackLinkIds.length, 0);
  assert.ok(restored.nodes.every((n) => n.status === 'healthy'));
});

test('live SIEM ticks and local fallback AI analysis produce domain-accurate responses', () => {
  const initial = createInitialSocState();
  const attacked = triggerScenario(initial, 'credential-stuffing');
  const ticked = generateLiveSiemTick(attacked, '2026-12-27T12:03:00.000Z', 2);

  assert.equal(ticked.siemEvents.length, attacked.siemEvents.length + 1);
  const analysis = buildLocalThreatAnalysis('credential-stuffing');
  assert.equal(analysis.recommendedPlaybook, 'revoke-iam');
  assert.ok(analysis.iocs.length >= 4);

  const reply = buildLocalCopilotReply('What are the IOCs?', attacked);
  assert.ok(reply.includes('194.26.135.212'));
});
