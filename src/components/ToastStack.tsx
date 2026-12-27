import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, Info, ShieldAlert, X } from 'lucide-react';

export interface SocToast {
  id: string;
  tone: 'critical' | 'warning' | 'success' | 'info';
  title: string;
  detail: string;
}

interface ToastStackProps {
  toasts: SocToast[];
  onDismiss: (id: string) => void;
}

const TONE_STYLES: Record<
  SocToast['tone'],
  { border: string; titleColor: string; Icon: typeof ShieldAlert }
> = {
  critical: {
    border: 'border-[#FF2A55]/45',
    titleColor: 'text-[#FF4D72]',
    Icon: ShieldAlert,
  },
  warning: {
    border: 'border-[#F59E0B]/45',
    titleColor: 'text-[#FBBF24]',
    Icon: ShieldAlert,
  },
  success: {
    border: 'border-[#10B981]/45',
    titleColor: 'text-[#34D399]',
    Icon: CheckCircle2,
  },
  info: {
    border: 'border-[#00F0FF]/35',
    titleColor: 'text-[#00F0FF]',
    Icon: Info,
  },
};

export function ToastStack({ toasts, onDismiss }: ToastStackProps) {
  return (
    <div
      aria-live="polite"
      aria-label="Security notifications"
      className="pointer-events-none fixed top-[60px] lg:top-[142px] left-1/2 z-40 flex w-[calc(100vw-24px)] max-w-[400px] -translate-x-1/2 flex-col gap-2"
    >
      <AnimatePresence initial={false}>
        {toasts.map((toast) => {
          const cfg = TONE_STYLES[toast.tone];
          const Icon = cfg.Icon;
          return (
            <motion.div
              key={toast.id}
              layout
              initial={{ opacity: 0, y: -16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -12, scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 320, damping: 30 }}
              data-testid={`soc-toast-${toast.tone}`}
              className={`hud-glass pointer-events-auto flex items-start gap-2.5 rounded-xl px-3.5 py-2.5 ${cfg.border}`}
            >
              <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${cfg.titleColor}`} />
              <div className="min-w-0 flex-1">
                <div className={`text-xs font-semibold leading-tight ${cfg.titleColor}`}>
                  {toast.title}
                </div>
                <p className="mt-0.5 text-[11px] leading-snug text-slate-300">{toast.detail}</p>
              </div>
              <button
                type="button"
                onClick={() => onDismiss(toast.id)}
                aria-label={`Dismiss notification: ${toast.title}`}
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-white/10 hover:text-slate-100 transition-colors cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
