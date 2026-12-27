import { AnimatePresence, motion } from 'framer-motion';
import { Check, ChevronRight } from 'lucide-react';
import type { TelemetryMetrics, ThreatLevel } from '../types/soc';

interface KillChainBarProps {
  cinematicMode: boolean;
  killChainStep: number; // 0 = idle, 1..4 = active phases, 5 = contained
  threatLevel: ThreatLevel;
  metrics: TelemetryMetrics;
}

const KILL_CHAIN_PHASES = [
  { step: 1, label: '1. Recon' },
  { step: 2, label: '2. Initial Access' },
  { step: 3, label: '3. Execution & Lateral' },
  { step: 4, label: '4. Exfiltration' },
  { step: 5, label: '5. Contained' },
] as const;

function MiniSparkline({
  values,
  color,
  minOverride,
  maxOverride,
}: {
  values: number[];
  color: string;
  minOverride?: number;
  maxOverride?: number;
}) {
  if (values.length < 2) return null;
  const w = 52;
  const h = 18;
  const min = minOverride ?? Math.min(...values) * 0.92;
  const max = maxOverride ?? Math.max(...values) * 1.06;
  const span = Math.max(0.01, max - min);

  const pts = values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * w;
      const y = h - 2 - ((v - min) / span) * (h - 4);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      className="h-[18px] w-[52px] shrink-0 overflow-visible"
      aria-hidden="true"
    >
      <polyline
        fill="none"
        stroke={color}
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={pts}
      />
    </svg>
  );
}

export function KillChainBar({
  cinematicMode,
  killChainStep,
  threatLevel,
  metrics,
}: KillChainBarProps) {
  const isContained = killChainStep === 5;
  const isElevated = threatLevel === 'ELEVATED';
  const isCritical = threatLevel === 'CRITICAL BREACH';

  const riskColor =
    metrics.threatRiskIndex >= 65
      ? '#FF3D64'
      : metrics.threatRiskIndex >= 30
        ? '#FBBF24'
        : '#34D399';

  return (
    <AnimatePresence>
      {!cinematicMode && (
        <motion.div
          key="kill-chain-telemetry"
          initial={{ y: -14, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -18, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 320, damping: 30 }}
          className="pointer-events-none fixed top-[54px] left-1/2 z-20 hidden lg:flex -translate-x-1/2 flex-col items-center gap-1.5"
        >
          {/* Row 1: Cyber Kill-Chain Progression Stepper */}
          <div
            data-testid="kill-chain-bar"
            data-step={killChainStep}
            aria-label="Cyber Kill-Chain Progression"
            className="hud-glass pointer-events-auto flex items-center gap-1 rounded-xl px-2.5 py-1 shadow-lg"
          >
            {KILL_CHAIN_PHASES.map((phase, idx) => {
              const isPhaseContained = isContained;
              const isReached = !isContained && killChainStep >= phase.step && phase.step < 5;
              const isCurrent = !isContained && killChainStep === phase.step;

              let chipClass = 'border-white/[0.06] bg-white/[0.02] text-slate-500';
              if (isPhaseContained) {
                chipClass =
                  phase.step === 5
                    ? 'border-[#10B981]/60 bg-[#10B981]/20 text-[#34D399] shadow-[0_0_12px_rgba(16,185,129,0.25)]'
                    : 'border-[#10B981]/30 bg-[#10B981]/10 text-[#34D399]/85';
              } else if (isReached) {
                if (isElevated) {
                  chipClass =
                    'border-[#F59E0B]/55 bg-[#F59E0B]/18 text-[#FBBF24] shadow-[0_0_10px_rgba(245,158,11,0.2)]';
                } else if (isCritical) {
                  chipClass = isCurrent
                    ? 'border-[#FF2A55]/70 bg-[#FF2A55]/22 text-[#FF6B88] shadow-[0_0_12px_rgba(255,42,85,0.28)]'
                    : 'border-[#FF2A55]/40 bg-[#FF2A55]/12 text-[#FB7185]';
                }
              }

              return (
                <div key={phase.step} className="flex items-center gap-1">
                  <span
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[10px] font-medium whitespace-nowrap transition-colors ${chipClass}`}
                  >
                    {isPhaseContained && phase.step === 5 && <Check className="h-2.5 w-2.5" />}
                    {phase.label}
                  </span>
                  {idx < KILL_CHAIN_PHASES.length - 1 && (
                    <ChevronRight className="h-3 w-3 text-slate-600 shrink-0" />
                  )}
                </div>
              );
            })}
          </div>

          {/* Row 2: Live Telemetry Sparklines & KPI Strip */}
          <div
            data-testid="telemetry-sparklines-bar"
            className="hud-glass pointer-events-auto flex items-center gap-3.5 rounded-xl px-3.5 py-1.5 shadow-lg"
          >
            {/* Global Traffic (Gbps) */}
            <div className="flex items-center gap-2">
              <div className="flex flex-col leading-tight">
                <span className="text-[9.5px] font-medium text-slate-400 whitespace-nowrap">
                  Global Traffic
                </span>
                <span
                  data-testid="metric-traffic-gbps"
                  className="font-mono text-[12px] font-semibold tabular-nums text-[#00F0FF]"
                >
                  {metrics.globalTrafficGbps.toFixed(1)} Gbps
                </span>
              </div>
              <MiniSparkline
                values={metrics.sparklines.trafficGbps}
                color={isCritical ? '#FF3D64' : '#00F0FF'}
              />
            </div>

            <span className="h-5 w-px bg-white/10" aria-hidden="true" />

            {/* Threat Risk Index (0-100) */}
            <div className="flex items-center gap-2">
              <div className="flex flex-col leading-tight">
                <span className="text-[9.5px] font-medium text-slate-400 whitespace-nowrap">
                  Risk Index
                </span>
                <span
                  data-testid="metric-risk-index"
                  className="font-mono text-[12px] font-semibold tabular-nums"
                  style={{ color: riskColor }}
                >
                  {metrics.threatRiskIndex}
                  <span className="text-[9.5px] text-slate-500">/100</span>
                </span>
              </div>
              <MiniSparkline
                values={metrics.sparklines.riskIndex}
                color={riskColor}
                minOverride={0}
                maxOverride={100}
              />
            </div>

            <span className="h-5 w-px bg-white/10" aria-hidden="true" />

            {/* Blocked Attacks / min */}
            <div className="flex items-center gap-2">
              <div className="flex flex-col leading-tight">
                <span className="text-[9.5px] font-medium text-slate-400 whitespace-nowrap">
                  Blocked / min
                </span>
                <span
                  data-testid="metric-blocked-min"
                  className="font-mono text-[12px] font-semibold tabular-nums text-[#34D399]"
                >
                  {metrics.blockedPerMin.toLocaleString()}
                </span>
              </div>
              <MiniSparkline values={metrics.sparklines.blockedPerMin} color="#34D399" />
            </div>

            <span className="h-5 w-px bg-white/10" aria-hidden="true" />

            {/* Mean Time to Detect */}
            <div className="flex items-center gap-2">
              <div className="flex flex-col leading-tight">
                <span className="text-[9.5px] font-medium text-slate-400 whitespace-nowrap">
                  MTTD
                </span>
                <span
                  data-testid="metric-mttd"
                  className="font-mono text-[12px] font-semibold tabular-nums text-slate-100"
                >
                  {metrics.mttdSeconds.toFixed(1)}s
                </span>
              </div>
              <MiniSparkline
                values={metrics.sparklines.mttdSeconds}
                color="#94A3B8"
                minOverride={0.4}
                maxOverride={4.0}
              />
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
