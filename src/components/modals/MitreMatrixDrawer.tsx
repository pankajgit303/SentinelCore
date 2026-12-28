import { AnimatePresence, motion } from 'framer-motion';
import { Grid3X3, Play, ShieldCheck, X, Zap } from 'lucide-react';
import { useState } from 'react';
import {
  MITRE_MATRIX,
  MITRE_TECHNIQUE_INDEX,
  MITRE_TOTAL_TECHNIQUES,
} from '../../data/mitre';
import { ATTACK_SCENARIOS, PLAYBOOK_ACTIONS } from '../../data/topology';
import { useSocStore } from '../../store/useSocStore';

export function MitreMatrixDrawer() {
  const mitreOpen = useSocStore((s) => s.mitreOpen);
  const socState = useSocStore((s) => s.socState);
  const setMitreOpen = useSocStore((s) => s.setMitreOpen);
  const triggerScenario = useSocStore((s) => s.triggerScenario);
  const executePlaybook = useSocStore((s) => s.executePlaybook);

  const [selectedTechId, setSelectedTechId] = useState<string>('T1498');

  const activeScenario = socState.activeScenarioId
    ? ATTACK_SCENARIOS[socState.activeScenarioId]
    : null;
  const activeTechSet = new Set(activeScenario?.techniqueIds ?? []);

  const mitigatedTechSet = new Set<string>();
  socState.resolvedScenarioIds.forEach((scId) => {
    ATTACK_SCENARIOS[scId]?.techniqueIds.forEach((tid) => mitigatedTechSet.add(tid));
  });

  const selectedTech =
    MITRE_TECHNIQUE_INDEX[selectedTechId] ?? MITRE_TECHNIQUE_INDEX.T1498;
  const mappedScenario = ATTACK_SCENARIOS[selectedTech.scenarioId];
  const isSelectedActive = activeScenario?.id === mappedScenario.id;
  const recommendedPb = PLAYBOOK_ACTIONS.find(
    (p) => p.id === mappedScenario.recommendedPlaybook,
  );

  return (
    <AnimatePresence>
      {mitreOpen && (
        <motion.div
          key="mitre-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => setMitreOpen(false)}
          className="fixed inset-0 z-40 flex justify-end bg-black/55 backdrop-blur-[2px]"
        >
          <motion.aside
            data-testid="mitre-matrix-drawer"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 360, damping: 34 }}
            onClick={(e) => e.stopPropagation()}
            className="optical-glass-elevated flex h-full w-[min(780px,96vw)] flex-col overflow-hidden border-l border-white/10"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-3.5">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#38BDF8]/35 bg-[#38BDF8]/12 text-[#00E5FF]">
                  <Grid3X3 className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="font-display text-sm font-semibold text-slate-100">
                    MITRE ATT&amp;CK® Matrix · India Sovereign SOC Alignment
                  </h2>
                  <div className="font-mono text-[10px] text-slate-400">
                    {MITRE_TOTAL_TECHNIQUES} Sensors Mapped to CERT-In, NCIIPC, RBI CSF &amp; DPDP Act
                    2023
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setMitreOpen(false)}
                aria-label="Close MITRE Matrix"
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-slate-400 transition hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Status Legend */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] bg-[#03060C]/60 px-5 py-2 font-mono text-[10px]">
              <div className="flex items-center gap-4">
                <span className="inline-flex items-center gap-1.5 text-[#FF2A55]">
                  <span className="h-2 w-2 rounded-full bg-[#FF2A55] animate-ping" />
                  Active Breach ({activeTechSet.size})
                </span>
                <span className="inline-flex items-center gap-1.5 text-[#10B981]">
                  <span className="h-2 w-2 rounded-full bg-[#10B981]" />
                  Mitigated ({mitigatedTechSet.size})
                </span>
                <span className="inline-flex items-center gap-1.5 text-[#38BDF8]">
                  <span className="h-2 w-2 rounded-full bg-[#38BDF8]/70" />
                  Monitored ({MITRE_TOTAL_TECHNIQUES})
                </span>
              </div>
              <span className="text-slate-500">ATT&amp;CK v15 · Enterprise</span>
            </div>

            {/* Tactic & Technique Matrix Grid */}
            <div className="soc-scroll flex-1 overflow-y-auto p-4">
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {MITRE_MATRIX.map((tactic) => (
                  <div
                    key={tactic.id}
                    className="rounded-xl border border-white/[0.07] bg-[#03060C]/55 p-3"
                  >
                    <div className="mb-2 flex items-center justify-between border-b border-white/[0.06] pb-1.5">
                      <span className="font-display text-xs font-semibold text-slate-100">
                        {tactic.name}
                      </span>
                      <span className="font-mono text-[9px] text-slate-500">{tactic.id}</span>
                    </div>

                    <div className="space-y-1.5">
                      {tactic.techniques.map((tech) => {
                        const isActive = activeTechSet.has(tech.id);
                        const isMitigated = !isActive && mitigatedTechSet.has(tech.id);
                        const isSelected = selectedTechId === tech.id;

                        let boxClass =
                          'border-white/[0.07] bg-white/[0.02] hover:border-[#38BDF8]/40';
                        if (isActive) {
                          boxClass =
                            'border-[#FF2A55]/60 bg-[#FF2A55]/16 shadow-[0_0_18px_rgba(255,42,85,0.18)]';
                        } else if (isMitigated) {
                          boxClass = 'border-[#10B981]/50 bg-[#10B981]/14';
                        }
                        if (isSelected) {
                          boxClass += ' ring-1 ring-[#00E5FF]';
                        }

                        return (
                          <button
                            key={tech.id}
                            type="button"
                            onClick={() => setSelectedTechId(tech.id)}
                            className={`w-full rounded-lg border p-2 text-left transition ${boxClass}`}
                          >
                            <div className="flex items-center justify-between gap-1.5">
                              <span
                                className={`font-mono text-[10px] font-bold ${
                                  isActive
                                    ? 'text-[#FF2A55]'
                                    : isMitigated
                                      ? 'text-[#10B981]'
                                      : 'text-[#38BDF8]'
                                }`}
                              >
                                {tech.id}
                              </span>
                              {isActive ? (
                                <span className="rounded bg-[#FF2A55]/25 px-1.5 py-px font-mono text-[8.5px] font-semibold text-[#FF2A55] animate-pulse">
                                  ACTIVE
                                </span>
                              ) : isMitigated ? (
                                <span className="inline-flex items-center gap-0.5 rounded bg-[#10B981]/20 px-1.5 py-px font-mono text-[8.5px] text-[#10B981]">
                                  <ShieldCheck className="h-2.5 w-2.5" />
                                  CONTAINED
                                </span>
                              ) : (
                                <span className="font-mono text-[8.5px] text-slate-500">READY</span>
                              )}
                            </div>
                            <div className="mt-0.5 font-display text-[11.5px] font-medium text-slate-100">
                              {tech.name}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>

              {/* Selected Technique Forensic Detail & 1-Click Launch Bar */}
              <div className="mt-4 rounded-xl border border-[#38BDF8]/30 bg-[#050A16]/85 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded bg-[#38BDF8]/18 px-2 py-0.5 font-mono text-xs font-bold text-[#00E5FF]">
                        {selectedTech.id}
                      </span>
                      <h3 className="font-display text-sm font-semibold text-slate-100">
                        {selectedTech.name}
                      </h3>
                      <span className="font-mono text-[10px] text-slate-400">
                        · {selectedTech.tactic}
                      </span>
                      {selectedTech.complianceTags.map((tag) => (
                        <span
                          key={tag}
                          className="rounded border border-[#38BDF8]/30 bg-[#38BDF8]/10 px-1.5 py-px font-mono text-[9px] font-semibold text-[#38BDF8]"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                      {selectedTech.description}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {isSelectedActive && recommendedPb ? (
                      <button
                        type="button"
                        onClick={() => executePlaybook(recommendedPb.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#10B981]/55 bg-[#10B981]/20 px-3 py-1.5 text-xs font-semibold text-[#10B981] transition hover:bg-[#10B981]/30"
                      >
                        <Zap className="h-3.5 w-3.5" />
                        <span>Contain · {recommendedPb.label}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          triggerScenario(mappedScenario.id);
                          setMitreOpen(false);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#FF2A55]/50 bg-[#FF2A55]/18 px-3 py-1.5 text-xs font-semibold text-[#FF2A55] transition hover:bg-[#FF2A55]/28"
                      >
                        <Play className="h-3.5 w-3.5" />
                        <span>Simulate · {mappedScenario.shortName}</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-1 gap-2 border-t border-white/[0.07] pt-3 font-mono text-[10px] sm:grid-cols-2">
                  <div>
                    <span className="text-slate-500 uppercase">Detection Engineering:</span>
                    <div className="mt-0.5 text-slate-300">{selectedTech.detection}</div>
                  </div>
                  <div>
                    <span className="text-slate-500 uppercase">Mapped Simulation &amp; CVSS:</span>
                    <div className="mt-0.5 text-[#38BDF8]">
                      {mappedScenario.name} · CVSS {mappedScenario.cvss.toFixed(1)} (
                      {mappedScenario.sourceCity} / {mappedScenario.sourceAsn})
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
