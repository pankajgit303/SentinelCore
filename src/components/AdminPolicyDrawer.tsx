import { AnimatePresence, motion } from 'framer-motion';
import {
  Bot,
  Compass,
  Play,
  Radar,
  Shield,
  SlidersHorizontal,
  Tag,
  X,
} from 'lucide-react';
import type { AdminPolicySettings, DefensePosture } from '../types/soc';

interface AdminPolicyDrawerProps {
  open: boolean;
  policy: AdminPolicySettings;
  onUpdatePolicy: (patch: Partial<AdminPolicySettings>) => void;
  onClose: () => void;
}

const POSTURE_OPTIONS: Array<{ id: DefensePosture; label: string; desc: string }> = [
  { id: 'standard', label: 'Standard', desc: 'Balanced L7 telemetry & standard edge alerts.' },
  {
    id: 'zero-trust',
    label: 'Zero-Trust',
    desc: 'Active mTLS perimeter shields & faster MTTD (-14%).',
  },
  {
    id: 'lockdown',
    label: 'Full Lockdown',
    desc: 'Maximum emerald shield domes & aggressive ASN drops.',
  },
];

function PolicyToggleRow({
  label,
  description,
  checked,
  onToggle,
  icon: Icon,
  accentClass = 'bg-[#00F0FF]',
}: {
  label: string;
  description: string;
  checked: boolean;
  onToggle: () => void;
  icon: typeof Bot;
  accentClass?: string;
}) {
  return (
    <div className="flex items-start justify-between gap-3 rounded-xl border border-white/[0.08] bg-white/[0.025] p-3">
      <div className="flex items-start gap-2.5 min-w-0">
        <Icon className="mt-0.5 h-4 w-4 shrink-0 text-[#00F0FF]" />
        <div className="min-w-0">
          <div className="text-xs font-semibold text-slate-100">{label}</div>
          <p className="mt-0.5 text-[11px] leading-snug text-slate-400">{description}</p>
        </div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={onToggle}
        className={`relative mt-0.5 inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors cursor-pointer ${
          checked
            ? 'border-white/20 bg-white/15'
            : 'border-white/10 bg-[#04070F]/80'
        }`}
      >
        <span
          className={`inline-block h-3.5 w-3.5 rounded-full transition-transform ${
            checked ? `translate-x-4 ${accentClass}` : 'translate-x-0.5 bg-slate-500'
          }`}
        />
      </button>
    </div>
  );
}

