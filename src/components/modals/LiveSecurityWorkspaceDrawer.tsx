import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  Bot,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileSearch,
  Globe2,
  Loader2,
  Lock,
  MapPin,
  Plus,
  Radar,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useState, type ChangeEvent, type DragEvent, type FormEvent } from 'react';
import { SAMPLE_NGINX_ACCESS_LOG } from '../../services/logAnalyzer';
import { useSocStore } from '../../store/useSocStore';
import type { LiveToolsTab, SecurityGrade } from '../../types/soc';

function gradeBadgeStyle(grade: SecurityGrade): string {
  if (grade === 'A+' || grade === 'A') {
    return 'border-[#10B981]/55 bg-[#10B981]/18 text-[#00FF87]';
  }
  if (grade === 'B') {
    return 'border-[#38BDF8]/55 bg-[#38BDF8]/18 text-[#00E5FF]';
  }
  if (grade === 'C' || grade === 'D') {
    return 'border-[#F59E0B]/55 bg-[#F59E0B]/18 text-[#FBBF24]';
  }
  return 'border-[#FF2A55]/55 bg-[#FF2A55]/18 text-[#FF2A55]';
}

export function LiveSecurityWorkspaceDrawer() {
  const open = useSocStore((s) => s.liveToolsDrawerOpen);
  const activeTab = useSocStore((s) => s.liveToolsTab);
  const setOpen = useSocStore((s) => s.setLiveToolsDrawerOpen);
  const openTab = useSocStore((s) => s.openLiveToolsDrawer);

  // Domain Security Auditor
  const domainAudit = useSocStore((s) => s.domainAudit);
  const domainAuditLoading = useSocStore((s) => s.domainAuditLoading);
  const domainAuditError = useSocStore((s) => s.domainAuditError);
  const runDomainAudit = useSocStore((s) => s.runDomainAudit);
  const exportDomainAuditReport = useSocStore((s) => s.exportDomainAuditReport);
  const askCopilotForDomainFix = useSocStore((s) => s.askCopilotForDomainFix);
  const addWatchlistDomain = useSocStore((s) => s.addWatchlistDomain);
  const watchlist = useSocStore((s) => s.watchlist);

  // Client-Side SIEM Log Analyzer
  const logReport = useSocStore((s) => s.logReport);
  const logGeoLoading = useSocStore((s) => s.logGeoLoading);
  const analyzeLogsClientSide = useSocStore((s) => s.analyzeLogsClientSide);
  const loadSampleNginxLog = useSocStore((s) => s.loadSampleNginxLog);
  const clearLogReport = useSocStore((s) => s.clearLogReport);
  const askCopilotForLogWafRules = useSocStore((s) => s.askCopilotForLogWafRules);

  // Live CTI Threat Feeds
  const threatFeeds = useSocStore((s) => s.threatFeeds);
  const threatFeedsLoading = useSocStore((s) => s.threatFeedsLoading);
  const refreshThreatFeeds = useSocStore((s) => s.refreshThreatFeeds);
  const flyToGlobeCoordinates = useSocStore((s) => s.flyToGlobeCoordinates);

  const [domainInput, setDomainInput] = useState('github.com');
  const [rawLogInput, setRawLogInput] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const copySnippet = (key: string, text: string) => {
    void navigator.clipboard?.writeText(text);
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(null), 1600);
  };

  const handleDomainSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!domainInput.trim() || domainAuditLoading) return;
    void runDomainAudit(domainInput.trim());
  };

  const handleLogDrop = async (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    const text = await file.text();
    setRawLogInput(text.slice(0, 350_000));
    await analyzeLogsClientSide(text.slice(0, 350_000), file.name);
  };

  const handleLogFileSelect = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setRawLogInput(text.slice(0, 350_000));
    await analyzeLogsClientSide(text.slice(0, 350_000), file.name);
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="live-security-workspace-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-40 flex justify-end bg-black/55 backdrop-blur-[2px]"
        >
          <motion.aside
            data-testid="live-security-workspace-drawer"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 360, damping: 34 }}
            onClick={(e) => e.stopPropagation()}
            className="optical-glass-elevated flex h-full w-[min(680px,96vw)] flex-col overflow-hidden border-l border-white/10"
          >
            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] px-4 py-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#10B981]/40 bg-[#10B981]/15 text-[#00FF87]">
                  <ShieldCheck className="h-4 w-4" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="font-display text-sm font-semibold text-slate-100">
                      Real-World Production Security Suite
                    </h2>
                    <span className="inline-flex items-center gap-1 rounded-md border border-[#10B981]/45 bg-[#10B981]/15 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-[#00FF87]">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#00FF87] animate-pulse" />
                      LIVE DATA
                    </span>
                  </div>
                  <div className="font-mono text-[10px] text-slate-400">
                    SSRF-Hardened Domain Posture Scanner · In-Browser SIEM Log Dissector · Live CISA/Feodo CTI
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close Live Security Workspace"
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-slate-400 transition hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* 3-Tab Navigation */}
            <div className="flex items-center gap-1.5 border-b border-white/[0.07] bg-[#03060C]/60 px-4 py-2">
              {(
                [
                  { id: 'domain-audit', label: 'Domain Security Audit', Icon: Lock },
                  { id: 'log-analyzer', label: 'SIEM Log Analyzer', Icon: FileSearch },
                  { id: 'threat-feeds', label: 'Live CISA KEV & Botnet C2', Icon: Radar },
                ] as Array<{ id: LiveToolsTab; label: string; Icon: typeof Lock }>
              ).map((tab) => {
                const Icon = tab.Icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    data-testid={`live-tab-${tab.id}`}
                    onClick={() => openTab(tab.id)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                      active
                        ? 'border-[#10B981]/50 bg-[#10B981]/16 text-[#00FF87]'
                        : 'border-white/[0.06] bg-white/[0.02] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Scrollable Tab Content */}
            <div className="soc-scroll flex-1 overflow-y-auto p-4">
              {/* ============================================================= */}
              {/* TAB 1: LIVE WEBSITE & DOMAIN SECURITY POSTURE AUDITOR         */}
              {/* ============================================================= */}
              {activeTab === 'domain-audit' && (
                <div className="space-y-4">
                  <form onSubmit={handleDomainSubmit} className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        data-testid="domain-audit-input"
                        value={domainInput}
                        onChange={(e) => setDomainInput(e.target.value)}
                        placeholder="Enter any real public website (e.g. github.com, pankajportfolioo.vercel.app)…"
                        className="min-w-[220px] flex-1 rounded-xl border border-white/12 bg-[#03060C]/85 px-3 py-2 font-mono text-xs text-slate-100 placeholder:text-slate-500 focus:border-[#10B981]/60 focus:outline-none"
                      />
                      <button
                        type="submit"
                        data-testid="domain-audit-submit"
                        disabled={domainAuditLoading || !domainInput.trim()}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[#10B981]/50 bg-[#10B981]/20 px-3.5 py-2 font-mono text-xs font-semibold text-[#00FF87] transition hover:bg-[#10B981]/30 disabled:opacity-45"
                      >
                        {domainAuditLoading ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <ShieldCheck className="h-3.5 w-3.5" />
                        )}
                        <span>{domainAuditLoading ? 'Auditing TLS & Headers…' : 'Scan Domain'}</span>
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-[9.5px] text-slate-500">Quick Targets:</span>
                      {(
                        [
                          'github.com',
                          'pankajportfolioo.vercel.app',
                          'cloudflare.com',
                          'vercel.com',
                        ] as const
                      ).map((sample) => (
                        <button
                          key={sample}
                          type="button"
                          onClick={() => {
                            setDomainInput(sample);
                            void runDomainAudit(sample);
                          }}
                          className="rounded-md border border-white/[0.08] bg-white/[0.03] px-2 py-0.5 font-mono text-[10px] text-slate-300 transition hover:border-[#10B981]/45 hover:text-white"
                        >
                          {sample}
                        </button>
                      ))}
                    </div>
                  </form>

                  {domainAuditError && (
                    <div
                      data-testid="domain-audit-error"
                      className="flex items-start gap-2 rounded-xl border border-[#FF2A55]/40 bg-[#FF2A55]/10 p-3 font-mono text-xs text-[#FDA4AF]"
                    >
                      <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#FF2A55]" />
                      <div>{domainAuditError}</div>
                    </div>
                  )}

                  {domainAudit && (
                    <div data-testid="domain-audit-report" className="space-y-4">
                      {/* Executive Score Card */}
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#03060C]/65 p-3.5">
                        <div className="flex items-center gap-3">
                          <div
                            data-testid="domain-audit-grade"
                            className={`flex h-14 w-14 flex-col items-center justify-center rounded-xl border font-display ${gradeBadgeStyle(domainAudit.grade)}`}
                          >
                            <span className="text-xl font-bold leading-none">
                              {domainAudit.grade}
                            </span>
                            <span className="mt-0.5 font-mono text-[9px]">
                              {domainAudit.score}/100
                            </span>
                          </div>

                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-display text-sm font-semibold text-white">
                                {domainAudit.domain}
                              </span>
                              <span className="rounded bg-white/[0.07] px-1.5 py-0.5 font-mono text-[9.5px] text-[#38BDF8]">
                                HTTP {domainAudit.httpStatus ?? 'TLS'} · {domainAudit.latencyMs} ms
                              </span>
                            </div>
                            <div className="mt-1 font-mono text-[10.5px] text-slate-300">
                              IP: {domainAudit.resolvedIp ?? 'Anycast'}
                              {domainAudit.serverGeo
                                ? ` · ${domainAudit.serverGeo.city}, ${domainAudit.serverGeo.countryCode} (${domainAudit.serverGeo.asn})`
                                : ''}
                            </div>
                            <div className="mt-0.5 font-mono text-[9.5px] text-slate-500">
                              Scanned at {domainAudit.scannedAtIst}
                              {domainAudit.serverBanner ? ` · Server: ${domainAudit.serverBanner}` : ''}
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {!watchlist.some((w) => w.domain === domainAudit.domain) && (
                            <button
                              type="button"
                              onClick={() => void addWatchlistDomain(domainAudit.domain)}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#38BDF8]/40 bg-[#38BDF8]/14 px-2.5 py-1.5 font-mono text-[10px] font-medium text-[#00E5FF] transition hover:bg-[#38BDF8]/24"
                            >
                              <Plus className="h-3 w-3" />
                              <span>Watchlist</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={askCopilotForDomainFix}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#818CF8]/45 bg-[#818CF8]/18 px-2.5 py-1.5 font-mono text-[10px] font-semibold text-[#C7D2FE] transition hover:bg-[#818CF8]/28"
                          >
                            <Bot className="h-3.5 w-3.5" />
                            <span>Ask AI Copilot for Fix</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => exportDomainAuditReport('md')}
                            className="inline-flex items-center gap-1 rounded-lg border border-white/12 bg-white/[0.04] px-2 py-1.5 font-mono text-[10px] text-slate-200 transition hover:border-[#10B981]/45"
                          >
                            <Download className="h-3 w-3" />
                            <span>.MD</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => exportDomainAuditReport('json')}
                            className="inline-flex items-center gap-1 rounded-lg border border-white/12 bg-white/[0.04] px-2 py-1.5 font-mono text-[10px] text-slate-200 transition hover:border-[#10B981]/45"
                          >
                            <Download className="h-3 w-3" />
                            <span>.JSON</span>
                          </button>
                        </div>
                      </div>

                      {/* TLS/SSL & DNS Anti-Spoofing Grid */}
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-3">
                          <div className="font-mono text-[10px] font-semibold tracking-wider text-[#00E5FF] uppercase">
                            TLS / X.509 Certificate Inspection
                          </div>
                          <div className="mt-2 space-y-1 font-mono text-[10.5px]">
                            <div className="flex justify-between">
                              <span className="text-slate-400">Protocol:</span>
                              <span className="text-slate-100">
                                {domainAudit.tls.protocol ?? 'Unavailable'}
                              </span>
                            </div>
                            <div className="flex justify-between gap-2">
                              <span className="text-slate-400 shrink-0">Issuer:</span>
                              <span className="text-slate-200 truncate">
                                {domainAudit.tls.issuer ?? 'N/A'}
                              </span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-slate-400">Expiry Remaining:</span>
                              <span
                                className={
                                  (domainAudit.tls.daysRemaining ?? 0) > 21
                                    ? 'text-[#00FF87]'
                                    : 'text-[#F59E0B]'
                                }
                              >
                                {domainAudit.tls.daysRemaining !== null
                                  ? `${domainAudit.tls.daysRemaining} days`
                                  : 'N/A'}
                              </span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-slate-400">SAN Entries:</span>
                              <span className="text-slate-200">{domainAudit.tls.sanCount}</span>
                            </div>
                          </div>
                        </div>

                        <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-3">
                          <div className="font-mono text-[10px] font-semibold tracking-wider text-[#00FF87] uppercase">
                            DNS &amp; Email Spoofing Guard (DoH)
                          </div>
                          <div className="mt-2 space-y-1 font-mono text-[10.5px]">
                            <div className="flex justify-between">
                              <span className="text-slate-400">SPF (v=spf1):</span>
                              <span
                                className={
                                  domainAudit.dns.spfPresent ? 'text-[#00FF87]' : 'text-[#F59E0B]'
                                }
                              >
                                {domainAudit.dns.spfPresent ? 'CONFIGURED' : 'MISSING'}
                              </span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-slate-400">DMARC (_dmarc):</span>
                              <span
                                className={
                                  domainAudit.dns.dmarcPresent ? 'text-[#00FF87]' : 'text-[#F59E0B]'
                                }
                              >
                                {domainAudit.dns.dmarcPresent ? 'CONFIGURED' : 'MISSING'}
                              </span>
                            </div>
                            <div className="flex justify-between gap-2">
                              <span className="text-slate-400 shrink-0">IPv4 (A):</span>
                              <span className="text-slate-200 truncate">
                                {domainAudit.dns.aRecords.join(', ') || 'None'}
                              </span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-slate-400">MX Servers:</span>
                              <span className="text-slate-200">
                                {domainAudit.dns.mxRecords.length} record(s)
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* 6 OWASP Security Header Checks */}
                      <div className="space-y-2">
                        <div className="font-mono text-[10px] font-semibold tracking-wider text-slate-300 uppercase">
                          OWASP HTTP Security Headers ({domainAudit.headers.filter((h) => h.status === 'pass').length}/
                          {domainAudit.headers.length} Passing)
                        </div>
                        <div className="grid grid-cols-1 gap-2">
                          {domainAudit.headers.map((chk) => (
                            <div
                              key={chk.header}
                              className="rounded-lg border border-white/[0.07] bg-white/[0.02] p-2.5"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2 min-w-0">
                                  {chk.status === 'pass' ? (
                                    <CheckCircle2 className="h-3.5 w-3.5 text-[#00FF87] shrink-0" />
                                  ) : (
                                    <AlertTriangle
                                      className={`h-3.5 w-3.5 shrink-0 ${
                                        chk.status === 'warn' ? 'text-[#F59E0B]' : 'text-[#FF2A55]'
                                      }`}
                                    />
                                  )}
                                  <span className="font-mono text-xs font-semibold text-slate-100 truncate">
                                    {chk.header}
                                  </span>
                                  <span className="hidden sm:inline text-[11px] text-slate-400">
                                    · {chk.label}
                                  </span>
                                </div>
                                <span className="font-mono text-[10px] text-slate-300 shrink-0">
                                  {chk.pointsEarned}/{chk.maxPoints} pts
                                </span>
                              </div>
                              <div className="mt-1 font-mono text-[10px] text-slate-400 break-all">
                                {chk.value ? (
                                  <span className="text-slate-300">{chk.value}</span>
                                ) : (
                                  <span>
                                    Missing — Add:{' '}
                                    <code className="text-[#00E5FF]">{chk.recommendation}</code>
                                  </span>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Copyable Production Hardening Snippets */}
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-[10px] font-semibold tracking-wider text-slate-300 uppercase">
                            Copyable Remediation Config (Nginx)
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              copySnippet('nginx', domainAudit.remediationSnippets.nginxConf)
                            }
                            className="inline-flex items-center gap-1 rounded border border-white/10 bg-white/[0.04] px-2 py-0.5 font-mono text-[9.5px] text-[#00E5FF] hover:bg-white/10"
                          >
                            {copiedKey === 'nginx' ? (
                              <Check className="h-3 w-3 text-[#00FF87]" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                            <span>{copiedKey === 'nginx' ? 'Copied' : 'Copy Nginx'}</span>
                          </button>
                        </div>
                        <pre className="soc-scroll overflow-x-auto rounded-xl border border-white/[0.08] bg-[#03060C]/85 p-3 font-mono text-[10px] text-slate-300">
                          {domainAudit.remediationSnippets.nginxConf}
                        </pre>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* ============================================================= */}
              {/* TAB 2: 100% CLIENT-SIDE SIEM LOG ANALYZER                     */}
              {/* ============================================================= */}
              {activeTab === 'log-analyzer' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#10B981]/30 bg-[#10B981]/[0.07] px-3 py-2">
                    <span className="font-mono text-[10px] text-[#6EE7B7]">
                      100% IN-BROWSER PARSER · ZERO RAW LOG DATA LEAVES YOUR DEVICE
                    </span>
                    <button
                      type="button"
                      data-testid="load-sample-nginx-log"
                      onClick={() => {
                        setRawLogInput(SAMPLE_NGINX_ACCESS_LOG);
                        void loadSampleNginxLog();
                      }}
                      className="rounded-lg border border-[#00E5FF]/45 bg-[#00E5FF]/15 px-2.5 py-1 font-mono text-[10px] font-semibold text-[#00E5FF] transition hover:bg-[#00E5FF]/25"
                    >
                      Load Sample Real-Format Nginx Log
                    </button>
                  </div>

                  {/* Drag-and-Drop Zone + File Picker */}
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragActive(true);
                    }}
                    onDragLeave={() => setDragActive(false)}
                    onDrop={(e) => void handleLogDrop(e)}
                    className={`rounded-xl border-2 border-dashed p-3 transition ${
                      dragActive
                        ? 'border-[#00FF87] bg-[#10B981]/12'
                        : 'border-white/15 bg-[#03060C]/55'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs text-slate-300">
                        <Upload className="h-4 w-4 text-[#38BDF8]" />
                        <span>
                          Drag &amp; drop Nginx / Apache / JSON access logs (<code>.log</code>,{' '}
                          <code>.txt</code>, <code>.json</code>) or paste below
                        </span>
                      </div>
                      <label className="cursor-pointer rounded-lg border border-white/15 bg-white/[0.05] px-2.5 py-1 font-mono text-[10px] text-slate-200 hover:bg-white/10">
                        Browse File
                        <input
                          type="file"
                          accept=".log,.txt,.json,.ndjson"
                          onChange={(e) => void handleLogFileSelect(e)}
                          className="hidden"
                        />
                      </label>
                    </div>

                    <textarea
                      rows={5}
                      data-testid="log-analyzer-textarea"
                      value={rawLogInput}
                      onChange={(e) => setRawLogInput(e.target.value)}
                      placeholder='Paste Nginx/Apache Combined logs or JSON access logs here…'
                      className="soc-scroll mt-2.5 w-full rounded-lg border border-white/10 bg-[#03060C]/90 p-2.5 font-mono text-[10px] text-slate-200 placeholder:text-slate-500 focus:border-[#38BDF8]/50 focus:outline-none"
                    />

                    <div className="mt-2 flex items-center justify-between">
                      <button
                        type="button"
                        data-testid="analyze-logs-submit"
                        disabled={!rawLogInput.trim()}
                        onClick={() => void analyzeLogsClientSide(rawLogInput, 'Pasted Server Log')}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#10B981]/50 bg-[#10B981]/20 px-3 py-1.5 font-mono text-xs font-semibold text-[#00FF87] transition hover:bg-[#10B981]/30 disabled:opacity-40"
                      >
                        <FileSearch className="h-3.5 w-3.5" />
                        <span>Analyze Logs Locally</span>
                      </button>

                      {logReport && (
                        <button
                          type="button"
                          onClick={() => {
                            setRawLogInput('');
                            clearLogReport();
                          }}
                          className="inline-flex items-center gap-1 font-mono text-[10px] text-slate-400 hover:text-white"
                        >
                          <Trash2 className="h-3 w-3" />
                          <span>Clear</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {logReport && (
                    <div data-testid="log-analysis-results" className="space-y-4">
                      {/* KPI Summary */}
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                        <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-2.5 font-mono">
                          <div className="text-[9px] text-slate-400">PARSED REQUESTS</div>
                          <div className="mt-0.5 text-sm font-bold text-white">
                            {logReport.parsedEntries}
                          </div>
                        </div>
                        <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-2.5 font-mono">
                          <div className="text-[9px] text-slate-400">UNIQUE SOURCE IPS</div>
                          <div className="mt-0.5 text-sm font-bold text-[#38BDF8]">
                            {logReport.uniqueIpCount}
                          </div>
                        </div>
                        <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-2.5 font-mono">
                          <div className="text-[9px] text-slate-400">HTTP 2XX / 4XX / 5XX</div>
                          <div className="mt-0.5 text-xs font-semibold text-slate-200">
                            <span className="text-[#10B981]">
                              {logReport.statusDistribution.s2xx}
                            </span>{' '}
                            /{' '}
                            <span className="text-[#F59E0B]">
                              {logReport.statusDistribution.s4xx}
                            </span>{' '}
                            /{' '}
                            <span className="text-[#FF2A55]">
                              {logReport.statusDistribution.s5xx}
                            </span>
                          </div>
                        </div>
                        <div className="rounded-xl border border-[#FF2A55]/35 bg-[#FF2A55]/10 p-2.5 font-mono">
                          <div className="text-[9px] text-[#FDA4AF]">ATTACK SIGNATURES</div>
                          <div className="mt-0.5 text-sm font-bold text-[#FF2A55]">
                            {logReport.detections.length}
                          </div>
                        </div>
                      </div>

                      {/* Rule Breakdown + Copilot WAF Rule Generator */}
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-[#03060C]/65 p-3">
                        <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
                          <span className="rounded bg-[#FF2A55]/20 px-2 py-0.5 text-[#FF2A55]">
                            SQLi: {logReport.ruleCounts.SQLi}
                          </span>
                          <span className="rounded bg-[#FF2A55]/20 px-2 py-0.5 text-[#FF2A55]">
                            Traversal: {logReport.ruleCounts.PATH_TRAVERSAL}
                          </span>
                          <span className="rounded bg-[#F59E0B]/20 px-2 py-0.5 text-[#FBBF24]">
                            XSS: {logReport.ruleCounts.XSS}
                          </span>
                          <span className="rounded bg-[#F59E0B]/20 px-2 py-0.5 text-[#FBBF24]">
                            Env/Admin: {logReport.ruleCounts.ADMIN_ENV_PROBE}
                          </span>
                          <span className="rounded bg-[#818CF8]/20 px-2 py-0.5 text-[#C7D2FE]">
                            Brute-Force: {logReport.ruleCounts.BRUTE_FORCE}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={askCopilotForLogWafRules}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#818CF8]/50 bg-[#818CF8]/20 px-2.5 py-1.5 font-mono text-[10px] font-semibold text-[#C7D2FE] transition hover:bg-[#818CF8]/30"
                        >
                          <Bot className="h-3.5 w-3.5" />
                          <span>Generate WAF &amp; fail2ban Rules</span>
                        </button>
                      </div>

                      {/* Top 5 Suspicious Public Attacker IPs Plotted on 3D Globe */}
                      {logReport.suspiciousIps.length > 0 && (
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between font-mono text-[10px] text-slate-300 uppercase">
                            <span>
                              Top Suspicious Public IPs Plotted on 3D Globe (
                              {logReport.suspiciousIps.length})
                            </span>
                            {logGeoLoading && (
                              <span className="inline-flex items-center gap-1 text-[#38BDF8]">
                                <Loader2 className="h-3 w-3 animate-spin" />
                                Geolocating attacker arcs…
                              </span>
                            )}
                          </div>

                          <div className="space-y-1.5">
                            {logReport.suspiciousIps.map((sus) => (
                              <div
                                key={sus.ip}
                                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#FF2A55]/30 bg-[#FF2A55]/[0.06] px-3 py-2 font-mono text-[10.5px]"
                              >
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2">
                                    <span className="font-semibold text-white">{sus.ip}</span>
                                    <span className="rounded bg-[#FF2A55]/25 px-1.5 py-px text-[9px] text-[#FDA4AF]">
                                      {sus.triggeredRules.join(' + ')}
                                    </span>
                                  </div>
                                  <div className="mt-0.5 text-[9.5px] text-slate-400">
                                    {sus.geo
                                      ? `${sus.geo.city}, ${sus.geo.countryCode} · ${sus.geo.asn} (${sus.geo.isp})`
                                      : 'Resolving GeoIP…'}{' '}
                                    · {sus.hitCount} reqs ({sus.failedAuthCount} 401/403)
                                  </div>
                                </div>

                                {sus.geo && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      flyToGlobeCoordinates(
                                        sus.geo!.lat,
                                        sus.geo!.lon,
                                        5.2,
                                        `Log Attacker ${sus.ip}`,
                                        35,
                                      );
                                      setOpen(false);
                                    }}
                                    className="inline-flex items-center gap-1 rounded-md border border-[#38BDF8]/40 bg-[#38BDF8]/15 px-2 py-1 text-[9.5px] text-[#00E5FF] hover:bg-[#38BDF8]/25"
                                  >
                                    <Globe2 className="h-3 w-3" />
                                    <span>View 3D Arc</span>
                                  </button>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* ============================================================= */}
              {/* TAB 3: LIVE CISA KEV & abuse.ch FEODO BOTNET C2 FEEDS         */}
              {/* ============================================================= */}
              {activeTab === 'threat-feeds' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-[#03060C]/65 px-3 py-2">
                    <div className="font-mono text-[10px] text-slate-300">
                      Sources: <strong className="text-[#00FF87]">CISA KEV</strong> &amp;{' '}
                      <strong className="text-[#FF7B00]">abuse.ch Feodo Tracker</strong> · Synced{' '}
                      {threatFeeds?.fetchedAtIst ?? 'Loading…'}
                    </div>
                    <button
                      type="button"
                      disabled={threatFeedsLoading}
                      onClick={() => void refreshThreatFeeds(true)}
                      className="inline-flex items-center gap-1 rounded-lg border border-white/12 bg-white/[0.04] px-2.5 py-1 font-mono text-[10px] text-[#00E5FF] hover:bg-white/10"
                    >
                      <RefreshCw
                        className={`h-3 w-3 ${threatFeedsLoading ? 'animate-spin' : ''}`}
                      />
                      <span>Refresh Feeds</span>
                    </button>
                  </div>

                  {/* Active Botnet C2 Infrastructure */}
                  <div className="space-y-2">
                    <div className="font-mono text-[10px] font-semibold tracking-wider text-[#FF7B00] uppercase">
                      Active Botnet C2 Infrastructure Plotted on 3D Globe (
                      {threatFeeds?.feodoC2.length ?? 0})
                    </div>
                    <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                      {(threatFeeds?.feodoC2 ?? []).slice(0, 8).map((c2) => (
                        <div
                          key={`${c2.ip_address}:${c2.port}`}
                          className="flex items-center justify-between gap-2 rounded-lg border border-[#FF7B00]/30 bg-[#FF7B00]/[0.06] px-2.5 py-2 font-mono text-[10px]"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="font-semibold text-white">
                                {c2.ip_address}:{c2.port}
                              </span>
                              <span className="rounded bg-[#FF2A55]/25 px-1 py-px text-[8.5px] text-[#FDA4AF]">
                                {c2.malware}
                              </span>
                            </div>
                            <div className="mt-0.5 text-[9px] text-slate-400 truncate">
                              {c2.country} · {c2.as_number ? `AS${c2.as_number}` : ''} {c2.as_name}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              flyToGlobeCoordinates(
                                c2.lat,
                                c2.lon,
                                5.8,
                                `C2 ${c2.malware} (${c2.ip_address})`,
                                34,
                              );
                              setOpen(false);
                            }}
                            title="Locate Active C2 Server on 3D Satellite Globe"
                            className="rounded border border-[#38BDF8]/35 bg-[#38BDF8]/15 p-1.5 text-[#00E5FF] hover:bg-[#38BDF8]/25 shrink-0"
                          >
                            <MapPin className="h-3 w-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* CISA Known Exploited Vulnerabilities (Latest 15 CVEs) */}
                  <div className="space-y-2">
                    <div className="font-mono text-[10px] font-semibold tracking-wider text-[#00E5FF] uppercase">
                      CISA Known Exploited Vulnerabilities — Latest 15 Active CVEs
                    </div>
                    <div className="space-y-1.5">
                      {(threatFeeds?.cisaKev ?? []).map((cve) => (
                        <div
                          key={cve.cveID}
                          className="rounded-lg border border-white/[0.07] bg-white/[0.02] p-2.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-1.5 font-mono text-[10px]">
                            <div className="flex items-center gap-2">
                              <a
                                href={`https://nvd.nist.gov/vuln/detail/${cve.cveID}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 font-bold text-[#00E5FF] hover:underline"
                              >
                                <span>{cve.cveID}</span>
                                <ExternalLink className="h-2.5 w-2.5" />
                              </a>
                              <span className="text-slate-300">
                                {cve.vendorProject} · {cve.product}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5">
                              {cve.knownRansomwareCampaignUse === 'Known' && (
                                <span className="rounded bg-[#FF2A55]/20 px-1.5 py-px text-[8.5px] font-semibold text-[#FF2A55]">
                                  RANSOMWARE
                                </span>
                              )}
                              <span className="text-[9px] text-slate-500">
                                Added {cve.dateAdded}
                              </span>
                            </div>
                          </div>
                          <div className="mt-1 text-xs font-medium text-slate-100">
                            {cve.vulnerabilityName}
                          </div>
                          <div className="mt-1 text-[10.5px] text-slate-400">
                            Action: {cve.requiredAction}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
