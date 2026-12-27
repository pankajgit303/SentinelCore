export type NodeLayer = 'core' | 'dmz' | 'internal';

export type NodeStatus = 'healthy' | 'warning' | 'critical' | 'shielded' | 'isolated';

export type NodeKind =
  | 'neural-core'
  | 'gateway'
  | 'waf'
  | 'edge-api'
  | 'iam-vault'
  | 'app-cluster'
  | 'k8s-workers'
  | 'endpoint-fleet'
  | 'core-db';

export interface TopologyNode {
  id: string;
  name: string;
  shortName: string;
  role: string;
  layer: NodeLayer;
  kind: NodeKind;
  ip: string;
  subnet: string;
  position: [number, number, number];
  status: NodeStatus;
  health: number; // 0-100
  trafficLoad: number; // 0-100 (%)
  cpu: number; // 0-100 (%)
  memory: number; // 0-100 (%)
  openPorts: number[];
  activeConnections: number;
}

export interface TopologyLink {
  id: string;
  source: string;
  target: string;
  protocol: string;
  baseBandwidthMbps: number;
}

export type ScenarioId =
  | 'ddos'
  | 'credential-stuffing'
  | 'ransomware'
  | 'data-exfiltration'
  | 'false-positive';

export type ThreatLevel = 'NOMINAL' | 'ELEVATED' | 'CRITICAL BREACH';

export type PlaybookId =
  | 'isolate-host'
  | 'deploy-shield'
  | 'revoke-iam'
  | 'dismiss-false-positive';

export interface PlaybookAction {
  id: PlaybookId;
  label: string;
  description: string;
  recommendedFor: ScenarioId[];
}

export interface ThreatIoc {
  label: string;
  value: string;
  category: 'ip' | 'hash' | 'port' | 'mitre' | 'vector';
}

export interface AttackScenario {
  id: ScenarioId;
  name: string;
  shortName: string;
  mitreId: string;
  mitreTactic: string;
  severity: 'warning' | 'critical';
  cvss: number;
  entryNodeId: string;
  affectedNodeIds: string[];
  attackLinkIds: string[];
  attackerIp: string;
  targetPort: number;
  sha256: string;
  isFalsePositive: boolean;
  recommendedPlaybook: PlaybookId;
  summary: string;
  executiveAnalysis: string;
  remediationNotes: string;
  iocs: ThreatIoc[];
  packetMultiplier: number;
  integrityPenalty: number;
  mttdSeconds: number;
  siemTemplates: Array<{
    sourceIp: string;
    severity: 'INFO' | 'WARN' | 'HIGH' | 'CRITICAL';
    cvss: number;
    mitreId: string;
    message: string;
  }>;
}

export interface SiemEvent {
  id: string;
  timestamp: string;
  sourceIp: string;
  targetNodeId: string;
  targetNodeName: string;
  severity: 'INFO' | 'WARN' | 'HIGH' | 'CRITICAL';
  cvss: number;
  mitreId: string;
  message: string;
}

export interface CopilotAnalysis {
  headline: string;
  executiveSummary: string;
  attackPathNarrative: string;
  confidence: number;
  engine: 'gemini-2.5-flash' | 'sentinel-local-engine';
  iocs: ThreatIoc[];
  recommendedPlaybook: PlaybookId;
}

export interface CopilotChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  engine?: 'gemini-2.5-flash' | 'sentinel-local-engine';
}

export interface IncidentReport {
  incidentId: string;
  generatedAt: string;
  scenarioName: string;
  mitreId: string;
  cvss: number;
  severity: 'warning' | 'critical';
  actionTaken: string;
  outcome: 'MITIGATED' | 'DISMISSED_FALSE_POSITIVE' | 'INCORRECT_CONTAINMENT';
  analystAssessment: string;
  affectedNodes: string[];
  iocs: ThreatIoc[];
  mttdSeconds: number;
  mttrSeconds: number;
  executiveAnalysis: string;
  recentLogs: SiemEvent[];
}

export interface TelemetryMetrics {
  packetsPerSec: number;
  activeThreats: number;
  systemIntegrity: number;
  mttdSeconds: number;
}

export type CameraPresetId = 'overview' | 'dmz' | 'vault' | 'focus-threat';

export interface SocState {
  threatLevel: ThreatLevel;
  activeScenarioId: ScenarioId | null;
  mitigatedScenarioId: ScenarioId | null;
  attackStartedAtMs: number | null;
  mitigationEventNonce: number;
  mitigationTargetIds: string[];
  nodes: TopologyNode[];
  attackLinkIds: string[];
  severedLinkIds: string[];
  siemEvents: SiemEvent[];
  metrics: TelemetryMetrics;
  lastIncidentReport: IncidentReport | null;
}

export interface HoverNodeInfo {
  nodeId: string;
  screenX: number;
  screenY: number;
}
