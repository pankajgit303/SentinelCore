import { Camera, Flame, RotateCcw } from 'lucide-react';
import { GLOBE_CAMERA_PRESETS } from '../../data/geoData';
import { CAMERA_PRESETS, SCENARIO_LIST } from '../../data/topology';
import { useSocStore } from '../../store/useSocStore';
import type { CameraPresetId, GlobeCameraPresetId } from '../../types/soc';

const GLOBE_PRESET_ORDER: Array<{ id: GlobeCameraPresetId; shortLabel: string }> = [
  { id: 'india-focus', shortLabel: 'India Focus' },
  { id: 'global-orbit', shortLabel: 'Global Orbit' },
  { id: 'west-bfsi', shortLabel: 'West/BFSI' },
  { id: 'north-gov', shortLabel: 'North/Gov' },
  { id: 'south-cloud', shortLabel: 'South/Cloud' },
  { id: 'focus-threat', shortLabel: 'Threat' },
];

const TOPOLOGY_PRESET_ORDER: Array<{ id: CameraPresetId; shortLabel: string }> = [
  { id: 'overview', shortLabel: 'Overview' },
  { id: 'dmz', shortLabel: 'DMZ' },
  { id: 'vault', shortLabel: 'Vault' },
  { id: 'focus-threat', shortLabel: 'Threat' },
];

export function BottomCommandDock() {
  const cinematicMode = useSocStore((s) => s.cinematicMode);
  const viewMode = useSocStore((s) => s.viewMode);
  const operationMode = useSocStore((s) => s.operationMode);
  const activeScenarioId = useSocStore((s) => s.socState.activeScenarioId);
  const killChainStep = useSocStore((s) => s.socState.killChainStep);
  const cameraPreset = useSocStore((s) => s.cameraPreset);
  const globeCameraPreset = useSocStore((s) => s.globeCameraPreset);

  const triggerScenario = useSocStore((s) => s.triggerScenario);
  const restoreBaseline = useSocStore((s) => s.restoreBaseline);
  const selectCameraPreset = useSocStore((s) => s.selectCameraPreset);
  const selectGlobeCameraPreset = useSocStore((s) => s.selectGlobeCameraPreset);
  const cycleCameraPreset = useSocStore((s) => s.cycleCameraPreset);

  if (cinematicMode) return null;

  return (
    <div
      data-testid="bottom-command-dock"
      className="pointer-events-none fixed inset-x-3 bottom-[44px] z-20 flex justify-center"
    >
      <div className="optical-glass tactical-brackets pointer-events-auto flex max-w-full items-center gap-2 overflow-x-auto soc-scroll rounded-xl px-2.5 py-1.5">
        {/* Section 1: 7 India-Specific Threat Simulations (Clearly Badged SIMULATED DRILL) */}
        <div className="flex items-center gap-1 shrink-0">
          <span
            data-testid="dock-drill-badge"
            className={`hidden xl:inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 font-mono text-[8.8px] font-semibold tracking-wider uppercase ${
              operationMode === 'simulation-lab'
                ? 'border-[#F59E0B]/45 bg-[#F59E0B]/16 text-[#FBBF24]'
                : 'border-white/10 bg-white/[0.03] text-slate-400'
            }`}
          >
            <Flame className="h-2.5 w-2.5 text-[#FF2A55]" />
            <span>SIMULATED DRILL</span>
          </span>

          {SCENARIO_LIST.map((sc) => {
            const isActive = activeScenarioId === sc.id;
            const toneClass = isActive
              ? sc.isFalsePositive
                ? 'border-[#F59E0B]/60 bg-[#F59E0B]/20 text-[#F59E0B]'
                : 'border-[#FF2A55]/60 bg-[#FF2A55]/20 text-[#FF2A55]'
              : sc.isFalsePositive
                ? 'border-white/[0.08] bg-white/[0.03] text-slate-300 hover:border-[#F59E0B]/40 hover:text-[#F59E0B]'
                : 'border-white/[0.08] bg-white/[0.03] text-slate-300 hover:border-[#FF2A55]/40 hover:text-white';

            return (
              <button
                key={sc.id}
                type="button"
                onClick={() => triggerScenario(sc.id)}
                title={`${sc.name} (${sc.mitreId}) — ${sc.summary}`}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-medium whitespace-nowrap transition ${toneClass}`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    sc.isFalsePositive
                      ? 'bg-[#F59E0B]'
                      : isActive
                        ? 'bg-[#FF2A55] animate-ping'
                        : 'bg-[#FF2A55]/75'
                  }`}
                />
                <span>{sc.shortName}</span>
              </button>
            );
          })}

          {(activeScenarioId || killChainStep === 5) && (
            <button
              type="button"
              onClick={restoreBaseline}
              title="Restore India Sovereign Baseline (R)"
              className="inline-flex items-center gap-1 rounded-lg border border-[#10B981]/35 bg-[#10B981]/12 px-2 py-1 font-mono text-[10px] font-medium text-[#10B981] transition hover:bg-[#10B981]/20"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Clear</span>
            </button>
          )}
        </div>

        <span className="h-5 w-px bg-white/[0.12] shrink-0" />

        {/* Section 2: India-Focused Camera Presets */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={cycleCameraPreset}
            title="Cycle 3D Sovereign Camera Angle"
            className="inline-flex items-center gap-1 rounded-lg border border-white/[0.08] bg-white/[0.03] px-2 py-1 font-mono text-[9.5px] font-semibold tracking-wider text-slate-300 uppercase transition hover:border-[#38BDF8]/45 hover:text-[#00E5FF]"
          >
            <Camera className="h-3 w-3 text-[#38BDF8]" />
            <span className="hidden sm:inline">Camera</span>
          </button>

          {viewMode === 'global'
            ? GLOBE_PRESET_ORDER.map((p) => {
                const active = globeCameraPreset === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => selectGlobeCameraPreset(p.id)}
                    title={GLOBE_CAMERA_PRESETS[p.id].label}
                    className={`rounded-lg border px-2 py-1 font-mono text-[10.5px] whitespace-nowrap transition ${
                      active
                        ? 'border-[#38BDF8]/55 bg-[#38BDF8]/20 text-[#00E5FF]'
                        : 'border-white/[0.08] bg-white/[0.025] text-slate-300 hover:border-white/20 hover:text-white'
                    }`}
                  >
                    {p.shortLabel}
                  </button>
                );
              })
            : TOPOLOGY_PRESET_ORDER.map((p) => {
                const active = cameraPreset === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => selectCameraPreset(p.id)}
                    title={CAMERA_PRESETS[p.id].label}
                    className={`rounded-lg border px-2 py-1 font-mono text-[10.5px] whitespace-nowrap transition ${
                      active
                        ? 'border-[#38BDF8]/55 bg-[#38BDF8]/20 text-[#00E5FF]'
                        : 'border-white/[0.08] bg-white/[0.025] text-slate-300 hover:border-white/20 hover:text-white'
                    }`}
                  >
                    {p.shortLabel}
                  </button>
                );
              })}
        </div>
      </div>
    </div>
  );
}
