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
      <div className="optical-glass pointer-events-auto flex items-center gap-1 overflow-x-auto soc-scroll rounded-full px-2.5 py-1">
        <span className="hidden sm:inline pr-1 font-mono text-[9px] font-semibold tracking-widest text-slate-500 uppercase shrink-0">
          Kill Chain
        </span>

        {KILL_CHAIN_PHASES.map((phase, idx) => {
          const isCurrent = killChainStep === phase.step;
          const isPassed = killChainStep > phase.step;
          const clickable = timeline.length > 0;

          let chipClass = 'text-slate-500 border-transparent';
          let dotClass = 'bg-slate-600';

          if (phase.step === 5 && isContained) {
            chipClass = 'bg-[#10B981]/18 border-[#10B981]/45 text-[#10B981]';
            dotClass = 'bg-[#10B981]';
          } else if (isCurrent) {
            chipClass = isElevated
              ? 'bg-[#F59E0B]/18 border-[#F59E0B]/45 text-[#F59E0B]'
              : 'bg-[#FF2A55]/18 border-[#FF2A55]/50 text-[#FF2A55]';
            dotClass = isElevated ? 'bg-[#F59E0B] animate-pulse' : 'bg-[#FF2A55] animate-pulse';
          } else if (isPassed) {
            chipClass = isContained
              ? 'text-slate-300 border-white/10 bg-white/[0.03]'
              : 'text-[#FF2A55]/80 border-[#FF2A55]/25 bg-[#FF2A55]/8';
            dotClass = isContained ? 'bg-[#10B981]/70' : 'bg-[#FF2A55]/80';
          }

          return (
            <div key={phase.id} className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                disabled={!clickable}
                onClick={() => handlePhaseClick(phase.id)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-mono text-[10px] font-medium transition ${chipClass} ${
                  clickable ? 'cursor-pointer hover:border-white/25' : 'cursor-default'
                }`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${dotClass}`} />
                <span className="whitespace-nowrap">{phase.label}</span>
              </button>
              {idx < KILL_CHAIN_PHASES.length - 1 && (
                <ChevronRight className="h-3 w-3 text-slate-600 shrink-0" />
              )}
            </div>
          );
        })}

        {timeline.length > 0 && (
          <>
            <span className="mx-1 h-3.5 w-px bg-white/10 shrink-0" />
            <button
              type="button"
              onClick={() => setTimelineExpanded(!timelineExpanded)}
              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] transition shrink-0 ${
                timelineExpanded
                  ? 'border-[#38BDF8]/45 bg-[#38BDF8]/18 text-[#00E5FF]'
                  : 'border-white/10 bg-white/[0.04] text-slate-300 hover:text-white'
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
