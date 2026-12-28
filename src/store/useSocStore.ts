import { create } from 'zustand';
import { DATA_CENTERS, GEO_HUB_MAP } from '../data/geoData';
import { ATTACK_SCENARIOS, PLAYBOOK_ACTIONS } from '../data/topology';
import {
  buildLiveIncidentReport,
  buildLocalCopilotReply,
  buildLocalThreatAnalysis,
  computeTelemetryMetrics,
  createInitialSocState,
  executePlaybook as runPlaybookEngine,
  formatIncidentReportJson,
  formatIncidentReportMarkdown,
  generateLiveSiemTick,
  restoreBaseline as runRestoreEngine,
  triggerScenario as runScenarioEngine,
} from '../engine/socEngine';
import type {
  AdminPolicySettings,
  CameraPresetId,
  CopilotAnalysis,
  CopilotChatMessage,
  GlobeCameraPresetId,
  GlobeMapStyle,
  HoverNodeInfo,
  PlaybookId,
  ScenarioId,
  SiemEvent,
  SocState,
  SpatialViewMode,
} from '../types/soc';
import {
  fetchVisitorGeoIntel,
  measureLiveEdgeTelemetry,
  traceLiveOsintTarget,
  type EdgeNetworkTelemetry,
  type OsintTraceResult,
  type VisitorGeoIntel,
} from '../services/realGeoIntel';
import { socAudio } from '../utils/audioEngine';
import { formatIST } from '../utils/timeUtils';

export type LeftRailTab = 'intel' | 'siem' | 'inspector';

export interface SocToast {
  id: string;
  tone: 'info' | 'warning' | 'critical' | 'success';
  title: string;
  detail: string;
}

const DEFAULT_ADMIN_POLICY: AdminPolicySettings = {
  autonomousMitigation: false,
  defensePosture: 'zero-trust',
  dataLocalizationLock: false,
  autoRotateGlobe: false,
  show3dLabels: true,
  showRadarSweep: true,
  showSubseaCables: true,
  showSolarTerminator: true,
  packetDensity: 1.0,
  demoAutopilot: false,
  ambientSoundscape: false,
  blockedCountries: [],
};

export interface GlobeCoordinateTarget {
  lat: number;
  lon: number;
  zoom: number;
  pitch?: number;
  label: string;
  nonce: number;
}

function getInitialLeftOpen(): boolean {
  if (typeof window === 'undefined') return true;
  return window.innerWidth >= 1280;
}

function getInitialRightOpen(): boolean {
  if (typeof window === 'undefined') return false;
  return window.innerWidth >= 1536;
}

let analysisAbortController: AbortController | null = null;
const toastTimers = new Map<string, number>();

export interface SocStore {
  socState: SocState;
  viewMode: SpatialViewMode;
  adminPolicy: AdminPolicySettings;

  // Spatial rails & overlays
  leftRailOpen: boolean;
  leftRailTab: LeftRailTab;
  rightRailOpen: boolean;
  cinematicMode: boolean;
  timelineExpanded: boolean;
  replayStepIndex: number | null;

  // Modals & Drawers
  mitreOpen: boolean;
  adminOpen: boolean;
  commandPaletteOpen: boolean;
  inspectedEvent: SiemEvent | null;

  // 3D selection & camera targets
  selectedNodeId: string | null;
  focusNodeNonce: number;
  selectedGeoHubId: string | null;
  focusGeoHubId: string | null;
  focusGeoNonce: number;
  cameraPreset: CameraPresetId;
  cameraPresetNonce: number;
  globeCameraPreset: GlobeCameraPresetId;
  globeCameraNonce: number;
  globeMapStyle: GlobeMapStyle;
  globeCoordTarget: GlobeCoordinateTarget | null;
  hoveredTarget: HoverNodeInfo | null;

  // Real-World Live Geo-Intel & Browser Edge Telemetry
  visitorIntel: VisitorGeoIntel | null;
  visitorIpMasked: boolean;
  edgeTelemetry: EdgeNetworkTelemetry;
  osintTrace: OsintTraceResult | null;
  osintLoading: boolean;
  osintError: string | null;

  // AI SOC Copilot
  copilotAnalysis: CopilotAnalysis | null;
  analyzing: boolean;
  chatMessages: CopilotChatMessage[];
  chatLoading: boolean;

