import { DATA_CENTERS, GEO_HUB_MAP } from '../data/geoData';
import { ATTACK_SCENARIOS, INITIAL_TOPOLOGY_NODES, PLAYBOOK_ACTIONS } from '../data/topology';
import type {
  AttackScenario,
  CopilotAnalysis,
  DefensePosture,
  IncidentReport,
  KillChainPhaseId,
  PlaybookId,
  ScenarioId,
  SiemEvent,
  SocState,
  TelemetryMetrics,
  TelemetrySparklines,
  TimelineEvent,
  TopologyNode,
} from '../types/soc';

const BASELINE_PACKETS_PER_SEC = 14820;
const BASELINE_TRAFFIC_GBPS = 12.4;
const BASELINE_BLOCKED_PER_MIN = 142;
const SPARKLINE_POINTS = 18;
const MAX_SIEM_EVENTS = 60;

export const KILL_CHAIN_PHASES: Array<{ id: KillChainPhaseId; label: string; step: number }> = [
  { id: 'recon', label: 'Reconnaissance', step: 1 },
  { id: 'initial-access', label: 'Initial Access', step: 2 },
  { id: 'execution-lateral', label: 'Lateral Movement', step: 3 },
  { id: 'exfiltration', label: 'Exfiltration', step: 4 },
  { id: 'contained', label: 'Contained', step: 5 },
];

export function phaseForStep(step: number): KillChainPhaseId {
  return KILL_CHAIN_PHASES[Math.max(0, Math.min(4, step - 1))].id;
}

let eventCounter = 1000;

function nextEventId(prefix = 'evt'): string {
  eventCounter += 1;
  return `${prefix}-${eventCounter}`;
}

