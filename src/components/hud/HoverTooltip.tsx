import { formatLat, formatLon, GEO_HUB_MAP } from '../../data/geoData';
import type { HoverNodeInfo, TopologyNode } from '../../types/soc';

interface HoverTooltipProps {
  hoveredTarget: HoverNodeInfo | null;
  nodes: TopologyNode[];
  blockedCountries: string[];
}

export function HoverTooltip({ hoveredTarget, nodes, blockedCountries }: HoverTooltipProps) {
  if (!hoveredTarget) return null;

  const geoHub = hoveredTarget.kind === 'geo' ? GEO_HUB_MAP[hoveredTarget.id] ?? null : null;
  const topoNode =
    hoveredTarget.kind === 'topology'
      ? nodes.find((n) => n.id === hoveredTarget.id) ?? null
      : null;

  if (!geoHub && !topoNode) return null;

  const maxLeft = typeof window !== 'undefined' ? window.innerWidth - 262 : 1000;
  const maxTop = typeof window !== 'undefined' ? window.innerHeight - 140 : 700;
  const isBlocked = geoHub ? blockedCountries.includes(geoHub.countryCode) : false;

  return (
    <div
      role="tooltip"
      style={{
        left: Math.min(maxLeft, Math.max(14, hoveredTarget.screenX + 16)),
        top: Math.min(maxTop, Math.max(68, hoveredTarget.screenY - 20)),
      }}
      className="optical-glass tactical-brackets pointer-events-none fixed z-40 w-[248px] rounded-lg px-3 py-2"
    >
      {geoHub ? (
        <>
          <div className="flex items-center justify-between gap-2">
            <span className="font-display text-xs font-semibold text-slate-100 truncate">
              {geoHub.name}
            </span>
            <span
              className={`rounded px-1.5 py-px font-mono text-[9px] shrink-0 ${
                isBlocked
                  ? 'bg-[#FF2A55]/20 text-[#FF2A55]'
                  : geoHub.type === 'datacenter'
                    ? 'bg-[#00E5FF]/15 text-[#00E5FF]'
                    : 'bg-white/10 text-slate-300'
              }`}
            >
              {isBlocked
                ? `${geoHub.countryCode} · BLOCKED`
                : geoHub.type === 'datacenter'
                  ? 'IN · SOVEREIGN'
                  : geoHub.countryCode}
            </span>
          </div>
          {geoHub.sector && (
            <div className="mt-0.5 text-[10px] text-[#38BDF8] truncate">{geoHub.sector}</div>
          )}
          <div className="mt-0.5 font-mono text-[10px] text-slate-400">
            {formatLat(geoHub.lat)} {formatLon(geoHub.lon)} · {geoHub.asn}
          </div>
          <div className="mt-1.5 flex items-center justify-between border-t border-white/[0.08] pt-1.5 font-mono text-[10px]">
            <span className="text-slate-300">{geoHub.ip}</span>
            {geoHub.type === 'datacenter' ? (
              <span className="text-[#10B981]">Click to enter 3D →</span>
            ) : (
              <span className="text-[#38BDF8]">Inspect origin</span>
            )}
          </div>
        </>
      ) : topoNode ? (
        <>
          <div className="flex items-center justify-between gap-2">
            <span className="font-display text-xs font-semibold text-slate-100 truncate">
              {topoNode.name}
            </span>
            <span className="rounded bg-white/[0.07] px-1.5 py-px font-mono text-[9px] uppercase text-slate-300">
              {topoNode.layer}
            </span>
          </div>
          <div className="mt-0.5 font-mono text-[10px] text-slate-400">
            {topoNode.ip} · {topoNode.subnet}
          </div>
          <div className="mt-1.5 flex items-center justify-between border-t border-white/[0.08] pt-1.5 font-mono text-[10px]">
            <span className="text-slate-400">
              HLTH{' '}
              <strong
                className={
                  topoNode.health < 65
                    ? 'text-[#FF2A55]'
                    : topoNode.health < 90
                      ? 'text-[#F59E0B]'
                      : 'text-[#10B981]'
                }
              >
                {topoNode.health}%
              </strong>
            </span>
            <span className="text-slate-400">
              LOAD <strong className="text-[#38BDF8]">{topoNode.trafficLoad}%</strong>
            </span>
            <span className="text-slate-400">
              CPU <strong className="text-slate-200">{topoNode.cpu}%</strong>
            </span>
          </div>
        </>
      ) : null}
    </div>
  );
}
