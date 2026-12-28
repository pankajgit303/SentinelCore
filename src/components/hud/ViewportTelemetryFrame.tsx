import { formatLat, formatLon } from '../../data/geoData';
import { useSocStore } from '../../store/useSocStore';
import type { CameraTelemetry, SpatialViewMode } from '../../types/soc';

interface ViewportTelemetryFrameProps {
  telemetry: CameraTelemetry;
  viewMode: SpatialViewMode;
  cinematicMode: boolean;
}

const HORIZONTAL_TICKS = [-150, -120, -90, -60, -30, 0, 30, 60, 90, 120, 150];
const VERTICAL_TICKS = [60, 30, 0, -30, -60];

export function ViewportTelemetryFrame({
  telemetry,
  viewMode,
  cinematicMode,
}: ViewportTelemetryFrameProps) {
  const edgeTelemetry = useSocStore((s) => s.edgeTelemetry);

  return (
    <div
      className="pointer-events-none fixed inset-0 z-10 overflow-hidden select-none"
      aria-hidden="true"
    >
      {/* Top micro-longitude ticks */}
      <div className="absolute top-0 inset-x-16 hidden md:flex items-start justify-between opacity-35">
        {HORIZONTAL_TICKS.map((deg) => (
          <div key={`top-${deg}`} className="flex flex-col items-center">
            <span className="h-1.5 w-px bg-[#38BDF8]/50" />
            <span className="mt-0.5 font-mono text-[8px] tracking-wider text-slate-500">
              {deg === 0 ? '00°' : `${Math.abs(deg)}°${deg > 0 ? 'E' : 'W'}`}
            </span>
          </div>
        ))}
      </div>

      {/* Left micro-latitude ticks */}
      <div className="absolute left-0.5 top-28 bottom-28 hidden md:flex flex-col items-start justify-between opacity-35">
        {VERTICAL_TICKS.map((deg) => (
          <div key={`left-${deg}`} className="flex items-center gap-1">
            <span className="h-px w-1.5 bg-[#38BDF8]/50" />
            <span className="font-mono text-[8px] text-slate-500">
              {deg === 0 ? 'EQ' : `${Math.abs(deg)}°${deg > 0 ? 'N' : 'S'}`}
            </span>
          </div>
        ))}
      </div>

      {/* Right micro-latitude ticks */}
      <div className="absolute right-0.5 top-28 bottom-28 hidden md:flex flex-col items-end justify-between opacity-35">
        {VERTICAL_TICKS.map((deg) => (
          <div key={`right-${deg}`} className="flex items-center gap-1">
            <span className="font-mono text-[8px] text-slate-500">
              {deg === 0 ? '00°' : `${Math.abs(deg)}°`}
            </span>
            <span className="h-px w-1.5 bg-[#38BDF8]/50" />
          </div>
        ))}
      </div>

      {/* Live Camera Coordinate & Frame-Rate Micro-Readout (bottom corners, clear of footer & dock) */}
      {!cinematicMode && (
        <>
          <div className="absolute bottom-2.5 left-3.5 hidden lg:flex items-center gap-2.5 font-mono text-[9.5px] tracking-wider text-slate-500">
            <span className="inline-flex items-center gap-1 text-[#38BDF8]/80">
              <span className="h-1 w-1 rounded-full bg-[#00E5FF]" />
              {viewMode === 'global' ? 'WGS-84 ORBIT' : 'MESH GRID'}
            </span>
            <span>
              {formatLat(telemetry.lat)} · {formatLon(telemetry.lon)}
            </span>
            <span className="text-slate-600">|</span>
            <span>
              {viewMode === 'global'
                ? `ALT ${telemetry.altitudeKm.toLocaleString()} KM`
                : `RNG ${telemetry.altitudeKm} M`}
            </span>
          </div>

          <div className="absolute bottom-2.5 right-3.5 hidden lg:flex items-center gap-2 font-mono text-[9.5px] tracking-wider text-slate-500">
            <span data-testid="live-edge-rtt" className="text-[#38BDF8]/85">
              RTT {edgeTelemetry.liveRttMs}MS · {edgeTelemetry.effectiveType}
              {edgeTelemetry.downlinkMbps ? ` (${edgeTelemetry.downlinkMbps}Mbps)` : ''}
            </span>
            <span className="text-slate-600">|</span>
            <span>{viewMode === 'global' ? '3D GLOBE' : 'WEBGL2 · ACES'}</span>
            <span className="text-slate-600">|</span>
            <span className="text-[#10B981]/90">{telemetry.fps} FPS</span>
          </div>
        </>
      )}
    </div>
  );
}
