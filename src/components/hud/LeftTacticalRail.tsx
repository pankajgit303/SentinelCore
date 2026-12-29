import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity,
  ArrowUpRight,
  Ban,
  Binary,
  ChevronLeft,
  Cpu,
  Eye,
  EyeOff,
  FileSearch,
  Globe2,
  Loader2,
  Lock,
  MapPin,
  MessageSquareShare,
  Plus,
  Radar,
  RefreshCw,
  Search,
  Server,
  ShieldCheck,
  Trash2,
  Wifi,
  X,
  ZoomIn,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { DATA_CENTERS, formatLat, formatLon, GEO_HUB_MAP, ORIGIN_HUBS } from '../../data/geoData';
import { ATTACK_SCENARIOS } from '../../data/topology';
import { maskIpAddress } from '../../services/realGeoIntel';
import { useSocStore, type LeftRailTab } from '../../store/useSocStore';

export function LeftTacticalRail() {
  const cinematicMode = useSocStore((s) => s.cinematicMode);
  const viewMode = useSocStore((s) => s.viewMode);
  const leftRailOpen = useSocStore((s) => s.leftRailOpen);
  const leftRailTab = useSocStore((s) => s.leftRailTab);
  const socState = useSocStore((s) => s.socState);
  const blockedCountries = useSocStore((s) => s.adminPolicy.blockedCountries);
  const selectedNodeId = useSocStore((s) => s.selectedNodeId);
  const selectedGeoHubId = useSocStore((s) => s.selectedGeoHubId);

  const setLeftRailOpen = useSocStore((s) => s.setLeftRailOpen);
  const setLeftRailTab = useSocStore((s) => s.setLeftRailTab);
  const focusGeoHub = useSocStore((s) => s.focusGeoHub);
  const drillDownDataCenter = useSocStore((s) => s.drillDownDataCenter);
  const selectNode = useSocStore((s) => s.selectNode);
  const inspectPacket = useSocStore((s) => s.inspectPacket);
  const toggleBlockedCountry = useSocStore((s) => s.toggleBlockedCountry);
  const setViewMode = useSocStore((s) => s.setViewMode);
  const setRightRailOpen = useSocStore((s) => s.setRightRailOpen);
  const globeMapStyle = useSocStore((s) => s.globeMapStyle);
  const setGlobeMapStyle = useSocStore((s) => s.setGlobeMapStyle);
  const flyToGlobeCoordinates = useSocStore((s) => s.flyToGlobeCoordinates);
  const visitorIntel = useSocStore((s) => s.visitorIntel);
  const visitorIpMasked = useSocStore((s) => s.visitorIpMasked);
  const toggleVisitorIpMasked = useSocStore((s) => s.toggleVisitorIpMasked);
  const edgeTelemetry = useSocStore((s) => s.edgeTelemetry);
  const osintTrace = useSocStore((s) => s.osintTrace);
  const osintLoading = useSocStore((s) => s.osintLoading);
  const osintError = useSocStore((s) => s.osintError);
  const runOsintTrace = useSocStore((s) => s.runOsintTrace);
  const clearOsintTrace = useSocStore((s) => s.clearOsintTrace);
  const operationMode = useSocStore((s) => s.operationMode);
  const setOperationMode = useSocStore((s) => s.setOperationMode);
  const openLiveToolsDrawer = useSocStore((s) => s.openLiveToolsDrawer);
  const threatFeeds = useSocStore((s) => s.threatFeeds);
  const watchlist = useSocStore((s) => s.watchlist);
  const addWatchlistDomain = useSocStore((s) => s.addWatchlistDomain);
  const removeWatchlistDomain = useSocStore((s) => s.removeWatchlistDomain);
  const scanWatchlistDomain = useSocStore((s) => s.scanWatchlistDomain);
  const runDomainAudit = useSocStore((s) => s.runDomainAudit);

  const [traceInput, setTraceInput] = useState('');
  const [watchlistInput, setWatchlistInput] = useState('');

  if (cinematicMode) return null;

  const handleTraceSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!traceInput.trim() || osintLoading) return;
    void runOsintTrace(traceInput.trim());
  };

  const handleAddWatchlist = (e: FormEvent) => {
    e.preventDefault();
    if (!watchlistInput.trim()) return;
    const target = watchlistInput.trim();
    setWatchlistInput('');
    void addWatchlistDomain(target);
  };

  const activeScenario = socState.activeScenarioId
    ? ATTACK_SCENARIOS[socState.activeScenarioId]
    : null;

  const selectedNode =
    socState.nodes.find((n) => n.id === selectedNodeId) ?? socState.nodes[0];
  const selectedHub =
    (selectedGeoHubId ? GEO_HUB_MAP[selectedGeoHubId] : null) ?? DATA_CENTERS[0];

  const openToTab = (tab: LeftRailTab) => {
    setLeftRailTab(tab);
    setLeftRailOpen(true);
  };

  return (
    <>
      {/* Mobile Backdrop */}
      <AnimatePresence>
        {leftRailOpen && (
          <motion.div
            key="left-rail-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setLeftRailOpen(false)}
            className="fixed inset-0 z-30 bg-black/50 backdrop-blur-[2px] lg:hidden"
          />
        )}
      </AnimatePresence>

      {/* Desktop Collapsed Slim Tactical Icon Rail (44px) */}
      {!leftRailOpen && (
        <motion.aside
          initial={{ opacity: 0, x: -12 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ type: 'spring', stiffness: 380, damping: 32 }}
          data-testid="left-rail-collapsed"
          className="optical-glass tactical-brackets fixed top-[66px] left-3 z-20 hidden lg:flex w-11 flex-col items-center gap-2 rounded-xl py-2.5"
        >
          <button
            type="button"
            onClick={() => openToTab('intel')}
            title="Expand Sovereign Hubs & Origins"
            className={`flex h-8 w-8 items-center justify-center rounded-lg border transition ${
              leftRailTab === 'intel'
                ? 'border-[#38BDF8]/45 bg-[#38BDF8]/16 text-[#00E5FF]'
                : 'border-transparent text-slate-400 hover:bg-white/5 hover:text-white'
            }`}
          >
            <Globe2 className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => openToTab('siem')}
            title="Expand Live IST SIEM & Packet Stream"
            className={`relative flex h-8 w-8 items-center justify-center rounded-lg border transition ${
              leftRailTab === 'siem'
                ? 'border-[#38BDF8]/45 bg-[#38BDF8]/16 text-[#00E5FF]'
                : 'border-transparent text-slate-400 hover:bg-white/5 hover:text-white'
            }`}
          >
            <Activity className="h-4 w-4" />
            {activeScenario && (
              <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-[#FF2A55] animate-ping" />
            )}
          </button>

          <button
            type="button"
            onClick={() => openToTab('inspector')}
            title="Expand Sovereign Asset Inspector"
            className={`flex h-8 w-8 items-center justify-center rounded-lg border transition ${
              leftRailTab === 'inspector'
                ? 'border-[#38BDF8]/45 bg-[#38BDF8]/16 text-[#00E5FF]'
                : 'border-transparent text-slate-400 hover:bg-white/5 hover:text-white'
            }`}
          >
            <Cpu className="h-4 w-4" />
          </button>
        </motion.aside>
      )}

      {/* Expanded Floating Optical Glass Module (310px) */}
      <AnimatePresence>
        {leftRailOpen && (
          <motion.aside
            key="left-rail-expanded"
            data-testid="left-tactical-rail"
            initial={{ opacity: 0, x: -24, scale: 0.98 }}
            animate={{
              opacity: 1,
              x: 0,
              scale: 1,
              transition: { type: 'spring', stiffness: 380, damping: 34 },
            }}
            exit={{
              opacity: 0,
              x: -20,
              scale: 0.98,
              transition: { duration: 0.16, ease: 'easeIn' },
            }}
            className="optical-glass tactical-brackets fixed top-[66px] bottom-[98px] left-3 z-35 lg:z-20 flex w-[310px] max-w-[calc(100vw-24px)] flex-col overflow-hidden rounded-xl"
          >
            {/* Header & Tab Switcher */}
            <div className="flex items-center justify-between border-b border-white/[0.07] px-3 py-2">
              <div className="flex items-center gap-1 rounded-lg bg-[#03060C]/70 p-0.5">
                {(
                  [
                    { id: 'intel', label: 'Geo Intel', Icon: Globe2 },
                    { id: 'siem', label: 'SIEM (IST)', Icon: Activity },
                    { id: 'inspector', label: 'Asset', Icon: Cpu },
                  ] as const
                ).map((t) => {
                  const Icon = t.Icon;
                  const active = leftRailTab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setLeftRailTab(t.id)}
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition ${
                        active
                          ? 'bg-[#38BDF8]/18 text-[#00E5FF]'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <Icon className="h-3 w-3" />
                      <span>{t.label}</span>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setLeftRailOpen(false)}
                aria-label="Collapse Telemetry Rail"
                title="Collapse Rail"
                className="flex h-6 w-6 items-center justify-center rounded-md border border-white/[0.07] bg-white/[0.03] text-slate-400 transition hover:text-white"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Compact Live Metrics Strip */}
            <div className="grid grid-cols-3 divide-x divide-white/[0.06] border-b border-white/[0.07] bg-[#03060C]/45 px-2 py-1.5 text-center">
              <div>
                <div className="font-mono text-[8.5px] text-slate-400 uppercase">Ingress</div>
                <div className="font-mono text-[11px] font-semibold text-[#38BDF8]">
                  {socState.metrics.globalTrafficGbps.toFixed(1)} Gbps
                </div>
              </div>
              <div>
                <div className="font-mono text-[8.5px] text-slate-400 uppercase">Risk</div>
                <div
                  className={`font-mono text-[11px] font-semibold ${
                    socState.metrics.threatRiskIndex >= 70
                      ? 'text-[#FF2A55]'
                      : socState.metrics.threatRiskIndex >= 30
                        ? 'text-[#F59E0B]'
                        : 'text-[#10B981]'
                  }`}
                >
                  {socState.metrics.threatRiskIndex}/100
                </div>
              </div>
              <div>
                <div className="font-mono text-[8.5px] text-slate-400 uppercase">Integrity</div>
                <div className="font-mono text-[11px] font-semibold text-[#10B981]">
                  {socState.metrics.systemIntegrity}%
                </div>
              </div>
            </div>

            {/* Scrollable Body */}
            <div className="soc-scroll flex-1 overflow-y-auto px-3 py-2.5">
              {leftRailTab === 'intel' && (
                <div className="space-y-3">
                  {/* 1. Live Visitor Geolocation ("LIVE ANALYST TERMINAL") + Real Browser RTT */}
                  <div
                    data-testid="analyst-terminal-card"
                    className="rounded-lg border border-[#10B981]/35 bg-[#10B981]/[0.07] p-2"
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          if (!visitorIntel) return;
                          flyToGlobeCoordinates(
                            visitorIntel.lat,
                            visitorIntel.lon,
                            11.4,
                            `Analyst Terminal (${visitorIntel.city})`,
                            40,
                          );
                        }}
                        className="inline-flex items-center gap-1.5 text-left min-w-0"
                        title="Fly 3D Globe to Your Live Analyst Terminal"
                      >
                        <span className="h-1.5 w-1.5 rounded-full bg-[#00FF87] animate-pulse shrink-0" />
                        <span className="font-mono text-[9px] font-semibold tracking-wider text-[#00FF87] uppercase truncate">
                          Live Analyst Terminal
                        </span>
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        <span className="inline-flex items-center gap-0.5 rounded bg-[#03060C]/70 px-1.5 py-px font-mono text-[8.5px] text-[#38BDF8]">
                          <Wifi className="h-2.5 w-2.5" />
                          <span>{edgeTelemetry.liveRttMs}ms</span>
                        </span>
                        {visitorIntel && (
                          <button
                            type="button"
                            data-testid="toggle-visitor-ip-mask"
                            onClick={toggleVisitorIpMasked}
                            title={visitorIpMasked ? 'Unmask Your Public IP' : 'Mask Your Public IP'}
                            className="rounded border border-white/10 bg-[#03060C]/65 p-0.5 text-slate-300 transition hover:text-white"
                          >
                            {visitorIpMasked ? (
                              <Eye className="h-2.5 w-2.5" />
                            ) : (
                              <EyeOff className="h-2.5 w-2.5" />
                            )}
                          </button>
                        )}
                      </div>
                    </div>

                    {visitorIntel ? (
                      <>
                        <div className="mt-1 text-[10.5px] font-medium text-slate-100 leading-snug">
                          Your Node: <span className="text-[#00FF87]">{visitorIntel.city}</span> ·{' '}
                          <span className="text-slate-300">{visitorIntel.isp}</span>
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center justify-between gap-1 font-mono text-[8.8px] text-slate-400">
                          <span>
                            {visitorIpMasked ? maskIpAddress(visitorIntel.ip) : visitorIntel.ip} ·{' '}
                            {visitorIntel.asn}
                          </span>
                          <span className="text-[#38BDF8]">
                            {visitorIntel.distanceToHubKm.toLocaleString()} km to{' '}
                            {GEO_HUB_MAP[visitorIntel.nearestHubId]?.shortName ?? 'IN-West'}
                          </span>
                        </div>
                      </>
                    ) : (
                      <div className="mt-1 font-mono text-[9.5px] text-slate-400">
                        Resolving passive IP telemetry &amp; nearest sovereign uplink…
                      </div>
                    )}
                  </div>

                  {/* 1b. Live Production Security Tools & Persistent Asset Watchlist */}
                  <div className="rounded-lg border border-white/[0.08] bg-[#03060C]/60 p-2">
                    <div className="mb-1.5 flex items-center justify-between">
                      <span
                        data-testid="rail-mode-badge"
                        className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[8.5px] font-semibold ${
                          operationMode === 'live-intel'
                            ? 'bg-[#10B981]/18 text-[#00FF87]'
                            : 'bg-[#F59E0B]/18 text-[#FBBF24]'
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            operationMode === 'live-intel'
                              ? 'bg-[#00FF87] animate-pulse'
                              : 'bg-[#FBBF24]'
                          }`}
                        />
                        {operationMode === 'live-intel' ? 'LIVE DATA' : 'SIMULATED DRILL'}
                      </span>

                      <button
                        type="button"
                        onClick={() =>
                          setOperationMode(
                            operationMode === 'live-intel' ? 'simulation-lab' : 'live-intel',
                          )
                        }
                        className="font-mono text-[8.5px] text-slate-400 hover:text-white"
                      >
                        Switch to {operationMode === 'live-intel' ? 'Sim Lab' : 'Live Intel'} →
                      </button>
                    </div>

                    <div className="grid grid-cols-3 gap-1">
                      <button
                        type="button"
                        onClick={() => openLiveToolsDrawer('domain-audit')}
                        className="flex flex-col items-center justify-center rounded-md border border-[#10B981]/30 bg-[#10B981]/10 px-1.5 py-1.5 font-mono text-[8.8px] font-medium text-[#00FF87] transition hover:bg-[#10B981]/20"
                      >
                        <Lock className="mb-0.5 h-3 w-3" />
                        <span>Domain Audit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openLiveToolsDrawer('log-analyzer')}
                        className="flex flex-col items-center justify-center rounded-md border border-[#38BDF8]/30 bg-[#38BDF8]/10 px-1.5 py-1.5 font-mono text-[8.8px] font-medium text-[#00E5FF] transition hover:bg-[#38BDF8]/20"
                      >
                        <FileSearch className="mb-0.5 h-3 w-3" />
                        <span>Log Analyzer</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openLiveToolsDrawer('threat-feeds')}
                        className="flex flex-col items-center justify-center rounded-md border border-[#FF7B00]/30 bg-[#FF7B00]/10 px-1.5 py-1.5 font-mono text-[8.8px] font-medium text-[#FFB74D] transition hover:bg-[#FF7B00]/20"
                      >
                        <Radar className="mb-0.5 h-3 w-3" />
                        <span>
                          {threatFeeds ? `${threatFeeds.cisaKev.length} KEV/C2` : 'Live CTI'}
                        </span>
                      </button>
                    </div>
                  </div>

                  {/* 1c. Personal Asset Watchlist (Persistent localStorage up to 6 domains) */}
                  <div
                    data-testid="personal-asset-watchlist"
                    className="rounded-lg border border-white/[0.08] bg-[#03060C]/60 p-2"
                  >
                    <div className="mb-1.5 flex items-center justify-between">
                      <span className="font-mono text-[9px] font-semibold tracking-wider text-slate-200 uppercase">
                        Monitored Assets ({watchlist.length}/6)
                      </span>
                      <span className="font-mono text-[8.5px] text-[#10B981]">LIVE WATCH</span>
                    </div>

                    <form onSubmit={handleAddWatchlist} className="mb-1.5 flex items-center gap-1">
                      <input
                        type="text"
                        data-testid="watchlist-add-input"
                        value={watchlistInput}
                        onChange={(e) => setWatchlistInput(e.target.value)}
                        placeholder="Add domain (e.g. cloudflare.com)…"
                        className="w-full rounded-md border border-white/10 bg-[#03060C]/85 px-2 py-1 font-mono text-[9.5px] text-slate-100 placeholder:text-slate-500 focus:border-[#10B981]/60 focus:outline-none"
                      />
                      <button
                        type="submit"
                        data-testid="watchlist-add-btn"
                        disabled={!watchlistInput.trim() || watchlist.length >= 6}
                        title="Add Domain to Persistent Watchlist"
                        className="inline-flex items-center justify-center rounded-md border border-[#10B981]/40 bg-[#10B981]/18 p-1 text-[#00FF87] transition hover:bg-[#10B981]/28 disabled:opacity-40 shrink-0"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </form>

                    <div className="space-y-1">
                      {watchlist.map((asset) => (
                        <div
                          key={asset.domain}
                          className="flex items-center justify-between gap-1.5 rounded-md border border-white/[0.06] bg-white/[0.02] px-2 py-1 font-mono text-[9px]"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              openLiveToolsDrawer('domain-audit');
                              void runDomainAudit(asset.domain);
                            }}
                            className="min-w-0 flex-1 text-left"
                            title="Open Full Website Security Audit"
                          >
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                                  asset.reachable === true
                                    ? 'bg-[#00FF87]'
                                    : asset.reachable === false
                                      ? 'bg-[#FF2A55]'
                                      : 'bg-slate-500'
                                }`}
                              />
                              <span className="font-medium text-slate-100 truncate">
                                {asset.domain}
                              </span>
                            </div>
                            <div className="mt-0.5 text-[8.5px] text-slate-400 truncate">
                              {asset.reachable !== null
                                ? `${asset.reachable ? 'UP' : 'DOWN'}${asset.httpStatus ? ` · HTTP ${asset.httpStatus}` : ''}${asset.latencyMs ? ` · ${asset.latencyMs}ms` : ''}`
                                : 'Click scan for live TLS & headers'}
                            </div>
                          </button>

                          <div className="flex items-center gap-1 shrink-0">
                            {asset.grade && (
                              <span
                                className={`rounded px-1 py-px text-[8.5px] font-bold ${
                                  asset.grade === 'A+' || asset.grade === 'A'
                                    ? 'bg-[#10B981]/20 text-[#00FF87]'
                                    : asset.grade === 'B'
                                      ? 'bg-[#38BDF8]/20 text-[#00E5FF]'
                                      : 'bg-[#F59E0B]/20 text-[#FBBF24]'
                                }`}
                              >
                                {asset.grade}
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => void scanWatchlistDomain(asset.domain)}
                              title="Rescan Domain Posture"
                              className="rounded p-0.5 text-slate-400 hover:text-[#00E5FF]"
                            >
                              <RefreshCw
                                className={`h-2.5 w-2.5 ${asset.scanning ? 'animate-spin text-[#00FF87]' : ''}`}
                              />
                            </button>
                            <button
                              type="button"
                              onClick={() => removeWatchlistDomain(asset.domain)}
                              title="Remove from Watchlist"
                              className="rounded p-0.5 text-slate-500 hover:text-[#FF2A55]"
                            >
                              <Trash2 className="h-2.5 w-2.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* 2. Live OSINT IP & Domain Tracer (Cloudflare DoH + Real GeoIP) */}
                  <div
                    data-testid="live-osint-tracer"
                    className="rounded-lg border border-[#818CF8]/30 bg-[#03060C]/60 p-2"
                  >
                    <div className="mb-1.5 flex items-center justify-between">
                      <span className="inline-flex items-center gap-1 font-mono text-[9px] font-semibold tracking-wider text-[#C7D2FE] uppercase">
                        <Radar className="h-3 w-3 text-[#818CF8]" />
                        <span>Live IP / Domain Trace</span>
                      </span>
                      <span className="font-mono text-[8.5px] text-slate-400">DoH + GeoIP</span>
                    </div>

                    <form onSubmit={handleTraceSubmit} className="flex items-center gap-1">
                      <div className="relative flex-1 min-w-0">
                        <Search className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-slate-500" />
                        <input
                          type="text"
                          data-testid="osint-trace-input"
                          value={traceInput}
                          onChange={(e) => setTraceInput(e.target.value)}
                          placeholder="1.1.1.1, github.com, rbi.org.in…"
                          className="w-full rounded-md border border-white/10 bg-[#03060C]/85 py-1 pl-6 pr-2 font-mono text-[10px] text-slate-100 placeholder:text-slate-500 focus:border-[#818CF8]/60 focus:outline-none"
                        />
                      </div>
                      <button
                        type="submit"
                        data-testid="osint-trace-submit"
                        disabled={osintLoading || !traceInput.trim()}
                        className="inline-flex items-center gap-1 rounded-md border border-[#818CF8]/45 bg-[#818CF8]/20 px-2 py-1 font-mono text-[9.5px] font-semibold text-[#C7D2FE] transition hover:bg-[#818CF8]/30 disabled:opacity-45 shrink-0"
                      >
                        {osintLoading ? <Loader2 className="h-3 w-3 animate-spin" /> : 'Trace'}
                      </button>
                    </form>

                    {/* 1-Click Real OSINT Sample Targets */}
                    <div className="mt-1.5 flex flex-wrap items-center gap-1">
                      {(['rbi.org.in', 'github.com', '1.1.1.1', '8.8.8.8'] as const).map((sample) => (
                        <button
                          key={sample}
                          type="button"
                          onClick={() => {
                            setTraceInput(sample);
                            void runOsintTrace(sample);
                          }}
                          className="rounded border border-white/[0.07] bg-white/[0.03] px-1.5 py-0.5 font-mono text-[8.5px] text-slate-300 transition hover:border-[#818CF8]/45 hover:text-white"
                        >
                          {sample}
                        </button>
                      ))}
                    </div>

                    {osintError && (
                      <div className="mt-1.5 rounded border border-[#F59E0B]/35 bg-[#F59E0B]/10 px-2 py-1 font-mono text-[9px] text-[#FBBF24]">
                        {osintError}
                      </div>
                    )}

                    {osintTrace && (
                      <div
                        data-testid="osint-trace-result"
                        className="mt-2 rounded-md border border-[#818CF8]/35 bg-[#818CF8]/10 p-2 font-mono text-[9px]"
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-semibold text-[#E0E7FF] truncate">
                            {osintTrace.query} → {osintTrace.resolvedIp}
                          </span>
                          <button
                            type="button"
                            onClick={clearOsintTrace}
                            title="Clear OSINT Trace"
                            className="text-slate-400 hover:text-white"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                        <div className="mt-0.5 text-slate-200 truncate">
                          <MapPin className="mr-0.5 inline h-2.5 w-2.5 text-[#00FF87]" />
                          {osintTrace.city}, {osintTrace.country} ({osintTrace.countryCode})
                        </div>
                        <div className="mt-0.5 text-slate-400 truncate">
                          {osintTrace.asn} · {osintTrace.org}
                        </div>
                        <div className="mt-1 flex items-center justify-between text-[#00FF87]">
                          <span>{osintTrace.distanceKm.toLocaleString()} km geodesic</span>
                          <span>~{osintTrace.estimatedFiberRttMs} ms fiber RTT</span>
                        </div>
                        <div className="mt-1.5 flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              if (globeMapStyle === 'tactical-dark') setGlobeMapStyle('hybrid');
                              flyToGlobeCoordinates(
                                osintTrace.lat,
                                osintTrace.lon,
                                13.2,
                                `${osintTrace.query} Street Satellite`,
                                45,
                              );
                            }}
                            className="inline-flex flex-1 items-center justify-center gap-1 rounded border border-[#10B981]/40 bg-[#10B981]/15 py-1 text-[8.8px] font-semibold text-[#00FF87] transition hover:bg-[#10B981]/25"
                          >
                            <ZoomIn className="h-2.5 w-2.5" />
                            <span>Street Sat</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setRightRailOpen(true)}
                            className="inline-flex flex-1 items-center justify-center gap-1 rounded border border-[#818CF8]/40 bg-[#818CF8]/18 py-1 text-[8.8px] font-semibold text-[#C7D2FE] transition hover:bg-[#818CF8]/28"
                          >
                            <MessageSquareShare className="h-2.5 w-2.5" />
                            <span>Copilot Intel</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* 3. 6 Protected Indian Sovereign Data Centers */}
                  <div>
                    <div className="mb-1.5 flex items-center justify-between">
                      <span className="font-mono text-[9.5px] font-semibold tracking-wider text-slate-300 uppercase">
                        Indian Sovereign Hubs ({DATA_CENTERS.length})
                      </span>
                      <span className="font-mono text-[9px] text-[#10B981]">NCIIPC · CERT-In</span>
                    </div>

                    <div className="space-y-1.5">
                      {DATA_CENTERS.map((dc) => {
                        const isUnderAttack =
                          activeScenario?.targetHubId === dc.id ||
                          activeScenario?.secondaryTargetHubId === dc.id;
                        const isSelected = selectedGeoHubId === dc.id;
                        return (
                          <div
                            key={dc.id}
                            className={`rounded-lg border p-2 transition ${
                              isUnderAttack
                                ? activeScenario?.isFalsePositive
                                  ? 'border-[#F59E0B]/45 bg-[#F59E0B]/10'
                                  : 'border-[#FF2A55]/50 bg-[#FF2A55]/10'
                                : isSelected
                                  ? 'border-[#38BDF8]/40 bg-[#38BDF8]/10'
                                  : 'border-white/[0.06] bg-white/[0.02] hover:border-white/15'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  if (viewMode !== 'global') setViewMode('global');
                                  focusGeoHub(dc.id);
                                }}
                                className="min-w-0 flex-1 text-left"
                              >
                                <div className="flex items-center gap-1.5">
                                  <span
                                    className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                                      isUnderAttack
                                        ? activeScenario?.isFalsePositive
                                          ? 'bg-[#F59E0B] animate-ping'
                                          : 'bg-[#FF2A55] animate-ping'
                                        : 'bg-[#10B981]'
                                    }`}
                                  />
                                  <span className="font-display text-[11.5px] font-semibold text-slate-100 truncate">
                                    {dc.name}
                                  </span>
                                </div>
                                {dc.sector && (
                                  <div className="mt-0.5 text-[10px] text-[#38BDF8]/90 truncate">
                                    {dc.sector}
                                  </div>
                                )}
                                <div className="mt-0.5 font-mono text-[9px] text-slate-400">
                                  {formatLat(dc.lat)} {formatLon(dc.lon)} · {dc.asn}
                                </div>
                              </button>

                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (globeMapStyle === 'tactical-dark') {
                                      setGlobeMapStyle('hybrid');
                                    }
                                    flyToGlobeCoordinates(
                                      dc.lat,
                                      dc.lon,
                                      13.2,
                                      `${dc.city} Street Satellite`,
                                      46,
                                    );
                                  }}
                                  title={`Inspect ${dc.city} Real-World Street Satellite`}
                                  className="inline-flex items-center gap-0.5 rounded-md border border-[#10B981]/30 bg-[#10B981]/12 px-1.5 py-1 font-mono text-[9px] font-medium text-[#00FF87] transition hover:bg-[#10B981]/25"
                                >
                                  <ZoomIn className="h-2.5 w-2.5" />
                                  <span>Sat</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => drillDownDataCenter(dc.id)}
                                  title={`Enter ${dc.name} 3D Internal Topology`}
                                  className="inline-flex items-center gap-0.5 rounded-md border border-[#38BDF8]/30 bg-[#38BDF8]/12 px-1.5 py-1 font-mono text-[9.5px] font-medium text-[#00E5FF] transition hover:bg-[#38BDF8]/25"
                                >
                                  <span>3D</span>
                                  <ArrowUpRight className="h-3 w-3" />
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* 12 Cross-Border Threat & Ingress Origin Cities */}
                  <div>
                    <div className="mb-1.5 flex items-center justify-between">
                      <span className="font-mono text-[9.5px] font-semibold tracking-wider text-slate-300 uppercase">
                        Cross-Border Origins ({ORIGIN_HUBS.length})
                      </span>
                      <span className="font-mono text-[9px] text-slate-400">1-Click Geo-Block</span>
                    </div>

                    <div className="space-y-1">
                      {ORIGIN_HUBS.map((hub) => {
                        const isBlocked = blockedCountries.includes(hub.countryCode);
                        const isOriginAttack =
                          activeScenario &&
                          (activeScenario.originHubId === hub.id ||
                            activeScenario.secondaryOriginHubIds.includes(hub.id));
                        return (
                          <div
                            key={hub.id}
                            className={`flex items-center justify-between gap-2 rounded-lg border px-2 py-1.5 transition ${
                              isOriginAttack
                                ? 'border-[#FF2A55]/45 bg-[#FF2A55]/10'
                                : isBlocked
                                  ? 'border-[#FF2A55]/25 bg-[#FF2A55]/5'
                                  : 'border-white/[0.05] bg-white/[0.015] hover:border-white/15'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                if (viewMode !== 'global') setViewMode('global');
                                focusGeoHub(hub.id);
                              }}
                              className="min-w-0 flex-1 text-left"
                            >
                              <div className="flex items-center gap-1.5">
                                <span className="rounded bg-white/[0.07] px-1 py-px font-mono text-[9px] text-slate-300">
                                  {hub.countryCode}
                                </span>
                                <span className="text-[11px] font-medium text-slate-200 truncate">
                                  {hub.city}
                                </span>
                                {isBlocked && (
                                  <span className="rounded bg-[#FF2A55]/20 px-1 py-px font-mono text-[8.5px] text-[#FF2A55]">
                                    BLOCKED
                                  </span>
                                )}
                              </div>
                              <div className="mt-0.5 font-mono text-[9.5px] text-slate-400">
                                {hub.ip} · {hub.asn}
                              </div>
                            </button>

                            <button
                              type="button"
                              onClick={() => toggleBlockedCountry(hub.countryCode)}
                              title={
                                isBlocked
                                  ? `Unblock ${hub.country} (${hub.countryCode})`
                                  : `Geo-Block ${hub.country} (${hub.countryCode}) at Indian Border`
                              }
                              className={`rounded border px-1.5 py-0.5 font-mono text-[9px] transition shrink-0 ${
                                isBlocked
                                  ? 'border-[#10B981]/40 bg-[#10B981]/14 text-[#10B981]'
                                  : 'border-white/10 bg-white/[0.03] text-slate-400 hover:border-[#FF2A55]/40 hover:text-[#FF2A55]'
                              }`}
                            >
                              {isBlocked ? 'Allow' : 'Block'}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {leftRailTab === 'siem' && (
                <div className="space-y-1.5">
                  <div className="mb-1 flex items-center justify-between">
                    <span className="font-mono text-[9.5px] font-semibold tracking-wider text-slate-300 uppercase">
                      Live SIEM Stream (IST)
                    </span>
                    <span className="font-mono text-[9px] text-[#38BDF8]">
                      Click → Packet Dissector
                    </span>
                  </div>

                  {socState.siemEvents.slice(0, 24).map((ev) => {
                    const sevStyle =
                      ev.severity === 'CRITICAL'
                        ? 'border-[#FF2A55]/40 bg-[#FF2A55]/10 text-[#FF2A55]'
                        : ev.severity === 'HIGH'
                          ? 'border-[#FF2A55]/30 bg-[#FF2A55]/8 text-[#FF2A55]'
                          : ev.severity === 'WARN'
                            ? 'border-[#F59E0B]/35 bg-[#F59E0B]/10 text-[#F59E0B]'
                            : 'border-white/[0.06] bg-white/[0.02] text-[#38BDF8]';

                    return (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={() => {
                          if (viewMode === 'global') {
                            focusGeoHub(ev.targetHubId || ev.sourceHubId);
                          } else {
                            selectNode(ev.targetNodeId);
                          }
                          inspectPacket(ev);
                        }}
                        className="group w-full rounded-lg border border-white/[0.06] bg-white/[0.02] p-2 text-left transition hover:border-[#38BDF8]/40 hover:bg-[#38BDF8]/[0.06]"
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span
                            className={`rounded border px-1.5 py-px font-mono text-[8.5px] font-semibold ${sevStyle}`}
                          >
                            {ev.severity} · {ev.mitreId}
                          </span>
                          <span className="font-mono text-[9px] text-slate-400">
                            {ev.timestamp}
                          </span>
                        </div>
                        <p className="mt-1 text-[10.5px] leading-snug text-slate-200 line-clamp-2">
                          {ev.message}
                        </p>
                        <div className="mt-1.5 flex items-center justify-between font-mono text-[9px] text-slate-400">
                          <span className="truncate">
                            {ev.sourceCountryCode} · {ev.sourceIp} ({ev.sourceAsn})
                          </span>
                          <span className="inline-flex items-center gap-0.5 text-[#38BDF8] opacity-80 group-hover:opacity-100 shrink-0">
                            <Binary className="h-2.5 w-2.5" />
                            <span>Hex</span>
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {leftRailTab === 'inspector' && (
                <div className="space-y-3">
                  {viewMode === 'global' && selectedHub ? (
                    <div className="rounded-lg border border-white/[0.08] bg-[#03060C]/55 p-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display text-xs font-semibold text-slate-100">
                          {selectedHub.name}
                        </span>
                        <span className="rounded bg-[#38BDF8]/15 px-1.5 py-0.5 font-mono text-[9px] text-[#00E5FF]">
                          {selectedHub.type === 'datacenter' ? 'SOVEREIGN HUB' : 'FOREIGN IX'}
                        </span>
                      </div>
                      <div className="mt-1 font-mono text-[10px] text-slate-300">
                        {selectedHub.sector ?? `${selectedHub.city}, ${selectedHub.country}`}
                      </div>

                      <div className="mt-2.5 grid grid-cols-2 gap-1.5 font-mono text-[10px]">
                        <div className="rounded border border-white/[0.06] bg-white/[0.02] p-1.5">
                          <div className="text-[8.5px] text-slate-500">COORDINATES</div>
                          <div className="mt-0.5 text-slate-200">
                            {formatLat(selectedHub.lat)} {formatLon(selectedHub.lon)}
                          </div>
                        </div>
                        <div className="rounded border border-white/[0.06] bg-white/[0.02] p-1.5">
                          <div className="text-[8.5px] text-slate-500">ASN / IP</div>
                          <div className="mt-0.5 text-[#38BDF8]">{selectedHub.asn}</div>
                        </div>
                      </div>

                      <div className="mt-2 flex items-center gap-1.5">
                        {selectedHub.type === 'datacenter' ? (
                          <button
                            type="button"
                            onClick={() => drillDownDataCenter(selectedHub.id)}
                            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#38BDF8]/40 bg-[#38BDF8]/16 px-2.5 py-1.5 text-[11px] font-medium text-[#00E5FF] transition hover:bg-[#38BDF8]/25"
                          >
                            <Radar className="h-3.5 w-3.5" />
                            <span>Enter 3D Internal Topology</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => toggleBlockedCountry(selectedHub.countryCode)}
                            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#FF2A55]/40 bg-[#FF2A55]/14 px-2.5 py-1.5 text-[11px] font-medium text-[#FF2A55] transition hover:bg-[#FF2A55]/22"
                          >
                            <Ban className="h-3.5 w-3.5" />
                            <span>
                              {blockedCountries.includes(selectedHub.countryCode)
                                ? `Unblock ${selectedHub.countryCode} Perimeter`
                                : `Geo-Block ${selectedHub.countryCode} at Indian Border`}
                            </span>
                          </button>
                        )}
                      </div>
                    </div>
                  ) : null}

                  {/* Internal 3D Node Telemetry Card */}
                  {selectedNode && (
                    <div className="rounded-lg border border-white/[0.08] bg-[#03060C]/55 p-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-display text-xs font-semibold text-slate-100 truncate">
                            {selectedNode.name}
                          </div>
                          <div className="font-mono text-[9.5px] text-slate-400">
                            {selectedNode.role}
                          </div>
                        </div>
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono text-[9px] uppercase font-semibold shrink-0 ${
                            selectedNode.status === 'critical'
                              ? 'bg-[#FF2A55]/20 text-[#FF2A55]'
                              : selectedNode.status === 'warning'
                                ? 'bg-[#F59E0B]/20 text-[#F59E0B]'
                                : selectedNode.status === 'shielded'
                                  ? 'bg-[#10B981]/20 text-[#10B981]'
                                  : 'bg-[#38BDF8]/15 text-[#00E5FF]'
                          }`}
                        >
                          {selectedNode.status}
                        </span>
                      </div>

                      <div className="mt-2.5 space-y-1.5 font-mono text-[10px]">
                        {(
                          [
                            {
                              label: 'Health',
                              val: selectedNode.health,
                              col: selectedNode.health < 65 ? 'bg-[#FF2A55]' : 'bg-[#10B981]',
                            },
                            {
                              label: 'Traffic Load',
                              val: selectedNode.trafficLoad,
                              col: 'bg-[#38BDF8]',
                            },
                            { label: 'CPU', val: selectedNode.cpu, col: 'bg-[#00E5FF]' },
                            { label: 'Memory', val: selectedNode.memory, col: 'bg-[#818CF8]' },
                          ] as const
                        ).map((m) => (
                          <div key={m.label}>
                            <div className="flex justify-between text-[9.5px] text-slate-400">
                              <span>{m.label}</span>
                              <span className="text-slate-200">{m.val}%</span>
                            </div>
                            <div className="mt-0.5 h-1 w-full overflow-hidden rounded-full bg-white/[0.07]">
                              <div
                                style={{ width: `${m.val}%` }}
                                className={`h-full rounded-full transition-all duration-300 ${m.col}`}
                              />
                            </div>
                          </div>
                        ))}
                      </div>

                      <div className="mt-2.5 grid grid-cols-2 gap-1.5 border-t border-white/[0.07] pt-2 font-mono text-[9.5px]">
                        <div>
                          <span className="text-slate-500">IP / SUBNET</span>
                          <div className="text-slate-200">{selectedNode.ip}</div>
                        </div>
                        <div>
                          <span className="text-slate-500">SOCKETS</span>
                          <div className="text-slate-200">
                            {selectedNode.activeConnections.toLocaleString()} active
                          </div>
                        </div>
                        <div className="col-span-2">
                          <span className="text-slate-500">LISTENING PORTS</span>
                          <div className="mt-0.5 flex flex-wrap gap-1">
                            {selectedNode.openPorts.map((port) => (
                              <span
                                key={port}
                                className="rounded border border-white/10 bg-white/[0.04] px-1.5 py-px text-[9px] text-[#38BDF8]"
                              >
                                TCP/{port}
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Quick Internal Node Switcher */}
                  <div>
                    <div className="mb-1.5 flex items-center justify-between">
                      <span className="font-mono text-[9.5px] font-semibold tracking-wider text-slate-300 uppercase">
                        Sovereign Mesh Zones (9)
                      </span>
                      {viewMode !== 'topology' && (
                        <button
                          type="button"
                          onClick={() => setViewMode('topology')}
                          className="font-mono text-[9px] text-[#00E5FF] hover:underline"
                        >
                          Switch to 3D →
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-1 gap-1">
                      {socState.nodes.map((node) => {
                        const active = node.id === selectedNodeId;
                        return (
                          <button
                            key={node.id}
                            type="button"
                            onClick={() => {
                              if (viewMode !== 'topology') setViewMode('topology');
                              selectNode(node.id);
                            }}
                            className={`flex items-center justify-between rounded-md border px-2 py-1 text-left transition ${
                              active
                                ? 'border-[#38BDF8]/45 bg-[#38BDF8]/12 text-white'
                                : 'border-white/[0.05] bg-white/[0.015] text-slate-300 hover:border-white/15'
                            }`}
                          >
                            <span className="inline-flex items-center gap-1.5 text-[11px] truncate">
                              <Server className="h-3 w-3 text-[#38BDF8] shrink-0" />
                              <span className="truncate">{node.shortName}</span>
                            </span>
                            <span
                              className={`font-mono text-[9.5px] ${
                                node.status === 'critical'
                                  ? 'text-[#FF2A55]'
                                  : node.status === 'shielded'
                                    ? 'text-[#10B981]'
                                    : 'text-slate-400'
                              }`}
                            >
                              {node.status === 'shielded' ? (
                                <ShieldCheck className="h-3.5 w-3.5 inline text-[#10B981]" />
                              ) : (
                                `${node.health}%`
                              )}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </motion.aside>
        )}
      </AnimatePresence>
    </>
  );
}
