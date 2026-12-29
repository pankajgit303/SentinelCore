import { ArcLayer, ScatterplotLayer } from '@deck.gl/layers';
import { MapboxOverlay } from '@deck.gl/mapbox';
import type {
  Feature,
  FeatureCollection,
  Geometry,
  LineString,
  MultiLineString,
} from 'geojson';
import {
  Cable,
  Compass,
  Globe2,
  Layers,
  MapPin,
  Network,
  Radar,
  SunMoon,
  WifiOff,
  X,
  ZoomIn,
} from 'lucide-react';
import * as maplibregl from 'maplibre-gl';
import type { GeoJSONSource, StyleSpecification } from 'maplibre-gl';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import 'maplibre-gl/dist/maplibre-gl.css';

maplibregl.setWorkerUrl(maplibreWorkerUrl);
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { feature, mesh } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import countriesTopo from 'world-atlas/countries-50m.json';
import {
  BASELINE_GEO_ARCS,
  DATA_CENTERS,
  formatLat,
  formatLon,
  GEO_HUB_MAP,
  GEO_HUBS,
  INDIA_CENTER_LAT,
  INDIA_CENTER_LON,
} from '../data/geoData';
import { ATTACK_SCENARIOS } from '../data/topology';
import {
  buildGreatCircleSegments,
  buildSolarTerminatorGeoJson,
  buildSubseaCablesGeoJson,
  maskIpAddress,
  type OsintTraceResult,
  type VisitorGeoIntel,
} from '../services/realGeoIntel';
import { useSocStore, type GlobeCoordinateTarget } from '../store/useSocStore';
import type {
  AdminPolicySettings,
  CameraTelemetry,
  GlobeCameraPresetId,
  GlobeMapStyle,
  HoverNodeInfo,
  SocState,
} from '../types/soc';

interface CountriesTopology extends Topology {
  objects: {
    countries: GeometryCollection;
    land: GeometryCollection;
  };
}

export interface RealWorldGlobeProps {
  socState: SocState;
  adminPolicy: AdminPolicySettings;
  selectedGeoHubId: string | null;
  highlightedHubId?: string | null;
  focusGeoHubId: string | null;
  focusGeoNonce: number;
  globeCameraPreset: GlobeCameraPresetId;
  globeCameraNonce: number;
  globeMapStyle: GlobeMapStyle;
  globeCoordTarget: GlobeCoordinateTarget | null;
  visitorIntel: VisitorGeoIntel | null;
  visitorIpMasked: boolean;
  osintTrace: OsintTraceResult | null;
  cinematicMode: boolean;
  leftRailOpen: boolean;
  onSelectGeoHub: (hubId: string, drillDown: boolean) => void;
  onHoverNode: (info: HoverNodeInfo | null) => void;
  onTelemetry?: (telemetry: CameraTelemetry) => void;
}

interface DeckArcDatum {
  id: string;
  source: [number, number];
  target: [number, number];
  sourceColor: [number, number, number, number];
  targetColor: [number, number, number, number];
  width: number;
  height: number;
}

interface CableHoverCard {
  name: string;
  capacityTbps: string;
  landingStations: string;
  routeSummary: string;
  x: number;
  y: number;
}

const PRESET_VIEWS: Record<
  GlobeCameraPresetId,
  { lat: number; lon: number; zoom: number; pitch: number; bearing: number }
> = {
  'india-focus': { lat: INDIA_CENTER_LAT, lon: INDIA_CENTER_LON, zoom: 3.45, pitch: 25, bearing: 0 },
  'global-orbit': { lat: 20.5, lon: 68.0, zoom: 1.75, pitch: 14, bearing: 0 },
  'west-bfsi': { lat: 19.076, lon: 72.8777, zoom: 6.1, pitch: 38, bearing: -8 },
  'north-gov': { lat: 28.6139, lon: 77.209, zoom: 6.1, pitch: 38, bearing: 6 },
  'south-cloud': { lat: 13.45, lon: 78.75, zoom: 5.75, pitch: 38, bearing: 4 },
  'focus-threat': { lat: INDIA_CENTER_LAT, lon: INDIA_CENTER_LON, zoom: 4.3, pitch: 32, bearing: 0 },
};

// Cached offline Natural Earth 1:50m GeoJSON so tile latency or offline networks never blank the globe
let cachedOfflineGeo: {
  land: FeatureCollection<Geometry>;
  borders: Feature<MultiLineString>;
  india: FeatureCollection<Geometry>;
} | null = null;

function getOfflineWorldGeo() {
  if (cachedOfflineGeo) return cachedOfflineGeo;
  const topo = countriesTopo as unknown as CountriesTopology;
  const land = feature(topo, topo.objects.land) as unknown as FeatureCollection<Geometry>;
  const countries = feature(topo, topo.objects.countries) as unknown as FeatureCollection<Geometry>;
  const india: FeatureCollection<Geometry> = {
    type: 'FeatureCollection',
    features: countries.features.filter((f) => String(f.id) === '356'),
  };
  const borderMesh = mesh(
    topo,
    topo.objects.countries,
    (a, b) => a !== b,
  ) as unknown as MultiLineString;
  cachedOfflineGeo = {
    land,
    borders: { type: 'Feature', properties: {}, geometry: borderMesh },
    india,
  };
  return cachedOfflineGeo;
}

function zoomToApproximateAltitudeKm(zoom: number): number {
  // zoom 3.45 -> ~8,410 km (matches orbital telemetry), zoom 13 -> ~11 km, zoom 16 -> ~1.4 km
  return Math.max(1, Math.round(91800 / Math.pow(2, zoom)));
}

