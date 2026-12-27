import * as THREE from 'three';

export function createHoloFloorMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    uniforms: {
      uTime: { value: 0 },
      uThreatIntensity: { value: 0 },
      uBaseColor: { value: new THREE.Color('#00F0FF') },
      uThreatColor: { value: new THREE.Color('#FF2A55') },
    },
    vertexShader: `
      varying vec2 vWorldXZ;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldXZ = worldPos.xz;
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uThreatIntensity;
      uniform vec3 uBaseColor;
      uniform vec3 uThreatColor;
      varying vec2 vWorldXZ;

      void main() {
        float dist = length(vWorldXZ);
        float maxRadius = 34.0;
        float radialFade = smoothstep(maxRadius, 6.0, dist);

        // Fine Cartesian grid + major 6m grid
        vec2 gridUv = abs(fract(vWorldXZ * 0.5 - 0.5) - 0.5) / 0.032;
        float minorLine = 1.0 - min(min(gridUv.x, gridUv.y), 1.0);

        vec2 majorUv = abs(fract(vWorldXZ * 0.125 - 0.5) - 0.5) / 0.018;
        float majorLine = 1.0 - min(min(majorUv.x, majorUv.y), 1.0);

        // Concentric tactical rings (Core, Internal, DMZ)
        float ring1 = smoothstep(0.14, 0.0, abs(dist - 5.2));
        float ring2 = smoothstep(0.16, 0.0, abs(dist - 10.6));
        float ring3 = smoothstep(0.18, 0.0, abs(dist - 16.5));
        float rings = max(ring1, max(ring2, ring3));

        // Rotating radar sweep beam
        float angle = atan(vWorldXZ.y, vWorldXZ.x);
        float sweepAngle = mod(-uTime * 0.72, 6.2831853) - 3.1415926;
        float diff = mod(angle - sweepAngle + 6.2831853, 6.2831853);
        float sweep = smoothstep(0.85, 0.0, diff) * smoothstep(22.0, 2.0, dist);

        // Expanding sonar pulse
        float pulseRadius = mod(uTime * 4.5, 24.0);
        float pulse = smoothstep(0.55, 0.0, abs(dist - pulseRadius)) * smoothstep(24.0, 3.0, pulseRadius);

        vec3 accent = mix(uBaseColor, uThreatColor, clamp(uThreatIntensity, 0.0, 0.78));
        float alpha = (minorLine * 0.12 + majorLine * 0.22 + rings * 0.42 + sweep * 0.26 + pulse * 0.24) * radialFade;
        vec3 finalColor = accent * (0.65 + rings * 0.6 + sweep * 0.9 + pulse * 0.8);

        gl_FragColor = vec4(finalColor, clamp(alpha, 0.0, 0.72));
      }
    `,
  });
}

export function createShieldDomeMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
      uColorA: { value: new THREE.Color('#10B981') },
      uColorB: { value: new THREE.Color('#00F0FF') },
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vViewPos;
      varying vec3 vLocalPos;
      void main() {
        vLocalPos = position;
        vNormal = normalize(normalMatrix * normal);
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPos.xyz;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uOpacity;
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      varying vec3 vNormal;
      varying vec3 vViewPos;
      varying vec3 vLocalPos;

      void main() {
        vec3 viewDir = normalize(vViewPos);
        float fresnel = pow(1.0 - abs(dot(viewDir, normalize(vNormal))), 2.2);

        // Procedural hexagonal / geodesic energy lattice
        float bands = sin(vLocalPos.y * 16.0 - uTime * 3.5) * 0.5 + 0.5;
        float mer = sin(atan(vLocalPos.z, vLocalPos.x) * 12.0 + vLocalPos.y * 5.0) * 0.5 + 0.5;
        float lattice = smoothstep(0.84, 0.98, max(bands, mer));

        vec3 col = mix(uColorA, uColorB, fresnel * 0.65 + bands * 0.25);
        float alpha = (fresnel * 0.72 + lattice * 0.35 + 0.08) * uOpacity;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.85));
      }
    `,
  });
}

export function createWarningDomeMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
      uColor: { value: new THREE.Color('#FF2A55') },
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vViewPos;
      varying vec3 vLocalPos;
      void main() {
        vLocalPos = position;
        vNormal = normalize(normalMatrix * normal);
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPos.xyz;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uOpacity;
      uniform vec3 uColor;
      varying vec3 vNormal;
      varying vec3 vViewPos;
      varying vec3 vLocalPos;

      void main() {
        vec3 viewDir = normalize(vViewPos);
        float fresnel = pow(1.0 - abs(dot(viewDir, normalize(vNormal))), 2.0);
        float scan = smoothstep(0.65, 1.0, sin(vLocalPos.y * 14.0 - uTime * 7.5) * 0.5 + 0.5);
        float pulse = 0.72 + 0.28 * sin(uTime * 6.0);
        float alpha = (fresnel * 0.65 + scan * 0.28) * pulse * uOpacity;
        gl_FragColor = vec4(uColor * 1.25, clamp(alpha, 0.0, 0.82));
      }
    `,
  });
}
