import * as THREE from 'three';
import {
  BASELINE_GEO_ARCS,
  GEO_HUB_MAP,
  GEO_HUBS,
  GLOBE_RADIUS,
  latLonToVector3,
} from '../data/geoData';
import type { GeoHub } from '../types/soc';
import { createProceduralEarthTexture } from './earthTexture';
import { createMicroLabelSprite } from './labelSprite';
import { createAtmosphereMaterial, createShieldDomeMaterial } from './shaders';

export interface GeoHubRig {
  hub: GeoHub;
  anchor: THREE.Group;
  surfacePos: THREE.Vector3;
  normal: THREE.Vector3;
  beaconMat: THREE.MeshStandardMaterial;
  ringMat: THREE.MeshBasicMaterial;
  hitProxy: THREE.Mesh;
  labelSprite: THREE.Sprite;
  shockwaveRings: THREE.Mesh[];
  shieldDome?: THREE.Mesh;
  shieldMaterial?: THREE.ShaderMaterial;
  shieldProgress: number;
}

export interface GeoArcVisual {
  id: string;
  sourceHubId: string;
  targetHubId: string;
  curve: THREE.QuadraticBezierCurve3;
  baseLine: THREE.Line;
  baseMat: THREE.LineBasicMaterial;
  laserTube: THREE.Mesh;
  laserMat: THREE.MeshBasicMaterial;
}

export interface DynamicAttackArcVisual {
  sourceHubId: string;
  targetHubId: string;
  curve: THREE.QuadraticBezierCurve3;
  tube: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
}

export interface GlobeWorldRig {
  root: THREE.Group;
  spinGroup: THREE.Group;
  earthTexture: THREE.CanvasTexture;
  atmosphereMat: THREE.ShaderMaterial;
  equatorRingMat: THREE.MeshBasicMaterial;
  outerPostureRing: THREE.Mesh;
  outerPostureRingMat: THREE.MeshBasicMaterial;
  hubRigs: Map<string, GeoHubRig>;
  hitProxies: THREE.Object3D[];
  arcVisuals: GeoArcVisual[];
  dynamicAttackGroup: THREE.Group;
  packetMesh: THREE.InstancedMesh;
  packets: Array<{ arcIndex: number; t: number; speed: number; direction: 1 | -1 }>;
  attackPacketMesh: THREE.InstancedMesh;
  attackPackets: Array<{ arcSlot: number; t: number; speed: number }>;
  dispose: () => void;
}

export function buildGeoArcCurve(
  src: THREE.Vector3,
  dst: THREE.Vector3,
  altitudeBoost = 0,
): THREE.QuadraticBezierCurve3 {
  const dist = src.distanceTo(dst);
  const mid = src.clone().add(dst).multiplyScalar(0.5);
  const lift = GLOBE_RADIUS + Math.min(5.2, 1.15 + dist * 0.24) + altitudeBoost;
  if (mid.lengthSq() < 0.001) {
    mid.set(0, lift, 0);
  } else {
    mid.normalize().multiplyScalar(lift);
  }
  return new THREE.QuadraticBezierCurve3(src.clone(), mid, dst.clone());
}

