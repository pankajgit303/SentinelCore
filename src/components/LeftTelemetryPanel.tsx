import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  ChevronRight,
  Cpu,
  Globe2,
  HardDrive,
  MapPin,
  Network,
  Radar,
  Server,
  Terminal,
  X,
} from 'lucide-react';
import { GEO_HUB_MAP, GEO_HUBS } from '../data/geoData';
import type { SiemEvent, SpatialViewMode, TopologyNode } from '../types/soc';

export type LeftPanelTab = 'intel' | 'siem' | 'inspector';

interface LeftTelemetryPanelProps {
  open: boolean;
  cinematicMode: boolean;
  viewMode: SpatialViewMode;
  activeTab: LeftPanelTab;
  onTabChange: (tab: LeftPanelTab) => void;
  onOpen: () => void;
  onClose: () => void;
  siemEvents: SiemEvent[];
  nodes: TopologyNode[];
  selectedNodeId: string | null;
  selectedGeoHubId: string | null;
  onSelectNode: (nodeId: string) => void;
  onFocusGeoHub: (hubId: string) => void;
  onDrillDownDataCenter: (hubId: string) => void;
}

function getSeverityBadgeClass(severity: SiemEvent['severity']): string {
  switch (severity) {
    case 'CRITICAL':
      return 'border-[#FF2A55]/45 bg-[#FF2A55]/14 text-[#FF4D72]';
    case 'HIGH':
      return 'border-[#FB7185]/40 bg-[#FB7185]/12 text-[#FB7185]';
    case 'WARN':
      return 'border-[#F59E0B]/45 bg-[#F59E0B]/14 text-[#FBBF24]';
    default:
      return 'border-[#00F0FF]/30 bg-[#00F0FF]/10 text-[#00F0FF]';
  }
}

function getNodeStatusMeta(status: TopologyNode['status']): { label: string; colorClass: string } {
  switch (status) {
    case 'critical':
      return { label: 'COMPROMISED', colorClass: 'text-[#FF3D64]' };
    case 'warning':
      return { label: 'ELEVATED', colorClass: 'text-[#FBBF24]' };
    case 'shielded':
      return { label: 'SHIELDED', colorClass: 'text-[#34D399]' };
    case 'isolated':
      return { label: 'ISOLATED', colorClass: 'text-[#38BDF8]' };
    default:
      return { label: 'HEALTHY', colorClass: 'text-[#00F0FF]' };
  }
}

const SPRING_PANEL = { type: 'spring' as const, stiffness: 320, damping: 30 };

