import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Activity,
  Eye,
  EyeOff,
  PanelLeft,
  PanelRight,
  ShieldAlert,
  ShieldCheck,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { TelemetryMetrics, ThreatLevel } from '../types/soc';

interface TopTelemetryBarProps {
  threatLevel: ThreatLevel;
  metrics: TelemetryMetrics;
  cinematicMode: boolean;
  audioEnabled: boolean;
  leftOpen: boolean;
  rightOpen: boolean;
  onToggleCinematic: () => void;
  onToggleAudio: () => void;
  onToggleLeft: () => void;
  onToggleRight: () => void;
}

function useAnimatedNumber(target: number, decimals = 0): string {
  const [display, setDisplay] = useState(target);

  useEffect(() => {
    let rafId = 0;
    const startVal = display;
    const startTime = performance.now();
    const duration = 380;

    const animate = (now: number) => {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(startVal + (target - startVal) * eased);
      if (t < 1) {
        rafId = window.requestAnimationFrame(animate);
      }
    };

    rafId = window.requestAnimationFrame(animate);
    return () => window.cancelAnimationFrame(rafId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target]);

  if (decimals > 0) {
    return display.toFixed(decimals);
  }
  return Math.round(display).toLocaleString();
}

export function TopTelemetryBar({
  threatLevel,
  metrics,
  cinematicMode,
  audioEnabled,
  leftOpen,
  rightOpen,
  onToggleCinematic,
  onToggleAudio,
  onToggleLeft,
  onToggleRight,
}: TopTelemetryBarProps) {
  const ppsStr = useAnimatedNumber(metrics.packetsPerSec, 0);
  const threatsStr = useAnimatedNumber(metrics.activeThreats, 0);
  const integrityStr = useAnimatedNumber(metrics.systemIntegrity, 0);
  const mttdStr = useAnimatedNumber(metrics.mttdSeconds, 1);

  const statusConfig =
    threatLevel === 'CRITICAL BREACH'
      ? {
          text: 'CRITICAL BREACH',
          textClass: 'text-[#FF2A55]',
          borderClass: 'border-[#FF2A55]/45 bg-[#FF2A55]/12',
          Icon: ShieldAlert,
        }
      : threatLevel === 'ELEVATED'
        ? {
            text: 'ELEVATED',
            textClass: 'text-[#F59E0B]',
            borderClass: 'border-[#F59E0B]/45 bg-[#F59E0B]/12',
            Icon: Activity,
          }
        : {
            text: 'NOMINAL',
            textClass: 'text-[#10B981]',
            borderClass: 'border-[#10B981]/35 bg-[#10B981]/10',
            Icon: ShieldCheck,
          };

  const StatusIcon = statusConfig.Icon;

  return (
    <motion.header
      initial={{ y: -24, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
      className="fixed top-2.5 sm:top-3 left-2 sm:left-3 right-2 sm:right-3 z-30 pointer-events-none flex items-center justify-between gap-1.5 sm:gap-3"
    >
      {/* Left: Brand Lockup & Status Badge */}
      <div className="hud-glass pointer-events-auto flex items-center gap-1.5 sm:gap-3 rounded-xl px-2 sm:px-3.5 py-1.5 sm:py-2 shadow-lg min-w-0">
        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          <div className="flex h-6 w-6 sm:h-7 sm:w-7 items-center justify-center rounded-lg border border-[#00F0FF]/35 bg-[#00F0FF]/10">
            <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-[#00F0FF]" fill="none" stroke="currentColor" strokeWidth="1.9">
              <polygon points="12 2 21 7 21 17 12 22 3 17 3 7 12 2" />
              <circle cx="12" cy="12" r="3" />
            </svg>
          </div>
          <span className="text-[11.5px] sm:text-sm font-semibold tracking-tight text-slate-100 whitespace-nowrap">
            SentinelCore 3D
          </span>
        </div>

        <span className="h-4 w-px bg-white/10 hidden sm:block" aria-hidden="true" />

        <div
          data-testid="threat-status-badge"
          className={`flex items-center gap-1 sm:gap-1.5 rounded-md border px-1.5 sm:px-2.5 py-0.5 sm:py-1 font-mono text-[9.5px] sm:text-[11px] font-semibold tracking-wider whitespace-nowrap ${statusConfig.borderClass} ${statusConfig.textClass}`}
        >
          <StatusIcon className="hidden sm:block h-3.5 w-3.5 shrink-0" />
          <span>{statusConfig.text}</span>
        </div>
      </div>

      {/* Center: Live Animated Telemetry Metrics (Hidden in Cinematic Mode & compact screens) */}
      {!cinematicMode && (
        <div className="hud-glass pointer-events-auto hidden lg:flex items-center gap-6 rounded-xl px-5 py-2 shadow-lg">
          <div className="flex flex-col">
            <span className="text-[10px] font-medium text-slate-400 whitespace-nowrap">
              Packets / sec
            </span>
            <span
              data-testid="metric-pps"
              className="font-mono text-sm font-semibold tabular-nums text-[#00F0FF]"
            >
              {ppsStr}
            </span>
          </div>

          <span className="h-6 w-px bg-white/10" aria-hidden="true" />

          <div className="flex flex-col">
            <span className="text-[10px] font-medium text-slate-400 whitespace-nowrap">
              Active Threats
            </span>
            <span
              data-testid="metric-threats"
              className={`font-mono text-sm font-semibold tabular-nums ${
                metrics.activeThreats > 0
                  ? threatLevel === 'CRITICAL BREACH'
                    ? 'text-[#FF2A55]'
                    : 'text-[#F59E0B]'
                  : 'text-slate-100'
              }`}
            >
              {threatsStr}
            </span>
          </div>

          <span className="h-6 w-px bg-white/10" aria-hidden="true" />

          <div className="flex flex-col">
            <span className="text-[10px] font-medium text-slate-400 whitespace-nowrap">
              System Integrity
            </span>
            <span
              data-testid="metric-integrity"
              className={`font-mono text-sm font-semibold tabular-nums ${
                metrics.systemIntegrity < 75
                  ? 'text-[#FF2A55]'
                  : metrics.systemIntegrity < 90
                    ? 'text-[#F59E0B]'
                    : 'text-[#10B981]'
              }`}
            >
              {integrityStr}%
            </span>
          </div>

          <span className="h-6 w-px bg-white/10" aria-hidden="true" />

          <div className="flex flex-col">
            <span className="text-[10px] font-medium text-slate-400 whitespace-nowrap">
              MTTD
            </span>
            <span className="font-mono text-sm font-semibold tabular-nums text-slate-100">
              {mttdStr}s
            </span>
          </div>
        </div>
      )}

      {/* Right: HUD Panel Drawers, Audio Toggle & Cinematic Mode Toggle */}
      <div className="hud-glass pointer-events-auto flex items-center gap-1 sm:gap-1.5 rounded-xl p-1 sm:p-1.5 shadow-lg shrink-0">
        {!cinematicMode && (
          <>
            <button
              type="button"
              onClick={onToggleLeft}
              aria-label={leftOpen ? 'Collapse SIEM panel' : 'Expand SIEM panel'}
              aria-pressed={leftOpen}
              title="Toggle SIEM & Node Inspector"
              className={`flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-lg text-xs transition-colors cursor-pointer ${
                leftOpen
                  ? 'bg-white/10 text-[#00F0FF]'
                  : 'text-slate-400 hover:bg-white/5 hover:text-slate-100'
              }`}
            >
              <PanelLeft className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </button>
            <button
              type="button"
              onClick={onToggleRight}
              aria-label={rightOpen ? 'Collapse AI Copilot panel' : 'Expand AI Copilot panel'}
              aria-pressed={rightOpen}
              title="Toggle AI SOC Copilot"
              className={`flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-lg text-xs transition-colors cursor-pointer ${
                rightOpen
                  ? 'bg-white/10 text-[#00F0FF]'
                  : 'text-slate-400 hover:bg-white/5 hover:text-slate-100'
              }`}
            >
              <PanelRight className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </button>
            <span className="h-4 w-px bg-white/10 mx-0.5 hidden sm:block" aria-hidden="true" />
          </>
        )}

        <button
          type="button"
          onClick={onToggleAudio}
          aria-label={audioEnabled ? 'Mute alert audio' : 'Enable alert audio'}
          aria-pressed={audioEnabled}
          title={audioEnabled ? 'Mute synthesized SOC alerts' : 'Unmute synthesized SOC alerts'}
          className={`flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-lg transition-colors cursor-pointer ${
            audioEnabled
              ? 'bg-[#00F0FF]/15 text-[#00F0FF]'
              : 'text-slate-400 hover:bg-white/5 hover:text-slate-100'
          }`}
        >
          {audioEnabled ? <Volume2 className="h-3.5 w-3.5 sm:h-4 sm:w-4" /> : <VolumeX className="h-3.5 w-3.5 sm:h-4 sm:w-4" />}
        </button>

        <button
          type="button"
          onClick={onToggleCinematic}
          aria-label={cinematicMode ? 'Exit Cinematic Mode' : 'Enter Cinematic Mode'}
          aria-pressed={cinematicMode}
          className={`flex h-7 sm:h-8 items-center gap-1.5 rounded-lg px-2 sm:px-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            cinematicMode
              ? 'bg-[#00F0FF] text-[#05070E] font-semibold'
              : 'bg-white/5 text-slate-200 hover:bg-white/10'
          }`}
        >
          {cinematicMode ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
          <span className="hidden sm:inline">{cinematicMode ? 'Exit Cinematic' : 'Cinematic'}</span>
        </button>
      </div>
    </motion.header>
  );
}