export function buildGlobeWorld(maxAnisotropy: number): GlobeWorldRig {
  const root = new THREE.Group();
  const spinGroup = new THREE.Group();
  // Orient globe nicely toward EMEA/Americas/India initially
  spinGroup.rotation.y = 0;
  root.add(spinGroup);

  // 1. Procedural High-Res 2048x1024 Real-World Earth Sphere
  const earthTexture = createProceduralEarthTexture();
  earthTexture.anisotropy = Math.min(8, maxAnisotropy);

  const earthGeo = new THREE.SphereGeometry(GLOBE_RADIUS, 64, 48);
  const earthMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    map: earthTexture,
    emissive: '#1B82A8',
    emissiveMap: earthTexture,
    emissiveIntensity: 0.42,
    roughness: 0.76,
    metalness: 0.14,
  });
  const earthMesh = new THREE.Mesh(earthGeo, earthMat);
  spinGroup.add(earthMesh);

  // 2. Subtle Wireframe Geodesic Orbital Cage around Earth
  const orbitalShell = new THREE.Mesh(
    new THREE.IcosahedronGeometry(GLOBE_RADIUS + 0.16, 3),
    new THREE.MeshBasicMaterial({
      color: '#00E5FF',
      wireframe: true,
      transparent: true,
      opacity: 0.045,
      depthWrite: false,
    }),
  );
  spinGroup.add(orbitalShell);

  // 3. Custom GLSL Fresnel Atmospheric Rim-Glow Halo
  const atmosphereMat = createAtmosphereMaterial();
  const atmosphereMesh = new THREE.Mesh(
    new THREE.SphereGeometry(GLOBE_RADIUS * 1.135, 48, 36),
    atmosphereMat,
  );
  atmosphereMesh.renderOrder = 4;
  root.add(atmosphereMesh);

  // 4. Equatorial & Defense-Posture Orbital Sensor Rings
  const equatorRingMat = new THREE.MeshBasicMaterial({
    color: '#00E5FF',
    transparent: true,
    opacity: 0.24,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const equatorRing = new THREE.Mesh(
    new THREE.RingGeometry(GLOBE_RADIUS + 1.15, GLOBE_RADIUS + 1.24, 96),
    equatorRingMat,
  );
  equatorRing.rotation.x = Math.PI / 2;
  root.add(equatorRing);

  const outerPostureRingMat = new THREE.MeshBasicMaterial({
    color: '#10B981',
    transparent: true,
    opacity: 0.18,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const outerPostureRing = new THREE.Mesh(
    new THREE.RingGeometry(GLOBE_RADIUS + 1.85, GLOBE_RADIUS + 1.94, 96),
    outerPostureRingMat,
  );
  outerPostureRing.rotation.set(Math.PI / 2.35, 0.25, 0);
  root.add(outerPostureRing);

  // 5. Real-World Geo Hubs (5 Protected Data Centers + 9 Traffic/Threat Origins)
  const hubRigs = new Map<string, GeoHubRig>();
  const hitProxies: THREE.Object3D[] = [];
  const upAxis = new THREE.Vector3(0, 1, 0);

  GEO_HUBS.forEach((hub) => {
    const [sx, sy, sz] = latLonToVector3(hub.lat, hub.lon, GLOBE_RADIUS + 0.04);
    const surfacePos = new THREE.Vector3(sx, sy, sz);
    const normal = surfacePos.clone().normalize();

    const anchor = new THREE.Group();
    anchor.position.copy(surfacePos);
    anchor.quaternion.setFromUnitVectors(upAxis, normal);
    spinGroup.add(anchor);

    const isDc = hub.type === 'datacenter';
    const initialHex = isDc ? '#00F0FF' : '#38BDF8';

    const beaconMat = new THREE.MeshStandardMaterial({
      color: initialHex,
      emissive: initialHex,
      emissiveIntensity: isDc ? 1.1 : 0.85,
      roughness: 0.22,
      metalness: 0.35,
    });

    if (isDc) {
      // Protected Enterprise Data Center: armored hexagonal pad + crystal uplink spire + halo
      const pad = new THREE.Mesh(
        new THREE.CylinderGeometry(0.28, 0.36, 0.1, 6),
        new THREE.MeshStandardMaterial({ color: '#0F1B33', roughness: 0.35, metalness: 0.8 }),
      );
      pad.position.y = 0.05;
      anchor.add(pad);

      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.11, 0.82, 6), beaconMat);
      spire.position.y = 0.45;
      anchor.add(spire);

      const crown = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), beaconMat);
      crown.position.y = 0.96;
      anchor.add(crown);
    } else {
      // Traffic & Threat Origin City: compact glowing pylon
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 12), beaconMat);
      dot.position.y = 0.12;
      anchor.add(dot);

      const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.04, 0.32, 6), beaconMat);
      pin.position.y = 0.22;
      anchor.add(pin);
    }

    const ringMat = new THREE.MeshBasicMaterial({
      color: initialHex,
      transparent: true,
      opacity: isDc ? 0.65 : 0.38,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const baseRing = new THREE.Mesh(
      new THREE.RingGeometry(isDc ? 0.34 : 0.18, isDc ? 0.44 : 0.25, 32),
      ringMat,
    );
    baseRing.rotation.x = -Math.PI / 2;
    baseRing.position.y = 0.04;
    anchor.add(baseRing);

    // 2 Staggered expanding surface shockwave rings (activate on breach)
    const shockwaveRings: THREE.Mesh[] = [];
    for (let i = 0; i < 2; i++) {
      const swMat = new THREE.MeshBasicMaterial({
        color: '#FF2A55',
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const sw = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.42, 36), swMat);
      sw.rotation.x = -Math.PI / 2;
      sw.position.y = 0.06;
      sw.visible = false;
      anchor.add(sw);
      shockwaveRings.push(sw);
    }

    // Optional Emerald Hexagonal Shield Dome on protected Data Centers
    let shieldDome: THREE.Mesh | undefined;
    let shieldMaterial: THREE.ShaderMaterial | undefined;
    if (isDc) {
      shieldMaterial = createShieldDomeMaterial();
      shieldDome = new THREE.Mesh(new THREE.IcosahedronGeometry(0.88, 2), shieldMaterial);
      shieldDome.position.y = 0.38;
      shieldDome.visible = false;
      shieldDome.renderOrder = 8;
      anchor.add(shieldDome);
    }

    // Invisible raycast hit sphere for smooth clicking & hovering
    const hitProxy = new THREE.Mesh(
      new THREE.SphereGeometry(isDc ? 0.72 : 0.48, 10, 10),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    hitProxy.position.y = isDc ? 0.45 : 0.2;
    hitProxy.userData = { kind: 'geo', hubId: hub.id };
    anchor.add(hitProxy);
    hitProxies.push(hitProxy);

    // Toggleable 3D micro-label
    const labelSprite = createMicroLabelSprite(
      isDc ? hub.shortName : hub.city,
      isDc ? `${hub.countryCode} · DC` : `${hub.countryCode} · ${hub.asn}`,
      isDc ? '#00F0FF' : '#38BDF8',
      isDc ? 1.95 : 1.48,
    );
    labelSprite.position.set(0, isDc ? 1.62 : 0.86, 0);
    anchor.add(labelSprite);

    hubRigs.set(hub.id, {
      hub,
      anchor,
      surfacePos,
      normal,
      beaconMat,
      ringMat,
      hitProxy,
      labelSprite,
      shockwaveRings,
      shieldDome,
      shieldMaterial,
      shieldProgress: 0,
    });
  });

  // 6. Baseline Intercontinental Curved 3D Laser Arcs
  const arcVisuals: GeoArcVisual[] = [];
  BASELINE_GEO_ARCS.forEach((arcDef) => {
    const srcHub = hubRigs.get(arcDef.sourceHubId);
    const dstHub = hubRigs.get(arcDef.targetHubId);
    if (!srcHub || !dstHub) return;

    const curve = buildGeoArcCurve(srcHub.surfacePos, dstHub.surfacePos);
    const pts = curve.getPoints(44);
    const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
    const baseMat = new THREE.LineBasicMaterial({
      color: '#00E5FF',
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    const baseLine = new THREE.Line(lineGeo, baseMat);
    spinGroup.add(baseLine);

    const tubeGeo = new THREE.TubeGeometry(curve, 36, 0.052, 6, false);
    const laserMat = new THREE.MeshBasicMaterial({
      color: '#FF2A55',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const laserTube = new THREE.Mesh(tubeGeo, laserMat);
    laserTube.visible = false;
    spinGroup.add(laserTube);

    arcVisuals.push({
      id: arcDef.id,
      sourceHubId: arcDef.sourceHubId,
      targetHubId: arcDef.targetHubId,
      curve,
      baseLine,
      baseMat,
      laserTube,
      laserMat,
    });
  });

  // Dynamic Attack Arc Group (built dynamically when active scenario links non-baseline hubs)
  const dynamicAttackGroup = new THREE.Group();
  spinGroup.add(dynamicAttackGroup);

  // 7. Instanced Traveling Plasma Packets along Baseline Arcs
  const packetsPerArc = 10;
  const totalPackets = arcVisuals.length * packetsPerArc;
  const packetGeo = new THREE.SphereGeometry(0.075, 8, 8);
  const packetMat = new THREE.MeshBasicMaterial({
    color: '#FFFFFF',
    transparent: true,
    opacity: 0.94,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const packetMesh = new THREE.InstancedMesh(packetGeo, packetMat, totalPackets);
  packetMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  spinGroup.add(packetMesh);

  const packets: Array<{ arcIndex: number; t: number; speed: number; direction: 1 | -1 }> = [];
  for (let a = 0; a < arcVisuals.length; a++) {
    for (let k = 0; k < packetsPerArc; k++) {
      packets.push({
        arcIndex: a,
        t: (k / packetsPerArc + a * 0.09) % 1,
        speed: 0.14 + ((a * 17 + k * 7) % 11) * 0.011,
        direction: k % 2 === 0 ? 1 : -1,
      });
    }
  }

  // 8. Dedicated High-Velocity Attack Plasma Packets (for active scenario strike arcs)
  const maxAttackPackets = 48;
  const attackPacketGeo = new THREE.SphereGeometry(0.11, 8, 8);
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
      speed: 0.42 + (i % 7) * 0.04,
    });
  }

  const dispose = () => {
    earthTexture.dispose();
    root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh || (obj as THREE.Line).isLine || (obj as THREE.Sprite).isSprite) {
        const renderable = obj as THREE.Mesh;
        if (renderable.geometry) {
          renderable.geometry.dispose();
        }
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
    atmosphereMat,
    equatorRingMat,
    outerPostureRing,
    outerPostureRingMat,
    hubRigs,
    hitProxies,
    arcVisuals,
    dynamicAttackGroup,
    packetMesh,
    packets,
    attackPacketMesh,
    attackPackets,
    dispose,
  };
}

/**
 * Computes camera position looking at a specific geographic hub on the currently rotated globe.
 */
export function computeGlobeFocusPosition(
  hubId: string,
  spinY: number,
  distance = 22.0,
): [number, number, number] {
  const hub = GEO_HUB_MAP[hubId];
  if (!hub) return [0, 7, distance];
  const [x, y, z] = latLonToVector3(hub.lat, hub.lon, distance);
  const cosY = Math.cos(spinY);
  const sinY = Math.sin(spinY);
  const rx = x * cosY + z * sinY;
  const rz = -x * sinY + z * cosY;
  return [rx, y * 0.92 + 1.8, rz];
}
