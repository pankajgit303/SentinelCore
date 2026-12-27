import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowUpRight,
  Camera,
  Crosshair,
  Flame,
  KeyRound,
  Radio,
  RotateCcw,
  ShieldAlert,
  TrendingUp,
} from 'lucide-react';
import { GLOBE_CAMERA_PRESETS } from '../data/geoData';
import { CAMERA_PRESETS, SCENARIO_LIST } from '../data/topology';
import type {
  CameraPresetId,
  GlobeCameraPresetId,
  ScenarioId,
  SpatialViewMode,
} from '../types/soc';

interface BottomControlDockProps {
  cinematicMode: boolean;
  viewMode: SpatialViewMode;
  activeScenarioId: ScenarioId | null;
  cameraPreset: CameraPresetId;
  globeCameraPreset: GlobeCameraPresetId;
  onTriggerScenario: (scenarioId: ScenarioId) => void;
  onRestoreBaseline: () => void;
  onSelectCamera: (preset: CameraPresetId) => void;
  onSelectGlobeCamera: (preset: GlobeCameraPresetId) => void;
}

const SCENARIO_ICONS: Record<ScenarioId, typeof Flame> = {
  ddos: Flame,
  'credential-stuffing': KeyRound,
  ransomware: ShieldAlert,
  'data-exfiltration': Radio,
  'false-positive': TrendingUp,
};

const TOPOLOGY_CAMERA_ORDER: CameraPresetId[] = ['overview', 'dmz', 'vault', 'focus-threat'];
const GLOBE_CAMERA_ORDER: GlobeCameraPresetId[] = [
  'global-orbit',
  'americas',
  'emea',
  'apac',
  'focus-threat',
];