function buildGlobeStyleSpec(
  mode: GlobeMapStyle,
  showSubseaCables: boolean,
  showSolarTerminator: boolean,
  initialGeodesics: FeatureCollection<LineString>,
  initialPulses: FeatureCollection<LineString>,
): StyleSpecification {
  const offline = getOfflineWorldGeo();
  const subsea = buildSubseaCablesGeoJson();
  const solar = buildSolarTerminatorGeoJson(new Date());

  const sources: StyleSpecification['sources'] = {
    'offline-land': { type: 'geojson', data: offline.land },
    'offline-borders': { type: 'geojson', data: offline.borders },
    'offline-india': { type: 'geojson', data: offline.india },
    'solar-terminator': { type: 'geojson', data: solar },
    'subsea-cables': { type: 'geojson', data: subsea },
    'geodesic-arcs': { type: 'geojson', data: initialGeodesics },
    'arc-pulses': { type: 'geojson', data: initialPulses },
  };

  const layers: StyleSpecification['layers'] = [
    {
      id: 'ocean-void-bg',
      type: 'background',
      paint: {
        'background-color': mode === 'tactical-dark' ? '#040914' : '#051329',
      },
    },
    {
      id: 'offline-land-substrate',
      type: 'fill',
      source: 'offline-land',
      paint: {
        'fill-color': mode === 'tactical-dark' ? '#091426' : '#0D233E',
        'fill-opacity': 0.95,
      },
    },
  ];

  if (mode === 'satellite' || mode === 'hybrid') {
    sources['esri-world-imagery'] = {
      type: 'raster',
      tiles: [
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      ],
      tileSize: 256,
      maxzoom: 18,
      attribution: 'Esri World Imagery',
    };

    layers.push({
      id: 'esri-satellite-raster',
      type: 'raster',
      source: 'esri-world-imagery',
      paint: {
        // Cinematic color grading: vibrant oceans, lush green terrain & snow-capped Himalayas without washing out HUD
        'raster-brightness-max': mode === 'hybrid' ? 0.85 : 0.82,
        'raster-brightness-min': 0.03,
        'raster-contrast': mode === 'hybrid' ? 0.16 : 0.14,
        'raster-saturation': mode === 'hybrid' ? 0.2 : 0.18,
        'raster-fade-duration': 180,
      },
    });

    if (mode === 'hybrid') {
      sources['esri-transportation'] = {
        type: 'raster',
        tiles: [
          'https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}',
        ],
        tileSize: 256,
        maxzoom: 18,
      };
      layers.push({
        id: 'esri-roads-overlay',
        type: 'raster',
        source: 'esri-transportation',
        minzoom: 4,
        paint: {
          'raster-opacity': 0.76,
          'raster-fade-duration': 150,
        },
      });
    }

    sources['esri-places-labels'] = {
      type: 'raster',
      tiles: [
        'https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
      ],
      tileSize: 256,
      maxzoom: 18,
    };
    layers.push({
      id: 'esri-labels-overlay',
      type: 'raster',
      source: 'esri-places-labels',
      paint: {
        'raster-opacity': mode === 'hybrid' ? 0.94 : 0.72,
        'raster-fade-duration': 150,
      },
    });
  } else {
    sources['esri-dark-gray-base'] = {
      type: 'raster',
      tiles: [
        'https://services.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
      ],
      tileSize: 256,
      maxzoom: 16,
      attribution: 'Esri Dark Gray Canvas',
    };
    sources['esri-dark-gray-ref'] = {
      type: 'raster',
      tiles: [
        'https://services.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}',
      ],
      tileSize: 256,
      maxzoom: 16,
    };
    layers.push(
      {
        id: 'tactical-dark-base-raster',
        type: 'raster',
        source: 'esri-dark-gray-base',
        paint: {
          'raster-brightness-max': 0.86,
          'raster-contrast': 0.22,
          'raster-fade-duration': 180,
        },
      },
      {
        id: 'tactical-dark-ref-raster',
        type: 'raster',
        source: 'esri-dark-gray-ref',
        paint: {
          'raster-opacity': 0.78,
          'raster-fade-duration': 150,
        },
      },
    );
  }

  // Real-Time Solar Day/Night Terminator Overlay
  layers.push(
    {
      id: 'solar-terminator-shadow',
      type: 'fill',
      source: 'solar-terminator',
      layout: { visibility: showSolarTerminator ? 'visible' : 'none' },
      paint: {
        'fill-color': '#020613',
        'fill-opacity': mode === 'tactical-dark' ? 0.28 : 0.36,
      },
    },
    {
      id: 'solar-terminator-twilight',
      type: 'line',
      source: 'solar-terminator',
      layout: { visibility: showSolarTerminator ? 'visible' : 'none' },
      paint: {
        'line-color': '#38BDF8',
        'line-opacity': 0.22,
        'line-width': 2.0,
        'line-blur': 2.5,
      },
    },
  );

  // Subtle translucent dark-cyan tactical boundaries & India Sovereign Perimeter
  layers.push(
    {
      id: 'tactical-country-borders',
      type: 'line',
      source: 'offline-borders',
      paint: {
        'line-color': '#38BDF8',
        'line-opacity': mode === 'hybrid' ? 0.44 : mode === 'satellite' ? 0.3 : 0.24,
        'line-width': ['interpolate', ['linear'], ['zoom'], 1.5, 0.7, 6, 1.25, 12, 0.6],
      },
    },
    {
      id: 'india-sovereign-halo',
      type: 'line',
      source: 'offline-india',
      paint: {
        'line-color': '#00E5FF',
        'line-opacity': ['interpolate', ['linear'], ['zoom'], 1.5, 0.55, 6.5, 0.48, 11, 0.14],
        'line-width': ['interpolate', ['linear'], ['zoom'], 1.5, 4.5, 6, 6.5, 11, 2.5],
        'line-blur': 3.5,
      },
    },
    {
      id: 'india-sovereign-border',
      type: 'line',
      source: 'offline-india',
      paint: {
        'line-color': '#7CF7FF',
        'line-opacity': ['interpolate', ['linear'], ['zoom'], 1.5, 0.92, 7, 0.85, 12, 0.28],
        'line-width': ['interpolate', ['linear'], ['zoom'], 1.5, 1.5, 6, 2.1, 12, 1.0],
      },
    },
  );

  // Real-World Subsea Fiber Cable Corridors (Mumbai & Chennai CLS)
  layers.push(
    {
      id: 'subsea-cables-glow',
      type: 'line',
      source: 'subsea-cables',
      layout: {
        visibility: showSubseaCables ? 'visible' : 'none',
        'line-cap': 'round',
        'line-join': 'round',
      },
      paint: {
        'line-color': ['get', 'color'],
        'line-opacity': 0.38,
        'line-width': ['interpolate', ['linear'], ['zoom'], 1.5, 4.5, 6, 7.0],
        'line-blur': 2.8,
      },
    },
    {
      id: 'subsea-cables-line',
      type: 'line',
      source: 'subsea-cables',
      layout: {
        visibility: showSubseaCables ? 'visible' : 'none',
        'line-cap': 'round',
        'line-join': 'round',
      },
      paint: {
        'line-color': ['get', 'color'],
        'line-opacity': 0.92,
        'line-width': ['interpolate', ['linear'], ['zoom'], 1.5, 1.85, 6, 2.7],
        'line-dasharray': [2.4, 1.6],
      },
    },
  );

  // Geodesic Attack Arcs, Sovereign Mesh, Visitor Uplink & OSINT Trace Arcs
  layers.push(
    {
      id: 'geodesic-arcs-glow',
      type: 'line',
      source: 'geodesic-arcs',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': ['get', 'color'],
        'line-opacity': ['get', 'glowOpacity'],
        'line-width': ['get', 'glowWidth'],
        'line-blur': 3,
      },
    },
    {
      id: 'geodesic-arcs-core',
      type: 'line',
      source: 'geodesic-arcs',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': ['get', 'color'],
        'line-opacity': ['get', 'coreOpacity'],
        'line-width': ['get', 'coreWidth'],
      },
    },
    {
      id: 'arc-pulses-glow',
      type: 'line',
      source: 'arc-pulses',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': ['get', 'color'],
        'line-opacity': 0.52,
        'line-width': 6.5,
        'line-blur': 3.2,
      },
    },
    {
      id: 'arc-pulses-core',
      type: 'line',
      source: 'arc-pulses',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': '#F0FDFF',
        'line-opacity': 0.95,
        'line-width': 2.3,
      },
    },
  );

  return {
    version: 8,
    projection: { type: 'globe' },
    sky: {
      'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 5, 1, 7, 0],
    },
    sources,
    layers,
  };
}

interface ActiveGeodesicTrack {
  id: string;
  points: Array<[number, number]>;
  color: string;
  speed: number;
  phase: number;
}

