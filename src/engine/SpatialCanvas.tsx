import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ATTACK_SCENARIOS, CAMERA_PRESETS, TOPOLOGY_LINKS } from '../data/topology';
import { useSocStore } from '../store/useSocStore';
import type {
  AdminPolicySettings,
  CameraPresetId,
  CameraTelemetry,
  GlobeCameraPresetId,
  HoverNodeInfo,
  SocState,
  SpatialViewMode,
} from '../types/soc';
import { RealWorldGlobe } from './RealWorldGlobe';
import { CameraRig } from './three/cameraRig';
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

const _scratchPos = new THREE.Vector3();
const _scratchPos2 = new THREE.Vector3();
const _scratchScale = new THREE.Vector3();
const _scratchQuat = new THREE.Quaternion();
const _scratchMat4 = new THREE.Matrix4();
const _scratchColor = new THREE.Color();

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

interface InternalTopologyCanvasProps {
  socState: SocState;
  adminPolicy: AdminPolicySettings;
  selectedNodeId: string | null;
  focusNodeNonce: number;
  highlightedNodeId?: string | null;
  cameraPreset: CameraPresetId;
  cameraPresetNonce: number;
  onSelectNode: (nodeId: string) => void;
  onHoverNode: (info: HoverNodeInfo | null) => void;
  onTelemetry?: (telemetry: CameraTelemetry) => void;
}

/**
 * View B: Three.js Multi-Layer 3D Internal Enterprise Network Topology.
 * Cleanly mounts and disposes its WebGL2 context & RAF loop so toggling between
 * MapLibre 3D Satellite Globe (View A) and Internal Topology (View B) uses only ONE
 * active WebGL context at a time with zero VRAM leaks.
 */
