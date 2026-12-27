import { AnimatePresence, motion } from 'framer-motion';
import {
  Camera,
  Crosshair,
  Flame,
  KeyRound,
  Radio,
  RotateCcw,
  ShieldAlert,
  TrendingUp,
} from 'lucide-react';
import { CAMERA_PRESETS, SCENARIO_LIST } from '../data/topology';
import type { CameraPresetId, ScenarioId } from '../types/soc';

interface BottomControlDockProps {
  cinematicMode: boolean;
  activeScenarioId: ScenarioId | null;
  cameraPreset: CameraPresetId;
  onTriggerScenario: (scenarioId: ScenarioId) => void;
  onRestoreBaseline: () => void;
  onSelectCamera: (preset: CameraPresetId) => void;
}

const SCENARIO_ICONS: Record<ScenarioId, typeof Flame> = {
  ddos: Flame,
  'credential-stuffing': KeyRound,
  ransomware: ShieldAlert,
  'data-exfiltration': Radio,
  'false-positive': TrendingUp,
};

const CAMERA_ORDER: CameraPresetId[] = ['overview', 'dmz', 'vault', 'focus-threat'];

export function BottomControlDock({
  cinematicMode,
  activeScenarioId,
  cameraPreset,
  onTriggerScenario,
  onRestoreBaseline,
  onSelectCamera,
}: BottomControlDockProps) {
  return (
    <div className="fixed bottom-0 left-0 right-0 z-30 pointer-events-none flex flex-col items-center">
      {/* Main Simulation & Camera Dock (smoothly slides down in Cinematic Mode) */}
      <AnimatePresence>
        {!cinematicMode && (
          <motion.div
            key="bottom-dock"
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 48, opacity: 0 }}
            transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
            className="pointer-events-auto mb-2 flex w-full max-w-[1360px] flex-col gap-1.5 px-3"
          >
            <div className="hud-glass flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2 rounded-xl px-2.5 py-2 shadow-2xl">
              {/* Threat Simulation Dock (5 1-click Scenarios + Restore Baseline) */}
              <div className="flex items-center gap-1.5 overflow-x-auto lg:overflow-visible soc-scroll pb-0.5 lg:pb-0">
                <span className="hidden 2xl:inline text-[10.5px] font-medium text-slate-400 pr-1 whitespace-nowrap shrink-0">
                  Simulate
                </span>

                {SCENARIO_LIST.map((sc) => {
                  const Icon = SCENARIO_ICONS[sc.id];
                  const isActive = activeScenarioId === sc.id;
                  const accent = sc.isFalsePositive
                    ? isActive
                      ? 'border-[#F59E0B] bg-[#F59E0B]/20 text-[#FBBF24]'
                      : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-[#F59E0B]/45 hover:text-[#FBBF24]'
                    : isActive
                      ? 'border-[#FF2A55] bg-[#FF2A55]/22 text-[#FF6B88]'
                      : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-[#FF2A55]/45 hover:text-slate-100';

                  return (
                    <button
                      key={sc.id}
                      type="button"
                      onClick={() => onTriggerScenario(sc.id)}
                      aria-pressed={isActive}
                      title={`${sc.name} (${sc.mitreId})`}
                      className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${accent}`}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" />
                      <span>{sc.shortName}</span>
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={onRestoreBaseline}
                  className="flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.05] px-2.5 py-1.5 text-[11px] font-medium text-slate-200 hover:border-[#10B981]/50 hover:text-[#34D399] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5 shrink-0" />
                  <span>Restore Baseline</span>
                </button>
              </div>

              <span className="hidden lg:block h-5 w-px bg-white/10 shrink-0" aria-hidden="true" />

              {/* Smooth Camera Presets */}
              <div className="flex items-center gap-1 overflow-x-auto lg:overflow-visible soc-scroll shrink-0">
                <Camera className="h-3.5 w-3.5 text-slate-400 mr-0.5 hidden sm:block shrink-0" />
                {CAMERA_ORDER.map((presetId) => {
                  const isCurrent = cameraPreset === presetId;
                  return (
                    <button
                      key={presetId}
                      type="button"
                      onClick={() => onSelectCamera(presetId)}
                      aria-pressed={isCurrent}
                      className={`flex items-center gap-1 rounded-md px-2 py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        isCurrent
                          ? 'bg-[#00F0FF]/18 text-[#00F0FF] border border-[#00F0FF]/40'
                          : 'text-slate-400 border border-transparent hover:bg-white/[0.05] hover:text-slate-200'
                      }`}
                    >
                      {presetId === 'focus-threat' && <Crosshair className="h-3 w-3 shrink-0" />}
                      <span>{CAMERA_PRESETS[presetId].label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Minimalist Persistent Footer */}
      <footer className="pointer-events-auto w-full border-t border-white/[0.07] bg-[#05070E]/75 px-4 py-1.5 text-center text-[11.5px] text-slate-400">
        <a
          href="https://pankajportfolioo.vercel.app/"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 text-slate-300 hover:text-[#00F0FF] transition-colors"
        >
          ডিজাইন অ্যান্ড ডেভেলপড বাই পঙ্কজ সিংহ
        </a>
      </footer>
    </div>
  );
}
