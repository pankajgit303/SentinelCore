import { AnimatePresence, motion } from 'framer-motion';
import {
  Binary,
  Download,
  Eye,
  Flame,
  Globe2,
  Grid3X3,
  Network,
  RotateCcw,
  Search,
  Server,
  SlidersHorizontal,
  Zap,
} from 'lucide-react';
import { useEffect, useMemo, useState, type ComponentType, type KeyboardEvent } from 'react';
import { DATA_CENTERS } from '../../data/geoData';
import { PLAYBOOK_ACTIONS, SCENARIO_LIST } from '../../data/topology';
import { useSocStore } from '../../store/useSocStore';

interface CommandItem {
  id: string;
  group: string;
  label: string;
  hint: string;
  keywords: string;
  Icon: ComponentType<{ className?: string }>;
  accentClass?: string;
  run: () => void;
}

export function CommandPaletteModal() {
  const open = useSocStore((s) => s.commandPaletteOpen);
  const activeScenarioId = useSocStore((s) => s.socState.activeScenarioId);
  const setCommandPaletteOpen = useSocStore((s) => s.setCommandPaletteOpen);
  const setViewMode = useSocStore((s) => s.setViewMode);
  const focusGeoHub = useSocStore((s) => s.focusGeoHub);
  const drillDownDataCenter = useSocStore((s) => s.drillDownDataCenter);
  const triggerScenario = useSocStore((s) => s.triggerScenario);
  const executePlaybook = useSocStore((s) => s.executePlaybook);
  const restoreBaseline = useSocStore((s) => s.restoreBaseline);
  const setMitreOpen = useSocStore((s) => s.setMitreOpen);
  const setAdminOpen = useSocStore((s) => s.setAdminOpen);
  const openLatestPacketInspector = useSocStore((s) => s.openLatestPacketInspector);
  const toggleCinematicMode = useSocStore((s) => s.toggleCinematicMode);
  const exportReport = useSocStore((s) => s.exportReport);
  const dataLocalizationLock = useSocStore((s) => s.adminPolicy.dataLocalizationLock);
  const updatePolicy = useSocStore((s) => s.updatePolicy);
  const selectGlobeCameraPreset = useSocStore((s) => s.selectGlobeCameraPreset);

  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
    }
  }, [open]);

  const items: CommandItem[] = useMemo(() => {
    const list: CommandItem[] = [
      {
        id: 'view-india',
        group: 'Sovereign Views',
        label: 'Center 3D Camera on India Sovereign Focus (21.5°N, 79.0°E)',
        hint: 'IN',
        keywords: 'india focus sovereign earth map center',
        Icon: Globe2,
        run: () => {
          setViewMode('global');
          selectGlobeCameraPreset('india-focus');
        },
      },
      {
        id: 'toggle-dpdp-lock',
        group: 'India Sovereign Governance',
        label: `${dataLocalizationLock ? 'Disable' : 'Enable'} Data Localization Lock (DPDP Act 2023 / RBI)`,
        hint: 'DPDP',
        keywords: 'data localization lock india sovereign dpdp rbi exfiltration',
        Icon: SlidersHorizontal,
        accentClass: 'text-[#F59E0B]',
        run: () => updatePolicy({ dataLocalizationLock: !dataLocalizationLock }),
      },
      {
        id: 'view-topology',
        group: 'Spatial Views',
        label: 'Switch to Internal 3D Enterprise Topology',
        hint: 'G',
        keywords: 'internal topology network nodes core',
        Icon: Network,
        run: () => setViewMode('topology'),
      },
      {
        id: 'open-mitre',
        group: 'SOC Tools',
        label: 'Open MITRE ATT&CK Coverage Matrix',
        hint: 'M',
        keywords: 'mitre attack tactics techniques matrix',
        Icon: Grid3X3,
        run: () => setMitreOpen(true),
      },
      {
        id: 'open-packets',
        group: 'SOC Tools',
        label: 'Open Deep Packet Dissector & Hex Inspector',
        hint: 'P',
        keywords: 'wireshark packet hex payload dissector tcp',
        Icon: Binary,
        run: () => openLatestPacketInspector(),
      },
      {
        id: 'open-policy',
        group: 'SOC Tools',
        label: 'Open SecOps Admin Policy & Geo-IP Blocklist',
        hint: 'S',
        keywords: 'admin policy autopilot lockdown geo block',
        Icon: SlidersHorizontal,
        run: () => setAdminOpen(true),
      },
      {
        id: 'toggle-cinematic',
        group: 'SOC Tools',
        label: 'Toggle Cinematic Clean Viewport',
        hint: 'C',
        keywords: 'cinematic fullscreen hide hud',
        Icon: Eye,
        run: () => toggleCinematicMode(),
      },
      {
        id: 'restore-baseline',
        group: 'SOC Tools',
        label: 'Restore Nominal Zero-Trust Baseline',
        hint: 'R',
        keywords: 'reset clear restore baseline nominal',
        Icon: RotateCcw,
        run: () => restoreBaseline(),
      },
    ];

    // 6 Global Data Centers
    DATA_CENTERS.forEach((dc) => {
      list.push({
        id: `focus-${dc.id}`,
        group: 'Global Data Centers',
        label: `Fly to ${dc.name}`,
        hint: `${dc.countryCode} · ${dc.asn}`,
        keywords: `${dc.name} ${dc.city} ${dc.country} ${dc.asn} datacenter`,
        Icon: Globe2,
        run: () => {
          setViewMode('global');
          focusGeoHub(dc.id);
        },
      });
      list.push({
        id: `drill-${dc.id}`,
        group: 'Global Data Centers',
        label: `Drill into ${dc.shortName} Internal 3D Topology`,
        hint: dc.city,
        keywords: `drill topology ${dc.name} ${dc.city}`,
        Icon: Server,
        run: () => drillDownDataCenter(dc.id),
      });
    });

    // Threat Simulations
    SCENARIO_LIST.forEach((sc) => {
      list.push({
        id: `sim-${sc.id}`,
        group: 'Threat Simulations',
        label: `Simulate: ${sc.name}`,
        hint: `${sc.mitreId} · CVSS ${sc.cvss.toFixed(1)}`,
        keywords: `simulate attack ${sc.name} ${sc.mitreId} ${sc.sourceCity} ${sc.sourceAsn}`,
        Icon: Flame,
        accentClass: sc.isFalsePositive ? 'text-[#F59E0B]' : 'text-[#FF2A55]',
        run: () => triggerScenario(sc.id),
      });
    });

    // Active SOAR Playbooks
    if (activeScenarioId) {
      PLAYBOOK_ACTIONS.forEach((pb) => {
        list.push({
          id: `pb-${pb.id}`,
          group: 'Active Containment Playbooks',
          label: `Execute Playbook: ${pb.label}`,
          hint: 'SOAR',
          keywords: `playbook mitigate contain ${pb.label}`,
          Icon: Zap,
          accentClass: 'text-[#10B981]',
          run: () => executePlaybook(pb.id),
        });
      });
    }

    list.push(
      {
        id: 'export-md',
        group: 'CERT-In Mandatory Reporting',
        label: 'Export CERT-In 6h Regulatory Incident Report (.MD)',
        hint: 'CERT-In',
        keywords: 'export download cert-in report markdown md rbi dpdp',
        Icon: Download,
        run: () => exportReport('md'),
      },
      {
        id: 'export-json',
        group: 'CERT-In Mandatory Reporting',
        label: 'Export CERT-In 6h Regulatory Incident Report (.JSON)',
        hint: 'JSON',
        keywords: 'export download cert-in report json telemetry',
        Icon: Download,
        run: () => exportReport('json'),
      },
    );

    return list;
  }, [
    activeScenarioId,
    dataLocalizationLock,
    drillDownDataCenter,
    executePlaybook,
    exportReport,
    focusGeoHub,
    openLatestPacketInspector,
    restoreBaseline,
    selectGlobeCameraPreset,
    setAdminOpen,
    setMitreOpen,
    setViewMode,
    toggleCinematicMode,
    triggerScenario,
    updatePolicy,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.group.toLowerCase().includes(q) ||
        item.keywords.toLowerCase().includes(q) ||
        item.hint.toLowerCase().includes(q),
    );
  }, [items, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  const executeItem = (item: CommandItem | undefined) => {
    if (!item) return;
    setCommandPaletteOpen(false);
    item.run();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((i) => (filtered.length ? (i + 1) % filtered.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((i) =>
        filtered.length ? (i - 1 + filtered.length) % filtered.length : 0,
      );
    } else if (e.key === 'Enter') {
      e.preventDefault();
      executeItem(filtered[activeIndex]);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="cmd-palette-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => setCommandPaletteOpen(false)}
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 px-3 pt-[11vh] backdrop-blur-sm"
        >
          <motion.div
            data-testid="command-palette-modal"
            initial={{ opacity: 0, y: -12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.98 }}
            transition={{ duration: 0.16 }}
            onClick={(e) => e.stopPropagation()}
            className="optical-glass-elevated tactical-brackets flex max-h-[70vh] w-[min(580px,95vw)] flex-col overflow-hidden rounded-2xl"
          >
            {/* Search Input */}
            <div className="flex items-center gap-2.5 border-b border-white/[0.08] px-4 py-3">
              <Search className="h-4 w-4 text-[#38BDF8] shrink-0" />
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Jump to Data Center, trigger simulation, open MITRE or export report…"
                className="w-full bg-transparent text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none"
              />
              <kbd className="rounded border border-white/10 bg-white/[0.05] px-1.5 py-0.5 font-mono text-[9.5px] text-slate-400 shrink-0">
                ESC
              </kbd>
            </div>

            {/* Filtered Command List */}
            <div className="soc-scroll flex-1 overflow-y-auto p-2">
              {filtered.length === 0 ? (
                <div className="py-8 text-center font-mono text-xs text-slate-500">
                  No matching tactical commands for &ldquo;{query}&rdquo;
                </div>
              ) : (
                <div className="space-y-0.5">
                  {filtered.map((item, idx) => {
                    const Icon = item.Icon;
                    const active = idx === activeIndex;
                    const showGroupHeader =
                      idx === 0 || filtered[idx - 1].group !== item.group;
                    return (
                      <div key={item.id}>
                        {showGroupHeader && (
                          <div className="px-2.5 pb-1 pt-2 font-mono text-[9px] font-semibold tracking-wider text-slate-500 uppercase">
                            {item.group}
                          </div>
                        )}
                        <button
                          type="button"
                          onMouseEnter={() => setActiveIndex(idx)}
                          onClick={() => executeItem(item)}
                          className={`flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left transition ${
                            active
                              ? 'bg-[#38BDF8]/16 text-white'
                              : 'text-slate-300 hover:bg-white/[0.04]'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <Icon
                              className={`h-3.5 w-3.5 shrink-0 ${
                                item.accentClass ?? 'text-[#38BDF8]'
                              }`}
                            />
                            <span className="text-xs font-medium truncate">{item.label}</span>
                          </div>
                          <span className="rounded border border-white/[0.08] bg-white/[0.03] px-1.5 py-0.5 font-mono text-[9.5px] text-slate-400 shrink-0">
                            {item.hint}
                          </span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
