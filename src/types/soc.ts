export type SpatialViewMode = 'global' | 'topology';

export type OperationMode = 'live-intel' | 'simulation-lab';

export type LiveToolsTab = 'domain-audit' | 'log-analyzer' | 'threat-feeds';

export type GlobeMapStyle = 'satellite' | 'tactical-dark' | 'hybrid';

export type DefensePosture = 'standard' | 'zero-trust' | 'lockdown';

export type IndianComplianceFramework =
  | 'CERT-In 6h Directive'
  | 'NCIIPC CII'
  | 'RBI CSF'
  | 'DPDP Act 2023';

export type KillChainPhaseId =
  | 'recon'
  | 'initial-access'
  | 'execution-lateral'
  | 'exfiltration'
  | 'contained';

export interface AdminPolicySettings {
  autonomousMitigation: boolean;
  defensePosture: DefensePosture;
  dataLocalizationLock: boolean; // India Sovereign DPDP / RBI cross-border egress lock
  autoRotateGlobe: boolean;
  show3dLabels: boolean;
  showRadarSweep: boolean;
  showSubseaCables: boolean;
  showSolarTerminator: boolean;
  packetDensity: number; // 0.4 to 1.8
  demoAutopilot: boolean;
  ambientSoundscape: boolean;
  blockedCountries: string[]; // ISO-3166 alpha-2 codes blocked at the Indian sovereign perimeter
}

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

export type GeoHubType = 'datacenter' | 'origin';

export interface GeoHub {
  id: string;
  name: string;
  shortName: string;
  city: string;
  countryCode: string;
  country: string;
  region: 'India Sovereign' | 'Americas' | 'EMEA' | 'APAC';
  sector?: string;
  lat: number;
  lon: number;
  type: GeoHubType;
  ip: string;
  asn: string;
  mappedNodeId?: string;
}

export interface GeoArcDefinition {
  id: string;
  sourceHubId: string;
  targetHubId: string;
  protocol: string;
}

export type ScenarioId =
  | 'ddos'
  | 'credential-stuffing'
  | 'ransomware'
  | 'data-exfiltration'
  | 'phishing'
  | 'subsea-c2'
  | 'false-positive';

export type ThreatLevel = 'NOMINAL' | 'ELEVATED' | 'CRITICAL BREACH';

export type PlaybookId =
  | 'geo-block-asn'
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
  category: 'ip' | 'hash' | 'port' | 'mitre' | 'vector' | 'asn' | 'cve';
}

export type PayloadSignature =
  | 'syn-flood'
  | 'credential-spray'
  | 'smb-psexec'
  | 'c2-exfil'
  | 'phishing-macro'
  | 'subsea-c2-beacon'
  | 'benign-festive';

