import { ChevronRight, History } from 'lucide-react';
import { KILL_CHAIN_PHASES } from '../../engine/socEngine';
import { useSocStore } from '../../store/useSocStore';

export function KillChainStepper() {
  const cinematicMode = useSocStore((s) => s.cinematicMode);
  const socState = useSocStore((s) => s.socState);
  const timelineExpanded = useSocStore((s) => s.timelineExpanded);
  const setTimelineExpanded = useSocStore((s) => s.setTimelineExpanded);
  const setReplayStepIndex = useSocStore((s) => s.setReplayStepIndex);

  if (cinematicMode) return null;

  const { killChainStep, threatLevel, timeline } = socState;
  const isContained = killChainStep === 5;
  const isElevated = threatLevel === 'ELEVATED';

  const handlePhaseClick = (phaseId: string) => {
    if (timeline.length === 0) return;
    const matchIdx = timeline.findIndex((t) => t.phase === phaseId);
    setTimelineExpanded(true);
    if (matchIdx >= 0) {
      setReplayStepIndex(matchIdx);
    }
  };

  return (
    <div
      data-testid="kill-chain-stepper"
      className="pointer-events-none fixed top-[56px] left-1/2 z-20 flex -translate-x-1/2 items-center px-3 max-w-[calc(100vw-24px)]"
    >
      <div className="optical-glass pointer-events-auto flex items-center gap-1 overflow-x-auto soc-scroll rounded-full px-3 py-1">
        <span className="hidden sm:inline pr-1.5 font-mono text-[9.5px] font-semibold tracking-widest text-slate-300 uppercase shrink-0">
          Kill Chain
        </span>

        {KILL_CHAIN_PHASES.map((phase, idx) => {
          const isCurrent = killChainStep === phase.step;
          const isPassed = killChainStep > phase.step;
          const clickable = timeline.length > 0;

          // High-contrast crisp inactive legibility against dark space obsidian canvas
          let chipClass = 'text-slate-200/90 border-white/[0.1] bg-white/[0.03]';
          let dotClass = 'bg-slate-400';

          if (phase.step === 5 && isContained) {
            chipClass =
              'bg-[#10B981]/20 border-[#10B981]/55 text-[#34D399] shadow-[0_0_12px_rgba(16,185,129,0.2)]';
            dotClass = 'bg-[#10B981]';
          } else if (isCurrent) {
            chipClass = isElevated
              ? 'bg-[#F59E0B]/20 border-[#F59E0B]/55 text-[#FBBF24] shadow-[0_0_12px_rgba(245,158,11,0.22)]'
              : 'bg-[#FF2A55]/22 border-[#FF2A55]/60 text-[#FF6B8A] shadow-[0_0_14px_rgba(255,42,85,0.25)]';
            dotClass = isElevated ? 'bg-[#F59E0B] animate-pulse' : 'bg-[#FF2A55] animate-pulse';
          } else if (isPassed) {
            chipClass = isContained
              ? 'text-slate-200 border-[#10B981]/25 bg-[#10B981]/[0.07]'
              : 'text-[#FF8FA3] border-[#FF2A55]/35 bg-[#FF2A55]/10';
            dotClass = isContained ? 'bg-[#10B981]/85' : 'bg-[#FF2A55]';
          }

          return (
            <div key={phase.id} className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                disabled={!clickable}
                onClick={() => handlePhaseClick(phase.id)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-medium transition ${chipClass} ${
                  clickable ? 'cursor-pointer hover:border-[#38BDF8]/45 hover:text-white' : 'cursor-default'
                }`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${dotClass}`} />
                <span className="whitespace-nowrap">{phase.label}</span>
              </button>
              {idx < KILL_CHAIN_PHASES.length - 1 && (
                <ChevronRight className="h-3 w-3 text-slate-400 shrink-0" />
              )}
            </div>
          );
        })}

        {timeline.length > 0 && (
          <>
            <span className="mx-1 h-3.5 w-px bg-white/15 shrink-0" />
            <button
              type="button"
              onClick={() => setTimelineExpanded(!timelineExpanded)}
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-medium transition shrink-0 ${
                timelineExpanded
                  ? 'border-[#38BDF8]/50 bg-[#38BDF8]/20 text-[#00E5FF]'
                  : 'border-white/15 bg-white/[0.06] text-slate-200 hover:text-white'
              }`}
            >
              <History className="h-3 w-3" />
              <span>Replay ({timeline.length})</span>
            </button>
          </>
        )}
      </div>
    </div>
  );
}
