import { DATA_CENTERS, GEO_HUB_MAP } from '../data/geoData.js';
import { ATTACK_SCENARIOS, INITIAL_TOPOLOGY_NODES, PLAYBOOK_ACTIONS } from '../data/topology.js';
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
} from '../types/soc.js';
import { formatIST, formatISTFull } from '../utils/timeUtils.js';

const BASELINE_PACKETS_PER_SEC = 16420;
const BASELINE_TRAFFIC_GBPS = 14.2;
const BASELINE_BLOCKED_PER_MIN = 168;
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
  const trimmed =
    series.length >= SPARKLINE_POINTS ? series.slice(series.length - SPARKLINE_POINTS + 1) : [...series];
  trimmed.push(Number(nextVal.toFixed(1)));
  return trimmed;
}

function createInitialSparklines(): TelemetrySparklines {
  return {
    trafficGbps: [13.6, 14.1, 13.9, 14.4, 14.8, 14.2, 14.5, 13.8, 14.3, 14.6, 14.1, 14.9, 14.4, 14.0, 14.5, 14.7, 14.2, 14.2],
    riskIndex: [12, 14, 11, 13, 15, 12, 13, 11, 14, 12, 13, 15, 12, 11, 13, 14, 12, 12],
    blockedPerMin: [154, 162, 171, 165, 176, 168, 172, 160, 174, 179, 166, 170, 163, 172, 175, 167, 171, 168],
    mttdSeconds: [1.3, 1.2, 1.2, 1.1, 1.3, 1.2, 1.2, 1.1, 1.2, 1.3, 1.2, 1.1, 1.2, 1.2, 1.1, 1.2, 1.2, 1.1],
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
  localizationIntercepted = false,
): TelemetryMetrics {
  const scenario = activeScenarioId ? ATTACK_SCENARIOS[activeScenarioId] : null;
  const mods = getPostureModifiers(posture);
  const criticalCount = nodes.filter((n) => n.status === 'critical').length;
  const warningCount = nodes.filter((n) => n.status === 'warning').length;

  const avgHealth = nodes.reduce((acc, n) => acc + n.health, 0) / nodes.length;
  const rawIntegrity = scenario
    ? Math.max(42, Math.round(avgHealth - scenario.integrityPenalty * (localizationIntercepted ? 0.16 : 0.35)))
    : Math.round(avgHealth);
  const systemIntegrity = Math.max(0, Math.min(100, rawIntegrity));

  const multiplier = scenario ? scenario.packetMultiplier : 1;
  const packetsPerSec = Math.max(1200, Math.round(BASELINE_PACKETS_PER_SEC * multiplier + jitterOffset));

  const gbpsJitter = (jitterOffset / 700) * 1.1;
  const attenuation = localizationIntercepted ? 0.25 : geoBlockedOrigin ? 0.55 : 1;
  const spike = scenario ? scenario.trafficSpikeGbps * attenuation : 0;
  const globalTrafficGbps = Number(Math.max(4.5, BASELINE_TRAFFIC_GBPS + spike + gbpsJitter).toFixed(1));

  const baseRisk = scenario ? scenario.riskIndexSpike : 14;
  const riskJitter = Math.round((jitterOffset / 700) * 3);
  const mitigationBonus =
    (geoBlockedOrigin && scenario ? 8 : 0) + (localizationIntercepted && scenario ? 22 : 0);
  const threatRiskIndex = Math.max(
    4,
    Math.min(100, baseRisk + mods.riskDelta + riskJitter - mitigationBonus),
  );

  const blockedBase = scenario
    ? scenario.isFalsePositive
      ? 210
      : Math.round(BASELINE_BLOCKED_PER_MIN * (2.6 + scenario.packetMultiplier * 0.7))
    : BASELINE_BLOCKED_PER_MIN;
  const blockedPerMin = Math.max(
    20,
    Math.round(
      blockedBase *
        mods.blockedMultiplier *
        (geoBlockedOrigin ? 1.3 : 1) *
        (localizationIntercepted ? 1.45 : 1) +
        Math.round(jitterOffset * 0.04),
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
  const ts = formatIST(nowIso);
  const initialEvents: SiemEvent[] = [
    {
      id: nextEventId(),
      timestamp: ts,
      sourceIp: '103.21.58.10',
      sourceCity: 'Mumbai',
      sourceCountryCode: 'IN',
      sourceAsn: 'AS55836',
      sourceHubId: 'dc-in-west',
      targetHubId: 'dc-in-west',
      targetHubName: 'IN-West (Mumbai)',
      targetNodeId: 'sentinel-core',
      targetNodeName: 'Sentinel Core',
      severity: 'INFO',
      cvss: 0.0,
      mitreId: 'CERT-IN-OK',
      message: `India Sovereign zero-trust mesh synchronized across ${DATA_CENTERS.length} Indian Data Centers (Mumbai, Delhi NCR, Bengaluru, Hyderabad, Chennai, Kolkata)`,
    },
    {
      id: nextEventId(),
      timestamp: ts,
      sourceIp: '103.27.9.14',
      sourceCity: 'Delhi NCR',
      sourceCountryCode: 'IN',
      sourceAsn: 'AS4755',
      sourceHubId: 'dc-in-north',
      targetHubId: 'dc-in-north',
      targetHubName: 'IN-North (Delhi NCR)',
      targetNodeId: 'iam-vault',
      targetNodeName: 'IAM Vault',
      severity: 'INFO',
      cvss: 0.0,
      mitreId: 'NCIIPC-SYNC',
      message: 'NCIIPC Protected System mTLS & BGP RPKI route validation verified at Delhi NCR & Chennai Subsea ingress',
    },
    {
      id: nextEventId(),
      timestamp: ts,
      sourceIp: '10.10.99.5',
      sourceCity: 'Bengaluru',
      sourceCountryCode: 'IN',
      sourceAsn: 'AS16509',
      sourceHubId: 'dc-in-south',
      targetHubId: 'dc-in-west',
      targetHubName: 'IN-West (Mumbai)',
      targetNodeId: 'core-db',
      targetNodeName: 'Sovereign DB',
      severity: 'INFO',
      cvss: 0.0,
      mitreId: 'DPDP-LOCAL',
      message: 'RBI & DPDP Act 2023 Data Localization audit clean (0 cross-border PII egress flows)',
    },
  ];

  return {
    threatLevel: 'NOMINAL',
    activeScenarioId: null,
    mitigatedScenarioId: null,
    resolvedScenarioIds: [],
    attackStartedAtMs: null,
    certInSlaStartedAtMs: null,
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
    localizationIntercepted: false,
    lastIncidentReport: null,
  };
}

function buildDetectionTimeline(
  scenario: AttackScenario,
  mttd: number,
  geoBlocked: boolean,
  localizationIntercepted: boolean,
): TimelineEvent[] {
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
        title: `Cross-border recon from ${scenario.sourceCity}`,
        detail: `${scenario.attackerIp} (${scenario.sourceAsn}) probed ${targetHub?.name ?? scenario.targetHubId} sovereign perimeter on ${scenario.protocol}/${scenario.targetPort}.`,
        hubId: scenario.originHubId,
      });
    }
    if (stage >= 2) {
      events.push({
        id: nextEventId('tl'),
        offsetSec: -(stage - 1) * 23,
        phase: 'initial-access',
        kind: 'hop',
        title: `Initial foothold · ${nodeName(scenario.entryNodeId, true)}`,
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
        title: `Lateral spread → ${nodeName(scenario.affectedNodeIds[1] ?? scenario.entryNodeId, true)}`,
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
        title: 'Cross-border egress tunnel opened',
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
    title: scenario.isFalsePositive
      ? 'Festive peak surge flagged for triage (CERT-In Exempt)'
      : `CERT-In 6h SLA Started · ${scenario.mitreId}`,
    detail: scenario.isFalsePositive
      ? `UPI/CDN surge verified against capacity window (CVSS ${scenario.cvss.toFixed(1)}) — SLA clock not triggered.`
      : `SentinelCore raised ${scenario.severity.toUpperCase()} (CVSS ${scenario.cvss.toFixed(1)}, MTTD ${mttd.toFixed(1)}s) — CERT-In 6-hour mandatory reporting timer active.`,
    nodeId: scenario.entryNodeId,
    hubId: scenario.targetHubId,
  });

  if (localizationIntercepted) {
    events.push({
      id: nextEventId('tl'),
      offsetSec: 0.3,
      phase: phaseForStep(stage),
      kind: 'block',
      title: 'Sovereign Data Localization Lock intercepted egress',
      detail: `Outbound KYC/UPI shards toward ${scenario.sourceCountryCode} (${scenario.sourceAsn}) blocked at Indian DPDP/RBI perimeter.`,
      hubId: scenario.targetHubId,
    });
  } else if (geoBlocked) {
    events.push({
      id: nextEventId('tl'),
      offsetSec: 0.4,
      phase: phaseForStep(stage),
      kind: 'block',
      title: `Sovereign Geo-IP drop · ${scenario.sourceCountryCode}`,
      detail: `Primary cross-border vector ${scenario.attackerIp} rejected at NIXI/BGP edge; secondary relays active.`,
      hubId: scenario.originHubId,
    });
  }

  events.push({
    id: nextEventId('tl'),
    offsetSec: 1.2,
    phase: phaseForStep(stage),
    kind: 'ioc',
    title: `CERT-In IOC package · ${scenario.iocs.length} indicators`,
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
  dataLocalizationLock = true,
): SocState {
  const scenario = ATTACK_SCENARIOS[scenarioId];
  const affectedSet = new Set(scenario.affectedNodeIds);
  const targetHub = GEO_HUB_MAP[scenario.targetHubId];
  const geoBlocked =
    !scenario.isFalsePositive && blockedCountries.includes(scenario.sourceCountryCode);
  const localizationIntercepted =
    !scenario.isFalsePositive &&
    Boolean(scenario.isOutboundExfiltration) &&
    dataLocalizationLock;

  const updatedNodes = cloneNodes(INITIAL_TOPOLOGY_NODES).map((node) => {
    if (!affectedSet.has(node.id)) {
      return node;
    }
    const isEntry = node.id === scenario.entryNodeId;
    if (scenario.isFalsePositive) {
      return {
        ...node,
        status: 'warning' as const,
        health: isEntry ? 92 : 95,
        trafficLoad: Math.min(96, node.trafficLoad + (isEntry ? 38 : 26)),
        cpu: Math.min(90, node.cpu + 26),
        memory: Math.min(86, node.memory + 14),
        activeConnections: Math.round(node.activeConnections * 2.2),
      };
    }

    if (localizationIntercepted && node.id === 'edge-api') {
      return {
        ...node,
        status: 'shielded' as const,
        health: 94,
        trafficLoad: Math.min(82, node.trafficLoad + 18),
        cpu: Math.min(78, node.cpu + 16),
        memory: node.memory,
        activeConnections: node.activeConnections,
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

  const ts = formatIST(nowIso);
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

  if (localizationIntercepted) {
    newLogs.unshift({
      id: nextEventId(),
      timestamp: ts,
      sourceIp: targetHub?.ip ?? '103.21.58.10',
      sourceCity: targetHub?.city ?? 'Mumbai',
      sourceCountryCode: 'IN',
      sourceAsn: targetHub?.asn ?? 'AS55836',
      sourceHubId: scenario.targetHubId,
      targetHubId: scenario.targetHubId,
      targetHubName: targetHub?.name ?? scenario.targetHubId,
      targetNodeId: 'edge-api',
      targetNodeName: 'Banking API',
      severity: 'WARN',
      cvss: scenario.cvss,
      mitreId: 'DPDP-LOCK',
      message: `Data Localization Lock (India Sovereign) intercepted outbound PII/UPI egress toward ${scenario.sourceCountryCode} (${scenario.sourceAsn}) — execute Zero-Trust Shield to terminate rogue pod`,
      scenarioId,
    });
  } else if (geoBlocked) {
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
      targetNodeName: 'Subsea GW',
      severity: 'WARN',
      cvss: scenario.cvss,
      mitreId: 'GEO-BLOCK',
      message: `Sovereign Geo-IP policy dropped primary vector from ${scenario.sourceCountryCode} (${scenario.sourceAsn}) — secondary relays active`,
      scenarioId,
    });
  }

  const siemEvents = [...newLogs, ...state.siemEvents].slice(0, MAX_SIEM_EVENTS);
  const metrics = computeTelemetryMetrics(
    updatedNodes,
    scenarioId,
    0,
    state.metrics.sparklines,
    posture,
    geoBlocked,
    localizationIntercepted,
  );

  return {
    ...state,
    threatLevel: scenario.isFalsePositive ? 'ELEVATED' : 'CRITICAL BREACH',
    activeScenarioId: scenarioId,
    mitigatedScenarioId: null,
    attackStartedAtMs: nowMs,
    // CERT-In 6-Hour mandatory SLA timer starts ONLY for real malicious incidents (never false positives)
    certInSlaStartedAtMs: scenario.isFalsePositive ? null : nowMs,
    killChainStep: scenario.killChainStage,
    mitigationHubId: null,
    nodes: updatedNodes,
    attackLinkIds: [...scenario.attackLinkIds],
    severedLinkIds: [],
    siemEvents,
    metrics,
    timeline: buildDetectionTimeline(
      scenario,
      metrics.mttdSeconds,
      geoBlocked,
      localizationIntercepted,
    ),
    timelineScenarioId: scenarioId,
    geoBlockedOrigin: geoBlocked,
    localizationIntercepted,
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

  const isFalsePositiveDismissed =
    scenario.isFalsePositive && playbookId === 'dismiss-false-positive';
  const isIncorrectBlockOnBenign =
    scenario.isFalsePositive && playbookId !== 'dismiss-false-positive';
  const isWrongDismissOnRealThreat =
    !scenario.isFalsePositive && playbookId === 'dismiss-false-positive';
  const elapsedSecPrecise = state.attackStartedAtMs
    ? Math.max(0, (nowMs - state.attackStartedAtMs) / 1000)
    : 6;

  if (isWrongDismissOnRealThreat) {
    const warningLog: SiemEvent = {
      id: nextEventId(),
      timestamp: formatIST(nowIso),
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
      message: `Override blocked under CERT-In / NCIIPC policy: verified malicious IOCs from ${scenario.sourceAsn} remain active. Execute containment playbook instead.`,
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
          title: 'CERT-In policy blocked dismissal override',
          detail:
            'Analyst attempted false-positive dismissal on verified malicious IOCs — sovereign policy engine rejected override.',
        },
      ],
    };
  }

  const updatedNodes = state.nodes.map((node) => {
    const baseline = INITIAL_TOPOLOGY_NODES.find((b) => b.id === node.id) ?? node;
    if (!affectedSet.has(node.id)) {
      return {
        ...baseline,
        openPorts: [...baseline.openPorts],
        position: [...baseline.position] as [number, number, number],
      };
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
        status:
          node.id === scenario.entryNodeId ? ('isolated' as const) : ('shielded' as const),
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
    ? `Exemplary analyst triage: verified festive Diwali/IPL UPI peak traffic on ${targetHub?.name ?? 'IN-West (Mumbai)'} allow-listed with zero payment downtime (CERT-In reporting exempt).`
    : isIncorrectBlockOnBenign
      ? `Caution: ${playbook?.label ?? playbookId} was applied to a verified festive UPI surge. Legitimate payment throughput briefly throttled.`
      : `Containment succeeded via ${playbook?.label ?? playbookId}. Neutralized ${scenario.sourceAsn} (${scenario.sourceCity}) and shielded ${targetHub?.name ?? 'Indian hub'} well within CERT-In 6-hour SLA.`;

  const mitigationLog: SiemEvent = {
    id: nextEventId(),
    timestamp: formatIST(nowIso),
    sourceIp: scenario.attackerIp,
    sourceCity: scenario.sourceCity,
    sourceCountryCode: scenario.sourceCountryCode,
    sourceAsn: scenario.sourceAsn,
    sourceHubId: scenario.originHubId,
    targetHubId: scenario.targetHubId,
    targetHubName: targetHub?.name ?? scenario.targetHubId,
    targetNodeId: scenario.entryNodeId,
    targetNodeName:
      updatedNodes.find((n) => n.id === scenario.entryNodeId)?.shortName ?? 'Sentinel Core',
    severity: isIncorrectBlockOnBenign ? 'WARN' : 'INFO',
    cvss: 0.0,
    mitreId: isFalsePositiveDismissed ? 'UPI-ALLOW' : 'CERT-IN-CONTAINED',
    message: `${playbook?.label ?? playbookId} executed — ${analystAssessment}`,
  };

  const siemEvents = [mitigationLog, ...state.siemEvents].slice(0, MAX_SIEM_EVENTS);
  const elapsedSec = state.attackStartedAtMs
    ? Math.max(2, Math.round((nowMs - state.attackStartedAtMs) / 1000))
    : 6;

  const containEvent: TimelineEvent = {
    id: nextEventId('tl'),
    offsetSec: Number(Math.max(elapsedSecPrecise, 1.6).toFixed(1)),
    phase: 'contained',
    kind: 'contain',
    title: isFalsePositiveDismissed
      ? 'Festive peak verified & allow-listed'
      : `Contained · ${playbook?.label ?? playbookId}`,
    detail: analystAssessment,
    nodeId: scenario.entryNodeId,
    hubId: scenario.targetHubId,
  };
  const timeline = [...state.timeline, containEvent];

  const discoveryMs = state.attackStartedAtMs ?? nowMs - elapsedSec * 1000;
  const report: IncidentReport = {
    incidentId: `CERTIN-2026-${String(nowMs).slice(-6)}`,
    generatedAtIst: formatISTFull(nowIso),
    discoveryTimeIst: formatISTFull(discoveryMs),
    containmentTimeIst: formatISTFull(nowIso),
    certInCategory: scenario.certInCategory,
    complianceTags: [...scenario.complianceTags],
    slaDeadlineStatus: scenario.isFalsePositive
      ? 'EXEMPT — Verified Benign Festive UPI/CDN Load (No Mandatory Filing)'
      : `COMPLIANT — Contained in ${elapsedSec}s (Within Mandatory CERT-In 6-Hour Reporting Window)`,
    dpdpRbiImpactSummary: scenario.regulatoryImpact,
    scenarioName: scenario.name,
    mitreId: scenario.mitreId,
    cvss: scenario.cvss,
    severity: scenario.severity,
    originLocation: `${scenario.sourceCountryCode} · ${scenario.sourceCity}`,
    sourceAsn: scenario.sourceAsn,
    targetDataCenter: targetHub?.name ?? scenario.targetHubId,
    affectedHubSector: targetHub?.sector ?? 'India Sovereign Infrastructure',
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
    certInSlaStartedAtMs: null,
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
    localizationIntercepted: false,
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
    timestamp: formatIST(nowIso),
    sourceIp: '103.21.58.10',
    sourceCity: 'Mumbai',
    sourceCountryCode: 'IN',
    sourceAsn: 'AS55836',
    sourceHubId: 'dc-in-west',
    targetHubId: 'dc-in-west',
    targetHubName: 'All Indian Sovereign Hubs',
    targetNodeId: 'sentinel-core',
    targetNodeName: 'Sentinel Core',
    severity: 'INFO',
    cvss: 0.0,
    mitreId: 'SOVEREIGN-OK',
    message:
      'All 6 Indian Sovereign Data Centers and 9 internal zones restored to nominal zero-trust baseline',
  };

  return {
    ...state,
    threatLevel: 'NOMINAL',
    activeScenarioId: null,
    mitigatedScenarioId: null,
    attackStartedAtMs: null,
    certInSlaStartedAtMs: null,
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
    localizationIntercepted: false,
  };
}

const AMBIENT_LOG_ROTATION = [
  { nodeId: 'edge-api', ip: '103.21.58.48', city: 'Mumbai', cc: 'IN', asn: 'AS55836', srcHub: 'dc-in-west', tgtHub: 'dc-in-west', mitre: 'UPI-MTLS', msg: 'IN-West (Mumbai) UPI/NPCI mTLS switch nominal · 18,400 TPS verified with 0 anomalous frames' },
  { nodeId: 'iam-vault', ip: '103.27.9.14', city: 'Delhi NCR', cc: 'IN', asn: 'AS4755', srcHub: 'dc-in-north', tgtHub: 'dc-in-north', mitre: 'NCIIPC-OK', msg: 'FIPS 140-3 HSM key heartbeat confirmed in IN-North (Delhi NCR) · 342 active sessions valid' },
  { nodeId: 'k8s-workers', ip: '103.84.22.40', city: 'Bengaluru', cc: 'IN', asn: 'AS16509', srcHub: 'dc-in-south', tgtHub: 'dc-in-south', mitre: 'EBPF-OK', msg: 'Kernel eBPF syscall sensor scan clean across 72 sovereign cloud pods in IN-South (Bengaluru)' },
  { nodeId: 'pub-gateway', ip: '115.114.88.5', city: 'Chennai', cc: 'IN', asn: 'AS9498', srcHub: 'dc-in-southeast', tgtHub: 'dc-in-southeast', mitre: 'SUBSEA-OK', msg: 'BGP RPKI route-origin validation passed on IN-Southeast (Chennai) subsea cable landing' },
  { nodeId: 'core-db', ip: '103.53.41.18', city: 'Hyderabad', cc: 'IN', asn: 'AS13335', srcHub: 'dc-in-central', tgtHub: 'dc-in-west', mitre: 'DPDP-OK', msg: 'Encrypted DR WAL sync verified between Hyderabad Vault & Mumbai Core DB (100% India-localized)' },
  { nodeId: 'waf-balancer', ip: '103.108.62.21', city: 'Kolkata', cc: 'IN', asn: 'AS24560', srcHub: 'dc-in-east', tgtHub: 'dc-in-east', mitre: 'SCADA-OK', msg: 'Eastern Grid OT/IT perimeter telemetry clean in IN-East (Kolkata) · 0 unauthorized SMB sockets' },
  { nodeId: 'waf-balancer', ip: '185.44.78.22', city: 'London', cc: 'GB', asn: 'AS5089', srcHub: 'org-london', tgtHub: 'dc-in-west', mitre: 'TLS-1.3', msg: 'Cross-border correspondent banking mTLS handshake verified at Mumbai BFSI edge' },
  { nodeId: 'edge-api', ip: '103.253.144.72', city: 'Singapore', cc: 'SG', asn: 'AS45899', srcHub: 'org-singapore', tgtHub: 'dc-in-southeast', mitre: 'NIXI-OK', msg: 'APAC subsea transit health nominal on Chennai gateway · 0 anomalous DoH beacons' },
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
      timestamp: formatIST(nowIso),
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

    if (!scenario.isFalsePositive && nextKillChainStep > 0 && nextKillChainStep < 4) {
      nextKillChainStep = Math.min(4, nextKillChainStep + 1);
      const offset = state.attackStartedAtMs
        ? Math.max(0.5, (Date.parse(nowIso) - state.attackStartedAtMs) / 1000)
        : tickIndex * 2.6;
      const hopNode =
        scenario.affectedNodeIds[
          Math.min(scenario.affectedNodeIds.length - 1, nextKillChainStep - 2)
        ] ?? targetId;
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
      timestamp: formatIST(nowIso),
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
      state.localizationIntercepted,
    ),
  };
}

export function buildReasoningTrace(scenario: AttackScenario): string[] {
  const targetHub = GEO_HUB_MAP[scenario.targetHubId];
  return [
    `Correlated ${scenario.siemTemplates.length} IST telemetry signals at ${targetHub?.name ?? scenario.targetHubId} (${targetHub?.sector ?? 'Sovereign Hub'})`,
    `Regulatory scope: ${scenario.complianceTags.join(' · ')}`,
    `Mapped behaviour → MITRE ${scenario.techniqueIds.length ? scenario.techniqueIds.join(', ') : 'None (Verified Festive Load)'}`,
    `Ranked SOAR playbooks · Top action: ${PLAYBOOK_ACTIONS.find((p) => p.id === scenario.recommendedPlaybook)?.label ?? scenario.recommendedPlaybook}`,
  ];
}

export function buildLocalThreatAnalysis(scenarioId: ScenarioId): CopilotAnalysis {
  const scenario = ATTACK_SCENARIOS[scenarioId];
  const targetHub = GEO_HUB_MAP[scenario.targetHubId];
  const nodeNames = scenario.affectedNodeIds.map((id) => nodeName(id)).join(' -> ');

  return {
    headline: `${scenario.name} (${scenario.mitreId})`,
    executiveSummary: scenario.executiveAnalysis,
    attackPathNarrative: `Cross-Border Vector: ${scenario.sourceCountryCode} · ${scenario.sourceCity} (${scenario.sourceAsn}) -> ${targetHub?.name ?? scenario.targetHubId} -> ${nodeNames}. ${scenario.remediationNotes}`,
    confidence: scenario.isFalsePositive ? 96 : 98,
    engine: 'sentinel-local-engine',
    originLabel: `${scenario.sourceCountryCode} · ${scenario.sourceCity} (${scenario.sourceAsn})`,
    targetDataCenter: targetHub?.name ?? scenario.targetHubId,
    certInCategory: scenario.certInCategory,
    complianceTags: [...scenario.complianceTags],
    regulatoryImpact: scenario.regulatoryImpact,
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
      PLAYBOOK_ACTIONS.find((p) => p.id === scenario.recommendedPlaybook)?.label ??
      scenario.recommendedPlaybook;

    if (
      q.includes('cert') ||
      q.includes('rbi') ||
      q.includes('dpdp') ||
      q.includes('nciipc') ||
      q.includes('sla') ||
      q.includes('complian')
    ) {
      return `${scenario.certInCategory} [${scenario.complianceTags.join(', ')}]. ${scenario.regulatoryImpact}`;
    }

    if (
      q.includes('ioc') ||
      q.includes('ip') ||
      q.includes('hash') ||
      q.includes('port') ||
      q.includes('asn') ||
      q.includes('cve')
    ) {
      const iocSummary = scenario.iocs.map((i) => `${i.label}: ${i.value}`).join(' | ');
      return `CERT-In IOC package for ${scenario.name} (${scenario.mitreId}): ${iocSummary}.`;
    }

    if (
      q.includes('where') ||
      q.includes('geo') ||
      q.includes('origin') ||
      q.includes('city') ||
      q.includes('country')
    ) {
      return `Primary vector originates from ${scenario.sourceCity}, ${scenario.sourceCountryCode} (${scenario.sourceAsn}, IP ${scenario.attackerIp}) targeting ${targetHub?.name ?? scenario.targetHubId} (${targetHub?.sector ?? 'India Sovereign'}).`;
    }

    if (q.includes('path') || q.includes('lateral') || q.includes('node') || q.includes('impact')) {
      return `Vector from ${scenario.sourceCity} (${scenario.sourceAsn}) entered ${targetHub?.name ?? scenario.targetHubId} at ${nodeName(scenario.entryNodeId)} and spans [${affectedNames}]. Ingress is ${state.metrics.globalTrafficGbps} Gbps with Risk Index ${state.metrics.threatRiskIndex}/100.`;
    }

    if (
      q.includes('mitigat') ||
      q.includes('fix') ||
      q.includes('playbook') ||
      q.includes('what should') ||
      q.includes('contain')
    ) {
      return `Recommended playbook: "${recommendedLabel}". ${scenario.remediationNotes}`;
    }

    return `${scenario.name} (${scenario.mitreId}, CVSS ${scenario.cvss.toFixed(1)}) from ${scenario.sourceCity} (${scenario.sourceAsn}) is targeting ${targetHub?.name ?? scenario.targetHubId}. ${scenario.remediationNotes} Recommended action: ${recommendedLabel}.`;
  }

  if (
    state.lastIncidentReport &&
    (q.includes('report') || q.includes('last') || q.includes('cert') || q.includes('mitigat'))
  ) {
    const r = state.lastIncidentReport;
    return `Last incident ${r.incidentId} (${r.scenarioName} targeting ${r.targetDataCenter}) was resolved via "${r.actionTaken}" in ${r.mttrSeconds}s (${r.slaDeadlineStatus}). Use "Export CERT-In Report" (.MD or .JSON) in the Copilot rail.`;
  }

  return `India Sovereign posture is NOMINAL across all ${DATA_CENTERS.length} hubs (Mumbai BFSI, Delhi NCR Gov, Bengaluru Cloud, Hyderabad Vault, Chennai Subsea, Kolkata Grid) — Traffic ${state.metrics.globalTrafficGbps} Gbps, Risk ${state.metrics.threatRiskIndex}/100, ${state.metrics.blockedPerMin} blocked/min. Click any Indian beacon to inspect its 3D topology or trigger a simulation below.`;
}

export function buildLiveIncidentReport(
  state: SocState,
  nowIso = new Date().toISOString(),
  nowMs = Date.now(),
): IncidentReport | null {
  if (!state.activeScenarioId) return null;
  const scenario = ATTACK_SCENARIOS[state.activeScenarioId];
  const targetHub = GEO_HUB_MAP[scenario.targetHubId];
  const discoveryMs = state.attackStartedAtMs ?? nowMs;
  return {
    incidentId: `CERTIN-2026-${String(discoveryMs).slice(-6)}`,
    generatedAtIst: formatISTFull(nowIso),
    discoveryTimeIst: formatISTFull(discoveryMs),
    containmentTimeIst: 'Pending Containment (Active Investigation)',
    certInCategory: scenario.certInCategory,
    complianceTags: [...scenario.complianceTags],
    slaDeadlineStatus: scenario.isFalsePositive
      ? 'EXEMPT — Verified Festive Peak Load'
      : 'ACTIVE — Within Mandatory CERT-In 6-Hour Reporting Window',
    dpdpRbiImpactSummary: scenario.regulatoryImpact,
    scenarioName: scenario.name,
    mitreId: scenario.mitreId,
    cvss: scenario.cvss,
    severity: scenario.severity,
    originLocation: `${scenario.sourceCountryCode} · ${scenario.sourceCity}`,
    sourceAsn: scenario.sourceAsn,
    targetDataCenter: targetHub?.name ?? scenario.targetHubId,
    affectedHubSector: targetHub?.sector ?? 'India Sovereign Infrastructure',
    actionTaken: 'Pending Analyst / Autonomous SOAR Containment',
    outcome: 'ACTIVE_INVESTIGATION',
    analystAssessment: `Active ${scenario.severity} incident at kill-chain phase ${state.killChainStep}/4 targeting ${targetHub?.name ?? scenario.targetHubId}. Recommended SOAR Playbook: ${PLAYBOOK_ACTIONS.find((p) => p.id === scenario.recommendedPlaybook)?.label}.`,
    affectedNodes: scenario.affectedNodeIds.map((id) => nodeName(id)),
    iocs: [...scenario.iocs],
    mttdSeconds: state.metrics.mttdSeconds,
    mttrSeconds: Math.max(1, Math.round((nowMs - discoveryMs) / 1000)),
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
    .map(
      (t) =>
        `| \`${formatOffset(t.offsetSec)}\` | ${t.phase} | ${t.title} | ${t.detail.replace(/\|/g, '/')} |`,
    )
    .join('\n');
  const logLines = report.recentLogs
    .map(
      (log) =>
        `- \`[${log.timestamp}]\` **${log.severity}** (${log.mitreId} · CVSS ${log.cvss.toFixed(1)}) \`${log.sourceCountryCode} · ${log.sourceCity} (${log.sourceAsn})\` \`${log.sourceIp}\` -> ${log.targetHubName} / ${log.targetNodeName}: ${log.message}`,
    )
    .join('\n');

  return [
    `# SentinelCore 3D — CERT-In Mandatory Regulatory Cyber Incident Report`,
    ``,
    `> **Jurisdiction:** Republic of India — CERT-In Section 70B IT Act Directive (6-Hour Mandatory SLA)`,
    ``,
    `| Regulatory Field | Recorded Telemetry Value |`,
    `| :--- | :--- |`,
    `| **CERT-In Incident ID** | \`${report.incidentId}\` |`,
    `| **CERT-In Incident Category** | ${report.certInCategory} |`,
    `| **Compliance Frameworks** | ${report.complianceTags.join(' · ')} |`,
    `| **6-Hour SLA Status** | **${report.slaDeadlineStatus}** |`,
    `| **Affected Indian Data Center** | ${report.targetDataCenter} (${report.affectedHubSector}) |`,
    `| **Discovery Time (IST)** | ${report.discoveryTimeIst} |`,
    `| **Containment Time (IST)** | ${report.containmentTimeIst} |`,
    `| **Report Generated (IST)** | ${report.generatedAtIst} |`,
    `| **Threat Scenario** | ${report.scenarioName} |`,
    `| **Cross-Border Origin & ASN** | ${report.originLocation} (\`${report.sourceAsn}\`) |`,
    `| **MITRE ATT&CK Mapping** | \`${report.mitreId}\` |`,
    `| **CVSS v3.1 Base Score** | ${report.cvss.toFixed(1)} |`,
    `| **Executed SOAR Playbook** | ${report.actionTaken} |`,
    `| **Resolution Outcome** | ${report.outcome} |`,
    `| **MTTD / MTTR** | ${report.mttdSeconds}s / ${report.mttrSeconds}s |`,
    ``,
    `## DPDP Act 2023 / RBI CSF / NCIIPC Regulatory Impact Summary`,
    report.dpdpRbiImpactSummary,
    ``,
    `## Executive Threat Analysis`,
    report.executiveAnalysis,
    ``,
    `## SOC Analyst & SOAR Containment Assessment`,
    report.analystAssessment,
    ``,
    `## Forensic Kill-Chain Timeline`,
    `| Offset | Phase | Event | Detail |`,
    `| :--- | :--- | :--- | :--- |`,
    timelineLines || '| — | — | No timeline events recorded | — |',
    ``,
    `## Affected Sovereign Network Assets`,
    nodeLines,
    ``,
    `## Extracted Indicators of Compromise (IOCs)`,
    iocLines,
    ``,
    `## Correlated IST SIEM Telemetry Excerpt`,
    logLines,
    ``,
    `---`,
    `_Generated by SentinelCore 3D v2.5 · India Sovereign Spatial SOC_`,
    ``,
  ].join('\n');
}

export function formatIncidentReportJson(report: IncidentReport): string {
  return JSON.stringify(report, null, 2);
}
