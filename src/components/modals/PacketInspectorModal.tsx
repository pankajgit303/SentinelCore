import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertOctagon,
  Binary,
  Check,
  ChevronDown,
  Copy,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  byteToPrintable,
  dissectEvent,
  type ByteRegion,
} from '../../engine/packetDissector';
import { useSocStore } from '../../store/useSocStore';

function regionCellClass(region: ByteRegion, inSelectedLayer: boolean): string {
  const ring = inSelectedLayer ? 'ring-1 ring-[#38BDF8]/55' : '';
  switch (region) {
    case 'malicious':
      return `bg-[#FF2A55]/28 text-[#FF8FA3] font-semibold ${ring}`;
    case 'benign':
      return `bg-[#10B981]/22 text-[#6EE7B7] font-semibold ${ring}`;
    case 'eth':
      return `text-slate-500 ${inSelectedLayer ? 'bg-white/[0.06]' : ''}`;
    case 'ip':
      return `text-[#38BDF8] ${inSelectedLayer ? 'bg-[#38BDF8]/12' : ''}`;
    case 'transport':
      return `text-[#818CF8] ${inSelectedLayer ? 'bg-[#818CF8]/12' : ''}`;
    default:
      return `text-slate-300 ${inSelectedLayer ? 'bg-white/[0.06]' : ''}`;
  }
}