  // Notifications
  toasts: SocToast[];

  // Actions
  pushToast: (tone: SocToast['tone'], title: string, detail: string) => void;
  dismissToast: (id: string) => void;
  setHoveredTarget: (info: HoverNodeInfo | null) => void;
  setViewMode: (mode: SpatialViewMode) => void;
  setLeftRailOpen: (open: boolean) => void;
  setLeftRailTab: (tab: LeftRailTab) => void;
  setRightRailOpen: (open: boolean) => void;
  toggleCinematicMode: () => void;
  toggleAudio: () => void;
  setMitreOpen: (open: boolean) => void;
  setAdminOpen: (open: boolean) => void;
  setCommandPaletteOpen: (open: boolean) => void;
  inspectPacket: (event: SiemEvent | null) => void;
  openLatestPacketInspector: () => void;
  setTimelineExpanded: (expanded: boolean) => void;
  setReplayStepIndex: (index: number | null) => void;

  selectCameraPreset: (preset: CameraPresetId) => void;
  selectGlobeCameraPreset: (preset: GlobeCameraPresetId) => void;
  setGlobeMapStyle: (style: GlobeMapStyle) => void;
  flyToGlobeCoordinates: (
    lat: number,
    lon: number,
    zoom: number,
    label: string,
    pitch?: number,
  ) => void;
  cycleCameraPreset: () => void;
  selectNode: (nodeId: string | null) => void;
  focusGeoHub: (hubId: string) => void;
  drillDownDataCenter: (hubId: string) => void;
  selectGeoHubFrom3D: (hubId: string, drillDown: boolean) => void;

  toggleVisitorIpMasked: () => void;
  refreshVisitorIntel: () => Promise<void>;
  refreshEdgeTelemetry: () => Promise<void>;
  runOsintTrace: (query: string) => Promise<void>;
  clearOsintTrace: () => void;

  updatePolicy: (patch: Partial<AdminPolicySettings>) => void;
  toggleBlockedCountry: (countryCode: string) => void;
  tickSiem: (tickIndex: number) => void;
  triggerScenario: (scenarioId: ScenarioId) => void;
  executePlaybook: (playbookId: PlaybookId) => void;
  restoreBaseline: () => void;
  sendChat: (question: string) => Promise<void>;
  exportReport: (format: 'md' | 'json') => void;
  closeTopOverlay: () => boolean;
}

