import * as THREE from 'three';
import type { TopologyNode } from '../../types/soc';
import { createMicroLabelSprite } from './labelSprite';
import { createShieldDomeMaterial, createWarningDomeMaterial } from './shaders';

export interface NodeRig {
  id: string;
  root: THREE.Group;
  bodyGroup: THREE.Group;
  hitProxy: THREE.Mesh;
  labelSprite: THREE.Sprite;
  emissiveMaterials: THREE.MeshStandardMaterial[];
  wireframeMaterials: THREE.MeshBasicMaterial[];
  orbitRings: THREE.Object3D[];
  spinCore?: THREE.Object3D;
  outerCage?: THREE.Object3D;
  shieldDome: THREE.Mesh;
  shieldMaterial: THREE.ShaderMaterial;
  warningDome: THREE.Mesh;
  warningMaterial: THREE.ShaderMaterial;
  shockwaveRings: THREE.Mesh[];
  floorRing: THREE.Mesh;
  floorRingMat: THREE.MeshBasicMaterial;
  selectionRing: THREE.Mesh;
  basePosition: THREE.Vector3;
  phaseOffset: number;
  shieldProgress: number;
}

export const STATUS_COLORS = {
  healthy: new THREE.Color('#00E5FF'),
  shielded: new THREE.Color('#10B981'),
  warning: new THREE.Color('#F59E0B'),
  critical: new THREE.Color('#FF2A55'),
  isolated: new THREE.Color('#38BDF8'),
};

function createChassisMat(colorHex = '#10182C', roughness = 0.34, metalness = 0.82): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness,
    metalness,
  });
}

function createAccentEmissiveMat(initialHex = '#00F0FF', intensity = 1.6): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: initialHex,
    emissive: initialHex,
    emissiveIntensity: intensity,
    roughness: 0.18,
    metalness: 0.25,
  });
}

function createWireMat(initialHex = '#00F0FF', opacity = 0.45): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    color: initialHex,
    wireframe: true,
    transparent: true,
    opacity,
  });
}