export function formatUtcTime(isoString: string): string {
  const d = new Date(isoString);
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mm = String(d.getUTCMinutes()).padStart(2, '0');
  const ss = String(d.getUTCSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}Z`;
}

function cloneNodes(nodes: TopologyNode[]): TopologyNode[] {
  return nodes.map((n) => ({
    ...n,
    openPorts: [...n.openPorts],
    position: [...n.position] as [number, number, number],
  }));
}

function nodeName(id: string, short = false): string {
  const n = INITIAL_TOPOLOGY_NODES.find((x) => x.id === id);
  return n ? (short ? n.shortName : n.name) : id;
}

function pushSparkline(series: number[], nextVal: number): number[] {
  const trimmed = series.length >= SPARKLINE_POINTS ? series.slice(series.length - SPARKLINE_POINTS + 1) : [...series];
  trimmed.push(Number(nextVal.toFixed(1)));
  return trimmed;
}

function createInitialSparklines(): TelemetrySparklines {
  return {
    trafficGbps: [11.6, 12.1, 11.9, 12.4, 12.8, 12.2, 12.5, 11.8, 12.3, 12.6, 12.1, 12.9, 12.4, 12.0, 12.5, 12.7, 12.2, 12.4],
    riskIndex: [12, 14, 11, 13, 15, 12, 13, 11, 14, 12, 13, 15, 12, 11, 13, 14, 12, 13],
    blockedPerMin: [128, 134, 141, 136, 149, 138, 144, 132, 146, 151, 139, 143, 137, 145, 148, 140, 144, 142],
    mttdSeconds: [1.3, 1.2, 1.2, 1.1, 1.3, 1.2, 1.2, 1.1, 1.2, 1.3, 1.2, 1.1, 1.2, 1.2, 1.1, 1.2, 1.2, 1.2],
  };
}

export function getPostureModifiers(posture: DefensePosture): {
  riskDelta: number;
  mttdMultiplier: number;
  blockedMultiplier: number;
} {
  switch (posture) {
    case 'lockdown':
      return { riskDelta: -10, mttdMultiplier: 0.72, blockedMultiplier: 1.45 };
    case 'zero-trust':
      return { riskDelta: -5, mttdMultiplier: 0.86, blockedMultiplier: 1.2 };
    default:
      return { riskDelta: 0, mttdMultiplier: 1.0, blockedMultiplier: 1.0 };
  }
}

export function computeTelemetryMetrics(
  nodes: TopologyNode[],
  activeScenarioId: ScenarioId | null,
  jitterOffset = 0,
  prevSparklines?: TelemetrySparklines,
  posture: DefensePosture = 'zero-trust',
  geoBlockedOrigin = false,
): TelemetryMetrics {
  const scenario = activeScenarioId ? ATTACK_SCENARIOS[activeScenarioId] : null;
  const mods = getPostureModifiers(posture);
  const criticalCount = nodes.filter((n) => n.status === 'critical').length;
  const warningCount = nodes.filter((n) => n.status === 'warning').length;

  const avgHealth = nodes.reduce((acc, n) => acc + n.health, 0) / nodes.length;
  const rawIntegrity = scenario
    ? Math.max(42, Math.round(avgHealth - scenario.integrityPenalty * 0.35))
    : Math.round(avgHealth);
  const systemIntegrity = Math.max(0, Math.min(100, rawIntegrity));

  const multiplier = scenario ? scenario.packetMultiplier : 1;
  const packetsPerSec = Math.max(1200, Math.round(BASELINE_PACKETS_PER_SEC * multiplier + jitterOffset));

  const gbpsJitter = (jitterOffset / 700) * 1.1;
  const spike = scenario ? scenario.trafficSpikeGbps * (geoBlockedOrigin ? 0.55 : 1) : 0;
  const globalTrafficGbps = Number(Math.max(4.5, BASELINE_TRAFFIC_GBPS + spike + gbpsJitter).toFixed(1));

  const baseRisk = scenario ? scenario.riskIndexSpike : 14;
  const riskJitter = Math.round((jitterOffset / 700) * 3);
  const threatRiskIndex = Math.max(
    4,
    Math.min(100, baseRisk + mods.riskDelta + riskJitter - (geoBlockedOrigin && scenario ? 8 : 0)),
  );

  const blockedBase = scenario
    ? scenario.isFalsePositive
      ? 195
      : Math.round(BASELINE_BLOCKED_PER_MIN * (2.6 + scenario.packetMultiplier * 0.7))
    : BASELINE_BLOCKED_PER_MIN;
  const blockedPerMin = Math.max(
    20,
    Math.round(
      blockedBase * mods.blockedMultiplier * (geoBlockedOrigin ? 1.3 : 1) + Math.round(jitterOffset * 0.04),
    ),
  );

  const activeThreats = scenario
    ? scenario.isFalsePositive
      ? Math.max(1, warningCount)
      : Math.max(1, criticalCount)
    : 0;

  const mttdSeconds = Number(
    Math.max(0.5, (scenario ? scenario.mttdSeconds : 1.2) * mods.mttdMultiplier).toFixed(1),
  );

  const baseSpark = prevSparklines ?? createInitialSparklines();
  const sparklines: TelemetrySparklines = prevSparklines
    ? {
        trafficGbps: pushSparkline(baseSpark.trafficGbps, globalTrafficGbps),
        riskIndex: pushSparkline(baseSpark.riskIndex, threatRiskIndex),
        blockedPerMin: pushSparkline(baseSpark.blockedPerMin, blockedPerMin),
        mttdSeconds: pushSparkline(baseSpark.mttdSeconds, mttdSeconds),
      }
    : baseSpark;

  return {
    packetsPerSec,
    globalTrafficGbps,
    threatRiskIndex,
    blockedPerMin,
    activeThreats,
    systemIntegrity,
    mttdSeconds,
    sparklines,
  };
}

export function createInitialSocState(nowIso = new Date().toISOString()): SocState {
  const nodes = cloneNodes(INITIAL_TOPOLOGY_NODES);
  const ts = formatUtcTime(nowIso);
  const initialEvents: SiemEvent[] = [
    {
      id: nextEventId(),
      timestamp: ts,
      sourceIp: '203.0.113.10',
      sourceCity: 'Ashburn, Virginia',
      sourceCountryCode: 'US',
      sourceAsn: 'AS14618',
      sourceHubId: 'dc-us-east',
      targetHubId: 'dc-us-east',
      targetHubName: 'US-East (Virginia)',
      targetNodeId: 'sentinel-core',
      targetNodeName: 'Sentinel Core',
      severity: 'INFO',
      cvss: 0.0,
      mitreId: 'BASELINE',
      message: `Global zero-trust behavioral mesh synchronized across ${DATA_CENTERS.length} Data Centers & 9 internal zones`,
    },
    {
      id: nextEventId(),
      timestamp: ts,
      sourceIp: '198.51.100.24',
      sourceCity: 'Frankfurt',
      sourceCountryCode: 'DE',
      sourceAsn: 'AS24940',
      sourceHubId: 'dc-eu-central',
      targetHubId: 'dc-eu-central',
      targetHubName: 'EU-Central (Frankfurt)',
      targetNodeId: 'waf-balancer',
      targetNodeName: 'WAF / LB',
      severity: 'INFO',
      cvss: 0.0,
      mitreId: 'TLS-AUDIT',
      message: 'mTLS certificate chain & BGP RPKI signatures verified across EMEA edge ingress',
    },
    {
      id: nextEventId(),
      timestamp: ts,
      sourceIp: '10.10.99.5',
      sourceCity: 'Singapore',
      sourceCountryCode: 'SG',
      sourceAsn: 'AS13335',
      sourceHubId: 'dc-ap-southeast',
      targetHubId: 'dc-ap-southeast',
      targetHubName: 'AP-Southeast (Singapore)',
      targetNodeId: 'core-db',
      targetNodeName: 'Core DB',
      severity: 'INFO',
      cvss: 0.0,
      mitreId: 'DLP-OK',
      message: 'AES-256-GCM vault integrity check passed (0 unauthorized outbound egress sockets)',
    },
  ];

  return {
    threatLevel: 'NOMINAL',
    activeScenarioId: null,
    mitigatedScenarioId: null,
    resolvedScenarioIds: [],
    attackStartedAtMs: null,
    killChainStep: 0,
    mitigationEventNonce: 0,
    mitigationTargetIds: [],
    mitigationHubId: null,
    nodes,
    attackLinkIds: [],
    severedLinkIds: [],
    siemEvents: initialEvents,
    metrics: computeTelemetryMetrics(nodes, null, 0),
    timeline: [],
    timelineScenarioId: null,
    geoBlockedOrigin: false,
    lastIncidentReport: null,
  };
}

/** Builds the retro-hunted + detection forensic timeline for a freshly detected scenario. */
function buildDetectionTimeline(scenario: AttackScenario, mttd: number, geoBlocked: boolean): TimelineEvent[] {
  const targetHub = GEO_HUB_MAP[scenario.targetHubId];
  const events: TimelineEvent[] = [];
  const stage = scenario.killChainStage;

  if (!scenario.isFalsePositive) {
    if (stage >= 1) {
      events.push({
        id: nextEventId('tl'),
        offsetSec: -stage * 41,
        phase: 'recon',
        kind: 'recon',
        title: `Reconnaissance from ${scenario.sourceCity}`,
        detail: `${scenario.attackerIp} (${scenario.sourceAsn}) enumerated ${targetHub?.name ?? scenario.targetHubId} edge services on TCP/${scenario.targetPort}.`,
        hubId: scenario.originHubId,
      });
    }
    if (stage >= 2) {
      events.push({
        id: nextEventId('tl'),
        offsetSec: -(stage - 1) * 23,
        phase: 'initial-access',
        kind: 'hop',
        title: `Initial access · ${nodeName(scenario.entryNodeId, true)}`,
        detail: scenario.siemTemplates[0]?.message ?? scenario.summary,
        nodeId: scenario.entryNodeId,
        hubId: scenario.targetHubId,
      });
    }
    if (stage >= 3) {
      events.push({
        id: nextEventId('tl'),
        offsetSec: -(stage - 2) * 11,
        phase: 'execution-lateral',
        kind: 'hop',
        title: `Lateral hop → ${nodeName(scenario.affectedNodeIds[1] ?? scenario.entryNodeId, true)}`,
        detail: scenario.siemTemplates[1]?.message ?? scenario.summary,
        nodeId: scenario.affectedNodeIds[1],
      });
    }
    if (stage >= 4) {
      events.push({
        id: nextEventId('tl'),
        offsetSec: -4,
        phase: 'exfiltration',
        kind: 'escalate',
        title: 'Egress channel established',
        detail: scenario.siemTemplates[2]?.message ?? scenario.summary,
        nodeId: scenario.affectedNodeIds[2],
      });
    }
  }

  events.push({
    id: nextEventId('tl'),
    offsetSec: 0,
    phase: phaseForStep(stage),
    kind: 'detect',
    title: scenario.isFalsePositive ? 'Anomaly flagged for triage' : `Detection · ${scenario.mitreId}`,
    detail: `SentinelCore behavioral mesh raised ${scenario.severity.toUpperCase()} (CVSS ${scenario.cvss.toFixed(1)}) — MTTD ${mttd.toFixed(1)}s.`,
    nodeId: scenario.entryNodeId,
    hubId: scenario.targetHubId,
  });

  if (geoBlocked) {
    events.push({
      id: nextEventId('tl'),
      offsetSec: 0.4,
      phase: phaseForStep(stage),
      kind: 'block',
      title: `Geo-IP perimeter drop · ${scenario.sourceCountryCode}`,
      detail: `Primary vector ${scenario.attackerIp} rejected by Geo-IP blocklist; secondary relays still active.`,
      hubId: scenario.originHubId,
    });
  }

  events.push({
    id: nextEventId('tl'),
    offsetSec: 1.2,
    phase: phaseForStep(stage),
    kind: 'ioc',
    title: `IOC extraction · ${scenario.iocs.length} indicators`,
    detail: scenario.iocs.map((i) => i.value).slice(0, 3).join(' · '),
    hubId: scenario.originHubId,
  });

  return events;
}

export function triggerScenario(
  state: SocState,
  scenarioId: ScenarioId,
  nowIso = new Date().toISOString(),
  nowMs = Date.now(),
  posture: DefensePosture = 'zero-trust',
  blockedCountries: string[] = [],
): SocState {
  const scenario = ATTACK_SCENARIOS[scenarioId];
  const affectedSet = new Set(scenario.affectedNodeIds);
  const targetHub = GEO_HUB_MAP[scenario.targetHubId];
  const geoBlocked = !scenario.isFalsePositive && blockedCountries.includes(scenario.sourceCountryCode);

  const updatedNodes = cloneNodes(INITIAL_TOPOLOGY_NODES).map((node) => {
    if (!affectedSet.has(node.id)) {
      return node;
    }
    const isEntry = node.id === scenario.entryNodeId;
    if (scenario.isFalsePositive) {
      return {
        ...node,
        status: 'warning' as const,
        health: isEntry ? 88 : 92,
        trafficLoad: Math.min(96, node.trafficLoad + (isEntry ? 38 : 26)),
        cpu: Math.min(92, node.cpu + 28),
        memory: Math.min(86, node.memory + 14),
        activeConnections: Math.round(node.activeConnections * 2.1),
      };
    }

    return {
      ...node,
      status: 'critical' as const,
      health: isEntry ? 41 : 58,
      trafficLoad: Math.min(99, node.trafficLoad + (isEntry ? 49 : 36)),
      cpu: Math.min(98, node.cpu + (isEntry ? 44 : 31)),
      memory: Math.min(95, node.memory + 24),
      activeConnections: Math.round(node.activeConnections * scenario.packetMultiplier),
    };
  });

  const ts = formatUtcTime(nowIso);
  const newLogs: SiemEvent[] = scenario.siemTemplates.map((tpl, idx) => {
    const targetId = scenario.affectedNodeIds[idx % scenario.affectedNodeIds.length];
    const targetNode = updatedNodes.find((n) => n.id === targetId);
    return {
      id: nextEventId(),
      timestamp: ts,
      sourceIp: tpl.sourceIp,
      sourceCity: tpl.sourceCity,
      sourceCountryCode: tpl.sourceCountryCode,
      sourceAsn: tpl.sourceAsn,
      sourceHubId: tpl.sourceHubId,
      targetHubId: scenario.targetHubId,
      targetHubName: targetHub?.name ?? scenario.targetHubId,
      targetNodeId: targetId,
      targetNodeName: targetNode?.shortName ?? targetId,
      severity: tpl.severity,
      cvss: tpl.cvss,
      mitreId: tpl.mitreId,
      message: tpl.message,
      scenarioId,
    };
  });

  if (geoBlocked) {
    newLogs.unshift({
      id: nextEventId(),
      timestamp: ts,
      sourceIp: scenario.attackerIp,
      sourceCity: scenario.sourceCity,
      sourceCountryCode: scenario.sourceCountryCode,
      sourceAsn: scenario.sourceAsn,
      sourceHubId: scenario.originHubId,
      targetHubId: scenario.targetHubId,
      targetHubName: targetHub?.name ?? scenario.targetHubId,
      targetNodeId: 'pub-gateway',
      targetNodeName: 'Internet GW',
      severity: 'WARN',
      cvss: scenario.cvss,
      mitreId: 'GEO-BLOCK',
      message: `Geo-IP policy dropped primary vector from ${scenario.sourceCountryCode} (${scenario.sourceAsn}) — secondary relays rerouting`,
      scenarioId,
    });
  }

  const siemEvents = [...newLogs, ...state.siemEvents].slice(0, MAX_SIEM_EVENTS);
  const metrics = computeTelemetryMetrics(updatedNodes, scenarioId, 0, state.metrics.sparklines, posture, geoBlocked);

  return {
    ...state,
    threatLevel: scenario.isFalsePositive ? 'ELEVATED' : 'CRITICAL BREACH',
    activeScenarioId: scenarioId,
    mitigatedScenarioId: null,
    attackStartedAtMs: nowMs,
    killChainStep: scenario.killChainStage,
    mitigationHubId: null,
    nodes: updatedNodes,
    attackLinkIds: [...scenario.attackLinkIds],
    severedLinkIds: [],
    siemEvents,
    metrics,
    timeline: buildDetectionTimeline(scenario, metrics.mttdSeconds, geoBlocked),
    timelineScenarioId: scenarioId,
    geoBlockedOrigin: geoBlocked,
  };
}

export function executePlaybook(
  state: SocState,
  playbookId: PlaybookId,
  nowIso = new Date().toISOString(),
  nowMs = Date.now(),
  posture: DefensePosture = 'zero-trust',
): SocState {
  if (!state.activeScenarioId) {
    return state;
  }

  const scenario = ATTACK_SCENARIOS[state.activeScenarioId];
  const playbook = PLAYBOOK_ACTIONS.find((p) => p.id === playbookId);
  const affectedSet = new Set(scenario.affectedNodeIds);
  const targetHub = GEO_HUB_MAP[scenario.targetHubId];

  const isFalsePositiveDismissed = scenario.isFalsePositive && playbookId === 'dismiss-false-positive';
  const isIncorrectBlockOnBenign = scenario.isFalsePositive && playbookId !== 'dismiss-false-positive';
  const isWrongDismissOnRealThreat = !scenario.isFalsePositive && playbookId === 'dismiss-false-positive';
  const elapsedSecPrecise = state.attackStartedAtMs ? Math.max(0, (nowMs - state.attackStartedAtMs) / 1000) : 6;

  // Block false-positive dismissal on verified malicious threats
  if (isWrongDismissOnRealThreat) {
    const warningLog: SiemEvent = {
      id: nextEventId(),
      timestamp: formatUtcTime(nowIso),
      sourceIp: scenario.attackerIp,
      sourceCity: scenario.sourceCity,
      sourceCountryCode: scenario.sourceCountryCode,
      sourceAsn: scenario.sourceAsn,
      sourceHubId: scenario.originHubId,
      targetHubId: scenario.targetHubId,
      targetHubName: targetHub?.name ?? scenario.targetHubId,
      targetNodeId: scenario.entryNodeId,
      targetNodeName: 'Sentinel Core',
      severity: 'CRITICAL',
      cvss: scenario.cvss,
      mitreId: scenario.mitreId,
      message: `Override blocked: verified malicious IOCs from ${scenario.sourceAsn} remain active. Execute containment playbook instead.`,
      scenarioId: scenario.id,
    };
    return {
      ...state,
      siemEvents: [warningLog, ...state.siemEvents].slice(0, MAX_SIEM_EVENTS),
      timeline: [
        ...state.timeline,
        {
          id: nextEventId('tl'),
          offsetSec: Number(elapsedSecPrecise.toFixed(1)),
          phase: phaseForStep(state.killChainStep),
          kind: 'escalate',
          title: 'Dismissal override rejected',
          detail: 'Analyst attempted false-positive dismissal on verified malicious IOCs — policy engine blocked it.',
        },
      ],
    };
  }

  const updatedNodes = state.nodes.map((node) => {
    const baseline = INITIAL_TOPOLOGY_NODES.find((b) => b.id === node.id) ?? node;
    if (!affectedSet.has(node.id)) {
      return { ...baseline, openPorts: [...baseline.openPorts], position: [...baseline.position] as [number, number, number] };
    }

    if (isFalsePositiveDismissed) {
      return {
        ...baseline,
        status: 'healthy' as const,
        health: 99,
        trafficLoad: Math.min(72, baseline.trafficLoad + 12),
      };
    }

    if (playbookId === 'isolate-host') {
      return {
        ...baseline,
        status: node.id === scenario.entryNodeId ? ('isolated' as const) : ('shielded' as const),
        health: 96,
        trafficLoad: Math.max(12, Math.round(baseline.trafficLoad * 0.45)),
      };
    }

    return {
      ...baseline,
      status: 'shielded' as const,
      health: 98,
      trafficLoad: baseline.trafficLoad,
    };
  });

  const outcome: IncidentReport['outcome'] = isFalsePositiveDismissed
    ? 'DISMISSED_FALSE_POSITIVE'
    : isIncorrectBlockOnBenign
      ? 'INCORRECT_CONTAINMENT'
      : 'MITIGATED';

  const analystAssessment = isFalsePositiveDismissed
    ? `Correct analyst decision: signed CDN traffic surge from ${scenario.sourceCity} (${scenario.sourceAsn}) whitelisted without interrupting production.`
    : isIncorrectBlockOnBenign
      ? `Caution: ${playbook?.label ?? playbookId} was applied to a benign surge from ${scenario.sourceAsn}. Production traffic briefly throttled.`
      : `Containment succeeded via ${playbook?.label ?? playbookId}. Blocked ${scenario.sourceAsn} (${scenario.sourceCity}) and shielded ${targetHub?.name ?? 'target hub'} across ${scenario.attackLinkIds.length} internal vectors.`;

  const mitigationLog: SiemEvent = {
    id: nextEventId(),
    timestamp: formatUtcTime(nowIso),
    sourceIp: scenario.attackerIp,
    sourceCity: scenario.sourceCity,
    sourceCountryCode: scenario.sourceCountryCode,
    sourceAsn: scenario.sourceAsn,
    sourceHubId: scenario.originHubId,
    targetHubId: scenario.targetHubId,
    targetHubName: targetHub?.name ?? scenario.targetHubId,
    targetNodeId: scenario.entryNodeId,
    targetNodeName: updatedNodes.find((n) => n.id === scenario.entryNodeId)?.shortName ?? 'Sentinel Core',
    severity: isIncorrectBlockOnBenign ? 'WARN' : 'INFO',
    cvss: 0.0,
    mitreId: isFalsePositiveDismissed ? 'FP-DISMISSED' : 'SOAR-CONTAINED',
    message: `${playbook?.label ?? playbookId} executed — ${analystAssessment}`,
  };

  const siemEvents = [mitigationLog, ...state.siemEvents].slice(0, MAX_SIEM_EVENTS);
  const elapsedSec = state.attackStartedAtMs ? Math.max(2, Math.round((nowMs - state.attackStartedAtMs) / 1000)) : 6;

  const containEvent: TimelineEvent = {
    id: nextEventId('tl'),
    offsetSec: Number(Math.max(elapsedSecPrecise, 1.6).toFixed(1)),
    phase: 'contained',
    kind: 'contain',
    title: isFalsePositiveDismissed ? 'Dismissed as false positive' : `Contained · ${playbook?.label ?? playbookId}`,
    detail: analystAssessment,
    nodeId: scenario.entryNodeId,
    hubId: scenario.targetHubId,
  };
  const timeline = [...state.timeline, containEvent];

  const report: IncidentReport = {
    incidentId: `INC-${String(nowMs).slice(-6)}`,
    generatedAt: nowIso,
    scenarioName: scenario.name,
    mitreId: scenario.mitreId,
    cvss: scenario.cvss,
    severity: scenario.severity,
    originLocation: `${scenario.sourceCountryCode} · ${scenario.sourceCity}`,
    sourceAsn: scenario.sourceAsn,
    targetDataCenter: targetHub?.name ?? scenario.targetHubId,
    actionTaken: playbook?.label ?? playbookId,
    outcome,
    analystAssessment,
    affectedNodes: scenario.affectedNodeIds.map((id) => nodeName(id)),
    iocs: [...scenario.iocs],
    mttdSeconds: scenario.mttdSeconds,
    mttrSeconds: elapsedSec,
    executiveAnalysis: scenario.executiveAnalysis,
    recentLogs: siemEvents.slice(0, 8),
    timeline,
  };

  return {
    ...state,
    threatLevel: 'NOMINAL',
    activeScenarioId: null,
    mitigatedScenarioId: scenario.id,
    resolvedScenarioIds: state.resolvedScenarioIds.includes(scenario.id)
      ? state.resolvedScenarioIds
      : [...state.resolvedScenarioIds, scenario.id],
    attackStartedAtMs: null,
    killChainStep: 5,
    mitigationEventNonce: state.mitigationEventNonce + 1,
    mitigationTargetIds: [...scenario.affectedNodeIds],
    mitigationHubId: scenario.targetHubId,
    nodes: updatedNodes,
    attackLinkIds: [],
    severedLinkIds: [...scenario.attackLinkIds],
    siemEvents,
    metrics: computeTelemetryMetrics(updatedNodes, null, 0, state.metrics.sparklines, posture),
    timeline,
    geoBlockedOrigin: false,
    lastIncidentReport: report,
  };
}

export function restoreBaseline(
  state: SocState,
  nowIso = new Date().toISOString(),
  posture: DefensePosture = 'zero-trust',
): SocState {
  const nodes = cloneNodes(INITIAL_TOPOLOGY_NODES);
  const resetLog: SiemEvent = {
    id: nextEventId(),
    timestamp: formatUtcTime(nowIso),
    sourceIp: '10.0.0.1',
    sourceCity: 'Global Mesh',
    sourceCountryCode: 'US',
    sourceAsn: 'AS14618',
    sourceHubId: 'dc-us-east',
    targetHubId: 'dc-us-east',
    targetHubName: 'All Data Centers',
    targetNodeId: 'sentinel-core',
    targetNodeName: 'Sentinel Core',
    severity: 'INFO',
    cvss: 0.0,
    mitreId: 'BASELINE',
    message: 'Global Data Centers and internal topology restored to nominal zero-trust baseline',
  };

  return {
    ...state,
    threatLevel: 'NOMINAL',
    activeScenarioId: null,
    mitigatedScenarioId: null,
    attackStartedAtMs: null,
    killChainStep: 0,
    mitigationTargetIds: [],
    mitigationHubId: null,
    nodes,
    attackLinkIds: [],
    severedLinkIds: [],
    siemEvents: [resetLog, ...state.siemEvents].slice(0, MAX_SIEM_EVENTS),
    metrics: computeTelemetryMetrics(nodes, null, 0, state.metrics.sparklines, posture),
    timeline: [],
    timelineScenarioId: null,
    geoBlockedOrigin: false,
  };
}

const AMBIENT_LOG_ROTATION = [
  { nodeId: 'waf-balancer', ip: '185.44.78.22', city: 'London', cc: 'GB', asn: 'AS5089', srcHub: 'org-london', tgtHub: 'dc-eu-central', mitre: 'TLS-1.3', msg: 'mTLS handshake verified on EU-Central edge · 0 anomalous HTTP/3 frames dropped' },
  { nodeId: 'iam-vault', ip: '211.234.119.65', city: 'Seoul', cc: 'KR', asn: 'AS4766', srcHub: 'org-seoul', tgtHub: 'dc-ap-northeast', mitre: 'IAM-OK', msg: 'HSM key rotation heartbeat confirmed in AP-Northeast · 318 active SSO sessions valid' },
  { nodeId: 'edge-api', ip: '142.112.54.201', city: 'Toronto', cc: 'CA', asn: 'AS577', srcHub: 'org-toronto', tgtHub: 'dc-us-west', mitre: 'API-OK', msg: 'US-West Edge API schema validation passed · 2,140 req/s within adaptive baseline' },
  { nodeId: 'k8s-workers', ip: '203.2.218.54', city: 'Sydney', cc: 'AU', asn: 'AS1221', srcHub: 'org-sydney', tgtHub: 'dc-ap-southeast', mitre: 'EBPF-OK', msg: 'Kernel eBPF syscall sensor scan clean across 64 production pods in Singapore' },
  { nodeId: 'core-db', ip: '177.71.142.89', city: 'São Paulo', cc: 'BR', asn: 'AS28573', srcHub: 'org-sao-paulo', tgtHub: 'dc-us-east', mitre: 'AES-GCM', msg: 'Encrypted WAL replication synced across US-East · zero anomalous egress queries' },
  { nodeId: 'pub-gateway', ip: '94.200.143.17', city: 'Dubai', cc: 'AE', asn: 'AS5384', srcHub: 'org-dubai', tgtHub: 'dc-ap-south', mitre: 'BGP-OK', msg: 'BGP RPKI route-origin validation passed for 1,204 prefixes at AP-South edge' },
  { nodeId: 'endpoint-fleet', ip: '196.25.188.34', city: 'Johannesburg', cc: 'ZA', asn: 'AS37457', srcHub: 'org-johannesburg', tgtHub: 'dc-ap-south', mitre: 'EDR-OK', msg: 'Fleet posture telemetry nominal in AP-South · 528 managed endpoints compliant' },
  { nodeId: 'app-cluster', ip: '61.219.36.144', city: 'Taipei', cc: 'TW', asn: 'AS3462', srcHub: 'org-taipei', tgtHub: 'dc-ap-northeast', mitre: 'MESH-OK', msg: 'Service-mesh mTLS SVID rotation complete in AP-Northeast · 0 policy denials' },
];

export function generateLiveSiemTick(
  state: SocState,
  nowIso = new Date().toISOString(),
  tickIndex = 0,
  posture: DefensePosture = 'zero-trust',
): SocState {
  const scenario = state.activeScenarioId ? ATTACK_SCENARIOS[state.activeScenarioId] : null;
  let newEvent: SiemEvent;
  let nextKillChainStep = state.killChainStep;
  let timeline = state.timeline;

  if (scenario) {
    const tpl = scenario.siemTemplates[tickIndex % scenario.siemTemplates.length];
    const targetId = scenario.affectedNodeIds[tickIndex % scenario.affectedNodeIds.length];
    const targetNode = state.nodes.find((n) => n.id === targetId);
    const targetHub = GEO_HUB_MAP[scenario.targetHubId];
    newEvent = {
      id: nextEventId(),
      timestamp: formatUtcTime(nowIso),
      sourceIp: tpl.sourceIp,
      sourceCity: tpl.sourceCity,
      sourceCountryCode: tpl.sourceCountryCode,
      sourceAsn: tpl.sourceAsn,
      sourceHubId: tpl.sourceHubId,
      targetHubId: scenario.targetHubId,
      targetHubName: targetHub?.name ?? scenario.targetHubId,
      targetNodeId: targetId,
      targetNodeName: targetNode?.shortName ?? targetId,
      severity: tpl.severity,
      cvss: tpl.cvss,
      mitreId: tpl.mitreId,
      message: tpl.message,
      scenarioId: scenario.id,
    };

    // Advance cyber kill-chain dynamically while an unmitigated real threat persists
    if (!scenario.isFalsePositive && nextKillChainStep > 0 && nextKillChainStep < 4) {
      nextKillChainStep = Math.min(4, nextKillChainStep + 1);
      const offset = state.attackStartedAtMs
        ? Math.max(0.5, (Date.parse(nowIso) - state.attackStartedAtMs) / 1000)
        : tickIndex * 2.6;
      const hopNode = scenario.affectedNodeIds[Math.min(scenario.affectedNodeIds.length - 1, nextKillChainStep - 2)] ?? targetId;
      timeline = [
        ...state.timeline,
        {
          id: nextEventId('tl'),
          offsetSec: Number(offset.toFixed(1)),
          phase: phaseForStep(nextKillChainStep),
          kind: nextKillChainStep >= 4 ? 'escalate' : 'hop',
          title:
            nextKillChainStep >= 4
              ? `Escalation · ${KILL_CHAIN_PHASES[3].label}`
              : `Lateral hop → ${nodeName(hopNode, true)}`,
          detail: tpl.message,
          nodeId: hopNode,
        },
      ];
    }
  } else {
    const ambient = AMBIENT_LOG_ROTATION[tickIndex % AMBIENT_LOG_ROTATION.length];
    const targetNode = state.nodes.find((n) => n.id === ambient.nodeId);
    const targetHub = GEO_HUB_MAP[ambient.tgtHub];
    newEvent = {
      id: nextEventId(),
      timestamp: formatUtcTime(nowIso),
      sourceIp: ambient.ip,
      sourceCity: ambient.city,
      sourceCountryCode: ambient.cc,
      sourceAsn: ambient.asn,
      sourceHubId: ambient.srcHub,
      targetHubId: ambient.tgtHub,
      targetHubName: targetHub?.name ?? ambient.tgtHub,
      targetNodeId: ambient.nodeId,
      targetNodeName: targetNode?.shortName ?? ambient.nodeId,
      severity: 'INFO',
      cvss: 0.0,
      mitreId: ambient.mitre,
      message: ambient.msg,
    };
  }

  const jitter = ((tickIndex * 7919) % 1400) - 700;
  return {
    ...state,
    killChainStep: nextKillChainStep,
    siemEvents: [newEvent, ...state.siemEvents].slice(0, MAX_SIEM_EVENTS),
    timeline,
    metrics: computeTelemetryMetrics(
      state.nodes,
      state.activeScenarioId,
      jitter,
      state.metrics.sparklines,
      posture,
      state.geoBlockedOrigin,
    ),
  };
}

export function buildReasoningTrace(scenario: AttackScenario): string[] {
  const targetHub = GEO_HUB_MAP[scenario.targetHubId];
  return [
    `Correlated ${scenario.siemTemplates.length} SIEM signals across ${scenario.affectedNodeIds.length} assets in ${targetHub?.shortName ?? scenario.targetHubId}`,
    `ASN reputation: ${scenario.sourceAsn} · ${scenario.isFalsePositive ? 'signed CDN, low risk' : 'known malicious infrastructure'}`,
    `Mapped behaviour → MITRE ${scenario.techniqueIds.length ? scenario.techniqueIds.join(', ') : 'none (benign)'}`,
    `Ranked 5 SOAR playbooks · top: ${PLAYBOOK_ACTIONS.find((p) => p.id === scenario.recommendedPlaybook)?.label ?? scenario.recommendedPlaybook}`,
  ];
}

export function buildLocalThreatAnalysis(scenarioId: ScenarioId): CopilotAnalysis {
  const scenario = ATTACK_SCENARIOS[scenarioId];
  const targetHub = GEO_HUB_MAP[scenario.targetHubId];
  const nodeNames = scenario.affectedNodeIds.map((id) => nodeName(id)).join(' -> ');

  return {
    headline: `${scenario.name} (${scenario.mitreId})`,
    executiveSummary: scenario.executiveAnalysis,
    attackPathNarrative: `Geo Vector: ${scenario.sourceCountryCode} · ${scenario.sourceCity} (${scenario.sourceAsn}) -> ${targetHub?.name ?? scenario.targetHubId} -> ${nodeNames}. ${scenario.remediationNotes}`,
    confidence: scenario.isFalsePositive ? 94 : 98,
    engine: 'sentinel-local-engine',
    originLabel: `${scenario.sourceCountryCode} · ${scenario.sourceCity} (${scenario.sourceAsn})`,
    targetDataCenter: targetHub?.name ?? scenario.targetHubId,
    iocs: [...scenario.iocs],
    recommendedPlaybook: scenario.recommendedPlaybook,
    reasoningTrace: buildReasoningTrace(scenario),
  };
}

export function buildLocalCopilotReply(question: string, state: SocState): string {
  const q = question.toLowerCase();
  const scenario = state.activeScenarioId ? ATTACK_SCENARIOS[state.activeScenarioId] : null;

  if (scenario) {
    const targetHub = GEO_HUB_MAP[scenario.targetHubId];
    const affectedNames = scenario.affectedNodeIds.map((id) => nodeName(id)).join(', ');
    const recommendedLabel =
      PLAYBOOK_ACTIONS.find((p) => p.id === scenario.recommendedPlaybook)?.label ?? scenario.recommendedPlaybook;

    if (q.includes('ioc') || q.includes('ip') || q.includes('hash') || q.includes('port') || q.includes('asn') || q.includes('cve')) {
      const iocSummary = scenario.iocs.map((i) => `${i.label}: ${i.value}`).join(' | ');
      return `Extracted IOCs for ${scenario.name} (${scenario.mitreId}): ${iocSummary}.`;
    }

    if (q.includes('where') || q.includes('geo') || q.includes('origin') || q.includes('city') || q.includes('country')) {
      return `Primary threat vector originates from ${scenario.sourceCity}, ${scenario.sourceCountryCode} (${scenario.sourceAsn}, IP ${scenario.attackerIp}) targeting ${targetHub?.name ?? scenario.targetHubId}.`;
    }

    if (q.includes('path') || q.includes('lateral') || q.includes('node') || q.includes('impact')) {
      return `Attack from ${scenario.sourceCity} (${scenario.sourceAsn}) entered ${targetHub?.name ?? scenario.targetHubId} at ${nodeName(scenario.entryNodeId)} and spans [${affectedNames}]. Global traffic is ${state.metrics.globalTrafficGbps} Gbps with Risk Index ${state.metrics.threatRiskIndex}/100.`;
    }

    if (q.includes('mitre') || q.includes('technique') || q.includes('tactic')) {
      return `${scenario.name} maps to MITRE ATT&CK ${scenario.techniqueIds.join(', ') || 'N/A'} (${scenario.mitreTactic}). Open the MITRE Matrix (M) to inspect coverage and detection logic.`;
    }

    if (q.includes('mitigat') || q.includes('fix') || q.includes('playbook') || q.includes('what should') || q.includes('contain')) {
      return `Recommended playbook: "${recommendedLabel}". ${scenario.remediationNotes}`;
    }

    return `${scenario.name} (${scenario.mitreId}, CVSS ${scenario.cvss.toFixed(1)}) from ${scenario.sourceCity} (${scenario.sourceAsn}) is targeting ${targetHub?.name ?? scenario.targetHubId}. ${scenario.remediationNotes} Recommended action: ${recommendedLabel}.`;
  }

  if (state.lastIncidentReport && (q.includes('report') || q.includes('last') || q.includes('mitigat'))) {
    const r = state.lastIncidentReport;
    return `Last resolved incident ${r.incidentId} (${r.scenarioName} from ${r.originLocation} / ${r.sourceAsn}) was contained via "${r.actionTaken}" in ${r.mttrSeconds}s (MTTD ${r.mttdSeconds}s). Export the full executive report as .md or .json from the Copilot rail.`;
  }

  return `Global posture is NOMINAL across ${DATA_CENTERS.length} protected Data Centers and ${state.nodes.length} internal nodes (Global Traffic ${state.metrics.globalTrafficGbps} Gbps, Threat Risk Index ${state.metrics.threatRiskIndex}/100, ${state.metrics.blockedPerMin} blocked/min). Click any Data Center beacon to drill into its internal topology, or launch a simulation from the command dock.`;
}

/** Snapshot report for an incident that is still under active investigation. */
export function buildLiveIncidentReport(state: SocState, nowIso = new Date().toISOString(), nowMs = Date.now()): IncidentReport | null {
  if (!state.activeScenarioId) return null;
  const scenario = ATTACK_SCENARIOS[state.activeScenarioId];
  const targetHub = GEO_HUB_MAP[scenario.targetHubId];
  return {
    incidentId: `INC-${String(state.attackStartedAtMs ?? nowMs).slice(-6)}`,
    generatedAt: nowIso,
    scenarioName: scenario.name,
    mitreId: scenario.mitreId,
    cvss: scenario.cvss,
    severity: scenario.severity,
    originLocation: `${scenario.sourceCountryCode} · ${scenario.sourceCity}`,
    sourceAsn: scenario.sourceAsn,
    targetDataCenter: targetHub?.name ?? scenario.targetHubId,
    actionTaken: 'Pending analyst decision',
    outcome: 'ACTIVE_INVESTIGATION',
    analystAssessment: `Active ${scenario.severity} incident at kill-chain phase ${state.killChainStep}/4. Recommended: ${PLAYBOOK_ACTIONS.find((p) => p.id === scenario.recommendedPlaybook)?.label}.`,
    affectedNodes: scenario.affectedNodeIds.map((id) => nodeName(id)),
    iocs: [...scenario.iocs],
    mttdSeconds: state.metrics.mttdSeconds,
    mttrSeconds: state.attackStartedAtMs ? Math.round((nowMs - state.attackStartedAtMs) / 1000) : 0,
    executiveAnalysis: scenario.executiveAnalysis,
    recentLogs: state.siemEvents.slice(0, 8),
    timeline: [...state.timeline],
  };
}

function formatOffset(sec: number): string {
  const sign = sec < 0 ? '−' : '+';
  return `T${sign}${Math.abs(sec).toFixed(1)}s`;
}

export function formatIncidentReportMarkdown(report: IncidentReport): string {
  const iocLines = report.iocs.map((ioc) => `- **${ioc.label}**: \`${ioc.value}\``).join('\n');
  const nodeLines = report.affectedNodes.map((n) => `- ${n}`).join('\n');
  const timelineLines = report.timeline
    .map((t) => `| \`${formatOffset(t.offsetSec)}\` | ${t.phase} | ${t.title} | ${t.detail.replace(/\|/g, '/')} |`)
    .join('\n');
  const logLines = report.recentLogs
    .map(
      (log) =>
        `- \`[${log.timestamp}]\` **${log.severity}** (${log.mitreId} · CVSS ${log.cvss.toFixed(1)}) \`${log.sourceCountryCode} · ${log.sourceCity} (${log.sourceAsn})\` \`${log.sourceIp}\` -> ${log.targetHubName} / ${log.targetNodeName}: ${log.message}`,
    )
    .join('\n');

  return [
    `# SentinelCore 3D — Executive SOC Incident Report`,
    ``,
    `| Field | Value |`,
    `| :--- | :--- |`,
    `| **Incident ID** | \`${report.incidentId}\` |`,
    `| **Generated (UTC)** | ${report.generatedAt} |`,
    `| **Scenario** | ${report.scenarioName} |`,
    `| **Origin Location & ASN** | ${report.originLocation} (\`${report.sourceAsn}\`) |`,
    `| **Targeted Data Center** | ${report.targetDataCenter} |`,
    `| **MITRE ATT&CK** | \`${report.mitreId}\` |`,
    `| **CVSS v3.1 Score** | ${report.cvss.toFixed(1)} |`,
    `| **Outcome** | ${report.outcome} |`,
    `| **Playbook Executed** | ${report.actionTaken} |`,
    `| **MTTD / MTTR** | ${report.mttdSeconds}s / ${report.mttrSeconds}s |`,
    ``,
    `## Executive Threat Analysis`,
    report.executiveAnalysis,
    ``,
    `## Analyst Assessment`,
    report.analystAssessment,
    ``,
    `## Forensic Timeline`,
    `| Offset | Phase | Event | Detail |`,
    `| :--- | :--- | :--- | :--- |`,
    timelineLines || '| — | — | No timeline events recorded | — |',
    ``,
    `## Affected Internal Network Assets`,
    nodeLines,
    ``,
    `## Extracted Indicators of Compromise (IOCs)`,
    iocLines,
    ``,
    `## Correlated Geo & SIEM Telemetry Excerpt`,
    logLines,
    ``,
    `---`,
    `_Generated by SentinelCore 3D v2.0 · AI SOC Copilot_`,
    ``,
  ].join('\n');
}

export function formatIncidentReportJson(report: IncidentReport): string {
  return JSON.stringify(report, null, 2);
}