function InternalTopologyCanvas({
  socState,
  adminPolicy,
  selectedNodeId,
  focusNodeNonce,
  highlightedNodeId = null,
  cameraPreset,
  cameraPresetNonce,
  onSelectNode,
  onHoverNode,
  onTelemetry,
}: InternalTopologyCanvasProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const socStateRef = useRef(socState);
  const adminPolicyRef = useRef(adminPolicy);
  const selectedNodeIdRef = useRef(selectedNodeId);
  const highlightedNodeIdRef = useRef(highlightedNodeId);
  const onSelectNodeRef = useRef(onSelectNode);
  const onHoverNodeRef = useRef(onHoverNode);
  const onTelemetryRef = useRef(onTelemetry);
  const cameraRigRef = useRef<CameraRig | null>(null);

  socStateRef.current = socState;
  adminPolicyRef.current = adminPolicy;
  selectedNodeIdRef.current = selectedNodeId;
  highlightedNodeIdRef.current = highlightedNodeId;
  onSelectNodeRef.current = onSelectNode;
  onHoverNodeRef.current = onHoverNode;
  onTelemetryRef.current = onTelemetry;

  // Internal Topology camera presets
  useEffect(() => {
    const rig = cameraRigRef.current;
    if (!rig || cameraPresetNonce === 0) return;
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

  // Focus internal node when explicitly clicked
  useEffect(() => {
    const rig = cameraRigRef.current;
    if (!rig || !selectedNodeId || focusNodeNonce === 0) return;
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

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#03060C');
    scene.fog = new THREE.FogExp2('#03060C', 0.0145);

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 240);
    const overview = CAMERA_PRESETS.overview;
    camera.position.set(overview.position[0], overview.position[1], overview.position[2]);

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

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    let composer: EffectComposer | null = null;
    let bloomPass: UnrealBloomPass | null = null;
    if (!isSoftwareGl) {
      composer = new EffectComposer(renderer);
      composer.addPass(new RenderPass(scene, camera));
      bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 0.48, 0.42, 0.75);
      composer.addPass(bloomPass);
    }

    const hemiLight = new THREE.HemisphereLight('#7DD3FC', '#050A14', 0.92);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#FFEAD5', 1.28);
    keyLight.position.set(18, 28, 22);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#00E5FF', 0.74);
    rimLight.position.set(-20, 14, -22);
    scene.add(rimLight);

    const createStarLayer = (
      count: number,
      minR: number,
      maxR: number,
      size: number,
      opacity: number,
    ) => {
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

    const nearStars = createStarLayer(isSoftwareGl ? 180 : 420, 26, 62, 0.14, 0.42);
    const farStars = createStarLayer(isSoftwareGl ? 240 : 680, 64, 130, 0.18, 0.28);
    scene.add(nearStars);
    scene.add(farStars);

    const topologyWorld = new THREE.Group();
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

    const spawnMitigationBurst = (nodeIds: string[]) => {
      activeBursts.length = 0;
      const colEmeraldBurst = new THREE.Color('#10B981');
      const colCyanBurst = new THREE.Color('#00E5FF');
      const targets = nodeIds.length > 0 ? nodeIds : ['sentinel-core'];
      const perNode = Math.max(14, Math.floor(maxBurstParticles / Math.max(1, targets.length)));

      targets.forEach((id) => {
        const rig = nodeRigs.get(id);
        if (!rig) return;
        rig.shieldProgress = 1.0;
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
            color: i % 2 === 0 ? colEmeraldBurst : colCyanBurst,
          });
        }
      });
    };

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.065;
    controls.rotateSpeed = 0.72;
    controls.zoomSpeed = 0.85;
    controls.enablePan = true;
    controls.minDistance = 8;
    controls.maxDistance = 56;
    controls.maxPolarAngle = Math.PI * 0.475;
    controls.target.set(overview.target[0], overview.target[1], overview.target[2]);

    const cameraRig = new CameraRig(camera, controls);
    cameraRigRef.current = cameraRig;

    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let pointerDownX = 0;
    let pointerDownY = 0;
    let currentHoveredKey: string | null = null;

    const pickNode = (clientX: number, clientY: number): string | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return null;
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(nodeHitProxies, false);
      return (hits[0]?.object?.userData?.nodeId as string | undefined) ?? null;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (cameraRig.userInteracting) return;
      const nodeId = pickNode(e.clientX, e.clientY);
      const key = nodeId ? `topology:${nodeId}` : null;
      renderer.domElement.style.cursor = nodeId ? 'pointer' : 'grab';
      if (key !== currentHoveredKey) {
        currentHoveredKey = key;
        onHoverNodeRef.current(
          nodeId ? { kind: 'topology', id: nodeId, screenX: e.clientX, screenY: e.clientY } : null,
        );
      } else if (nodeId) {
        onHoverNodeRef.current({
          kind: 'topology',
          id: nodeId,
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
      if (Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY) > 6) return;
      const nodeId = pickNode(e.clientX, e.clientY);
      if (nodeId) {
        onSelectNodeRef.current(nodeId);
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

    const clock = new THREE.Clock();
    let rafId = 0;
    let disposed = false;
    let smoothThreat = 0;
    let framesSinceTelemetry = 0;
    let telemElapsed = 0;

    const colNominal = new THREE.Color('#00E5FF');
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
      const activeScenario = state.activeScenarioId
        ? ATTACK_SCENARIOS[state.activeScenarioId]
        : null;

      if (state.mitigationEventNonce !== lastMitigationNonce) {
        lastMitigationNonce = state.mitigationEventNonce;
        spawnMitigationBurst(state.mitigationTargetIds);
      }

      const targetThreat =
        state.threatLevel === 'CRITICAL BREACH'
          ? 1.0
          : state.threatLevel === 'ELEVATED'
            ? 0.45
            : 0.0;
      smoothThreat += (targetThreat - smoothThreat) * (1 - Math.exp(-3.4 * dt));

      cameraRig.update(dt);
      controls.update();

      nearStars.rotation.y += dt * 0.008;
      farStars.rotation.y -= dt * 0.004;

      framesSinceTelemetry += 1;
      telemElapsed += rawDelta;
      if (telemElapsed >= 0.28) {
        const fps = Math.min(144, Math.max(24, Math.round(framesSinceTelemetry / telemElapsed)));
        framesSinceTelemetry = 0;
        telemElapsed = 0;
        if (onTelemetryRef.current) {
          const dist = camera.position.length();
          onTelemetryRef.current({
            lat: 19.076,
            lon: 72.8777,
            altitudeKm: Math.max(12, Math.round(dist * 18)),
            fps,
          });
        }
      }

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
      window.removeEventListener('resize', handleResize);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointerleave', onPointerLeave);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);

      cameraRig.dispose();
      cameraRigRef.current = null;
      controls.dispose();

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

  return <div ref={mountRef} className="h-full w-full" />;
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
  const globeMapStyle = useSocStore((s) => s.globeMapStyle);
  const globeCoordTarget = useSocStore((s) => s.globeCoordTarget);
  const visitorIntel = useSocStore((s) => s.visitorIntel);
  const visitorIpMasked = useSocStore((s) => s.visitorIpMasked);
  const osintTrace = useSocStore((s) => s.osintTrace);
  const cinematicMode = useSocStore((s) => s.cinematicMode);
  const leftRailOpen = useSocStore((s) => s.leftRailOpen);

  return (
    <div
      data-testid="spatial-3d-canvas"
      className="fixed inset-0 z-0 h-full w-full overflow-hidden bg-[#03060C]"
      aria-label="SentinelCore 3D Spatial Command Canvas"
    >
      <AnimatePresence mode="wait">
        {viewMode === 'global' ? (
          <motion.div
            key="real-world-globe-view"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            className="h-full w-full"
          >
            <RealWorldGlobe
              socState={socState}
              adminPolicy={adminPolicy}
              selectedGeoHubId={selectedGeoHubId}
              highlightedHubId={highlightedHubId}
              focusGeoHubId={focusGeoHubId}
              focusGeoNonce={focusGeoNonce}
              globeCameraPreset={globeCameraPreset}
              globeCameraNonce={globeCameraNonce}
              globeMapStyle={globeMapStyle}
              globeCoordTarget={globeCoordTarget}
              visitorIntel={visitorIntel}
              visitorIpMasked={visitorIpMasked}
              osintTrace={osintTrace}
              cinematicMode={cinematicMode}
              leftRailOpen={leftRailOpen}
              onSelectGeoHub={onSelectGeoHub}
              onHoverNode={onHoverNode}
              onTelemetry={onTelemetry}
            />
          </motion.div>
        ) : (
          <motion.div
            key="internal-topology-view"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            className="h-full w-full"
          >
            <InternalTopologyCanvas
              socState={socState}
              adminPolicy={adminPolicy}
              selectedNodeId={selectedNodeId}
              focusNodeNonce={focusNodeNonce}
              highlightedNodeId={highlightedNodeId}
              cameraPreset={cameraPreset}
              cameraPresetNonce={cameraPresetNonce}
              onSelectNode={onSelectNode}
              onHoverNode={onHoverNode}
              onTelemetry={onTelemetry}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
