import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import {
  GEO_HUB_MAP,
  GLOBE_CAMERA_PRESETS,
  latLonToVector3,
} from '../data/geoData';
import { ATTACK_SCENARIOS, CAMERA_PRESETS, TOPOLOGY_LINKS } from '../data/topology';
import {
  buildGeoArcCurve,
  buildGlobeWorld,
  computeGlobeFocusPosition,
  type DynamicAttackArcVisual,
} from '../scene/globeBuilder';
import { buildProceduralNodeRig, STATUS_COLORS, type NodeRig } from '../scene/nodeBuilders';
import { createHoloFloorMaterial } from '../scene/shaders';
import type {
  AdminPolicySettings,
  CameraPresetId,
  GlobeCameraPresetId,
  HoverNodeInfo,
  SocState,
  SpatialViewMode,
} from '../types/soc';

interface TopologyCanvasProps {
  viewMode: SpatialViewMode;
  socState: SocState;
  adminPolicy: AdminPolicySettings;
  selectedNodeId: string | null;
  selectedGeoHubId: string | null;
  focusGeoHubId: string | null;
  focusGeoNonce: number;
  cameraPreset: CameraPresetId;
  cameraPresetNonce: number;
  globeCameraPreset: GlobeCameraPresetId;
  globeCameraNonce: number;
  onSelectNode: (nodeId: string) => void;
  onSelectGeoHub: (hubId: string, drillDown: boolean) => void;
  onHoverNode: (info: HoverNodeInfo | null) => void;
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

// Reusable scratch objects outside the render loop (zero GC per frame)
const _scratchPos = new THREE.Vector3();
const _scratchPos2 = new THREE.Vector3();
const _scratchScale = new THREE.Vector3();
const _scratchQuat = new THREE.Quaternion();
const _scratchMat4 = new THREE.Matrix4();
const _scratchColor = new THREE.Color();
const _cameraGoalPos = new THREE.Vector3();
const _cameraGoalTarget = new THREE.Vector3();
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
    const minForWidth = 26.2 / (2 * Math.tan((45 * Math.PI) / 360) * Math.max(aspect, 0.38));
    return Math.max(baseDist, Math.min(78, minForWidth));
  }
  return baseDist;
}

