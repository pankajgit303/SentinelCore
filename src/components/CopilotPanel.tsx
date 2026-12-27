import { useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  CheckCircle2,
  ChevronLeft,
  Download,
  FileJson,
  MapPin,
  Send,
  Shield,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import { GEO_HUB_MAP } from '../data/geoData';
import { ATTACK_SCENARIOS, PLAYBOOK_ACTIONS } from '../data/topology';
import type {
  CopilotAnalysis,
  CopilotChatMessage,
  IncidentReport,
  PlaybookId,
  ScenarioId,
} from '../types/soc';

interface CopilotPanelProps {
  open: boolean;
  cinematicMode: boolean;
  onOpen: () => void;
  onClose: () => void;
  activeScenarioId: ScenarioId | null;
  analysis: CopilotAnalysis | null;
  analyzing: boolean;
  lastIncidentReport: IncidentReport | null;
  chatMessages: CopilotChatMessage[];
  chatLoading: boolean;
  onExecutePlaybook: (playbookId: PlaybookId) => void;
  onSendChat: (question: string) => void;
  onExportReport: (format: 'md' | 'json') => void;
}

const SPRING_PANEL = { type: 'spring' as const, stiffness: 320, damping: 30 };

export function CopilotPanel({
  open,
  cinematicMode,
  onOpen,
  onClose,
  activeScenarioId,
  analysis,
  analyzing,
  lastIncidentReport,
  chatMessages,
  chatLoading,
  onExecutePlaybook,
  onSendChat,
  onExportReport,
}: CopilotPanelProps) {
  const [inputValue, setInputValue] = useState('');

  const activeScenario = activeScenarioId ? ATTACK_SCENARIOS[activeScenarioId] : null;
  const targetHub = activeScenario ? GEO_HUB_MAP[activeScenario.targetHubId] : null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = inputValue.trim();
    if (!trimmed || chatLoading) return;
    onSendChat(trimmed);
    setInputValue('');
  };

  return (
    <>
      {/* Slim Edge Re-Open Tab when Collapsed on Desktop */}
      <AnimatePresence>
        {!open && !cinematicMode && (
          <motion.button
            key="right-edge-tab"
            type="button"
            initial={{ x: 44, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 44, opacity: 0 }}
            whileHover={{ x: -2 }}
            whileTap={{ scale: 0.96 }}
            transition={SPRING_PANEL}
            onClick={onOpen}
            aria-label="Open AI SOC Copilot"
            className="hud-glass fixed top-1/2 right-3 z-20 hidden lg:flex -translate-y-1/2 flex-col items-center gap-2 rounded-xl px-2 py-3 text-slate-300 hover:border-[#00F0FF]/40 hover:text-[#00F0FF] transition-colors cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span className="font-mono text-[10px] tracking-widest [writing-mode:vertical-rl]">
              COPILOT
            </span>
            <ChevronLeft className="h-3 w-3 opacity-70" />
          </motion.button>
        )}
      </AnimatePresence>

      {/* Mobile / Narrow Tablet Scrim when Drawer is Open */}
      <AnimatePresence>
        {open && !cinematicMode && (
          <motion.div
            key="right-mobile-scrim"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            aria-hidden="true"
            className="fixed inset-0 z-20 bg-black/50 xl:hidden"
          />
        )}
      </AnimatePresence>

      {/* Collapsible Right AI SOC Copilot Sidebar */}
      <AnimatePresence>
        {open && !cinematicMode && (
          <motion.aside
            key="right-panel"
            initial={{ x: 340, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 340, opacity: 0 }}
            transition={SPRING_PANEL}
            aria-label="AI SOC Copilot"
            className="hud-glass fixed top-[58px] bottom-[118px] right-3 z-30 xl:z-20 flex w-[calc(100vw-24px)] max-w-[316px] lg:max-w-[270px] xl:max-w-[286px] 2xl:max-w-[304px] flex-col rounded-xl overflow-hidden"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/[0.08] px-3 py-2">
              <div className="flex items-center gap-2 min-w-0">
                <Sparkles className="h-3.5 w-3.5 text-[#00F0FF] shrink-0" />
                <div className="min-w-0">
                  <h2 className="text-xs font-semibold text-slate-100 truncate">AI SOC Copilot</h2>
                  <p className="font-mono text-[9.5px] text-slate-400 truncate">
                    {analysis?.engine === 'gemini-2.5-flash'
                      ? 'Gemini 2.5 Flash · Live'
                      : 'Autonomous Neural Triage'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Hide AI Copilot panel"
                className="flex h-6.5 w-6.5 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-white/10 hover:text-slate-200 transition-colors cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Scrollable Analysis + Playbooks + Incident Export + Chat */}
            <div className="soc-scroll flex-1 overflow-y-auto px-3 py-2.5 space-y-3">
              {activeScenario && analysis ? (
                <div className="space-y-2.5">
                  <div
                    className={`rounded-lg border p-2.5 ${
                      activeScenario.isFalsePositive
                        ? 'border-[#F59E0B]/40 bg-[#F59E0B]/10'
                        : 'border-[#FF2A55]/45 bg-[#FF2A55]/10'
                    }`}
                  >
                    <div className="flex items-start gap-2">
                      <ShieldAlert
                        className={`h-4 w-4 shrink-0 mt-0.5 ${
                          activeScenario.isFalsePositive ? 'text-[#FBBF24]' : 'text-[#FF4D72]'
                        }`}
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-100 leading-snug">
                          {analysis.headline}
                        </div>
                        <div className="mt-1 font-mono text-[9.5px] text-slate-300">
                          {activeScenario.mitreId} · CVSS {activeScenario.cvss.toFixed(1)} ·{' '}
                          {analysis.confidence}%
                        </div>
                      </div>
                    </div>

                    {/* Geo-Origin & Target Data Center Callout */}
                    <div className="mt-2 flex items-center gap-1.5 rounded-md bg-black/30 px-2 py-1 font-mono text-[9.5px] text-slate-200">
                      <MapPin className="h-3 w-3 shrink-0 text-[#00F0FF]" />
                      <span className="truncate">
                        {activeScenario.sourceCountryCode} · {activeScenario.sourceCity} (
                        {activeScenario.sourceAsn}) → {targetHub?.shortName ?? activeScenario.targetHubId}
                      </span>
                    </div>
                  </div>

                  {/* Executive Threat Analysis */}
                  <div>
                    <div className="flex items-center justify-between text-[10.5px] font-medium text-slate-400">
                      <span>Executive Threat Analysis</span>
                      {analyzing && (
                        <span className="font-mono text-[9.5px] text-[#00F0FF]">
                          Correlating...
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-slate-200">
                      {analysis.executiveSummary}
                    </p>
                  </div>

                  {/* Extracted IOCs */}
                  <div>
                    <div className="mb-1.5 text-[10.5px] font-medium text-slate-400">
                      Indicators of Compromise (IOCs)
                    </div>
                    <div className="space-y-1">
                      {analysis.iocs.map((ioc) => (
                        <div
                          key={`${ioc.label}-${ioc.value}`}
                          className="flex items-center justify-between gap-2 rounded-md border border-white/[0.06] bg-white/[0.025] px-2 py-1 font-mono text-[9.5px]"
                        >
                          <span className="text-slate-400 shrink-0">{ioc.label}</span>
                          <span className="text-slate-100 truncate" title={ioc.value}>
                            {ioc.value}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* 1-Click Automated Response Playbooks */}
                  <div>
                    <div className="mb-1.5 text-[10.5px] font-medium text-slate-400">
                      1-Click Automated Response Playbooks
                    </div>
                    <div className="space-y-1.5">
                      {PLAYBOOK_ACTIONS.map((pb) => {
                        const isRecommended = pb.id === analysis.recommendedPlaybook;
                        return (
                          <motion.button
                            key={pb.id}
                            type="button"
                            whileHover={{ y: -1 }}
                            whileTap={{ scale: 0.98 }}
                            onClick={() => onExecutePlaybook(pb.id)}
                            className={`w-full rounded-lg border px-2.5 py-2 text-left transition-colors cursor-pointer ${
                              isRecommended
                                ? 'border-[#10B981]/60 bg-[#10B981]/16 text-[#34D399] hover:bg-[#10B981]/24 shadow-[0_0_16px_rgba(16,185,129,0.16)]'
                                : 'border-white/[0.08] bg-white/[0.025] text-slate-200 hover:border-white/25 hover:bg-white/[0.06]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-semibold">{pb.label}</span>
                              {isRecommended && (
                                <span className="font-mono text-[9px] font-semibold text-[#34D399] shrink-0">
                                  Recommended
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 text-[10px] leading-snug text-slate-400">
                              {pb.description}
                            </p>
                          </motion.button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="rounded-lg border border-white/[0.08] bg-white/[0.025] p-3">
                    <div className="flex items-center gap-2 text-xs font-semibold text-slate-100">
                      <Shield className="h-4 w-4 text-[#10B981]" />
                      <span>Global Zero-Trust Mesh Nominal</span>
                    </div>
                    <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">
                      All 5 protected Data Centers and 9 internal nodes are operating cleanly. Click
                      any Data Center beacon to drill down or launch a global threat scenario below.
                    </p>
                  </div>

                  {/* Exportable Executive SOC Incident Report Card */}
                  {lastIncidentReport && (
                    <div
                      data-testid="incident-report-card"
                      className="rounded-lg border border-[#10B981]/35 bg-[#10B981]/10 p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 text-xs font-semibold text-[#34D399]">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Incident Contained
                        </span>
                        <span className="font-mono text-[9.5px] text-slate-300">
                          {lastIncidentReport.incidentId}
                        </span>
                      </div>
                      <div className="font-mono text-[9.5px] text-slate-300">
                        {lastIncidentReport.originLocation} ({lastIncidentReport.sourceAsn}) →{' '}
                        {lastIncidentReport.targetDataCenter}
                      </div>
                      <p className="text-[10.5px] leading-snug text-slate-200">
                        {lastIncidentReport.analystAssessment}
                      </p>
                      <div className="font-mono text-[9.5px] text-slate-400">
                        {lastIncidentReport.mitreId} · MTTD {lastIncidentReport.mttdSeconds}s · MTTR{' '}
                        {lastIncidentReport.mttrSeconds}s
                      </div>
                      <div className="flex items-center gap-1.5 pt-1">
                        <motion.button
                          type="button"
                          whileHover={{ y: -1 }}
                          whileTap={{ scale: 0.97 }}
                          onClick={() => onExportReport('md')}
                          className="flex flex-1 items-center justify-center gap-1.5 rounded-md border border-white/15 bg-white/[0.06] px-2 py-1.5 text-[10.5px] font-medium text-slate-100 hover:border-[#00F0FF]/50 hover:text-[#00F0FF] transition-colors cursor-pointer"
                        >
                          <Download className="h-3 w-3" />
                          Export .MD
                        </motion.button>
                        <motion.button
                          type="button"
                          whileHover={{ y: -1 }}
                          whileTap={{ scale: 0.97 }}
                          onClick={() => onExportReport('json')}
                          className="flex flex-1 items-center justify-center gap-1.5 rounded-md border border-white/15 bg-white/[0.06] px-2 py-1.5 text-[10.5px] font-medium text-slate-100 hover:border-[#00F0FF]/50 hover:text-[#00F0FF] transition-colors cursor-pointer"
                        >
                          <FileJson className="h-3 w-3" />
                          Export .JSON
                        </motion.button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Interactive Analyst Chat Thread */}
              <div className="border-t border-white/[0.08] pt-2.5 space-y-2">
                <div className="text-[10.5px] font-medium text-slate-400">
                  SOC Analyst Copilot Chat
                </div>
                <div className="space-y-1.5" data-testid="copilot-chat-list">
                  {chatMessages.map((msg) => (
                    <div
                      key={msg.id}
                      className={`rounded-lg px-2.5 py-2 text-[11px] leading-relaxed ${
                        msg.role === 'user'
                          ? 'ml-4 border border-[#00F0FF]/30 bg-[#00F0FF]/10 text-slate-100'
                          : 'border border-white/[0.07] bg-white/[0.03] text-slate-200'
                      }`}
                    >
                      <div className="mb-0.5 flex items-center justify-between font-mono text-[9px] text-slate-400">
                        <span>{msg.role === 'user' ? 'Analyst' : 'SentinelCore AI'}</span>
                        <span>{msg.timestamp}</span>
                      </div>
                      <p>{msg.content}</p>
                    </div>
                  ))}
                  {chatLoading && (
                    <div className="rounded-lg border border-white/[0.07] bg-white/[0.03] px-2.5 py-2 font-mono text-[10px] text-[#00F0FF]">
                      Querying global neural telemetry...
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Chat Input Form */}
            <form
              onSubmit={handleSubmit}
              className="border-t border-white/[0.08] bg-[#04070F]/55 p-2 flex items-center gap-1.5"
            >
              <input
                type="text"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                placeholder="Ask about geo-origin, ASN, IOCs..."
                aria-label="Ask AI SOC Copilot"
                className="flex-1 min-w-0 rounded-lg border border-white/10 bg-[#04070F]/85 px-2.5 py-1.5 text-[11px] text-slate-100 placeholder:text-slate-500 focus:border-[#00F0FF]/55 focus:outline-none"
              />
              <motion.button
                type="submit"
                whileHover={{ scale: 1.04 }}
                whileTap={{ scale: 0.94 }}
                disabled={chatLoading || !inputValue.trim()}
                aria-label="Send message to AI SOC Copilot"
                className="flex h-7.5 w-7.5 shrink-0 items-center justify-center rounded-lg bg-[#00F0FF] text-[#04070F] hover:bg-[#38F5FF] disabled:opacity-40 transition-colors cursor-pointer"
              >
                <Send className="h-3.5 w-3.5" />
              </motion.button>
            </form>
          </motion.aside>
        )}
      </AnimatePresence>
    </>
  );
}