export function PacketInspectorModal() {
  const inspectedEvent = useSocStore((s) => s.inspectedEvent);
  const siemEvents = useSocStore((s) => s.socState.siemEvents);
  const inspectPacket = useSocStore((s) => s.inspectPacket);

  const [selectedLayerId, setSelectedLayerId] = useState<string>('app');
  const [openLayers, setOpenLayers] = useState<Record<string, boolean>>({
    frame: false,
    eth: false,
    ip: true,
    transport: true,
    app: true,
  });
  const [copiedRule, setCopiedRule] = useState(false);

  const frameNumber = useMemo(() => {
    if (!inspectedEvent) return 1;
    const idx = siemEvents.findIndex((e) => e.id === inspectedEvent.id);
    return idx >= 0 ? siemEvents.length - idx : 1;
  }, [inspectedEvent, siemEvents]);

  const dissection = useMemo(
    () => (inspectedEvent ? dissectEvent(inspectedEvent, frameNumber) : null),
    [inspectedEvent, frameNumber],
  );

  const selectedRange: [number, number] = useMemo(() => {
    if (!dissection) return [0, 0];
    const layer = dissection.layers.find((l) => l.id === selectedLayerId);
    return layer ? layer.range : [0, 0];
  }, [dissection, selectedLayerId]);

  const hexRows = useMemo(() => {
    if (!dissection) return [];
    const rows: Array<{ offset: number; slice: number[] }> = [];
    for (let i = 0; i < dissection.bytes.length; i += 16) {
      rows.push({
        offset: i,
        slice: dissection.bytes.slice(i, i + 16),
      });
    }
    return rows;
  }, [dissection]);

  const handleCopyRule = () => {
    if (!dissection) return;
    void navigator.clipboard?.writeText(dissection.ruleText);
    setCopiedRule(true);
    window.setTimeout(() => setCopiedRule(false), 1500);
  };

  return (
    <AnimatePresence>
      {inspectedEvent && dissection && (
        <motion.div
          key="packet-inspector-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => inspectPacket(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 backdrop-blur-sm"
        >
          <motion.div
            data-testid="packet-inspector-modal"
            initial={{ opacity: 0, y: 14, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 14, scale: 0.97 }}
            transition={{ duration: 0.2 }}
            onClick={(e) => e.stopPropagation()}
            className="optical-glass-elevated tactical-brackets flex max-h-[88vh] w-[min(980px,96vw)] flex-col overflow-hidden rounded-2xl"
          >
            {/* Modal Header */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] px-4 py-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#38BDF8]/35 bg-[#38BDF8]/12 text-[#00E5FF] shrink-0">
                  <Binary className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="font-display text-sm font-semibold text-slate-100">
                      Deep Packet Dissector &amp; Payload Hex Inspector
                    </h2>
                    <span
                      className={`rounded border px-1.5 py-0.5 font-mono text-[9.5px] font-semibold ${
                        dissection.verdict === 'MALICIOUS'
                          ? 'border-[#FF2A55]/45 bg-[#FF2A55]/18 text-[#FF2A55]'
                          : dissection.verdict === 'SUSPICIOUS'
                            ? 'border-[#F59E0B]/45 bg-[#F59E0B]/18 text-[#F59E0B]'
                            : 'border-[#10B981]/40 bg-[#10B981]/16 text-[#10B981]'
                      }`}
                    >
                      {dissection.verdict} · {dissection.confidence}%
                    </span>
                  </div>
                  <div className="mt-0.5 font-mono text-[10px] text-slate-400 truncate">
                    Frame #{dissection.frameNumber} · {dissection.capturedAt} ·{' '}
                    {dissection.protocol} {dissection.srcIp}:{dissection.srcPort} ({dissection.asn}) →{' '}
                    {dissection.dstIp}:{dissection.dstPort} · {dissection.mitreId}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => inspectPacket(null)}
                aria-label="Close Packet Dissector"
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-slate-400 transition hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Recent Captured Frames Strip */}
            <div className="flex items-center gap-1.5 overflow-x-auto soc-scroll border-b border-white/[0.07] bg-[#03060C]/65 px-4 py-1.5">
              <span className="font-mono text-[9px] font-semibold tracking-wider text-slate-500 uppercase shrink-0">
                Captured Frames:
              </span>
              {siemEvents.slice(0, 8).map((ev) => {
                const active = ev.id === inspectedEvent.id;
                return (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => inspectPacket(ev)}
                    className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-mono text-[10px] whitespace-nowrap transition shrink-0 ${
                      active
                        ? 'border-[#38BDF8]/50 bg-[#38BDF8]/18 text-[#00E5FF]'
                        : 'border-white/[0.06] bg-white/[0.02] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        ev.severity === 'CRITICAL' || ev.severity === 'HIGH'
                          ? 'bg-[#FF2A55]'
                          : ev.severity === 'WARN'
                            ? 'bg-[#F59E0B]'
                            : 'bg-[#10B981]'
                      }`}
                    />
                    <span>
                      {ev.sourceIp} ({ev.mitreId})
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Main Split Body: Protocol Tree (Left) + Hex/ASCII Dump (Right) */}
            <div className="grid flex-1 grid-cols-1 divide-y divide-white/[0.08] overflow-hidden lg:grid-cols-12 lg:divide-x lg:divide-y-0">
              {/* Left 5 cols: L2-L7 Dissected Protocol Layers + Signature Alert */}
              <div className="soc-scroll flex flex-col gap-2.5 overflow-y-auto p-3.5 lg:col-span-5">
                {/* Signature Banner */}
                <div
                  className={`rounded-lg border p-2.5 ${
                    dissection.verdict === 'MALICIOUS'
                      ? 'border-[#FF2A55]/40 bg-[#FF2A55]/10'
                      : dissection.verdict === 'SUSPICIOUS'
                        ? 'border-[#F59E0B]/40 bg-[#F59E0B]/10'
                        : 'border-[#10B981]/35 bg-[#10B981]/10'
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    {dissection.verdict === 'MALICIOUS' ? (
                      <AlertOctagon className="h-3.5 w-3.5 text-[#FF2A55] shrink-0" />
                    ) : (
                      <ShieldCheck className="h-3.5 w-3.5 text-[#10B981] shrink-0" />
                    )}
                    <span className="font-mono text-[10.5px] font-semibold text-slate-100">
                      {dissection.signatureName}
                    </span>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1">
                    {dissection.complianceTags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded border border-[#38BDF8]/30 bg-[#38BDF8]/12 px-1.5 py-px font-mono text-[8.5px] font-semibold text-[#38BDF8]"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                  <div className="mt-1 font-mono text-[9.5px] text-slate-300">
                    CERT-In Category: {dissection.certInCategory}
                  </div>
                  {dissection.highlights.length > 0 && (
                    <ul className="mt-1.5 space-y-1 font-mono text-[9.5px] text-slate-300">
                      {dissection.highlights.map((h, idx) => (
                        <li key={idx} className="flex items-center justify-between gap-2">
                          <span className="truncate">• {h.label}</span>
                          <span className="text-slate-400 shrink-0">
                            [0x{h.start.toString(16).padStart(2, '0')}–0x
                            {h.end.toString(16).padStart(2, '0')}]
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {/* Protocol Layer Accordion */}
                <div className="space-y-1.5">
                  {dissection.layers.map((layer) => {
                    const expanded = openLayers[layer.id] ?? false;
                    const selected = selectedLayerId === layer.id;
                    return (
                      <div
                        key={layer.id}
                        className={`rounded-lg border transition ${
                          selected
                            ? 'border-[#38BDF8]/45 bg-[#38BDF8]/[0.07]'
                            : 'border-white/[0.07] bg-white/[0.02]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedLayerId(layer.id);
                            setOpenLayers((prev) => ({ ...prev, [layer.id]: !expanded }));
                          }}
                          className="flex w-full items-center justify-between gap-2 px-2.5 py-1.5 text-left"
                        >
                          <div className="min-w-0">
                            <div className="font-display text-[11.5px] font-semibold text-slate-100">
                              {layer.name}
                            </div>
                            <div className="font-mono text-[9.5px] text-slate-400 truncate">
                              {layer.summary}
                            </div>
                          </div>
                          <ChevronDown
                            className={`h-3.5 w-3.5 text-slate-400 transition-transform shrink-0 ${
                              expanded ? 'rotate-180' : ''
                            }`}
                          />
                        </button>

                        {expanded && (
                          <div className="space-y-1 border-t border-white/[0.06] px-2.5 py-2 font-mono text-[10px]">
                            {layer.fields.map((f) => (
                              <div
                                key={f.key}
                                className="flex items-start justify-between gap-2"
                              >
                                <span className="text-slate-500 shrink-0">{f.key}:</span>
                                <span
                                  className={`text-right break-all ${
                                    f.flag === 'malicious'
                                      ? 'font-semibold text-[#FF2A55]'
                                      : f.flag === 'warn'
                                        ? 'text-[#F59E0B]'
                                        : f.flag === 'ok'
                                          ? 'text-[#10B981]'
                                          : 'text-slate-200'
                                  }`}
                                >
                                  {f.value}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Suricata / Snort Detection Rule */}
                <div className="rounded-lg border border-white/[0.08] bg-[#03060C]/75 p-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[9px] font-semibold tracking-wider text-slate-400 uppercase">
                      Matched Suricata Rule
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyRule}
                      className="inline-flex items-center gap-1 rounded border border-white/10 bg-white/[0.04] px-1.5 py-0.5 font-mono text-[9px] text-slate-300 transition hover:text-white"
                    >
                      {copiedRule ? (
                        <>
                          <Check className="h-2.5 w-2.5 text-[#10B981]" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-2.5 w-2.5" />
                          <span>Copy Rule</span>
                        </>
                      )}
                    </button>
                  </div>
                  <pre className="mt-1.5 whitespace-pre-wrap break-all font-mono text-[9.5px] leading-relaxed text-[#38BDF8]/90">
                    {dissection.ruleText}
                  </pre>
                </div>
              </div>

              {/* Right 7 cols: Wireshark Hex + ASCII Payload Dump */}
              <div className="soc-scroll flex flex-col overflow-y-auto bg-[#03060C]/65 p-3.5 lg:col-span-7">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-[9.5px] font-semibold tracking-wider text-slate-400 uppercase">
                    Raw Wire Hex &amp; ASCII ({dissection.bytes.length} bytes)
                  </span>
                  <div className="flex flex-wrap items-center gap-2 font-mono text-[9px]">
                    <span className="text-slate-500">■ L2 Eth</span>
                    <span className="text-[#38BDF8]">■ L3 IPv4</span>
                    <span className="text-[#818CF8]">■ L4 {dissection.protocol}</span>
                    <span className="text-slate-300">■ Payload</span>
                    <span className="text-[#FF2A55]">■ Signature Match</span>
                  </div>
                </div>

                <div className="overflow-x-auto rounded-lg border border-white/[0.07] bg-[#02040A] p-2.5 font-mono text-[10.5px] leading-relaxed">
                  {hexRows.map((row) => (
                    <div key={row.offset} className="flex items-center gap-3 whitespace-nowrap">
                      {/* Offset */}
                      <span className="w-10 text-slate-600 select-none">
                        {row.offset.toString(16).padStart(4, '0')}
                      </span>

                      {/* 16 Hex Bytes */}
                      <div className="grid grid-cols-16 gap-x-1">
                        {Array.from({ length: 16 }).map((_, colIdx) => {
                          const byteIndex = row.offset + colIdx;
                          const b = row.slice[colIdx];
                          if (b === undefined) {
                            return (
                              <span key={colIdx} className="inline-block w-5 text-center">
                                &nbsp;&nbsp;
                              </span>
                            );
                          }
                          const reg = dissection.regions[byteIndex];
                          const inLayer =
                            byteIndex >= selectedRange[0] && byteIndex < selectedRange[1];
                          return (
                            <span
                              key={colIdx}
                              className={`inline-block w-5 rounded px-0.5 text-center ${regionCellClass(
                                reg,
                                inLayer,
                              )}`}
                            >
                              {b.toString(16).padStart(2, '0')}
                            </span>
                          );
                        })}
                      </div>

                      {/* Printable ASCII Column */}
                      <div className="border-l border-white/[0.07] pl-2.5 tracking-widest">
                        {row.slice.map((b, colIdx) => {
                          const byteIndex = row.offset + colIdx;
                          const reg = dissection.regions[byteIndex];
                          return (
                            <span
                              key={colIdx}
                              className={
                                reg === 'malicious'
                                  ? 'bg-[#FF2A55]/30 font-bold text-[#FF8FA3]'
                                  : reg === 'benign'
                                    ? 'bg-[#10B981]/25 text-[#6EE7B7]'
                                    : 'text-slate-400'
                              }
                            >
                              {byteToPrintable(b)}
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
