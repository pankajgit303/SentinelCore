import {
  Binary,
  Bot,
  Clock,
  Eye,
  EyeOff,
  Flame,
  Globe2,
  Grid3X3,
  Network,
  PanelLeft,
  Radio,
  RotateCcw,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { useSocStore } from '../../store/useSocStore';
import { formatCertInSlaCountdown, formatIST } from '../../utils/timeUtils';

function MiniSparkline({
  values,
  stroke,
}: {
  values: number[];
  stroke: string;
}) {
  const gradId = useId();
  if (values.length < 2) return null;
  const w = 44;
  const h = 16;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(max - min, 0.001);

  const pts = values.map((v, i) => {
    const x = (i / (values.length - 1)) * w;
    const y = h - 2 - ((v - min) / span) * (h - 4);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const linePath = `M ${pts.join(' L ')}`;
  const areaPath = `${linePath} L ${w},${h} L 0,${h} Z`;

  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="overflow-visible shrink-0">
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={stroke} stopOpacity="0.34" />
          <stop offset="100%" stopColor={stroke} stopOpacity="0.0" />
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#${gradId})`} />
      <path
        d={linePath}
        fill="none"
        stroke={stroke}
        strokeWidth="1.35"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function TopTelemetryBar() {
  const socState = useSocStore((s) => s.socState);
  const viewMode = useSocStore((s) => s.viewMode);
  const operationMode = useSocStore((s) => s.operationMode);
  const adminPolicy = useSocStore((s) => s.adminPolicy);
  const cinematicMode = useSocStore((s) => s.cinematicMode);
  const mitreOpen = useSocStore((s) => s.mitreOpen);
  const adminOpen = useSocStore((s) => s.adminOpen);
  const liveToolsDrawerOpen = useSocStore((s) => s.liveToolsDrawerOpen);
  const leftRailOpen = useSocStore((s) => s.leftRailOpen);
  const rightRailOpen = useSocStore((s) => s.rightRailOpen);

  const setViewMode = useSocStore((s) => s.setViewMode);
  const setOperationMode = useSocStore((s) => s.setOperationMode);
  const openLiveToolsDrawer = useSocStore((s) => s.openLiveToolsDrawer);
  const setCommandPaletteOpen = useSocStore((s) => s.setCommandPaletteOpen);
  const setMitreOpen = useSocStore((s) => s.setMitreOpen);
  const setAdminOpen = useSocStore((s) => s.setAdminOpen);
  const openLatestPacketInspector = useSocStore((s) => s.openLatestPacketInspector);
  const toggleAudio = useSocStore((s) => s.toggleAudio);
  const toggleCinematicMode = useSocStore((s) => s.toggleCinematicMode);
  const restoreBaseline = useSocStore((s) => s.restoreBaseline);
  const setLeftRailOpen = useSocStore((s) => s.setLeftRailOpen);
  const setRightRailOpen = useSocStore((s) => s.setRightRailOpen);

  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  const { threatLevel, metrics, certInSlaStartedAtMs } = socState;
  const isCritical = threatLevel === 'CRITICAL BREACH';
  const isElevated = threatLevel === 'ELEVATED';

  const postureChip = isCritical
    ? {
        bg: 'bg-[#FF2A55]/16 border-[#FF2A55]/45 text-[#FF2A55]',
        dot: 'bg-[#FF2A55] animate-ping',
        solidDot: 'bg-[#FF2A55]',
      }
    : isElevated
      ? {
          bg: 'bg-[#F59E0B]/15 border-[#F59E0B]/45 text-[#F59E0B]',
          dot: 'bg-[#F59E0B] animate-ping',
          solidDot: 'bg-[#F59E0B]',
        }
      : {
          bg: 'bg-[#10B981]/14 border-[#10B981]/35 text-[#10B981]',
          dot: 'bg-[#10B981]',
          solidDot: 'bg-[#10B981]',
        };

  return (
    <header
      data-testid="top-telemetry-bar"
      className="pointer-events-none fixed inset-x-2 sm:inset-x-3 top-2.5 z-30 flex items-center justify-between gap-1.5 sm:gap-2"
    >
      {/* Left Cluster: Brand + Dual-View Switcher + Threat Posture + Live CERT-In 6h SLA */}
      <div className="optical-glass tactical-brackets pointer-events-auto flex h-11 items-center gap-1.5 sm:gap-2 rounded-xl px-2 sm:px-2.5 shrink-0">
        {/* Mobile Left Rail Drawer Trigger */}
        <button
          type="button"
          onClick={() => setLeftRailOpen(!leftRailOpen)}
          title="Toggle Sovereign Hubs & SIEM Drawer"
          className={`flex lg:hidden h-7 w-7 items-center justify-center rounded-lg border transition ${
            leftRailOpen
              ? 'border-[#38BDF8]/45 bg-[#38BDF8]/15 text-[#00E5FF]'
              : 'border-white/[0.08] bg-white/[0.03] text-slate-300 hover:text-white'
          }`}
        >
          <PanelLeft className="h-3.5 w-3.5" />
        </button>

        {/* Brand Emblem */}
        <div className="hidden sm:flex items-center gap-2 pr-0.5">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#38BDF8]/30 bg-[#38BDF8]/10 shrink-0">
            <Shield className="h-3.5 w-3.5 text-[#00E5FF]" />
          </div>
          <div className="flex flex-col leading-none whitespace-nowrap">
            <div className="flex items-center gap-1.5">
              <span className="font-display text-xs font-bold tracking-wider text-slate-100">
                SENTINEL<span className="text-[#00E5FF]">CORE</span>
              </span>
              <span className="rounded bg-[#38BDF8]/15 px-1 py-px font-mono text-[9px] font-semibold text-[#38BDF8]">
                IN · v2.5
              </span>
            </div>
            <span className="mt-0.5 font-mono text-[8.5px] tracking-widest text-slate-400 uppercase">
              India Sovereign SOC
            </span>
          </div>
        </div>

        <span className="hidden sm:block h-5 w-px bg-white/[0.08]" />

        {/* Dual-View Switcher */}
        <div
          role="tablist"
          aria-label="3D Spatial View Mode"
          className="flex items-center rounded-lg border border-white/[0.07] bg-[#03060C]/70 p-0.5 shrink-0"
        >
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'global'}
            onClick={() => setViewMode('global')}
            className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-medium whitespace-nowrap transition ${
              viewMode === 'global'
                ? 'bg-[#38BDF8]/18 text-[#00E5FF] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Globe2 className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden 2xl:inline">Global Threat Map</span>
            <span className="2xl:hidden">Sovereign Map</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'topology'}
            onClick={() => setViewMode('topology')}
            className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-medium whitespace-nowrap transition ${
              viewMode === 'topology'
                ? 'bg-[#38BDF8]/18 text-[#00E5FF] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Network className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden 2xl:inline">Internal Topology</span>
            <span className="2xl:hidden">Topology</span>
          </button>
        </div>

        {/* Clear Mode Separation: LIVE INTEL (Real-World CTI/Audit) vs SIMULATION LAB (Drills) */}
        <div
          data-testid="operation-mode-switcher"
          role="group"
          aria-label="Operational Data Mode"
          className="hidden sm:flex items-center rounded-lg border border-white/[0.08] bg-[#03060C]/75 p-0.5 shrink-0"
        >
          <button
            type="button"
            data-testid="mode-btn-live-intel"
            onClick={() => setOperationMode('live-intel')}
            title="Real-World Mode: Live CISA KEV & Feodo C2 Feeds, Domain Security Audit & SIEM Log Analyzer"
            className={`inline-flex items-center gap-1 rounded-md px-2 py-1 font-mono text-[9.5px] font-semibold tracking-wider whitespace-nowrap transition ${
              operationMode === 'live-intel'
                ? 'bg-[#10B981]/22 text-[#00FF87] shadow-[inset_0_1px_0_rgba(16,185,129,0.35)]'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Radio className="h-2.5 w-2.5 shrink-0" />
            <span>LIVE INTEL</span>
          </button>

          <button
            type="button"
            data-testid="mode-btn-simulation-lab"
            onClick={() => setOperationMode('simulation-lab')}
            title="Simulation Lab: Interactive Indian Critical Infrastructure Attack Drills"
            className={`inline-flex items-center gap-1 rounded-md px-2 py-1 font-mono text-[9.5px] font-semibold tracking-wider whitespace-nowrap transition ${
              operationMode === 'simulation-lab'
                ? 'bg-[#F59E0B]/22 text-[#FBBF24] shadow-[inset_0_1px_0_rgba(245,158,11,0.35)]'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Flame className="h-2.5 w-2.5 shrink-0" />
            <span className="hidden xl:inline">SIMULATION LAB</span>
            <span className="xl:hidden">SIM LAB</span>
          </button>
        </div>

        {/* Live Threat Posture Badge */}
        <div
          data-testid="threat-posture-badge"
          className={`${
            threatLevel === 'NOMINAL' ? 'hidden xl:inline-flex' : 'hidden md:inline-flex'
          } items-center gap-1.5 rounded-lg border px-2 py-1 font-mono text-[10px] font-semibold tracking-wider whitespace-nowrap ${postureChip.bg}`}
        >
          <span className="relative flex h-2 w-2 shrink-0">
            {threatLevel !== 'NOMINAL' && (
              <span
                className={`absolute inline-flex h-full w-full rounded-full opacity-75 ${postureChip.dot}`}
              />
            )}
            <span className={`relative inline-flex h-2 w-2 rounded-full ${postureChip.solidDot}`} />
          </span>
          <span>{threatLevel}</span>
        </div>

        {/* Live CERT-In 6-Hour Mandatory Reporting SLA Countdown (Active on real incidents only) */}
        {certInSlaStartedAtMs !== null && (
          <button
            type="button"
            data-testid="certin-sla-badge"
            onClick={() => setRightRailOpen(true)}
            title="CERT-In Section 70B Mandatory 6-Hour Cyber Incident Reporting Countdown"
            className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-[#FF2A55]/55 bg-[#FF2A55]/18 px-2 py-1 font-mono text-[10px] font-semibold text-[#FF2A55] whitespace-nowrap shadow-[0_0_14px_rgba(255,42,85,0.2)] transition hover:bg-[#FF2A55]/26"
          >
            <ShieldAlert className="h-3 w-3 animate-pulse shrink-0" />
            <span>
              CERT-In 6h SLA: {formatCertInSlaCountdown(certInSlaStartedAtMs, nowMs)}
            </span>
          </button>
        )}

        {(socState.activeScenarioId || socState.killChainStep === 5) && (
          <button
            type="button"
            onClick={restoreBaseline}
            title="Restore Nominal Baseline (R)"
            className="hidden lg:inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1 font-mono text-[10px] text-slate-300 whitespace-nowrap transition hover:border-[#38BDF8]/40 hover:text-[#00E5FF]"
          >
            <RotateCcw className="h-3 w-3" />
            <span className={certInSlaStartedAtMs !== null ? 'hidden 2xl:inline' : ''}>Reset</span>
          </button>
        )}
      </div>

      {/* Center Cluster: Crisp Single-Line Aligned KPI Cards & SVG Sparklines */}
      {!cinematicMode && (
        <div
          data-testid="top-kpi-strip"
          className={`optical-glass pointer-events-auto ${
            certInSlaStartedAtMs !== null ? 'hidden 2xl:flex' : 'hidden min-[1360px]:flex'
          } h-11 items-center gap-3 rounded-xl px-3.5 min-w-0 shrink overflow-hidden`}
        >
          <div className="flex items-center gap-2 whitespace-nowrap shrink-0">
            <div className="flex flex-col justify-center leading-none">
              <span className="font-mono text-[8.5px] font-medium tracking-wider text-slate-400 uppercase">
                Ingress
              </span>
              <div className="mt-1 flex items-baseline gap-1 font-mono">
                <span className="text-xs font-semibold text-slate-100">
                  {metrics.globalTrafficGbps.toFixed(1)}
                </span>
                <span className="text-[9.5px] text-slate-400">Gbps</span>
              </div>
            </div>
            <MiniSparkline values={metrics.sparklines.trafficGbps} stroke="#38BDF8" />
          </div>

          <span
            className={`${
              certInSlaStartedAtMs !== null ? 'hidden min-[1700px]:block' : 'hidden min-[1480px]:block'
            } h-5 w-px bg-white/[0.08] shrink-0`}
          />

          <div
            className={`${
              certInSlaStartedAtMs !== null ? 'hidden min-[1700px]:flex' : 'hidden min-[1480px]:flex'
            } items-center gap-2 whitespace-nowrap shrink-0`}
          >
            <div className="flex flex-col justify-center leading-none">
              <span className="font-mono text-[8.5px] font-medium tracking-wider text-slate-400 uppercase">
                Risk Index
              </span>
              <div className="mt-1 flex items-baseline gap-0.5 font-mono">
                <span
                  className={`text-xs font-semibold ${
                    metrics.threatRiskIndex >= 70
                      ? 'text-[#FF2A55]'
                      : metrics.threatRiskIndex >= 30
                        ? 'text-[#F59E0B]'
                        : 'text-[#10B981]'
                  }`}
                >
                  {metrics.threatRiskIndex}
                </span>
                <span className="text-[9.5px] text-slate-500">/100</span>
              </div>
            </div>
            <MiniSparkline
              values={metrics.sparklines.riskIndex}
              stroke={
                metrics.threatRiskIndex >= 70
                  ? '#FF2A55'
                  : metrics.threatRiskIndex >= 30
                    ? '#F59E0B'
                    : '#10B981'
              }
            />
          </div>

          <span
            className={`${
              certInSlaStartedAtMs !== null ? 'hidden min-[1860px]:block' : 'hidden min-[1660px]:block'
            } h-5 w-px bg-white/[0.08] shrink-0`}
          />

          <div
            className={`${
              certInSlaStartedAtMs !== null ? 'hidden min-[1860px]:flex' : 'hidden min-[1660px]:flex'
            } items-center gap-2 whitespace-nowrap shrink-0`}
          >
            <div className="flex flex-col justify-center leading-none">
              <span className="font-mono text-[8.5px] font-medium tracking-wider text-slate-400 uppercase">
                Blocked/M
              </span>
              <div className="mt-1 flex items-baseline gap-1 font-mono">
                <span className="text-xs font-semibold text-slate-100">
                  {metrics.blockedPerMin.toLocaleString()}
                </span>
              </div>
            </div>
            <MiniSparkline values={metrics.sparklines.blockedPerMin} stroke="#10B981" />
          </div>

          <span className="hidden min-[1880px]:block h-5 w-px bg-white/[0.08] shrink-0" />

          <div className="hidden min-[1880px]:flex items-center gap-2 whitespace-nowrap shrink-0">
            <div className="flex flex-col justify-center leading-none">
              <span className="font-mono text-[8.5px] font-medium tracking-wider text-slate-400 uppercase">
                MTTD
              </span>
              <div className="mt-1 flex items-baseline gap-0.5 font-mono">
                <span className="text-xs font-semibold text-[#00E5FF]">
                  {metrics.mttdSeconds.toFixed(1)}
                </span>
                <span className="text-[9.5px] text-[#38BDF8]">s</span>
              </div>
            </div>
            <MiniSparkline values={metrics.sparklines.mttdSeconds} stroke="#00E5FF" />
          </div>
        </div>
      )}

      {/* Right Cluster: Live IST Clock + Cmd+K Search + Packets + MITRE + Admin Policy + Audio + Cinematic */}
      <div className="optical-glass tactical-brackets pointer-events-auto flex h-11 items-center gap-1 sm:gap-1.5 rounded-xl px-1.5 sm:px-2 shrink-0">
        {/* Live Indian Standard Time (IST) Clock Indicator */}
        <div
          data-testid="ist-clock-badge"
          title="Indian Standard Time (Asia/Kolkata · UTC+05:30)"
          className="hidden lg:inline-flex h-7 items-center gap-1.5 rounded-lg border border-white/[0.07] bg-[#03060C]/65 px-2 font-mono text-[10px] font-medium text-slate-200 whitespace-nowrap"
        >
          <Clock className="h-3 w-3 text-[#38BDF8] shrink-0" />
          <span>{formatIST(nowMs)}</span>
        </div>

        {/* Command Palette Trigger */}
        <button
          type="button"
          onClick={() => setCommandPaletteOpen(true)}
          title="Open Command Palette (Ctrl+K / Cmd+K)"
          className="inline-flex h-7 items-center justify-center gap-1 rounded-lg border border-white/[0.08] bg-[#03060C]/65 px-2 text-[11px] text-slate-300 transition hover:border-[#38BDF8]/40 hover:text-white"
        >
          <Search className="h-3.5 w-3.5 text-[#38BDF8]" />
          <kbd className="hidden sm:inline rounded border border-white/10 bg-white/[0.05] px-1 py-px font-mono text-[9.5px] text-slate-300">
            ⌘K
          </kbd>
        </button>

        {/* Real-World Security Suite Trigger (Domain Audit / SIEM Log Analyzer / Live CTI) */}
        <button
          type="button"
          data-testid="open-live-security-suite"
          onClick={() => openLiveToolsDrawer('domain-audit')}
          title="Open Real-World Domain Security Auditor, SIEM Log Analyzer & Live CISA/Feodo CTI"
          className={`hidden sm:inline-flex h-7 items-center gap-1 rounded-lg border px-2 text-[11px] font-medium whitespace-nowrap transition ${
            liveToolsDrawerOpen
              ? 'border-[#10B981]/55 bg-[#10B981]/20 text-[#00FF87]'
              : 'border-[#10B981]/30 bg-[#10B981]/10 text-[#00FF87] hover:bg-[#10B981]/20'
          }`}
        >
          <ShieldCheck className="h-3.5 w-3.5" />
          <span className="hidden xl:inline">Live Audit</span>
        </button>

        {/* Packet Dissector Trigger */}
        <button
          type="button"
          onClick={openLatestPacketInspector}
          title="Open Deep Packet Dissector (P)"
          className="hidden sm:inline-flex h-7 items-center gap-1 rounded-lg border border-white/[0.08] bg-white/[0.03] px-2 text-[11px] font-medium text-slate-300 whitespace-nowrap transition hover:border-[#38BDF8]/40 hover:text-[#00E5FF]"
        >
          <Binary className="h-3.5 w-3.5 text-[#38BDF8]" />
          <span className="hidden 2xl:inline">Packets</span>
        </button>

        {/* MITRE ATT&CK Matrix Trigger */}
        <button
          type="button"
          onClick={() => setMitreOpen(!mitreOpen)}
          title="MITRE ATT&CK Coverage Matrix (M)"
          className={`inline-flex h-7 items-center gap-1 rounded-lg border px-2 text-[11px] font-medium whitespace-nowrap transition ${
            mitreOpen
              ? 'border-[#38BDF8]/50 bg-[#38BDF8]/18 text-[#00E5FF]'
              : 'border-white/[0.08] bg-white/[0.03] text-slate-300 hover:border-[#38BDF8]/35 hover:text-white'
          }`}
        >
          <Grid3X3 className="h-3.5 w-3.5" />
          <span className="hidden md:inline">MITRE</span>
        </button>

        {/* SecOps Admin Policy Trigger */}
        <button
          type="button"
          onClick={() => setAdminOpen(!adminOpen)}
          title="SecOps Admin Policy & Data Localization Lock (S)"
          className={`inline-flex h-7 items-center gap-1 rounded-lg border px-2 text-[11px] font-medium whitespace-nowrap transition ${
            adminOpen ||
            adminPolicy.demoAutopilot ||
            adminPolicy.dataLocalizationLock ||
            adminPolicy.blockedCountries.length > 0
              ? 'border-[#10B981]/45 bg-[#10B981]/15 text-[#10B981]'
              : 'border-white/[0.08] bg-white/[0.03] text-slate-300 hover:border-[#38BDF8]/35 hover:text-white'
          }`}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          <span className="hidden md:inline">
            Admin<span className="hidden 2xl:inline"> Policy</span>
          </span>
        </button>

        {/* Ambient Cyber Soundscape Audio Toggle */}
        <button
          type="button"
          onClick={toggleAudio}
          aria-label={adminPolicy.ambientSoundscape ? 'Mute Cyber Audio' : 'Enable Cyber Audio'}
          title={
            adminPolicy.ambientSoundscape
              ? 'Audio Online (Click to Mute)'
              : 'Enable Cyber Soundscape'
          }
          className={`hidden sm:flex h-7 w-7 items-center justify-center rounded-lg border transition ${
            adminPolicy.ambientSoundscape
              ? 'border-[#38BDF8]/45 bg-[#38BDF8]/16 text-[#00E5FF]'
              : 'border-white/[0.08] bg-white/[0.03] text-slate-400 hover:text-slate-200'
          }`}
        >
          {adminPolicy.ambientSoundscape ? (
            <Volume2 className="h-3.5 w-3.5" />
          ) : (
            <VolumeX className="h-3.5 w-3.5" />
          )}
        </button>

        {/* Cinematic Mode Toggle */}
        <button
          type="button"
          onClick={toggleCinematicMode}
          aria-label="Toggle Cinematic Mode"
          title="Cinematic Clean Viewport (C)"
          className={`hidden sm:flex h-7 w-7 items-center justify-center rounded-lg border transition ${
            cinematicMode
              ? 'border-[#00E5FF]/50 bg-[#00E5FF]/20 text-[#00E5FF]'
              : 'border-white/[0.08] bg-white/[0.03] text-slate-400 hover:text-slate-200'
          }`}
        >
          {cinematicMode ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
        </button>

        {/* Mobile Right Copilot Drawer Trigger */}
        <button
          type="button"
          onClick={() => setRightRailOpen(!rightRailOpen)}
          title="Toggle AI SOC Copilot"
          className={`flex lg:hidden h-7 w-7 items-center justify-center rounded-lg border transition ${
            rightRailOpen
              ? 'border-[#818CF8]/50 bg-[#818CF8]/20 text-[#818CF8]'
              : 'border-[#818CF8]/25 bg-[#818CF8]/10 text-[#818CF8]'
          }`}
        >
          <Bot className="h-3.5 w-3.5" />
        </button>
      </div>
    </header>
  );
}