export function RealWorldGlobe({
  socState,
  adminPolicy,
  selectedGeoHubId,
  highlightedHubId = null,
  focusGeoHubId,
  focusGeoNonce,
  globeCameraPreset,
  globeCameraNonce,
  globeMapStyle,
  globeCoordTarget,
  visitorIntel,
  visitorIpMasked,
  osintTrace,
  cinematicMode,
  leftRailOpen,
  onSelectGeoHub,
  onHoverNode,
  onTelemetry,
}: RealWorldGlobeProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const deckOverlayRef = useRef<MapboxOverlay | null>(null);
  const markersRef = useRef<Map<string, { marker: maplibregl.Marker; root: HTMLDivElement }>>(
    new Map(),
  );
  const extraMarkersRef = useRef<maplibregl.Marker[]>([]);
  const activeTracksRef = useRef<ActiveGeodesicTrack[]>([]);

  const setGlobeMapStyle = useSocStore((s) => s.setGlobeMapStyle);
  const updatePolicy = useSocStore((s) => s.updatePolicy);
  const drillDownDataCenter = useSocStore((s) => s.drillDownDataCenter);
  const flyToGlobeCoordinates = useSocStore((s) => s.flyToGlobeCoordinates);
  const operationMode = useSocStore((s) => s.operationMode);
  const threatFeeds = useSocStore((s) => s.threatFeeds);
  const domainAudit = useSocStore((s) => s.domainAudit);
  const logReport = useSocStore((s) => s.logReport);
  const openLiveToolsDrawer = useSocStore((s) => s.openLiveToolsDrawer);

  const [popupHubId, setPopupHubId] = useState<string | null>(null);
  const [popupPos, setPopupPos] = useState<{ x: number; y: number } | null>(null);
  const [cableHover, setCableHover] = useState<CableHoverCard | null>(null);
  const [tileOfflineFallback, setTileOfflineFallback] = useState(false);

  const onTelemetryRef = useRef(onTelemetry);
  const onSelectGeoHubRef = useRef(onSelectGeoHub);
  const onHoverNodeRef = useRef(onHoverNode);
  const adminPolicyRef = useRef(adminPolicy);
  const popupHubIdRef = useRef(popupHubId);

  onTelemetryRef.current = onTelemetry;
  onSelectGeoHubRef.current = onSelectGeoHub;
  onHoverNodeRef.current = onHoverNode;
  adminPolicyRef.current = adminPolicy;
  popupHubIdRef.current = popupHubId;

  const activeScenario = socState.activeScenarioId
    ? ATTACK_SCENARIOS[socState.activeScenarioId]
    : null;

  // Build combined Geodesic GeoJSON lines, animated pulse tracks, and @deck.gl 3D elevated arcs
  const arcBundle = useMemo(() => {
    const features: Array<Feature<LineString>> = [];
    const pulseTracks: ActiveGeodesicTrack[] = [];
    const deckArcs: DeckArcDatum[] = [];
    const blockedSet = new Set(adminPolicy.blockedCountries);

    // 1. Indian Sovereign Domestic Optical mTLS Backbone Mesh
    BASELINE_GEO_ARCS.forEach((arc, idx) => {
      const src = GEO_HUB_MAP[arc.sourceHubId];
      const dst = GEO_HUB_MAP[arc.targetHubId];
      if (!src || !dst) return;

      const segs = buildGreatCircleSegments(src.lon, src.lat, dst.lon, dst.lat, 32);
      segs.forEach((coords) => {
        features.push({
          type: 'Feature',
          properties: {
            color: '#00E5FF',
            glowOpacity: 0.18,
            glowWidth: 3.5,
            coreOpacity: 0.55,
            coreWidth: 1.25,
          },
          geometry: { type: 'LineString', coordinates: coords },
        });
        if (idx % 2 === 0) {
          pulseTracks.push({
            id: `mesh-${arc.id}`,
            points: coords,
            color: '#00F0FF',
            speed: 0.34,
            phase: (idx * 0.23) % 1,
          });
        }
      });

      deckArcs.push({
        id: `deck-mesh-${arc.id}`,
        source: [src.lon, src.lat],
        target: [dst.lon, dst.lat],
        sourceColor: [0, 229, 255, 130],
        targetColor: [16, 185, 129, 150],
        width: 1.6,
        height: 0.24,
      });
    });

    // 2. Live Visitor "LIVE ANALYST TERMINAL" -> Nearest Indian Sovereign Hub encrypted uplink
    if (visitorIntel) {
      const nearestHub = GEO_HUB_MAP[visitorIntel.nearestHubId] ?? DATA_CENTERS[0];
      if (visitorIntel.distanceToHubKm > 15) {
        const segs = buildGreatCircleSegments(
          visitorIntel.lon,
          visitorIntel.lat,
          nearestHub.lon,
          nearestHub.lat,
          44,
        );
        segs.forEach((coords) => {
          features.push({
            type: 'Feature',
            properties: {
              color: '#00FF87',
              glowOpacity: 0.26,
              glowWidth: 4.5,
              coreOpacity: 0.85,
              coreWidth: 1.7,
            },
            geometry: { type: 'LineString', coordinates: coords },
          });
          pulseTracks.push({
            id: 'visitor-uplink-pulse',
            points: coords,
            color: '#00FF87',
            speed: 0.42,
            phase: 0.15,
          });
        });

        deckArcs.push({
          id: 'deck-visitor-uplink',
          source: [visitorIntel.lon, visitorIntel.lat],
          target: [nearestHub.lon, nearestHub.lat],
          sourceColor: [0, 255, 135, 220],
          targetColor: [0, 240, 255, 220],
          width: 2.3,
          height: 0.34,
        });
      }
    }

    // 3. Live OSINT IP / Domain Trace Geodesic Arc
    if (osintTrace) {
      const segs = buildGreatCircleSegments(
        osintTrace.originLon,
        osintTrace.originLat,
        osintTrace.lon,
        osintTrace.lat,
        60,
      );
      segs.forEach((coords, si) => {
        features.push({
          type: 'Feature',
          properties: {
            color: '#818CF8',
            glowOpacity: 0.38,
            glowWidth: 6.0,
            coreOpacity: 0.94,
            coreWidth: 2.2,
          },
          geometry: { type: 'LineString', coordinates: coords },
        });
        pulseTracks.push({
          id: `osint-pulse-${si}`,
          points: coords,
          color: '#00F0FF',
          speed: 0.52,
          phase: 0.0,
        });
      });

      deckArcs.push({
        id: 'deck-osint-trace',
        source: [osintTrace.originLon, osintTrace.originLat],
        target: [osintTrace.lon, osintTrace.lat],
        sourceColor: [0, 240, 255, 235],
        targetColor: [129, 140, 248, 245],
        width: 3.1,
        height: 0.45,
      });
    }

    // 3b. Live Audited Website Server Geodesic Inspection Arc (LIVE INTEL Mode)
    if (operationMode === 'live-intel' && domainAudit?.serverGeo) {
      const originLat = visitorIntel ? visitorIntel.lat : DATA_CENTERS[0].lat;
      const originLon = visitorIntel ? visitorIntel.lon : DATA_CENTERS[0].lon;
      const sg = domainAudit.serverGeo;
      const segs = buildGreatCircleSegments(originLon, originLat, sg.lon, sg.lat, 52);
      segs.forEach((coords, si) => {
        features.push({
          type: 'Feature',
          properties: {
            color: '#10B981',
            glowOpacity: 0.34,
            glowWidth: 5.5,
            coreOpacity: 0.92,
            coreWidth: 2.0,
          },
          geometry: { type: 'LineString', coordinates: coords },
        });
        pulseTracks.push({
          id: `audit-pulse-${si}`,
          points: coords,
          color: '#00FF87',
          speed: 0.46,
          phase: 0.2,
        });
      });

      deckArcs.push({
        id: 'deck-domain-audit',
        source: [originLon, originLat],
        target: [sg.lon, sg.lat],
        sourceColor: [16, 185, 129, 230],
        targetColor: [0, 229, 255, 240],
        width: 2.8,
        height: 0.4,
      });
    }

    // 3c. Real Client-Side SIEM Log Attacker Arcs -> User Server / Analyst Terminal (LIVE INTEL Mode)
    if (operationMode === 'live-intel' && logReport && logReport.suspiciousIps.length > 0) {
      const targetLat = visitorIntel ? visitorIntel.lat : DATA_CENTERS[0].lat;
      const targetLon = visitorIntel ? visitorIntel.lon : DATA_CENTERS[0].lon;

      logReport.suspiciousIps.forEach((suspect, idx) => {
        if (!suspect.geo) return;
        const segs = buildGreatCircleSegments(
          suspect.geo.lon,
          suspect.geo.lat,
          targetLon,
          targetLat,
          56,
        );
        const col = idx === 0 ? '#FF1E56' : '#FF7B00';
        segs.forEach((coords, si) => {
          features.push({
            type: 'Feature',
            properties: {
              color: col,
              glowOpacity: 0.42,
              glowWidth: 6.5,
              coreOpacity: 0.94,
              coreWidth: 2.3,
            },
            geometry: { type: 'LineString', coordinates: coords },
          });
          pulseTracks.push({
            id: `log-atk-${suspect.ip}-${si}`,
            points: coords,
            color: col,
            speed: 0.64,
            phase: (idx * 0.24) % 1,
          });
        });

        deckArcs.push({
          id: `deck-log-atk-${suspect.ip}`,
          source: [suspect.geo.lon, suspect.geo.lat],
          target: [targetLon, targetLat],
          sourceColor: idx === 0 ? [255, 30, 86, 240] : [255, 123, 0, 235],
          targetColor: [255, 42, 85, 250],
          width: 3.2,
          height: 0.44 + idx * 0.05,
        });
      });
    }

    // 4. Active Threat Simulation Strike Arcs (or Mitigated Emerald Shield Pulse)
    if (activeScenario) {
      const primaryTarget = GEO_HUB_MAP[activeScenario.targetHubId] ?? DATA_CENTERS[0];
      const secondaryTarget = activeScenario.secondaryTargetHubId
        ? GEO_HUB_MAP[activeScenario.secondaryTargetHubId]
        : undefined;
      const originIds = [activeScenario.originHubId, ...activeScenario.secondaryOriginHubIds];

      originIds.forEach((originId, idx) => {
        const extHub = GEO_HUB_MAP[originId];
        if (!extHub) return;
        const indianHub = idx === 1 && secondaryTarget ? secondaryTarget : primaryTarget;
        const isOutbound = Boolean(activeScenario.isOutboundExfiltration);
        const startHub = isOutbound ? indianHub : extHub;
        const endHub = isOutbound ? extHub : indianHub;

        const isBlocked =
          !activeScenario.isFalsePositive &&
          (blockedSet.has(extHub.countryCode) ||
            (isOutbound && adminPolicy.dataLocalizationLock));

        const arcColor = isBlocked
          ? '#00FF87'
          : activeScenario.isFalsePositive
            ? '#F59E0B'
            : idx === 0
              ? '#FF1E56'
              : '#FF7B00';

        const segs = buildGreatCircleSegments(
          startHub.lon,
          startHub.lat,
          endHub.lon,
          endHub.lat,
          64,
        );

        segs.forEach((fullCoords, si) => {
          const coords = isBlocked
            ? fullCoords.slice(
                0,
                Math.max(3, Math.floor(fullCoords.length * (isOutbound ? 0.28 : 0.82))),
              )
            : fullCoords;

          features.push({
            type: 'Feature',
            properties: {
              color: arcColor,
              glowOpacity: 0.44,
              glowWidth: idx === 0 ? 7.5 : 5.5,
              coreOpacity: 0.95,
              coreWidth: idx === 0 ? 2.8 : 2.1,
            },
            geometry: { type: 'LineString', coordinates: coords },
          });

          pulseTracks.push({
            id: `atk-${originId}-${si}-a`,
            points: coords,
            color: arcColor,
            speed: isBlocked ? 0.55 : 0.72,
            phase: (idx * 0.31) % 1,
          });
          pulseTracks.push({
            id: `atk-${originId}-${si}-b`,
            points: coords,
            color: arcColor,
            speed: isBlocked ? 0.55 : 0.72,
            phase: (idx * 0.31 + 0.5) % 1,
          });
        });

        deckArcs.push({
          id: `deck-atk-${originId}-${idx}`,
          source: [startHub.lon, startHub.lat],
          target: [endHub.lon, endHub.lat],
          sourceColor: isBlocked
            ? [0, 255, 135, 235]
            : activeScenario.isFalsePositive
              ? [245, 158, 11, 235]
              : idx === 0
                ? [255, 30, 86, 245]
                : [255, 123, 0, 235],
          targetColor: isBlocked
            ? [0, 240, 255, 245]
            : activeScenario.isFalsePositive
              ? [255, 214, 102, 240]
              : [255, 42, 85, 255],
          width: idx === 0 ? 3.8 : 2.7,
          height: 0.46 + idx * 0.08,
        });
      });
    }

    return {
      geodesics: { type: 'FeatureCollection' as const, features },
      pulseTracks,
      deckArcs,
    };
  }, [
    activeScenario,
    adminPolicy.blockedCountries,
    adminPolicy.dataLocalizationLock,
    domainAudit,
    logReport,
    operationMode,
    osintTrace,
    visitorIntel,
  ]);

  activeTracksRef.current = arcBundle.pulseTracks;

  const syncPopupScreenCoords = useCallback(() => {
    const map = mapRef.current;
    const hubId = popupHubIdRef.current;
    if (!map || !hubId) return;
    const hub = GEO_HUB_MAP[hubId];
    if (!hub) return;
    const pt = map.project([hub.lon, hub.lat]);
    const w = map.getCanvas().clientWidth || window.innerWidth;
    const h = map.getCanvas().clientHeight || window.innerHeight;
    setPopupPos({
      x: Math.max(160, Math.min(w - 160, pt.x)),
      y: Math.max(120, Math.min(h - 140, pt.y)),
    });
  }, []);

  // Initialize MapLibre GL JS v5 3D Globe + @deck.gl/mapbox 3D ArcLayer + 60 FPS Pulse Loop
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const emptyPulses: FeatureCollection<LineString> = {
      type: 'FeatureCollection',
      features: [],
    };

    let tileErrorStreak = 0;
    let map: maplibregl.Map;
    try {
      map = new maplibregl.Map({
        container,
        style: buildGlobeStyleSpec(
          globeMapStyle,
          adminPolicy.showSubseaCables,
          adminPolicy.showSolarTerminator,
          arcBundle.geodesics,
          emptyPulses,
        ),
        center: [INDIA_CENTER_LON, INDIA_CENTER_LAT],
        zoom: 3.45,
        pitch: 25,
        bearing: 0,
        minZoom: 1.35,
        maxZoom: 17.5,
        maxPitch: 70,
        attributionControl: false,
        canvasContextAttributes: {
          alpha: true,
          antialias: true,
          powerPreference: 'high-performance',
        },
      });
    } catch {
      return;
    }

    mapRef.current = map;

    // Attach @deck.gl/mapbox 3D ArcLayer + ScatterplotLayer overlay (gracefully degrades if unsupported)
    try {
      const deckOverlay = new MapboxOverlay({
        interleaved: true,
        layers: [],
      });
      map.addControl(deckOverlay as unknown as maplibregl.IControl);
      deckOverlayRef.current = deckOverlay;
    } catch {
      deckOverlayRef.current = null;
    }

    map.on('style.load', () => {
      try {
        map.setProjection({ type: 'globe' });
      } catch {
        // Style already sets projection: { type: 'globe' }
      }
    });

    map.on('error', (ev: { error?: { message?: string } }) => {
      const errMsg = String(ev?.error?.message ?? '');
      if (
        errMsg.includes('arcgisonline') ||
        errMsg.includes('cartocdn') ||
        errMsg.includes('Failed to fetch') ||
        errMsg.includes('AJAXError')
      ) {
        tileErrorStreak += 1;
        if (tileErrorStreak >= 6) {
          setTileOfflineFallback(true);
        }
      }
    });

    map.on('sourcedata', (ev: { isSourceLoaded?: boolean; sourceId?: string }) => {
      if (
        ev.isSourceLoaded &&
        (ev.sourceId === 'esri-world-imagery' || ev.sourceId === 'esri-dark-gray-base')
      ) {
        tileErrorStreak = 0;
        setTileOfflineFallback(false);
      }
    });

    // Subsea Fiber Cable hover inspection
    const onMouseMove = (e: maplibregl.MapMouseEvent) => {
      if (!adminPolicyRef.current.showSubseaCables) {
        setCableHover(null);
        return;
      }
      if (!map.getLayer('subsea-cables-glow')) return;
      const features = map.queryRenderedFeatures(e.point, {
        layers: ['subsea-cables-glow', 'subsea-cables-line'],
      });
      const hit = features[0];
      if (hit && hit.properties) {
        map.getCanvas().style.cursor = 'pointer';
        setCableHover({
          name: String(hit.properties.name ?? 'Subsea Fiber Trunk'),
          capacityTbps: String(hit.properties.capacityTbps ?? '100+ Tbps'),
          landingStations: String(hit.properties.landingStations ?? 'Mumbai / Chennai CLS'),
          routeSummary: String(hit.properties.routeSummary ?? ''),
          x: e.point.x,
          y: e.point.y,
        });
      } else {
        map.getCanvas().style.cursor = '';
        setCableHover(null);
      }
    };

    const onMapClick = (e: maplibregl.MapMouseEvent) => {
      const target = e.originalEvent?.target as HTMLElement | null;
      if (target && target.closest('[data-hub-marker="true"]')) return;
      if (popupHubIdRef.current) {
        setPopupHubId(null);
        setPopupPos(null);
      }
    };

    map.on('mousemove', onMouseMove);
    map.on('click', onMapClick);
    map.on('move', syncPopupScreenCoords);

    // Create interactive HTML pulsing markers for the 6 Indian Sovereign Hubs + 12 Cross-Border Origins
    GEO_HUBS.forEach((hub) => {
      const isDc = hub.type === 'datacenter';
      const el = document.createElement('div');
      el.setAttribute('data-hub-marker', 'true');
      el.setAttribute('data-hub-id', hub.id);
      el.className = 'group relative flex items-center justify-center cursor-pointer select-none';
      el.style.width = isDc ? '28px' : '18px';
      el.style.height = isDc ? '28px' : '18px';

      el.innerHTML = isDc
        ? `
          <span data-role="ring-pulse" class="sentinel-beacon-pulse pointer-events-none absolute left-1/2 top-1/2 h-7 w-7 rounded-full border border-[#00E5FF]/80 bg-[#00E5FF]/15"></span>
          <span data-role="ring-outer" class="pointer-events-none absolute left-1/2 top-1/2 h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#00E5FF]/70 bg-[#03060C]/75 shadow-[0_0_14px_rgba(0,229,255,0.65)]"></span>
          <span data-role="core-dot" class="pointer-events-none relative h-2.5 w-2.5 rounded-full bg-[#00F0FF] shadow-[0_0_10px_#00F0FF]"></span>
          <div data-role="label" class="pointer-events-none absolute left-1/2 top-7 -translate-x-1/2 whitespace-nowrap rounded-md border border-[#38BDF8]/35 bg-[#03060C]/85 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-slate-100 shadow-lg backdrop-blur-md">
            <span class="text-[#00E5FF]">${hub.shortName}</span> · ${hub.city}
          </div>
        `
        : `
          <span data-role="ring-pulse" class="pointer-events-none absolute left-1/2 top-1/2 hidden h-5 w-5 rounded-full border border-[#FF1E56]/80 bg-[#FF1E56]/20"></span>
          <span data-role="core-dot" class="pointer-events-none relative h-2 w-2 rounded-full border border-[#38BDF8]/80 bg-[#38BDF8] shadow-[0_0_8px_rgba(56,189,248,0.8)]"></span>
          <div data-role="label" class="pointer-events-none absolute left-1/2 top-4 -translate-x-1/2 whitespace-nowrap rounded border border-white/10 bg-[#03060C]/80 px-1 py-px font-mono text-[8.5px] text-slate-300 opacity-85">
            ${hub.city}
          </div>
        `;

      el.addEventListener('mouseenter', (ev) => {
        onHoverNodeRef.current({
          kind: 'geo',
          id: hub.id,
          screenX: ev.clientX,
          screenY: ev.clientY,
        });
      });
      el.addEventListener('mouseleave', () => {
        onHoverNodeRef.current(null);
      });
      el.addEventListener('click', (ev) => {
        ev.stopPropagation();
        if (isDc) {
          useSocStore.setState({ selectedGeoHubId: hub.id });
          setPopupHubId(hub.id);
          const pt = map.project([hub.lon, hub.lat]);
          const w = map.getCanvas().clientWidth || window.innerWidth;
          const h = map.getCanvas().clientHeight || window.innerHeight;
          setPopupPos({
            x: Math.max(160, Math.min(w - 160, pt.x)),
            y: Math.max(120, Math.min(h - 140, pt.y)),
          });
        } else {
          onSelectGeoHubRef.current(hub.id, false);
          map.flyTo({
            center: [hub.lon, hub.lat],
            zoom: Math.max(map.getZoom(), 4.8),
            pitch: 32,
            duration: 1400,
            essential: true,
          });
        }
      });

      const marker = new maplibregl.Marker({ element: el, anchor: 'center' })
        .setLngLat([hub.lon, hub.lat])
        .addTo(map);

      markersRef.current.set(hub.id, { marker, root: el });
    });

    // Periodic 60s refresh for Real-Time Solar Day/Night Terminator
    const solarTimer = window.setInterval(() => {
      const src = map.getSource('solar-terminator') as GeoJSONSource | undefined;
      if (src) {
        src.setData(buildSolarTerminatorGeoJson(new Date()));
      }
    }, 60_000);

    // Smooth 60 FPS Animation Loop for Traveling Geodesic Attack Pulses, Optional Auto-Rotate & Telemetry
    let rafId = 0;
    let lastTs = performance.now();
    let frameCount = 0;
    let telemWindowSec = 0;
    let pulseAccumSec = 0;
    let userInteracting = false;

    const onInteractStart = () => {
      userInteracting = true;
    };
    const onInteractEnd = () => {
      userInteracting = false;
    };
    map.on('mousedown', onInteractStart);
    map.on('touchstart', onInteractStart);
    map.on('mouseup', onInteractEnd);
    map.on('touchend', onInteractEnd);

    const animate = (now: number) => {
      rafId = window.requestAnimationFrame(animate);
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      // Optional gentle orbital rotation when enabled in Admin Policy
      if (adminPolicyRef.current.autoRotateGlobe && !userInteracting && map.getZoom() < 4.5) {
        const c = map.getCenter();
        map.setCenter([c.lng + dt * 2.4, c.lat]);
      }

      // Update animated traveling geodesic plasma pulses (~30 Hz GeoJSON buffer update keeps 60 FPS crisp)
      pulseAccumSec += dt;
      if (pulseAccumSec >= 0.032) {
        pulseAccumSec = 0;
        const pulseSource = map.getSource('arc-pulses') as GeoJSONSource | undefined;
        if (pulseSource && map.isStyleLoaded()) {
          const tSec = now * 0.001;
          const pulseFeatures: Array<Feature<LineString>> = [];
          const tracks = activeTracksRef.current;

          for (let i = 0; i < tracks.length; i++) {
            const tr = tracks[i];
            const pts = tr.points;
            if (pts.length < 3) continue;
            const head = ((tSec * tr.speed + tr.phase) % 1.24) - 0.12;
            const tail = head - 0.18;
            const startIdx = Math.max(0, Math.floor(tail * (pts.length - 1)));
            const endIdx = Math.min(pts.length - 1, Math.ceil(head * (pts.length - 1)));
            if (endIdx - startIdx >= 1) {
              pulseFeatures.push({
                type: 'Feature',
                properties: { color: tr.color },
                geometry: {
                  type: 'LineString',
                  coordinates: pts.slice(startIdx, endIdx + 1),
                },
              });
            }
          }

          pulseSource.setData({
            type: 'FeatureCollection',
            features: pulseFeatures,
          });
        }
      }

      // Throttled camera lat/lon, altitude & FPS telemetry (~4 Hz)
      frameCount += 1;
      telemWindowSec += dt;
      if (telemWindowSec >= 0.28) {
        const fps = Math.min(144, Math.max(24, Math.round(frameCount / telemWindowSec)));
        frameCount = 0;
        telemWindowSec = 0;
        if (onTelemetryRef.current) {
          const center = map.getCenter();
          const zoom = map.getZoom();
          onTelemetryRef.current({
            lat: center.lat,
            lon: center.lng,
            altitudeKm: zoomToApproximateAltitudeKm(zoom),
            fps,
            zoom,
          });
        }
      }
    };

    rafId = window.requestAnimationFrame(animate);

    const handleResize = () => {
      map.resize();
      syncPopupScreenCoords();
    };
    window.addEventListener('resize', handleResize);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearInterval(solarTimer);
      window.removeEventListener('resize', handleResize);
      markersRef.current.forEach(({ marker }) => marker.remove());
      markersRef.current.clear();
      extraMarkersRef.current.forEach((m) => m.remove());
      extraMarkersRef.current = [];
      if (deckOverlayRef.current) {
        try {
          map.removeControl(deckOverlayRef.current as unknown as maplibregl.IControl);
          deckOverlayRef.current.finalize();
        } catch {
          // ignore cleanup errors on unmount
        }
        deckOverlayRef.current = null;
      }
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Switch between the 3 Free Map Layer Styles (Satellite / Tactical Dark / Hybrid) cleanly
  const prevStyleRef = useRef<GlobeMapStyle>(globeMapStyle);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || prevStyleRef.current === globeMapStyle) return;
    prevStyleRef.current = globeMapStyle;

    map.setStyle(
      buildGlobeStyleSpec(
        globeMapStyle,
        adminPolicy.showSubseaCables,
        adminPolicy.showSolarTerminator,
        arcBundle.geodesics,
        { type: 'FeatureCollection', features: [] },
      ),
    );
  }, [
    adminPolicy.showSolarTerminator,
    adminPolicy.showSubseaCables,
    arcBundle.geodesics,
    globeMapStyle,
  ]);

  // Toggle Subsea Fiber Cables & Real-Time Solar Day/Night Terminator layer visibility instantaneously
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.isStyleLoaded()) return;
    const cableVis = adminPolicy.showSubseaCables ? 'visible' : 'none';
    const solarVis = adminPolicy.showSolarTerminator ? 'visible' : 'none';

    for (const id of ['subsea-cables-glow', 'subsea-cables-line']) {
      if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', cableVis);
    }
    for (const id of ['solar-terminator-shadow', 'solar-terminator-twilight']) {
      if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', solarVis);
    }
  }, [adminPolicy.showSubseaCables, adminPolicy.showSolarTerminator]);

  // Sync dynamic Geodesic GeoJSON lines & @deck.gl/mapbox 3D ArcLayer + ScatterplotLayer
  useEffect(() => {
    const map = mapRef.current;
    if (map && map.isStyleLoaded()) {
      const geoSrc = map.getSource('geodesic-arcs') as GeoJSONSource | undefined;
      if (geoSrc) {
        geoSrc.setData(arcBundle.geodesics);
      }
    }

    if (deckOverlayRef.current) {
      try {
        const layers = [
          new ArcLayer<DeckArcDatum>({
            id: 'sentinel-3d-elevated-arcs',
            data: arcBundle.deckArcs,
            greatCircle: true,
            getSourcePosition: (d) => d.source,
            getTargetPosition: (d) => d.target,
            getSourceColor: (d) => d.sourceColor,
            getTargetColor: (d) => d.targetColor,
            getWidth: (d) => d.width,
            getHeight: (d) => d.height,
            widthUnits: 'pixels',
            pickable: false,
          }),
          new ScatterplotLayer({
            id: 'sentinel-sovereign-hub-halos',
            data: DATA_CENTERS,
            getPosition: (d) => [d.lon, d.lat],
            getFillColor: (d) =>
              activeScenario &&
              (activeScenario.targetHubId === d.id || activeScenario.secondaryTargetHubId === d.id)
                ? activeScenario.isFalsePositive
                  ? [245, 158, 11, 70]
                  : [255, 30, 86, 85]
                : [0, 229, 255, 45],
            getRadius: 85_000,
            radiusMinPixels: 8,
            radiusMaxPixels: 28,
            pickable: false,
          }),
        ];
        deckOverlayRef.current.setProps({ layers });
      } catch {
        // Fallback GeoJSON geodesic arcs remain active
      }
    }
  }, [activeScenario, arcBundle]);

  // Sync Hub Marker visual states (Nominal Cyan / Breach Crimson / Lockdown Emerald / 3D Label toggle)
  useEffect(() => {
    const blockedSet = new Set(adminPolicy.blockedCountries);
    const attackOrigins = activeScenario
      ? new Set([activeScenario.originHubId, ...activeScenario.secondaryOriginHubIds])
      : new Set<string>();
    const targetHubs = new Set<string>();
    if (activeScenario) {
      targetHubs.add(activeScenario.targetHubId);
      if (activeScenario.secondaryTargetHubId) targetHubs.add(activeScenario.secondaryTargetHubId);
    }

    markersRef.current.forEach(({ root }, hubId) => {
      const hub = GEO_HUB_MAP[hubId];
      if (!hub) return;
      const isDc = hub.type === 'datacenter';
      const isTarget = targetHubs.has(hubId);
      const isOrigin = attackOrigins.has(hubId);
      const isBlocked = !isDc && blockedSet.has(hub.countryCode);
      const isSelected = hubId === selectedGeoHubId || hubId === highlightedHubId;

      const pulseEl = root.querySelector('[data-role="ring-pulse"]') as HTMLElement | null;
      const outerEl = root.querySelector('[data-role="ring-outer"]') as HTMLElement | null;
      const coreEl = root.querySelector('[data-role="core-dot"]') as HTMLElement | null;
      const labelEl = root.querySelector('[data-role="label"]') as HTMLElement | null;

      if (labelEl) {
        labelEl.style.display =
          adminPolicy.show3dLabels && (isDc || isOrigin || isSelected || isBlocked)
            ? 'block'
            : 'none';
      }

      if (isDc) {
        const accent = isTarget
          ? activeScenario?.isFalsePositive
            ? '#F59E0B'
            : '#FF1E56'
          : adminPolicy.defensePosture === 'lockdown'
            ? '#00FF87'
            : '#00E5FF';

        if (pulseEl) {
          pulseEl.style.borderColor = accent;
          pulseEl.className = `${
            isTarget ? 'sentinel-beacon-pulse-fast' : 'sentinel-beacon-pulse'
          } pointer-events-none absolute left-1/2 top-1/2 h-7 w-7 rounded-full border`;
        }
        if (outerEl) {
          outerEl.style.borderColor = accent;
          outerEl.style.boxShadow = `0 0 14px ${accent}`;
        }
        if (coreEl) {
          coreEl.style.backgroundColor = accent;
          coreEl.style.boxShadow = `0 0 10px ${accent}`;
        }
      } else {
        const accent = isBlocked ? '#FF2A55' : isOrigin ? '#FF1E56' : '#38BDF8';
        if (pulseEl) {
          pulseEl.style.display = isOrigin ? 'block' : 'none';
          pulseEl.className = isOrigin
            ? 'sentinel-beacon-pulse-fast pointer-events-none absolute left-1/2 top-1/2 h-5 w-5 rounded-full border border-[#FF1E56]'
            : 'hidden';
        }
        if (coreEl) {
          coreEl.style.backgroundColor = accent;
          coreEl.style.borderColor = accent;
        }
      }
    });
  }, [
    activeScenario,
    adminPolicy.blockedCountries,
    adminPolicy.defensePosture,
    adminPolicy.show3dLabels,
    highlightedHubId,
    selectedGeoHubId,
  ]);

  // Render Live Visitor "LIVE ANALYST TERMINAL" Marker & Live OSINT Target Marker
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    extraMarkersRef.current.forEach((m) => m.remove());
    extraMarkersRef.current = [];

    if (visitorIntel) {
      const el = document.createElement('div');
      el.setAttribute('data-testid', 'analyst-terminal-marker');
      el.className = 'relative flex items-center justify-center cursor-pointer select-none';
      el.style.width = '24px';
      el.style.height = '24px';
      const displayIp = visitorIpMasked ? maskIpAddress(visitorIntel.ip) : visitorIntel.ip;
      el.innerHTML = `
        <span class="sentinel-beacon-pulse pointer-events-none absolute left-1/2 top-1/2 h-6 w-6 rounded-full border border-[#00FF87]/85 bg-[#00FF87]/20"></span>
        <span class="pointer-events-none relative h-2.5 w-2.5 rounded-full border border-white bg-[#00FF87] shadow-[0_0_12px_#00FF87]"></span>
        <div class="pointer-events-none absolute left-1/2 bottom-6 -translate-x-1/2 whitespace-nowrap rounded-md border border-[#10B981]/50 bg-[#03060C]/90 px-1.5 py-0.5 font-mono text-[8.5px] font-semibold text-[#00FF87] shadow-lg backdrop-blur-md">
          LIVE ANALYST TERMINAL · ${visitorIntel.city.toUpperCase()} (${displayIp})
        </div>
      `;
      el.addEventListener('click', (ev) => {
        ev.stopPropagation();
        map.flyTo({
          center: [visitorIntel.lon, visitorIntel.lat],
          zoom: 11.5,
          pitch: 42,
          duration: 1800,
          essential: true,
        });
      });

      const vm = new maplibregl.Marker({ element: el, anchor: 'center' })
        .setLngLat([visitorIntel.lon, visitorIntel.lat])
        .addTo(map);
      extraMarkersRef.current.push(vm);
    }

    if (osintTrace) {
      const el = document.createElement('div');
      el.setAttribute('data-testid', 'osint-target-marker');
      el.className = 'relative flex items-center justify-center cursor-pointer select-none';
      el.style.width = '28px';
      el.style.height = '28px';
      el.innerHTML = `
        <span class="sentinel-beacon-pulse-fast pointer-events-none absolute left-1/2 top-1/2 h-7 w-7 rounded-full border border-[#818CF8] bg-[#818CF8]/25"></span>
        <span class="pointer-events-none relative h-3 w-3 rounded-full border-2 border-white bg-[#818CF8] shadow-[0_0_14px_#818CF8]"></span>
        <div class="pointer-events-none absolute left-1/2 bottom-7 -translate-x-1/2 whitespace-nowrap rounded-md border border-[#818CF8]/60 bg-[#03060C]/92 px-2 py-0.5 font-mono text-[9px] font-semibold text-[#C7D2FE] shadow-xl backdrop-blur-md">
          OSINT · ${osintTrace.query} → ${osintTrace.resolvedIp} (${osintTrace.city}, ${osintTrace.countryCode})
        </div>
      `;
      el.addEventListener('click', (ev) => {
        ev.stopPropagation();
        map.flyTo({
          center: [osintTrace.lon, osintTrace.lat],
          zoom: 13.0,
          pitch: 45,
          duration: 1800,
          essential: true,
        });
      });

      const om = new maplibregl.Marker({ element: el, anchor: 'center' })
        .setLngLat([osintTrace.lon, osintTrace.lat])
        .addTo(map);
      extraMarkersRef.current.push(om);
    }

    // Plot Real Active Botnet C2 Infrastructure from abuse.ch Feodo Tracker in LIVE INTEL mode
    if (operationMode === 'live-intel' && threatFeeds?.feodoC2) {
      threatFeeds.feodoC2.slice(0, 12).forEach((c2) => {
        const el = document.createElement('div');
        el.setAttribute('data-testid', 'feodo-c2-marker');
        el.className = 'group relative flex items-center justify-center cursor-pointer select-none';
        el.style.width = '18px';
        el.style.height = '18px';
        el.innerHTML = `
          <span class="sentinel-beacon-pulse-fast pointer-events-none absolute left-1/2 top-1/2 h-4 w-4 rounded-full border border-[#FF7B00]/80 bg-[#FF1E56]/20"></span>
          <span class="pointer-events-none relative h-2 w-2 rounded-full border border-[#FFB74D] bg-[#FF1E56] shadow-[0_0_8px_#FF1E56]"></span>
          <div class="pointer-events-none absolute left-1/2 bottom-4 hidden group-hover:block -translate-x-1/2 whitespace-nowrap rounded border border-[#FF1E56]/55 bg-[#03060C]/92 px-1.5 py-0.5 font-mono text-[8.5px] font-semibold text-[#FCA5A5] shadow-lg">
            LIVE C2 · ${c2.malware} · ${c2.ip_address}:${c2.port} (${c2.country})
          </div>
        `;
        el.addEventListener('click', (ev) => {
          ev.stopPropagation();
          openLiveToolsDrawer('threat-feeds');
          map.flyTo({
            center: [c2.lon, c2.lat],
            zoom: 6.2,
            pitch: 34,
            duration: 1500,
            essential: true,
          });
        });
        const cm = new maplibregl.Marker({ element: el, anchor: 'center' })
          .setLngLat([c2.lon, c2.lat])
          .addTo(map);
        extraMarkersRef.current.push(cm);
      });
    }

    // Plot Real Audited Website Server Beacon in LIVE INTEL mode
    if (operationMode === 'live-intel' && domainAudit?.serverGeo) {
      const sg = domainAudit.serverGeo;
      const el = document.createElement('div');
      el.setAttribute('data-testid', 'audited-domain-marker');
      el.className = 'relative flex items-center justify-center cursor-pointer select-none';
      el.style.width = '26px';
      el.style.height = '26px';
      el.innerHTML = `
        <span class="sentinel-beacon-pulse pointer-events-none absolute left-1/2 top-1/2 h-6 w-6 rounded-full border border-[#10B981] bg-[#10B981]/20"></span>
        <span class="pointer-events-none relative h-2.5 w-2.5 rounded-full border-2 border-white bg-[#10B981] shadow-[0_0_12px_#10B981]"></span>
        <div class="pointer-events-none absolute left-1/2 top-6 -translate-x-1/2 whitespace-nowrap rounded-md border border-[#10B981]/55 bg-[#03060C]/92 px-1.5 py-0.5 font-mono text-[8.5px] font-semibold text-[#6EE7B7] shadow-xl">
          AUDIT · ${domainAudit.domain} · GRADE ${domainAudit.grade} (${domainAudit.score}/100)
        </div>
      `;
      el.addEventListener('click', (ev) => {
        ev.stopPropagation();
        openLiveToolsDrawer('domain-audit');
      });
      const dm = new maplibregl.Marker({ element: el, anchor: 'center' })
        .setLngLat([sg.lon, sg.lat])
        .addTo(map);
      extraMarkersRef.current.push(dm);
    }

    // Plot Real Geolocated Log Attacker Beacons from Client-Side SIEM Log Analyzer
    if (operationMode === 'live-intel' && logReport?.suspiciousIps) {
      logReport.suspiciousIps.forEach((suspect) => {
        if (!suspect.geo) return;
        const el = document.createElement('div');
        el.setAttribute('data-testid', 'log-attacker-marker');
        el.className = 'relative flex items-center justify-center cursor-pointer select-none';
        el.style.width = '24px';
        el.style.height = '24px';
        el.innerHTML = `
          <span class="sentinel-beacon-pulse-fast pointer-events-none absolute left-1/2 top-1/2 h-6 w-6 rounded-full border border-[#FF1E56] bg-[#FF1E56]/25"></span>
          <span class="pointer-events-none relative h-2.5 w-2.5 rounded-full border border-white bg-[#FF1E56] shadow-[0_0_12px_#FF1E56]"></span>
          <div class="pointer-events-none absolute left-1/2 bottom-6 -translate-x-1/2 whitespace-nowrap rounded-md border border-[#FF1E56]/60 bg-[#03060C]/92 px-1.5 py-0.5 font-mono text-[8.5px] font-semibold text-[#FDA4AF] shadow-xl">
            LOG ATTACKER · ${suspect.ip} (${suspect.triggeredRules.join('+')})
          </div>
        `;
        el.addEventListener('click', (ev) => {
          ev.stopPropagation();
          openLiveToolsDrawer('log-analyzer');
        });
        const lm = new maplibregl.Marker({ element: el, anchor: 'center' })
          .setLngLat([suspect.geo.lon, suspect.geo.lat])
          .addTo(map);
        extraMarkersRef.current.push(lm);
      });
    }
  }, [
    domainAudit,
    logReport,
    openLiveToolsDrawer,
    operationMode,
    osintTrace,
    threatFeeds,
    visitorIntel,
    visitorIpMasked,
  ]);

  // Respond to Bottom Command Dock Camera Presets
  useEffect(() => {
    const map = mapRef.current;
    if (!map || globeCameraNonce === 0) return;
    setPopupHubId(null);

    if (globeCameraPreset === 'focus-threat') {
      const targetId =
        (socState.activeScenarioId
          ? ATTACK_SCENARIOS[socState.activeScenarioId].targetHubId
          : null) ??
        (socState.mitigatedScenarioId
          ? ATTACK_SCENARIOS[socState.mitigatedScenarioId].targetHubId
          : null) ??
        selectedGeoHubId;
      const hub = targetId ? GEO_HUB_MAP[targetId] : null;
      if (hub) {
        map.flyTo({
          center: [hub.lon, hub.lat],
          zoom: 5.2,
          pitch: 36,
          bearing: 0,
          duration: 1650,
          essential: true,
        });
        return;
      }
    }

    const view = PRESET_VIEWS[globeCameraPreset] ?? PRESET_VIEWS['india-focus'];
    map.flyTo({
      center: [view.lon, view.lat],
      zoom: view.zoom,
      pitch: view.pitch,
      bearing: view.bearing,
      duration: 1650,
      essential: true,
    });
  }, [
    globeCameraNonce,
    globeCameraPreset,
    selectedGeoHubId,
    socState.activeScenarioId,
    socState.mitigatedScenarioId,
  ]);

  // Respond to Left Rail / Timeline / Command Palette Hub Focus
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focusGeoHubId || focusGeoNonce === 0) return;
    const hub = GEO_HUB_MAP[focusGeoHubId];
    if (!hub) return;
    map.flyTo({
      center: [hub.lon, hub.lat],
      zoom: hub.type === 'datacenter' ? 5.8 : 4.5,
      pitch: hub.type === 'datacenter' ? 36 : 28,
      duration: 1550,
      essential: true,
    });
  }, [focusGeoHubId, focusGeoNonce]);

  // Respond to Space-to-Street Satellite Zoom & OSINT Trace Fly-To Targets
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !globeCoordTarget) return;
    map.flyTo({
      center: [globeCoordTarget.lon, globeCoordTarget.lat],
      zoom: globeCoordTarget.zoom,
      pitch: globeCoordTarget.pitch ?? 42,
      duration: 1950,
      essential: true,
    });
  }, [globeCoordTarget]);

  const popupHub = popupHubId ? GEO_HUB_MAP[popupHubId] : null;

  return (
    <div className="deep-space-starfield relative h-full w-full overflow-hidden">
      {/* MapLibre GL JS v5 Native WebGL 3D Globe Mount */}
      <div ref={containerRef} className="h-full w-full" />

      {/* Sleek Floating Map Layer & Real-World Overlay Switcher */}
      {!cinematicMode && (
        <div
          data-testid="globe-layer-switcher"
          className={`optical-glass pointer-events-auto fixed bottom-[100px] z-20 flex flex-wrap items-center gap-1 rounded-xl px-2 py-1.5 transition-[left] duration-200 ${
            leftRailOpen ? 'left-2.5 lg:left-[334px]' : 'left-2.5 lg:left-16'
          }`}
        >
          <span className="hidden sm:inline-flex items-center gap-1 pr-1 font-mono text-[9px] font-semibold tracking-wider text-slate-400 uppercase">
            <Layers className="h-3 w-3 text-[#38BDF8]" />
            <span>Globe</span>
          </span>

          {(
            [
              { id: 'satellite', label: 'Satellite' },
              { id: 'tactical-dark', label: 'Tactical Dark' },
              { id: 'hybrid', label: 'Hybrid' },
            ] as const
          ).map((opt) => {
            const active = globeMapStyle === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setGlobeMapStyle(opt.id)}
                className={`rounded-lg px-2 py-1 font-mono text-[10px] font-medium whitespace-nowrap transition ${
                  active
                    ? 'bg-[#38BDF8]/22 text-[#00E5FF] shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                    : 'text-slate-400 hover:bg-white/[0.04] hover:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            );
          })}

          <span className="mx-0.5 h-4 w-px bg-white/10" />

          <button
            type="button"
            onClick={() => updatePolicy({ showSubseaCables: !adminPolicy.showSubseaCables })}
            title="Toggle Mumbai & Chennai Subsea Fiber Cable Corridors"
            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 font-mono text-[9.5px] transition ${
              adminPolicy.showSubseaCables
                ? 'border-[#00F0FF]/40 bg-[#00F0FF]/14 text-[#00F0FF]'
                : 'border-white/[0.06] bg-white/[0.02] text-slate-400 hover:text-slate-200'
            }`}
          >
            <Cable className="h-3 w-3" />
            <span className="hidden md:inline">Subsea</span>
          </button>

          <button
            type="button"
            onClick={() => updatePolicy({ showSolarTerminator: !adminPolicy.showSolarTerminator })}
            title="Toggle Real-Time UTC Solar Day/Night Terminator"
            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 font-mono text-[9.5px] transition ${
              adminPolicy.showSolarTerminator
                ? 'border-[#F59E0B]/40 bg-[#F59E0B]/14 text-[#FBBF24]'
                : 'border-white/[0.06] bg-white/[0.02] text-slate-400 hover:text-slate-200'
            }`}
          >
            <SunMoon className="h-3 w-3" />
            <span className="hidden md:inline">Day/Night</span>
          </button>

          <button
            type="button"
            onClick={() =>
              flyToGlobeCoordinates(INDIA_CENTER_LAT, INDIA_CENTER_LON, 3.45, 'India Sovereign Orbit', 25)
            }
            title="Reset 3D Globe to Space Orbit Over India"
            className="inline-flex items-center gap-1 rounded-lg border border-white/[0.08] bg-white/[0.03] px-1.5 py-1 font-mono text-[9.5px] text-slate-300 transition hover:border-[#38BDF8]/40 hover:text-[#00E5FF]"
          >
            <Compass className="h-3 w-3" />
          </button>

          {tileOfflineFallback && (
            <span className="inline-flex items-center gap-1 rounded-md border border-[#F59E0B]/35 bg-[#F59E0B]/12 px-1.5 py-0.5 font-mono text-[9px] text-[#FBBF24]">
              <WifiOff className="h-2.5 w-2.5" />
              <span>Offline Vector Mode</span>
            </span>
          )}
        </div>
      )}

      {/* Subsea Fiber Cable Hover Metadata Card */}
      {cableHover && !popupHub && (
        <div
          style={{
            left: Math.min(window.innerWidth - 270, cableHover.x + 14),
            top: Math.max(70, cableHover.y - 18),
          }}
          className="optical-glass-elevated pointer-events-none fixed z-30 w-[255px] rounded-xl p-2.5 text-left"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 font-display text-[11.5px] font-semibold text-[#00F0FF]">
              <Cable className="h-3.5 w-3.5 shrink-0" />
              <span>{cableHover.name}</span>
            </span>
            <span className="rounded bg-[#00FF87]/16 px-1.5 py-px font-mono text-[9px] font-semibold text-[#00FF87]">
              {cableHover.capacityTbps}
            </span>
          </div>
          <div className="mt-1 font-mono text-[9.5px] text-slate-300">
            Landing: {cableHover.landingStations}
          </div>
          <div className="mt-0.5 text-[10px] leading-snug text-slate-400">
            {cableHover.routeSummary}
          </div>
        </div>
      )}

      {/* Tactical Indian Sovereign Hub Popup ("Zoom to Street Satellite" + "Enter 3D Internal Topology") */}
      {popupHub && popupPos && (
        <div
          data-testid="hub-tactical-popup"
          style={{
            left: popupPos.x,
            top: popupPos.y,
            transform: 'translate(-50%, calc(-100% - 18px))',
          }}
          className="optical-glass-elevated tactical-brackets pointer-events-auto fixed z-30 w-[276px] rounded-xl p-3"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <Globe2 className="h-3.5 w-3.5 text-[#00E5FF] shrink-0" />
                <span className="font-display text-xs font-semibold text-slate-100 truncate">
                  {popupHub.name}
                </span>
              </div>
              <div className="mt-0.5 text-[10.5px] text-[#38BDF8] truncate">
                {popupHub.sector ?? popupHub.region}
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setPopupHubId(null);
                setPopupPos(null);
              }}
              aria-label="Close Hub Popup"
              className="rounded p-0.5 text-slate-400 transition hover:bg-white/10 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="mt-2 flex items-center justify-between rounded-lg border border-white/[0.07] bg-[#03060C]/65 px-2 py-1 font-mono text-[9.5px] text-slate-300">
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3 w-3 text-[#10B981]" />
              {formatLat(popupHub.lat)} {formatLon(popupHub.lon)}
            </span>
            <span className="text-[#38BDF8]">{popupHub.asn}</span>
          </div>

          <div className="mt-2.5 grid grid-cols-1 gap-1.5">
            <button
              type="button"
              onClick={() => {
                if (globeMapStyle === 'tactical-dark') {
                  setGlobeMapStyle('hybrid');
                }
                flyToGlobeCoordinates(
                  popupHub.lat,
                  popupHub.lon,
                  13.2,
                  `${popupHub.city} Street Satellite`,
                  46,
                );
                setPopupHubId(null);
              }}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#10B981]/45 bg-[#10B981]/16 px-2.5 py-1.5 font-mono text-[10.5px] font-semibold text-[#00FF87] transition hover:bg-[#10B981]/26"
            >
              <ZoomIn className="h-3.5 w-3.5" />
              <span>Zoom to Street Satellite</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setPopupHubId(null);
                drillDownDataCenter(popupHub.id);
              }}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#38BDF8]/45 bg-[#38BDF8]/16 px-2.5 py-1.5 font-mono text-[10.5px] font-semibold text-[#00E5FF] transition hover:bg-[#38BDF8]/28"
            >
              <Network className="h-3.5 w-3.5" />
              <span>Enter 3D Internal Topology</span>
            </button>
          </div>
        </div>
      )}

      {/* Active OSINT Target Quick Action Pill (Shown when no active breach timeline occupies top-center) */}
      {osintTrace && socState.timeline.length === 0 && !cinematicMode && (
        <div
          data-testid="globe-osint-banner"
          className="optical-glass pointer-events-auto fixed top-[102px] left-1/2 z-20 hidden -translate-x-1/2 md:flex items-center gap-2 rounded-xl border border-[#818CF8]/40 px-3 py-1.5 font-mono text-[10px]"
        >
          <Radar className="h-3.5 w-3.5 text-[#818CF8] animate-pulse shrink-0" />
          <span className="text-slate-200">
            <strong className="text-[#C7D2FE]">{osintTrace.query}</strong> → {osintTrace.resolvedIp} ·{' '}
            {osintTrace.city}, {osintTrace.countryCode} ({osintTrace.asn}) ·{' '}
            <span className="text-[#00FF87]">
              {osintTrace.distanceKm.toLocaleString()} km / ~{osintTrace.estimatedFiberRttMs} ms
            </span>
          </span>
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
            className="rounded border border-[#10B981]/40 bg-[#10B981]/15 px-1.5 py-0.5 text-[9px] font-semibold text-[#00FF87] transition hover:bg-[#10B981]/25"
          >
            Street Zoom
          </button>
        </div>
      )}
    </div>
  );
}