export function TopologyCanvas({
  viewMode,
  socState,
  adminPolicy,
  selectedNodeId,
  selectedGeoHubId,
  focusGeoHubId,
  focusGeoNonce,
  cameraPreset,
  cameraPresetNonce,
  globeCameraPreset,
  globeCameraNonce,
  onSelectNode,
  onSelectGeoHub,
  onHoverNode,
}: TopologyCanvasProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const viewModeRef = useRef(viewMode);
  const socStateRef = useRef(socState);
  const adminPolicyRef = useRef(adminPolicy);
  const selectedNodeIdRef = useRef(selectedNodeId);
  const selectedGeoHubIdRef = useRef(selectedGeoHubId);
  const onSelectNodeRef = useRef(onSelectNode);
  const onSelectGeoHubRef = useRef(onSelectGeoHub);
  const onHoverNodeRef = useRef(onHoverNode);
  const globeSpinYRef = useRef(0);

  const cameraRequestRef = useRef<{
    active: boolean;
    position: [number, number, number];
    target: [number, number, number];
  }>({
    active: false,
    position: latLonToVector3(
      GLOBE_CAMERA_PRESETS['global-orbit'].lat,
      GLOBE_CAMERA_PRESETS['global-orbit'].lon,
      GLOBE_CAMERA_PRESETS['global-orbit'].distance,
    ),
    target: [0, 0, 0],
  });

  viewModeRef.current = viewMode;
  socStateRef.current = socState;
  adminPolicyRef.current = adminPolicy;
  selectedNodeIdRef.current = selectedNodeId;
  selectedGeoHubIdRef.current = selectedGeoHubId;
  onSelectNodeRef.current = onSelectNode;
  onSelectGeoHubRef.current = onSelectGeoHub;
  onHoverNodeRef.current = onHoverNode;

  // Smoothly reposition camera whenever switching between Global Map and Internal Topology
  useEffect(() => {
    const w = mountRef.current?.clientWidth || window.innerWidth;
    const h = mountRef.current?.clientHeight || window.innerHeight;
    if (viewMode === 'global') {
      const activeId = socStateRef.current.activeScenarioId;
      if (activeId) {
        const sc = ATTACK_SCENARIOS[activeId];
        cameraRequestRef.current = {
          active: true,
          position: computeGlobeFocusPosition(
            sc.targetHubId,
            globeSpinYRef.current,
            getGlobeResponsiveDistance(29.5, w, h),
          ),
          target: [0, 0, 0],
        };
      } else {
        const preset = GLOBE_CAMERA_PRESETS['global-orbit'];
        const [x, y, z] = latLonToVector3(
          preset.lat,
          preset.lon,
          getGlobeResponsiveDistance(preset.distance, w, h),
        );
        const cosY = Math.cos(globeSpinYRef.current);
        const sinY = Math.sin(globeSpinYRef.current);
        cameraRequestRef.current = {
          active: true,
          position: [x * cosY + z * sinY, y, -x * sinY + z * cosY],
          target: [0, 0, 0],
        };
      }
    } else {
      const preset = CAMERA_PRESETS.overview;
      cameraRequestRef.current = {
        active: true,
        position: preset.position,
        target: preset.target,
      };
    }
  }, [viewMode]);

  // Global Map camera presets
  useEffect(() => {
    if (viewModeRef.current !== 'global' || globeCameraNonce === 0) return;
    const w = mountRef.current?.clientWidth || window.innerWidth;
    const h = mountRef.current?.clientHeight || window.innerHeight;
    if (globeCameraPreset === 'focus-threat') {
      const scenarioId = socStateRef.current.activeScenarioId;
      if (scenarioId) {
        const sc = ATTACK_SCENARIOS[scenarioId];
        cameraRequestRef.current = {
          active: true,
          position: computeGlobeFocusPosition(
            sc.targetHubId,
            globeSpinYRef.current,
            getGlobeResponsiveDistance(29.5, w, h),
          ),
          target: [0, 0, 0],
        };
        return;
      }
    }
    const preset = GLOBE_CAMERA_PRESETS[globeCameraPreset];
    const [x, y, z] = latLonToVector3(
      preset.lat,
      preset.lon,
      getGlobeResponsiveDistance(preset.distance, w, h),
    );
    const cosY = Math.cos(globeSpinYRef.current);
    const sinY = Math.sin(globeSpinYRef.current);
    cameraRequestRef.current = {
      active: true,
      position: [x * cosY + z * sinY, y, -x * sinY + z * cosY],
      target: [0, 0, 0],
    };
  }, [globeCameraPreset, globeCameraNonce]);

  // Focus specific Geo Hub when user clicks a log entry or hub in Live Threat Intel
  useEffect(() => {
    if (!focusGeoHubId || focusGeoNonce === 0 || viewModeRef.current !== 'global') return;
    const w = mountRef.current?.clientWidth || window.innerWidth;
    const h = mountRef.current?.clientHeight || window.innerHeight;
    cameraRequestRef.current = {
      active: true,
      position: computeGlobeFocusPosition(
        focusGeoHubId,
        globeSpinYRef.current,
        getGlobeResponsiveDistance(28.8, w, h),
      ),
      target: [0, 0, 0],
    };
  }, [focusGeoHubId, focusGeoNonce]);

  // Internal Topology camera presets
  useEffect(() => {
    if (viewModeRef.current !== 'topology' || cameraPresetNonce === 0) return;
    if (cameraPreset === 'focus-threat') {
      const scenarioId = socStateRef.current.activeScenarioId;
      if (scenarioId) {
        const entryId = ATTACK_SCENARIOS[scenarioId].entryNodeId;
        const targetNode = socStateRef.current.nodes.find((n) => n.id === entryId);
        if (targetNode) {
          const [x, y, z] = targetNode.position;
          const radialLen = Math.hypot(x, z);
          if (radialLen < 0.5) {
            cameraRequestRef.current = {
              active: true,
              position: [0, 8.8, 14.5],
              target: [x, y, z],
            };
          } else {
            const ux = x / radialLen;
            const uz = z / radialLen;
            cameraRequestRef.current = {
              active: true,
              position: [x + ux * 8.6 - uz * 3.4, y + 6.6, z + uz * 8.6 + ux * 3.4],
              target: [x, y, z],
            };
          }
          return;
        }
      }
      cameraRequestRef.current = {
        active: true,
        position: CAMERA_PRESETS['focus-threat'].position,
        target: CAMERA_PRESETS['focus-threat'].target,
      };
      return;
    }

    const preset = CAMERA_PRESETS[cameraPreset];
    cameraRequestRef.current = {
      active: true,
      position: preset.position,
      target: preset.target,
    };
  }, [cameraPreset, cameraPresetNonce]);

  // Focus internal node when selected in Topology view
  useEffect(() => {
    if (!selectedNodeId || viewModeRef.current !== 'topology') return;
    const node = socStateRef.current.nodes.find((n) => n.id === selectedNodeId);
    if (!node) return;
    const [x, y, z] = node.position;
    const radialLen = Math.hypot(x, z);
    if (radialLen < 0.5) {
      cameraRequestRef.current = {
        active: true,
        position: [0, 8.2, 13.5],
        target: [x, y, z],
      };
      return;
    }
    const ux = x / radialLen;
    const uz = z / radialLen;
    cameraRequestRef.current = {
      active: true,
      position: [x + ux * 7.6 - uz * 2.8, y + 5.8, z + uz * 7.6 + ux * 2.8],
      target: [x, y, z],
    };
  }, [selectedNodeId]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    document.documentElement.setAttribute('data-webgl', isSoftwareGl ? 'software' : 'gpu');

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#04070F');
    scene.fog = new THREE.FogExp2('#04070F', 0.0042);

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 220);
    const initPos = latLonToVector3(
      GLOBE_CAMERA_PRESETS['global-orbit'].lat,
      GLOBE_CAMERA_PRESETS['global-orbit'].lon,
      getGlobeResponsiveDistance(GLOBE_CAMERA_PRESETS['global-orbit'].distance, width, height),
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
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = false;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    // Procedural studio reflections via RoomEnvironment
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    // Post-processing UnrealBloomPass calibrated (threshold 0.72, strength 0.55, radius 0.45)
    // so Central Neural Core stays crisp and geometric without blowing out into a solid white ball
    let composer: EffectComposer | null = null;
    let bloomPass: UnrealBloomPass | null = null;
    if (!isSoftwareGl) {
      composer = new EffectComposer(renderer);
      composer.addPass(new RenderPass(scene, camera));
      bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 0.55, 0.45, 0.72);
      composer.addPass(bloomPass);
    }

    // Balanced cinematic lighting rig
    const hemiLight = new THREE.HemisphereLight('#7DD3FC', '#080D1B', 0.95);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#FFEAD5', 1.32);
    keyLight.position.set(18, 28, 22);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#00E5FF', 0.78);
    rimLight.position.set(-20, 14, -22);
    scene.add(rimLight);

    // Shared Ambient Deep-Space Telemetry Starfield
    const dustCount = isSoftwareGl ? 240 : 620;
    const dustPositions = new Float32Array(dustCount * 3);
    const dustColors = new Float32Array(dustCount * 3);
    const cCyan = new THREE.Color('#00F0FF');
    const cSlate = new THREE.Color('#3B82F6');
    for (let i = 0; i < dustCount; i++) {
      const r = 24 + Math.random() * 44;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      dustPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      dustPositions[i * 3 + 1] = r * Math.cos(phi);
      dustPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

      const mixCol = i % 3 === 0 ? cCyan : cSlate;
      dustColors[i * 3] = mixCol.r;
      dustColors[i * 3 + 1] = mixCol.g;
      dustColors[i * 3 + 2] = mixCol.b;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
    dustGeo.setAttribute('color', new THREE.BufferAttribute(dustColors, 3));
    const dustPoints = new THREE.Points(
      dustGeo,
      new THREE.PointsMaterial({
        size: 0.16,
        vertexColors: true,
        transparent: true,
        opacity: 0.6,
        depthWrite: false,
      }),
    );
    scene.add(dustPoints);

    // =========================================================================
    // VIEW A: Real-World 3D Global Threat Map
    // =========================================================================
    const globeWorld = buildGlobeWorld(renderer.capabilities.getMaxAnisotropy());
    globeWorld.root.visible = viewModeRef.current === 'global';
    scene.add(globeWorld.root);

    let activeGlobeScenarioId: string | null = null;
    let dynamicAttackArcs: DynamicAttackArcVisual[] = [];

    const clearDynamicGlobeArcs = () => {
      dynamicAttackArcs.forEach((arc) => {
        globeWorld.dynamicAttackGroup.remove(arc.tube);
        arc.tube.geometry.dispose();
        arc.mat.dispose();
      });
      dynamicAttackArcs = [];
    };

    const rebuildDynamicGlobeArcs = (scenarioId: string | null) => {
      clearDynamicGlobeArcs();
      if (!scenarioId || !(scenarioId in ATTACK_SCENARIOS)) return;
      const sc = ATTACK_SCENARIOS[scenarioId as keyof typeof ATTACK_SCENARIOS];
      const dstHub = globeWorld.hubRigs.get(sc.targetHubId);
      if (!dstHub) return;

      const origins = [sc.originHubId, ...sc.secondaryOriginHubIds];
      const beamColor = sc.isFalsePositive ? STATUS_COLORS.warning : STATUS_COLORS.critical;
      origins.forEach((origId, idx) => {
        const srcHub = globeWorld.hubRigs.get(origId);
        if (!srcHub) return;
        const curve = buildGeoArcCurve(srcHub.surfacePos, dstHub.surfacePos, 0.45 + idx * 0.25);
        const tubeGeo = new THREE.TubeGeometry(curve, 44, idx === 0 ? 0.08 : 0.055, 8, false);
        const mat = new THREE.MeshBasicMaterial({
          color: beamColor,
          transparent: true,
          opacity: 0.72,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const tube = new THREE.Mesh(tubeGeo, mat);
        globeWorld.dynamicAttackGroup.add(tube);
        dynamicAttackArcs.push({
          sourceHubId: origId,
          targetHubId: sc.targetHubId,
          curve,
          tube,
          mat,
        });
      });
    };

    // =========================================================================
    // VIEW B: Internal Enterprise 3D Network Topology
    // =========================================================================
    const topologyWorld = new THREE.Group();
    topologyWorld.visible = viewModeRef.current === 'topology';
    scene.add(topologyWorld);

    const coreLight = new THREE.PointLight('#00F0FF', 2.4, 24, 1.5);
    coreLight.position.set(0, 3.2, 0);
    topologyWorld.add(coreLight);

    // Holographic floor grid with pulsing radar sweep
    const floorMaterial = createHoloFloorMaterial();
    const floorPlane = new THREE.Mesh(new THREE.PlaneGeometry(72, 72, 1, 1), floorMaterial);
    floorPlane.rotation.x = -Math.PI / 2;
    floorPlane.position.y = 0;
    topologyWorld.add(floorPlane);

    const baseSubFloor = new THREE.Mesh(
      new THREE.CircleGeometry(36, 48),
      new THREE.MeshStandardMaterial({
        color: '#03060E',
        roughness: 0.9,
        metalness: 0.2,
      }),
    );
    baseSubFloor.rotation.x = -Math.PI / 2;
    baseSubFloor.position.y = -0.025;
    topologyWorld.add(baseSubFloor);

    // Build all 9 procedural enterprise nodes
    const nodeRigs = new Map<string, NodeRig>();
    const topologyHitProxies: THREE.Object3D[] = [];
    socStateRef.current.nodes.forEach((node, idx) => {
      const rig = buildProceduralNodeRig(node, idx);
      nodeRigs.set(node.id, rig);
      topologyWorld.add(rig.root);
      topologyHitProxies.push(rig.hitProxy);
    });

    // Curved 3D topology connections
    const linkVisuals: LinkVisual[] = [];
    TOPOLOGY_LINKS.forEach((lnk) => {
      const src = socStateRef.current.nodes.find((n) => n.id === lnk.source);
      const dst = socStateRef.current.nodes.find((n) => n.id === lnk.target);
      if (!src || !dst) return;

      const p0 = new THREE.Vector3(src.position[0], src.position[1], src.position[2]);
      const p2 = new THREE.Vector3(dst.position[0], dst.position[1], dst.position[2]);
      const mid = p0.clone().add(p2).multiplyScalar(0.5);
      const dist = p0.distanceTo(p2);
      mid.y += Math.min(3.4, 1.0 + dist * 0.13);

      const curve = new THREE.CatmullRomCurve3([p0, mid, p2]);
      const pts = curve.getPoints(32);
      const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
      const baseMat = new THREE.LineBasicMaterial({
        color: '#00F0FF',
        transparent: true,
        opacity: 0.3,
        depthWrite: false,
      });
      const baseLine = new THREE.Line(lineGeo, baseMat);
      topologyWorld.add(baseLine);

      const tubeGeo = new THREE.TubeGeometry(curve, 28, 0.068, 6, false);
      const laserMat = new THREE.MeshBasicMaterial({
        color: '#FF2A55',
        transparent: true,
        opacity: 0.0,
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

    // InstancedMesh Data Packets for Internal Topology
    const packetsPerLink = isSoftwareGl ? 7 : 12;
    const totalTopoPackets = linkVisuals.length * packetsPerLink;
    const packetGeo = new THREE.SphereGeometry(0.058, 8, 8);
    const packetMat = new THREE.MeshBasicMaterial({
      color: '#FFFFFF',
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const topoPacketMesh = new THREE.InstancedMesh(packetGeo, packetMat, totalTopoPackets);
    topoPacketMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    topologyWorld.add(topoPacketMesh);

    const topoPackets: PacketParticle[] = [];
    for (let li = 0; li < linkVisuals.length; li++) {
      for (let k = 0; k < packetsPerLink; k++) {
        topoPackets.push({
          linkIndex: li,
          t: (k / packetsPerLink + li * 0.07) % 1,
          speed: 0.16 + ((li * 13 + k * 7) % 11) * 0.015,
          direction: k % 2 === 0 ? 1 : -1,
        });
      }
    }

    // Mitigation Particle Burst Pool (shared across worlds)
    const maxBurstParticles = 180;
    const burstGeo = new THREE.OctahedronGeometry(0.09, 0);
    const burstMat = new THREE.MeshBasicMaterial({
      color: '#FFFFFF',
      transparent: true,
      opacity: 0.95,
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
      const emerald = new THREE.Color('#10B981');
      const cyan = new THREE.Color('#00F0FF');

      if (viewModeRef.current === 'global' && hubId) {
        const hubRig = globeWorld.hubRigs.get(hubId);
        if (hubRig) {
          const worldOrigin = new THREE.Vector3();
          hubRig.anchor.getWorldPosition(worldOrigin);
          for (let i = 0; i < 42; i++) {
            if (activeBursts.length >= maxBurstParticles) activeBursts.shift();
            const dir = new THREE.Vector3(
              Math.random() - 0.5,
              Math.random() - 0.5,
              Math.random() - 0.5,
            )
              .normalize()
              .multiplyScalar(2.4 + Math.random() * 4.2);
            activeBursts.push({
              pos: worldOrigin.clone(),
              vel: dir,
              life: 0,
              maxLife: 0.85 + Math.random() * 0.45,
              color: i % 2 === 0 ? emerald.clone() : cyan.clone(),
            });
          }
        }
        return;
      }

      nodeIds.forEach((nid) => {
        const rig = nodeRigs.get(nid);
        if (!rig) return;
        const origin = rig.basePosition.clone();
        for (let i = 0; i < 24; i++) {
          if (activeBursts.length >= maxBurstParticles) activeBursts.shift();
          const dir = new THREE.Vector3(
            Math.random() - 0.5,
            Math.random() * 0.75 + 0.15,
            Math.random() - 0.5,
          )
            .normalize()
            .multiplyScalar(2.6 + Math.random() * 4.0);
          activeBursts.push({
            pos: origin.clone(),
            vel: dir,
            life: 0,
            maxLife: 0.75 + Math.random() * 0.5,
            color: i % 2 === 0 ? emerald.clone() : cyan.clone(),
          });
        }
      });
    };

    // OrbitControls with zero-fight smooth damping
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0, 0);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.05;
    controls.rotateSpeed = 0.65;
    controls.zoomSpeed = 0.8;
    controls.minDistance = 14.5;
    controls.maxDistance = 84;
    controls.maxPolarAngle = Math.PI - 0.15;
    controls.minPolarAngle = 0.15;
    controls.update();

    let isUserInteracting = false;
    const onControlStart = () => {
      isUserInteracting = true;
      cameraRequestRef.current.active = false;
    };
    const onControlEnd = () => {
      isUserInteracting = false;
    };
    const cancelCameraTransition = () => {
      cameraRequestRef.current.active = false;
    };
    controls.addEventListener('start', onControlStart);
    controls.addEventListener('end', onControlEnd);
    renderer.domElement.addEventListener('wheel', cancelCameraTransition, { passive: true });

    // Dual-World Interactive Raycasting (Hover & Click)
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };
    let hoveredTarget: { kind: 'topology' | 'geo'; id: string } | null = null;
    let lastHoverEmit = 0;

    const pickTarget = (clientX: number, clientY: number): { kind: 'topology' | 'geo'; id: string } | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return null;
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);

      const targets = viewModeRef.current === 'global' ? globeWorld.hitProxies : topologyHitProxies;
      const hits = raycaster.intersectObjects(targets, false);
      if (hits.length === 0) return null;
      const ud = hits[0].object.userData as { kind?: 'topology' | 'geo'; nodeId?: string; hubId?: string };
      if (ud.kind === 'geo' && ud.hubId) {
        return { kind: 'geo', id: ud.hubId };
      }
      if (ud.kind === 'topology' && ud.nodeId) {
        return { kind: 'topology', id: ud.nodeId };
      }
      return null;
    };

    const onPointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastHoverEmit < 36) return;
      lastHoverEmit = now;

      const hit = pickTarget(e.clientX, e.clientY);
      hoveredTarget = hit;
      renderer.domElement.style.cursor = hit ? 'pointer' : 'grab';
      if (hit) {
        onHoverNodeRef.current({ kind: hit.kind, id: hit.id, screenX: e.clientX, screenY: e.clientY });
      } else {
        onHoverNodeRef.current(null);
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerUp = (e: PointerEvent) => {
      const dx = e.clientX - pointerDownPos.x;
      const dy = e.clientY - pointerDownPos.y;
      if (Math.hypot(dx, dy) > 6) return;

      const hit = pickTarget(e.clientX, e.clientY);
      if (!hit) return;

      if (hit.kind === 'topology') {
        onSelectNodeRef.current(hit.id);
      } else {
        const hub = GEO_HUB_MAP[hit.id];
        const shouldDrillDown = hub?.type === 'datacenter';
        onSelectGeoHubRef.current(hit.id, shouldDrillDown);
      }
    };

    const onPointerLeave = () => {
      hoveredTarget = null;
      onHoverNodeRef.current(null);
    };

    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointerleave', onPointerLeave);

    let contextLost = false;
    const onContextLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
    };
    const onContextRestored = () => {
      contextLost = false;
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    // Responsive ResizeObserver with immediate repaint to eliminate resize flicker
    const handleResize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      if (w <= 0 || h <= 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      if (composer) {
        composer.setSize(w, h);
      }
      if (bloomPass) {
        bloomPass.resolution.set(w, h);
      }
      if (!contextLost) {
        if (composer && !isSoftwareGl) {
          composer.render();
        } else {
          renderer.render(scene, camera);
        }
      }
    };
    window.addEventListener('resize', handleResize);
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const clock = new THREE.Clock();
    let disposed = false;
    let frameId = 0;
    let elapsed = 0;
    let lastViewMode: SpatialViewMode = viewModeRef.current;

    function afterDraw(cb: () => void) {
      if (disposed) return;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 85);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      let polls = 0;
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        polls += 1;
        const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (state === gl.UNSIGNALED && polls < 30) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;
      if (contextLost) {
        frameId = window.setTimeout(tick, 200);
        return;
      }

      const dt = Math.min(clock.getDelta(), 0.05);
      elapsed += dt;

      const mode = viewModeRef.current;
      const state = socStateRef.current;
      const policy = adminPolicyRef.current;

      // Sync OrbitControls limits & world visibility when viewMode switches
      if (mode !== lastViewMode) {
        lastViewMode = mode;
        globeWorld.root.visible = mode === 'global';
        topologyWorld.visible = mode === 'topology';
        if (mode === 'global') {
          controls.minDistance = 14.5;
          controls.maxDistance = 84;
          controls.maxPolarAngle = Math.PI - 0.15;
          controls.minPolarAngle = 0.15;
          scene.fog = new THREE.FogExp2('#04070F', 0.0042);
        } else {
          controls.minDistance = 6.5;
          controls.maxDistance = 44;
          controls.maxPolarAngle = Math.PI / 2 - 0.06;
          controls.minPolarAngle = 0.18;
          scene.fog = new THREE.FogExp2('#04070F', 0.0155);
        }
      }

      const activeScenario = state.activeScenarioId ? ATTACK_SCENARIOS[state.activeScenarioId] : null;
      const isWarningScenario = Boolean(activeScenario?.isFalsePositive);
      const threatLevelNum =
        state.threatLevel === 'CRITICAL BREACH' ? 1.0 : state.threatLevel === 'ELEVATED' ? 0.45 : 0.0;

      // Posture visual scaling (Standard / Zero-Trust / Full Lockdown)
      const postureShieldFloor =
        policy.defensePosture === 'lockdown' ? 0.55 : policy.defensePosture === 'zero-trust' ? 0.2 : 0.0;
      const postureBoost =
        policy.defensePosture === 'lockdown' ? 1.35 : policy.defensePosture === 'zero-trust' ? 1.08 : 0.88;

      // Detect newly triggered mitigation playbook -> trigger particle burst
      if (state.mitigationEventNonce !== lastMitigationNonce) {
        lastMitigationNonce = state.mitigationEventNonce;
        spawnMitigationBurst(state.mitigationTargetIds, state.mitigationHubId);
      }

      // Exponentially damped zero-fight camera transitions
      if (cameraRequestRef.current.active) {
        _cameraGoalPos.set(...cameraRequestRef.current.position);
        _cameraGoalTarget.set(...cameraRequestRef.current.target);
        const alpha = 1 - Math.exp(-4.8 * dt);
        camera.position.lerp(_cameraGoalPos, alpha);
        controls.target.lerp(_cameraGoalTarget, alpha);

        if (
          camera.position.distanceToSquared(_cameraGoalPos) < 0.02 &&
          controls.target.distanceToSquared(_cameraGoalTarget) < 0.015
        ) {
          cameraRequestRef.current.active = false;
        }
      }
      controls.update();

      // Gentle starfield drift
      dustPoints.rotation.y = elapsed * 0.014;

      // =======================================================================
      // ANIMATE VIEW A: REAL-WORLD 3D GLOBAL THREAT MAP
      // =======================================================================
      if (mode === 'global') {
        if (
          policy.autoRotateGlobe &&
          !isUserInteracting &&
          !cameraRequestRef.current.active &&
          !hoveredTarget &&
          !activeScenario
        ) {
          globeWorld.spinGroup.rotation.y += dt * 0.055;
        }
        globeSpinYRef.current = globeWorld.spinGroup.rotation.y;

        // Rebuild dynamic crimson strike arcs whenever scenario changes
        if (activeGlobeScenarioId !== state.activeScenarioId) {
          activeGlobeScenarioId = state.activeScenarioId;
          rebuildDynamicGlobeArcs(state.activeScenarioId);
        }

        // Fresnel atmosphere & posture orbital rings
        globeWorld.atmosphereMat.uniforms.uThreatIntensity.value = THREE.MathUtils.damp(
          globeWorld.atmosphereMat.uniforms.uThreatIntensity.value,
          threatLevelNum,
          3.2,
          dt,
        );
        globeWorld.atmosphereMat.uniforms.uPostureBoost.value = THREE.MathUtils.damp(
          globeWorld.atmosphereMat.uniforms.uPostureBoost.value,
          postureBoost,
          4.0,
          dt,
        );
        globeWorld.equatorRingMat.opacity =
          policy.defensePosture === 'lockdown' ? 0.36 : 0.22;
        globeWorld.outerPostureRing.rotation.z = elapsed * 0.14;
        globeWorld.outerPostureRingMat.opacity =
          policy.defensePosture === 'lockdown'
            ? 0.42
            : policy.defensePosture === 'zero-trust'
              ? 0.24
              : 0.1;
        globeWorld.outerPostureRingMat.color.copy(
          policy.defensePosture === 'lockdown' ? STATUS_COLORS.shielded : STATUS_COLORS.healthy,
        );

        // Animate 14 Geo Hubs
        const attackOriginSet = new Set(
          activeScenario ? [activeScenario.originHubId, ...activeScenario.secondaryOriginHubIds] : [],
        );
        const attackTargetHubId = activeScenario?.targetHubId ?? null;
        const shieldedHubId = state.mitigationHubId;

        globeWorld.hubRigs.forEach((rig) => {
          const isTarget = rig.hub.id === attackTargetHubId;
          const isOrigin = attackOriginSet.has(rig.hub.id);
          const isShielded = rig.hub.id === shieldedHubId;
          const isSelected = rig.hub.id === selectedGeoHubIdRef.current;

          const isHoveredGeo = hoveredTarget?.kind === 'geo' && hoveredTarget.id === rig.hub.id;
          // Show 3D micro-labels on all 5 Protected Data Centers plus active attack origins,
          // selected hubs, or hovered hubs so close European cities never overlap visually.
          rig.labelSprite.visible =
            policy.show3dLabels &&
            (rig.hub.type === 'datacenter' || isOrigin || isTarget || isSelected || isHoveredGeo);

          let targetCol = rig.hub.type === 'datacenter' ? STATUS_COLORS.healthy : new THREE.Color('#38BDF8');
          if (isTarget || isOrigin) {
            targetCol = isWarningScenario ? STATUS_COLORS.warning : STATUS_COLORS.critical;
          } else if (isShielded || (rig.hub.type === 'datacenter' && policy.defensePosture === 'lockdown')) {
            targetCol = STATUS_COLORS.shielded;
          }

          rig.beaconMat.color.lerp(targetCol, 1 - Math.exp(-6 * dt));
          rig.beaconMat.emissive.lerp(targetCol, 1 - Math.exp(-6 * dt));
          rig.ringMat.color.lerp(targetCol, 1 - Math.exp(-6 * dt));
          rig.ringMat.opacity = isTarget || isSelected ? 0.92 : rig.hub.type === 'datacenter' ? 0.58 : 0.36;

          // Surface shockwave rings on attacked Data Center / active attack origin
          if (isTarget || isOrigin) {
            rig.shockwaveRings.forEach((sw, si) => {
              sw.visible = true;
              const phase = (elapsed * (isTarget ? 1.05 : 0.72) + si * 0.5) % 1;
              const sc = 1.0 + phase * (isTarget ? 4.4 : 2.6);
              sw.scale.setScalar(sc);
              const swMat = sw.material as THREE.MeshBasicMaterial;
              swMat.color.copy(targetCol);
              swMat.opacity = (1 - phase) * (isTarget ? 0.85 : 0.55);
            });
          } else {
            rig.shockwaveRings.forEach((sw) => {
              sw.visible = false;
            });
          }

          // Emerald Hexagonal Shield Dome on Protected Data Centers (posture baseline or active mitigation)
          if (rig.shieldDome && rig.shieldMaterial) {
            const desiredShield = isShielded ? 1.0 : postureShieldFloor;
            rig.shieldProgress = THREE.MathUtils.damp(rig.shieldProgress, desiredShield, 4.2, dt);
            if (rig.shieldProgress > 0.03) {
              rig.shieldDome.visible = true;
              rig.shieldDome.scale.setScalar(0.55 + rig.shieldProgress * 0.52);
              rig.shieldDome.rotation.y += dt * 0.5;
              rig.shieldMaterial.uniforms.uTime.value = elapsed;
              rig.shieldMaterial.uniforms.uOpacity.value = rig.shieldProgress * 0.9;
            } else {
              rig.shieldDome.visible = false;
            }
          }
        });

        // Animate dynamic crimson/amber attack laser arcs
        dynamicAttackArcs.forEach((arc, idx) => {
          arc.mat.opacity = 0.42 + 0.42 * (Math.sin(elapsed * 10 + idx) * 0.5 + 0.5);
        });

        // Animate baseline intercontinental plasma packets (respecting Packet Density slider)
        const visibleBaselineCount = Math.max(
          16,
          Math.min(
            globeWorld.packets.length,
            Math.round(globeWorld.packets.length * (policy.packetDensity / 1.2)),
          ),
        );
        globeWorld.packetMesh.count = visibleBaselineCount;
        for (let i = 0; i < visibleBaselineCount; i++) {
          const p = globeWorld.packets[i];
          const arc = globeWorld.arcVisuals[p.arcIndex];
          p.t += p.speed * dt * p.direction;
          if (p.t > 1) p.t -= 1;
          if (p.t < 0) p.t += 1;

          arc.curve.getPoint(p.t, _scratchPos);
          const nextT = THREE.MathUtils.clamp(p.t + 0.02 * p.direction, 0, 1);
          arc.curve.getPoint(nextT, _scratchPos2);
          _scratchPos2.sub(_scratchPos).normalize();
          if (_scratchPos2.lengthSq() > 0.0001) {
            _scratchQuat.setFromUnitVectors(_upVec, _scratchPos2);
          } else {
            _scratchQuat.identity();
          }
          _scratchScale.set(0.85, 3.1, 0.85);
          _scratchMat4.compose(_scratchPos, _scratchQuat, _scratchScale);
          globeWorld.packetMesh.setMatrixAt(i, _scratchMat4);

          const pulse = 0.78 + 0.28 * (Math.sin(elapsed * 4.6 + i) * 0.5 + 0.5);
          _scratchColor
            .copy(policy.defensePosture === 'lockdown' ? STATUS_COLORS.shielded : STATUS_COLORS.healthy)
            .multiplyScalar(pulse);
          globeWorld.packetMesh.setColorAt(i, _scratchColor);
        }
        globeWorld.packetMesh.instanceMatrix.needsUpdate = true;
        if (globeWorld.packetMesh.instanceColor) {
          globeWorld.packetMesh.instanceColor.needsUpdate = true;
        }

        // Animate high-velocity attack plasma packets along dynamic strike arcs
        if (dynamicAttackArcs.length > 0) {
          const attackCount = Math.min(
            globeWorld.attackPackets.length,
            Math.max(12, Math.round(globeWorld.attackPackets.length * (policy.packetDensity / 1.2))),
          );
          globeWorld.attackPacketMesh.count = attackCount;
          const strikeCol = isWarningScenario ? STATUS_COLORS.warning : STATUS_COLORS.critical;
          for (let i = 0; i < attackCount; i++) {
            const ap = globeWorld.attackPackets[i];
            const arc = dynamicAttackArcs[ap.arcSlot % dynamicAttackArcs.length];
            ap.t = (ap.t + ap.speed * dt * (isWarningScenario ? 0.7 : 1.15)) % 1;
            arc.curve.getPoint(ap.t, _scratchPos);
            const nextT = Math.min(1, ap.t + 0.025);
            arc.curve.getPoint(nextT, _scratchPos2);
            _scratchPos2.sub(_scratchPos).normalize();
            if (_scratchPos2.lengthSq() > 0.0001) {
              _scratchQuat.setFromUnitVectors(_upVec, _scratchPos2);
            } else {
              _scratchQuat.identity();
            }
            _scratchScale.set(1.15, 4.2, 1.15);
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
      }

      // =======================================================================
      // ANIMATE VIEW B: INTERNAL ENTERPRISE 3D NETWORK TOPOLOGY
      // =======================================================================
      if (mode === 'topology') {
        const selectedId = selectedNodeIdRef.current;
        const activeAttackLinks = new Set(state.attackLinkIds);

        floorMaterial.uniforms.uTime.value = elapsed;
        floorMaterial.uniforms.uRadarEnabled.value = policy.showRadarSweep ? 1.0 : 0.0;
        floorMaterial.uniforms.uThreatIntensity.value = THREE.MathUtils.damp(
          floorMaterial.uniforms.uThreatIntensity.value,
          threatLevelNum,
          3.2,
          dt,
        );

        const targetCoreCol =
          state.threatLevel === 'CRITICAL BREACH'
            ? STATUS_COLORS.critical
            : state.threatLevel === 'ELEVATED'
              ? STATUS_COLORS.warning
              : policy.defensePosture === 'lockdown'
                ? STATUS_COLORS.shielded
                : STATUS_COLORS.healthy;
        coreLight.color.lerp(targetCoreCol, 1 - Math.exp(-3.5 * dt));

        state.nodes.forEach((node) => {
          const rig = nodeRigs.get(node.id);
          if (!rig) return;

          rig.labelSprite.visible = policy.show3dLabels;

          const isCritical = node.status === 'critical';
          const isWarning = node.status === 'warning';
          const isShielded = node.status === 'shielded' || node.status === 'isolated';
          const isSelected = selectedId === node.id;
          const isHovered = hoveredTarget?.kind === 'topology' && hoveredTarget.id === node.id;

          const targetColor =
            node.status === 'healthy' && policy.defensePosture === 'lockdown'
              ? STATUS_COLORS.shielded
              : STATUS_COLORS[node.status];
          const colorLerp = 1 - Math.exp(-6 * dt);

          rig.emissiveMaterials.forEach((mat) => {
            if (node.kind === 'neural-core' && mat.flatShading) {
              mat.emissive.lerp(targetColor, colorLerp);
              mat.emissiveIntensity = isCritical
                ? 0.85 + Math.sin(elapsed * 10) * 0.2
                : 0.45 + Math.sin(elapsed * 2.2) * 0.06;
            } else {
              mat.color.lerp(targetColor, colorLerp);
              mat.emissive.lerp(targetColor, colorLerp);
              const baseIntensity = node.kind === 'neural-core' ? 0.92 : 1.08;
              mat.emissiveIntensity = isCritical
                ? 1.45 + Math.sin(elapsed * 12 + rig.phaseOffset) * 0.35
                : isWarning
                  ? 1.25 + Math.sin(elapsed * 6 + rig.phaseOffset) * 0.2
                  : baseIntensity;
            }
          });

          rig.wireframeMaterials.forEach((mat) => {
            mat.color.lerp(targetColor, colorLerp);
          });
          rig.floorRingMat.color.lerp(targetColor, colorLerp);
          rig.floorRingMat.opacity = isCritical
            ? 0.82
            : isSelected || isHovered
              ? 0.72
              : policy.defensePosture === 'lockdown'
                ? 0.56
                : 0.38;

          const selMat = rig.selectionRing.material as THREE.MeshBasicMaterial;
          selMat.color.lerp(targetColor, colorLerp);
          selMat.opacity = THREE.MathUtils.damp(
            selMat.opacity,
            isSelected ? 0.92 : isHovered ? 0.55 : 0.0,
            8,
            dt,
          );

          const floatAmp = node.kind === 'neural-core' ? 0.16 : 0.11;
          const floatY = Math.sin(elapsed * 1.45 + rig.phaseOffset) * floatAmp;
          if (isCritical) {
            rig.bodyGroup.position.set(
              Math.sin(elapsed * 42 + rig.phaseOffset) * 0.04,
              rig.basePosition.y + floatY,
              Math.cos(elapsed * 37 + rig.phaseOffset) * 0.04,
            );
          } else {
            rig.bodyGroup.position.set(0, rig.basePosition.y + floatY, 0);
          }

          if (rig.spinCore) {
            rig.spinCore.rotation.y += dt * (isCritical ? 2.4 : 0.65);
            rig.spinCore.rotation.x += dt * 0.32;
          }
          if (rig.outerCage) {
            rig.outerCage.rotation.y -= dt * (isCritical ? 1.8 : 0.4);
          }
          rig.orbitRings.forEach((ring, ri) => {
            const dir = ri % 2 === 0 ? 1 : -1;
            ring.rotation.y += dt * (0.45 + ri * 0.2) * dir;
            ring.rotation.z += dt * 0.18 * dir;
          });

          if (isCritical || isWarning) {
            rig.warningDome.visible = true;
            rig.warningMaterial.uniforms.uTime.value = elapsed;
            rig.warningMaterial.uniforms.uColor.value.copy(targetColor);
            rig.warningMaterial.uniforms.uOpacity.value = THREE.MathUtils.damp(
              rig.warningMaterial.uniforms.uOpacity.value,
              isCritical ? 0.88 : 0.55,
              6,
              dt,
            );
            const wScale = 1.0 + Math.sin(elapsed * 5.2 + rig.phaseOffset) * 0.05;
            rig.warningDome.scale.setScalar(wScale);

            rig.shockwaveRings.forEach((sw, si) => {
              sw.visible = true;
              const wavePhase = (elapsed * (isCritical ? 0.95 : 0.55) + si * 0.5) % 1;
              const s = 1.4 + wavePhase * (isCritical ? 4.4 : 2.8);
              sw.scale.setScalar(s);
              const swMat = sw.material as THREE.MeshBasicMaterial;
              swMat.color.copy(targetColor);
              swMat.opacity = (1 - wavePhase) * (isCritical ? 0.78 : 0.45);
            });
          } else {
            rig.warningMaterial.uniforms.uOpacity.value = THREE.MathUtils.damp(
              rig.warningMaterial.uniforms.uOpacity.value,
              0,
              7,
              dt,
            );
            if (rig.warningMaterial.uniforms.uOpacity.value < 0.02) {
              rig.warningDome.visible = false;
            }
            rig.shockwaveRings.forEach((sw) => {
              sw.visible = false;
            });
          }

          // Shield dome responds to mitigation AND Defense Posture (Lockdown/Zero-Trust perimeter aura)
          const targetShield = isShielded ? 1 : postureShieldFloor * (node.layer === 'dmz' || node.layer === 'core' ? 0.75 : 0.4);
          rig.shieldProgress = THREE.MathUtils.damp(rig.shieldProgress, targetShield, 4.8, dt);
          if (rig.shieldProgress > 0.03) {
            rig.shieldDome.visible = true;
            rig.shieldDome.scale.setScalar(0.45 + rig.shieldProgress * 0.55);
            rig.shieldDome.rotation.y += dt * 0.35;
            rig.shieldMaterial.uniforms.uTime.value = elapsed;
            rig.shieldMaterial.uniforms.uOpacity.value = rig.shieldProgress * 0.9;
          } else {
            rig.shieldDome.visible = false;
          }
        });

        linkVisuals.forEach((lv, idx) => {
          const isAttackLink = activeAttackLinks.has(lv.id);
          if (isAttackLink) {
            const beamColor = isWarningScenario ? STATUS_COLORS.warning : STATUS_COLORS.critical;
            lv.baseMat.color.lerp(beamColor, 1 - Math.exp(-8 * dt));
            lv.baseMat.opacity = 0.78;
            lv.laserTube.visible = true;
            lv.laserMat.color.copy(beamColor);
            lv.laserMat.opacity = 0.36 + 0.34 * (Math.sin(elapsed * 11 + idx) * 0.5 + 0.5);
          } else {
            lv.baseMat.color.lerp(
              policy.defensePosture === 'lockdown' ? STATUS_COLORS.shielded : STATUS_COLORS.healthy,
              1 - Math.exp(-4 * dt),
            );
            lv.baseMat.opacity = 0.28;
            lv.laserTube.visible = false;
          }
        });

        const visibleTopoCount = Math.max(
          24,
          Math.min(
            topoPackets.length,
            Math.round(topoPackets.length * (policy.packetDensity / 1.2)),
          ),
        );
        topoPacketMesh.count = visibleTopoCount;
        for (let i = 0; i < visibleTopoCount; i++) {
          const p = topoPackets[i];
          const lv = linkVisuals[p.linkIndex];
          const isAttackLink = activeAttackLinks.has(lv.id);
          const speedMult = isAttackLink ? (isWarningScenario ? 2.1 : 3.6) : 1.0;

          p.t += p.speed * speedMult * dt * p.direction;
          if (p.t > 1) p.t -= 1;
          if (p.t < 0) p.t += 1;

          lv.curve.getPoint(p.t, _scratchPos);
          const nextT = THREE.MathUtils.clamp(p.t + 0.015 * p.direction, 0, 1);
          lv.curve.getPoint(nextT, _scratchPos2);

          const stretch = isAttackLink ? 4.4 : 2.8;
          const thickness = isAttackLink ? 1.15 : 0.78;
          _scratchScale.set(thickness, stretch, thickness);
          _scratchPos2.sub(_scratchPos).normalize();
          if (_scratchPos2.lengthSq() > 0.0001) {
            _scratchQuat.setFromUnitVectors(_upVec, _scratchPos2);
          } else {
            _scratchQuat.identity();
          }
          _scratchMat4.compose(_scratchPos, _scratchQuat, _scratchScale);
          topoPacketMesh.setMatrixAt(i, _scratchMat4);

          const srcNode = state.nodes.find((n) => n.id === lv.sourceId);
          const dstNode = state.nodes.find((n) => n.id === lv.targetId);
          const glowPulse = 0.78 + 0.32 * (Math.sin(elapsed * 5.2 + i * 0.7) * 0.5 + 0.5);
          if (isAttackLink) {
            _scratchColor
              .copy(isWarningScenario ? STATUS_COLORS.warning : STATUS_COLORS.critical)
              .multiplyScalar(glowPulse * 1.12);
          } else if (srcNode?.status === 'shielded' || dstNode?.status === 'shielded') {
            _scratchColor.copy(STATUS_COLORS.shielded).multiplyScalar(glowPulse);
          } else {
            _scratchColor.copy(STATUS_COLORS.healthy).multiplyScalar(glowPulse);
          }
          topoPacketMesh.setColorAt(i, _scratchColor);
        }
        topoPacketMesh.instanceMatrix.needsUpdate = true;
        if (topoPacketMesh.instanceColor) {
          topoPacketMesh.instanceColor.needsUpdate = true;
        }
      }

      // Animate Mitigation Particle Bursts (in active world)
      if (activeBursts.length > 0) {
        let aliveCount = 0;
        for (let i = activeBursts.length - 1; i >= 0; i--) {
          const b = activeBursts[i];
          b.life += dt;
          if (b.life >= b.maxLife) {
            activeBursts.splice(i, 1);
            continue;
          }
          b.pos.addScaledVector(b.vel, dt);
          b.vel.multiplyScalar(Math.exp(-2.6 * dt));
          const progress = b.life / b.maxLife;
          const sc = (1 - progress) * 1.45;
          _scratchScale.setScalar(sc);
          _scratchQuat.identity();
          _scratchMat4.compose(b.pos, _scratchQuat, _scratchScale);
          burstMesh.setMatrixAt(aliveCount, _scratchMat4);
          burstMesh.setColorAt(aliveCount, b.color);
          aliveCount += 1;
        }
        burstMesh.count = aliveCount;
        burstMesh.instanceMatrix.needsUpdate = true;
        if (burstMesh.instanceColor) {
          burstMesh.instanceColor.needsUpdate = true;
        }
      } else {
        burstMesh.count = 0;
      }

      if (composer && !isSoftwareGl) {
        composer.render();
      } else {
        renderer.render(scene, camera);
      }

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = window.requestAnimationFrame(tick);
      }
    }

    tick();

    // Strict cleanup of all Three.js geometries, textures, materials, sprites, and listeners on unmount
    return () => {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      window.removeEventListener('resize', handleResize);
      resizeObserver.disconnect();
      controls.removeEventListener('start', onControlStart);
      controls.removeEventListener('end', onControlEnd);
      renderer.domElement.removeEventListener('wheel', cancelCameraTransition);
      controls.dispose();

      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointerleave', onPointerLeave);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);

      clearDynamicGlobeArcs();
      globeWorld.dispose();

      scene.traverse((obj) => {
        if (
          (obj as THREE.Mesh).isMesh ||
          (obj as THREE.Line).isLine ||
          (obj as THREE.Points).isPoints ||
          (obj as THREE.Sprite).isSprite
        ) {
          const renderable = obj as THREE.Mesh;
          if (renderable.geometry) {
            renderable.geometry.dispose();
          }
          if (renderable.material) {
            const mats = Array.isArray(renderable.material)
              ? renderable.material
              : [renderable.material];
            mats.forEach((m) => {
              if ('map' in m && m.map instanceof THREE.Texture) {
                m.map.dispose();
              }
              m.dispose();
            });
          }
        }
      });

      envTarget.dispose();
      if (composer) {
        composer.dispose();
      }
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      ref={mountRef}
      data-testid="topology-canvas"
      data-view-mode={viewMode}
      className="fixed inset-0 w-full h-full z-0"
      aria-label={
        viewMode === 'global'
          ? 'Interactive 3D Real-World Global Threat Map'
          : 'Interactive 3D Internal Enterprise Network Topology'
      }
    />
  );
}
