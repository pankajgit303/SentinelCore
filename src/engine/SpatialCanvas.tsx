import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import {
  EARTH_RADIUS_KM,
  GEO_HUB_MAP,
  GLOBE_CAMERA_PRESETS,
  GLOBE_RADIUS,
  latLonToVector3,
  vector3ToLatLon,
} from '../data/geoData';
import { ATTACK_SCENARIOS, CAMERA_PRESETS, TOPOLOGY_LINKS } from '../data/topology';
import type {
  AdminPolicySettings,
  CameraPresetId,
  CameraTelemetry,
  GlobeCameraPresetId,
  HoverNodeInfo,
  SocState,
  SpatialViewMode,
} from '../types/soc';
import { CameraRig } from './three/cameraRig';
import {
  buildGeoArcCurve,
  buildGlobeWorld,
  computeGlobeFocusPosition,
  computeRealTimeSunDirection,
  type DynamicAttackArcVisual,
} from './three/globeBuilder';
import { buildProceduralNodeRig, STATUS_COLORS, type NodeRig } from './three/nodeBuilders';
import { createHoloFloorMaterial } from './three/shaders';

export interface SpatialCanvasProps {
  viewMode: SpatialViewMode;
  socState: SocState;
  adminPolicy: AdminPolicySettings;
  selectedNodeId: string | null;
  focusNodeNonce: number;
  selectedGeoHubId: string | null;
  highlightedNodeId?: string | null;
  highlightedHubId?: string | null;
  focusGeoHubId: string | null;
  focusGeoNonce: number;
  cameraPreset: CameraPresetId;
  cameraPresetNonce: number;
  globeCameraPreset: GlobeCameraPresetId;
  globeCameraNonce: number;
  onSelectNode: (nodeId: string) => void;
  onSelectGeoHub: (hubId: string, drillDown: boolean) => void;
  onHoverNode: (info: HoverNodeInfo | null) => void;
  onTelemetry?: (telemetry: CameraTelemetry) => void;
}

interface LinkVisual {
  id: string;
  sourceId: string;
  targetId: string;
  curve: THREE.CatmullRomCurve3;
  baseLine: THREE.Line;
  baseMat: THREE.LineBasicMaterial;
  laserTube: THREE.Mesh;
  laserMat: THREE.MeshBasicMaterial;
}

interface PacketParticle {
  linkIndex: number;
  t: number;
  speed: number;
  direction: 1 | -1;
}

interface BurstParticle {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  color: THREE.Color;
}

// Reusable scratch vectors/matrices outside render loop (zero per-frame GC)
const _scratchPos = new THREE.Vector3();
const _scratchPos2 = new THREE.Vector3();
const _scratchScale = new THREE.Vector3();
const _scratchQuat = new THREE.Quaternion();
const _scratchMat4 = new THREE.Matrix4();
const _scratchColor = new THREE.Color();
const _upVec = new THREE.Vector3(0, 1, 0);

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function getGlobeResponsiveDistance(baseDist: number, width: number, height: number): number {
  const aspect = width / Math.max(height, 1);
  if (aspect < 0.95) {
    const minForWidth = 26.4 / (2 * Math.tan((45 * Math.PI) / 360) * Math.max(aspect, 0.38));
    return Math.max(baseDist, Math.min(78, minForWidth));
  }
  return baseDist;
}

