import { AnimatePresence, motion } from 'framer-motion';
import { ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';

interface BootPreloaderProps {
  visible: boolean;
  onComplete: () => void;
}

const BOOT_STEPS = [
  'ISOLATING INDIA 1:50M SOVEREIGN COASTLINE (ISO-356 · 21.5°N 79.0°E)',
  'LINKING 6 INDIAN HUBS (MUMBAI · DELHI · BLR · HYD · CHENNAI · KOLKATA)',
  'ARMING CERT-IN 6H SLA MONITOR, DPDP DATA LOCK & IST TELEMETRY',
  'ONLINE · SENTINELCORE 3D INDIA SOVEREIGN SOC v2.5',
];

export function BootPreloader({ visible, onComplete }: BootPreloaderProps) {
  const [stepIdx, setStepIdx] = useState(0);

  useEffect(() => {
    if (!visible) return;
    const stepTimer = window.setInterval(() => {
      setStepIdx((i) => Math.min(BOOT_STEPS.length - 1, i + 1));
    }, 240);
    const doneTimer = window.setTimeout(() => {
      onComplete();
    }, 1050);
    return () => {
      window.clearInterval(stepTimer);
      window.clearTimeout(doneTimer);
    };
  }, [visible, onComplete]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="boot-preloader"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.38, ease: 'easeOut' } }}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#03060C]"
        >
          <div className="optical-glass tactical-brackets flex w-[360px] max-w-[90vw] flex-col items-center rounded-xl px-6 py-6 text-center">
            <div className="relative flex h-11 w-11 items-center justify-center rounded-lg border border-[#38BDF8]/30 bg-[#38BDF8]/10">
              <ShieldCheck className="h-5 w-5 text-[#00E5FF]" />
              <span className="absolute -right-1 -top-1 h-2 w-2 animate-ping rounded-full bg-[#00E5FF]" />
            </div>

            <div className="mt-3.5 font-display text-sm font-semibold tracking-wider text-slate-100">
              SENTINEL<span className="text-[#00E5FF]">CORE</span>{' '}
              <span className="font-mono text-[10px] font-medium text-[#38BDF8]">3D · v2.5</span>
            </div>

            <div className="mt-1 font-mono text-[10px] tracking-widest text-slate-400 uppercase">
              India Sovereign Spatial SOC
            </div>

            <div className="mt-4 h-1 w-full overflow-hidden rounded-full bg-white/[0.06]">
              <motion.div
                initial={{ width: '8%' }}
                animate={{ width: '100%' }}
                transition={{ duration: 0.96, ease: 'easeInOut' }}
                className="h-full rounded-full bg-gradient-to-r from-[#F59E0B] via-[#00E5FF] to-[#10B981]"
              />
            </div>

            <div className="mt-2.5 h-4 font-mono text-[9.5px] tracking-wider text-[#38BDF8]/90 truncate w-full">
              {BOOT_STEPS[stepIdx]}
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
