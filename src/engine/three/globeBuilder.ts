import * as THREE from 'three';
import {
  AMBIENT_FLOW_CITIES,
  BASELINE_GEO_ARCS,
  DATA_CENTERS,
  formatLat,
  formatLon,
  GEO_HUB_MAP,
  GEO_HUBS,
  GLOBE_RADIUS,
  latLonToVector3,
  nearestDataCenters,
  ORIGIN_HUBS,
} from '../../data/geoData';
import type { AttackScenario, GeoHub } from '../../types/soc';
import { createRealWorldEarthTexture, extractIndiaSovereignRings } from './earthTexture';
import { createCalloutSprite, createMicroLabelSprite } from './labelSprite';
import {
  createArcTrailMaterial,
  createAtmosphereMaterial,
  createBeamMaterial,
  createEarthMaterial,
  createShieldDomeMaterial,
} from './shaders';

export interface GeoHubRig {
  hub: GeoHub;
  anchor: THREE.Group;
  surfacePos: THREE.Vector3;
  normal: THREE.Vector3;
  beaconMat: THREE.MeshStandardMaterial;
  beamMat?: THREE.ShaderMaterial;
  ringMat: THREE.MeshBasicMaterial;
  pulseRing: THREE.Mesh;
  pulseRingMat: THREE.MeshBasicMaterial;
  hitProxy: THREE.Mesh;
  labelSprite: THREE.Sprite;
  shockwaveRings: THREE.Mesh[];
  shieldDome?: THREE.Mesh;
  shieldMaterial?: THREE.ShaderMaterial;
  shieldProgress: number;
}

export interface PacketFlowArc {
  curve: THREE.QuadraticBezierCurve3;
  countryCode: string;
  isBackbone: boolean;
}

export interface SatelliteRig {
  orbitGroup: THREE.Group;
  craftGroup: THREE.Group;
  radius: number;
  speed: number;
  phase: number;
}

export interface DynamicAttackArcVisual {
  sourceHubId: string;
  targetHubId: string;
  countryCode: string;
  blocked: boolean;
  curve: THREE.QuadraticBezierCurve3;
  tube: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  deflectRing?: THREE.Mesh;
}

interface BatchedTrailMeta {
  countryCode: string;
  baseKind: 0 | 1;
  vertStart: number;
  vertCount: number;
}

export interface GlobeWorldRig {
  root: THREE.Group;
  spinGroup: THREE.Group;
  earthTexture: THREE.CanvasTexture;
  earthMat: THREE.ShaderMaterial;
  atmosphereMat: THREE.ShaderMaterial;
  arcTrailMat: THREE.ShaderMaterial;
  arcTrailAttrKind: THREE.BufferAttribute;
  equatorRingMat: THREE.MeshBasicMaterial;
  outerPostureRing: THREE.Mesh;
  outerPostureRingMat: THREE.MeshBasicMaterial;
  perimeterShieldShell: THREE.Mesh;
  perimeterShieldMat: THREE.MeshBasicMaterial;
  satellites: SatelliteRig[];
  hubRigs: Map<string, GeoHubRig>;
  hitProxies: THREE.Object3D[];
  packetArcs: PacketFlowArc[];
  dynamicAttackGroup: THREE.Group;
  breachCalloutGroup: THREE.Group;
  packetMesh: THREE.InstancedMesh;
  packets: Array<{ arcIndex: number; t: number; speed: number; direction: 1 | -1 }>;
  attackPacketMesh: THREE.InstancedMesh;
  attackPackets: Array<{ arcSlot: number; t: number; speed: number }>;
  updateBlockedCountries: (blockedCodes: string[]) => void;
  setBreachCallout: (scenario: AttackScenario | null, liveGbps: number) => void;
  dispose: () => void;
}

