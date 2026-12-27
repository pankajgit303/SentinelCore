import { AnimatePresence, motion } from 'framer-motion';
import { Cpu, HardDrive, Network, Server, Terminal, X } from 'lucide-react';
import type { SiemEvent, TopologyNode } from '../types/soc';

interface LeftTelemetryPanelProps {
  open: boolean;
  activeTab: 'siem' | 'inspector';
  onTabChange: (tab: 'siem' | 'inspector') => void;
  onClose: () => void;
  siemEvents: SiemEvent[];
  nodes: TopologyNode[];
  selectedNodeId: string | null;
  onSelectNode: (nodeId: string) => void;
}

function getSeverityColor(severity: SiemEvent['severity']): string {
  switch (severity) {
    case 'CRITICAL':
      return 'text-[#FF2A55]';
    case 'HIGH':
      return 'text-[#FB7185]';
    case 'WARN':
      return 'text-[#F59E0B]';
    default:
      return 'text-[#00F0FF]';
  }
}

function getNodeStatusMeta(status: TopologyNode['status']): { label: string; colorClass: string } {
  switch (status) {
    case 'critical':
      return { label: 'COMPROMISED', colorClass: 'text-[#FF2A55]' };
    case 'warning':
      return { label: 'ELEVATED', colorClass: 'text-[#F59E0B]' };
    case 'shielded':
      return { label: 'SHIELDED', colorClass: 'text-[#10B981]' };
    case 'isolated':
      return { label: 'ISOLATED', colorClass: 'text-[#38BDF8]' };
    default:
      return { label: 'HEALTHY', colorClass: 'text-[#00F0FF]' };
  }
}