export function SpatialCanvas({
  viewMode,
  socState,
  adminPolicy,
  selectedNodeId,
  focusNodeNonce,
  selectedGeoHubId,
  highlightedNodeId = null,
  highlightedHubId = null,
  focusGeoHubId,
  focusGeoNonce,
  cameraPreset,
  cameraPresetNonce,
  globeCameraPreset,
  globeCameraNonce,
  onSelectNode,
  onSelectGeoHub,
  onHoverNode,
  onTelemetry,
}: SpatialCanvasProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const viewModeRef = useRef(viewMode);
  const socStateRef = useRef(socState);
  const adminPolicyRef = useRef(adminPolicy);
  const selectedNodeIdRef = useRef(selectedNodeId);
  const selectedGeoHubIdRef = useRef(selectedGeoHubId);
  const highlightedNodeIdRef = useRef(highlightedNodeId);
  const highlightedHubIdRef = useRef(highlightedHubId);
  const onSelectNodeRef = useRef(onSelectNode);
  const onSelectGeoHubRef = useRef(onSelectGeoHub);
  const onHoverNodeRef = useRef(onHoverNode);
  const onTelemetryRef = useRef(onTelemetry);
  const globeSpinYRef = useRef(0);
  const cameraRigRef = useRef<CameraRig | null>(null);
  const drillTimerRef = useRef<number | null>(null);

  viewModeRef.current = viewMode;
  socStateRef.current = socState;
  adminPolicyRef.current = adminPolicy;
  selectedNodeIdRef.current = selectedNodeId;
  selectedGeoHubIdRef.current = selectedGeoHubId;
  highlightedNodeIdRef.current = highlightedNodeId;
  highlightedHubIdRef.current = highlightedHubId;
  onSelectNodeRef.current = onSelectNode;
  onSelectGeoHubRef.current = onSelectGeoHub;
  onHoverNodeRef.current = onHoverNode;
  onTelemetryRef.current = onTelemetry;

  // Reposition camera smoothly when switching between Global Threat Map & Internal Topology
  useEffect(() => {
    const rig = cameraRigRef.current;
    if (!rig) return;
    const w = mountRef.current?.clientWidth || window.innerWidth;
    const h = mountRef.current?.clientHeight || window.innerHeight;
    if (viewMode === 'global') {
      const activeId = socStateRef.current.activeScenarioId;
      if (activeId) {
        const sc = ATTACK_SCENARIOS[activeId];
        const [px, py, pz] = computeGlobeFocusPosition(
          sc.targetHubId,
          globeSpinYRef.current,
          getGlobeResponsiveDistance(21.5, w, h),
        );
        rig.flyTo({ x: px, y: py, z: pz }, { x: 0, y: 0, z: 0 }, 4.4);
      } else {
        const preset = GLOBE_CAMERA_PRESETS['india-focus'];
        const [x, y, z] = latLonToVector3(
          preset.lat,
          preset.lon,
          getGlobeResponsiveDistance(preset.distance, w, h),
        );
        const worldPos = new THREE.Vector3(x, y, z).applyAxisAngle(_upVec, globeSpinYRef.current);
        rig.flyTo(worldPos, { x: 0, y: 0, z: 0 }, 4.4);
      }
    } else {
      const preset = CAMERA_PRESETS.overview;
      rig.flyTo(
        { x: preset.position[0], y: preset.position[1], z: preset.position[2] },
        { x: preset.target[0], y: preset.target[1], z: preset.target[2] },
        4.4,
      );
    }
  }, [viewMode]);

  // Global Threat Map camera presets
  useEffect(() => {
    const rig = cameraRigRef.current;
    if (!rig || viewModeRef.current !== 'global' || globeCameraNonce === 0) return;
    const w = mountRef.current?.clientWidth || window.innerWidth;
    const h = mountRef.current?.clientHeight || window.innerHeight;
    if (globeCameraPreset === 'focus-threat') {
      const state = socStateRef.current;
      const targetHub =
        (state.activeScenarioId ? ATTACK_SCENARIOS[state.activeScenarioId].targetHubId : null) ??
        (state.mitigatedScenarioId
          ? ATTACK_SCENARIOS[state.mitigatedScenarioId].targetHubId
          : null) ??
        selectedGeoHubIdRef.current;

      if (targetHub && GEO_HUB_MAP[targetHub]) {
        const [px, py, pz] = computeGlobeFocusPosition(
          targetHub,
          globeSpinYRef.current,
          getGlobeResponsiveDistance(18.6, w, h),
        );
        rig.flyTo({ x: px, y: py, z: pz }, { x: 0, y: 0, z: 0 }, 4.6);
        return;
      }
    }
    const preset = GLOBE_CAMERA_PRESETS[globeCameraPreset];
    const [x, y, z] = latLonToVector3(
      preset.lat,
      preset.lon,
      getGlobeResponsiveDistance(preset.distance, w, h),
    );
    const worldPos = new THREE.Vector3(x, y, z).applyAxisAngle(_upVec, globeSpinYRef.current);
    rig.flyTo(worldPos, { x: 0, y: 0, z: 0 }, 4.6);
  }, [globeCameraPreset, globeCameraNonce]);

  // Focus specific Geo Hub when selected from rails, logs, timeline, or Command Palette
  useEffect(() => {
    const rig = cameraRigRef.current;
    if (!rig || !focusGeoHubId || focusGeoNonce === 0 || viewModeRef.current !== 'global') return;
    const w = mountRef.current?.clientWidth || window.innerWidth;
    const h = mountRef.current?.clientHeight || window.innerHeight;
    const [px, py, pz] = computeGlobeFocusPosition(
      focusGeoHubId,
      globeSpinYRef.current,
      getGlobeResponsiveDistance(
        GEO_HUB_MAP[focusGeoHubId]?.type === 'datacenter' ? 18.4 : 24.5,
        w,
        h,
      ),
    );
    rig.flyTo({ x: px, y: py, z: pz }, { x: 0, y: 0, z: 0 }, 4.6);
  }, [focusGeoHubId, focusGeoNonce]);

  // Internal Topology camera presets
  useEffect(() => {
    const rig = cameraRigRef.current;
    if (!rig || viewModeRef.current !== 'topology' || cameraPresetNonce === 0) return;
    if (cameraPreset === 'focus-threat') {
      const state = socStateRef.current;
      const focusId =
        (state.activeScenarioId ? ATTACK_SCENARIOS[state.activeScenarioId].entryNodeId : null) ??
        (state.mitigatedScenarioId
          ? ATTACK_SCENARIOS[state.mitigatedScenarioId].entryNodeId
          : null) ??
        selectedNodeIdRef.current;

      if (focusId) {
        const targetNode = state.nodes.find((n) => n.id === focusId);
        if (targetNode) {
          const [x, y, z] = targetNode.position;
          const radialLen = Math.hypot(x, z);
          if (radialLen < 0.5) {
            rig.flyTo({ x: 0, y: 8.8, z: 14.5 }, { x, y, z }, 4.6);
          } else {
            const ux = x / radialLen;
            const uz = z / radialLen;
            rig.flyTo(
              { x: x + ux * 8.6 - uz * 3.4, y: y + 6.6, z: z + uz * 8.6 + ux * 3.4 },
              { x, y, z },
              4.6,
            );
          }
          return;
        }
      }
    }
    const preset = CAMERA_PRESETS[cameraPreset];
    rig.flyTo(
      { x: preset.position[0], y: preset.position[1], z: preset.position[2] },
      { x: preset.target[0], y: preset.target[1], z: preset.target[2] },
      4.6,
    );
  }, [cameraPreset, cameraPresetNonce]);

  // Focus internal node ONLY when explicitly clicked by user (focusNodeNonce > 0)
  useEffect(() => {
    const rig = cameraRigRef.current;
    if (!rig || !selectedNodeId || focusNodeNonce === 0 || viewModeRef.current !== 'topology') {
      return;
    }
    const node = socStateRef.current.nodes.find((n) => n.id === selectedNodeId);
    if (!node) return;
    const [x, y, z] = node.position;
    const radialLen = Math.hypot(x, z);
    if (radialLen < 0.5) {
      rig.flyTo({ x: 0, y: 8.2, z: 13.5 }, { x, y, z }, 4.6);
      return;
    }
    const ux = x / radialLen;
    const uz = z / radialLen;
    rig.flyTo(
      { x: x + ux * 7.6 - uz * 2.8, y: y + 5.8, z: z + uz * 7.6 + ux * 2.8 },
      { x, y, z },
      4.6,
    );
  }, [selectedNodeId, focusNodeNonce]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    document.documentElement.setAttribute('data-webgl', isSoftwareGl ? 'software' : 'gpu');

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    // Deep Space Obsidian Void (#03060C)
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#03060C');
    const globalFog = new THREE.FogExp2('#03060C', 0.0036);
    const topologyFog = new THREE.FogExp2('#03060C', 0.0145);
    scene.fog = globalFog;

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 240);
    const initPos = latLonToVector3(
      GLOBE_CAMERA_PRESETS['india-focus'].lat,
      GLOBE_CAMERA_PRESETS['india-focus'].lon,
      getGlobeResponsiveDistance(GLOBE_CAMERA_PRESETS['india-focus'].distance, width, height),
    );
    camera.position.set(initPos[0], initPos[1], initPos[2]);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        alpha: false,
      });
    } catch {
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = false;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    // Studio metallic reflections via PMREM RoomEnvironment
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    // Precision Post-Processing: UnrealBloomPass(strength: 0.48, radius: 0.42, threshold: 0.75)
    // Keeps Central AI Neural Core razor-sharp, layered, and geometric — never blown out
    let composer: EffectComposer | null = null;
    let bloomPass: UnrealBloomPass | null = null;
    if (!isSoftwareGl) {
      composer = new EffectComposer(renderer);
      composer.addPass(new RenderPass(scene, camera));
      bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 0.48, 0.42, 0.75);
      composer.addPass(bloomPass);
    }

    // Balanced spatial lighting rig
    const hemiLight = new THREE.HemisphereLight('#7DD3FC', '#050A14', 0.92);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#FFEAD5', 1.28);
    keyLight.position.set(18, 28, 22);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#00E5FF', 0.74);
    rimLight.position.set(-20, 14, -22);
    scene.add(rimLight);

    // Dual-layer Deep-Space Parallax Starfield
    const createStarLayer = (count: number, minR: number, maxR: number, size: number, opacity: number) => {
      const positions = new Float32Array(count * 3);
      const colors = new Float32Array(count * 3);
      const cCyan = new THREE.Color('#38BDF8');
      const cWhite = new THREE.Color('#CBD5E1');
      const cDeep = new THREE.Color('#1E40AF');
      for (let i = 0; i < count; i++) {
        const r = minR + Math.random() * (maxR - minR);
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
        positions[i * 3 + 1] = r * Math.cos(phi);
        positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

        const col = i % 5 === 0 ? cCyan : i % 3 === 0 ? cWhite : cDeep;
        colors[i * 3] = col.r;
        colors[i * 3 + 1] = col.g;
        colors[i * 3 + 2] = col.b;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      const mat = new THREE.PointsMaterial({
        size,
        vertexColors: true,
        transparent: true,
        opacity,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      return new THREE.Points(geo, mat);
    };

    const nearStars = createStarLayer(isSoftwareGl ? 200 : 480, 26, 62, 0.14, 0.42);
    const farStars = createStarLayer(isSoftwareGl ? 260 : 820, 64, 130, 0.18, 0.28);
    scene.add(nearStars);
    scene.add(farStars);

    // =========================================================================
    // WORLD A: REAL-WORLD 3D GLOBAL CYBER THREAT MAP
    // =========================================================================
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const globeWorld = buildGlobeWorld(maxAniso);
    scene.add(globeWorld.root);

    let lastBlockedKey = '';
    let dynamicGlobeArcKey = '';
    let dynamicGlobeArcs: DynamicAttackArcVisual[] = [];

    const clearDynamicGlobeArcs = () => {
      dynamicGlobeArcs.forEach((a) => {
        globeWorld.dynamicAttackGroup.remove(a.tube);
        a.tube.geometry.dispose();
        a.mat.dispose();
        if (a.deflectRing) {
          globeWorld.dynamicAttackGroup.remove(a.deflectRing);
          a.deflectRing.geometry.dispose();
          (a.deflectRing.material as THREE.Material).dispose();
        }
      });
      dynamicGlobeArcs = [];
    };

    const rebuildDynamicGlobeArcs = (
      scenarioId: string | null,
      blockedCountries: string[],
      dataLocalizationLock: boolean,
    ) => {
      clearDynamicGlobeArcs();
      if (!scenarioId) return;
      const sc = ATTACK_SCENARIOS[scenarioId as keyof typeof ATTACK_SCENARIOS];
      if (!sc) return;
      const primaryDc = globeWorld.hubRigs.get(sc.targetHubId);
      if (!primaryDc) return;
      const secondaryDc = sc.secondaryTargetHubId
        ? globeWorld.hubRigs.get(sc.secondaryTargetHubId)
        : undefined;

      const blockedSet = new Set(blockedCountries);
      const origins = [sc.originHubId, ...sc.secondaryOriginHubIds];

      origins.forEach((originId, idx) => {
        const externalHub = globeWorld.hubRigs.get(originId);
        if (!externalHub) return;
        const indianHub = idx === 1 && secondaryDc ? secondaryDc : primaryDc;
        const isOutbound = Boolean(sc.isOutboundExfiltration);

        // For outbound exfiltration, arc travels FROM Indian Hub -> Foreign C2 Sinkhole!
        const arcStart = isOutbound ? indianHub.surfacePos : externalHub.surfacePos;
        const arcEnd = isOutbound ? externalHub.surfacePos : indianHub.surfacePos;

        const isGeoBlocked = !sc.isFalsePositive && blockedSet.has(externalHub.hub.countryCode);
        const isLocalizationLocked = !sc.isFalsePositive && isOutbound && dataLocalizationLock;
        const isIntercepted = isLocalizationLocked || isGeoBlocked;
        const stopT = isLocalizationLocked ? 0.24 : 0.84;

        const fullCurve = buildGeoArcCurve(arcStart, arcEnd, 0.46 + idx * 0.24);
        let renderCurve = fullCurve;
        let deflectRing: THREE.Mesh | undefined;

        if (isIntercepted) {
          const p0 = fullCurve.getPoint(0);
          const pMid = fullCurve.getPoint(stopT * 0.5);
          const pStop = fullCurve.getPoint(stopT);
          renderCurve = new THREE.QuadraticBezierCurve3(p0, pMid, pStop);

          const ringMat = new THREE.MeshBasicMaterial({
            color: isLocalizationLocked ? '#F59E0B' : '#10B981',
            transparent: true,
            opacity: 0.92,
            side: THREE.DoubleSide,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
          });
          deflectRing = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.38, 28), ringMat);
          deflectRing.position.copy(pStop);
          deflectRing.quaternion.setFromUnitVectors(_upVec, pStop.clone().normalize());
          deflectRing.rotateX(Math.PI / 2);
          globeWorld.dynamicAttackGroup.add(deflectRing);
        }

        const tubeGeo = new THREE.TubeGeometry(
          renderCurve,
          44,
          idx === 0 ? 0.064 : 0.046,
          8,
          false,
        );
        const mat = new THREE.MeshBasicMaterial({
          color: sc.isFalsePositive ? '#F59E0B' : '#FF2A55',
          transparent: true,
          opacity: isIntercepted ? 0.58 : idx === 0 ? 0.86 : 0.62,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const tube = new THREE.Mesh(tubeGeo, mat);
        globeWorld.dynamicAttackGroup.add(tube);
        dynamicGlobeArcs.push({
          sourceHubId: originId,
          targetHubId: indianHub.hub.id,
          countryCode: externalHub.hub.countryCode,
          blocked: isIntercepted,
          curve: renderCurve,
          tube,
          mat,
          deflectRing,
        });
      });
    };

    // =========================================================================
    // WORLD B: INTERNAL ENTERPRISE 3D NETWORK TOPOLOGY
    // =========================================================================
    const topologyWorld = new THREE.Group();
    topologyWorld.visible = false;
    scene.add(topologyWorld);

    const floorMaterial = createHoloFloorMaterial();
    const floorPlane = new THREE.Mesh(new THREE.PlaneGeometry(76, 76), floorMaterial);
    floorPlane.rotation.x = -Math.PI / 2;
    floorPlane.position.y = 0;
    topologyWorld.add(floorPlane);

    const nodeRigs = new Map<string, NodeRig>();
    const nodeHitProxies: THREE.Object3D[] = [];

    socStateRef.current.nodes.forEach((node, idx) => {
      const rig = buildProceduralNodeRig(node, idx);
      topologyWorld.add(rig.root);
      nodeRigs.set(node.id, rig);
      nodeHitProxies.push(rig.hitProxy);
    });

    // Curved 3D network link conduits
    const linkVisuals: LinkVisual[] = [];
    TOPOLOGY_LINKS.forEach((lnk) => {
      const srcRig = nodeRigs.get(lnk.source);
      const dstRig = nodeRigs.get(lnk.target);
      if (!srcRig || !dstRig) return;

      const p0 = srcRig.basePosition.clone();
      const p2 = dstRig.basePosition.clone();
      const mid = p0.clone().add(p2).multiplyScalar(0.5);
      const dist = p0.distanceTo(p2);
      mid.y += Math.min(2.6, 0.55 + dist * 0.11);

      const curve = new THREE.CatmullRomCurve3([p0, mid, p2]);
      const points = curve.getPoints(36);
      const lineGeo = new THREE.BufferGeometry().setFromPoints(points);
      const baseMat = new THREE.LineBasicMaterial({
        color: '#00E5FF',
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
      });
      const baseLine = new THREE.Line(lineGeo, baseMat);
      topologyWorld.add(baseLine);

      const tubeGeo = new THREE.TubeGeometry(curve, 32, 0.062, 6, false);
      const laserMat = new THREE.MeshBasicMaterial({
        color: '#FF2A55',
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const laserTube = new THREE.Mesh(tubeGeo, laserMat);
      laserTube.visible = false;
      topologyWorld.add(laserTube);

      linkVisuals.push({
        id: lnk.id,
        sourceId: lnk.source,
        targetId: lnk.target,
        curve,
        baseLine,
        baseMat,
        laserTube,
        laserMat,
      });
    });

    // Instanced traveling telemetry packets across internal links
    const packetsPerLink = 8;
    const totalPackets = linkVisuals.length * packetsPerLink;
    const packetGeo = new THREE.SphereGeometry(0.085, 8, 8);
    const packetMat = new THREE.MeshBasicMaterial({
      color: '#FFFFFF',
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const packetMesh = new THREE.InstancedMesh(packetGeo, packetMat, totalPackets);
    packetMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    topologyWorld.add(packetMesh);

    const packets: PacketParticle[] = [];
    for (let li = 0; li < linkVisuals.length; li++) {
      for (let k = 0; k < packetsPerLink; k++) {
        packets.push({
          linkIndex: li,
          t: (k / packetsPerLink + li * 0.13) % 1,
          speed: 0.22 + ((li * 17 + k * 7) % 10) * 0.015,
          direction: k % 2 === 0 ? 1 : -1,
        });
      }
    }

    // Shared 3D Mitigation Particle Dispersion Burst Pool
    const maxBurstParticles = 180;
    const burstGeo = new THREE.SphereGeometry(0.085, 6, 6);
    const burstMat = new THREE.MeshBasicMaterial({
      color: '#FFFFFF',
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const burstMesh = new THREE.InstancedMesh(burstGeo, burstMat, maxBurstParticles);
    burstMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    burstMesh.count = 0;
    scene.add(burstMesh);

    const activeBursts: BurstParticle[] = [];
    let lastMitigationNonce = socStateRef.current.mitigationEventNonce;

    const spawnMitigationBurst = (nodeIds: string[], hubId: string | null) => {
      activeBursts.length = 0;
      const colEmerald = new THREE.Color('#10B981');
      const colCyan = new THREE.Color('#00E5FF');

      if (viewModeRef.current === 'global' && hubId) {
        const hubRig = globeWorld.hubRigs.get(hubId);
        if (hubRig) {
          hubRig.shieldProgress = 1.0;
          const worldOrigin = hubRig.surfacePos
            .clone()
            .applyAxisAngle(_upVec, globeWorld.spinGroup.rotation.y);
          for (let i = 0; i < 96 && activeBursts.length < maxBurstParticles; i++) {
            const theta = Math.random() * Math.PI * 2;
            const phi = Math.acos(2 * Math.random() - 1);
            const speed = 1.8 + Math.random() * 3.8;
            activeBursts.push({
              pos: worldOrigin.clone(),
              vel: new THREE.Vector3(
                Math.sin(phi) * Math.cos(theta) * speed,
                Math.cos(phi) * speed,
                Math.sin(phi) * Math.sin(theta) * speed,
              ),
              life: 0,
              maxLife: 0.8 + Math.random() * 0.55,
              color: i % 2 === 0 ? colEmerald : colCyan,
            });
          }
        }
      }

      const targets = nodeIds.length > 0 ? nodeIds : ['sentinel-core'];
      const perNode = Math.max(14, Math.floor(maxBurstParticles / Math.max(1, targets.length)));

      targets.forEach((id) => {
        const rig = nodeRigs.get(id);
        if (!rig) return;
        rig.shieldProgress = 1.0;
        if (viewModeRef.current !== 'topology') return;
        for (let i = 0; i < perNode && activeBursts.length < maxBurstParticles; i++) {
          const theta = Math.random() * Math.PI * 2;
          const phi = Math.acos(2 * Math.random() - 1);
          const speed = 2.4 + Math.random() * 4.4;
          activeBursts.push({
            pos: rig.basePosition.clone(),
            vel: new THREE.Vector3(
              Math.sin(phi) * Math.cos(theta) * speed,
              Math.abs(Math.cos(phi)) * speed + 0.8,
              Math.sin(phi) * Math.sin(theta) * speed,
            ),
            life: 0,
            maxLife: 0.8 + Math.random() * 0.5,
            color: i % 2 === 0 ? colEmerald : colCyan,
          });
        }
      });
    };

    // OrbitControls + Exponentially Damped Zero-Fight CameraRig
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.065;
    controls.rotateSpeed = 0.72;
    controls.zoomSpeed = 0.85;
    controls.enablePan = false;
    controls.minDistance = 14.5;
    controls.maxDistance = 80;
    controls.maxPolarAngle = Math.PI * 0.92;
    controls.target.set(0, 0, 0);

    const cameraRig = new CameraRig(camera, controls);
    cameraRigRef.current = cameraRig;

    // Accurate raycasting across both 3D worlds
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let pointerDownX = 0;
    let pointerDownY = 0;
    let currentHoveredKey: string | null = null;

    const pickTarget = (
      clientX: number,
      clientY: number,
    ): { kind: 'topology' | 'geo'; id: string } | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return null;
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);

      if (viewModeRef.current === 'global') {
        const hits = raycaster.intersectObjects(globeWorld.hitProxies, false);
        const hubId = hits[0]?.object?.userData?.hubId as string | undefined;
        return hubId ? { kind: 'geo', id: hubId } : null;
      }

      const hits = raycaster.intersectObjects(nodeHitProxies, false);
      const nodeId = hits[0]?.object?.userData?.nodeId as string | undefined;
      return nodeId ? { kind: 'topology', id: nodeId } : null;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (cameraRig.userInteracting) return;
      const picked = pickTarget(e.clientX, e.clientY);
      const key = picked ? `${picked.kind}:${picked.id}` : null;
      renderer.domElement.style.cursor = picked ? 'pointer' : 'grab';
      if (key !== currentHoveredKey) {
        currentHoveredKey = key;
        if (!picked) {
          onHoverNodeRef.current(null);
        } else {
          onHoverNodeRef.current({
            kind: picked.kind,
            id: picked.id,
            screenX: e.clientX,
            screenY: e.clientY,
          });
        }
      } else if (picked) {
        onHoverNodeRef.current({
          kind: picked.kind,
          id: picked.id,
          screenX: e.clientX,
          screenY: e.clientY,
        });
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownX = e.clientX;
      pointerDownY = e.clientY;
    };

    const onPointerUp = (e: PointerEvent) => {
      const moved = Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY);
      if (moved > 6) return;
      const picked = pickTarget(e.clientX, e.clientY);
      if (!picked) return;

      if (picked.kind === 'geo') {
        const hub = GEO_HUB_MAP[picked.id];
        if (hub?.type === 'datacenter') {
          // Smooth camera fly-in toward the clicked Data Center beacon, then transition into View B!
          const [fx, fy, fz] = computeGlobeFocusPosition(
            picked.id,
            globeWorld.spinGroup.rotation.y,
            16.2,
          );
          cameraRig.flyTo({ x: fx, y: fy, z: fz }, { x: 0, y: 0, z: 0 }, 5.4);
          if (drillTimerRef.current) window.clearTimeout(drillTimerRef.current);
          drillTimerRef.current = window.setTimeout(() => {
            drillTimerRef.current = null;
            onSelectGeoHubRef.current(picked.id, true);
          }, 340);
        } else {
          onSelectGeoHubRef.current(picked.id, false);
        }
      } else {
        onSelectNodeRef.current(picked.id);
      }
    };

    const onPointerLeave = () => {
      if (currentHoveredKey !== null) {
        currentHoveredKey = null;
        onHoverNodeRef.current(null);
      }
      renderer.domElement.style.cursor = 'grab';
    };

    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointerleave', onPointerLeave);

    const onContextLost = (e: Event) => {
      e.preventDefault();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / Math.max(h, 1);
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
      renderer.setSize(w, h);
      if (composer) composer.setSize(w, h);
      if (bloomPass) bloomPass.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    // Frame-rate-independent 60 FPS loop
    const clock = new THREE.Clock();
    let rafId = 0;
    let disposed = false;
    let smoothThreat = 0;
    let lastAppliedView: SpatialViewMode = 'global';
    let framesSinceTelemetry = 0;
    let telemElapsed = 0;

    const colNominal = new THREE.Color('#00E5FF');
    const colSky = new THREE.Color('#38BDF8');
    const colAmber = new THREE.Color('#F59E0B');
    const colCrimson = new THREE.Color('#FF2A55');
    const colEmerald = new THREE.Color('#10B981');
    const colDimmed = new THREE.Color('#1E293B');

    function tick() {
      if (disposed) return;
      rafId = window.requestAnimationFrame(tick);

      const rawDelta = clock.getDelta();
      const dt = Math.min(rawDelta, 0.05);
      const elapsed = clock.elapsedTime;

      const state = socStateRef.current;
      const policy = adminPolicyRef.current;
      const currentView = viewModeRef.current;
      const activeScenario = state.activeScenarioId ? ATTACK_SCENARIOS[state.activeScenarioId] : null;

      // Sync world visibility & OrbitControls constraints on view switch
      if (currentView !== lastAppliedView) {
        lastAppliedView = currentView;
        if (currentView === 'global') {
          globeWorld.root.visible = true;
          topologyWorld.visible = false;
          controls.enablePan = false;
          controls.minDistance = 14.5;
          controls.maxDistance = 80;
          controls.maxPolarAngle = Math.PI * 0.92;
          scene.fog = globalFog;
        } else {
          globeWorld.root.visible = false;
          topologyWorld.visible = true;
          controls.enablePan = true;
          controls.minDistance = 8;
          controls.maxDistance = 56;
          controls.maxPolarAngle = Math.PI * 0.475;
          scene.fog = topologyFog;
        }
      }

      // Sync Geo-IP Blocklist attribute buffer when modified
      const blockedKey = policy.blockedCountries.join(',');
      if (blockedKey !== lastBlockedKey) {
        lastBlockedKey = blockedKey;
        globeWorld.updateBlockedCountries(policy.blockedCountries);
      }

      // Trigger mitigation shield dome & particle dispersion burst
      if (state.mitigationEventNonce !== lastMitigationNonce) {
        lastMitigationNonce = state.mitigationEventNonce;
        spawnMitigationBurst(state.mitigationTargetIds, state.mitigationHubId);
      }

      // Smooth threat intensity
      const targetThreat =
        state.threatLevel === 'CRITICAL BREACH'
          ? 1.0
          : state.threatLevel === 'ELEVATED'
            ? 0.45
            : 0.0;
      smoothThreat += (targetThreat - smoothThreat) * (1 - Math.exp(-3.4 * dt));

      // Exponentially damped camera flight + OrbitControls update
      cameraRig.update(dt);
      controls.update();

      // Parallax starfield drift
      nearStars.rotation.y += dt * 0.008;
      farStars.rotation.y -= dt * 0.004;

      // Emit throttled camera coordinate & FPS telemetry (~4 Hz)
      framesSinceTelemetry += 1;
      telemElapsed += rawDelta;
      if (telemElapsed >= 0.28) {
        const fps = Math.min(144, Math.max(24, Math.round(framesSinceTelemetry / telemElapsed)));
        framesSinceTelemetry = 0;
        telemElapsed = 0;
        if (onTelemetryRef.current) {
          const dist = camera.position.length();
          const localCam = camera.position
            .clone()
            .applyAxisAngle(_upVec, -globeWorld.spinGroup.rotation.y);
          const [lat, lon] = vector3ToLatLon(localCam.x, localCam.y, localCam.z);
          const altitudeKm =
            currentView === 'global'
              ? Math.max(420, Math.round(((dist - GLOBE_RADIUS) / GLOBE_RADIUS) * EARTH_RADIUS_KM))
              : Math.max(12, Math.round(dist * 18));
          onTelemetryRef.current({ lat, lon, altitudeKm, fps });
        }
      }

      // =======================================================================
      // ANIMATE WORLD A: REAL-WORLD 3D GLOBAL THREAT MAP
      // =======================================================================
      if (currentView === 'global') {
        const idleLongEnough = performance.now() - cameraRig.lastUserInteractionMs > 2800;
        if (policy.autoRotateGlobe && !cameraRig.userInteracting && !cameraRig.isFlying && idleLongEnough) {
          const spinRate = activeScenario ? 0.018 : 0.048;
          globeWorld.spinGroup.rotation.y += dt * spinRate;
        }
        globeSpinYRef.current = globeWorld.spinGroup.rotation.y;

        // Real-time solar day/night terminator direction
        const sunDir = computeRealTimeSunDirection(new Date(), globeWorld.spinGroup.rotation.y);
        globeWorld.earthMat.uniforms.uSunDir.value.copy(sunDir);
        globeWorld.earthMat.uniforms.uThreat.value = smoothThreat;

        // Atmosphere & posture rings
        const postureBoost =
          policy.defensePosture === 'lockdown'
            ? 1.3
            : policy.defensePosture === 'zero-trust'
              ? 1.12
              : 0.94;
        globeWorld.atmosphereMat.uniforms.uThreatIntensity.value = smoothThreat;
        globeWorld.atmosphereMat.uniforms.uPostureBoost.value = postureBoost;
        globeWorld.atmosphereMat.uniforms.uSunDir.value.copy(sunDir);

        globeWorld.outerPostureRing.rotation.z = elapsed * 0.14;
        globeWorld.outerPostureRingMat.opacity =
          policy.defensePosture === 'lockdown'
            ? 0.34
            : policy.defensePosture === 'zero-trust'
              ? 0.2
              : 0.08;
        globeWorld.outerPostureRingMat.color.set(
          policy.defensePosture === 'lockdown' ? '#10B981' : '#00E5FF',
        );

        // Perimeter geodesic shield visibility when Lockdown or Geo-IP blocks active
        const hasBlocks = policy.blockedCountries.length > 0;
        const targetPerimeterOpacity =
          policy.defensePosture === 'lockdown' ? 0.085 : hasBlocks ? 0.05 : 0.0;
        globeWorld.perimeterShieldMat.opacity +=
          (targetPerimeterOpacity - globeWorld.perimeterShieldMat.opacity) *
          (1 - Math.exp(-4 * dt));

        // Batched hundreds of laser trails
        globeWorld.arcTrailMat.uniforms.uTime.value = elapsed;
        globeWorld.arcTrailMat.uniforms.uDensity.value = policy.packetDensity;
        globeWorld.arcTrailMat.uniforms.uThreat.value = smoothThreat;

        // Orbital reconnaissance satellites
        globeWorld.satellites.forEach((sat) => {
          const angle = elapsed * sat.speed + sat.phase;
          sat.craftGroup.position.set(
            Math.cos(angle) * sat.radius,
            0,
            Math.sin(angle) * sat.radius,
          );
          sat.craftGroup.rotation.y = -angle;
        });

        // Floating 3D breach callout tag (LAT/LON · ASN · Gbps)
        globeWorld.setBreachCallout(
          policy.show3dLabels ? activeScenario : null,
          state.metrics.globalTrafficGbps,
        );

        // Rebuild dynamic attack strike tubes when scenario, blocklist, or Data Localization Lock changes
        const desiredArcKey = `${state.activeScenarioId ?? 'none'}|${blockedKey}|${policy.dataLocalizationLock ? 'loc1' : 'loc0'}`;
        if (desiredArcKey !== dynamicGlobeArcKey) {
          dynamicGlobeArcKey = desiredArcKey;
          rebuildDynamicGlobeArcs(
            state.activeScenarioId,
            policy.blockedCountries,
            policy.dataLocalizationLock,
          );
        }

        const attackOrigins = activeScenario
          ? new Set([activeScenario.originHubId, ...activeScenario.secondaryOriginHubIds])
          : new Set<string>();
        const targetHubIds = new Set<string>();
        if (activeScenario) {
          targetHubIds.add(activeScenario.targetHubId);
          if (activeScenario.secondaryTargetHubId) {
            targetHubIds.add(activeScenario.secondaryTargetHubId);
          }
        }
        const blockedSet = new Set(policy.blockedCountries);

        // Animate Data Centers & Origin Hubs
        globeWorld.hubRigs.forEach((hubRig, hubId) => {
          const isDc = hubRig.hub.type === 'datacenter';
          const isTarget = targetHubIds.has(hubId);
          const isOrigin = attackOrigins.has(hubId);
          const isBlocked = !isDc && blockedSet.has(hubRig.hub.countryCode);
          const isSelected =
            hubId === selectedGeoHubIdRef.current ||
            hubId === highlightedHubIdRef.current ||
            currentHoveredKey === `geo:${hubId}`;

          hubRig.labelSprite.visible = policy.show3dLabels && (isDc || isOrigin || isSelected || isBlocked);

          let targetCol = isDc ? colNominal : colSky;
          if (isBlocked) {
            targetCol = colCrimson;
          } else if (isTarget || isOrigin) {
            targetCol = activeScenario?.isFalsePositive ? colAmber : colCrimson;
          } else if (isDc && policy.defensePosture === 'lockdown') {
            targetCol = colEmerald;
          }

          hubRig.beaconMat.color.lerp(targetCol, 1 - Math.exp(-5 * dt));
          hubRig.beaconMat.emissive.lerp(targetCol, 1 - Math.exp(-5 * dt));
          hubRig.ringMat.color.lerp(targetCol, 1 - Math.exp(-5 * dt));
          hubRig.pulseRingMat.color.lerp(targetCol, 1 - Math.exp(-5 * dt));

          const pulse = 0.5 + 0.5 * Math.sin(elapsed * (isTarget ? 6.5 : 2.6) + hubRig.hub.lat);
          hubRig.beaconMat.emissiveIntensity = isTarget
            ? 1.15 + pulse * 0.65
            : isSelected
              ? 1.2
              : isDc
                ? 0.92
                : 0.72;

          if (hubRig.beamMat) {
            hubRig.beamMat.uniforms.uTime.value = elapsed;
            hubRig.beamMat.uniforms.uColor.value.copy(hubRig.beaconMat.color);
            hubRig.beamMat.uniforms.uIntensity.value = isTarget ? 1.45 : isSelected ? 1.25 : 0.95;
          }

          // Continuous sonar ring on Data Centers
          const sonar = (elapsed * (isDc ? 0.55 : 0.35) + Math.abs(hubRig.hub.lon) * 0.01) % 1;
          const sonarScale = 1 + sonar * (isDc ? 1.85 : 1.15);
          hubRig.pulseRing.scale.set(sonarScale, sonarScale, 1);
          hubRig.pulseRingMat.opacity = (1 - sonar) * (isDc ? 0.48 : 0.22);

          // Expanding crimson shockwaves on attacked Data Center or active origins
          if (isTarget || isOrigin) {
            hubRig.shockwaveRings.forEach((sw, si) => {
              sw.visible = true;
              const phase = (elapsed * (isTarget ? 1.1 : 0.72) + si * 0.333) % 1;
              const sc = 0.9 + phase * (isTarget ? 3.8 : 2.3);
              sw.scale.set(sc, sc, 1);
              const mat = sw.material as THREE.MeshBasicMaterial;
              mat.color.copy(targetCol);
              mat.opacity = (1 - phase) * (isTarget ? 0.74 : 0.45);
            });
          } else {
            hubRig.shockwaveRings.forEach((sw) => {
              sw.visible = false;
            });
          }

          // Hexagonal Defense Shield Dome on Protected Data Centers
          if (hubRig.shieldDome && hubRig.shieldMaterial) {
            if (hubRig.shieldProgress > 0.01) {
              hubRig.shieldProgress = Math.max(0, hubRig.shieldProgress - dt * 0.34);
            }
            const postureDomeFloor = policy.defensePosture === 'lockdown' ? 0.4 : 0;
            const domeOp = Math.max(postureDomeFloor, hubRig.shieldProgress * 0.9);
            if (domeOp > 0.02) {
              hubRig.shieldDome.visible = true;
              hubRig.shieldDome.rotation.y = elapsed * 0.45;
              hubRig.shieldMaterial.uniforms.uTime.value = elapsed;
              hubRig.shieldMaterial.uniforms.uOpacity.value = domeOp;
            } else {
              hubRig.shieldDome.visible = false;
            }
          }
        });

        // Pulse dynamic attack strike tubes & deflection rings
        dynamicGlobeArcs.forEach((a, idx) => {
          const p = 0.55 + 0.38 * Math.sin(elapsed * 7.2 + idx);
          a.mat.opacity = a.blocked ? p * 0.68 : p;
          if (a.deflectRing) {
            const drScale = 0.85 + 0.35 * Math.sin(elapsed * 9.0 + idx);
            a.deflectRing.scale.set(drScale, drScale, 1);
          }
        });

        // Update InstancedMesh baseline plasma packets
        const activePacketCap = Math.min(
          globeWorld.packets.length,
          Math.max(24, Math.floor(globeWorld.packets.length * Math.min(1, policy.packetDensity / 1.35))),
        );
        globeWorld.packetMesh.count = activePacketCap;

        for (let i = 0; i < activePacketCap; i++) {
          const pkt = globeWorld.packets[i];
          const pArc = globeWorld.packetArcs[pkt.arcIndex];
          const arcBlocked = !pArc.isBackbone && blockedSet.has(pArc.countryCode);
          const maxT = arcBlocked ? 0.84 : 1.0;

          pkt.t += dt * pkt.speed * pkt.direction * (0.7 + policy.packetDensity * 0.42);
          if (pkt.t > maxT) pkt.t -= maxT;
          if (pkt.t < 0) pkt.t += maxT;

          pArc.curve.getPoint(pkt.t, _scratchPos);
          const sc = pArc.isBackbone ? 1.08 : 0.88;
          _scratchScale.set(sc, sc, sc);
          _scratchMat4.compose(_scratchPos, _scratchQuat, _scratchScale);
          globeWorld.packetMesh.setMatrixAt(i, _scratchMat4);
          globeWorld.packetMesh.setColorAt(
            i,
            arcBlocked ? colCrimson : pArc.isBackbone ? colNominal : colSky,
          );
        }
        globeWorld.packetMesh.instanceMatrix.needsUpdate = true;
        if (globeWorld.packetMesh.instanceColor) {
          globeWorld.packetMesh.instanceColor.needsUpdate = true;
        }

        // High-velocity attack plasma packets
        if (dynamicGlobeArcs.length > 0 && activeScenario) {
          const count = Math.min(
            globeWorld.attackPackets.length,
            Math.max(18, Math.round(36 * policy.packetDensity)),
          );
          globeWorld.attackPacketMesh.count = count;
          const strikeCol = activeScenario.isFalsePositive ? colAmber : colCrimson;
          for (let i = 0; i < count; i++) {
            const ap = globeWorld.attackPackets[i];
            const arcObj = dynamicGlobeArcs[ap.arcSlot % dynamicGlobeArcs.length];
            ap.t = (ap.t + dt * ap.speed) % 1.0;
            arcObj.curve.getPoint(ap.t, _scratchPos);
            const s = 1.12 + 0.25 * Math.sin(elapsed * 9 + i);
            _scratchScale.set(s, s, s);
            _scratchMat4.compose(_scratchPos, _scratchQuat, _scratchScale);
            globeWorld.attackPacketMesh.setMatrixAt(i, _scratchMat4);
            globeWorld.attackPacketMesh.setColorAt(i, strikeCol);
          }
          globeWorld.attackPacketMesh.instanceMatrix.needsUpdate = true;
          if (globeWorld.attackPacketMesh.instanceColor) {
            globeWorld.attackPacketMesh.instanceColor.needsUpdate = true;
          }
        } else {
          globeWorld.attackPacketMesh.count = 0;
        }
      } else {
        // =====================================================================
        // ANIMATE WORLD B: INTERNAL ENTERPRISE 3D NETWORK TOPOLOGY
        // =====================================================================
        floorMaterial.uniforms.uTime.value = elapsed;
        floorMaterial.uniforms.uThreatIntensity.value = smoothThreat;
        floorMaterial.uniforms.uRadarEnabled.value = policy.showRadarSweep ? 1.0 : 0.0;

        const attackSet = new Set(state.attackLinkIds);
        const severedSet = new Set(state.severedLinkIds);
        const isFalsePos = activeScenario?.isFalsePositive ?? false;

        state.nodes.forEach((nodeData) => {
          const rig = nodeRigs.get(nodeData.id);
          if (!rig) return;

          rig.labelSprite.visible = policy.show3dLabels;

          const bob = Math.sin(elapsed * 1.45 + rig.phaseOffset) * 0.08;
          rig.bodyGroup.position.y = nodeData.position[1] + bob;

          if (rig.spinCore) {
            const spinRate = nodeData.status === 'critical' ? 1.75 : 0.52;
            rig.spinCore.rotation.y += dt * spinRate;
            rig.spinCore.rotation.x += dt * (spinRate * 0.42);
          }
          if (rig.outerCage) {
            rig.outerCage.rotation.y -= dt * 0.34;
          }

          rig.orbitRings.forEach((ring, ri) => {
            const dir = ri % 2 === 0 ? 1 : -1;
            ring.rotation.z += dt * 0.44 * dir;
            ring.rotation.y += dt * 0.25 * -dir;
          });

          const targetCol =
            policy.defensePosture === 'lockdown' && nodeData.status === 'healthy'
              ? STATUS_COLORS.shielded
              : STATUS_COLORS[nodeData.status];
          const colorLerp = 1 - Math.exp(-5.0 * dt);

          const isCritical = nodeData.status === 'critical';
          const isWarning = nodeData.status === 'warning';
          const pulse = isCritical
            ? 0.5 + 0.5 * Math.sin(elapsed * 7.2 + rig.phaseOffset)
            : isWarning
              ? 0.5 + 0.5 * Math.sin(elapsed * 4.0 + rig.phaseOffset)
              : 0.5 + 0.5 * Math.sin(elapsed * 1.8 + rig.phaseOffset);

          const isNeuralCore = nodeData.id === 'sentinel-core';
          rig.emissiveMaterials.forEach((mat, mi) => {
            mat.color.lerp(targetCol, colorLerp);
            mat.emissive.lerp(targetCol, colorLerp);
            if (isNeuralCore && mi === 1) {
              mat.emissiveIntensity = isCritical ? 0.55 + pulse * 0.32 : 0.38 + pulse * 0.08;
            } else {
              mat.emissiveIntensity = isCritical
                ? (isNeuralCore ? 0.96 : 1.25) + pulse * 0.55
                : isWarning
                  ? 1.05 + pulse * 0.32
                  : (isNeuralCore ? 0.78 : 0.98) + pulse * 0.14;
            }
          });

          rig.wireframeMaterials.forEach((mat) => {
            mat.color.lerp(targetCol, colorLerp);
          });
          rig.floorRingMat.color.lerp(targetCol, colorLerp);
          rig.floorRingMat.opacity = isCritical ? 0.55 + pulse * 0.32 : 0.34;

          const isSelected = nodeData.id === selectedNodeIdRef.current;
          const isHighlighted = nodeData.id === highlightedNodeIdRef.current;
          const isHovered = currentHoveredKey === `topology:${nodeData.id}`;
          const selMat = rig.selectionRing.material as THREE.MeshBasicMaterial;
          const targetSelOpacity = isSelected || isHighlighted ? 0.88 : isHovered ? 0.45 : 0.0;
          selMat.opacity += (targetSelOpacity - selMat.opacity) * (1 - Math.exp(-10 * dt));
          selMat.color.copy(isHighlighted ? colAmber : isSelected ? targetCol : colNominal);

          // Compromise warning dome + expanding shockwave rings
          if (isCritical || isWarning) {
            rig.warningDome.visible = true;
            rig.warningDome.rotation.y -= dt * 0.8;
            rig.warningMaterial.uniforms.uTime.value = elapsed;
            rig.warningMaterial.uniforms.uColor.value.copy(targetCol);
            rig.warningMaterial.uniforms.uOpacity.value = isCritical ? 0.74 : 0.46;

            rig.shockwaveRings.forEach((sw, si) => {
              sw.visible = true;
              const wavePhase = (elapsed * (isCritical ? 0.95 : 0.55) + si * 0.5) % 1;
              const scale = 0.85 + wavePhase * 3.1;
              sw.scale.set(scale, scale, 1);
              const swMat = sw.material as THREE.MeshBasicMaterial;
              swMat.color.copy(targetCol);
              swMat.opacity = (1 - wavePhase) * (isCritical ? 0.56 : 0.34);
            });
          } else {
            rig.warningDome.visible = false;
            rig.shockwaveRings.forEach((sw) => {
              sw.visible = false;
            });
          }

          // Emerald Hexagonal Defense Shield Dome
          const isShielded =
            nodeData.status === 'shielded' ||
            (policy.defensePosture === 'lockdown' && nodeData.status === 'healthy');
          if (rig.shieldProgress > 0.01) {
            rig.shieldProgress = Math.max(0, rig.shieldProgress - dt * 0.36);
          }
          const targetDomeOpacity =
            rig.shieldProgress > 0.02
              ? Math.min(0.95, 0.36 + rig.shieldProgress * 0.64)
              : isShielded
                ? 0.36
                : 0.0;

          if (targetDomeOpacity > 0.01) {
            rig.shieldDome.visible = true;
            rig.shieldDome.rotation.y = elapsed * 0.42;
            const expandScale =
              rig.shieldProgress > 0.65 ? 0.72 + (1 - rig.shieldProgress) * 0.8 : 1.0;
            rig.shieldDome.scale.setScalar(expandScale);
            rig.shieldMaterial.uniforms.uTime.value = elapsed;
            rig.shieldMaterial.uniforms.uOpacity.value = targetDomeOpacity;
          } else {
            rig.shieldDome.visible = false;
          }
        });

        // Update link conduits & attack laser tubes
        linkVisuals.forEach((lv, idx) => {
          const isAttacked = attackSet.has(lv.id);
          const isSevered = severedSet.has(lv.id);

          if (isAttacked) {
            lv.laserTube.visible = true;
            const laserCol = isFalsePos ? colAmber : colCrimson;
            lv.laserMat.color.copy(laserCol);
            lv.laserMat.opacity = 0.44 + 0.34 * Math.sin(elapsed * 8.0 + idx);
            lv.baseMat.color.copy(laserCol);
            lv.baseMat.opacity = 0.66;
          } else if (isSevered) {
            lv.laserTube.visible = false;
            lv.baseMat.color.copy(colDimmed);
            lv.baseMat.opacity = 0.14;
          } else {
            lv.laserTube.visible = false;
            lv.baseMat.color.lerp(
              policy.defensePosture === 'lockdown' ? colEmerald : colNominal,
              1 - Math.exp(-4 * dt),
            );
            lv.baseMat.opacity = 0.24;
          }
        });

        // Update InstancedMesh traveling packets
        const activeCap = Math.min(
          packets.length,
          Math.max(18, Math.floor(packets.length * Math.min(1, policy.packetDensity / 1.15))),
        );
        packetMesh.count = activeCap;

        for (let i = 0; i < activeCap; i++) {
          const pkt = packets[i];
          const lv = linkVisuals[pkt.linkIndex];
          const isAttacked = attackSet.has(lv.id);
          const isSevered = severedSet.has(lv.id);

          if (isSevered) {
            _scratchScale.set(0, 0, 0);
            _scratchMat4.compose(_scratchPos2.set(0, -50, 0), _scratchQuat, _scratchScale);
            packetMesh.setMatrixAt(i, _scratchMat4);
            continue;
          }

          const speedBoost = isAttacked ? (isFalsePos ? 1.85 : 3.1) : 1.0;
          pkt.t += dt * pkt.speed * speedBoost * pkt.direction * policy.packetDensity;
          if (pkt.t > 1) pkt.t -= 1;
          if (pkt.t < 0) pkt.t += 1;

          lv.curve.getPoint(pkt.t, _scratchPos);
          const s = isAttacked ? 1.52 : 0.92;
          _scratchScale.set(s, s, s);
          _scratchMat4.compose(_scratchPos, _scratchQuat, _scratchScale);
          packetMesh.setMatrixAt(i, _scratchMat4);

          if (isAttacked) {
            _scratchColor.copy(isFalsePos ? colAmber : colCrimson);
          } else {
            _scratchColor.copy(policy.defensePosture === 'lockdown' ? colEmerald : colNominal);
          }
          packetMesh.setColorAt(i, _scratchColor);
        }
        packetMesh.instanceMatrix.needsUpdate = true;
        if (packetMesh.instanceColor) {
          packetMesh.instanceColor.needsUpdate = true;
        }
      }

      // =======================================================================
      // SHARED MITIGATION SHIELD PARTICLE DISPERSION BURSTS
      // =======================================================================
      if (activeBursts.length > 0) {
        let aliveCount = 0;
        for (let i = 0; i < activeBursts.length; i++) {
          const b = activeBursts[i];
          b.life += dt;
          if (b.life >= b.maxLife) continue;

          b.pos.addScaledVector(b.vel, dt);
          b.vel.multiplyScalar(Math.exp(-1.9 * dt));
          const progress = b.life / b.maxLife;
          const sc = (1 - progress) * 1.45;
          _scratchScale.set(sc, sc, sc);
          _scratchMat4.compose(b.pos, _scratchQuat, _scratchScale);
          burstMesh.setMatrixAt(aliveCount, _scratchMat4);
          burstMesh.setColorAt(aliveCount, b.color);
          activeBursts[aliveCount] = b;
          aliveCount += 1;
        }
        activeBursts.length = aliveCount;
        burstMesh.count = aliveCount;
        burstMesh.instanceMatrix.needsUpdate = true;
        if (burstMesh.instanceColor) {
          burstMesh.instanceColor.needsUpdate = true;
        }
      } else if (burstMesh.count !== 0) {
        burstMesh.count = 0;
      }

      if (composer) {
        composer.render();
      } else {
        renderer.render(scene, camera);
      }
    }

    rafId = window.requestAnimationFrame(tick);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      if (drillTimerRef.current) {
        window.clearTimeout(drillTimerRef.current);
        drillTimerRef.current = null;
      }
      window.removeEventListener('resize', handleResize);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointerleave', onPointerLeave);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);

      cameraRig.dispose();
      cameraRigRef.current = null;
      controls.dispose();
      clearDynamicGlobeArcs();
      globeWorld.dispose();

      if (composer) {
        composer.renderTarget1.dispose();
        composer.renderTarget2.dispose();
      }
      if (bloomPass) {
        bloomPass.dispose();
      }
      envTarget.dispose();

      nearStars.geometry.dispose();
      (nearStars.material as THREE.Material).dispose();
      farStars.geometry.dispose();
      (farStars.material as THREE.Material).dispose();

      topologyWorld.traverse((obj) => {
        if (
          (obj as THREE.Mesh).isMesh ||
          (obj as THREE.Line).isLine ||
          (obj as THREE.Sprite).isSprite
        ) {
          const renderable = obj as THREE.Mesh;
          renderable.geometry?.dispose();
          const mat = renderable.material;
          if (mat) {
            const mats = Array.isArray(mat) ? mat : [mat];
            mats.forEach((m) => {
              if ('map' in m && m.map instanceof THREE.Texture) {
                m.map.dispose();
              }
              m.dispose();
            });
          }
        }
      });

      burstGeo.dispose();
      burstMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      ref={mountRef}
      data-testid="spatial-3d-canvas"
      className="fixed inset-0 z-0 h-full w-full overflow-hidden bg-[#03060C]"
      aria-label="SentinelCore 3D Spatial Command Canvas"
    />
  );
}
