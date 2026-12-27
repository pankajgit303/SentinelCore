import { useCallback, useEffect, useRef, useState } from 'react';
import { ATTACK_SCENARIOS } from './data/topology';
import {
  buildLocalCopilotReply,
  buildLocalThreatAnalysis,
  createInitialSocState,
  executePlaybook,
  formatIncidentReportJson,
  formatIncidentReportMarkdown,
  formatUtcTime,
  generateLiveSiemTick,
  restoreBaseline,
  triggerScenario,
} from './engine/socEngine';
import { BootPreloader } from './components/BootPreloader';
import { BottomControlDock } from './components/BottomControlDock';
import { CopilotPanel } from './components/CopilotPanel';
import { LeftTelemetryPanel } from './components/LeftTelemetryPanel';
import { TopTelemetryBar } from './components/TopTelemetryBar';
import { TopologyCanvas } from './components/TopologyCanvas';
import type {
  CameraPresetId,
  CopilotAnalysis,
  CopilotChatMessage,
  HoverNodeInfo,
  PlaybookId,
  ScenarioId,
  SocState,
} from './types/soc';
import { socAudio } from './utils/audioEngine';

function shouldSkipPreloader(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return params.get('autostart') === '1';
}

function getInitialPanelsOpen(): boolean {
  if (typeof window === 'undefined') return true;
  return window.innerWidth >= 1120;
}