export function LeftTelemetryPanel({
  open,
  activeTab,
  onTabChange,
  onClose,
  siemEvents,
  nodes,
  selectedNodeId,
  onSelectNode,
}: LeftTelemetryPanelProps) {
  const inspectedNode = nodes.find((n) => n.id === selectedNodeId) ?? nodes[0];
  const nodeMeta = getNodeStatusMeta(inspectedNode.status);

  return (
    <AnimatePresence>
      {open && (
        <motion.aside
          key="left-panel"
          initial={{ x: -340, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{ x: -340, opacity: 0 }}
          transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
          aria-label="SIEM Stream and Node Inspector"
          className="hud-glass fixed top-[68px] bottom-[118px] left-3 z-20 flex w-[calc(100vw-24px)] max-w-[336px] flex-col rounded-xl shadow-2xl overflow-hidden"
        >
          {/* Tab Switcher Header */}
          <div className="flex items-center justify-between border-b border-white/10 px-3 py-2.5">
            <div className="flex items-center gap-1 rounded-lg bg-[#05070E]/60 p-1" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'siem'}
                onClick={() => onTabChange('siem')}
                className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  activeTab === 'siem'
                    ? 'bg-white/12 text-slate-100'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Terminal className="h-3.5 w-3.5" />
                <span>Live SIEM Logs</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'inspector'}
                onClick={() => onTabChange('inspector')}
                className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  activeTab === 'inspector'
                    ? 'bg-white/12 text-slate-100'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Server className="h-3.5 w-3.5" />
                <span>Node Inspector</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close left panel"
              className="flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-white/10 hover:text-slate-100 transition-colors cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Tab Content */}
          {activeTab === 'siem' ? (
            <div className="flex flex-1 flex-col min-h-0">
              <div className="flex items-center justify-between border-b border-white/5 px-3.5 py-2 text-[11px] text-slate-400">
                <span>Correlated Telemetry Feed</span>
                <span className="font-mono tabular-nums text-slate-300">
                  {siemEvents.length} events
                </span>
              </div>

              <div
                data-testid="siem-log-feed"
                className="soc-scroll flex-1 overflow-y-auto divide-y divide-white/[0.06] px-3 py-1"
              >
                {siemEvents.map((ev) => (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => {
                      onSelectNode(ev.targetNodeId);
                      onTabChange('inspector');
                    }}
                    className="w-full text-left py-2.5 px-1.5 rounded-md hover:bg-white/[0.04] transition-colors cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2 font-mono text-[10px]">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className={`font-semibold ${getSeverityColor(ev.severity)}`}>
                          {ev.severity}
                        </span>
                        <span className="text-slate-500" aria-hidden="true">·</span>
                        <span className="text-slate-400 truncate">{ev.mitreId}</span>
                        {ev.cvss > 0 && (
                          <>
                            <span className="text-slate-500" aria-hidden="true">·</span>
                            <span className="tabular-nums text-slate-300">
                              CVSS {ev.cvss.toFixed(1)}
                            </span>
                          </>
                        )}
                      </div>
                      <span className="text-slate-500 tabular-nums shrink-0">{ev.timestamp}</span>
                    </div>

                    <p className="mt-1 text-[11.5px] leading-snug text-slate-200">
                      {ev.message}
                    </p>

                    <div className="mt-1 flex items-center gap-1.5 font-mono text-[10px] text-slate-400">
                      <span>{ev.sourceIp}</span>
                      <span aria-hidden="true">→</span>
                      <span className="text-[#00F0FF]/90 truncate">{ev.targetNodeName}</span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="soc-scroll flex-1 overflow-y-auto p-3.5 space-y-4">
              {/* Quick Node Selector */}
              <div>
                <label
                  htmlFor="node-selector"
                  className="block text-[11px] font-medium text-slate-400 mb-1.5"
                >
                  Select Enterprise Asset
                </label>
                <select
                  id="node-selector"
                  value={inspectedNode.id}
                  onChange={(e) => onSelectNode(e.target.value)}
                  className="w-full rounded-lg border border-white/10 bg-[#05070E]/80 px-3 py-2 text-xs text-slate-100 focus:border-[#00F0FF]/60 focus:outline-none"
                >
                  {nodes.map((n) => (
                    <option key={n.id} value={n.id} className="bg-[#0B1020]">
                      {n.name} ({n.ip})
                    </option>
                  ))}
                </select>
              </div>

              {/* Node Header Summary */}
              <div className="border-t border-white/10 pt-3.5 space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <h2 className="text-sm font-semibold text-slate-100 leading-tight">
                    {inspectedNode.name}
                  </h2>
                  <span className={`font-mono text-[11px] font-semibold shrink-0 ${nodeMeta.colorClass}`}>
                    {nodeMeta.label}
                  </span>
                </div>
                <p className="text-xs text-slate-400">{inspectedNode.role}</p>
                <div className="flex items-center gap-2 pt-1 font-mono text-[11px] text-slate-300">
                  <span>{inspectedNode.ip}</span>
                  <span className="text-slate-600">/</span>
                  <span className="text-slate-400">{inspectedNode.subnet}</span>
                </div>
              </div>

              {/* Utilization Gauges */}
              <div className="space-y-3 border-t border-white/10 pt-3.5">
                {[
                  { label: 'Node Health', value: inspectedNode.health, icon: Server, tint: inspectedNode.health < 65 ? 'bg-[#FF2A55]' : inspectedNode.health < 90 ? 'bg-[#F59E0B]' : 'bg-[#10B981]' },
                  { label: 'CPU Utilization', value: inspectedNode.cpu, icon: Cpu, tint: inspectedNode.cpu > 80 ? 'bg-[#FF2A55]' : 'bg-[#00F0FF]' },
                  { label: 'Memory Allocation', value: inspectedNode.memory, icon: HardDrive, tint: inspectedNode.memory > 82 ? 'bg-[#F59E0B]' : 'bg-[#38BDF8]' },
                  { label: 'Traffic Load', value: inspectedNode.trafficLoad, icon: Network, tint: inspectedNode.trafficLoad > 80 ? 'bg-[#FF2A55]' : 'bg-[#00F0FF]' },
                ].map((stat) => {
                  const Icon = stat.icon;
                  return (
                    <div key={stat.label} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="flex items-center gap-1.5 text-slate-300">
                          <Icon className="h-3.5 w-3.5 text-slate-400" />
                          {stat.label}
                        </span>
                        <span className="font-mono tabular-nums text-slate-100">{stat.value}%</span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${stat.tint}`}
                          style={{ width: `${stat.value}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Ports & Active Connections */}
              <div className="grid grid-cols-2 gap-3 border-t border-white/10 pt-3.5">
                <div>
                  <div className="text-[11px] text-slate-400">Open Ports</div>
                  <div className="mt-1 font-mono text-xs text-slate-200 tabular-nums">
                    {inspectedNode.openPorts.join(', ')}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-400">Active Connections</div>
                  <div className="mt-1 font-mono text-xs text-[#00F0FF] tabular-nums">
                    {inspectedNode.activeConnections.toLocaleString()} sockets
                  </div>
                </div>
              </div>
            </div>
          )}
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
