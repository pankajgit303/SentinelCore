import { useCallback, useEffect, useRef, useState } from 'react';
import { GEO_HUB_MAP } from './data/geoData';
import { ATTACK_SCENARIOS, PLAYBOOK_ACTIONS, SCENARIO_LIST } from './data/topology';
import {
  buildLocalCopilotReply,
  buildLocalThreatAnalysis,
  computeTelemetryMetrics,
  createInitialSocState,
  executePlaybook,
  formatIncidentReportJson,
  formatIncidentReportMarkdown,
  formatUtcTime,
  generateLiveSiemTick,
  restoreBaseline,
  triggerScenario,
} from './engine/socEngine';
import { AdminPolicyDrawer } from './components/AdminPolicyDrawer';
import { BootPreloader } from './components/BootPreloader';
import { BottomControlDock } from './components/BottomControlDock';
import { CopilotPanel } from './components/CopilotPanel';
import { KillChainBar } from './components/KillChainBar';
import { LeftTelemetryPanel, type LeftPanelTab } from './components/LeftTelemetryPanel';
import { ToastStack, type SocToast } from './components/ToastStack';
import { TopTelemetryBar } from './components/TopTelemetryBar';
import { TopologyCanvas } from './components/TopologyCanvas';
import type {
  AdminPolicySettings,
  CameraPresetId,
  CopilotAnalysis,
  CopilotChatMessage,
  GlobeCameraPresetId,
  HoverNodeInfo,
  PlaybookId,
  ScenarioId,
  SocState,
  SpatialViewMode,
} from './types/soc';
import { socAudio } from './utils/audioEngine';

function shouldSkipPreloader(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return params.get('autostart') === '1';
}

function getInitialPanelsOpen(): boolean {
  if (typeof window === 'undefined') return true;
  return window.innerWidth >= 1280;
}

const DEFAULT_ADMIN_POLICY: AdminPolicySettings = {
  autonomousMitigation: false,
  defensePosture: 'zero-trust',
  autoRotateGlobe: true,
  show3dLabels: true,
  showRadarSweep: true,
  packetDensity: 1.0,
  demoAutopilot: false,
};

