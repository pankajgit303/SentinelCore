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
  formatUtcTime,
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
  HoverNodeInfo,
  PlaybookId,
  ScenarioId,
  SiemEvent,
  SocState,
  SpatialViewMode,
} from '../types/soc';
import { socAudio } from '../utils/audioEngine';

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
  autoRotateGlobe: true,
  show3dLabels: true,
  showRadarSweep: true,
  packetDensity: 1.0,
  demoAutopilot: false,
  ambientSoundscape: false,
  blockedCountries: [],
};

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
  hoveredTarget: HoverNodeInfo | null;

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
  cycleCameraPreset: () => void;
  selectNode: (nodeId: string | null) => void;
  focusGeoHub: (hubId: string) => void;
  drillDownDataCenter: (hubId: string) => void;
  selectGeoHubFrom3D: (hubId: string, drillDown: boolean) => void;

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
  selectedGeoHubId: 'dc-eu-central',
  focusGeoHubId: null,
  focusGeoNonce: 0,
  cameraPreset: 'overview',
  cameraPresetNonce: 0,
  globeCameraPreset: 'global-orbit',
  globeCameraNonce: 0,
  hoveredTarget: null,

  copilotAnalysis: null,
  analyzing: false,
  chatLoading: false,
  chatMessages: [
    {
      id: 'msg-welcome',
      role: 'assistant',
      content: `SentinelCore 3D v2.0 online across ${DATA_CENTERS.length} Global Data Centers. Click any glowing Data Center beacon to fly into internal topology, press ⌘K for quick commands, or trigger a live threat simulation below.`,
      timestamp: formatUtcTime(new Date().toISOString()),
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
      events.find((e) => e.severity === 'CRITICAL' || e.severity === 'HIGH' || e.severity === 'WARN') ??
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
    set((s) => ({
      globeCameraPreset: preset,
      globeCameraNonce: s.globeCameraNonce + 1,
    }));
  },

  cycleCameraPreset: () => {
    const s = get();
    if (s.viewMode === 'global') {
      const order: GlobeCameraPresetId[] = [
        'global-orbit',
        'americas',
        'emea',
        'apac',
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
        `Topology Drill-Down · ${hub.shortName}`,
        `Entered internal 3D architecture for ${hub.city} (${hub.asn}).`,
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

  updatePolicy: (patch) => {
    socAudio.playClick();
    const prev = get().adminPolicy;
    const next = { ...prev, ...patch };

    if (patch.ambientSoundscape !== undefined && patch.ambientSoundscape !== prev.ambientSoundscape) {
      socAudio.setEnabled(patch.ambientSoundscape);
    }

    set((s) => ({
      adminPolicy: next,
      socState:
        patch.defensePosture && patch.defensePosture !== prev.defensePosture
          ? {
              ...s.socState,
              metrics: computeTelemetryMetrics(
                s.socState.nodes,
                s.socState.activeScenarioId,
                0,
                s.socState.metrics.sparklines,
                next.defensePosture,
                s.socState.geoBlockedOrigin,
              ),
            }
          : s.socState,
    }));

    if (patch.defensePosture && patch.defensePosture !== prev.defensePosture) {
      get().pushToast(
        'info',
        `Defense Posture · ${patch.defensePosture.toUpperCase()}`,
        'Updated 3D perimeter shield domes, risk thresholds, and MTTD latency.',
      );
    }
    if (patch.demoAutopilot === true && !prev.demoAutopilot) {
      get().pushToast(
        'info',
        'Demo Autopilot Engaged',
        'Cycling global cyber threats and AI SOAR mitigations every 12 seconds.',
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
      activeSc !== null && !activeSc.isFalsePositive && nextList.includes(activeSc.sourceCountryCode);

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
        ),
      },
    }));

    get().pushToast(
      exists ? 'info' : 'success',
      exists ? `Geo-IP Unblocked · ${countryCode}` : `Geo-IP Perimeter Block · ${countryCode}`,
      exists
        ? `Restored standard BGP ingress routing for ${countryCode}.`
        : `Inbound arcs from ${countryCode} are now deflected at the orbital zero-trust shield.`,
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
        ? `Anomaly Triage · ${scenario.shortName}`
        : `Breach Detected · ${scenario.name}`,
      `${scenario.sourceCountryCode} · ${scenario.sourceCity} (${scenario.sourceAsn}) · ${scenario.mitreId}`,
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
        `Playbook Executed · ${playbook?.label ?? playbookId}`,
        next.lastIncidentReport?.analystAssessment ?? 'Hexagonal defense shield deployed.',
      );
    } else {
      set({ socState: next });
      if (prev.activeScenarioId !== null) {
        socAudio.playAlert(false);
        get().pushToast(
          'critical',
          'False-Positive Override Rejected',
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
      cameraPreset: 'overview',
      cameraPresetNonce: s.cameraPresetNonce + 1,
      globeCameraPreset: 'global-orbit',
      globeCameraNonce: s.globeCameraNonce + 1,
    }));
    get().pushToast(
      'info',
      'Nominal Baseline Restored',
      `All ${DATA_CENTERS.length} Data Centers and 9 internal zones reset to zero-trust baseline.`,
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
      timestamp: formatUtcTime(new Date().toISOString()),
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
            timestamp: formatUtcTime(new Date().toISOString()),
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
            timestamp: formatUtcTime(new Date().toISOString()),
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
        'No Incident Recorded Yet',
        'Trigger any threat simulation first to generate an exportable executive incident report.',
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
    anchor.download = `sentinelcore-${report.incidentId.toLowerCase()}.${format}`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);

    get().pushToast(
      'success',
      `Report Exported (.${format.toUpperCase()})`,
      `Downloaded ${report.incidentId} executive incident report.`,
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