export function buildProceduralNodeRig(node: TopologyNode, index: number): NodeRig {
  const root = new THREE.Group();
  root.position.set(node.position[0], 0, node.position[2]);

  const bodyGroup = new THREE.Group();
  bodyGroup.position.set(0, node.position[1], 0);
  root.add(bodyGroup);

  const emissiveMaterials: THREE.MeshStandardMaterial[] = [];
  const wireframeMaterials: THREE.MeshBasicMaterial[] = [];
  const orbitRings: THREE.Object3D[] = [];
  let spinCore: THREE.Object3D | undefined;
  let outerCage: THREE.Object3D | undefined;

  const darkMetal = createChassisMat('#0D1526', 0.32, 0.86);
  const matteSlate = createChassisMat('#162038', 0.68, 0.45);
  // Controlled emissive intensity so UnrealBloomPass (threshold 0.75, strength 0.48, radius 0.42)
  // keeps the Central Neural Core razor-sharp, layered, and geometric — never blown out
  const coreGlow = createAccentEmissiveMat('#00E5FF', node.kind === 'neural-core' ? 0.62 : 1.02);
  const wireMat = createWireMat('#00E5FF', node.kind === 'neural-core' ? 0.72 : 0.44);
  emissiveMaterials.push(coreGlow);
  wireframeMaterials.push(wireMat);

  if (node.kind === 'neural-core') {
    // 1. Crisp multi-layered counter-rotating geodesic icosahedron (dark faceted obsidian core + sharp wireframe)
    const neuralFacetMat = new THREE.MeshStandardMaterial({
      color: '#040E1C',
      emissive: '#0088A8',
      emissiveIntensity: 0.2,
      roughness: 0.44,
      metalness: 0.62,
      flatShading: true,
    });
    emissiveMaterials.push(neuralFacetMat);

    const innerCore = new THREE.Mesh(new THREE.IcosahedronGeometry(1.12, 1), neuralFacetMat);
    bodyGroup.add(innerCore);
    spinCore = innerCore;

    const innerWire = new THREE.Mesh(new THREE.IcosahedronGeometry(1.15, 1), wireMat);
    innerCore.add(innerWire);

    const midCage = new THREE.Mesh(new THREE.IcosahedronGeometry(1.58, 1), wireMat);
    bodyGroup.add(midCage);
    outerCage = midCage;

    const hexCrown = new THREE.Mesh(new THREE.OctahedronGeometry(1.88, 0), createWireMat('#38BDF8', 0.32));
    wireframeMaterials.push(hexCrown.material as THREE.MeshBasicMaterial);
    bodyGroup.add(hexCrown);
    orbitRings.push(hexCrown);

    // 3 inclined orbital gyroscopic rings
    const ringConfigs: Array<[number, number, number, number]> = [
      [2.25, 0.036, 0.35, 0.15],
      [2.65, 0.028, -0.55, 0.45],
      [3.05, 0.022, 1.12, -0.35],
    ];
    ringConfigs.forEach(([radius, tube, rx, rz]) => {
      const rMesh = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 12, 64), coreGlow);
      rMesh.rotation.set(rx, 0, rz);
      bodyGroup.add(rMesh);
      orbitRings.push(rMesh);
    });

    // Armored lower pedestal collar
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.45, 0.34, 6), darkMetal);
    collar.position.y = -1.65;
    bodyGroup.add(collar);
  } else if (node.kind === 'gateway') {
    // Octagonal perimeter bastion with twin antenna spires & uplink ring
    const baseHex = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.35, 0.48, 8), darkMetal);
    bodyGroup.add(baseHex);

    const upperDeck = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 1.0, 0.42, 8), matteSlate);
    upperDeck.position.y = 0.42;
    bodyGroup.add(upperDeck);

    const beaconCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), coreGlow);
    beaconCore.position.y = 1.05;
    bodyGroup.add(beaconCore);
    spinCore = beaconCore;

    for (const side of [-0.62, 0.62]) {
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.09, 1.35, 6), darkMetal);
      spire.position.set(side, 0.72, 0);
      bodyGroup.add(spire);
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 10), coreGlow);
      tip.position.set(side, 1.42, 0);
      bodyGroup.add(tip);
    }

    const halo = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.03, 10, 48), coreGlow);
    halo.rotation.x = Math.PI / 2;
    halo.position.y = 0.15;
    bodyGroup.add(halo);
    orbitRings.push(halo);
  } else if (node.kind === 'waf') {
    // Layered hexagonal filter baffles stacked vertically with glowing inspection planes
    for (let i = 0; i < 3; i++) {
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(1.12 - i * 0.1, 1.12 - i * 0.1, 0.16, 6), darkMetal);
      plate.position.y = -0.35 + i * 0.42;
      bodyGroup.add(plate);

      const glowLayer = new THREE.Mesh(new THREE.CylinderGeometry(0.95 - i * 0.08, 0.95 - i * 0.08, 0.05, 6), coreGlow);
      glowLayer.position.y = -0.22 + i * 0.42;
      bodyGroup.add(glowLayer);
    }
    const prismFrame = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.25, 1.15, 6, 1, true), wireMat);
    prismFrame.position.y = 0.08;
    bodyGroup.add(prismFrame);
    outerCage = prismFrame;

    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.42, 0.028, 10, 48), coreGlow);
    ring.rotation.set(Math.PI / 2.2, 0.2, 0);
    bodyGroup.add(ring);
    orbitRings.push(ring);
  } else if (node.kind === 'edge-api') {
    // Stepped triangular prism hub with three radiating edge-relay fins
    const corePillar = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.82, 1.15, 3), darkMetal);
    bodyGroup.add(corePillar);

    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.72, 0.68), matteSlate);
      fin.position.set(Math.sin(a) * 0.78, 0.05, Math.cos(a) * 0.78);
      fin.rotation.y = a;
      bodyGroup.add(fin);

      const led = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.56, 0.12), coreGlow);
      led.position.set(Math.sin(a) * 1.05, 0.05, Math.cos(a) * 1.05);
      led.rotation.y = a;
      bodyGroup.add(led);
    }

    const crown = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), coreGlow);
    crown.position.y = 0.88;
    bodyGroup.add(crown);
    spinCore = crown;

    const halo = new THREE.Mesh(new THREE.TorusGeometry(1.38, 0.03, 10, 48), coreGlow);
    halo.rotation.x = Math.PI / 2;
    bodyGroup.add(halo);
    orbitRings.push(halo);
  } else if (node.kind === 'iam-vault') {
    // Heavy armored cylindrical vault drum with interlocking torus security seals
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.02, 1.25, 12), darkMetal);
    bodyGroup.add(drum);

    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.88, 0.22, 12), matteSlate);
    cap.position.y = 0.72;
    bodyGroup.add(cap);

    const keyCore = new THREE.Mesh(new THREE.DodecahedronGeometry(0.42, 0), coreGlow);
    keyCore.position.y = 1.08;
    bodyGroup.add(keyCore);
    spinCore = keyCore;

    const sealA = new THREE.Mesh(new THREE.TorusGeometry(1.32, 0.04, 10, 48), coreGlow);
    sealA.rotation.set(Math.PI / 3, 0.3, 0);
    bodyGroup.add(sealA);
    orbitRings.push(sealA);

    const sealB = new THREE.Mesh(new THREE.TorusGeometry(1.48, 0.03, 10, 48), wireMat);
    sealB.rotation.set(-Math.PI / 3, -0.4, 0.2);
    bodyGroup.add(sealB);
    orbitRings.push(sealB);
  } else if (node.kind === 'app-cluster') {
    // Tri-pod cluster of 3 interconnected server monoliths on hex chassis
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.22, 1.35, 0.22, 6), matteSlate);
    plinth.position.y = -0.5;
    bodyGroup.add(plinth);

    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + Math.PI / 6;
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.15, 0.42), darkMetal);
      blade.position.set(Math.cos(a) * 0.58, 0.12, Math.sin(a) * 0.58);
      bodyGroup.add(blade);

      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.1, 0.46), coreGlow);
      strip.position.set(Math.cos(a) * 0.58, 0.52, Math.sin(a) * 0.58);
      bodyGroup.add(strip);
    }

    const bus = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.045, 10, 32), coreGlow);
    bus.rotation.x = Math.PI / 2;
    bus.position.y = 0.22;
    bodyGroup.add(bus);

    const outerRing = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.025, 10, 48), coreGlow);
    outerRing.rotation.x = Math.PI / 2;
    outerRing.position.y = -0.32;
    bodyGroup.add(outerRing);
    orbitRings.push(outerRing);
  } else if (node.kind === 'k8s-workers') {
    // Hexagonal pod array (6 miniature vertical blade cores around orchestrator spire)
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.45, 1.35, 6), darkMetal);
    bodyGroup.add(hub);

    const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.32, 0), coreGlow);
    orb.position.y = 0.92;
    bodyGroup.add(orb);
    spinCore = orb;

    const podRingGroup = new THREE.Group();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.62, 6), matteSlate);
      pod.position.set(Math.cos(a) * 0.92, -0.08, Math.sin(a) * 0.92);
      podRingGroup.add(pod);

      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.07, 6), coreGlow);
      cap.position.set(Math.cos(a) * 0.92, 0.26, Math.sin(a) * 0.92);
      podRingGroup.add(cap);
    }
    bodyGroup.add(podRingGroup);
    orbitRings.push(podRingGroup);

    const wheel = new THREE.Mesh(new THREE.TorusGeometry(1.36, 0.028, 10, 48), coreGlow);
    wheel.rotation.x = Math.PI / 2;
    wheel.position.y = -0.3;
    bodyGroup.add(wheel);
  } else if (node.kind === 'endpoint-fleet') {
    // Clustered workstation relay deck with angled terminal array plates
    const deck = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.28, 0.2, 8), darkMetal);
    deck.position.y = -0.4;
    bodyGroup.add(deck);

    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const screen = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.42, 0.08), matteSlate);
      screen.position.set(Math.cos(a) * 0.66, 0.06, Math.sin(a) * 0.66);
      screen.rotation.y = -a + Math.PI / 2;
      screen.rotation.x = -0.22;
      bodyGroup.add(screen);

      const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.28, 0.095), coreGlow);
      bezel.position.copy(screen.position);
      bezel.rotation.copy(screen.rotation);
      bodyGroup.add(bezel);
    }

    const mast = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.82, 6), darkMetal);
    mast.position.y = 0.45;
    bodyGroup.add(mast);

    const orbit = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.025, 10, 48), coreGlow);
    orbit.rotation.x = Math.PI / 2;
    orbit.position.y = -0.25;
    bodyGroup.add(orbit);
    orbitRings.push(orbit);
  } else {
    // core-db: Multi-tiered stacked crystalline data platters encased in vertical pillars
    for (let i = 0; i < 4; i++) {
      const platter = new THREE.Mesh(new THREE.CylinderGeometry(0.96, 0.96, 0.18, 16), darkMetal);
      platter.position.y = -0.45 + i * 0.34;
      bodyGroup.add(platter);

      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.98, 0.032, 8, 36), coreGlow);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = -0.36 + i * 0.34;
      bodyGroup.add(ring);
    }

    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.38, 0.14), matteSlate);
      strut.position.set(Math.cos(a) * 1.08, 0.08, Math.sin(a) * 1.08);
      strut.rotation.y = -a;
      bodyGroup.add(strut);
    }

    const crown = new THREE.Mesh(new THREE.OctahedronGeometry(0.34, 0), coreGlow);
    crown.position.y = 1.05;
    bodyGroup.add(crown);
    spinCore = crown;

    const encCage = new THREE.Mesh(new THREE.CylinderGeometry(1.26, 1.26, 1.5, 8, 1, true), wireMat);
    encCage.position.y = 0.08;
    bodyGroup.add(encCage);
    outerCage = encCage;
  }

  // Ground anchor ring + vertical holographic tether (contact grounding so nothing floats loose)
  const floorRingRadius = node.kind === 'neural-core' ? 2.85 : 1.72;
  const floorRingMat = new THREE.MeshBasicMaterial({
    color: '#00F0FF',
    transparent: true,
    opacity: 0.38,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const floorRing = new THREE.Mesh(
    new THREE.RingGeometry(floorRingRadius - 0.12, floorRingRadius, 48),
    floorRingMat,
  );
  floorRing.rotation.x = -Math.PI / 2;
  floorRing.position.y = 0.03;
  root.add(floorRing);

  // Subtle dark radial contact shadow disc
  const shadowDisc = new THREE.Mesh(
    new THREE.CircleGeometry(floorRingRadius * 0.92, 32),
    new THREE.MeshBasicMaterial({
      color: '#02040A',
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    }),
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.015;
  root.add(shadowDisc);

  // Vertical light tether connecting floor anchor to node base
  const tetherHeight = Math.max(0.4, node.position[1] - 0.5);
  const tether = new THREE.Mesh(
    new THREE.CylinderGeometry(0.03, 0.03, tetherHeight, 6),
    new THREE.MeshBasicMaterial({
      color: '#00F0FF',
      transparent: true,
      opacity: 0.25,
      depthWrite: false,
    }),
  );
  tether.position.y = tetherHeight * 0.5 + 0.02;
  root.add(tether);

  // Selection highlight ring (visible when selected or hovered)
  const selectionRing = new THREE.Mesh(
    new THREE.RingGeometry(floorRingRadius + 0.14, floorRingRadius + 0.3, 48),
    new THREE.MeshBasicMaterial({
      color: '#FFFFFF',
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  selectionRing.rotation.x = -Math.PI / 2;
  selectionRing.position.y = 0.04;
  root.add(selectionRing);

  // Hexagonal Emerald/Cyan Shield Dome (expands during mitigation)
  const shieldRadius = node.kind === 'neural-core' ? 3.55 : 2.15;
  const shieldMaterial = createShieldDomeMaterial();
  const shieldDome = new THREE.Mesh(new THREE.IcosahedronGeometry(shieldRadius, 2), shieldMaterial);
  shieldDome.visible = false;
  shieldDome.renderOrder = 8;
  bodyGroup.add(shieldDome);

  // Crimson/Amber Warning Wireframe Dome (activates when compromised)
  const warningMaterial = createWarningDomeMaterial();
  const warningDome = new THREE.Mesh(new THREE.IcosahedronGeometry(shieldRadius * 0.95, 1), warningMaterial);
  warningDome.visible = false;
  warningDome.renderOrder = 7;
  bodyGroup.add(warningDome);

  // Expanding 3D shockwave rings (2 staggered waves for active threat pulse)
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
    const sw = new THREE.Mesh(new THREE.RingGeometry(0.85, 1.02, 48), swMat);
    sw.rotation.x = -Math.PI / 2;
    sw.position.y = 0.08;
    sw.visible = false;
    root.add(sw);
    shockwaveRings.push(sw);
  }

  // Dedicated invisible hit proxy for fast, accurate raycasting
  const hitRadius = node.kind === 'neural-core' ? 2.6 : 1.75;
  const hitProxy = new THREE.Mesh(
    new THREE.SphereGeometry(hitRadius, 12, 12),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitProxy.userData = { kind: 'topology', nodeId: node.id };
  bodyGroup.add(hitProxy);

  // Floating 3D micro-label above node (toggleable via SecOps Admin Policy)
  const labelSprite = createMicroLabelSprite(
    node.shortName,
    node.ip,
    node.kind === 'neural-core' ? '#00F0FF' : '#38BDF8',
    node.kind === 'neural-core' ? 3.5 : 2.9,
  );
  labelSprite.position.set(0, node.kind === 'neural-core' ? 3.7 : 2.35, 0);
  bodyGroup.add(labelSprite);

  return {
    id: node.id,
    root,
    bodyGroup,
    hitProxy,
    labelSprite,
    emissiveMaterials,
    wireframeMaterials,
    orbitRings,
    spinCore,
    outerCage,
    shieldDome,
    shieldMaterial,
    warningDome,
    warningMaterial,
    shockwaveRings,
    floorRing,
    floorRingMat,
    selectionRing,
    basePosition: new THREE.Vector3(...node.position),
    phaseOffset: index * 0.87,
    shieldProgress: 0,
  };
}
