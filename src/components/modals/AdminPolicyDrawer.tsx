import { AnimatePresence, motion } from 'framer-motion';
import {
  Ban,
  Bot,
  Lock,
  Play,
  Shield,
  SlidersHorizontal,
  Volume2,
  X,
} from 'lucide-react';
import { BLOCKABLE_REGIONS } from '../../data/geoData';
import { useSocStore } from '../../store/useSocStore';
import type { DefensePosture } from '../../types/soc';

function ToggleRow({
  label,
  description,
  checked,
  onChange,
  testId,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  testId?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-white/[0.07] bg-white/[0.02] px-3 py-2">
      <div className="min-w-0">
        <div className="font-display text-xs font-medium text-slate-100">{label}</div>
        <div className="text-[10.5px] leading-snug text-slate-400">{description}</div>
      </div>
      <button
        type="button"
        role="switch"
        data-testid={testId}
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative h-5 w-9 shrink-0 rounded-full border transition ${
          checked
            ? 'border-[#10B981]/60 bg-[#10B981]/30'
            : 'border-white/15 bg-white/[0.07]'
        }`}
      >
        <span
          className={`absolute top-0.5 h-3.5 w-3.5 rounded-full transition-all ${
            checked ? 'left-[18px] bg-[#10B981]' : 'left-0.5 bg-slate-400'
          }`}
        />
      </button>
    </div>
  );
}

const POSTURE_OPTIONS: Array<{ id: DefensePosture; label: string; desc: string }> = [
  { id: 'standard', label: 'Standard', desc: '1.0x MTTD · Passive Mesh' },
  { id: 'zero-trust', label: 'Zero-Trust', desc: '0.86x MTTD · mTLS Enforced' },
  { id: 'lockdown', label: 'Full Lockdown', desc: '0.72x MTTD · 3D Shield Domes' },
];

export function AdminPolicyDrawer() {
  const adminOpen = useSocStore((s) => s.adminOpen);
  const policy = useSocStore((s) => s.adminPolicy);
  const setAdminOpen = useSocStore((s) => s.setAdminOpen);
  const updatePolicy = useSocStore((s) => s.updatePolicy);
  const toggleBlockedCountry = useSocStore((s) => s.toggleBlockedCountry);

  return (
    <AnimatePresence>
      {adminOpen && (
        <motion.div
          key="admin-policy-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => setAdminOpen(false)}
          className="fixed inset-0 z-40 flex justify-end bg-black/55 backdrop-blur-[2px]"
        >
          <motion.aside
            data-testid="admin-policy-drawer"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 360, damping: 34 }}
            onClick={(e) => e.stopPropagation()}
            className="optical-glass-elevated flex h-full w-[min(440px,95vw)] flex-col overflow-hidden border-l border-white/10"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-3.5">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#10B981]/35 bg-[#10B981]/14 text-[#10B981]">
                  <SlidersHorizontal className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="font-display text-sm font-semibold text-slate-100">
                    India Sovereign SecOps Policy
                  </h2>
                  <div className="font-mono text-[10px] text-slate-400">
                    CERT-In · NCIIPC · RBI CSF · DPDP Act 2023
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setAdminOpen(false)}
                aria-label="Close SecOps Admin Policy Drawer"
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-slate-400 transition hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Body */}
            <div className="soc-scroll flex-1 space-y-4 overflow-y-auto p-4">
              {/* 1. Sovereign Data Localization & Regulatory Enforcement */}
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 font-mono text-[10px] font-semibold tracking-wider text-[#F59E0B] uppercase">
                  <Lock className="h-3.5 w-3.5 text-[#F59E0B]" />
                  <span>India Sovereign Data Governance</span>
                </div>

                <ToggleRow
                  testId="toggle-data-localization-lock"
                  label="Data Localization Lock (India Sovereign)"
                  description="DPDP Act 2023 & RBI Payment Localization: strictly flags and auto-intercepts cross-border exfiltration arcs attempting to leave Indian hubs."
                  checked={policy.dataLocalizationLock}
                  onChange={(v) => updatePolicy({ dataLocalizationLock: v })}
                />
              </div>

              {/* 2. Autonomous SOAR & Demo Autopilot */}
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 font-mono text-[10px] font-semibold tracking-wider text-slate-300 uppercase">
                  <Bot className="h-3.5 w-3.5 text-[#818CF8]" />
                  <span>Autonomous Orchestration</span>
                </div>

                <ToggleRow
                  label="Autonomous AI Mitigation"
                  description="Auto-neutralizes active threats after ~4.5s with full 3D hexagonal shield dome."
                  checked={policy.autonomousMitigation}
                  onChange={(v) => updatePolicy({ autonomousMitigation: v })}
                />

                <ToggleRow
                  label="Demo Autopilot Mode (12s Showcase)"
                  description="Automatically cycles Indian Sovereign threat scenarios and SOAR mitigations every 12s."
                  checked={policy.demoAutopilot}
                  onChange={(v) => updatePolicy({ demoAutopilot: v })}
                />
              </div>

              {/* 3. Defense Posture Selector */}
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 font-mono text-[10px] font-semibold tracking-wider text-slate-300 uppercase">
                  <Shield className="h-3.5 w-3.5 text-[#10B981]" />
                  <span>Sovereign Defense Posture</span>
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  {POSTURE_OPTIONS.map((opt) => {
                    const active = policy.defensePosture === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => updatePolicy({ defensePosture: opt.id })}
                        className={`rounded-lg border p-2 text-left transition ${
                          active
                            ? 'border-[#10B981]/55 bg-[#10B981]/16 text-white'
                            : 'border-white/[0.07] bg-white/[0.02] text-slate-400 hover:border-white/20'
                        }`}
                      >
                        <div className="font-display text-xs font-semibold">{opt.label}</div>
                        <div className="mt-0.5 font-mono text-[9px] text-slate-400">{opt.desc}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 4. Live Cross-Border Geo-IP Blocklist Manager */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 font-mono text-[10px] font-semibold tracking-wider text-slate-300 uppercase">
                    <Ban className="h-3.5 w-3.5 text-[#FF2A55]" />
                    <span>Cross-Border Geo-IP Blocklist</span>
                  </div>
                  {policy.blockedCountries.length > 0 && (
                    <button
                      type="button"
                      onClick={() => updatePolicy({ blockedCountries: [] })}
                      className="font-mono text-[9.5px] text-[#38BDF8] hover:underline"
                    >
                      Unblock All ({policy.blockedCountries.length})
                    </button>
                  )}
                </div>
                <p className="text-[11px] text-slate-400">
                  Block foreign ingress ASNs live and watch red arcs deflect off the Indian
                  sovereign perimeter shield.
                </p>

                <div className="grid grid-cols-2 gap-1.5">
                  {BLOCKABLE_REGIONS.map((reg) => {
                    const blocked = policy.blockedCountries.includes(reg.code);
                    return (
                      <button
                        key={reg.code}
                        type="button"
                        onClick={() => toggleBlockedCountry(reg.code)}
                        className={`flex items-center justify-between rounded-lg border px-2.5 py-1.5 text-left transition ${
                          blocked
                            ? 'border-[#FF2A55]/50 bg-[#FF2A55]/15 text-[#FF2A55]'
                            : 'border-white/[0.07] bg-white/[0.02] text-slate-300 hover:border-white/20'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="font-display text-[11px] font-semibold truncate">
                            {reg.code} · {reg.city}
                          </div>
                          <div className="font-mono text-[9px] text-slate-400">{reg.asn}</div>
                        </div>
                        <span
                          className={`rounded px-1.5 py-px font-mono text-[8.5px] font-semibold shrink-0 ${
                            blocked
                              ? 'bg-[#FF2A55]/25 text-[#FF2A55]'
                              : 'bg-white/[0.06] text-slate-400'
                          }`}
                        >
                          {blocked ? 'DROP' : 'ALLOW'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 5. Spatial Renderer & Audio Controls */}
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 font-mono text-[10px] font-semibold tracking-wider text-slate-300 uppercase">
                  <Play className="h-3.5 w-3.5 text-[#38BDF8]" />
                  <span>3D Spatial &amp; Audio Telemetry</span>
                </div>

                <ToggleRow
                  label="Subsea Fiber Cable Corridors"
                  description="Plot Mumbai & Chennai submarine cable routes (SEA-ME-WE 6, 2Africa, i2i, BBG)."
                  checked={policy.showSubseaCables}
                  onChange={(v) => updatePolicy({ showSubseaCables: v })}
                />

                <ToggleRow
                  label="Real-Time UTC Solar Terminator"
                  description="Overlay live astronomical day/night shadow polygon across the 3D Earth."
                  checked={policy.showSolarTerminator}
                  onChange={(v) => updatePolicy({ showSolarTerminator: v })}
                />

                <ToggleRow
                  label="Auto-Rotate 3D Earth"
                  description="Orbital rotation when idle (off by default to keep India centered)."
                  checked={policy.autoRotateGlobe}
                  onChange={(v) => updatePolicy({ autoRotateGlobe: v })}
                />

                <ToggleRow
                  label="3D Callout Labels"
                  description="Display floating Indian hub names, ASNs & breach sprites in 3D."
                  checked={policy.show3dLabels}
                  onChange={(v) => updatePolicy({ show3dLabels: v })}
                />

                <ToggleRow
                  label="Holographic Radar Sweep"
                  description="Rotating sonar beam on the internal 3D topology grid."
                  checked={policy.showRadarSweep}
                  onChange={(v) => updatePolicy({ showRadarSweep: v })}
                />

                <ToggleRow
                  label="Ambient Cyber Soundscape"
                  description="Synthesized Web Audio API orbital drone & tactile alerts (muted by default)."
                  checked={policy.ambientSoundscape}
                  onChange={(v) => updatePolicy({ ambientSoundscape: v })}
                />

                {/* Packet Density Slider */}
                <div className="rounded-lg border border-white/[0.07] bg-white/[0.02] px-3 py-2.5">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 font-display text-xs font-medium text-slate-100">
                      <Volume2 className="h-3.5 w-3.5 text-[#38BDF8]" />
                      <span>Laser &amp; Packet Density</span>
                    </span>
                    <span className="font-mono text-xs font-semibold text-[#00E5FF]">
                      {policy.packetDensity.toFixed(1)}×
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.4}
                    max={1.8}
                    step={0.1}
                    value={policy.packetDensity}
                    aria-label="Packet Density"
                    onChange={(e) => updatePolicy({ packetDensity: Number(e.target.value) })}
                    className="mt-2 h-1.5 w-full cursor-pointer appearance-none rounded-full bg-white/15 accent-[#00E5FF]"
                  />
                </div>
              </div>
            </div>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
