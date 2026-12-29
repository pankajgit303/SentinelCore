import { AnimatePresence, motion } from 'framer-motion';
import {
  Binary,
  Download,
  Eye,
  FileSearch,
  Flame,
  Globe2,
  Grid3X3,
  Layers,
  Lock,
  Network,
  Radar,
  Radio,
  RotateCcw,
  Search,
  Server,
  SlidersHorizontal,
  Zap,
  ZoomIn,
} from 'lucide-react';
import { useEffect, useMemo, useState, type ComponentType, type KeyboardEvent } from 'react';
import { DATA_CENTERS } from '../../data/geoData';
import { PLAYBOOK_ACTIONS, SCENARIO_LIST } from '../../data/topology';
import { isIpLiteral, sanitizeOsintTarget } from '../../services/realGeoIntel';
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
  const setGlobeMapStyle = useSocStore((s) => s.setGlobeMapStyle);
  const flyToGlobeCoordinates = useSocStore((s) => s.flyToGlobeCoordinates);
  const runOsintTrace = useSocStore((s) => s.runOsintTrace);
  const setOperationMode = useSocStore((s) => s.setOperationMode);
  const openLiveToolsDrawer = useSocStore((s) => s.openLiveToolsDrawer);
  const runDomainAudit = useSocStore((s) => s.runDomainAudit);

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
        id: 'mode-live-intel',
        group: 'Operational Mode',
        label: 'Switch to LIVE INTEL Mode (Real CISA KEV, Feodo C2, Domain Audit & Log Analyzer)',
        hint: 'LIVE DATA',
        keywords: 'live intel real world cti cisa feodo domain audit log analyzer',
        Icon: Radio,
        accentClass: 'text-[#00FF87]',
        run: () => setOperationMode('live-intel'),
      },
      {
        id: 'mode-sim-lab',
        group: 'Operational Mode',
        label: 'Switch to SIMULATION LAB Mode (Critical Infrastructure Cyber Drills)',
        hint: 'SIMULATED DRILL',
        keywords: 'simulation lab drills simulated attack training',
        Icon: Flame,
        accentClass: 'text-[#F59E0B]',
        run: () => setOperationMode('simulation-lab'),
      },
      {
        id: 'open-domain-auditor',
        group: 'Real-World Security Suite',
        label: 'Open Live Website & Domain Security Posture Auditor (TLS + OWASP + SPF/DMARC)',
        hint: 'LIVE DATA',
        keywords: 'domain website security audit headers hsts csp tls ssl spf dmarc grade',
        Icon: Lock,
        accentClass: 'text-[#00FF87]',
        run: () => openLiveToolsDrawer('domain-audit'),
      },
      {
        id: 'open-log-analyzer',
        group: 'Real-World Security Suite',
        label: 'Open Client-Side SIEM Web Log Analyzer (Nginx / Apache / JSON)',
        hint: '100% LOCAL',
        keywords: 'siem log analyzer nginx apache json sqli xss brute force traversal',
        Icon: FileSearch,
        accentClass: 'text-[#00E5FF]',
        run: () => openLiveToolsDrawer('log-analyzer'),
      },
      {
        id: 'open-cti-feeds',
        group: 'Real-World Security Suite',
        label: 'Open Live Global Threat Feeds (CISA KEV + abuse.ch Feodo Botnet C2)',
        hint: 'CTI',
        keywords: 'cisa kev cve feodo botnet c2 threat intelligence feeds',
        Icon: Radar,
        accentClass: 'text-[#FFB74D]',
        run: () => openLiveToolsDrawer('threat-feeds'),
      },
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
        id: 'style-satellite',
        group: '3D Satellite Globe Layers',
        label: 'Switch Globe Layer: Real Satellite (Esri World Imagery)',
        hint: 'SAT',
        keywords: 'satellite esri imagery globe map style layer',
        Icon: Layers,
        run: () => {
          setViewMode('global');
          setGlobeMapStyle('satellite');
        },
      },
      {
        id: 'style-hybrid',
        group: '3D Satellite Globe Layers',
        label: 'Switch Globe Layer: Hybrid (Satellite + Roads + Borders)',
        hint: 'HYB',
        keywords: 'hybrid roads labels satellite globe map style layer',
        Icon: Layers,
        run: () => {
          setViewMode('global');
          setGlobeMapStyle('hybrid');
        },
      },
      {
        id: 'style-dark',
        group: '3D Satellite Globe Layers',
        label: 'Switch Globe Layer: Tactical Dark (CARTO Dark Matter)',
        hint: 'DARK',
        keywords: 'tactical dark carto globe map style layer',
        Icon: Layers,
        run: () => {
          setViewMode('global');
          setGlobeMapStyle('tactical-dark');
        },
      },
      {
        id: 'osint-rbi',
        group: 'Live OSINT IP / Domain Tracer',
        label: 'Live OSINT Trace: rbi.org.in (Reserve Bank Sovereign Core)',
        hint: 'DoH + GeoIP',
        keywords: 'trace osint ip domain rbi.org.in dns',
        Icon: Radar,
        accentClass: 'text-[#818CF8]',
        run: () => void runOsintTrace('rbi.org.in'),
      },
      {
        id: 'osint-github',
        group: 'Live OSINT IP / Domain Tracer',
        label: 'Live OSINT Trace: github.com (Global Edge Infrastructure)',
        hint: 'DoH + GeoIP',
        keywords: 'trace osint ip domain github.com dns',
        Icon: Radar,
        accentClass: 'text-[#818CF8]',
        run: () => void runOsintTrace('github.com'),
      },
      {
        id: 'osint-cf',
        group: 'Live OSINT IP / Domain Tracer',
        label: 'Live OSINT Trace: 1.1.1.1 (Cloudflare Anycast DNS)',
        hint: 'DoH + GeoIP',
        keywords: 'trace osint ip domain 1.1.1.1 cloudflare dns',
        Icon: Radar,
        accentClass: 'text-[#818CF8]',
        run: () => void runOsintTrace('1.1.1.1'),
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
        id: `street-${dc.id}`,
        group: 'Global Data Centers',
        label: `Zoom to ${dc.city} Real-World Street Satellite`,
        hint: 'ZOOM 13',
        keywords: `street satellite zoom ${dc.name} ${dc.city}`,
        Icon: ZoomIn,
        accentClass: 'text-[#00FF87]',
        run: () =>
          flyToGlobeCoordinates(dc.lat, dc.lon, 13.2, `${dc.city} Street Satellite`, 46),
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
    flyToGlobeCoordinates,
    focusGeoHub,
    openLatestPacketInspector,
    openLiveToolsDrawer,
    restoreBaseline,
    runOsintTrace,
    selectGlobeCameraPreset,
    setAdminOpen,
    setGlobeMapStyle,
    setMitreOpen,
    setOperationMode,
    setViewMode,
    toggleCinematicMode,
    triggerScenario,
    updatePolicy,
  ]);

  const filtered = useMemo(() => {
    const raw = query.trim();
    const q = raw.toLowerCase();
    if (!q) return items;

    const stripped = sanitizeOsintTarget(raw.replace(/^(trace|audit|scan)\s+/i, ''));
    const isPublicDomain = /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(stripped) && !isIpLiteral(stripped);
    const looksLikeDomainOrIp = isIpLiteral(stripped) || isPublicDomain;

    const dynamicItems: CommandItem[] = [];
    if (isPublicDomain) {
      dynamicItems.push({
        id: `dynamic-audit-${stripped}`,
        group: 'Real-World Security Suite',
        label: `Audit Website Security Posture "${stripped}" (TLS + OWASP Headers + SPF/DMARC)`,
        hint: 'SCAN',
        keywords: stripped,
        Icon: Lock,
        accentClass: 'text-[#00FF87]',
        run: () => {
          openLiveToolsDrawer('domain-audit');
          void runDomainAudit(stripped);
        },
      });
    }
    if (looksLikeDomainOrIp) {
      dynamicItems.push({
        id: `dynamic-osint-${stripped}`,
        group: 'Live OSINT IP / Domain Tracer',
        label: `Live OSINT Trace "${stripped}" (Cloudflare DoH + GeoIP + 3D Fly-To)`,
        hint: 'TRACE',
        keywords: stripped,
        Icon: Radar,
        accentClass: 'text-[#00E5FF]',
        run: () => void runOsintTrace(stripped),
      });
    }

    const matched = items.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.group.toLowerCase().includes(q) ||
        item.keywords.toLowerCase().includes(q) ||
        item.hint.toLowerCase().includes(q),
    );

    return [...dynamicItems, ...matched];
  }, [items, openLiveToolsDrawer, query, runDomainAudit, runOsintTrace]);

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
                placeholder="Trace any IP/domain (e.g. github.com, 1.1.1.1), fly to city satellite, or trigger simulation…"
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
