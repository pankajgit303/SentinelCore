import { useCallback, useEffect, useRef, useState } from 'react';
import { BootPreloader } from './components/hud/BootPreloader';
import { BottomCommandDock } from './components/hud/BottomCommandDock';
import { ForensicTimelineBar } from './components/hud/ForensicTimelineBar';
import { HoverTooltip } from './components/hud/HoverTooltip';
import { KillChainStepper } from './components/hud/KillChainStepper';
import { LeftTacticalRail } from './components/hud/LeftTacticalRail';
import { RightCopilotRail } from './components/hud/RightCopilotRail';
import { TacticalFooter } from './components/hud/TacticalFooter';
import { ToastStack } from './components/hud/ToastStack';
import { TopTelemetryBar } from './components/hud/TopTelemetryBar';
import { ViewportTelemetryFrame } from './components/hud/ViewportTelemetryFrame';
import { AdminPolicyDrawer } from './components/modals/AdminPolicyDrawer';
import { CommandPaletteModal } from './components/modals/CommandPaletteModal';
import { LiveSecurityWorkspaceDrawer } from './components/modals/LiveSecurityWorkspaceDrawer';
import { MitreMatrixDrawer } from './components/modals/MitreMatrixDrawer';
import { PacketInspectorModal } from './components/modals/PacketInspectorModal';
import { ATTACK_SCENARIOS, SCENARIO_LIST } from './data/topology';
import { SpatialCanvas } from './engine/SpatialCanvas';
import { useSocStore } from './store/useSocStore';
import type { CameraTelemetry } from './types/soc';

function shouldSkipPreloader(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return params.get('autostart') === '1';
}

