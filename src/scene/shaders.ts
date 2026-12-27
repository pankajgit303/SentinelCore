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
      uRadarEnabled: { value: 1 },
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
      uniform float uRadarEnabled;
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

        // Rotating holographic radar sweep beam with crisp leading edge
        float angle = atan(vWorldXZ.y, vWorldXZ.x);
        float sweepAngle = mod(-uTime * 0.62, 6.2831853) - 3.1415926;
        float diff = mod(angle - sweepAngle + 6.2831853, 6.2831853);
        float sweepTrail = smoothstep(0.95, 0.0, diff) * smoothstep(23.5, 2.0, dist) * uRadarEnabled;
        float sweepEdge = smoothstep(0.045, 0.0, diff) * smoothstep(23.5, 1.8, dist) * uRadarEnabled;

        // Expanding sonar pulse
        float pulseRadius = mod(uTime * 4.2, 24.0);
        float pulse = smoothstep(0.5, 0.0, abs(dist - pulseRadius)) * smoothstep(24.0, 3.0, pulseRadius) * uRadarEnabled;

        vec3 accent = mix(uBaseColor, uThreatColor, clamp(uThreatIntensity, 0.0, 0.78));
        float alpha = (minorLine * 0.11 + majorLine * 0.21 + rings * 0.4 + sweepTrail * 0.24 + sweepEdge * 0.52 + pulse * 0.22) * radialFade;
        vec3 finalColor = accent * (0.68 + rings * 0.55 + sweepTrail * 0.85 + sweepEdge * 1.4 + pulse * 0.75);

        gl_FragColor = vec4(finalColor, clamp(alpha, 0.0, 0.76));
      }
    `,
  });
}

export function createAtmosphereMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uGlowColor: { value: new THREE.Color('#00E5FF') },
      uThreatColor: { value: new THREE.Color('#FF2A55') },
      uThreatIntensity: { value: 0 },
      uPostureBoost: { value: 1.0 },
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uGlowColor;
      uniform vec3 uThreatColor;
      uniform float uThreatIntensity;
      uniform float uPostureBoost;
      varying vec3 vNormal;
      varying vec3 vViewDir;

      void main() {
        float rim = 1.0 - max(dot(vNormal, -vViewDir), 0.0);
        float intensity = pow(clamp(rim, 0.0, 1.0), 3.4) * 1.15 * uPostureBoost;
        vec3 col = mix(uGlowColor, uThreatColor, clamp(uThreatIntensity * 0.42, 0.0, 0.42));
        gl_FragColor = vec4(col, clamp(intensity, 0.0, 0.85));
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