export function buildGeoArcCurve(
  src: THREE.Vector3,
  dst: THREE.Vector3,
  altitudeBoost = 0,
): THREE.QuadraticBezierCurve3 {
  const dist = src.distanceTo(dst);
  const mid = src.clone().add(dst).multiplyScalar(0.5);
  const lift = GLOBE_RADIUS + Math.min(5.6, 1.1 + dist * 0.26) + altitudeBoost;
  if (mid.lengthSq() < 0.001) {
    mid.set(0, lift, 0);
  } else {
    mid.normalize().multiplyScalar(lift);
  }
  return new THREE.QuadraticBezierCurve3(src.clone(), mid, dst.clone());
}

/** Computes real-time UTC subsolar direction vector so Earth shows an authentic day/night terminator. */
export function computeRealTimeSunDirection(now = new Date(), globeSpinY = 0): THREE.Vector3 {
  const startOfYear = Date.UTC(now.getUTCFullYear(), 0, 0);
  const dayOfYear = (now.getTime() - startOfYear) / 86_400_000;
  // Approximate solar declination (-23.44° to +23.44°)
  const declinationDeg = -23.44 * Math.cos(((2 * Math.PI) / 365.24) * (dayOfYear + 10));
  const utcHours = now.getUTCHours() + now.getUTCMinutes() / 60 + now.getUTCSeconds() / 3600;
  const subsolarLon = (12 - utcHours) * 15;
  const [sx, sy, sz] = latLonToVector3(declinationDeg, subsolarLon, 1);
  const v = new THREE.Vector3(sx, sy, sz);
  v.applyAxisAngle(new THREE.Vector3(0, 1, 0), globeSpinY);
  return v.normalize();
}