export default function App() {
  const [booting, setBooting] = useState<boolean>(() => !shouldSkipPreloader());
  const [socState, setSocState] = useState<SocState>(() => createInitialSocState());
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>('sentinel-core');
  const [hoveredNode, setHoveredNode] = useState<HoverNodeInfo | null>(null);
  const [leftTab, setLeftTab] = useState<'siem' | 'inspector'>('siem');
  const [leftOpen, setLeftOpen] = useState<boolean>(() => getInitialPanelsOpen());
  const [rightOpen, setRightOpen] = useState<boolean>(() => getInitialPanelsOpen());
  const [cinematicMode, setCinematicMode] = useState<boolean>(false);
  const [audioEnabled, setAudioEnabled] = useState<boolean>(false);
  const [cameraPreset, setCameraPreset] = useState<CameraPresetId>('overview');
  const [cameraPresetNonce, setCameraPresetNonce] = useState<number>(0);

  const [copilotAnalysis, setCopilotAnalysis] = useState<CopilotAnalysis | null>(null);
  const [analyzing, setAnalyzing] = useState<boolean>(false);
  const [chatLoading, setChatLoading] = useState<boolean>(false);
  const [chatMessages, setChatMessages] = useState<CopilotChatMessage[]>(() => [
    {
      id: 'msg-welcome',
      role: 'assistant',
      content:
        'SentinelCore 3D neural mesh is active. Click any 3D asset to inspect telemetry, or trigger a scenario below to evaluate automated mitigation playbooks.',
      timestamp: formatUtcTime(new Date().toISOString()),
      engine: 'sentinel-local-engine',
    },
  ]);

  const tickCountRef = useRef(0);
  const analysisAbortRef = useRef<AbortController | null>(null);

  // Live SIEM log streaming & packet metric ticker
  useEffect(() => {
    const interval = window.setInterval(() => {
      tickCountRef.current += 1;
      setSocState((prev) =>
        generateLiveSiemTick(prev, new Date().toISOString(), tickCountRef.current),
      );
    }, 2600);
    return () => window.clearInterval(interval);
  }, []);

  // Sync audio synthesizer preference
  const handleToggleAudio = useCallback(() => {
    setAudioEnabled((prev) => {
      const next = !prev;
      socAudio.setEnabled(next);
      return next;
    });
  }, []);

  const handleToggleCinematic = useCallback(() => {
    socAudio.playClick();
    setCinematicMode((prev) => !prev);
  }, []);

  const handleSelectCamera = useCallback((preset: CameraPresetId) => {
    socAudio.playClick();
    setCameraPreset(preset);
    setCameraPresetNonce((n) => n + 1);
  }, []);

  const handleSelectNode = useCallback((nodeId: string) => {
    socAudio.playClick();
    setSelectedNodeId(nodeId);
    setLeftTab('inspector');
    if (window.innerWidth >= 1120) {
      setLeftOpen(true);
    }
  }, []);

  const handleTriggerScenario = useCallback((scenarioId: ScenarioId) => {
    const scenario = ATTACK_SCENARIOS[scenarioId];
    socAudio.playAlert(scenario.isFalsePositive);

    setSocState((prev) => triggerScenario(prev, scenarioId));
    setSelectedNodeId(scenario.entryNodeId);
    setCameraPreset('focus-threat');
    setCameraPresetNonce((n) => n + 1);

    // Ensure AI Copilot panel is visible on desktop when threat triggers
    if (window.innerWidth >= 1120) {
      setRightOpen(true);
    }

    // Populate instant local analysis first, then enrich from live Gemini 2.5 Flash server endpoint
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
        // Fallback already rendered seamlessly
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setAnalyzing(false);
        }
      });
  }, []);

  const handleExecutePlaybook = useCallback((playbookId: PlaybookId) => {
    setSocState((prev) => {
      const next = executePlaybook(prev, playbookId);
      const mitigated = prev.activeScenarioId !== null && next.activeScenarioId === null;
      if (mitigated) {
        socAudio.playMitigationShield();
        setCopilotAnalysis(null);
      } else {
        socAudio.playAlert(false);
      }
      return next;
    });
  }, []);

  const handleRestoreBaseline = useCallback(() => {
    socAudio.playMitigationShield();
    setSocState((prev) => restoreBaseline(prev));
    setCopilotAnalysis(null);
    setSelectedNodeId('sentinel-core');
    setCameraPreset('overview');
    setCameraPresetNonce((n) => n + 1);
  }, []);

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
      const mime = format === 'md' ? 'text/markdown;charset=utf-8' : 'application/json;charset=utf-8';
      const blob = new Blob([content], { type: mime });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `sentinelcore-${socState.lastIncidentReport.incidentId.toLowerCase()}.${format}`;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
    [socState.lastIncidentReport],
  );

  const hoveredNodeData = hoveredNode
    ? socState.nodes.find((n) => n.id === hoveredNode.nodeId) ?? null
    : null;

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
      className="relative h-screen w-screen overflow-hidden bg-[#05070E] text-slate-100 select-none"
    >
      {/* Cinematic 1.8s Boot Preloader */}
      <BootPreloader visible={booting} onComplete={() => setBooting(false)} />

      {/* Full-Viewport Animated 3D Network Topology */}
      <TopologyCanvas
        socState={socState}
        selectedNodeId={selectedNodeId}
        cameraPreset={cameraPreset}
        cameraPresetNonce={cameraPresetNonce}
        onSelectNode={handleSelectNode}
        onHoverNode={setHoveredNode}
      />

      {/* Subtle Radial Vignette */}
      <div className="viewport-vignette pointer-events-none fixed inset-0 z-10" aria-hidden="true" />

      {/* Floating 3D Raycast Hover Tooltip */}
      {hoveredNode && hoveredNodeData && !booting && (
        <div
          role="tooltip"
          style={{
            left: Math.min(window.innerWidth - 235, Math.max(16, hoveredNode.screenX + 16)),
            top: Math.min(window.innerHeight - 120, Math.max(72, hoveredNode.screenY - 24)),
          }}
          className="hud-glass pointer-events-none fixed z-40 w-[218px] rounded-lg px-3 py-2 shadow-2xl"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-100 truncate">
              {hoveredNodeData.name}
            </span>
          </div>
          <div className="mt-0.5 font-mono text-[10.5px] text-slate-400">
            {hoveredNodeData.ip}
          </div>
          <div className="mt-2 flex items-center justify-between border-t border-white/10 pt-1.5 font-mono text-[10.5px]">
            <span className="text-slate-400">
              Health{' '}
              <strong
                className={
                  hoveredNodeData.health < 65
                    ? 'text-[#FF2A55]'
                    : hoveredNodeData.health < 90
                      ? 'text-[#F59E0B]'
                      : 'text-[#10B981]'
                }
              >
                {hoveredNodeData.health}%
              </strong>
            </span>
            <span className="text-slate-400">
              Load <strong className="text-[#00F0FF]">{hoveredNodeData.trafficLoad}%</strong>
            </span>
          </div>
        </div>
      )}

      {/* Top Telemetry Bar */}
      <TopTelemetryBar
        threatLevel={socState.threatLevel}
        metrics={socState.metrics}
        cinematicMode={cinematicMode}
        audioEnabled={audioEnabled}
        leftOpen={leftOpen}
        rightOpen={rightOpen}
        onToggleCinematic={handleToggleCinematic}
        onToggleAudio={handleToggleAudio}
        onToggleLeft={() => {
          socAudio.playClick();
          setLeftOpen((prev) => {
            const next = !prev;
            if (next && window.innerWidth < 1120) setRightOpen(false);
            return next;
          });
        }}
        onToggleRight={() => {
          socAudio.playClick();
          setRightOpen((prev) => {
            const next = !prev;
            if (next && window.innerWidth < 1120) setLeftOpen(false);
            return next;
          });
        }}
      />

      {/* Left Panel: Live SIEM Event Stream & Selected Node Inspector */}
      <LeftTelemetryPanel
        open={leftOpen && !cinematicMode}
        activeTab={leftTab}
        onTabChange={(t) => {
          socAudio.playClick();
          setLeftTab(t);
        }}
        onClose={() => setLeftOpen(false)}
        siemEvents={socState.siemEvents}
        nodes={socState.nodes}
        selectedNodeId={selectedNodeId}
        onSelectNode={handleSelectNode}
      />

      {/* Right Panel: AI SOC Copilot */}
      <CopilotPanel
        open={rightOpen && !cinematicMode}
        onClose={() => setRightOpen(false)}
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

      {/* Bottom Simulation Dock, Camera Presets & Minimalist Bengali Footer */}
      <BottomControlDock
        cinematicMode={cinematicMode}
        activeScenarioId={socState.activeScenarioId}
        cameraPreset={cameraPreset}
        onTriggerScenario={handleTriggerScenario}
        onRestoreBaseline={handleRestoreBaseline}
        onSelectCamera={handleSelectCamera}
      />
    </div>
  );
}
