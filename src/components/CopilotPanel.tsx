import { useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  CheckCircle2,
  Download,
  FileJson,
  Send,
  Shield,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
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

export function CopilotPanel({
  open,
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

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = inputValue.trim();
    if (!trimmed || chatLoading) return;
    onSendChat(trimmed);
    setInputValue('');
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.aside
          key="right-panel"
          initial={{ x: 360, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{ x: 360, opacity: 0 }}
          transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
          aria-label="AI SOC Copilot"
          className="hud-glass fixed top-[68px] bottom-[118px] right-3 z-20 flex w-[calc(100vw-24px)] max-w-[356px] flex-col rounded-xl shadow-2xl overflow-hidden"
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-white/10 px-3.5 py-2.5">
            <div className="flex items-center gap-2 min-w-0">
              <Sparkles className="h-4 w-4 text-[#00F0FF] shrink-0" />
              <div className="min-w-0">
                <h2 className="text-xs font-semibold text-slate-100 truncate">
                  AI SOC Copilot
                </h2>
                <p className="font-mono text-[10px] text-slate-400 truncate">
                  {analysis?.engine === 'gemini-2.5-flash'
                    ? 'Gemini 2.5 Flash · Live Analysis'
                    : 'Autonomous Neural Triage'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close AI Copilot panel"
              className="flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-white/10 hover:text-slate-100 transition-colors cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Scrollable Analysis + Playbooks + Chat */}
          <div className="soc-scroll flex-1 overflow-y-auto p-3.5 space-y-4">
            {/* Active Threat Analysis Section */}
            {activeScenario ? (
              <div className="space-y-3.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2 min-w-0">
                    <ShieldAlert
                      className={`h-4 w-4 mt-0.5 shrink-0 ${
                        activeScenario.isFalsePositive ? 'text-[#F59E0B]' : 'text-[#FF2A55]'
                      }`}
                    />
                    <div className="min-w-0">
                      <h3 className="text-xs font-semibold text-slate-100 leading-snug">
                        {analysis?.headline ?? activeScenario.name}
                      </h3>
                      <div className="mt-0.5 font-mono text-[10px] text-slate-400">
                        {activeScenario.mitreId} · CVSS {activeScenario.cvss.toFixed(1)}
                        {analysis ? ` · ${analysis.confidence}% confidence` : ''}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Executive Analysis */}
                <div className="space-y-1.5 border-t border-white/10 pt-2.5">
                  <div className="text-[11px] font-medium text-slate-400">
                    Executive Threat Analysis
                  </div>
                  {analyzing ? (
                    <div className="space-y-1.5 py-1">
                      <div className="h-2.5 w-11/12 rounded bg-white/10" />
                      <div className="h-2.5 w-9/12 rounded bg-white/10" />
                      <div className="h-2.5 w-10/12 rounded bg-white/10" />
                    </div>
                  ) : (
                    <p
                      data-testid="copilot-analysis-text"
                      className="text-xs leading-relaxed text-slate-200"
                    >
                      {analysis?.executiveSummary ?? activeScenario.executiveAnalysis}
                    </p>
                  )}
                </div>

                {/* Extracted IOCs */}
                <div className="space-y-1.5 border-t border-white/10 pt-2.5">
                  <div className="text-[11px] font-medium text-slate-400">
                    Indicators of Compromise (IOCs)
                  </div>
                  <div className="divide-y divide-white/[0.06] rounded-lg border border-white/10 bg-[#05070E]/55">
                    {(analysis?.iocs ?? activeScenario.iocs).map((ioc) => (
                      <div
                        key={ioc.label}
                        className="flex items-center justify-between gap-2 px-2.5 py-1.5 text-[11px]"
                      >
                        <span className="text-slate-400 shrink-0">{ioc.label}</span>
                        <span className="font-mono text-[10.5px] text-slate-100 truncate">
                          {ioc.value}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 1-Click Automated Response Playbooks */}
                <div className="space-y-2 border-t border-white/10 pt-2.5">
                  <div className="text-[11px] font-medium text-slate-400">
                    Automated Response Playbooks
                  </div>
                  <div className="grid grid-cols-1 gap-1.5">
                    {[...PLAYBOOK_ACTIONS]
                      .sort((a, b) => {
                        const rec = analysis?.recommendedPlaybook ?? activeScenario.recommendedPlaybook;
                        return a.id === rec ? -1 : b.id === rec ? 1 : 0;
                      })
                      .map((pb) => {
                        const isRecommended =
                          (analysis?.recommendedPlaybook ?? activeScenario.recommendedPlaybook) ===
                          pb.id;
                        return (
                          <button
                            key={pb.id}
                            type="button"
                            onClick={() => onExecutePlaybook(pb.id)}
                            className={`group flex flex-col items-start rounded-lg border px-3 py-2 text-left transition-colors cursor-pointer ${
                              isRecommended
                                ? 'border-[#10B981]/50 bg-[#10B981]/14 hover:bg-[#10B981]/22'
                                : 'border-white/10 bg-white/[0.03] hover:bg-white/[0.08]'
                            }`}
                          >
                            <div className="flex w-full items-center justify-between gap-2">
                              <span
                                className={`text-xs font-medium ${
                                  isRecommended ? 'text-[#34D399]' : 'text-slate-200'
                                }`}
                              >
                                {pb.label}
                              </span>
                              {isRecommended && (
                                <span className="font-mono text-[10px] text-[#34D399]">
                                  Recommended
                                </span>
                              )}
                            </div>
                            <span className="mt-0.5 text-[11px] text-slate-400 leading-snug">
                              {pb.description}
                            </span>
                          </button>
                        );
                      })}
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex items-start gap-2.5">
                  <Shield className="h-4 w-4 text-[#10B981] mt-0.5 shrink-0" />
                  <div>
                    <h3 className="text-xs font-semibold text-slate-100">
                      Zero-Trust Mesh Nominal
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-slate-300">
                      All 9 enterprise nodes are operating within behavioral baselines. Select an
                      attack scenario in the Threat Simulation Dock below to inspect real-time
                      lateral telemetry and execute SOAR playbooks.
                    </p>
                  </div>
                </div>

                {/* Last Mitigated Incident Report Export Card */}
                {lastIncidentReport && (
                  <div
                    data-testid="incident-report-panel"
                    className="space-y-2.5 rounded-lg border border-[#10B981]/30 bg-[#10B981]/[0.07] p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 text-xs font-semibold text-[#34D399]">
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                        Incident Resolved
                      </span>
                      <span className="font-mono text-[10px] text-slate-300">
                        {lastIncidentReport.incidentId}
                      </span>
                    </div>
                    <p className="text-[11.5px] leading-snug text-slate-200">
                      {lastIncidentReport.analystAssessment}
                    </p>
                    <div className="flex items-center gap-2 font-mono text-[10px] text-slate-400">
                      <span>{lastIncidentReport.mitreId}</span>
                      <span>·</span>
                      <span>MTTD {lastIncidentReport.mttdSeconds}s</span>
                      <span>·</span>
                      <span>MTTR {lastIncidentReport.mttrSeconds}s</span>
                    </div>
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => onExportReport('md')}
                        className="flex flex-1 items-center justify-center gap-1.5 rounded-md border border-white/15 bg-[#05070E]/70 px-2.5 py-1.5 text-[11px] font-medium text-slate-100 hover:border-[#00F0FF]/50 hover:text-[#00F0FF] transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>Export .MD</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onExportReport('json')}
                        className="flex flex-1 items-center justify-center gap-1.5 rounded-md border border-white/15 bg-[#05070E]/70 px-2.5 py-1.5 text-[11px] font-medium text-slate-100 hover:border-[#00F0FF]/50 hover:text-[#00F0FF] transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <FileJson className="h-3.5 w-3.5" />
                        <span>Export .JSON</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Copilot Conversation Thread */}
            <div className="space-y-2.5 border-t border-white/10 pt-3">
              <div className="text-[11px] font-medium text-slate-400">
                SOC Analyst Copilot Chat
              </div>
              <div data-testid="copilot-chat-thread" className="space-y-2.5">
                {chatMessages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`rounded-lg px-3 py-2 text-xs leading-relaxed ${
                      msg.role === 'user'
                        ? 'ml-5 border border-[#00F0FF]/25 bg-[#00F0FF]/10 text-slate-100'
                        : 'mr-2 border border-white/10 bg-[#05070E]/65 text-slate-200'
                    }`}
                  >
                    <div className="mb-1 flex items-center justify-between font-mono text-[10px] text-slate-400">
                      <span>{msg.role === 'user' ? 'Analyst' : 'SentinelCore AI'}</span>
                      <span className="tabular-nums">{msg.timestamp}</span>
                    </div>
                    <p className="whitespace-pre-wrap">{msg.content}</p>
                  </div>
                ))}
                {chatLoading && (
                  <div className="mr-2 rounded-lg border border-white/10 bg-[#05070E]/65 px-3 py-2 font-mono text-[11px] text-[#00F0FF]">
                    Analyzing live topology context...
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Chat Input Form */}
          <form
            onSubmit={handleSubmit}
            className="flex items-center gap-2 border-t border-white/10 bg-[#05070E]/55 px-3 py-2.5"
          >
            <label htmlFor="copilot-chat-input" className="sr-only">
              Ask AI SOC Copilot
            </label>
            <input
              id="copilot-chat-input"
              type="text"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder="Ask about attack path, IOCs, or remediation..."
              className="flex-1 min-w-0 rounded-lg border border-white/10 bg-[#0B1020]/90 px-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-[#00F0FF]/60 focus:outline-none"
            />
            <button
              type="submit"
              disabled={!inputValue.trim() || chatLoading}
              aria-label="Send message to AI Copilot"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#00F0FF] text-[#05070E] hover:bg-[#38F5FF] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </form>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
