import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ATTACK_SCENARIOS, CAMERA_PRESETS, TOPOLOGY_LINKS } from '../data/topology';
import { buildProceduralNodeRig, STATUS_COLORS, type NodeRig } from '../scene/nodeBuilders';
import { createHoloFloorMaterial } from '../scene/shaders';
import type { CameraPresetId, HoverNodeInfo, SocState } from '../types/soc';

interface TopologyCanvasProps {
  socState: SocState;
  selectedNodeId: string | null;
  cameraPreset: CameraPresetId;
  cameraPresetNonce: number;
  onSelectNode: (nodeId: string) => void;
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

export function TopologyCanvas({
  socState,
  selectedNodeId,
  cameraPreset,
  cameraPresetNonce,
  onSelectNode,
  onHoverNode,
}: TopologyCanvasProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const socStateRef = useRef(socState);
  const selectedNodeIdRef = useRef(selectedNodeId);
  const onSelectNodeRef = useRef(onSelectNode);
  const onHoverNodeRef = useRef(onHoverNode);
  const cameraRequestRef = useRef<{
    active: boolean;
    position: [number, number, number];
    target: [number, number, number];
  }>({
    active: false,
    position: CAMERA_PRESETS.overview.position,
    target: CAMERA_PRESETS.overview.target,
  });

  socStateRef.current = socState;
  selectedNodeIdRef.current = selectedNodeId;
  onSelectNodeRef.current = onSelectNode;
  onHoverNodeRef.current = onHoverNode;

  // Trigger smooth damped camera transition whenever camera preset changes
  useEffect(() => {
    if (cameraPreset === 'focus-threat') {
      const scenarioId = socStateRef.current.activeScenarioId;
      if (scenarioId) {
        const entryId = ATTACK_SCENARIOS[scenarioId].entryNodeId;
        const targetNode = socStateRef.current.nodes.find((n) => n.id === entryId);
        if (targetNode) {
          const [x, y, z] = targetNode.position;
          cameraRequestRef.current = {
            active: true,
            position: [x * 1.25 + 6.5, y + 6.4, z + (z >= 0 ? 8.2 : -8.2)],
            target: [x, y, z],
          };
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

  // Focus camera gently when a specific node is selected
  useEffect(() => {
    if (!selectedNodeId) return;
    const node = socStateRef.current.nodes.find((n) => n.id === selectedNodeId);
    if (!node) return;
    const [x, y, z] = node.position;
    const distZ = z >= 0 ? 7.8 : -7.8;
    const distX = x >= 0 ? 5.6 : -5.6;
    cameraRequestRef.current = {
      active: true,
      position: [x + distX, y + 5.8, z + distZ],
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
    scene.background = new THREE.Color('#05070E');
    scene.fog = new THREE.FogExp2('#05070E', 0.0165);

    const camera = new THREE.PerspectiveCamera(46, width / height, 0.1, 180);
    camera.position.set(...CAMERA_PRESETS.overview.position);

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
    renderer.toneMappingExposure = 1.12;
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

    // Post-processing UnrealBloomPass on hardware GPU (skipped on software WebGL for speed)
    let composer: EffectComposer | null = null;
    let bloomPass: UnrealBloomPass | null = null;
    if (!isSoftwareGl) {
      composer = new EffectComposer(renderer);
      composer.addPass(new RenderPass(scene, camera));
      bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 0.72, 0.45, 0.42);
      composer.addPass(bloomPass);
    }

    // Balanced lighting rig (warm/cool contrast + central neural beacon)
    const hemiLight = new THREE.HemisphereLight('#7DD3FC', '#0A0F1E', 0.95);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#FFEAD5', 1.35);
    keyLight.position.set(16, 28, 18);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#00F0FF', 0.75);
    rimLight.position.set(-18, 12, -20);
    scene.add(rimLight);

    const coreLight = new THREE.PointLight('#00F0FF', 3.4, 24, 1.5);
    coreLight.position.set(0, 3.2, 0);
    scene.add(coreLight);

    // OrbitControls with smooth damping
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...CAMERA_PRESETS.overview.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 6.5;
    controls.maxDistance = 44;
    controls.maxPolarAngle = Math.PI / 2 - 0.06;
    controls.minPolarAngle = 0.18;
    controls.update();

    const cancelCameraTransition = () => {
      cameraRequestRef.current.active = false;
    };
    controls.addEventListener('start', cancelCameraTransition);

    // Holographic floor grid with pulsing radar sweep
    const floorMaterial = createHoloFloorMaterial();
    const floorPlane = new THREE.Mesh(new THREE.PlaneGeometry(72, 72, 1, 1), floorMaterial);
    floorPlane.rotation.x = -Math.PI / 2;
    floorPlane.position.y = 0;
    scene.add(floorPlane);

    // Subtle deep dark substrate plane beneath grid (offset by 0.025 to prevent Z-fighting)
    const baseSubFloor = new THREE.Mesh(
      new THREE.CircleGeometry(36, 48),
      new THREE.MeshStandardMaterial({
        color: '#060A16',
        roughness: 0.85,
        metalness: 0.25,
      }),
    );
    baseSubFloor.rotation.x = -Math.PI / 2;
    baseSubFloor.position.y = -0.03;
    scene.add(baseSubFloor);

    // Ambient 3D data-dust starfield
    const dustCount = 420;
    const dustPositions = new Float32Array(dustCount * 3);
    const dustColors = new Float32Array(dustCount * 3);
    const cCyan = new THREE.Color('#00F0FF');
    const cSlate = new THREE.Color('#64748B');
    for (let i = 0; i < dustCount; i++) {
      const r = 8 + Math.random() * 34;
      const theta = Math.random() * Math.PI * 2;
      dustPositions[i * 3] = Math.cos(theta) * r;
      dustPositions[i * 3 + 1] = 0.8 + Math.random() * 16;
      dustPositions[i * 3 + 2] = Math.sin(theta) * r;
      const col = i % 3 === 0 ? cCyan : cSlate;
      dustColors[i * 3] = col.r;
      dustColors[i * 3 + 1] = col.g;
      dustColors[i * 3 + 2] = col.b;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
    dustGeo.setAttribute('color', new THREE.BufferAttribute(dustColors, 3));
    const dustMat = new THREE.PointsMaterial({
      size: 0.14,
      vertexColors: true,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const dustPoints = new THREE.Points(dustGeo, dustMat);
    scene.add(dustPoints);

    // Build all 9 procedural composite 3D nodes
    const nodeRigs = new Map<string, NodeRig>();
    const hitProxies: THREE.Object3D[] = [];
    socStateRef.current.nodes.forEach((node, idx) => {
      const rig = buildProceduralNodeRig(node, idx);
      nodeRigs.set(node.id, rig);
      hitProxies.push(rig.hitProxy);
      scene.add(rig.root);
    });

    // Build curved 3D CatmullRomCurve3 connections & dynamic attack laser tubes
    const linkVisuals: LinkVisual[] = [];
    TOPOLOGY_LINKS.forEach((link) => {
      const src = nodeRigs.get(link.source);
      const dst = nodeRigs.get(link.target);
      if (!src || !dst) return;

      const p0 = src.basePosition.clone();
      const p2 = dst.basePosition.clone();
      const mid = p0.clone().add(p2).multiplyScalar(0.5);
      const dist = p0.distanceTo(p2);
      mid.y += Math.min(3.4, 0.9 + dist * 0.14);

      const curve = new THREE.CatmullRomCurve3([p0, mid, p2]);
      const pts = curve.getPoints(32);
      const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
      const baseMat = new THREE.LineBasicMaterial({
        color: '#00F0FF',
        transparent: true,
        opacity: 0.34,
      });
      const baseLine = new THREE.Line(lineGeo, baseMat);
      scene.add(baseLine);

      // Pulsing attack laser arc (shown when link is under active attack)
      const tubeGeo = new THREE.TubeGeometry(curve, 32, 0.085, 6, false);
      const laserMat = new THREE.MeshBasicMaterial({
        color: '#FF2A55',
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const laserTube = new THREE.Mesh(tubeGeo, laserMat);
      laserTube.visible = false;
      scene.add(laserTube);

      linkVisuals.push({
        id: link.id,
        sourceId: link.source,
        targetId: link.target,
        curve,
        baseLine,
        baseMat,
        laserTube,
        laserMat,
      });
    });

    // InstancedMesh for 180 sleek directional glowing data-pulse streaks along CatmullRomCurve3 links
    const packetsPerLink = 12;
    const totalPackets = linkVisuals.length * packetsPerLink;
    const packetGeo = new THREE.SphereGeometry(0.058, 8, 8);
    const packetMat = new THREE.MeshBasicMaterial({
      color: '#FFFFFF',
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const packetMesh = new THREE.InstancedMesh(packetGeo, packetMat, totalPackets);
    packetMesh.frustumCulled = false;
    packetMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    const packets: PacketParticle[] = [];
    for (let li = 0; li < linkVisuals.length; li++) {
      for (let pi = 0; pi < packetsPerLink; pi++) {
        packets.push({
          linkIndex: li,
          t: pi / packetsPerLink + Math.random() * 0.05,
          speed: 0.14 + Math.random() * 0.14,
          direction: pi % 2 === 0 ? 1 : -1,
        });
        packetMesh.setColorAt(li * packetsPerLink + pi, STATUS_COLORS.healthy);
      }
    }
    if (packetMesh.instanceColor) {
      packetMesh.instanceColor.needsUpdate = true;
    }
    scene.add(packetMesh);

    // Mitigation Particle Burst Pool (InstancedMesh triggered when severing malicious links)
    const maxBurstParticles = 140;
    const burstGeo = new THREE.OctahedronGeometry(0.11, 0);
    const burstMat = new THREE.MeshBasicMaterial({
      color: '#FFFFFF',
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const burstMesh = new THREE.InstancedMesh(burstGeo, burstMat, maxBurstParticles);
    burstMesh.frustumCulled = false;
    burstMesh.count = 0;
    scene.add(burstMesh);

    const activeBursts: BurstParticle[] = [];
    let lastMitigationNonce = socStateRef.current.mitigationEventNonce;

    function spawnMitigationBurst(targetNodeIds: string[]) {
      activeBursts.length = 0;
      const perNode = Math.max(18, Math.floor(maxBurstParticles / Math.max(1, targetNodeIds.length)));
      targetNodeIds.forEach((id) => {
        const rig = nodeRigs.get(id);
        if (!rig) return;
        for (let i = 0; i < perNode && activeBursts.length < maxBurstParticles; i++) {
          const theta = Math.random() * Math.PI * 2;
          const phi = Math.acos(2 * Math.random() - 1);
          const speed = 3.2 + Math.random() * 5.2;
          activeBursts.push({
            pos: rig.basePosition.clone(),
            vel: new THREE.Vector3(
              Math.sin(phi) * Math.cos(theta) * speed,
              Math.abs(Math.cos(phi)) * speed * 0.8 + 0.6,
              Math.sin(phi) * Math.sin(theta) * speed,
            ),
            life: 0,
            maxLife: 0.9 + Math.random() * 0.55,
            color: i % 2 === 0 ? STATUS_COLORS.shielded.clone() : STATUS_COLORS.healthy.clone(),
          });
        }
      });
    }

    // Raycasting for throttled hover tooltip & click-to-focus
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let hoveredNodeId: string | null = null;
    let lastHoverCheck = 0;
    let pointerDownX = 0;
    let pointerDownY = 0;

    const getHitNode = (clientX: number, clientY: number): string | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(hitProxies, false);
      if (hits.length > 0) {
        return (hits[0].object.userData?.nodeId as string) ?? null;
      }
      return null;
    };

    const onPointerMove = (ev: PointerEvent) => {
      const now = performance.now();
      if (now - lastHoverCheck < 45) return;
      lastHoverCheck = now;

      const hitId = getHitNode(ev.clientX, ev.clientY);
      hoveredNodeId = hitId;
      renderer.domElement.style.cursor = hitId ? 'pointer' : 'grab';
      if (hitId) {
        onHoverNodeRef.current({
          nodeId: hitId,
          screenX: ev.clientX,
          screenY: ev.clientY,
        });
      } else {
        onHoverNodeRef.current(null);
      }
    };

    const onPointerDown = (ev: PointerEvent) => {
      pointerDownX = ev.clientX;
      pointerDownY = ev.clientY;
    };

    const onPointerUp = (ev: PointerEvent) => {
      const dx = ev.clientX - pointerDownX;
      const dy = ev.clientY - pointerDownY;
      if (dx * dx + dy * dy > 36) return; // Ignore orbit drag
      const hitId = getHitNode(ev.clientX, ev.clientY);
      if (hitId) {
        onSelectNodeRef.current(hitId);
      }
    };

    const onPointerLeave = () => {
      hoveredNodeId = null;
      onHoverNodeRef.current(null);
    };

    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointerleave', onPointerLeave);

    // WebGL context loss resilience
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

    // Responsive ResizeObserver
    const handleResize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      if (composer) {
        composer.setSize(w, h);
      }
      if (bloomPass) {
        bloomPass.resolution.set(w, h);
      }
    };
    window.addEventListener('resize', handleResize);
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    // Pre-warm shaders on GPU
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Animation loop with software WebGL fence-sync pacing (`afterDraw`)
    let disposed = false;
    let frameId = 0;
    let prevTime = performance.now();
    let elapsed = 0;

    function afterDraw(cb: () => void) {
      if (disposed) return;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 85);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (state === gl.UNSIGNALED) {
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

      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - prevTime) / 1000));
      prevTime = now;
      elapsed += dt;

      const state = socStateRef.current;
      const selectedId = selectedNodeIdRef.current;
      const activeAttackLinks = new Set(state.attackLinkIds);
      const isWarningScenario =
        state.activeScenarioId !== null && ATTACK_SCENARIOS[state.activeScenarioId].isFalsePositive;
      const threatLevelNum =
        state.threatLevel === 'CRITICAL BREACH' ? 1.0 : state.threatLevel === 'ELEVATED' ? 0.45 : 0.0;

      // Detect newly triggered mitigation playbook -> trigger particle burst
      if (state.mitigationEventNonce !== lastMitigationNonce) {
        lastMitigationNonce = state.mitigationEventNonce;
        spawnMitigationBurst(state.mitigationTargetIds);
      }

      // Smooth damped camera transitions
      if (cameraRequestRef.current.active) {
        _cameraGoalPos.set(...cameraRequestRef.current.position);
        _cameraGoalTarget.set(...cameraRequestRef.current.target);
        const lambda = 4.5;
        camera.position.x = THREE.MathUtils.damp(camera.position.x, _cameraGoalPos.x, lambda, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, _cameraGoalPos.y, lambda, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, _cameraGoalPos.z, lambda, dt);

        controls.target.x = THREE.MathUtils.damp(controls.target.x, _cameraGoalTarget.x, lambda, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, _cameraGoalTarget.y, lambda, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, _cameraGoalTarget.z, lambda, dt);

        if (
          camera.position.distanceToSquared(_cameraGoalPos) < 0.02 &&
          controls.target.distanceToSquared(_cameraGoalTarget) < 0.01
        ) {
          cameraRequestRef.current.active = false;
        }
      }
      controls.update();

      // Floor radar shader uniforms
      floorMaterial.uniforms.uTime.value = elapsed;
      floorMaterial.uniforms.uThreatIntensity.value = THREE.MathUtils.damp(
        floorMaterial.uniforms.uThreatIntensity.value,
        threatLevelNum,
        3.2,
        dt,
      );

      // Gentle starfield drift
      dustPoints.rotation.y = elapsed * 0.018;

      // Core beacon color shift
      const targetCoreCol =
        state.threatLevel === 'CRITICAL BREACH'
          ? STATUS_COLORS.critical
          : state.threatLevel === 'ELEVATED'
            ? STATUS_COLORS.warning
            : STATUS_COLORS.healthy;
      coreLight.color.lerp(targetCoreCol, 1 - Math.exp(-3.5 * dt));

      // Animate all 9 procedural nodes
      state.nodes.forEach((node) => {
        const rig = nodeRigs.get(node.id);
        if (!rig) return;

        const targetColor = STATUS_COLORS[node.status];
        const isCritical = node.status === 'critical';
        const isWarning = node.status === 'warning';
        const isShielded = node.status === 'shielded' || node.status === 'isolated';
        const isHighlighted = node.id === selectedId || node.id === hoveredNodeId;

        // Floating/breathing motion + subtle high-frequency glitch vibration when compromised
        const floatY = Math.sin(elapsed * 1.45 + rig.phaseOffset) * 0.14;
        const glitchX = isCritical ? (Math.sin(elapsed * 43 + rig.phaseOffset) * 0.055) : 0;
        const glitchZ = isCritical ? (Math.cos(elapsed * 37 + rig.phaseOffset) * 0.055) : 0;
        rig.bodyGroup.position.set(glitchX, rig.basePosition.y + floatY, glitchZ);

        // Counter-rotating cores & orbital rings
        const rotBoost = isCritical ? 2.4 : isWarning ? 1.5 : 1.0;
        if (rig.spinCore) {
          rig.spinCore.rotation.y += dt * 0.72 * rotBoost;
          rig.spinCore.rotation.x += dt * 0.34 * rotBoost;
        }
        if (rig.outerCage) {
          rig.outerCage.rotation.y -= dt * 0.45 * rotBoost;
        }
        rig.orbitRings.forEach((ring, ri) => {
          const dir = ri % 2 === 0 ? 1 : -1;
          ring.rotation.z += dt * (0.42 + ri * 0.18) * dir * rotBoost;
          ring.rotation.y += dt * 0.25 * dir * rotBoost;
        });

        // Smooth color interpolation across emissive & wireframe parts
        const colorLerp = 1 - Math.exp(-5.0 * dt);
        rig.emissiveMaterials.forEach((mat) => {
          mat.color.lerp(targetColor, colorLerp);
          mat.emissive.lerp(targetColor, colorLerp);
          const pulseBoost = isCritical
            ? 2.2 + Math.sin(elapsed * 10) * 0.65
            : isHighlighted
              ? 2.0
              : node.kind === 'neural-core'
                ? 1.9
                : 1.45;
          mat.emissiveIntensity = pulseBoost;
        });
        rig.wireframeMaterials.forEach((mat) => {
          mat.color.lerp(targetColor, colorLerp);
        });
        rig.floorRingMat.color.lerp(targetColor, colorLerp);
        rig.floorRingMat.opacity = isHighlighted ? 0.85 : isCritical ? 0.75 : 0.38;

        // Selection ring opacity
        const selMat = rig.selectionRing.material as THREE.MeshBasicMaterial;
        selMat.opacity = THREE.MathUtils.damp(selMat.opacity, isHighlighted ? 0.78 : 0.0, 8, dt);
        selMat.color.lerp(targetColor, colorLerp);

        // Animated Warning Wireframe Dome + Shockwave Rings for compromised/warning nodes
        if (isCritical || isWarning) {
          rig.warningDome.visible = true;
          rig.warningMaterial.uniforms.uTime.value = elapsed;
          rig.warningMaterial.uniforms.uColor.value.lerp(targetColor, colorLerp);
          rig.warningMaterial.uniforms.uOpacity.value = THREE.MathUtils.damp(
            rig.warningMaterial.uniforms.uOpacity.value,
            isCritical ? 0.92 : 0.58,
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

        // Animated Glowing Emerald/Cyan Hexagonal Shield Dome on mitigated nodes
        const targetShield = isShielded ? 1 : 0;
        rig.shieldProgress = THREE.MathUtils.damp(rig.shieldProgress, targetShield, 4.8, dt);
        if (rig.shieldProgress > 0.02) {
          rig.shieldDome.visible = true;
          rig.shieldDome.scale.setScalar(0.35 + rig.shieldProgress * 0.65);
          rig.shieldDome.rotation.y += dt * 0.35;
          rig.shieldMaterial.uniforms.uTime.value = elapsed;
          rig.shieldMaterial.uniforms.uOpacity.value = rig.shieldProgress * 0.95;
        } else {
          rig.shieldDome.visible = false;
        }
      });

      // Animate Curved Links & Attack Laser Arcs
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
          lv.baseMat.color.lerp(STATUS_COLORS.healthy, 1 - Math.exp(-4 * dt));
          lv.baseMat.opacity = 0.28;
          lv.laserTube.visible = false;
        }
      });

      // Animate InstancedMesh glowing data packets along CatmullRomCurve3 paths
      for (let i = 0; i < packets.length; i++) {
        const p = packets[i];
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
        packetMesh.setMatrixAt(i, _scratchMat4);

        const srcNode = state.nodes.find((n) => n.id === lv.sourceId);
        const dstNode = state.nodes.find((n) => n.id === lv.targetId);
        if (isAttackLink) {
          _scratchColor.copy(isWarningScenario ? STATUS_COLORS.warning : STATUS_COLORS.critical);
        } else if (srcNode?.status === 'shielded' || dstNode?.status === 'shielded') {
          _scratchColor.copy(STATUS_COLORS.shielded);
        } else {
          _scratchColor.copy(STATUS_COLORS.healthy);
        }
        packetMesh.setColorAt(i, _scratchColor);
      }
      packetMesh.instanceMatrix.needsUpdate = true;
      if (packetMesh.instanceColor) {
        packetMesh.instanceColor.needsUpdate = true;
      }

      // Animate Mitigation Particle Bursts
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

      // Render frame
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

    // Strict cleanup of all WebGL resources, geometries, materials, and listeners on unmount
    return () => {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      window.removeEventListener('resize', handleResize);
      resizeObserver.disconnect();
      controls.removeEventListener('start', cancelCameraTransition);
      controls.dispose();

      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointerleave', onPointerLeave);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);

      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh || (obj as THREE.Line).isLine || (obj as THREE.Points).isPoints) {
          const renderable = obj as THREE.Mesh;
          if (renderable.geometry) {
            renderable.geometry.dispose();
          }
          if (renderable.material) {
            if (Array.isArray(renderable.material)) {
              renderable.material.forEach((m) => m.dispose());
            } else {
              renderable.material.dispose();
            }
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
      className="fixed inset-0 w-full h-full z-0"
      aria-label="Interactive 3D Enterprise Network Security Topology"
    />
  );
}
