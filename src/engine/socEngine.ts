import { ATTACK_SCENARIOS, INITIAL_TOPOLOGY_NODES, PLAYBOOK_ACTIONS } from '../data/topology';
import type {
  CopilotAnalysis,
  IncidentReport,
  PlaybookId,
  ScenarioId,
  SiemEvent,
  SocState,
  TelemetryMetrics,
  TopologyNode,
} from '../types/soc';

const BASELINE_PACKETS_PER_SEC = 14820;

let eventCounter = 1000;

function nextEventId(): string {
  eventCounter += 1;
  return `evt-${eventCounter}`;
}

export function formatUtcTime(isoString: string): string {
  const d = new Date(isoString);
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mm = String(d.getUTCMinutes()).padStart(2, '0');
  const ss = String(d.getUTCSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}Z`;
}

function cloneNodes(nodes: TopologyNode[]): TopologyNode[] {
  return nodes.map((n) => ({ ...n, openPorts: [...n.openPorts], position: [...n.position] as [number, number, number] }));
}

export function computeTelemetryMetrics(
  nodes: TopologyNode[],
  activeScenarioId: ScenarioId | null,
  jitterOffset = 0,
): TelemetryMetrics {
  const scenario = activeScenarioId ? ATTACK_SCENARIOS[activeScenarioId] : null;
  const criticalCount = nodes.filter((n) => n.status === 'critical').length;
  const warningCount = nodes.filter((n) => n.status === 'warning').length;

  const avgHealth = nodes.reduce((acc, n) => acc + n.health, 0) / nodes.length;
  const rawIntegrity = scenario ? Math.max(42, Math.round(avgHealth - scenario.integrityPenalty * 0.35)) : Math.round(avgHealth);
  const systemIntegrity = Math.max(0, Math.min(100, rawIntegrity));

  const multiplier = scenario ? scenario.packetMultiplier : 1;
  const packetsPerSec = Math.max(
    1200,
    Math.round(BASELINE_PACKETS_PER_SEC * multiplier + jitterOffset),
  );

  const activeThreats = scenario
    ? scenario.isFalsePositive
      ? Math.max(1, warningCount)
      : Math.max(1, criticalCount)
    : 0;

  const mttdSeconds = scenario ? scenario.mttdSeconds : 1.2;

  return {
    packetsPerSec,
    activeThreats,
    systemIntegrity,
    mttdSeconds,
  };
}

export function createInitialSocState(nowIso = new Date().toISOString()): SocState {
  const nodes = cloneNodes(INITIAL_TOPOLOGY_NODES);
  const initialEvents: SiemEvent[] = [
    {
      id: nextEventId(),
      timestamp: formatUtcTime(nowIso),
      sourceIp: '10.0.0.1',
      targetNodeId: 'sentinel-core',
      targetNodeName: 'Sentinel AI Neural Core',
      severity: 'INFO',
      cvss: 0.0,
      mitreId: 'BASELINE',
      message: 'Autonomous behavioral telemetry mesh synchronized across 9 enterprise zones',
    },
    {
      id: nextEventId(),
      timestamp: formatUtcTime(nowIso),
      sourceIp: '198.51.100.24',
      targetNodeId: 'waf-balancer',
      targetNodeName: 'WAF & Load Balancer',
      severity: 'INFO',
      cvss: 0.0,
      mitreId: 'TLS-AUDIT',
      message: 'Zero-trust mTLS certificate chain verified on DMZ ingress perimeter',
    },
    {
      id: nextEventId(),
      timestamp: formatUtcTime(nowIso),
      sourceIp: '10.10.99.5',
      targetNodeId: 'core-db',
      targetNodeName: 'Encrypted Core Database',
      severity: 'INFO',
      cvss: 0.0,
      mitreId: 'DLP-OK',
      message: 'AES-256-GCM vault integrity check passed (0 unauthorized egress sockets)',
    },
  ];

  return {
    threatLevel: 'NOMINAL',
    activeScenarioId: null,
    mitigatedScenarioId: null,
    attackStartedAtMs: null,
    mitigationEventNonce: 0,
    mitigationTargetIds: [],
    nodes,
    attackLinkIds: [],
    severedLinkIds: [],
    siemEvents: initialEvents,
    metrics: computeTelemetryMetrics(nodes, null, 0),
    lastIncidentReport: null,
  };
}

export function triggerScenario(
  state: SocState,
  scenarioId: ScenarioId,
  nowIso = new Date().toISOString(),
  nowMs = Date.now(),
): SocState {
  const scenario = ATTACK_SCENARIOS[scenarioId];
  const affectedSet = new Set(scenario.affectedNodeIds);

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

  const newLogs: SiemEvent[] = scenario.siemTemplates.map((tpl, idx) => {
    const targetId = scenario.affectedNodeIds[idx % scenario.affectedNodeIds.length];
    const targetNode = updatedNodes.find((n) => n.id === targetId);
    return {
      id: nextEventId(),
      timestamp: formatUtcTime(nowIso),
      sourceIp: tpl.sourceIp,
      targetNodeId: targetId,
      targetNodeName: targetNode?.shortName ?? targetId,
      severity: tpl.severity,
      cvss: tpl.cvss,
      mitreId: tpl.mitreId,
      message: tpl.message,
    };
  });

  const siemEvents = [...newLogs, ...state.siemEvents].slice(0, 60);

  return {
    ...state,
    threatLevel: scenario.isFalsePositive ? 'ELEVATED' : 'CRITICAL BREACH',
    activeScenarioId: scenarioId,
    mitigatedScenarioId: null,
    attackStartedAtMs: nowMs,
    nodes: updatedNodes,
    attackLinkIds: [...scenario.attackLinkIds],
    severedLinkIds: [],
    siemEvents,
    metrics: computeTelemetryMetrics(updatedNodes, scenarioId, 0),
  };
}

export function executePlaybook(
  state: SocState,
  playbookId: PlaybookId,
  nowIso = new Date().toISOString(),
  nowMs = Date.now(),
): SocState {
  if (!state.activeScenarioId) {
    return state;
  }

  const scenario = ATTACK_SCENARIOS[state.activeScenarioId];
  const playbook = PLAYBOOK_ACTIONS.find((p) => p.id === playbookId);
  const affectedSet = new Set(scenario.affectedNodeIds);

  const isFalsePositiveDismissed = scenario.isFalsePositive && playbookId === 'dismiss-false-positive';
  const isIncorrectBlockOnBenign = scenario.isFalsePositive && playbookId !== 'dismiss-false-positive';
  const isWrongDismissOnRealThreat = !scenario.isFalsePositive && playbookId === 'dismiss-false-positive';

  // If analyst mistakenly dismisses a REAL critical attack, warn in SIEM and keep threat active!
  if (isWrongDismissOnRealThreat) {
    const warningLog: SiemEvent = {
      id: nextEventId(),
      timestamp: formatUtcTime(nowIso),
      sourceIp: '10.0.0.1',
      targetNodeId: scenario.entryNodeId,
      targetNodeName: 'Sentinel Core',
      severity: 'CRITICAL',
      cvss: scenario.cvss,
      mitreId: scenario.mitreId,
      message: `Override blocked: active malicious IOCs confirmed for ${scenario.name}. Execute containment playbook instead.`,
    };
    return {
      ...state,
      siemEvents: [warningLog, ...state.siemEvents].slice(0, 60),
    };
  }

  const updatedNodes = state.nodes.map((node) => {
    const baseline = INITIAL_TOPOLOGY_NODES.find((b) => b.id === node.id) ?? node;
    if (!affectedSet.has(node.id)) {
      return { ...baseline };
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
    ? 'Correct analyst decision: verified signed CDN traffic surge was whitelisted without interrupting production.'
    : isIncorrectBlockOnBenign
      ? `Caution: ${playbook?.label ?? playbookId} was applied to a benign traffic surge. Production traffic was briefly throttled; consider whitelisting signed CDN bursts next time.`
      : `Containment succeeded via ${playbook?.label ?? playbookId}. Zero-trust shield severed ${scenario.attackLinkIds.length} malicious vector(s) and restored baseline integrity.`;

  const mitigationLog: SiemEvent = {
    id: nextEventId(),
    timestamp: formatUtcTime(nowIso),
    sourceIp: '10.0.0.1',
    targetNodeId: scenario.entryNodeId,
    targetNodeName: updatedNodes.find((n) => n.id === scenario.entryNodeId)?.shortName ?? 'Sentinel Core',
    severity: isIncorrectBlockOnBenign ? 'WARN' : 'INFO',
    cvss: 0.0,
    mitreId: isFalsePositiveDismissed ? 'FP-DISMISSED' : 'SOAR-CONTAINED',
    message: `${playbook?.label ?? playbookId} executed — ${analystAssessment}`,
  };

  const siemEvents = [mitigationLog, ...state.siemEvents].slice(0, 60);
  const elapsedSec = state.attackStartedAtMs
    ? Math.max(2, Math.round((nowMs - state.attackStartedAtMs) / 1000))
    : 8;

  const report: IncidentReport = {
    incidentId: `INC-${String(nowMs).slice(-6)}`,
    generatedAt: nowIso,
    scenarioName: scenario.name,
    mitreId: scenario.mitreId,
    cvss: scenario.cvss,
    severity: scenario.severity,
    actionTaken: playbook?.label ?? playbookId,
    outcome,
    analystAssessment,
    affectedNodes: scenario.affectedNodeIds.map(
      (id) => INITIAL_TOPOLOGY_NODES.find((n) => n.id === id)?.name ?? id,
    ),
    iocs: [...scenario.iocs],
    mttdSeconds: scenario.mttdSeconds,
    mttrSeconds: elapsedSec,
    executiveAnalysis: scenario.executiveAnalysis,
    recentLogs: siemEvents.slice(0, 8),
  };

  return {
    ...state,
    threatLevel: 'NOMINAL',
    activeScenarioId: null,
    mitigatedScenarioId: scenario.id,
    attackStartedAtMs: null,
    mitigationEventNonce: state.mitigationEventNonce + 1,
    mitigationTargetIds: [...scenario.affectedNodeIds],
    nodes: updatedNodes,
    attackLinkIds: [],
    severedLinkIds: [...scenario.attackLinkIds],
    siemEvents,
    metrics: computeTelemetryMetrics(updatedNodes, null, 0),
    lastIncidentReport: report,
  };
}

export function restoreBaseline(state: SocState, nowIso = new Date().toISOString()): SocState {
  const nodes = cloneNodes(INITIAL_TOPOLOGY_NODES);
  const resetLog: SiemEvent = {
    id: nextEventId(),
    timestamp: formatUtcTime(nowIso),
    sourceIp: '10.0.0.1',
    targetNodeId: 'sentinel-core',
    targetNodeName: 'Sentinel Core',
    severity: 'INFO',
    cvss: 0.0,
    mitreId: 'BASELINE',
    message: 'Enterprise topology restored to nominal zero-trust baseline across all 9 nodes',
  };

  return {
    ...state,
    threatLevel: 'NOMINAL',
    activeScenarioId: null,
    mitigatedScenarioId: null,
    attackStartedAtMs: null,
    mitigationTargetIds: [],
    nodes,
    attackLinkIds: [],
    severedLinkIds: [],
    siemEvents: [resetLog, ...state.siemEvents].slice(0, 60),
    metrics: computeTelemetryMetrics(nodes, null, 0),
  };
}

const AMBIENT_LOG_ROTATION = [
  {
    nodeId: 'waf-balancer',
    ip: '198.51.100.24',
    mitre: 'TLS-1.3',
    msg: 'mTLS handshake verified · 0 anomalous HTTP/3 frames dropped',
  },
  {
    nodeId: 'iam-vault',
    ip: '10.10.2.15',
    mitre: 'IAM-OK',
    msg: 'HSM key rotation heartbeat confirmed · 318 active SSO sessions valid',
  },
  {
    nodeId: 'k8s-workers',
    ip: '10.20.8.40',
    mitre: 'EBPF-OK',
    msg: 'Kernel eBPF syscall sensor scan clean across 64 production pods',
  },
  {
    nodeId: 'core-db',
    ip: '10.10.99.5',
    mitre: 'AES-GCM',
    msg: 'Encrypted WAL replication synced · zero anomalous egress queries',
  },
  {
    nodeId: 'endpoint-fleet',
    ip: '10.40.12.44',
    mitre: 'EDR-OK',
    msg: 'Fleet posture telemetry nominal · 528 endpoints compliant',
  },
];

export function generateLiveSiemTick(
  state: SocState,
  nowIso = new Date().toISOString(),
  tickIndex = 0,
): SocState {
  const scenario = state.activeScenarioId ? ATTACK_SCENARIOS[state.activeScenarioId] : null;
  let newEvent: SiemEvent;

  if (scenario) {
    const tpl = scenario.siemTemplates[tickIndex % scenario.siemTemplates.length];
    const targetId = scenario.affectedNodeIds[tickIndex % scenario.affectedNodeIds.length];
    const targetNode = state.nodes.find((n) => n.id === targetId);
    newEvent = {
      id: nextEventId(),
      timestamp: formatUtcTime(nowIso),
      sourceIp: tpl.sourceIp,
      targetNodeId: targetId,
      targetNodeName: targetNode?.shortName ?? targetId,
      severity: tpl.severity,
      cvss: tpl.cvss,
      mitreId: tpl.mitreId,
      message: tpl.message,
    };
  } else {
    const ambient = AMBIENT_LOG_ROTATION[tickIndex % AMBIENT_LOG_ROTATION.length];
    const targetNode = state.nodes.find((n) => n.id === ambient.nodeId);
    newEvent = {
      id: nextEventId(),
      timestamp: formatUtcTime(nowIso),
      sourceIp: ambient.ip,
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
    siemEvents: [newEvent, ...state.siemEvents].slice(0, 60),
    metrics: computeTelemetryMetrics(state.nodes, state.activeScenarioId, jitter),
  };
}

export function buildLocalThreatAnalysis(scenarioId: ScenarioId): CopilotAnalysis {
  const scenario = ATTACK_SCENARIOS[scenarioId];
  const nodeNames = scenario.affectedNodeIds
    .map((id) => INITIAL_TOPOLOGY_NODES.find((n) => n.id === id)?.name ?? id)
    .join(' -> ');

  return {
    headline: `${scenario.name} (${scenario.mitreId})`,
    executiveSummary: scenario.executiveAnalysis,
    attackPathNarrative: `Vector path: ${nodeNames}. ${scenario.remediationNotes}`,
    confidence: scenario.isFalsePositive ? 94 : 98,
    engine: 'sentinel-local-engine',
    iocs: [...scenario.iocs],
    recommendedPlaybook: scenario.recommendedPlaybook,
  };
}

export function buildLocalCopilotReply(question: string, state: SocState): string {
  const q = question.toLowerCase();
  const scenario = state.activeScenarioId ? ATTACK_SCENARIOS[state.activeScenarioId] : null;

  if (scenario) {
    const affectedNames = scenario.affectedNodeIds
      .map((id) => INITIAL_TOPOLOGY_NODES.find((n) => n.id === id)?.name ?? id)
      .join(', ');
    const recommendedLabel =
      PLAYBOOK_ACTIONS.find((p) => p.id === scenario.recommendedPlaybook)?.label ??
      scenario.recommendedPlaybook;

    if (q.includes('ioc') || q.includes('ip') || q.includes('hash') || q.includes('port')) {
      const iocSummary = scenario.iocs.map((i) => `${i.label}: ${i.value}`).join(' | ');
      return `Extracted IOCs for ${scenario.name} (${scenario.mitreId}): ${iocSummary}.`;
    }

    if (q.includes('path') || q.includes('lateral') || q.includes('node') || q.includes('impact')) {
      return `Active threat vector entered at ${INITIAL_TOPOLOGY_NODES.find((n) => n.id === scenario.entryNodeId)?.name} and spans [${affectedNames}]. Current system integrity is ${state.metrics.systemIntegrity}% at ${state.metrics.packetsPerSec.toLocaleString()} pkt/s.`;
    }

    if (q.includes('mitigat') || q.includes('fix') || q.includes('playbook') || q.includes('what should')) {
      return `Recommended playbook: "${recommendedLabel}". ${scenario.remediationNotes}`;
    }

    return `${scenario.name} (${scenario.mitreId}, CVSS ${scenario.cvss.toFixed(1)}) is currently active across ${affectedNames}. ${scenario.remediationNotes} Recommended action: ${recommendedLabel}.`;
  }

  if (state.lastIncidentReport && (q.includes('report') || q.includes('last') || q.includes('mitigat'))) {
    const r = state.lastIncidentReport;
    return `Last resolved incident ${r.incidentId} (${r.scenarioName}, ${r.mitreId}) was resolved via "${r.actionTaken}" in ${r.mttrSeconds}s (MTTD ${r.mttdSeconds}s). You can export the full summary as Markdown or JSON from the Copilot panel.`;
  }

  return `Topology posture is NOMINAL across all ${state.nodes.length} monitored nodes (System Integrity ${state.metrics.systemIntegrity}%, throughput ${state.metrics.packetsPerSec.toLocaleString()} pkt/s). Trigger any scenario from the Threat Simulation Dock below to run live 3D attack telemetry and automated playbook analysis.`;
}

export function formatIncidentReportMarkdown(report: IncidentReport): string {
  const iocLines = report.iocs.map((ioc) => `- **${ioc.label}**: \`${ioc.value}\``).join('\n');
  const nodeLines = report.affectedNodes.map((n) => `- ${n}`).join('\n');
  const logLines = report.recentLogs
    .map(
      (log) =>
        `- \`[${log.timestamp}]\` **${log.severity}** (${log.mitreId} · CVSS ${log.cvss.toFixed(1)}) \`${log.sourceIp}\` -> ${log.targetNodeName}: ${log.message}`,
    )
    .join('\n');

  return [
    `# SentinelCore 3D — Incident Response Report`,
    ``,
    `| Field | Value |`,
    `| :--- | :--- |`,
    `| **Incident ID** | \`${report.incidentId}\` |`,
    `| **Generated (UTC)** | ${report.generatedAt} |`,
    `| **Scenario** | ${report.scenarioName} |`,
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
    `## Affected Network Assets`,
    nodeLines,
    ``,
    `## Extracted Indicators of Compromise (IOCs)`,
    iocLines,
    ``,
    `## Correlated SIEM Telemetry Excerpt`,
    logLines,
    ``,
  ].join('\n');
}

export function formatIncidentReportJson(report: IncidentReport): string {
  return JSON.stringify(report, null, 2);
}