export function BottomControlDock({
  cinematicMode,
  viewMode,
  activeScenarioId,
  cameraPreset,
  globeCameraPreset,
  onTriggerScenario,
  onRestoreBaseline,
  onSelectCamera,
  onSelectGlobeCamera,
}: BottomControlDockProps) {
  return (
    <div className="fixed bottom-0 left-0 right-0 z-30 pointer-events-none flex flex-col items-center">
      {/* Compact Floating Bottom Dock — Separated Threat Scenarios & Context-Aware Camera Presets */}
      <AnimatePresence>
        {!cinematicMode && (
          <motion.div
            key="bottom-dock"
            data-testid="bottom-dock"
            initial={{ y: 44, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 52, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 320, damping: 30 }}
            className="pointer-events-auto mb-2 flex w-full max-w-[1380px] flex-col lg:flex-row items-center justify-center gap-1.5 sm:gap-2 px-2.5 sm:px-3"
          >
            {/* Threat Scenarios Capsule */}
            <div className="hud-glass flex max-w-full items-center gap-1 sm:gap-1.5 rounded-xl px-2 py-1.5 overflow-x-auto lg:overflow-visible soc-scroll">
              {SCENARIO_LIST.map((sc) => {
                const Icon = SCENARIO_ICONS[sc.id];
                const isActive = activeScenarioId === sc.id;
                const accent = sc.isFalsePositive
                  ? isActive
                    ? 'border-[#F59E0B]/70 bg-[#F59E0B]/18 text-[#FBBF24] shadow-[0_0_16px_rgba(245,158,11,0.22)]'
                    : 'border-white/[0.08] bg-white/[0.025] text-slate-300 hover:border-[#F59E0B]/45 hover:text-[#FBBF24]'
                  : isActive
                    ? 'border-[#FF2A55]/75 bg-[#FF2A55]/20 text-[#FF6B88] shadow-[0_0_18px_rgba(255,42,85,0.25)]'
                    : 'border-white/[0.08] bg-white/[0.025] text-slate-300 hover:border-[#FF2A55]/45 hover:text-slate-100';

                return (
                  <motion.button
                    key={sc.id}
                    type="button"
                    whileHover={{ y: -1 }}
                    whileTap={{ scale: 0.97 }}
                    onClick={() => onTriggerScenario(sc.id)}
                    aria-pressed={isActive}
                    title={`${sc.name} (${sc.mitreId}) · ${sc.sourceCity} (${sc.sourceAsn})`}
                    className={`flex items-center gap-1.5 rounded-lg border px-2 sm:px-2.5 py-1.5 text-[10.5px] sm:text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${accent}`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span>{sc.shortName}</span>
                  </motion.button>
                );
              })}

              <motion.button
                type="button"
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.97 }}
                onClick={onRestoreBaseline}
                title="Restore Baseline (Shortcut: R)"
                className="flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-white/[0.05] px-2 sm:px-2.5 py-1.5 text-[10.5px] sm:text-[11px] font-medium text-slate-200 hover:border-[#10B981]/50 hover:text-[#34D399] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5 shrink-0" />
                <span>Restore Baseline</span>
              </motion.button>
            </div>

            {/* Context-Aware Camera Presets Capsule */}
            <div className="hud-glass flex max-w-full items-center gap-0.5 sm:gap-1 rounded-xl px-2 py-1.5 overflow-x-auto lg:overflow-visible soc-scroll shrink-0">
              <Camera className="h-3.5 w-3.5 text-slate-400 mx-1 hidden sm:block shrink-0" />
              {viewMode === 'global'
                ? GLOBE_CAMERA_ORDER.map((presetId) => {
                    const isCurrent = globeCameraPreset === presetId;
                    return (
                      <motion.button
                        key={presetId}
                        type="button"
                        whileHover={{ y: -1 }}
                        whileTap={{ scale: 0.97 }}
                        onClick={() => onSelectGlobeCamera(presetId)}
                        aria-pressed={isCurrent}
                        className={`relative flex items-center gap-1 rounded-lg px-2 sm:px-2.5 py-1.5 text-[10px] sm:text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          isCurrent ? 'text-[#00F0FF]' : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {isCurrent && (
                          <motion.span
                            layoutId="camera-preset-active"
                            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                            className="absolute inset-0 -z-10 rounded-lg border border-[#00F0FF]/45 bg-[#00F0FF]/14 shadow-[0_0_16px_rgba(0,240,255,0.2)]"
                          />
                        )}
                        {presetId === 'focus-threat' && <Crosshair className="h-3 w-3 shrink-0" />}
                        <span>{GLOBE_CAMERA_PRESETS[presetId].label}</span>
                      </motion.button>
                    );
                  })
                : TOPOLOGY_CAMERA_ORDER.map((presetId) => {
                    const isCurrent = cameraPreset === presetId;
                    return (
                      <motion.button
                        key={presetId}
                        type="button"
                        whileHover={{ y: -1 }}
                        whileTap={{ scale: 0.97 }}
                        onClick={() => onSelectCamera(presetId)}
                        aria-pressed={isCurrent}
                        className={`relative flex items-center gap-1 rounded-lg px-2 sm:px-2.5 py-1.5 text-[10px] sm:text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          isCurrent ? 'text-[#00F0FF]' : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {isCurrent && (
                          <motion.span
                            layoutId="camera-preset-active"
                            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                            className="absolute inset-0 -z-10 rounded-lg border border-[#00F0FF]/45 bg-[#00F0FF]/14 shadow-[0_0_16px_rgba(0,240,255,0.2)]"
                          />
                        )}
                        {presetId === 'focus-threat' && <Crosshair className="h-3 w-3 shrink-0" />}
                        <span>{CAMERA_PRESETS[presetId].label}</span>
                      </motion.button>
                    );
                  })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Clean, Unclipped English Copyright & Hyperlinked Credit Footer */}
      <footer
        data-testid="soc-footer"
        className="pointer-events-auto w-full border-t border-white/[0.08] bg-[#04070F]/88 px-4 pt-1 pb-2.5 text-center"
      >
        <p className="text-[11px] sm:text-xs text-slate-400 tracking-wide leading-relaxed">
          © 2026 SentinelCore 3D • Designed &amp; Developed by{' '}
          <a
            href="https://pankajportfolioo.vercel.app/"
            target="_blank"
            rel="noopener noreferrer"
            className="group inline-flex items-center gap-0.5 text-slate-200 font-medium hover:text-cyan-300 transition-colors underline decoration-cyan-400/35 underline-offset-4 hover:decoration-cyan-300 hover:drop-shadow-[0_0_8px_rgba(34,211,238,0.55)]"
          >
            <span>Pankaj Singha</span>
            <ArrowUpRight className="h-3 w-3 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </a>
        </p>
      </footer>
    </div>
  );
}
