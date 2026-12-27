import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Shield } from 'lucide-react';

interface BootPreloaderProps {
  visible: boolean;
  onComplete: () => void;
}

const BOOT_PHASES = [
  'INITIALIZING SENTINELCORE NEURAL MESH...',
  'CALIBRATING 3D TOPOLOGY...',
  'SYNCHRONIZING ZERO-TRUST TELEMETRY STREAMS...',
];

export function BootPreloader({ visible, onComplete }: BootPreloaderProps) {
  const [progress, setProgress] = useState(0);
  const [phaseIdx, setPhaseIdx] = useState(0);

  useEffect(() => {
    if (!visible) return;
    const durationMs = 1750;
    const start = performance.now();
    let rafId = 0;

    const step = (now: number) => {
      const pct = Math.min(100, ((now - start) / durationMs) * 100);
      setProgress(pct);
      if (pct < 42) setPhaseIdx(0);
      else if (pct < 82) setPhaseIdx(1);
      else setPhaseIdx(2);

      if (pct < 100) {
        rafId = window.requestAnimationFrame(step);
      } else {
        window.setTimeout(onComplete, 120);
      }
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [visible, onComplete]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="boot-preloader"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.45, ease: [0.16, 1, 0.3, 1] } }}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#05070E] px-6"
          role="status"
          aria-live="polite"
        >
          <div className="w-full max-w-md space-y-6">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#00F0FF]/30 bg-[#0B1020]">
                <Shield className="h-5 w-5 text-[#00F0FF]" strokeWidth={1.75} />
              </div>
              <div>
                <h1 className="text-lg font-semibold tracking-tight text-slate-100">
                  SentinelCore 3D
                </h1>
                <p className="text-xs text-slate-400">
                  AI SOC Command Center & Threat Anomaly Detector
                </p>
              </div>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between font-mono text-[11px] tracking-wider text-slate-300">
                <span className="truncate pr-3">{BOOT_PHASES[phaseIdx]}</span>
                <span className="tabular-nums text-[#00F0FF]">{Math.round(progress)}%</span>
              </div>
              <div className="h-1 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#00F0FF] to-[#10B981] transition-[width] duration-75"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>

            <div className="flex items-center justify-between text-[11px] font-mono text-slate-500">
              <span>9 Enterprise Nodes</span>
              <span>MITRE ATT&CK Mesh</span>
              <span>60 FPS WebGL</span>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
