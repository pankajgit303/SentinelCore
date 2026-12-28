import { AnimatePresence, motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, Pause, Play, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useSocStore } from '../../store/useSocStore';

function formatOffset(sec: number): string {
  const sign = sec < 0 ? '−' : '+';
  return `T${sign}${Math.abs(sec).toFixed(1)}s`;
}

export function ForensicTimelineBar() {
  const cinematicMode = useSocStore((s) => s.cinematicMode);
  const timeline = useSocStore((s) => s.socState.timeline);
  const timelineExpanded = useSocStore((s) => s.timelineExpanded);
  const replayStepIndex = useSocStore((s) => s.replayStepIndex);
  const setTimelineExpanded = useSocStore((s) => s.setTimelineExpanded);
  const setReplayStepIndex = useSocStore((s) => s.setReplayStepIndex);

  const [playing, setPlaying] = useState(false);

  const currentIdx =
    replayStepIndex !== null && replayStepIndex < timeline.length
      ? replayStepIndex
      : Math.max(0, timeline.length - 1);

  useEffect(() => {
    if (!playing || timeline.length === 0) return;
    const timer = window.setInterval(() => {
      const idx = useSocStore.getState().replayStepIndex ?? 0;
      if (idx + 1 >= timeline.length) {
        setPlaying(false);
        setReplayStepIndex(timeline.length - 1);
      } else {
        setReplayStepIndex(idx + 1);
      }
    }, 1350);
    return () => window.clearInterval(timer);
  }, [playing, timeline.length, setReplayStepIndex]);

  if (cinematicMode || timeline.length === 0) return null;

  const activeEvent = timeline[currentIdx];

  const handleTogglePlay = () => {
    if (playing) {
      setPlaying(false);
      return;
    }
    if (currentIdx >= timeline.length - 1) {
      setReplayStepIndex(0);
    } else if (replayStepIndex === null) {
      setReplayStepIndex(0);
    }
    setPlaying(true);
  };

  return (
    <AnimatePresence>
      {timelineExpanded && activeEvent && (
        <motion.div
          key="forensic-timeline"
          data-testid="forensic-timeline-bar"
          initial={{ opacity: 0, y: -8, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -8, scale: 0.98 }}
          transition={{ duration: 0.2 }}
          className="optical-glass tactical-brackets fixed top-[90px] left-1/2 z-20 w-[min(560px,calc(100vw-24px))] -translate-x-1/2 rounded-xl px-3.5 py-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="rounded bg-[#38BDF8]/15 px-1.5 py-0.5 font-mono text-[9.5px] font-semibold text-[#00E5FF] shrink-0">
                {formatOffset(activeEvent.offsetSec)}
              </span>
              <span className="font-display text-xs font-semibold text-slate-100 truncate">
                {activeEvent.title}
              </span>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setPlaying(false);
                  setReplayStepIndex(Math.max(0, currentIdx - 1));
                }}
                disabled={currentIdx <= 0}
                aria-label="Previous forensic event"
                className="flex h-6 w-6 items-center justify-center rounded border border-white/10 bg-white/[0.04] text-slate-300 transition hover:text-white disabled:opacity-35"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={handleTogglePlay}
                aria-label={playing ? 'Pause forensic replay' : 'Play forensic replay'}
                className="inline-flex h-6 items-center gap-1 rounded border border-[#38BDF8]/40 bg-[#38BDF8]/15 px-2 font-mono text-[10px] text-[#00E5FF] transition hover:bg-[#38BDF8]/25"
              >
                {playing ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                <span>{playing ? 'Pause' : 'Replay'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setPlaying(false);
                  setReplayStepIndex(Math.min(timeline.length - 1, currentIdx + 1));
                }}
                disabled={currentIdx >= timeline.length - 1}
                aria-label="Next forensic event"
                className="flex h-6 w-6 items-center justify-center rounded border border-white/10 bg-white/[0.04] text-slate-300 transition hover:text-white disabled:opacity-35"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setPlaying(false);
                  setReplayStepIndex(null);
                  setTimelineExpanded(false);
                }}
                aria-label="Close forensic timeline"
                className="ml-0.5 flex h-6 w-6 items-center justify-center rounded text-slate-400 transition hover:bg-white/5 hover:text-slate-200"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <p className="mt-1 text-[11px] leading-snug text-slate-400 line-clamp-1">
            {activeEvent.detail}
          </p>

          {/* Interactive Timeline Scrubber */}
          <div className="mt-2 flex items-center gap-2">
            <input
              type="range"
              min={0}
              max={Math.max(0, timeline.length - 1)}
              step={1}
              value={currentIdx}
              aria-label="Forensic timeline scrubber"
              onChange={(e) => {
                setPlaying(false);
                setReplayStepIndex(Number(e.target.value));
              }}
              className="h-1 flex-1 cursor-pointer appearance-none rounded-full bg-white/15 accent-[#00E5FF]"
            />
            <span className="font-mono text-[10px] text-slate-400 shrink-0">
              {currentIdx + 1}/{timeline.length}
            </span>
          </div>

          {/* Discrete Timeline Event Markers */}
          <div className="mt-1.5 flex items-center justify-between gap-1">
            {timeline.map((ev, idx) => {
              const selected = idx === currentIdx;
              const dotCol =
                ev.kind === 'contain'
                  ? 'bg-[#10B981]'
                  : ev.kind === 'block'
                    ? 'bg-[#F59E0B]'
                    : ev.kind === 'detect' || ev.kind === 'escalate'
                      ? 'bg-[#FF2A55]'
                      : 'bg-[#38BDF8]';
              return (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => {
                    setPlaying(false);
                    setReplayStepIndex(idx);
                  }}
                  title={`${formatOffset(ev.offsetSec)} · ${ev.title}`}
                  className={`flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[9px] transition ${
                    selected
                      ? 'bg-white/12 text-slate-100 ring-1 ring-[#38BDF8]/50'
                      : 'text-slate-500 hover:text-slate-300'
                  }`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${dotCol}`} />
                  <span className="hidden sm:inline">{formatOffset(ev.offsetSec)}</span>
                </button>
              );
            })}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