export function buildGlobeWorld(maxAnisotropy: number): GlobeWorldRig {
  const root = new THREE.Group();
  const spinGroup = new THREE.Group();
  spinGroup.rotation.y = 0;
  root.add(spinGroup);

  // 1. Real-World 4096x2048 Earth Sphere from world-atlas/countries-50m.json + Day/Night Terminator Shader
  const earthTexture = createRealWorldEarthTexture(maxAnisotropy);
  const earthMat = createEarthMaterial(earthTexture);
  const earthMesh = new THREE.Mesh(new THREE.SphereGeometry(GLOBE_RADIUS, 112, 84), earthMat);
  spinGroup.add(earthMesh);

  // 1b. High-Precision 3D Vector Sovereign India Coastline & Boundary (1:50m MultiPolygon · 1,518 vertices)
  const indiaRings = extractIndiaSovereignRings();
  if (indiaRings.length > 0) {
    const segPositions: number[] = [];
    const boundaryRadius = GLOBE_RADIUS * 1.0022;
    for (const ring of indiaRings) {
      for (let i = 0; i < ring.length - 1; i++) {
        const [lonA, latA] = ring[i];
        const [lonB, latB] = ring[i + 1];
        const [ax, ay, az] = latLonToVector3(latA, lonA, boundaryRadius);
        const [bx, by, bz] = latLonToVector3(latB, lonB, boundaryRadius);
        segPositions.push(ax, ay, az, bx, by, bz);
      }
    }
    if (segPositions.length > 0) {
      const sovereignGeo = new THREE.BufferGeometry();
      sovereignGeo.setAttribute(
        'position',
        new THREE.Float32BufferAttribute(segPositions, 3),
      );
      const sovereignMat = new THREE.LineBasicMaterial({
        color: '#A5F3FC',
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const sovereignBoundary = new THREE.LineSegments(sovereignGeo, sovereignMat);
      sovereignBoundary.renderOrder = 2;
      spinGroup.add(sovereignBoundary);
    }
  }

  // 2. Subtle Orbital Geodesic Wireframe Grid
  const orbitalShell = new THREE.Mesh(
    new THREE.IcosahedronGeometry(GLOBE_RADIUS + 0.12, 3),
    new THREE.MeshBasicMaterial({
      color: '#38BDF8',
      wireframe: true,
      transparent: true,
      opacity: 0.032,
      depthWrite: false,
    }),
  );
  spinGroup.add(orbitalShell);

  // 3. Global Zero-Trust Perimeter Shield Shell (pulses subtly when Geo-IP blocks or Full Lockdown active)
  const perimeterShieldMat = new THREE.MeshBasicMaterial({
    color: '#10B981',
    wireframe: true,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const perimeterShieldShell = new THREE.Mesh(
    new THREE.IcosahedronGeometry(GLOBE_RADIUS + 1.45, 2),
    perimeterShieldMat,
  );
  spinGroup.add(perimeterShieldShell);

  // 4. Custom GLSL Fresnel Atmospheric Rim-Glow Shader
  const atmosphereMat = createAtmosphereMaterial();
  const atmosphereMesh = new THREE.Mesh(
    new THREE.SphereGeometry(GLOBE_RADIUS * 1.13, 56, 40),
    atmosphereMat,
  );
  atmosphereMesh.renderOrder = 4;
  root.add(atmosphereMesh);

  // 5. Equatorial & Defense-Posture Orbital Sensor Rings
  const equatorRingMat = new THREE.MeshBasicMaterial({
    color: '#38BDF8',
    transparent: true,
    opacity: 0.2,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const equatorRing = new THREE.Mesh(
    new THREE.RingGeometry(GLOBE_RADIUS + 1.25, GLOBE_RADIUS + 1.31, 112),
    equatorRingMat,
  );
  equatorRing.rotation.x = Math.PI / 2;
  root.add(equatorRing);

  const outerPostureRingMat = new THREE.MeshBasicMaterial({
    color: '#10B981',
    transparent: true,
    opacity: 0.16,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const outerPostureRing = new THREE.Mesh(
    new THREE.RingGeometry(GLOBE_RADIUS + 2.05, GLOBE_RADIUS + 2.12, 112),
    outerPostureRingMat,
  );
  outerPostureRing.rotation.set(Math.PI / 2.35, 0.25, 0);
  root.add(outerPostureRing);

  // 6. Orbital Reconnaissance Satellites tracing faint arcs around Earth
  const satellites: SatelliteRig[] = [];
  const satConfigs: Array<{ radius: number; rx: number; rz: number; speed: number; phase: number }> = [
    { radius: GLOBE_RADIUS + 2.45, rx: 0.92, rz: 0.28, speed: 0.24, phase: 0.2 },
    { radius: GLOBE_RADIUS + 2.95, rx: -0.68, rz: 0.85, speed: -0.19, phase: 2.3 },
    { radius: GLOBE_RADIUS + 3.35, rx: 1.32, rz: -0.44, speed: 0.15, phase: 4.1 },
  ];

  const satBodyMat = new THREE.MeshStandardMaterial({
    color: '#E2E8F0',
    emissive: '#38BDF8',
    emissiveIntensity: 0.75,
    metalness: 0.8,
    roughness: 0.25,
  });
  const satWingMat = new THREE.MeshStandardMaterial({
    color: '#0C2D48',
    emissive: '#00E5FF',
    emissiveIntensity: 0.45,
    metalness: 0.6,
    roughness: 0.3,
  });

  satConfigs.forEach((cfg) => {
    const orbitGroup = new THREE.Group();
    orbitGroup.rotation.set(cfg.rx, 0, cfg.rz);
    root.add(orbitGroup);

    // Faint orbital trace arc
    const orbitPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 96; i++) {
      const a = (i / 96) * Math.PI * 2;
      orbitPts.push(new THREE.Vector3(Math.cos(a) * cfg.radius, 0, Math.sin(a) * cfg.radius));
    }
    const trackLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(orbitPts),
      new THREE.LineBasicMaterial({
        color: '#38BDF8',
        transparent: true,
        opacity: 0.11,
        depthWrite: false,
      }),
    );
    orbitGroup.add(trackLine);

    const craftGroup = new THREE.Group();
    const bus = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), satBodyMat);
    craftGroup.add(bus);

    const wings = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.02, 0.13), satWingMat);
    craftGroup.add(wings);

    // Subtle nadir telemetry scan cone pointing toward Earth center
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(0.32, 1.45, 12, 1, true),
      new THREE.MeshBasicMaterial({
        color: '#00E5FF',
        transparent: true,
        opacity: 0.075,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    cone.rotation.z = Math.PI / 2;
    cone.position.x = -0.78;
    craftGroup.add(cone);

    orbitGroup.add(craftGroup);
    satellites.push({
      orbitGroup,
      craftGroup,
      radius: cfg.radius,
      speed: cfg.speed,
      phase: cfg.phase,
    });
  });

  // 7. Real-World Geo Hubs (6 Protected Enterprise Data Centers + 12 Global Origin Cities)
  const hubRigs = new Map<string, GeoHubRig>();
  const hitProxies: THREE.Object3D[] = [];
  const upAxis = new THREE.Vector3(0, 1, 0);

  GEO_HUBS.forEach((hub) => {
    const [sx, sy, sz] = latLonToVector3(hub.lat, hub.lon, GLOBE_RADIUS + 0.03);
    const surfacePos = new THREE.Vector3(sx, sy, sz);
    const normal = surfacePos.clone().normalize();

    const anchor = new THREE.Group();
    anchor.position.copy(surfacePos);
    anchor.quaternion.setFromUnitVectors(upAxis, normal);
    spinGroup.add(anchor);

    const isDc = hub.type === 'datacenter';
    const initialHex = isDc ? '#00E5FF' : '#38BDF8';

    const beaconMat = new THREE.MeshStandardMaterial({
      color: initialHex,
      emissive: initialHex,
      emissiveIntensity: isDc ? 0.95 : 0.78,
      roughness: 0.24,
      metalness: 0.38,
    });

    let beamMat: THREE.ShaderMaterial | undefined;

    if (isDc) {
      // Compact luminous Indian Sovereign Data Center pillar + hex pad + vertical beam
      const pad = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.25, 0.08, 6),
        new THREE.MeshStandardMaterial({ color: '#0B162B', roughness: 0.35, metalness: 0.84 }),
      );
      pad.position.y = 0.04;
      anchor.add(pad);

      const coreSpire = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.078, 0.82, 6), beaconMat);
      coreSpire.position.y = 0.44;
      anchor.add(coreSpire);

      beamMat = createBeamMaterial('#00E5FF');
      const lightPillar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.095, 0.15, 1.32, 12, 1, true),
        beamMat,
      );
      lightPillar.position.y = 0.68;
      anchor.add(lightPillar);

      const crown = new THREE.Mesh(new THREE.OctahedronGeometry(0.125, 0), beaconMat);
      crown.position.y = 0.94;
      anchor.add(crown);
    } else {
      // Threat / Traffic Origin City: crisp low-profile tactical node pin
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 12), beaconMat);
      dot.position.y = 0.11;
      anchor.add(dot);

      const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.036, 0.34, 6), beaconMat);
      pin.position.y = 0.22;
      anchor.add(pin);
    }

    const ringMat = new THREE.MeshBasicMaterial({
      color: initialHex,
      transparent: true,
      opacity: isDc ? 0.72 : 0.4,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const baseRing = new THREE.Mesh(
      new THREE.RingGeometry(isDc ? 0.23 : 0.16, isDc ? 0.3 : 0.22, 36),
      ringMat,
    );
    baseRing.rotation.x = -Math.PI / 2;
    baseRing.position.y = 0.035;
    anchor.add(baseRing);

    // Continuous pulsing sonar ring on Data Centers & origins
    const pulseRingMat = new THREE.MeshBasicMaterial({
      color: initialHex,
      transparent: true,
      opacity: isDc ? 0.45 : 0.2,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const pulseRing = new THREE.Mesh(
      new THREE.RingGeometry(isDc ? 0.28 : 0.21, isDc ? 0.33 : 0.25, 36),
      pulseRingMat,
    );
    pulseRing.rotation.x = -Math.PI / 2;
    pulseRing.position.y = 0.04;
    anchor.add(pulseRing);

    // 3 Staggered expanding crimson shockwave rings (activate on breach)
    const shockwaveRings: THREE.Mesh[] = [];
    for (let i = 0; i < 3; i++) {
      const swMat = new THREE.MeshBasicMaterial({
        color: '#FF2A55',
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const sw = new THREE.Mesh(new THREE.RingGeometry(0.26, 0.36, 44), swMat);
      sw.rotation.x = -Math.PI / 2;
      sw.position.y = 0.06;
      sw.visible = false;
      anchor.add(sw);
      shockwaveRings.push(sw);
    }

    // Emerald Hexagonal Defense Shield Dome on Protected Data Centers
    let shieldDome: THREE.Mesh | undefined;
    let shieldMaterial: THREE.ShaderMaterial | undefined;
    if (isDc) {
      shieldMaterial = createShieldDomeMaterial();
      shieldDome = new THREE.Mesh(new THREE.IcosahedronGeometry(0.66, 2), shieldMaterial);
      shieldDome.position.y = 0.32;
      shieldDome.visible = false;
      shieldDome.renderOrder = 8;
      anchor.add(shieldDome);
    }

    // Invisible raycast hit sphere (sized so closely spaced Indian hubs never overlap hitboxes)
    const hitProxy = new THREE.Mesh(
      new THREE.SphereGeometry(isDc ? 0.44 : 0.46, 10, 10),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    hitProxy.position.y = isDc ? 0.4 : 0.22;
    hitProxy.userData = { kind: 'geo', hubId: hub.id };
    anchor.add(hitProxy);
    hitProxies.push(hitProxy);

    // Toggleable crisp 3D micro-label
    const labelSprite = createMicroLabelSprite(
      isDc ? `${hub.shortName} · ${hub.city}` : hub.city,
      isDc ? hub.asn : `${hub.countryCode} · ${hub.asn}`,
      isDc ? '#00E5FF' : '#38BDF8',
      isDc ? 1.52 : 1.48,
    );
    labelSprite.position.set(0, isDc ? 1.32 : 0.84, 0);
    anchor.add(labelSprite);

    hubRigs.set(hub.id, {
      hub,
      anchor,
      surfacePos,
      normal,
      beaconMat,
      beamMat,
      ringMat,
      pulseRing,
      pulseRingMat,
      hitProxy,
      labelSprite,
      shockwaveRings,
      shieldDome,
      shieldMaterial,
      shieldProgress: 0,
    });
  });

  // 8. Hundreds of High-Arcing 3D Bézier Laser Trails (Single Draw-Call Batched LineSegments)
  interface RawTrailSpec {
    curve: THREE.QuadraticBezierCurve3;
    countryCode: string;
    baseKind: 0 | 1;
    seed: number;
    speed: number;
    includePackets: boolean;
  }

  const rawTrails: RawTrailSpec[] = [];
  let trailIdx = 0;

  // 8a. 6 Protected DC-to-DC mTLS Backbone Arcs
  BASELINE_GEO_ARCS.forEach((arcDef) => {
    const src = hubRigs.get(arcDef.sourceHubId);
    const dst = hubRigs.get(arcDef.targetHubId);
    if (!src || !dst) return;
    trailIdx += 1;
    rawTrails.push({
      curve: buildGeoArcCurve(src.surfacePos, dst.surfacePos, 0.35),
      countryCode: src.hub.countryCode,
      baseKind: 0,
      seed: (trailIdx * 0.37) % 1,
      speed: 0.24 + (trailIdx % 5) * 0.03,
      includePackets: true,
    });
  });

  // 8b. 12 Named Origin Hubs -> 2 Nearest Protected Data Centers (24 primary ingress arcs)
  ORIGIN_HUBS.forEach((origin) => {
    const src = hubRigs.get(origin.id);
    if (!src) return;
    const targets = nearestDataCenters(origin.lat, origin.lon, 2);
    targets.forEach((dc, ti) => {
      const dst = hubRigs.get(dc.id);
      if (!dst) return;
      trailIdx += 1;
      rawTrails.push({
        curve: buildGeoArcCurve(src.surfacePos, dst.surfacePos, ti * 0.22),
        countryCode: origin.countryCode,
        baseKind: 1,
        seed: (trailIdx * 0.193) % 1,
        speed: 0.3 + ((trailIdx * 7) % 9) * 0.035,
        includePackets: ti === 0,
      });
    });
  });

  // 8c. ~120 Global Metro Ambient Laser Trails -> Nearest Data Centers (total ~150+ high-arcing laser trails!)
  AMBIENT_FLOW_CITIES.forEach((city, ci) => {
    const [sx, sy, sz] = latLonToVector3(city.lat, city.lon, GLOBE_RADIUS + 0.03);
    const srcVec = new THREE.Vector3(sx, sy, sz);
    const nearestTwo = nearestDataCenters(city.lat, city.lon, 2);
    nearestTwo.forEach((dc, di) => {
      // Primary nearest DC for all 56 cities + secondary cross-ocean DC for every other city (~84 + 30 = 114 + 30 = 144 trails)
      if (di === 1 && ci % 2 !== 0) return;
      const dst = hubRigs.get(dc.id);
      if (!dst) return;
      trailIdx += 1;
      rawTrails.push({
        curve: buildGeoArcCurve(srcVec, dst.surfacePos, (ci % 4) * 0.18),
        countryCode: city.cc,
        baseKind: 1,
        seed: (trailIdx * 0.271) % 1,
        speed: 0.26 + ((trailIdx * 11) % 10) * 0.032,
        includePackets: ci % 3 === 0 && di === 0,
      });
    });
  });

  // Build single batched LineSegments BufferGeometry
  const SEGMENTS_PER_ARC = 36;
  const vertsPerArc = SEGMENTS_PER_ARC * 2;
  const totalVerts = rawTrails.length * vertsPerArc;
  const positions = new Float32Array(totalVerts * 3);
  const attrT = new Float32Array(totalVerts);
  const attrSeed = new Float32Array(totalVerts);
  const attrKind = new Float32Array(totalVerts);
  const attrSpeed = new Float32Array(totalVerts);

  const batchedMeta: BatchedTrailMeta[] = [];
  const packetArcs: PacketFlowArc[] = [];
  const tmpA = new THREE.Vector3();
  const tmpB = new THREE.Vector3();

  rawTrails.forEach((trail, idx) => {
    const vStart = idx * vertsPerArc;
    for (let s = 0; s < SEGMENTS_PER_ARC; s++) {
      const t0 = s / SEGMENTS_PER_ARC;
      const t1 = (s + 1) / SEGMENTS_PER_ARC;
      trail.curve.getPoint(t0, tmpA);
      trail.curve.getPoint(t1, tmpB);

      const vi = vStart + s * 2;
      positions[vi * 3] = tmpA.x;
      positions[vi * 3 + 1] = tmpA.y;
      positions[vi * 3 + 2] = tmpA.z;
      positions[(vi + 1) * 3] = tmpB.x;
      positions[(vi + 1) * 3 + 1] = tmpB.y;
      positions[(vi + 1) * 3 + 2] = tmpB.z;

      attrT[vi] = t0;
      attrT[vi + 1] = t1;
      attrSeed[vi] = trail.seed;
      attrSeed[vi + 1] = trail.seed;
      attrKind[vi] = trail.baseKind;
      attrKind[vi + 1] = trail.baseKind;
      attrSpeed[vi] = trail.speed;
      attrSpeed[vi + 1] = trail.speed;
    }

    batchedMeta.push({
      countryCode: trail.countryCode,
      baseKind: trail.baseKind,
      vertStart: vStart,
      vertCount: vertsPerArc,
    });

    if (trail.includePackets) {
      packetArcs.push({
        curve: trail.curve,
        countryCode: trail.countryCode,
        isBackbone: trail.baseKind === 0,
      });
    }
  });

  const arcGeo = new THREE.BufferGeometry();
  arcGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  arcGeo.setAttribute('aT', new THREE.BufferAttribute(attrT, 1));
  arcGeo.setAttribute('aSeed', new THREE.BufferAttribute(attrSeed, 1));
  const arcTrailAttrKind = new THREE.BufferAttribute(attrKind, 1);
  arcTrailAttrKind.setUsage(THREE.DynamicDrawUsage);
  arcGeo.setAttribute('aKind', arcTrailAttrKind);
  arcGeo.setAttribute('aSpeed', new THREE.BufferAttribute(attrSpeed, 1));

  const arcTrailMat = createArcTrailMaterial();
  const arcLines = new THREE.LineSegments(arcGeo, arcTrailMat);
  arcLines.renderOrder = 3;
  spinGroup.add(arcLines);

  // 9. Dynamic Active Breach Strike Tubes + Floating 3D Callout Tag Group
  const dynamicAttackGroup = new THREE.Group();
  spinGroup.add(dynamicAttackGroup);

  const breachCalloutGroup = new THREE.Group();
  spinGroup.add(breachCalloutGroup);

  // 10. Instanced Traveling Plasma Packets along Global Arcs
  const packetsPerArc = 5;
  const totalPackets = packetArcs.length * packetsPerArc;
  const packetGeo = new THREE.SphereGeometry(0.068, 8, 8);
  const packetMat = new THREE.MeshBasicMaterial({
    color: '#FFFFFF',
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const packetMesh = new THREE.InstancedMesh(packetGeo, packetMat, totalPackets);
  packetMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  spinGroup.add(packetMesh);

  const packets: Array<{ arcIndex: number; t: number; speed: number; direction: 1 | -1 }> = [];
  for (let a = 0; a < packetArcs.length; a++) {
    for (let k = 0; k < packetsPerArc; k++) {
      packets.push({
        arcIndex: a,
        t: (k / packetsPerArc + a * 0.083) % 1,
        speed: 0.16 + ((a * 13 + k * 7) % 11) * 0.013,
        direction: packetArcs[a].isBackbone && k % 2 === 1 ? -1 : 1,
      });
    }
  }

  // 11. Dedicated High-Velocity Breach Strike Plasma Packets
  const maxAttackPackets = 60;
  const attackPacketGeo = new THREE.SphereGeometry(0.115, 8, 8);
  const attackPacketMat = new THREE.MeshBasicMaterial({
    color: '#FFFFFF',
    transparent: true,
    opacity: 0.96,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const attackPacketMesh = new THREE.InstancedMesh(attackPacketGeo, attackPacketMat, maxAttackPackets);
  attackPacketMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  attackPacketMesh.count = 0;
  spinGroup.add(attackPacketMesh);

  const attackPackets: Array<{ arcSlot: number; t: number; speed: number }> = [];
  for (let i = 0; i < maxAttackPackets; i++) {
    attackPackets.push({
      arcSlot: i % 3,
      t: (i / maxAttackPackets) % 1,
      speed: 0.44 + (i % 7) * 0.042,
    });
  }

  const updateBlockedCountries = (blockedCodes: string[]) => {
    const blockedSet = new Set(blockedCodes);
    const arr = arcTrailAttrKind.array as Float32Array;
    batchedMeta.forEach((meta) => {
      const nextKind =
        meta.baseKind === 0 ? 0 : blockedSet.has(meta.countryCode) ? 2 : 1;
      for (let i = 0; i < meta.vertCount; i++) {
        arr[meta.vertStart + i] = nextKind;
      }
    });
    arcTrailAttrKind.needsUpdate = true;
  };

  let currentCalloutScenarioKey = '';
  const clearBreachCallout = () => {
    while (breachCalloutGroup.children.length > 0) {
      const child = breachCalloutGroup.children.pop()!;
      if ((child as THREE.Sprite).isSprite) {
        const sp = child as THREE.Sprite;
        sp.material.map?.dispose();
        sp.material.dispose();
      } else if ((child as THREE.Line).isLine) {
        const ln = child as THREE.Line;
        ln.geometry.dispose();
        (ln.material as THREE.Material).dispose();
      }
    }
  };

  const setBreachCallout = (scenario: AttackScenario | null, liveGbps: number) => {
    const key = scenario ? `${scenario.id}:${Math.round(liveGbps)}` : 'none';
    if (key === currentCalloutScenarioKey) return;
    currentCalloutScenarioKey = key;
    clearBreachCallout();

    if (!scenario) return;
    const targetDc = DATA_CENTERS.find((d) => d.id === scenario.targetHubId) ?? GEO_HUB_MAP[scenario.targetHubId];
    const rig = targetDc ? hubRigs.get(targetDc.id) : undefined;
    if (!targetDc || !rig) return;

    const accent = scenario.isFalsePositive ? '#F59E0B' : '#FF2A55';
    const sprite = createCalloutSprite(
      scenario.isFalsePositive
        ? `FESTIVE PEAK · ${targetDc.city.toUpperCase()}`
        : `CERT-IN BREACH · ${targetDc.city.toUpperCase()}`,
      [
        { label: 'LAT/LON', value: `${formatLat(targetDc.lat)} ${formatLon(targetDc.lon)}` },
        { label: 'SRC ASN', value: `${scenario.sourceAsn} (${scenario.sourceCountryCode})` },
        { label: 'INGRESS', value: `${liveGbps.toFixed(1)} Gbps · ${scenario.mitreId}` },
      ],
      accent,
      3.55,
    );

    const calloutPos = rig.surfacePos.clone().addScaledVector(rig.normal, 2.35);
    sprite.position.copy(calloutPos);
    breachCalloutGroup.add(sprite);

    const crownPos = rig.surfacePos.clone().addScaledVector(rig.normal, 0.98);
    const leaderGeo = new THREE.BufferGeometry().setFromPoints([crownPos, calloutPos]);
    const leaderLine = new THREE.Line(
      leaderGeo,
      new THREE.LineBasicMaterial({
        color: accent,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      }),
    );
    breachCalloutGroup.add(leaderLine);
  };

  const dispose = () => {
    clearBreachCallout();
    earthTexture.dispose();
    root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh || (obj as THREE.Line).isLine || (obj as THREE.Sprite).isSprite) {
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
  };

  return {
    root,
    spinGroup,
    earthTexture,
    earthMat,
    atmosphereMat,
    arcTrailMat,
    arcTrailAttrKind,
    equatorRingMat,
    outerPostureRing,
    outerPostureRingMat,
    perimeterShieldShell,
    perimeterShieldMat,
    satellites,
    hubRigs,
    hitProxies,
    packetArcs,
    dynamicAttackGroup,
    breachCalloutGroup,
    packetMesh,
    packets,
    attackPacketMesh,
    attackPackets,
    updateBlockedCountries,
    setBreachCallout,
    dispose,
  };
}

/** Computes camera position looking at a geographic hub on the currently rotated globe. */
export function computeGlobeFocusPosition(
  hubId: string,
  spinY: number,
  distance = 22.0,
): [number, number, number] {
  const hub = GEO_HUB_MAP[hubId];
  if (!hub) return [0, 7, distance];
  const [x, y, z] = latLonToVector3(hub.lat, hub.lon, distance);
  const rotated = new THREE.Vector3(x, y * 0.94 + 1.4, z).applyAxisAngle(
    new THREE.Vector3(0, 1, 0),
    spinY,
  );
  return [rotated.x, rotated.y, rotated.z];
}