export interface AttackScenario {
  id: ScenarioId;
  name: string;
  shortName: string;
  mitreId: string;
  mitreTactic: string;
  techniqueIds: string[];
  cve?: string;
  severity: 'warning' | 'critical';
  cvss: number;
  entryNodeId: string;
  affectedNodeIds: string[];
  attackLinkIds: string[];
  originHubId: string;
  secondaryOriginHubIds: string[];
  targetHubId: string;
  secondaryTargetHubId?: string;
  isOutboundExfiltration?: boolean;
  certInCategory: string;
  complianceTags: IndianComplianceFramework[];
  regulatoryImpact: string;
  sourceCity: string;
  sourceCountryCode: string;
  sourceAsn: string;
  killChainStage: 1 | 2 | 3 | 4;
  attackerIp: string;
  targetPort: number;
  protocol: 'TCP' | 'UDP';
  payloadSignature: PayloadSignature;
  sha256: string;
  isFalsePositive: boolean;
  recommendedPlaybook: PlaybookId;
  summary: string;
  executiveAnalysis: string;
  remediationNotes: string;
  iocs: ThreatIoc[];
  packetMultiplier: number;
  trafficSpikeGbps: number;
  riskIndexSpike: number;
  integrityPenalty: number;
  mttdSeconds: number;
  siemTemplates: Array<{
    sourceIp: string;
    sourceCity: string;
    sourceCountryCode: string;
    sourceAsn: string;
    sourceHubId: string;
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
  sourceCity: string;
  sourceCountryCode: string;
  sourceAsn: string;
  sourceHubId: string;
  targetHubId: string;
  targetHubName: string;
  targetNodeId: string;
  targetNodeName: string;
  severity: 'INFO' | 'WARN' | 'HIGH' | 'CRITICAL';
  cvss: number;
  mitreId: string;
  message: string;
  scenarioId?: ScenarioId;
}

export type TimelineEventKind =
  | 'recon'
  | 'detect'
  | 'hop'
  | 'ioc'
  | 'escalate'
  | 'contain'
  | 'block';

export interface TimelineEvent {
  id: string;
  offsetSec: number;
  phase: KillChainPhaseId;
  kind: TimelineEventKind;
  title: string;
  detail: string;
  nodeId?: string;
  hubId?: string;
}

export interface CopilotAnalysis {
  headline: string;
  executiveSummary: string;
  attackPathNarrative: string;
  confidence: number;
  engine: 'gemini-2.5-flash' | 'sentinel-local-engine';
  originLabel: string;
  targetDataCenter: string;
  certInCategory: string;
  complianceTags: IndianComplianceFramework[];
  regulatoryImpact: string;
  iocs: ThreatIoc[];
  recommendedPlaybook: PlaybookId;
  reasoningTrace: string[];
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
  generatedAtIst: string;
  discoveryTimeIst: string;
  containmentTimeIst: string;
  certInCategory: string;
  complianceTags: IndianComplianceFramework[];
  slaDeadlineStatus: string;
  dpdpRbiImpactSummary: string;
  scenarioName: string;
  mitreId: string;
  cvss: number;
  severity: 'warning' | 'critical';
  originLocation: string;
  sourceAsn: string;
  targetDataCenter: string;
  affectedHubSector: string;
  actionTaken: string;
  outcome:
    | 'MITIGATED'
    | 'DISMISSED_FALSE_POSITIVE'
    | 'INCORRECT_CONTAINMENT'
    | 'ACTIVE_INVESTIGATION';
  analystAssessment: string;
  affectedNodes: string[];
  iocs: ThreatIoc[];
  mttdSeconds: number;
  mttrSeconds: number;
  executiveAnalysis: string;
  recentLogs: SiemEvent[];
  timeline: TimelineEvent[];
}

export interface TelemetrySparklines {
  trafficGbps: number[];
  riskIndex: number[];
  blockedPerMin: number[];
  mttdSeconds: number[];
}

export interface TelemetryMetrics {
  packetsPerSec: number;
  globalTrafficGbps: number;
  threatRiskIndex: number; // 0-100
  blockedPerMin: number;
  activeThreats: number;
  systemIntegrity: number;
  mttdSeconds: number;
  sparklines: TelemetrySparklines;
}

export type CameraPresetId = 'overview' | 'dmz' | 'vault' | 'focus-threat';

export type GlobeCameraPresetId =
  | 'india-focus'
  | 'global-orbit'
  | 'west-bfsi'
  | 'north-gov'
  | 'south-cloud'
  | 'focus-threat';

export interface SocState {
  threatLevel: ThreatLevel;
  activeScenarioId: ScenarioId | null;
  mitigatedScenarioId: ScenarioId | null;
  resolvedScenarioIds: ScenarioId[];
  attackStartedAtMs: number | null;
  certInSlaStartedAtMs: number | null; // Live 6-hour CERT-In SLA timer (null for nominal or false positive)
  killChainStep: number; // 0 = idle, 1..4 = active phases, 5 = contained
  mitigationEventNonce: number;
  mitigationTargetIds: string[];
  mitigationHubId: string | null;
  nodes: TopologyNode[];
  attackLinkIds: string[];
  severedLinkIds: string[];
  siemEvents: SiemEvent[];
  metrics: TelemetryMetrics;
  timeline: TimelineEvent[];
  timelineScenarioId: ScenarioId | null;
  geoBlockedOrigin: boolean;
  localizationIntercepted: boolean;
  lastIncidentReport: IncidentReport | null;
}

export interface HoverNodeInfo {
  kind: 'topology' | 'geo';
  id: string;
  screenX: number;
  screenY: number;
}

export interface CameraTelemetry {
  lat: number;
  lon: number;
  altitudeKm: number;
  fps: number;
  zoom?: number;
}

export interface CisaKevVulnerability {
  cveID: string;
  vendorProject: string;
  product: string;
  vulnerabilityName: string;
  dateAdded: string;
  dueDate: string;
  requiredAction: string;
  knownRansomwareCampaignUse: string;
}

export interface FeodoC2Entry {
  ip_address: string;
  port: number;
  malware: string;
  status: string;
  country: string;
  as_number: number | null;
  as_name: string;
  first_seen: string;
  last_online: string;
  lat: number;
  lon: number;
}

export interface ThreatFeedsPayload {
  fetchedAtIst: string;
  cachedUntilMs: number;
  kevSource: 'live-cisa' | 'fallback-snapshot';
  feodoSource: 'live-abusech' | 'fallback-snapshot';
  abuseIpDbEnabled: boolean;
  cisaKev: CisaKevVulnerability[];
  feodoC2: FeodoC2Entry[];
}

export interface SecurityHeaderCheck {
  header: string;
  label: string;
  present: boolean;
  value: string | null;
  pointsEarned: number;
  maxPoints: number;
  status: 'pass' | 'warn' | 'fail';
  recommendation: string;
}

export interface TlsInspectionResult {
  supported: boolean;
  protocol: string | null;
  cipher: string | null;
  issuer: string | null;
  subjectCn: string | null;
  sanCount: number;
  validFrom: string | null;
  validTo: string | null;
  daysRemaining: number | null;
  authorized: boolean;
}

export interface DnsSecurityResult {
  aRecords: string[];
  aaaaRecords: string[];
  mxRecords: string[];
  spfPresent: boolean;
  spfRecord: string | null;
  dmarcPresent: boolean;
  dmarcRecord: string | null;
}

export type SecurityGrade = 'A+' | 'A' | 'B' | 'C' | 'D' | 'F';

export interface DomainAuditReport {
  domain: string;
  scannedAtIst: string;
  reachable: boolean;
  finalUrl: string;
  httpStatus: number | null;
  latencyMs: number;
  serverBanner: string | null;
  score: number;
  grade: SecurityGrade;
  resolvedIp: string | null;
  serverGeo: {
    city: string;
    country: string;
    countryCode: string;
    lat: number;
    lon: number;
    isp: string;
    asn: string;
  } | null;
  tls: TlsInspectionResult;
  dns: DnsSecurityResult;
  headers: SecurityHeaderCheck[];
  remediationSnippets: {
    vercelJson: string;
    nginxConf: string;
  };
}