export default function App() {
  const [booting, setBooting] = useState<boolean>(() => !shouldSkipPreloader());
  const [viewMode, setViewMode] = useState<SpatialViewMode>('global');
  const [socState, setSocState] = useState<SocState>(() => createInitialSocState());
  const [adminPolicy, setAdminPolicy] = useState<AdminPolicySettings>(DEFAULT_ADMIN_POLICY);
  const [adminOpen, setAdminOpen] = useState<boolean>(false);

  const [selectedNodeId, setSelectedNodeId] = useState<string | null>('sentinel-core');
  const [selectedGeoHubId, setSelectedGeoHubId] = useState<string | null>('dc-eu-central');
  const [focusGeoHubId, setFocusGeoHubId] = useState<string | null>(null);
  const [focusGeoNonce, setFocusGeoNonce] = useState<number>(0);

  const [hoveredTarget, setHoveredTarget] = useState<HoverNodeInfo | null>(null);
  const [leftTab, setLeftTab] = useState<LeftPanelTab>('intel');
  const [leftOpen, setLeftOpen] = useState<boolean>(() => getInitialPanelsOpen());
  const [rightOpen, setRightOpen] = useState<boolean>(() => getInitialPanelsOpen());
  const [cinematicMode, setCinematicMode] = useState<boolean>(false);
  const [audioEnabled, setAudioEnabled] = useState<boolean>(false);

  const [cameraPreset, setCameraPreset] = useState<CameraPresetId>('overview');
  const [cameraPresetNonce, setCameraPresetNonce] = useState<number>(0);
  const [globeCameraPreset, setGlobeCameraPreset] = useState<GlobeCameraPresetId>('global-orbit');
  const [globeCameraNonce, setGlobeCameraNonce] = useState<number>(0);

  const [copilotAnalysis, setCopilotAnalysis] = useState<CopilotAnalysis | null>(null);
  const [analyzing, setAnalyzing] = useState<boolean>(false);
  const [chatLoading, setChatLoading] = useState<boolean>(false);
  const [toasts, setToasts] = useState<SocToast[]>([]);
  const [chatMessages, setChatMessages] = useState<CopilotChatMessage[]>(() => [
    {
      id: 'msg-welcome',
      role: 'assistant',
      content:
        'SentinelCore 3D Global Threat Map is live across 5 Data Centers. Click any glowing Data Center beacon to drill down into internal topology, or launch a live attack simulation below.',
      timestamp: formatUtcTime(new Date().toISOString()),
      engine: 'sentinel-local-engine',
    },
  ]);

  const tickCountRef = useRef(0);
  const autopilotIndexRef = useRef(0);
  const analysisAbortRef = useRef<AbortController | null>(null);
  const toastTimersRef = useRef<Map<string, number>>(new Map());
  const policyRef = useRef(adminPolicy);
  policyRef.current = adminPolicy;

  const dismissToast = useCallback((id: string) => {
    const timer = toastTimersRef.current.get(id);
    if (timer) {
      window.clearTimeout(timer);
      toastTimersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (tone: SocToast['tone'], title: string, detail: string) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [{ id, tone, title, detail }, ...prev].slice(0, 2));
      const timer = window.setTimeout(() => {
        toastTimersRef.current.delete(id);
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4200);
      toastTimersRef.current.set(id, timer);
    },
    [],
  );

  // Clean up toast timers on unmount
  useEffect(() => {
    const timers = toastTimersRef.current;
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      timers.clear();
    };
  }, []);

  // Auto-collapse sidebars cleanly below 1280px
  useEffect(() => {
    const onResize = () => {
      if (window.innerWidth < 1280) {
        setLeftOpen(false);
        setRightOpen(false);
      }
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Live SIEM & Geo Threat Intel telemetry ticker + rolling sparklines
  useEffect(() => {
    const interval = window.setInterval(() => {
      tickCountRef.current += 1;
      setSocState((prev) =>
        generateLiveSiemTick(
          prev,
          new Date().toISOString(),
          tickCountRef.current,
          policyRef.current.defensePosture,
        ),
      );
    }, 2600);
    return () => window.clearInterval(interval);
  }, []);

  const handleUpdatePolicy = useCallback(
    (patch: Partial<AdminPolicySettings>) => {
      socAudio.playClick();
      setAdminPolicy((prev) => {
        const next = { ...prev, ...patch };
        if (patch.defensePosture && patch.defensePosture !== prev.defensePosture) {
          setSocState((s) => ({
            ...s,
            metrics: computeTelemetryMetrics(
              s.nodes,
              s.activeScenarioId,
              0,
              s.metrics.sparklines,
              next.defensePosture,
            ),
          }));
          pushToast(
            'info',
            `Defense Posture · ${patch.defensePosture.toUpperCase()}`,
            'Updated 3D perimeter shield domes, risk thresholds, and autonomous response latency.',
          );
        }
        if (patch.demoAutopilot === true) {
          pushToast(
            'info',
            'Demo Autopilot Activated',
            'Cycling global threat scenarios and AI mitigations every 12 seconds.',
          );
        }
        return next;
      });
    },
    [pushToast],
  );

  const handleToggleAudio = useCallback(() => {
    setAudioEnabled((prev) => {
      const next = !prev;
      socAudio.setEnabled(next);
      return next;
    });
  }, []);

  const handleToggleCinematic = useCallback(() => {
    socAudio.playClick();
    setAdminOpen(false);
    setCinematicMode((prev) => !prev);
  }, []);

  const handleChangeViewMode = useCallback((mode: SpatialViewMode) => {
    socAudio.playClick();
    setHoveredTarget(null);
    setViewMode(mode);
  }, []);

  const handleSelectCamera = useCallback((preset: CameraPresetId) => {
    socAudio.playClick();
    setCameraPreset(preset);
    setCameraPresetNonce((n) => n + 1);
  }, []);

  const handleSelectGlobeCamera = useCallback((preset: GlobeCameraPresetId) => {
    socAudio.playClick();
    setGlobeCameraPreset(preset);
    setGlobeCameraNonce((n) => n + 1);
  }, []);

  const handleSelectNode = useCallback((nodeId: string) => {
    socAudio.playClick();
    setSelectedNodeId(nodeId);
    setLeftTab('inspector');
    if (window.innerWidth >= 1280) {
      setLeftOpen(true);
    }
  }, []);

  const handleFocusGeoHub = useCallback((hubId: string) => {
    socAudio.playClick();
    setSelectedGeoHubId(hubId);
    setFocusGeoHubId(hubId);
    setFocusGeoNonce((n) => n + 1);
  }, []);

  const handleDrillDownDataCenter = useCallback(
    (hubId: string) => {
      const hub = GEO_HUB_MAP[hubId];
      socAudio.playClick();
      setSelectedGeoHubId(hubId);
      setHoveredTarget(null);
      if (hub?.mappedNodeId) {
        setSelectedNodeId(hub.mappedNodeId);
      }
      setViewMode('topology');
      setCameraPreset('overview');
      setCameraPresetNonce((n) => n + 1);
      if (hub) {
        pushToast(
          'info',
          `Drilled Down · ${hub.name}`,
          `Inspecting internal enterprise topology for ${hub.city} (${hub.asn}).`,
        );
      }
    },
    [pushToast],
  );

  const handleSelectGeoHubFrom3D = useCallback(
    (hubId: string, drillDown: boolean) => {
      if (drillDown) {
        handleDrillDownDataCenter(hubId);
      } else {
        handleFocusGeoHub(hubId);
        setLeftTab('inspector');
        if (window.innerWidth >= 1280) {
          setLeftOpen(true);
        }
      }
    },
    [handleDrillDownDataCenter, handleFocusGeoHub],
  );

  const handleTriggerScenario = useCallback(
    (scenarioId: ScenarioId) => {
      const scenario = ATTACK_SCENARIOS[scenarioId];
      socAudio.playAlert(scenario.isFalsePositive);

      setSocState((prev) =>
        triggerScenario(
          prev,
          scenarioId,
          new Date().toISOString(),
          Date.now(),
          policyRef.current.defensePosture,
        ),
      );
      setSelectedNodeId(scenario.entryNodeId);
      setSelectedGeoHubId(scenario.targetHubId);

      setCameraPreset('focus-threat');
      setCameraPresetNonce((n) => n + 1);
      setGlobeCameraPreset('focus-threat');
      setGlobeCameraNonce((n) => n + 1);

      pushToast(
        scenario.isFalsePositive ? 'warning' : 'critical',
        scenario.isFalsePositive
          ? `Anomaly Alert · ${scenario.shortName}`
          : `Breach Detected · ${scenario.name}`,
        `${scenario.sourceCountryCode} · ${scenario.sourceCity} (${scenario.sourceAsn}) · ${scenario.mitreId} — ${scenario.summary}`,
      );

      if (window.innerWidth >= 1280) {
        setRightOpen(true);
      }

      const immediate = buildLocalThreatAnalysis(scenarioId);
      setCopilotAnalysis(immediate);
      setAnalyzing(true);

      if (analysisAbortRef.current) {
        analysisAbortRef.current.abort();
      }
      const controller = new AbortController();
      analysisAbortRef.current = controller;

      fetch('/api/copilot/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scenarioId }),
        signal: controller.signal,
      })
        .then((res) => (res.ok ? res.json() : immediate))
        .then((data: CopilotAnalysis) => {
          if (!controller.signal.aborted) {
            setCopilotAnalysis(data);
          }
        })
        .catch(() => {
          // Local intelligence engine already rendered seamlessly
        })
        .finally(() => {
          if (!controller.signal.aborted) {
            setAnalyzing(false);
          }
        });
    },
    [pushToast],
  );

  const handleExecutePlaybook = useCallback(
    (playbookId: PlaybookId) => {
      const playbook = PLAYBOOK_ACTIONS.find((p) => p.id === playbookId);
      setSocState((prev) => {
        const next = executePlaybook(
          prev,
          playbookId,
          new Date().toISOString(),
          Date.now(),
          policyRef.current.defensePosture,
        );
        const mitigated = prev.activeScenarioId !== null && next.activeScenarioId === null;
        if (mitigated) {
          socAudio.playMitigationShield();
          setCopilotAnalysis(null);
          pushToast(
            'success',
            `Playbook Executed · ${playbook?.label ?? playbookId}`,
            next.lastIncidentReport?.analystAssessment ??
              'Zero-trust shield deployed and baseline integrity restored.',
          );
        } else if (prev.activeScenarioId !== null) {
          socAudio.playAlert(false);
          pushToast(
            'critical',
            'False-Positive Override Blocked',
            'Verified malicious IOCs remain active. Execute a containment playbook instead.',
          );
        }
        return next;
      });
    },
    [pushToast],
  );

  const handleRestoreBaseline = useCallback(() => {
    socAudio.playMitigationShield();
    setSocState((prev) =>
      restoreBaseline(prev, new Date().toISOString(), policyRef.current.defensePosture),
    );
    setCopilotAnalysis(null);
    setSelectedNodeId('sentinel-core');
    setCameraPreset('overview');
    setCameraPresetNonce((n) => n + 1);
    setGlobeCameraPreset('global-orbit');
    setGlobeCameraNonce((n) => n + 1);
    pushToast(
      'info',
      'Baseline Restored',
      'All 5 Data Centers and 9 internal nodes reset to nominal zero-trust baseline.',
    );
  }, [pushToast]);

  // Autonomous AI Mitigation: auto-neutralize active threats after ~4.5s when enabled
  useEffect(() => {
    if (!adminPolicy.autonomousMitigation || !socState.activeScenarioId) return;
    const scenario = ATTACK_SCENARIOS[socState.activeScenarioId];
    const timer = window.setTimeout(() => {
      handleExecutePlaybook(scenario.recommendedPlaybook);
    }, 4500);
    return () => window.clearTimeout(timer);
  }, [adminPolicy.autonomousMitigation, socState.activeScenarioId, handleExecutePlaybook]);

  // Demo Autopilot Mode: automatically cycle global threats & AI mitigations every 12 seconds
  useEffect(() => {
    if (!adminPolicy.demoAutopilot) return;

    let mitigateTimer = 0;
    const launchNext = () => {
      const nextScenario = SCENARIO_LIST[autopilotIndexRef.current % SCENARIO_LIST.length];
      autopilotIndexRef.current += 1;
      handleTriggerScenario(nextScenario.id);
      window.clearTimeout(mitigateTimer);
      mitigateTimer = window.setTimeout(() => {
        handleExecutePlaybook(nextScenario.recommendedPlaybook);
      }, 5500);
    };

    const initialTimer = window.setTimeout(launchNext, 900);
    const interval = window.setInterval(launchNext, 12000);

    return () => {
      window.clearTimeout(initialTimer);
      window.clearTimeout(mitigateTimer);
      window.clearInterval(interval);
    };
  }, [adminPolicy.demoAutopilot, handleTriggerScenario, handleExecutePlaybook]);

  // Power-user keyboard shortcuts: G (Global/Topology), C (Cinematic), R (Restore Baseline), Esc (Close/Deselect)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (adminOpen) {
          e.preventDefault();
          setAdminOpen(false);
          return;
        }
        if (cinematicMode) {
          e.preventDefault();
          setCinematicMode(false);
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
          (target as HTMLElement).blur();
          return;
        }
        setSelectedNodeId(null);
        if (window.innerWidth < 1280) {
          setLeftOpen(false);
          setRightOpen(false);
        }
        if (viewMode === 'global') {
          handleSelectGlobeCamera('global-orbit');
        } else {
          handleSelectCamera('overview');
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

      const key = e.key.toLowerCase();
      if (key === 'g') {
        e.preventDefault();
        handleChangeViewMode(viewMode === 'global' ? 'topology' : 'global');
      } else if (key === 'c') {
        e.preventDefault();
        handleToggleCinematic();
      } else if (key === 'r') {
        e.preventDefault();
        handleRestoreBaseline();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    adminOpen,
    cinematicMode,
    viewMode,
    handleChangeViewMode,
    handleRestoreBaseline,
    handleSelectCamera,
    handleSelectGlobeCamera,
    handleToggleCinematic,
  ]);

  const handleSendChat = useCallback(
    async (question: string) => {
      socAudio.playClick();
      const userMsg: CopilotChatMessage = {
        id: `usr-${Date.now()}`,
        role: 'user',
        content: question,
        timestamp: formatUtcTime(new Date().toISOString()),
      };
      setChatMessages((prev) => [...prev, userMsg]);
      setChatLoading(true);

      try {
        const res = await fetch('/api/copilot/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ question, state: socState }),
        });
        if (res.ok) {
          const data = (await res.json()) as {
            reply: string;
            engine: 'gemini-2.5-flash' | 'sentinel-local-engine';
          };
          setChatMessages((prev) => [
            ...prev,
            {
              id: `ai-${Date.now()}`,
              role: 'assistant',
              content: data.reply,
              timestamp: formatUtcTime(new Date().toISOString()),
              engine: data.engine,
            },
          ]);
        } else {
          throw new Error('Fallback');
        }
      } catch {
        const reply = buildLocalCopilotReply(question, socState);
        setChatMessages((prev) => [
          ...prev,
          {
            id: `ai-${Date.now()}`,
            role: 'assistant',
            content: reply,
            timestamp: formatUtcTime(new Date().toISOString()),
            engine: 'sentinel-local-engine',
          },
        ]);
      } finally {
        setChatLoading(false);
      }
    },
    [socState],
  );

  const handleExportReport = useCallback(
    (format: 'md' | 'json') => {
      if (!socState.lastIncidentReport) return;
      socAudio.playClick();
      const content =
        format === 'md'
          ? formatIncidentReportMarkdown(socState.lastIncidentReport)
          : formatIncidentReportJson(socState.lastIncidentReport);
      const mime =
        format === 'md' ? 'text/markdown;charset=utf-8' : 'application/json;charset=utf-8';
      const blob = new Blob([content], { type: mime });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `sentinelcore-${socState.lastIncidentReport.incidentId.toLowerCase()}.${format}`;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      pushToast(
        'info',
        `Incident Report Exported (.${format.toUpperCase()})`,
        `Saved ${socState.lastIncidentReport.incidentId} executive report.`,
      );
    },
    [pushToast, socState.lastIncidentReport],
  );

  const hoveredTopologyNode =
    hoveredTarget?.kind === 'topology'
      ? socState.nodes.find((n) => n.id === hoveredTarget.id) ?? null
      : null;
  const hoveredGeoHub =
    hoveredTarget?.kind === 'geo' ? GEO_HUB_MAP[hoveredTarget.id] ?? null : null;

  const rootStateAttr = cinematicMode
    ? 'cinematic'
    : socState.threatLevel === 'CRITICAL BREACH'
      ? 'critical'
      : socState.threatLevel === 'ELEVATED'
        ? 'elevated'
        : 'nominal';

  return (
    <div
      data-testid="soc-app-root"
      data-state={rootStateAttr}
      data-view={viewMode}
      className="relative h-screen w-screen overflow-hidden bg-[#04070F] text-slate-100 select-none"
    >
      {/* Cinematic Boot Preloader */}
      <BootPreloader visible={booting} onComplete={() => setBooting(false)} />

      {/* Dual-Mode 3D Spatial Engine (View A: Real-World Global Threat Map | View B: Internal Topology) */}
      <TopologyCanvas
        viewMode={viewMode}
        socState={socState}
        adminPolicy={adminPolicy}
        selectedNodeId={selectedNodeId}
        selectedGeoHubId={selectedGeoHubId}
        focusGeoHubId={focusGeoHubId}
        focusGeoNonce={focusGeoNonce}
        cameraPreset={cameraPreset}
        cameraPresetNonce={cameraPresetNonce}
        globeCameraPreset={globeCameraPreset}
        globeCameraNonce={globeCameraNonce}
        onSelectNode={handleSelectNode}
        onSelectGeoHub={handleSelectGeoHubFrom3D}
        onHoverNode={setHoveredTarget}
      />

      {/* Subtle Radial Vignette */}
      <div className="viewport-vignette pointer-events-none fixed inset-0 z-10" aria-hidden="true" />

      {/* Top Command Bar with Dual-View Switcher & SecOps Admin Trigger */}
      <TopTelemetryBar
        threatLevel={socState.threatLevel}
        viewMode={viewMode}
        onChangeViewMode={handleChangeViewMode}
        adminPolicy={adminPolicy}
        adminOpen={adminOpen}
        onToggleAdmin={() => {
          socAudio.playClick();
          setAdminOpen((prev) => !prev);
        }}
        cinematicMode={cinematicMode}
        audioEnabled={audioEnabled}
        leftOpen={leftOpen}
        rightOpen={rightOpen}
        onToggleCinematic={handleToggleCinematic}
        onToggleAudio={handleToggleAudio}
        onRestoreBaseline={handleRestoreBaseline}
        onToggleLeft={() => {
          socAudio.playClick();
          setLeftOpen((prev) => {
            const next = !prev;
            if (next && window.innerWidth < 1280) setRightOpen(false);
            return next;
          });
        }}
        onToggleRight={() => {
          socAudio.playClick();
          setRightOpen((prev) => {
            const next = !prev;
            if (next && window.innerWidth < 1280) setLeftOpen(false);
            return next;
          });
        }}
      />

      {/* Top-Center Cyber Kill-Chain Progression Bar & Live Telemetry Sparklines */}
      <KillChainBar
        cinematicMode={cinematicMode}
        killChainStep={socState.killChainStep}
        threatLevel={socState.threatLevel}
        metrics={socState.metrics}
      />

      {/* Animated Incident & Action Toast Notifications */}
      <ToastStack toasts={toasts} onDismiss={dismissToast} />

      {/* Floating 3D Raycast Hover Tooltip (supports both Global Map Geo Hubs & Internal Nodes) */}
      {hoveredTarget && !booting && (hoveredGeoHub || hoveredTopologyNode) && (
        <div
          role="tooltip"
          style={{
            left: Math.min(window.innerWidth - 250, Math.max(16, hoveredTarget.screenX + 16)),
            top: Math.min(window.innerHeight - 135, Math.max(72, hoveredTarget.screenY - 24)),
          }}
          className="hud-glass pointer-events-none fixed z-40 w-[236px] rounded-xl px-3 py-2 shadow-2xl"
        >
          {hoveredGeoHub ? (
            <>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-100 truncate">
                  {hoveredGeoHub.name}
                </span>
                <span className="rounded bg-[#00F0FF]/15 px-1.5 py-px font-mono text-[9px] text-[#00F0FF] shrink-0">
                  {hoveredGeoHub.countryCode}
                </span>
              </div>
              <div className="mt-0.5 font-mono text-[10px] text-slate-400">
                {hoveredGeoHub.lat.toFixed(2)}°, {hoveredGeoHub.lon.toFixed(2)}° ·{' '}
                {hoveredGeoHub.asn}
              </div>
              <div className="mt-1.5 flex items-center justify-between border-t border-white/10 pt-1.5 font-mono text-[10px]">
                <span className="text-slate-300">{hoveredGeoHub.ip}</span>
                {hoveredGeoHub.type === 'datacenter' && (
                  <span className="text-[#34D399]">Click to drill down →</span>
                )}
              </div>
            </>
          ) : hoveredTopologyNode ? (
            <>
              <div className="text-xs font-semibold text-slate-100 truncate">
                {hoveredTopologyNode.name}
              </div>
              <div className="mt-0.5 font-mono text-[10px] text-slate-400">
                {hoveredTopologyNode.ip}
              </div>
              <div className="mt-1.5 flex items-center justify-between border-t border-white/10 pt-1.5 font-mono text-[10px]">
                <span className="text-slate-400">
                  Health{' '}
                  <strong
                    className={
                      hoveredTopologyNode.health < 65
                        ? 'text-[#FF3D64]'
                        : hoveredTopologyNode.health < 90
                          ? 'text-[#FBBF24]'
                          : 'text-[#34D399]'
                    }
                  >
                    {hoveredTopologyNode.health}%
                  </strong>
                </span>
                <span className="text-slate-400">
                  Load <strong className="text-[#00F0FF]">{hoveredTopologyNode.trafficLoad}%</strong>
                </span>
              </div>
            </>
          ) : null}
        </div>
      )}

      {/* Left Sidebar: Real-World Geo Threat Intel, SIEM Logs & Context Inspector */}
      <LeftTelemetryPanel
        open={leftOpen}
        cinematicMode={cinematicMode}
        viewMode={viewMode}
        activeTab={leftTab}
        onTabChange={(t) => {
          socAudio.playClick();
          setLeftTab(t);
        }}
        onOpen={() => {
          socAudio.playClick();
          setLeftOpen(true);
        }}
        onClose={() => {
          socAudio.playClick();
          setLeftOpen(false);
        }}
        siemEvents={socState.siemEvents}
        nodes={socState.nodes}
        selectedNodeId={selectedNodeId}
        selectedGeoHubId={selectedGeoHubId}
        onSelectNode={handleSelectNode}
        onFocusGeoHub={handleFocusGeoHub}
        onDrillDownDataCenter={handleDrillDownDataCenter}
      />

      {/* Right Sidebar: AI SOC Copilot */}
      <CopilotPanel
        open={rightOpen}
        cinematicMode={cinematicMode}
        onOpen={() => {
          socAudio.playClick();
          setRightOpen(true);
        }}
        onClose={() => {
          socAudio.playClick();
          setRightOpen(false);
        }}
        activeScenarioId={socState.activeScenarioId}
        analysis={copilotAnalysis}
        analyzing={analyzing}
        lastIncidentReport={socState.lastIncidentReport}
        chatMessages={chatMessages}
        chatLoading={chatLoading}
        onExecutePlaybook={handleExecutePlaybook}
        onSendChat={handleSendChat}
        onExportReport={handleExportReport}
      />

      {/* 1-Click SecOps Admin Policy Slide-Over Drawer */}
      <AdminPolicyDrawer
        open={adminOpen}
        policy={adminPolicy}
        onUpdatePolicy={handleUpdatePolicy}
        onClose={() => setAdminOpen(false)}
      />

      {/* Bottom Simulation Dock, Context-Aware Camera Presets & English Copyright Footer */}
      <BottomControlDock
        cinematicMode={cinematicMode}
        viewMode={viewMode}
        activeScenarioId={socState.activeScenarioId}
        cameraPreset={cameraPreset}
        globeCameraPreset={globeCameraPreset}
        onTriggerScenario={handleTriggerScenario}
        onRestoreBaseline={handleRestoreBaseline}
        onSelectCamera={handleSelectCamera}
        onSelectGlobeCamera={handleSelectGlobeCamera}
      />
    </div>
  );
}