export function LeftTelemetryPanel({
  open,
  cinematicMode,
  viewMode,
  activeTab,
  onTabChange,
  onOpen,
  onClose,
  siemEvents,
  nodes,
  selectedNodeId,
  selectedGeoHubId,
  onSelectNode,
  onFocusGeoHub,
  onDrillDownDataCenter,
}: LeftTelemetryPanelProps) {
  const inspectedNode = nodes.find((n) => n.id === selectedNodeId) ?? nodes[0];
  const nodeMeta = getNodeStatusMeta(inspectedNode.status);
  const inspectedGeoHub =
    (selectedGeoHubId ? GEO_HUB_MAP[selectedGeoHubId] : null) ?? GEO_HUBS[0];
  const dataCenters = GEO_HUBS.filter((h) => h.type === 'datacenter');

  return (
    <>
      {/* Slim Edge Re-Open Tab when Collapsed on Desktop */}
      <AnimatePresence>
        {!open && !cinematicMode && (
          <motion.button
            key="left-edge-tab"
            type="button"
            initial={{ x: -44, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: -44, opacity: 0 }}
            whileHover={{ x: 2 }}
            whileTap={{ scale: 0.96 }}
            transition={SPRING_PANEL}
            onClick={onOpen}
            aria-label="Open Live Threat Intel and SIEM Panel"
            className="hud-glass fixed top-1/2 left-3 z-20 hidden lg:flex -translate-y-1/2 flex-col items-center gap-2 rounded-xl px-2 py-3 text-slate-300 hover:border-[#00F0FF]/40 hover:text-[#00F0FF] transition-colors cursor-pointer"
          >
            <Radar className="h-3.5 w-3.5" />
            <span className="font-mono text-[10px] tracking-widest [writing-mode:vertical-rl] rotate-180">
              INTEL
            </span>
            <ChevronRight className="h-3 w-3 opacity-70" />
          </motion.button>
        )}
      </AnimatePresence>

      {/* Mobile / Narrow Tablet Scrim when Drawer is Open */}
      <AnimatePresence>
        {open && !cinematicMode && (
          <motion.div
            key="left-mobile-scrim"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            aria-hidden="true"
            className="fixed inset-0 z-20 bg-black/50 xl:hidden"
          />
        )}
      </AnimatePresence>

      {/* Collapsible Left Sidebar */}
      <AnimatePresence>
        {open && !cinematicMode && (
          <motion.aside
            key="left-panel"
            initial={{ x: -320, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: -320, opacity: 0 }}
            transition={SPRING_PANEL}
            aria-label="Live Threat Intel, SIEM Logs and Inspector"
            className="hud-glass fixed top-[58px] bottom-[118px] left-3 z-30 xl:z-20 flex w-[calc(100vw-24px)] max-w-[300px] lg:max-w-[260px] xl:max-w-[274px] 2xl:max-w-[292px] flex-col rounded-xl overflow-hidden"
          >
            {/* 3-Tab Switcher Header with Framer Motion layoutId sliding indicator */}
            <div className="flex items-center justify-between gap-1 border-b border-white/[0.08] px-2 py-2">
              <div
                className="relative flex items-center gap-0.5 rounded-lg bg-[#04070F]/75 p-0.5 border border-white/[0.06] min-w-0"
                role="tablist"
              >
                {(
                  [
                    { id: 'intel', label: 'Intel', Icon: Globe2 },
                    { id: 'siem', label: 'SIEM', Icon: Terminal },
                    { id: 'inspector', label: 'Inspect', Icon: Server },
                  ] as const
                ).map(({ id, label, Icon }) => {
                  const isActive = activeTab === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => onTabChange(id)}
                      className={`relative z-10 flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        isActive ? 'text-[#00F0FF]' : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {isActive && (
                        <motion.span
                          layoutId="left-panel-active-tab"
                          transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                          className="absolute inset-0 -z-10 rounded-md border border-[#00F0FF]/35 bg-[#00F0FF]/14"
                        />
                      )}
                      <Icon className="h-3 w-3 shrink-0" />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Hide Threat Intel panel"
                className="flex h-6.5 w-6.5 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-white/10 hover:text-slate-200 transition-colors cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* TAB 1: Real-World Geo Threat Intel Feed */}
            {activeTab === 'intel' && (
              <div className="flex flex-1 flex-col min-h-0">
                <div className="flex items-center justify-between px-3 py-1.5 text-[10px] font-mono text-slate-400 border-b border-white/[0.06]">
                  <span>Global Geo Threat Feed</span>
                  <span className="tabular-nums text-slate-500">{siemEvents.length} events</span>
                </div>

                <div
                  data-testid="geo-intel-feed"
                  className="soc-scroll flex-1 overflow-y-auto px-2 py-2 space-y-1.5"
                >
                  {siemEvents.map((ev) => (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => {
                        if (viewMode === 'global') {
                          onFocusGeoHub(ev.sourceHubId);
                        } else {
                          onSelectNode(ev.targetNodeId);
                        }
                      }}
                      className="w-full text-left rounded-lg border border-white/[0.07] bg-white/[0.025] px-2.5 py-2 hover:border-[#00F0FF]/40 hover:bg-white/[0.05] transition-colors cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-1.5 font-mono text-[9.5px]">
                        <span className="inline-flex items-center gap-1 font-semibold text-slate-200 truncate">
                          <span className="rounded bg-white/10 px-1 py-px text-[9px] text-[#00F0FF]">
                            {ev.sourceCountryCode}
                          </span>
                          <span className="truncate">{ev.sourceCity}</span>
                        </span>
                        <span className="text-slate-500 tabular-nums shrink-0">{ev.timestamp}</span>
                      </div>

                      <div className="mt-1 flex items-center justify-between gap-1 font-mono text-[9.5px]">
                        <span className="text-slate-400 truncate">
                          {ev.sourceIp} · <span className="text-slate-300">{ev.sourceAsn}</span>
                        </span>
                        <span
                          className={`rounded border px-1 py-px text-[8.5px] font-semibold shrink-0 ${getSeverityBadgeClass(
                            ev.severity,
                          )}`}
                        >
                          {ev.mitreId}
                          {ev.cvss > 0 ? ` · ${ev.cvss.toFixed(1)}` : ''}
                        </span>
                      </div>

                      <p className="mt-1 text-[10.5px] leading-snug text-slate-300 line-clamp-2">
                        {ev.message}
                      </p>

                      <div className="mt-1 flex items-center gap-1 font-mono text-[9.5px] text-[#00F0FF]/85 truncate">
                        <MapPin className="h-2.5 w-2.5 shrink-0" />
                        <span className="truncate">Target: {ev.targetHubName}</span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* TAB 2: Correlated SIEM Logs */}
            {activeTab === 'siem' && (
              <div className="flex flex-1 flex-col min-h-0">
                <div className="flex items-center justify-between px-3 py-1.5 text-[10px] font-mono text-slate-400 border-b border-white/[0.06]">
                  <span>Correlated SIEM Telemetry</span>
                  <span className="tabular-nums text-slate-500">{siemEvents.length} logs</span>
                </div>

                <div
                  data-testid="siem-log-list"
                  className="soc-scroll flex-1 overflow-y-auto px-2 py-2 space-y-1.5"
                >
                  {siemEvents.map((ev) => (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => onSelectNode(ev.targetNodeId)}
                      className="w-full text-left rounded-lg border border-white/[0.06] bg-white/[0.025] px-2.5 py-2 hover:border-[#00F0FF]/35 hover:bg-white/[0.05] transition-colors cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-1 font-mono text-[9.5px]">
                        <span
                          className={`rounded border px-1 py-px font-semibold ${getSeverityBadgeClass(
                            ev.severity,
                          )}`}
                        >
                          {ev.severity}
                        </span>
                        <span className="text-slate-400 truncate">{ev.mitreId}</span>
                        <span className="text-slate-500 tabular-nums shrink-0">{ev.timestamp}</span>
                      </div>
                      <p className="mt-1 text-[10.5px] leading-snug text-slate-200">{ev.message}</p>
                      <div className="mt-1 flex items-center justify-between font-mono text-[9.5px] text-slate-400">
                        <span className="truncate">{ev.sourceIp}</span>
                        <span className="text-[#00F0FF]/85 truncate">→ {ev.targetNodeName}</span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* TAB 3: Context-Aware Geo Hub / Internal Node Inspector */}
            {activeTab === 'inspector' && (
              <div className="soc-scroll flex-1 overflow-y-auto p-3 space-y-3">
                {viewMode === 'global' ? (
                  <>
                    {/* Protected Data Center / Geo Hub Card */}
                    <div className="rounded-lg border border-white/10 bg-white/[0.03] p-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="text-xs font-semibold text-slate-100 leading-tight">
                            {inspectedGeoHub.name}
                          </h3>
                          <p className="mt-0.5 text-[10.5px] text-slate-400">
                            {inspectedGeoHub.city}, {inspectedGeoHub.countryCode} ·{' '}
                            {inspectedGeoHub.region}
                          </p>
                        </div>
                        <span className="rounded border border-[#00F0FF]/35 bg-[#00F0FF]/10 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-[#00F0FF] shrink-0">
                          {inspectedGeoHub.type === 'datacenter' ? 'DATA CENTER' : 'ORIGIN'}
                        </span>
                      </div>

                      <div className="mt-2.5 grid grid-cols-2 gap-2 border-t border-white/[0.08] pt-2.5 font-mono text-[10px]">
                        <div>
                          <div className="text-slate-500">LAT / LON</div>
                          <div className="text-slate-200 tabular-nums">
                            {inspectedGeoHub.lat.toFixed(2)}°, {inspectedGeoHub.lon.toFixed(2)}°
                          </div>
                        </div>
                        <div>
                          <div className="text-slate-500">ASN</div>
                          <div className="text-[#00F0FF]">{inspectedGeoHub.asn}</div>
                        </div>
                        <div className="col-span-2">
                          <div className="text-slate-500">EDGE IP</div>
                          <div className="text-slate-200">{inspectedGeoHub.ip}</div>
                        </div>
                      </div>

                      {inspectedGeoHub.type === 'datacenter' && (
                        <button
                          type="button"
                          onClick={() => onDrillDownDataCenter(inspectedGeoHub.id)}
                          className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#00F0FF]/45 bg-[#00F0FF]/14 px-3 py-1.5 text-[11px] font-medium text-[#00F0FF] hover:bg-[#00F0FF]/24 transition-colors cursor-pointer"
                        >
                          <span>Inspect Internal Topology</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    {/* Protected Enterprise Data Centers Quick-Jump */}
                    <div>
                      <div className="mb-1.5 text-[10px] font-medium text-slate-400">
                        Protected Enterprise Data Centers ({dataCenters.length})
                      </div>
                      <div className="space-y-1.5">
                        {dataCenters.map((dc) => {
                          const selected = dc.id === inspectedGeoHub.id;
                          return (
                            <div
                              key={dc.id}
                              className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-[10.5px] transition-colors ${
                                selected
                                  ? 'border-[#00F0FF]/50 bg-[#00F0FF]/12 text-[#00F0FF]'
                                  : 'border-white/[0.07] bg-white/[0.025] text-slate-300'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => onFocusGeoHub(dc.id)}
                                className="flex-1 text-left truncate cursor-pointer hover:text-white"
                              >
                                <span className="font-mono text-[9.5px] text-slate-400 mr-1.5">
                                  {dc.countryCode}
                                </span>
                                {dc.name}
                              </button>
                              <button
                                type="button"
                                onClick={() => onDrillDownDataCenter(dc.id)}
                                title={`Drill down into ${dc.name} internal topology`}
                                aria-label={`Inspect ${dc.name} internal topology`}
                                className="rounded px-1.5 py-0.5 font-mono text-[9.5px] text-[#00F0FF] hover:bg-[#00F0FF]/20 cursor-pointer shrink-0"
                              >
                                3D →
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    {/* Internal Enterprise Node Inspector */}
                    <div className="rounded-lg border border-white/10 bg-white/[0.03] p-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="text-xs font-semibold text-slate-100 leading-tight">
                            {inspectedNode.name}
                          </h3>
                          <p className="mt-0.5 text-[10.5px] text-slate-400">
                            {inspectedNode.role}
                          </p>
                        </div>
                        <span
                          className={`font-mono text-[9.5px] font-semibold shrink-0 ${nodeMeta.colorClass}`}
                        >
                          {nodeMeta.label}
                        </span>
                      </div>

                      <div className="mt-2.5 grid grid-cols-2 gap-2 border-t border-white/[0.08] pt-2.5 font-mono text-[10px]">
                        <div>
                          <div className="text-slate-500">IPv4</div>
                          <div className="text-slate-200">{inspectedNode.ip}</div>
                        </div>
                        <div>
                          <div className="text-slate-500">SUBNET</div>
                          <div className="text-slate-200">{inspectedNode.subnet}</div>
                        </div>
                      </div>
                    </div>

                    {/* Utilization Bars */}
                    <div className="space-y-2 rounded-lg border border-white/[0.08] bg-white/[0.025] p-3">
                      {[
                        {
                          label: 'Health Score',
                          value: inspectedNode.health,
                          icon: Server,
                          color:
                            inspectedNode.health < 65
                              ? 'bg-[#FF2A55]'
                              : inspectedNode.health < 90
                                ? 'bg-[#F59E0B]'
                                : 'bg-[#10B981]',
                        },
                        {
                          label: 'CPU Load',
                          value: inspectedNode.cpu,
                          icon: Cpu,
                          color: inspectedNode.cpu > 80 ? 'bg-[#FF2A55]' : 'bg-[#00F0FF]',
                        },
                        {
                          label: 'Memory',
                          value: inspectedNode.memory,
                          icon: HardDrive,
                          color: inspectedNode.memory > 85 ? 'bg-[#F59E0B]' : 'bg-[#38BDF8]',
                        },
                        {
                          label: 'Traffic Load',
                          value: inspectedNode.trafficLoad,
                          icon: Network,
                          color: inspectedNode.trafficLoad > 82 ? 'bg-[#FF2A55]' : 'bg-[#00F0FF]',
                        },
                      ].map((bar) => {
                        const Icon = bar.icon;
                        return (
                          <div key={bar.label}>
                            <div className="flex items-center justify-between text-[10.5px]">
                              <span className="flex items-center gap-1.5 text-slate-300">
                                <Icon className="h-3 w-3 text-slate-400" />
                                {bar.label}
                              </span>
                              <span className="font-mono text-[10.5px] tabular-nums text-slate-200">
                                {bar.value}%
                              </span>
                            </div>
                            <div className="mt-1 h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all duration-300 ${bar.color}`}
                                style={{ width: `${Math.min(100, Math.max(0, bar.value))}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Internal Asset Selector */}
                    <div>
                      <div className="mb-1.5 text-[10px] font-medium text-slate-400">
                        Internal Assets ({nodes.length})
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {nodes.map((n) => {
                          const selected = n.id === inspectedNode.id;
                          return (
                            <button
                              key={n.id}
                              type="button"
                              onClick={() => onSelectNode(n.id)}
                              className={`truncate rounded-md border px-2 py-1 text-left text-[10px] transition-colors cursor-pointer ${
                                selected
                                  ? 'border-[#00F0FF]/55 bg-[#00F0FF]/14 text-[#00F0FF]'
                                  : n.status === 'critical'
                                    ? 'border-[#FF2A55]/45 bg-[#FF2A55]/10 text-[#FF6B88]'
                                    : n.status === 'shielded' || n.status === 'isolated'
                                      ? 'border-[#10B981]/35 bg-[#10B981]/10 text-[#34D399]'
                                      : 'border-white/[0.07] bg-white/[0.025] text-slate-300 hover:border-white/20'
                              }`}
                            >
                              {n.shortName}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}
          </motion.aside>
        )}
      </AnimatePresence>
    </>
  );
}