export default function App() {
  const [booting, setBooting] = useState<boolean>(() => !shouldSkipPreloader());
  const [telemetry, setTelemetry] = useState<CameraTelemetry>({
    lat: 21.5,
    lon: 79.0,
    altitudeKm: 8409,
    fps: 60,
  });

  const socState = useSocStore((s) => s.socState);
  const viewMode = useSocStore((s) => s.viewMode);
  const adminPolicy = useSocStore((s) => s.adminPolicy);
  const cinematicMode = useSocStore((s) => s.cinematicMode);
  const selectedNodeId = useSocStore((s) => s.selectedNodeId);
  const focusNodeNonce = useSocStore((s) => s.focusNodeNonce);
  const selectedGeoHubId = useSocStore((s) => s.selectedGeoHubId);
  const focusGeoHubId = useSocStore((s) => s.focusGeoHubId);
  const focusGeoNonce = useSocStore((s) => s.focusGeoNonce);
  const cameraPreset = useSocStore((s) => s.cameraPreset);
  const cameraPresetNonce = useSocStore((s) => s.cameraPresetNonce);
  const globeCameraPreset = useSocStore((s) => s.globeCameraPreset);
  const globeCameraNonce = useSocStore((s) => s.globeCameraNonce);
  const hoveredTarget = useSocStore((s) => s.hoveredTarget);
  const replayStepIndex = useSocStore((s) => s.replayStepIndex);
  const toasts = useSocStore((s) => s.toasts);

  const selectNode = useSocStore((s) => s.selectNode);
  const selectGeoHubFrom3D = useSocStore((s) => s.selectGeoHubFrom3D);
  const setHoveredTarget = useSocStore((s) => s.setHoveredTarget);
  const dismissToast = useSocStore((s) => s.dismissToast);
  const tickSiem = useSocStore((s) => s.tickSiem);
  const executePlaybook = useSocStore((s) => s.executePlaybook);
  const triggerScenario = useSocStore((s) => s.triggerScenario);
  const refreshVisitorIntel = useSocStore((s) => s.refreshVisitorIntel);
  const refreshEdgeTelemetry = useSocStore((s) => s.refreshEdgeTelemetry);
  const refreshThreatFeeds = useSocStore((s) => s.refreshThreatFeeds);

  const tickCountRef = useRef(0);
  const autopilotIndexRef = useRef(0);

  // Auto-collapse tactical rails on tablet/mobile (< 1024px) so 3D Earth stays unobstructed
  useEffect(() => {
    const mql = window.matchMedia('(max-width: 1023px)');
    const handleViewportCheck = () => {
      if (window.innerWidth < 1024 || mql.matches) {
        useSocStore.setState({ leftRailOpen: false, rightRailOpen: false });
      }
    };
    handleViewportCheck();
    window.addEventListener('resize', handleViewportCheck);
    mql.addEventListener('change', handleViewportCheck);
    return () => {
      window.removeEventListener('resize', handleViewportCheck);
      mql.removeEventListener('change', handleViewportCheck);
    };
  }, []);

  // Silent startup IP Geolocation ("LIVE ANALYST TERMINAL"), Live CTI Feeds & Browser Edge RTT
  useEffect(() => {
    void refreshVisitorIntel();
    void refreshEdgeTelemetry();
    void refreshThreatFeeds();
    const rttTimer = window.setInterval(() => {
      void refreshEdgeTelemetry();
    }, 11_000);
    return () => window.clearInterval(rttTimer);
  }, [refreshVisitorIntel, refreshEdgeTelemetry, refreshThreatFeeds]);

  // Live SIEM & Rolling Sparkline Telemetry Ticker
  useEffect(() => {
    const interval = window.setInterval(() => {
      tickCountRef.current += 1;
      tickSiem(tickCountRef.current);
    }, 2600);
    return () => window.clearInterval(interval);
  }, [tickSiem]);

  // Autonomous AI Mitigation (~4.5s auto-neutralization when enabled in SecOps Admin Policy)
  useEffect(() => {
    if (!adminPolicy.autonomousMitigation || !socState.activeScenarioId) return;
    const scenario = ATTACK_SCENARIOS[socState.activeScenarioId];
    const timer = window.setTimeout(() => {
      executePlaybook(scenario.recommendedPlaybook);
    }, 4500);
    return () => window.clearTimeout(timer);
  }, [adminPolicy.autonomousMitigation, socState.activeScenarioId, executePlaybook]);

  // Sovereign Data Localization Lock: auto-intercepts & shields cross-border exfiltration arcs
  useEffect(() => {
    if (!adminPolicy.dataLocalizationLock || !socState.activeScenarioId) return;
    const scenario = ATTACK_SCENARIOS[socState.activeScenarioId];
    if (!scenario.isOutboundExfiltration || scenario.isFalsePositive) return;
    const timer = window.setTimeout(() => {
      executePlaybook('deploy-shield');
    }, 3200);
    return () => window.clearTimeout(timer);
  }, [adminPolicy.dataLocalizationLock, socState.activeScenarioId, executePlaybook]);

  // Demo Autopilot Mode (cycles realistic global threats & AI mitigations every 12s)
  useEffect(() => {
    if (!adminPolicy.demoAutopilot) return;
    let mitigateTimer = 0;

    const cycleNext = () => {
      const sc = SCENARIO_LIST[autopilotIndexRef.current % SCENARIO_LIST.length];
      autopilotIndexRef.current += 1;
      triggerScenario(sc.id);
      window.clearTimeout(mitigateTimer);
      mitigateTimer = window.setTimeout(() => {
        executePlaybook(sc.recommendedPlaybook);
      }, 5400);
    };

    const initialTimer = window.setTimeout(cycleNext, 850);
    const interval = window.setInterval(cycleNext, 12000);
    return () => {
      window.clearTimeout(initialTimer);
      window.clearTimeout(mitigateTimer);
      window.clearInterval(interval);
    };
  }, [adminPolicy.demoAutopilot, triggerScenario, executePlaybook]);

  // Global Tactical Keyboard Shortcuts (Cmd+K, Esc, G, M, P, S, C, R)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        const cur = useSocStore.getState().commandPaletteOpen;
        useSocStore.getState().setCommandPaletteOpen(!cur);
        return;
      }

      if (e.key === 'Escape') {
        const closed = useSocStore.getState().closeTopOverlay();
        if (closed) {
          e.preventDefault();
          return;
        }
        const target = e.target as HTMLElement | null;
        if (
          target &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.isContentEditable)
        ) {
          target.blur();
          return;
        }
        if (window.innerWidth < 1024) {
          useSocStore.setState({ leftRailOpen: false, rightRailOpen: false });
        }
        return;
      }

      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (useSocStore.getState().commandPaletteOpen) return;

      const key = e.key.toLowerCase();
      const store = useSocStore.getState();
      if (key === 'g') {
        e.preventDefault();
        store.setViewMode(store.viewMode === 'global' ? 'topology' : 'global');
      } else if (key === 'm') {
        e.preventDefault();
        store.setMitreOpen(!store.mitreOpen);
      } else if (key === 'p') {
        e.preventDefault();
        store.openLatestPacketInspector();
      } else if (key === 's') {
        e.preventDefault();
        store.setAdminOpen(!store.adminOpen);
      } else if (key === 'c') {
        e.preventDefault();
        store.toggleCinematicMode();
      } else if (key === 'r') {
        e.preventDefault();
        store.restoreBaseline();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleSelectNodeFrom3D = useCallback(
    (nodeId: string) => {
      selectNode(nodeId);
    },
    [selectNode],
  );

  const replayEvent =
    replayStepIndex !== null ? socState.timeline[replayStepIndex] ?? null : null;

  const rootState = cinematicMode
    ? 'cinematic'
    : socState.threatLevel === 'CRITICAL BREACH'
      ? 'critical'
      : socState.threatLevel === 'ELEVATED'
        ? 'elevated'
        : 'nominal';

  return (
    <div
      data-testid="soc-app-root"
      data-state={rootState}
      data-view={viewMode}
      className="relative h-screen w-screen overflow-hidden bg-[#03060C] text-slate-100 select-none"
    >
      {/* Tactical Optical Calibration Preloader */}
      <BootPreloader visible={booting} onComplete={() => setBooting(false)} />

      {/* Dual-View 3D Spatial Engine (View A: Real-World Global Threat Map | View B: Internal Topology) */}
      <SpatialCanvas
        viewMode={viewMode}
        socState={socState}
        adminPolicy={adminPolicy}
        selectedNodeId={selectedNodeId}
        focusNodeNonce={focusNodeNonce}
        selectedGeoHubId={selectedGeoHubId}
        highlightedNodeId={replayEvent?.nodeId ?? null}
        highlightedHubId={replayEvent?.hubId ?? null}
        focusGeoHubId={focusGeoHubId}
        focusGeoNonce={focusGeoNonce}
        cameraPreset={cameraPreset}
        cameraPresetNonce={cameraPresetNonce}
        globeCameraPreset={globeCameraPreset}
        globeCameraNonce={globeCameraNonce}
        onSelectNode={handleSelectNodeFrom3D}
        onSelectGeoHub={selectGeoHubFrom3D}
        onHoverNode={setHoveredTarget}
        onTelemetry={setTelemetry}
      />

      {/* Deep Space Obsidian Radial Vignette & Edge Telemetry Coordinate Ticks */}
      <div className="viewport-vignette pointer-events-none fixed inset-0 z-10" aria-hidden="true" />
      <ViewportTelemetryFrame
        telemetry={telemetry}
        viewMode={viewMode}
        cinematicMode={cinematicMode}
      />

      {/* Floating Top Telemetry Bar */}
      <TopTelemetryBar />

      {/* Interactive Live Cyber Kill-Chain Stepper & Forensic Replay Scrubber */}
      <KillChainStepper />
      <ForensicTimelineBar />

      {/* Non-Intrusive Toast Notifications & 3D Raycast Hover Card */}
      <ToastStack toasts={toasts} onDismiss={dismissToast} />
      {!booting && (
        <HoverTooltip
          hoveredTarget={hoveredTarget}
          nodes={socState.nodes}
          blockedCountries={adminPolicy.blockedCountries}
        />
      )}

      {/* Floating Collapsible Left & Right Tactical Rails */}
      <LeftTacticalRail />
      <RightCopilotRail />

      {/* Sleek Bottom Floating Command Dock + Clean Attribution Footer */}
      <BottomCommandDock />
      <TacticalFooter />

      {/* Interactive Next-Gen SOC Modals & Slide-Over Drawers */}
      <PacketInspectorModal />
      <MitreMatrixDrawer />
      <AdminPolicyDrawer />
      <LiveSecurityWorkspaceDrawer />
      <CommandPaletteModal />
    </div>
  );
}