export const useSocStore = create<SocStore>((set, get) => ({
  socState: createInitialSocState(),
  viewMode: 'global',
  adminPolicy: DEFAULT_ADMIN_POLICY,

  leftRailOpen: getInitialLeftOpen(),
  leftRailTab: 'intel',
  rightRailOpen: getInitialRightOpen(),
  cinematicMode: false,
  timelineExpanded: false,
  replayStepIndex: null,

  mitreOpen: false,
  adminOpen: false,
  commandPaletteOpen: false,
  inspectedEvent: null,

  selectedNodeId: 'sentinel-core',
  focusNodeNonce: 0,
  selectedGeoHubId: 'dc-in-west', // Default selected Protected Data Center: IN-West (Mumbai)
  focusGeoHubId: null,
  focusGeoNonce: 0,
  cameraPreset: 'overview',
  cameraPresetNonce: 0,
  globeCameraPreset: 'india-focus', // Default 3D camera centered on India (21.5°N, 79.0°E)
  globeCameraNonce: 0,
  globeMapStyle: 'satellite',
  globeCoordTarget: null,
  hoveredTarget: null,

  visitorIntel: null,
  visitorIpMasked: true,
  edgeTelemetry: {
    liveRttMs: 16,
    effectiveType: 'WIFI/ETH',
    downlinkMbps: null,
    browserRttMs: null,
    online: true,
    measuredAtMs: Date.now(),
  },
  osintTrace: null,
  osintLoading: false,
  osintError: null,

  copilotAnalysis: null,
  analyzing: false,
  chatLoading: false,
  chatMessages: [
    {
      id: 'msg-welcome',
      role: 'assistant',
      content: `India Sovereign Spatial SOC (v2.5) online across ${DATA_CENTERS.length} protected hubs (Mumbai BFSI, Delhi NCR Gov, Bengaluru Cloud, Hyderabad Vault, Chennai Subsea, Kolkata Grid). CERT-In 6h SLA monitor ready.`,
      timestamp: formatIST(),
      engine: 'sentinel-local-engine',
    },
  ],

  toasts: [],

  pushToast: (tone, title, detail) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    set((s) => ({ toasts: [{ id, tone, title, detail }, ...s.toasts].slice(0, 2) }));
    if (typeof window !== 'undefined') {
      const timer = window.setTimeout(() => {
        toastTimers.delete(id);
        set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
      }, 4200);
      toastTimers.set(id, timer);
    }
  },

  dismissToast: (id) => {
    const timer = toastTimers.get(id);
    if (timer && typeof window !== 'undefined') {
      window.clearTimeout(timer);
      toastTimers.delete(id);
    }
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
  },

  setHoveredTarget: (info) => set({ hoveredTarget: info }),

  setViewMode: (mode) => {
    socAudio.playClick();
    set({ viewMode: mode, hoveredTarget: null });
  },

  setLeftRailOpen: (open) => {
    socAudio.playClick();
    set((s) => ({
      leftRailOpen: open,
      rightRailOpen:
        open && typeof window !== 'undefined' && window.innerWidth < 1024
          ? false
          : s.rightRailOpen,
    }));
  },

  setLeftRailTab: (tab) => {
    socAudio.playClick();
    set({ leftRailTab: tab });
  },

  setRightRailOpen: (open) => {
    socAudio.playClick();
    set((s) => ({
      rightRailOpen: open,
      leftRailOpen:
        open && typeof window !== 'undefined' && window.innerWidth < 1024
          ? false
          : s.leftRailOpen,
    }));
  },

  toggleCinematicMode: () => {
    socAudio.playClick();
    set((s) => ({
      cinematicMode: !s.cinematicMode,
      adminOpen: false,
      mitreOpen: false,
      commandPaletteOpen: false,
    }));
  },

  toggleAudio: () => {
    const next = !get().adminPolicy.ambientSoundscape;
    socAudio.setEnabled(next);
    set((s) => ({
      adminPolicy: { ...s.adminPolicy, ambientSoundscape: next },
    }));
  },

  setMitreOpen: (open) => {
    socAudio.playClick();
    set({
      mitreOpen: open,
      adminOpen: open ? false : get().adminOpen,
      cinematicMode: open ? false : get().cinematicMode,
    });
  },

  setAdminOpen: (open) => {
    socAudio.playClick();
    set({
      adminOpen: open,
      mitreOpen: open ? false : get().mitreOpen,
      cinematicMode: open ? false : get().cinematicMode,
    });
  },

  setCommandPaletteOpen: (open) => {
    socAudio.playClick();
    set({ commandPaletteOpen: open });
  },

  inspectPacket: (event) => {
    socAudio.playClick();
    set({ inspectedEvent: event });
  },

  openLatestPacketInspector: () => {
    socAudio.playClick();
    const events = get().socState.siemEvents;
    const candidate =
      events.find(
        (e) => e.severity === 'CRITICAL' || e.severity === 'HIGH' || e.severity === 'WARN',
      ) ??
      events[0] ??
      null;
    set({ inspectedEvent: candidate });
  },

  setTimelineExpanded: (expanded) => {
    socAudio.playClick();
    set({ timelineExpanded: expanded });
  },

  setReplayStepIndex: (index) => {
    socAudio.playScrubTick();
    set({ replayStepIndex: index });
    if (index === null) return;
    const ev = get().socState.timeline[index];
    if (!ev) return;
    if (get().viewMode === 'global' && ev.hubId) {
      set((s) => ({
        selectedGeoHubId: ev.hubId!,
        focusGeoHubId: ev.hubId!,
        focusGeoNonce: s.focusGeoNonce + 1,
      }));
    } else if (get().viewMode === 'topology' && ev.nodeId) {
      set({ selectedNodeId: ev.nodeId });
    }
  },

  selectCameraPreset: (preset) => {
    socAudio.playClick();
    set((s) => ({
      cameraPreset: preset,
      cameraPresetNonce: s.cameraPresetNonce + 1,
    }));
  },

  selectGlobeCameraPreset: (preset) => {
    socAudio.playClick();
    const updates: Partial<SocStore> = {};
    if (preset === 'west-bfsi') updates.selectedGeoHubId = 'dc-in-west';
    if (preset === 'north-gov') updates.selectedGeoHubId = 'dc-in-north';
    if (preset === 'south-cloud') updates.selectedGeoHubId = 'dc-in-south';

    set((s) => ({
      ...updates,
      globeCameraPreset: preset,
      globeCameraNonce: s.globeCameraNonce + 1,
    }));
  },

  setGlobeMapStyle: (style) => {
    socAudio.playClick();
    set({ globeMapStyle: style });
  },

  flyToGlobeCoordinates: (lat, lon, zoom, label, pitch = 40) => {
    socAudio.playClick();
    set((s) => ({
      viewMode: 'global',
      globeCoordTarget: {
        lat,
        lon,
        zoom,
        pitch,
        label,
        nonce: (s.globeCoordTarget?.nonce ?? 0) + 1,
      },
    }));
  },

  cycleCameraPreset: () => {
    const s = get();
    if (s.viewMode === 'global') {
      const order: GlobeCameraPresetId[] = [
        'india-focus',
        'global-orbit',
        'west-bfsi',
        'north-gov',
        'south-cloud',
        'focus-threat',
      ];
      const idx = order.indexOf(s.globeCameraPreset);
      const next = order[(idx + 1) % order.length];
      s.selectGlobeCameraPreset(next);
    } else {
      const order: CameraPresetId[] = ['overview', 'dmz', 'vault', 'focus-threat'];
      const idx = order.indexOf(s.cameraPreset);
      const next = order[(idx + 1) % order.length];
      s.selectCameraPreset(next);
    }
  },

  selectNode: (nodeId) => {
    socAudio.playClick();
    set((s) => ({
      selectedNodeId: nodeId,
      focusNodeNonce: nodeId ? s.focusNodeNonce + 1 : s.focusNodeNonce,
      leftRailTab: nodeId ? 'inspector' : s.leftRailTab,
      leftRailOpen:
        nodeId && typeof window !== 'undefined' && window.innerWidth >= 1024
          ? true
          : s.leftRailOpen,
    }));
  },

  focusGeoHub: (hubId) => {
    socAudio.playClick();
    set((s) => ({
      selectedGeoHubId: hubId,
      focusGeoHubId: hubId,
      focusGeoNonce: s.focusGeoNonce + 1,
    }));
  },

  drillDownDataCenter: (hubId) => {
    const hub = GEO_HUB_MAP[hubId];
    socAudio.playClick();
    set((s) => ({
      selectedGeoHubId: hubId,
      hoveredTarget: null,
      selectedNodeId: hub?.mappedNodeId ?? s.selectedNodeId,
      viewMode: 'topology',
      cameraPreset: 'overview',
      cameraPresetNonce: s.cameraPresetNonce + 1,
    }));
    if (hub) {
      get().pushToast(
        'info',
        `Sovereign Hub Drill-Down · ${hub.shortName}`,
        `Inspecting internal 3D network for ${hub.city} (${hub.sector ?? hub.asn}).`,
      );
    }
  },

  selectGeoHubFrom3D: (hubId, drillDown) => {
    if (drillDown) {
      get().drillDownDataCenter(hubId);
    } else {
      get().focusGeoHub(hubId);
      set((s) => ({
        leftRailTab: 'inspector',
        leftRailOpen:
          typeof window !== 'undefined' && window.innerWidth >= 1024 ? true : s.leftRailOpen,
      }));
    }
  },

  toggleVisitorIpMasked: () => {
    socAudio.playClick();
    set((s) => ({ visitorIpMasked: !s.visitorIpMasked }));
  },

  refreshVisitorIntel: async () => {
    const intel = await fetchVisitorGeoIntel();
    set({ visitorIntel: intel });
  },

  refreshEdgeTelemetry: async () => {
    const telem = await measureLiveEdgeTelemetry();
    set({ edgeTelemetry: telem });
  },

  clearOsintTrace: () => {
    socAudio.playClick();
    set({ osintTrace: null, osintError: null });
  },

  runOsintTrace: async (query) => {
    const trimmed = query.trim();
    if (!trimmed) return;
    socAudio.playClick();
    set({ osintLoading: true, osintError: null });

    try {
      const trace = await traceLiveOsintTarget(trimmed, get().visitorIntel, formatIST());
      const nearestHub = GEO_HUB_MAP[trace.nearestIndianHubId] ?? DATA_CENTERS[0];

      const osintEvent: SiemEvent = {
        id: `evt-osint-${Date.now()}`,
        timestamp: trace.tracedAtIst,
        sourceIp: trace.resolvedIp,
        sourceCity: trace.city,
        sourceCountryCode: trace.countryCode,
        sourceAsn: trace.asn,
        sourceHubId: trace.nearestIndianHubId,
        targetHubId: trace.nearestIndianHubId,
        targetHubName: nearestHub.name,
        targetNodeId: nearestHub.mappedNodeId ?? 'pub-gateway',
        targetNodeName: 'OSINT Recon Sensor',
        severity: trace.riskPosture === 'EXTERNAL_TRANSIT' ? 'WARN' : 'INFO',
        cvss: trace.riskPosture === 'EXTERNAL_TRANSIT' ? 4.2 : 1.0,
        mitreId: 'T1590',
        message: `Live OSINT Trace: ${trace.query} → ${trace.resolvedIp} (${trace.city}, ${trace.countryCode} · ${trace.asn} · ${trace.org}) · ${trace.distanceKm.toLocaleString()} km (~${trace.estimatedFiberRttMs} ms RTT)`,
      };

      set((s) => ({
        osintTrace: trace,
        osintLoading: false,
        osintError: null,
        viewMode: 'global',
        globeCoordTarget: {
          lat: trace.lat,
          lon: trace.lon,
          zoom: trace.distanceKm < 1200 ? 6.4 : 4.6,
          pitch: 34,
          label: `${trace.query} (${trace.city})`,
          nonce: (s.globeCoordTarget?.nonce ?? 0) + 1,
        },
        socState: {
          ...s.socState,
          siemEvents: [osintEvent, ...s.socState.siemEvents].slice(0, 60),
        },
        chatMessages: [
          ...s.chatMessages,
          {
            id: `osint-usr-${Date.now()}`,
            role: 'user',
            content: `OSINT Trace: ${trace.query}`,
            timestamp: trace.tracedAtIst,
          },
          {
            id: `osint-ai-${Date.now() + 1}`,
            role: 'assistant',
            content: trace.copilotSummary,
            timestamp: trace.tracedAtIst,
            engine: 'sentinel-local-engine',
          },
        ],
      }));

      get().pushToast(
        'success',
        `Live OSINT Trace · ${trace.city}, ${trace.countryCode}`,
        `${trace.query} → ${trace.resolvedIp} (${trace.asn}) · ${trace.distanceKm.toLocaleString()} km · ~${trace.estimatedFiberRttMs} ms fiber RTT.`,
      );

      // Optional async Gemini AI Copilot posture enrichment if server-side key is configured
      try {
        const res = await fetch('/api/copilot/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            question: `Provide a 2-sentence security & DPDP/CERT-In peering assessment for this live OSINT trace: ${trace.copilotSummary}`,
            state: get().socState,
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as {
            reply?: string;
            engine?: 'gemini-2.5-flash' | 'sentinel-local-engine';
          };
          if (data.engine === 'gemini-2.5-flash' && data.reply) {
            set((s) => ({
              chatMessages: [
                ...s.chatMessages,
                {
                  id: `osint-gemini-${Date.now()}`,
                  role: 'assistant',
                  content: data.reply!,
                  timestamp: formatIST(),
                  engine: 'gemini-2.5-flash',
                },
              ],
            }));
          }
        }
      } catch {
        // Local OSINT commentary already posted seamlessly
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to trace target host.';
      set({ osintLoading: false, osintError: msg });
      get().pushToast('warning', 'OSINT Trace Failed', msg);
    }
  },

  updatePolicy: (patch) => {
    socAudio.playClick();
    const prev = get().adminPolicy;
    const next = { ...prev, ...patch };

    if (
      patch.ambientSoundscape !== undefined &&
      patch.ambientSoundscape !== prev.ambientSoundscape
    ) {
      socAudio.setEnabled(patch.ambientSoundscape);
    }

    const activeId = get().socState.activeScenarioId;
    const activeSc = activeId ? ATTACK_SCENARIOS[activeId] : null;
    const nextLocIntercepted =
      Boolean(activeSc?.isOutboundExfiltration) &&
      !activeSc?.isFalsePositive &&
      next.dataLocalizationLock;

    set((s) => {
      let nextSiem = s.socState.siemEvents;
      if (
        patch.dataLocalizationLock === true &&
        !prev.dataLocalizationLock &&
        activeSc?.isOutboundExfiltration
      ) {
        const targetHub = GEO_HUB_MAP[activeSc.targetHubId];
        nextSiem = [
          {
            id: `evt-dpdp-${Date.now()}`,
            timestamp: formatIST(),
            sourceIp: targetHub?.ip ?? '103.21.58.10',
            sourceCity: targetHub?.city ?? 'Mumbai',
            sourceCountryCode: 'IN',
            sourceAsn: targetHub?.asn ?? 'AS55836',
            sourceHubId: activeSc.targetHubId,
            targetHubId: activeSc.targetHubId,
            targetHubName: targetHub?.name ?? activeSc.targetHubId,
            targetNodeId: 'edge-api',
            targetNodeName: 'Banking API',
            severity: 'WARN' as const,
            cvss: activeSc.cvss,
            mitreId: 'DPDP-LOCK',
            message: `Data Localization Lock (India Sovereign) engaged — intercepted outbound PII/UPI egress toward ${activeSc.sourceCountryCode} (${activeSc.sourceAsn})`,
            scenarioId: activeSc.id,
          },
          ...nextSiem,
        ].slice(0, 60);
      }

      return {
        adminPolicy: next,
        socState: {
          ...s.socState,
          siemEvents: nextSiem,
          localizationIntercepted: nextLocIntercepted,
          metrics: computeTelemetryMetrics(
            s.socState.nodes,
            s.socState.activeScenarioId,
            0,
            s.socState.metrics.sparklines,
            next.defensePosture,
            s.socState.geoBlockedOrigin,
            nextLocIntercepted,
          ),
        },
      };
    });

    if (
      patch.dataLocalizationLock !== undefined &&
      patch.dataLocalizationLock !== prev.dataLocalizationLock
    ) {
      get().pushToast(
        patch.dataLocalizationLock ? 'success' : 'info',
        patch.dataLocalizationLock
          ? 'Data Localization Lock Enabled (DPDP / RBI)'
          : 'Data Localization Lock Relaxed',
        patch.dataLocalizationLock
          ? 'Cross-border PII & payment exfiltration arcs leaving Indian hubs will be auto-intercepted.'
          : 'Standard egress DLP monitoring active.',
      );
    }

    if (patch.defensePosture && patch.defensePosture !== prev.defensePosture) {
      get().pushToast(
        'info',
        `Sovereign Posture · ${patch.defensePosture.toUpperCase()}`,
        'Updated 3D perimeter shield domes, risk thresholds, and MTTD latency.',
      );
    }
    if (patch.demoAutopilot === true && !prev.demoAutopilot) {
      get().pushToast(
        'info',
        'Demo Autopilot Engaged',
        'Cycling Indian Sovereign threat scenarios and SOAR mitigations every 12 seconds.',
      );
    }
  },

  toggleBlockedCountry: (countryCode) => {
    socAudio.playClick();
    const prevList = get().adminPolicy.blockedCountries;
    const exists = prevList.includes(countryCode);
    const nextList = exists
      ? prevList.filter((c) => c !== countryCode)
      : [...prevList, countryCode];

    const state = get().socState;
    const activeSc = state.activeScenarioId ? ATTACK_SCENARIOS[state.activeScenarioId] : null;
    const geoBlockedOrigin =
      activeSc !== null &&
      !activeSc.isFalsePositive &&
      nextList.includes(activeSc.sourceCountryCode);

    set((s) => ({
      adminPolicy: { ...s.adminPolicy, blockedCountries: nextList },
      socState: {
        ...s.socState,
        geoBlockedOrigin,
        metrics: computeTelemetryMetrics(
          s.socState.nodes,
          s.socState.activeScenarioId,
          0,
          s.socState.metrics.sparklines,
          s.adminPolicy.defensePosture,
          geoBlockedOrigin,
          s.socState.localizationIntercepted,
        ),
      },
    }));

    get().pushToast(
      exists ? 'info' : 'success',
      exists ? `Geo-IP Unblocked · ${countryCode}` : `Sovereign Geo-Block · ${countryCode}`,
      exists
        ? `Restored standard NIXI/BGP ingress routing for ${countryCode}.`
        : `Cross-border arcs from ${countryCode} are now deflected at the Indian perimeter shield.`,
    );
  },

  tickSiem: (tickIndex) => {
    set((s) => ({
      socState: generateLiveSiemTick(
        s.socState,
        new Date().toISOString(),
        tickIndex,
        s.adminPolicy.defensePosture,
      ),
    }));
  },

  triggerScenario: (scenarioId) => {
    const scenario = ATTACK_SCENARIOS[scenarioId];
    socAudio.playAlert(scenario.isFalsePositive);

    const { adminPolicy } = get();
    const immediate = buildLocalThreatAnalysis(scenarioId);

    set((s) => ({
      socState: runScenarioEngine(
        s.socState,
        scenarioId,
        new Date().toISOString(),
        Date.now(),
        adminPolicy.defensePosture,
        adminPolicy.blockedCountries,
        adminPolicy.dataLocalizationLock,
      ),
      selectedNodeId: scenario.entryNodeId,
      selectedGeoHubId: scenario.targetHubId,
      cameraPreset: 'focus-threat',
      cameraPresetNonce: s.cameraPresetNonce + 1,
      globeCameraPreset: 'focus-threat',
      globeCameraNonce: s.globeCameraNonce + 1,
      rightRailOpen:
        typeof window !== 'undefined' && window.innerWidth >= 1024 ? true : s.rightRailOpen,
      timelineExpanded: true,
      replayStepIndex: null,
      copilotAnalysis: immediate,
      analyzing: true,
    }));

    get().pushToast(
      scenario.isFalsePositive ? 'warning' : 'critical',
      scenario.isFalsePositive
        ? `Festive Load Triage · ${scenario.shortName}`
        : `CERT-In Breach Alert · ${scenario.shortName}`,
      scenario.isFalsePositive
        ? 'Diwali / IPL UPI surge detected — CERT-In 6h SLA exempt pending verification.'
        : `${scenario.sourceCountryCode} · ${scenario.sourceCity} (${scenario.sourceAsn}) → ${GEO_HUB_MAP[scenario.targetHubId]?.name} · CERT-In 6h SLA started.`,
    );

    if (analysisAbortController) {
      analysisAbortController.abort();
    }
    const controller = new AbortController();
    analysisAbortController = controller;

    fetch('/api/copilot/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ scenarioId }),
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : immediate))
      .then((data: CopilotAnalysis) => {
        if (!controller.signal.aborted) {
          set({
            copilotAnalysis: {
              ...immediate,
              ...data,
              reasoningTrace: data.reasoningTrace ?? immediate.reasoningTrace,
              complianceTags: data.complianceTags ?? immediate.complianceTags,
              certInCategory: data.certInCategory ?? immediate.certInCategory,
              regulatoryImpact: data.regulatoryImpact ?? immediate.regulatoryImpact,
            },
          });
        }
      })
      .catch(() => {
        // Deterministic local intelligence fallback already rendered seamlessly
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          set({ analyzing: false });
        }
      });
  },

  executePlaybook: (playbookId) => {
    const playbook = PLAYBOOK_ACTIONS.find((p) => p.id === playbookId);
    const prev = get().socState;
    const next = runPlaybookEngine(
      prev,
      playbookId,
      new Date().toISOString(),
      Date.now(),
      get().adminPolicy.defensePosture,
    );

    const mitigated = prev.activeScenarioId !== null && next.activeScenarioId === null;
    if (mitigated) {
      socAudio.playMitigationShield();
      set({
        socState: next,
        copilotAnalysis: null,
        replayStepIndex: next.timeline.length > 0 ? next.timeline.length - 1 : null,
      });
      get().pushToast(
        'success',
        `SOAR Executed · ${playbook?.label ?? playbookId}`,
        next.lastIncidentReport?.analystAssessment ?? 'Sovereign defense shield deployed.',
      );
    } else {
      set({ socState: next });
      if (prev.activeScenarioId !== null) {
        socAudio.playAlert(false);
        get().pushToast(
          'critical',
          'CERT-In Policy Blocked Override',
          'Verified malicious IOCs remain active. Execute a containment playbook instead.',
        );
      }
    }
  },

  restoreBaseline: () => {
    socAudio.playMitigationShield();
    set((s) => ({
      socState: runRestoreEngine(
        s.socState,
        new Date().toISOString(),
        s.adminPolicy.defensePosture,
      ),
      copilotAnalysis: null,
      replayStepIndex: null,
      timelineExpanded: false,
      selectedNodeId: 'sentinel-core',
      selectedGeoHubId: 'dc-in-west',
      cameraPreset: 'overview',
      cameraPresetNonce: s.cameraPresetNonce + 1,
      globeCameraPreset: 'india-focus',
      globeCameraNonce: s.globeCameraNonce + 1,
    }));
    get().pushToast(
      'info',
      'India Sovereign Baseline Restored',
      `All ${DATA_CENTERS.length} Indian hubs reset to nominal zero-trust posture.`,
    );
  },

  sendChat: async (question) => {
    const trimmed = question.trim();
    if (!trimmed) return;
    socAudio.playClick();
    const userMsg: CopilotChatMessage = {
      id: `usr-${Date.now()}`,
      role: 'user',
      content: trimmed,
      timestamp: formatIST(),
    };
    set((s) => ({
      chatMessages: [...s.chatMessages, userMsg],
      chatLoading: true,
    }));

    const snapshot = get().socState;
    try {
      const res = await fetch('/api/copilot/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: trimmed, state: snapshot }),
      });
      if (!res.ok) throw new Error('Fallback');
      const data = (await res.json()) as {
        reply: string;
        engine: 'gemini-2.5-flash' | 'sentinel-local-engine';
      };
      set((s) => ({
        chatMessages: [
          ...s.chatMessages,
          {
            id: `ai-${Date.now()}`,
            role: 'assistant',
            content: data.reply,
            timestamp: formatIST(),
            engine: data.engine,
          },
        ],
      }));
    } catch {
      const reply = buildLocalCopilotReply(trimmed, snapshot);
      set((s) => ({
        chatMessages: [
          ...s.chatMessages,
          {
            id: `ai-${Date.now()}`,
            role: 'assistant',
            content: reply,
            timestamp: formatIST(),
            engine: 'sentinel-local-engine',
          },
        ],
      }));
    } finally {
      set({ chatLoading: false });
    }
  },

  exportReport: (format) => {
    const { socState } = get();
    const report =
      socState.lastIncidentReport ??
      buildLiveIncidentReport(socState, new Date().toISOString(), Date.now());

    if (!report) {
      get().pushToast(
        'info',
        'No CERT-In Incident Recorded',
        'Trigger a threat simulation first to generate an exportable CERT-In regulatory report.',
      );
      return;
    }

    socAudio.playClick();
    const content =
      format === 'md'
        ? formatIncidentReportMarkdown(report)
        : formatIncidentReportJson(report);
    const mime =
      format === 'md' ? 'text/markdown;charset=utf-8' : 'application/json;charset=utf-8';
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${report.incidentId.toLowerCase()}.${format}`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);

    get().pushToast(
      'success',
      `CERT-In Report Exported (.${format.toUpperCase()})`,
      `Saved ${report.incidentId} mandatory compliance package.`,
    );
  },

  closeTopOverlay: () => {
    const s = get();
    if (s.commandPaletteOpen) {
      set({ commandPaletteOpen: false });
      return true;
    }
    if (s.inspectedEvent) {
      set({ inspectedEvent: null });
      return true;
    }
    if (s.mitreOpen) {
      set({ mitreOpen: false });
      return true;
    }
    if (s.adminOpen) {
      set({ adminOpen: false });
      return true;
    }
    if (s.cinematicMode) {
      set({ cinematicMode: false });
      return true;
    }
    if (s.replayStepIndex !== null) {
      set({ replayStepIndex: null });
      return true;
    }
    return false;
  },
}));
