import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, CheckCircle2, Info, ShieldAlert, X } from 'lucide-react';
import { useSocStore, type SocToast } from '../../store/useSocStore';

interface ToastStackProps {
  toasts: SocToast[];
  onDismiss: (id: string) => void;
}

export function ToastStack({ toasts, onDismiss }: ToastStackProps) {
  const rightRailOpen = useSocStore((s) => s.rightRailOpen);

  return (
    <div
      aria-live="polite"
      className={`pointer-events-none fixed bottom-[98px] z-40 hidden sm:flex w-[288px] flex-col gap-1.5 transition-[right] duration-200 ${
        rightRailOpen ? 'right-4 lg:right-[334px]' : 'right-16'
      }`}
    >
      <AnimatePresence initial={false}>
        {toasts.map((toast) => {
          const styles =
            toast.tone === 'critical'
              ? {
                  border: 'border-[#FF2A55]/40',
                  accent: 'text-[#FF2A55]',
                  bar: 'bg-[#FF2A55]',
                  Icon: ShieldAlert,
                }
              : toast.tone === 'warning'
                ? {
                    border: 'border-[#F59E0B]/40',
                    accent: 'text-[#F59E0B]',
                    bar: 'bg-[#F59E0B]',
                    Icon: AlertTriangle,
                  }
                : toast.tone === 'success'
                  ? {
                      border: 'border-[#10B981]/40',
                      accent: 'text-[#10B981]',
                      bar: 'bg-[#10B981]',
                      Icon: CheckCircle2,
                    }
                  : {
                      border: 'border-[#38BDF8]/35',
                      accent: 'text-[#38BDF8]',
                      bar: 'bg-[#38BDF8]',
                      Icon: Info,
                    };
          const Icon = styles.Icon;

          return (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, x: 18, scale: 0.97 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: 18, scale: 0.97 }}
              transition={{ duration: 0.2 }}
              className={`optical-glass pointer-events-auto relative overflow-hidden rounded-lg border ${styles.border} px-3 py-2`}
            >
              <span className={`absolute inset-y-0 left-0 w-0.5 ${styles.bar}`} />
              <div className="flex items-start gap-2">
                <Icon className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${styles.accent}`} />
                <div className="min-w-0 flex-1">
                  <div className="font-display text-[11px] font-semibold text-slate-100 truncate">
                    {toast.title}
                  </div>
                  <div className="mt-0.5 text-[10.5px] leading-snug text-slate-400 line-clamp-2">
                    {toast.detail}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onDismiss(toast.id)}
                  aria-label="Dismiss notification"
                  className="rounded p-0.5 text-slate-500 transition hover:bg-white/5 hover:text-slate-200"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