export function AdminPolicyDrawer({
  open,
  policy,
  onUpdatePolicy,
  onClose,
}: AdminPolicyDrawerProps) {
  const activePostureMeta =
    POSTURE_OPTIONS.find((p) => p.id === policy.defensePosture) ?? POSTURE_OPTIONS[1];

  return (
    <AnimatePresence>
      {open && (
        <>
          {/* Click-away backdrop */}
          <motion.div
            key="admin-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            aria-hidden="true"
            className="fixed inset-0 z-40 bg-black/45"
          />

          {/* Slide-over SecOps Admin Policy Drawer */}
          <motion.aside
            key="admin-drawer"
            role="dialog"
            aria-label="SecOps Admin Policy"
            data-testid="admin-policy-drawer"
            initial={{ x: 380, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 380, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 320, damping: 30 }}
            className="hud-glass fixed top-3 right-3 bottom-3 z-50 flex w-[calc(100vw-24px)] max-w-[350px] flex-col rounded-2xl overflow-hidden"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#00F0FF]/35 bg-[#00F0FF]/10 text-[#00F0FF]">
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                </div>
                <div>
                  <h2 className="text-xs font-semibold text-slate-100">SecOps Admin Policy</h2>
                  <p className="font-mono text-[10px] text-slate-400">
                    Autonomous Response &amp; 3D Engine Controls
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close SecOps Admin Policy"
                className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-slate-100 transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Body */}
            <div className="soc-scroll flex-1 overflow-y-auto p-3.5 space-y-4">
              {/* Automation Section */}
              <div className="space-y-2.5">
                <div className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
                  Autonomous SOAR Engine
                </div>
                <PolicyToggleRow
                  icon={Bot}
                  label="Autonomous AI Mitigation"
                  description="Auto-detects and neutralizes incoming attacks after ~4.5s with full 3D shield deployment."
                  checked={policy.autonomousMitigation}
                  accentClass="bg-[#10B981]"
                  onToggle={() =>
                    onUpdatePolicy({ autonomousMitigation: !policy.autonomousMitigation })
                  }
                />
                <PolicyToggleRow
                  icon={Play}
                  label="Demo Autopilot Mode"
                  description="Automatically cycles global threat scenarios and AI mitigations every 12 seconds."
                  checked={policy.demoAutopilot}
                  accentClass="bg-[#00F0FF]"
                  onToggle={() => onUpdatePolicy({ demoAutopilot: !policy.demoAutopilot })}
                />
              </div>

              {/* Defense Posture 3-Way Segmented Selector */}
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
                  <Shield className="h-3.5 w-3.5 text-[#34D399]" />
                  <span>Defense Posture</span>
                </div>
                <div className="rounded-xl border border-white/[0.08] bg-white/[0.025] p-2.5 space-y-2.5">
                  <div
                    role="radiogroup"
                    aria-label="Defense Posture"
                    className="grid grid-cols-3 gap-1 rounded-lg bg-[#04070F]/80 p-1 border border-white/[0.06]"
                  >
                    {POSTURE_OPTIONS.map((opt) => {
                      const active = policy.defensePosture === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => onUpdatePolicy({ defensePosture: opt.id })}
                          className={`relative rounded-md py-1.5 text-[10.5px] font-medium transition-colors cursor-pointer ${
                            active ? 'text-[#34D399]' : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {active && (
                            <motion.span
                              layoutId="defense-posture-pill"
                              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                              className="absolute inset-0 -z-10 rounded-md border border-[#10B981]/50 bg-[#10B981]/16"
                            />
                          )}
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[11px] leading-snug text-slate-300">
                    {activePostureMeta.desc}
                  </p>
                </div>
              </div>

              {/* Visual & Map Controls */}
              <div className="space-y-2.5">
                <div className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
                  Visual &amp; 3D Spatial Controls
                </div>

                <PolicyToggleRow
                  icon={Compass}
                  label="Auto-Rotate Globe"
                  description="Smooth orbital rotation on the Global Threat Map (pauses automatically when dragging)."
                  checked={policy.autoRotateGlobe}
                  onToggle={() => onUpdatePolicy({ autoRotateGlobe: !policy.autoRotateGlobe })}
                />

                <PolicyToggleRow
                  icon={Tag}
                  label="3D Micro-Labels"
                  description="Show floating 3D coordinate tags above Data Centers and internal network nodes."
                  checked={policy.show3dLabels}
                  onToggle={() => onUpdatePolicy({ show3dLabels: !policy.show3dLabels })}
                />

                <PolicyToggleRow
                  icon={Radar}
                  label="Radar Sweep"
                  description="Toggle rotating holographic cyan floor radar sweep in Internal Topology view."
                  checked={policy.showRadarSweep}
                  onToggle={() => onUpdatePolicy({ showRadarSweep: !policy.showRadarSweep })}
                />

                {/* Packet Density Slider */}
                <div className="rounded-xl border border-white/[0.08] bg-white/[0.025] p-3">
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor="packet-density-slider" className="font-semibold text-slate-100">
                      Packet Density
                    </label>
                    <span className="font-mono text-[11px] text-[#00F0FF] tabular-nums">
                      {Math.round(policy.packetDensity * 100)}%
                    </span>
                  </div>
                  <input
                    id="packet-density-slider"
                    type="range"
                    min={0.4}
                    max={1.8}
                    step={0.1}
                    value={policy.packetDensity}
                    onChange={(e) => onUpdatePolicy({ packetDensity: Number(e.target.value) })}
                    className="mt-2.5 w-full accent-[#00F0FF] cursor-pointer"
                  />
                  <div className="mt-1 flex justify-between font-mono text-[9.5px] text-slate-500">
                    <span>Low (40%)</span>
                    <span>Nominal (100%)</span>
                    <span>Dense (180%)</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Footer Shortcuts Cheat Sheet */}
            <div className="border-t border-white/[0.08] bg-[#04070F]/60 px-4 py-2.5 font-mono text-[10px] text-slate-400 flex items-center justify-between">
              <span>Shortcuts:</span>
              <span className="text-slate-300">G View · C Cinema · R Reset · Esc</span>
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
