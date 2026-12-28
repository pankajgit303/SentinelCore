import { AnimatePresence, motion } from 'framer-motion';
import {
  Bot,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  Scale,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Zap,
} from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ATTACK_SCENARIOS, PLAYBOOK_ACTIONS } from '../../data/topology';
import { useSocStore } from '../../store/useSocStore';
import { formatCertInSlaCountdown } from '../../utils/timeUtils';

const QUICK_PROMPTS = [
  'CERT-In & DPDP impact?',
  'Extract active IOCs',
  'Recommend mitigation',
];

export function RightCopilotRail() {
  const cinematicMode = useSocStore((s) => s.cinematicMode);
  const rightRailOpen = useSocStore((s) => s.rightRailOpen);
  const socState = useSocStore((s) => s.socState);
  const copilotAnalysis = useSocStore((s) => s.copilotAnalysis);
  const analyzing = useSocStore((s) => s.analyzing);
  const chatMessages = useSocStore((s) => s.chatMessages);
  const chatLoading = useSocStore((s) => s.chatLoading);

  const setRightRailOpen = useSocStore((s) => s.setRightRailOpen);
  const executePlaybook = useSocStore((s) => s.executePlaybook);
  const sendChat = useSocStore((s) => s.sendChat);
  const exportReport = useSocStore((s) => s.exportReport);

  const [input, setInput] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [traceOpen, setTraceOpen] = useState(false);
  const [streamedSummary, setStreamedSummary] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (socState.certInSlaStartedAtMs === null) return;
    const t = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [socState.certInSlaStartedAtMs]);

  useEffect(() => {
    const full = copilotAnalysis?.executiveSummary ?? '';
    if (!full) {
      setStreamedSummary('');
      return;
    }
    let idx = 0;
    setStreamedSummary(full.slice(0, 18));
    const timer = window.setInterval(() => {
      idx += 14;
      if (idx >= full.length) {
        setStreamedSummary(full);
        window.clearInterval(timer);
      } else {
        setStreamedSummary(full.slice(0, idx));
      }
    }, 24);
    return () => window.clearInterval(timer);
  }, [copilotAnalysis?.headline, copilotAnalysis?.executiveSummary]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages.length, chatLoading]);

  if (cinematicMode) return null;

  const activeScenario = socState.activeScenarioId
    ? ATTACK_SCENARIOS[socState.activeScenarioId]
    : null;
  const hasExportableReport =
    socState.lastIncidentReport !== null || socState.activeScenarioId !== null;

  const handleCopyIoc = (key: string, value: string) => {
    void navigator.clipboard?.writeText(value);
    setCopiedKey(key);
    window.setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? null : prev));
    }, 1500);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!input.trim() || chatLoading) return;
    const q = input;
    setInput('');
    void sendChat(q);
  };

  return (
    <>
      {/* Mobile Backdrop */}
      <AnimatePresence>
        {rightRailOpen && (
          <motion.div
            key="right-rail-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setRightRailOpen(false)}
            className="fixed inset-0 z-30 bg-black/50 backdrop-blur-[2px] lg:hidden"
          />
        )}
      </AnimatePresence>

      {/* Desktop Collapsed Slim Tactical Copilot Icon Rail (44px) */}
      {!rightRailOpen && (
        <motion.aside
          initial={{ opacity: 0, x: 12 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ type: 'spring', stiffness: 380, damping: 32 }}
          data-testid="right-rail-collapsed"
          className="optical-glass tactical-brackets fixed top-[66px] right-3 z-20 hidden lg:flex w-11 flex-col items-center gap-2 rounded-xl py-2.5"
        >
          <button
            type="button"
            onClick={() => setRightRailOpen(true)}
            title="Expand AI SOC Copilot"
            className="relative flex h-8 w-8 items-center justify-center rounded-lg border border-[#818CF8]/40 bg-[#818CF8]/16 text-[#818CF8] transition hover:bg-[#818CF8]/25"
          >
            <Bot className="h-4 w-4" />
            {activeScenario && (
              <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-[#FF2A55] animate-ping" />
            )}
          </button>

          {hasExportableReport && (
            <button
              type="button"
              onClick={() => exportReport('md')}
              title="Export CERT-In Regulatory Incident Report (.MD)"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.08] text-slate-400 transition hover:text-[#10B981]"
            >
              <Download className="h-3.5 w-3.5" />
            </button>
          )}
        </motion.aside>
      )}

      {/* Expanded AI SOC Copilot Floating Module (310px) */}
      <AnimatePresence>
        {rightRailOpen && (
          <motion.aside
            key="right-rail-expanded"
            data-testid="right-copilot-rail"
            initial={{ opacity: 0, x: 24, scale: 0.98 }}
            animate={{
              opacity: 1,
              x: 0,
              scale: 1,
              transition: { type: 'spring', stiffness: 380, damping: 34 },
            }}
            exit={{
              opacity: 0,
              x: 20,
              scale: 0.98,
              transition: { duration: 0.16, ease: 'easeIn' },
            }}
            className="optical-glass tactical-brackets fixed top-[66px] bottom-[98px] right-3 z-35 lg:z-20 flex w-[310px] max-w-[calc(100vw-24px)] flex-col overflow-hidden rounded-xl"
          >
            {/* Copilot Header + Live CERT-In 6h SLA Badge */}
            <div className="border-b border-white/[0.07] px-3 py-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="flex h-6 w-6 items-center justify-center rounded-md border border-[#818CF8]/40 bg-[#818CF8]/15 text-[#818CF8] shrink-0">
                    <Sparkles className="h-3.5 w-3.5" />
                  </div>
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="font-display text-xs font-semibold text-slate-100 truncate">
                      AI SOC Copilot
                    </span>
                    <span className="rounded border border-[#818CF8]/35 bg-[#818CF8]/14 px-1.5 py-px font-mono text-[8.5px] font-medium text-[#818CF8] shrink-0">
                      {copilotAnalysis?.engine === 'gemini-2.5-flash' ? 'GEMINI' : 'SOVEREIGN'}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setRightRailOpen(false)}
                  aria-label="Collapse Copilot Rail"
                  title="Collapse Copilot"
                  className="flex h-6 w-6 items-center justify-center rounded-md border border-white/[0.07] bg-white/[0.03] text-slate-400 transition hover:text-white shrink-0"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* Live CERT-In 6-Hour Mandatory SLA Timer inside Copilot Header */}
              {socState.certInSlaStartedAtMs !== null && (
                <div
                  data-testid="copilot-certin-sla"
                  className="mt-1.5 flex items-center justify-between rounded-md border border-[#FF2A55]/45 bg-[#FF2A55]/14 px-2 py-1 font-mono text-[9.5px] font-semibold text-[#FF6B8A]"
                >
                  <span className="inline-flex items-center gap-1">
                    <ShieldAlert className="h-3 w-3 animate-pulse text-[#FF2A55]" />
                    <span>CERT-In 6h SLA</span>
                  </span>
                  <span className="text-[#FF2A55]">
                    {formatCertInSlaCountdown(socState.certInSlaStartedAtMs, nowMs)}
                  </span>
                </div>
              )}
            </div>

            {/* Scrollable Intelligence + Compliance + Playbooks + Chat */}
            <div className="soc-scroll flex-1 space-y-2.5 overflow-y-auto px-3 py-2.5">
              {copilotAnalysis && activeScenario ? (
                <div className="space-y-2 rounded-lg border border-[#818CF8]/30 bg-[#050914]/75 p-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <ShieldAlert
                        className={`h-3.5 w-3.5 shrink-0 ${
                          activeScenario.isFalsePositive ? 'text-[#F59E0B]' : 'text-[#FF2A55]'
                        }`}
                      />
                      <span className="font-display text-[11.5px] font-semibold text-slate-100 truncate">
                        {copilotAnalysis.headline}
                      </span>
                    </div>
                    <span className="rounded bg-[#818CF8]/15 px-1.5 py-px font-mono text-[9px] text-[#818CF8] shrink-0">
                      {analyzing ? 'SYNC…' : `${copilotAnalysis.confidence}%`}
                    </span>
                  </div>

                  {/* Indian Regulatory Compliance Alignment Pills */}
                  <div className="flex flex-wrap gap-1">
                    {copilotAnalysis.complianceTags.map((tag) => (
                      <span
                        key={tag}
                        className="inline-flex items-center gap-1 rounded border border-[#38BDF8]/30 bg-[#38BDF8]/10 px-1.5 py-px font-mono text-[8.5px] font-semibold text-[#38BDF8]"
                      >
                        <Scale className="h-2.5 w-2.5" />
                        <span>{tag}</span>
                      </span>
                    ))}
                  </div>

                  {/* Streaming Executive Briefing */}
                  <p className="text-[11px] leading-relaxed text-slate-300">
                    {streamedSummary}
                    {streamedSummary.length < copilotAnalysis.executiveSummary.length && (
                      <span className="ml-0.5 inline-block h-3 w-1 animate-pulse bg-[#818CF8]" />
                    )}
                  </p>

                  {/* Regulatory Impact Note */}
                  <div className="rounded border border-white/[0.07] bg-white/[0.025] px-2 py-1.5 text-[10px] leading-snug text-slate-300">
                    <span className="font-mono text-[8.5px] font-semibold uppercase text-[#F59E0B]">
                      Regulatory Scope:{' '}
                    </span>
                    {copilotAnalysis.regulatoryImpact}
                  </div>

                  {/* Collapsible AI Reasoning Trace (#818CF8 accent) */}
                  <div className="rounded-md border border-[#818CF8]/20 bg-[#818CF8]/[0.06] px-2 py-1.5">
                    <button
                      type="button"
                      onClick={() => setTraceOpen((v) => !v)}
                      className="flex w-full items-center justify-between font-mono text-[9.5px] font-medium text-[#818CF8]"
                    >
                      <span>AI REASONING TRACE ({copilotAnalysis.reasoningTrace.length})</span>
                      <ChevronDown
                        className={`h-3 w-3 transition-transform ${traceOpen ? 'rotate-180' : ''}`}
                      />
                    </button>
                    {traceOpen && (
                      <ul className="mt-1.5 space-y-1 border-t border-[#818CF8]/15 pt-1.5 font-mono text-[9.5px] text-slate-300">
                        {copilotAnalysis.reasoningTrace.map((step, idx) => (
                          <li key={idx} className="flex items-start gap-1.5">
                            <span className="text-[#818CF8]">{idx + 1}.</span>
                            <span>{step}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  {/* 1-Click Copyable IOC Cards */}
                  <div>
                    <div className="mb-1 font-mono text-[9px] font-semibold tracking-wider text-slate-400 uppercase">
                      Extracted IOCs (1-Click Copy)
                    </div>
                    <div className="space-y-1">
                      {copilotAnalysis.iocs.map((ioc) => {
                        const key = `${ioc.label}:${ioc.value}`;
                        const copied = copiedKey === key;
                        return (
                          <button
                            key={key}
                            type="button"
                            onClick={() => handleCopyIoc(key, ioc.value)}
                            title={`Copy ${ioc.value}`}
                            className="flex w-full items-center justify-between gap-2 rounded border border-white/[0.06] bg-white/[0.025] px-2 py-1 text-left transition hover:border-[#38BDF8]/40"
                          >
                            <div className="min-w-0">
                              <div className="font-mono text-[8.5px] text-slate-500 uppercase">
                                {ioc.label}
                              </div>
                              <div className="font-mono text-[10px] text-slate-200 truncate">
                                {ioc.value}
                              </div>
                            </div>
                            {copied ? (
                              <Check className="h-3 w-3 text-[#10B981] shrink-0" />
                            ) : (
                              <Copy className="h-3 w-3 text-slate-500 shrink-0" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="rounded-lg border border-white/[0.07] bg-[#03060C]/50 p-2.5">
                  <div className="flex items-center gap-2 text-[#10B981]">
                    <ShieldCheck className="h-4 w-4 shrink-0" />
                    <span className="font-display text-xs font-semibold">
                      India Sovereign Posture Nominal
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] leading-snug text-slate-400">
                    All 6 Indian Sovereign hubs compliant with CERT-In, NCIIPC, RBI CSF &amp; DPDP Act
                    2023. Launch a simulation below to activate live triage &amp; 6h SLA tracking.
                  </p>
                </div>
              )}

              {/* 1-Click Automated SOAR Playbooks */}
              {activeScenario && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[9.5px] font-semibold tracking-wider text-slate-300 uppercase">
                      Automated SOAR Playbooks
                    </span>
                    <Zap className="h-3 w-3 text-[#10B981]" />
                  </div>
                  <div className="space-y-1">
                    {PLAYBOOK_ACTIONS.map((pb) => {
                      const recommended = activeScenario.recommendedPlaybook === pb.id;
                      return (
                        <button
                          key={pb.id}
                          type="button"
                          onClick={() => executePlaybook(pb.id)}
                          className={`w-full rounded-lg border px-2.5 py-1.5 text-left transition ${
                            recommended
                              ? 'border-[#10B981]/55 bg-[#10B981]/15 hover:bg-[#10B981]/24'
                              : 'border-white/[0.07] bg-white/[0.025] hover:border-white/20'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="font-display text-[11px] font-semibold text-slate-100">
                              {pb.label}
                            </span>
                            {recommended && (
                              <span className="rounded bg-[#10B981]/25 px-1.5 py-px font-mono text-[8.5px] font-semibold text-[#10B981]">
                                RECOMMENDED
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 text-[10px] leading-snug text-slate-400">
                            {pb.description}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 1-Click Export CERT-In Mandatory Regulatory Report (.MD & .JSON) */}
              {hasExportableReport && (
                <div className="rounded-lg border border-[#38BDF8]/25 bg-[#03060C]/65 p-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[9px] font-semibold tracking-wider text-[#38BDF8] uppercase">
                      Export CERT-In Report
                    </span>
                    {socState.lastIncidentReport && (
                      <span className="font-mono text-[8.5px] text-[#10B981]">
                        {socState.lastIncidentReport.incidentId}
                      </span>
                    )}
                  </div>
                  <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      data-testid="export-certin-md"
                      onClick={() => exportReport('md')}
                      className="inline-flex items-center justify-center gap-1 rounded-md border border-[#38BDF8]/40 bg-[#38BDF8]/14 px-2 py-1 font-mono text-[10px] font-medium text-[#00E5FF] transition hover:bg-[#38BDF8]/24"
                    >
                      <Download className="h-3 w-3" />
                      <span>CERT-In .MD</span>
                    </button>
                    <button
                      type="button"
                      data-testid="export-certin-json"
                      onClick={() => exportReport('json')}
                      className="inline-flex items-center justify-center gap-1 rounded-md border border-white/15 bg-white/[0.05] px-2 py-1 font-mono text-[10px] font-medium text-slate-200 transition hover:border-white/30"
                    >
                      <Download className="h-3 w-3" />
                      <span>CERT-In .JSON</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Interactive Analyst Chat (IST timestamps) */}
              <div className="space-y-1.5 pt-1">
                <div className="font-mono text-[9.5px] font-semibold tracking-wider text-slate-300 uppercase">
                  Analyst Console (IST)
                </div>

                <div className="space-y-1.5">
                  {chatMessages.slice(-6).map((msg) => (
                    <div
                      key={msg.id}
                      className={`rounded-lg border px-2.5 py-1.5 text-[11px] leading-relaxed ${
                        msg.role === 'user'
                          ? 'ml-4 border-[#38BDF8]/30 bg-[#38BDF8]/10 text-slate-100'
                          : 'mr-2 border-white/[0.07] bg-white/[0.025] text-slate-300'
                      }`}
                    >
                      <div>{msg.content}</div>
                      <div className="mt-1 flex items-center justify-between font-mono text-[8.5px] text-slate-400">
                        <span>{msg.role === 'user' ? 'ANALYST' : 'COPILOT'}</span>
                        <span>{msg.timestamp}</span>
                      </div>
                    </div>
                  ))}

                  {chatLoading && (
                    <div className="rounded-lg border border-[#818CF8]/25 bg-[#818CF8]/10 px-2.5 py-1.5 font-mono text-[10px] text-[#818CF8]">
                      Synthesizing IST telemetry…
                    </div>
                  )}
                  <div ref={chatEndRef} />
                </div>
              </div>
            </div>

            {/* Quick Prompt Chips + Chat Input */}
            <div className="border-t border-white/[0.07] bg-[#03060C]/65 p-2">
              <div className="mb-1.5 flex flex-wrap gap-1">
                {QUICK_PROMPTS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => void sendChat(q)}
                    disabled={chatLoading}
                    className="rounded-md border border-white/[0.08] bg-white/[0.03] px-1.5 py-0.5 font-mono text-[9px] text-slate-300 transition hover:border-[#818CF8]/40 hover:text-[#818CF8]"
                  >
                    {q}
                  </button>
                ))}
              </div>

              <form onSubmit={handleSubmit} className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Ask AI SOC Copilot…"
                  className="h-7 flex-1 rounded-lg border border-white/10 bg-[#03060C]/80 px-2.5 text-[11px] text-slate-100 placeholder:text-slate-500 focus:border-[#818CF8]/60 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!input.trim() || chatLoading}
                  aria-label="Send message to AI Copilot"
                  className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#818CF8]/45 bg-[#818CF8]/20 text-[#818CF8] transition hover:bg-[#818CF8]/30 disabled:opacity-40"
                >
                  <Send className="h-3.5 w-3.5" />
                </button>
              </form>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>
    </>
  );
}
