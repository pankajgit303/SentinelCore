import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity,
  Eye,
  EyeOff,
  Globe2,
  Network,
  PanelLeft,
  PanelRight,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { AdminPolicySettings, SpatialViewMode, ThreatLevel } from '../types/soc';

interface TopTelemetryBarProps {
  threatLevel: ThreatLevel;
  viewMode: SpatialViewMode;
  onChangeViewMode: (mode: SpatialViewMode) => void;
  adminPolicy: AdminPolicySettings;
  adminOpen: boolean;
  onToggleAdmin: () => void;
  cinematicMode: boolean;
  audioEnabled: boolean;
  leftOpen: boolean;
  rightOpen: boolean;
  onToggleCinematic: () => void;
  onToggleAudio: () => void;
  onRestoreBaseline: () => void;
  onToggleLeft: () => void;
  onToggleRight: () => void;
}

export function TopTelemetryBar({
  threatLevel,
  viewMode,
  onChangeViewMode,
  adminPolicy,
  adminOpen,
  onToggleAdmin,
  cinematicMode,
  audioEnabled,
  leftOpen,
  rightOpen,
  onToggleCinematic,
  onToggleAudio,
  onRestoreBaseline,
  onToggleLeft,
  onToggleRight,
}: TopTelemetryBarProps) {
  const statusConfig =
    threatLevel === 'CRITICAL BREACH'
      ? {
          text: 'CRITICAL',
          fullText: 'CRITICAL BREACH',
          textClass: 'text-[#FF3D64]',
          borderClass:
            'border-[#FF2A55]/45 bg-[#FF2A55]/14 shadow-[0_0_16px_rgba(255,42,85,0.22)]',
          Icon: ShieldAlert,
        }
      : threatLevel === 'ELEVATED'
        ? {
            text: 'ELEVATED',
            fullText: 'ELEVATED',
            textClass: 'text-[#FBBF24]',
            borderClass:
              'border-[#F59E0B]/45 bg-[#F59E0B]/14 shadow-[0_0_14px_rgba(245,158,11,0.18)]',
            Icon: Activity,
          }
        : {
            text: 'NOMINAL',
            fullText: 'NOMINAL',
            textClass: 'text-[#34D399]',
            borderClass: 'border-[#10B981]/35 bg-[#10B981]/10',
            Icon: ShieldCheck,
          };

  const StatusIcon = statusConfig.Icon;
  const adminHasActiveAutomation =
    adminPolicy.autonomousMitigation ||
    adminPolicy.demoAutopilot ||
    adminPolicy.defensePosture === 'lockdown';

  return (
    <motion.header
      initial={{ y: -24, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 320, damping: 30 }}
      className="fixed top-2 sm:top-2.5 left-2 sm:left-3 right-2 sm:right-3 z-30 pointer-events-none flex items-center justify-between gap-1.5 sm:gap-2"
    >
      {/* Left: Brand Lockup & Animated Status Pill */}
      <div className="hud-glass pointer-events-auto flex items-center gap-1.5 sm:gap-2.5 rounded-xl px-2 sm:px-3 py-1.5 shadow-lg min-w-0">
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <div className="flex h-6 w-6 sm:h-7 sm:w-7 items-center justify-center rounded-lg border border-[#00F0FF]/35 bg-[#00F0FF]/10">
            <svg
              viewBox="0 0 24 24"
              className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-[#00F0FF]"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
            >
              <polygon points="12 2 21 7 21 17 12 22 3 17 3 7 12 2" />
              <circle cx="12" cy="12" r="3" />
            </svg>
          </div>
          <span className="text-[11px] sm:text-[13px] font-semibold tracking-tight text-slate-100 whitespace-nowrap">
            SentinelCore 3D
          </span>
        </div>

        <span className="h-4 w-px bg-white/10 hidden sm:block" aria-hidden="true" />

        <AnimatePresence mode="wait">
          <motion.div
            key={threatLevel}
            initial={{ opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.94 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            data-testid="threat-status-badge"
            className={`flex items-center gap-1 rounded-md border px-1.5 sm:px-2 py-0.5 font-mono text-[9px] sm:text-[10px] font-semibold tracking-wider whitespace-nowrap ${statusConfig.borderClass} ${statusConfig.textClass}`}
          >
            <StatusIcon className="hidden sm:block h-3 w-3 shrink-0" />
            <span className="sm:hidden">{statusConfig.text}</span>
            <span className="hidden sm:inline">{statusConfig.fullText}</span>
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Center: Seamless Dual-Mode 3D Spatial View Switcher (Global Threat Map <-> Internal Topology) */}
      <AnimatePresence>
        {!cinematicMode && (
          <motion.div
            key="view-switcher"
            initial={{ y: -12, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -16, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 320, damping: 30 }}
            role="tablist"
            aria-label="3D Spatial View Mode"
            className="hud-glass pointer-events-auto hidden md:flex items-center gap-1 rounded-xl p-1 shadow-lg shrink-0"
          >
            {(
              [
                { id: 'global', label: 'Global Threat Map', shortLabel: 'Global Map', Icon: Globe2 },
                {
                  id: 'topology',
                  label: 'Internal Topology',
                  shortLabel: 'Topology',
                  Icon: Network,
                },
              ] as const
            ).map(({ id, label, shortLabel, Icon }) => {
              const isActive = viewMode === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  data-testid={`view-switch-${id}`}
                  onClick={() => onChangeViewMode(id)}
                  className={`relative flex items-center gap-1.5 rounded-lg px-2.5 lg:px-3 py-1.5 text-[11.5px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    isActive ? 'text-[#00F0FF]' : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="spatial-view-active"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0 -z-10 rounded-lg border border-[#00F0FF]/45 bg-[#00F0FF]/14 shadow-[0_0_16px_rgba(0,240,255,0.2)]"
                    />
                  )}
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span className="hidden lg:inline">{label}</span>
                  <span className="lg:hidden">{shortLabel}</span>
                </button>
              );
            })}
            <kbd
              title="Toggle Global Map / Internal Topology (Shortcut: G)"
              className="hidden xl:inline-block mx-1 rounded border border-white/15 bg-black/35 px-1.5 py-0.5 font-mono text-[9px] text-slate-400"
            >
              G
            </kbd>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Right: Panel Drawers, SecOps Admin Policy, Reset, Audio & Cinematic Mode */}
      <div className="hud-glass pointer-events-auto flex items-center gap-0.5 sm:gap-1 rounded-xl p-1 shadow-lg shrink-0">
        {!cinematicMode && (
          <>
            {/* Compact Mobile View Switcher Toggle (< md) */}
            <motion.button
              type="button"
              whileTap={{ scale: 0.95 }}
              onClick={() => onChangeViewMode(viewMode === 'global' ? 'topology' : 'global')}
              aria-label={
                viewMode === 'global'
                  ? 'Switch to Internal Topology'
                  : 'Switch to Global Threat Map'
              }
              className="flex md:hidden h-7 w-7 items-center justify-center rounded-lg bg-[#00F0FF]/14 text-[#00F0FF] cursor-pointer"
            >
              {viewMode === 'global' ? (
                <Network className="h-3.5 w-3.5" />
              ) : (
                <Globe2 className="h-3.5 w-3.5" />
              )}
            </motion.button>

            <motion.button
              type="button"
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.96 }}
              onClick={onToggleLeft}
              aria-label={leftOpen ? 'Collapse Threat Intel panel' : 'Expand Threat Intel panel'}
              aria-pressed={leftOpen}
              title="Toggle Threat Intel & SIEM Panel"
              className={`flex h-7 w-7 sm:h-7.5 sm:w-7.5 items-center justify-center rounded-lg text-xs transition-colors cursor-pointer ${
                leftOpen
                  ? 'bg-white/10 text-[#00F0FF]'
                  : 'text-slate-400 hover:bg-white/[0.06] hover:text-slate-100'
              }`}
            >
              <PanelLeft className="h-3.5 w-3.5" />
            </motion.button>

            <motion.button
              type="button"
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.96 }}
              onClick={onToggleRight}
              aria-label={rightOpen ? 'Collapse AI Copilot panel' : 'Expand AI Copilot panel'}
              aria-pressed={rightOpen}
              title="Toggle AI SOC Copilot"
              className={`flex h-7 w-7 sm:h-7.5 sm:w-7.5 items-center justify-center rounded-lg text-xs transition-colors cursor-pointer ${
                rightOpen
                  ? 'bg-white/10 text-[#00F0FF]'
                  : 'text-slate-400 hover:bg-white/[0.06] hover:text-slate-100'
              }`}
            >
              <PanelRight className="h-3.5 w-3.5" />
            </motion.button>

            {/* 1-Click SecOps Admin Policy Drawer Button */}
            <motion.button
              type="button"
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.96 }}
              onClick={onToggleAdmin}
              aria-label="Open SecOps Admin Policy"
              aria-expanded={adminOpen}
              title="SecOps Admin Policy & Automation"
              className={`relative flex h-7 w-7 sm:h-7.5 sm:w-7.5 items-center justify-center rounded-lg transition-colors cursor-pointer ${
                adminOpen
                  ? 'bg-[#00F0FF]/20 text-[#00F0FF] border border-[#00F0FF]/40'
                  : adminHasActiveAutomation
                    ? 'bg-[#10B981]/14 text-[#34D399] hover:bg-[#10B981]/22'
                    : 'text-slate-400 hover:bg-white/[0.06] hover:text-slate-100'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
            </motion.button>

            <motion.button
              type="button"
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.96 }}
              onClick={onRestoreBaseline}
              aria-label="Reset Baseline (R)"
              title="Restore Baseline (Shortcut: R)"
              className="hidden sm:flex h-7.5 w-7.5 items-center justify-center rounded-lg text-slate-400 hover:bg-white/[0.06] hover:text-[#34D399] transition-colors cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </motion.button>
            <span className="h-4 w-px bg-white/10 mx-0.5 hidden sm:block" aria-hidden="true" />
          </>
        )}

        <motion.button
          type="button"
          whileHover={{ y: -1 }}
          whileTap={{ scale: 0.96 }}
          onClick={onToggleAudio}
          aria-label={audioEnabled ? 'Mute alert audio' : 'Enable alert audio'}
          aria-pressed={audioEnabled}
          title={audioEnabled ? 'Mute synthesized SOC alerts' : 'Enable synthesized SOC alerts'}
          className={`flex h-7 w-7 sm:h-7.5 sm:w-7.5 items-center justify-center rounded-lg transition-colors cursor-pointer ${
            audioEnabled
              ? 'bg-[#00F0FF]/15 text-[#00F0FF]'
              : 'text-slate-400 hover:bg-white/[0.06] hover:text-slate-100'
          }`}
        >
          {audioEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
        </motion.button>

        <motion.button
          type="button"
          whileHover={{ y: -1 }}
          whileTap={{ scale: 0.96 }}
          onClick={onToggleCinematic}
          aria-label={cinematicMode ? 'Exit Cinematic Mode' : 'Enter Cinematic Mode'}
          aria-pressed={cinematicMode}
          title={
            cinematicMode ? 'Exit Cinematic Mode (Shortcut: C or Esc)' : 'Cinematic Mode (Shortcut: C)'
          }
          className={`flex h-7 sm:h-7.5 items-center gap-1.5 rounded-lg px-2 sm:px-2.5 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            cinematicMode
              ? 'bg-[#00F0FF] text-[#04070F] font-semibold shadow-[0_0_16px_rgba(0,240,255,0.35)]'
              : 'bg-white/[0.06] text-slate-200 hover:bg-white/[0.11]'
          }`}
        >
          {cinematicMode ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
          <span className="hidden sm:inline">{cinematicMode ? 'Exit Cinematic' : 'Cinematic'}</span>
          {!cinematicMode && (
            <kbd className="hidden xl:inline-block rounded border border-white/15 bg-black/30 px-1 py-px font-mono text-[9px] text-slate-400">
              C
            </kbd>
          )}
        </motion.button>
      </div>
    </motion.header>
  );
}
