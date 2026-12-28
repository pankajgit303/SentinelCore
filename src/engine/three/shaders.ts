import * as THREE from 'three';

/** Appended to every custom fragment shader so the software (non-composer) path tone-maps correctly. */
const OUTPUT_CHUNK = /* glsl */ `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
`;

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
      uBaseColor: { value: new THREE.Color('#00E5FF') },
      uThreatColor: { value: new THREE.Color('#FF2A55') },
    },
    vertexShader: /* glsl */ `
      varying vec2 vWorldXZ;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldXZ = worldPos.xz;
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uThreatIntensity;
      uniform float uRadarEnabled;
      uniform vec3 uBaseColor;
      uniform vec3 uThreatColor;
      varying vec2 vWorldXZ;

      void main() {
        float dist = length(vWorldXZ);
        float radialFade = smoothstep(34.0, 6.0, dist);

        vec2 gridUv = abs(fract(vWorldXZ * 0.5 - 0.5) - 0.5) / 0.03;
        float minorLine = 1.0 - min(min(gridUv.x, gridUv.y), 1.0);
        vec2 majorUv = abs(fract(vWorldXZ * 0.125 - 0.5) - 0.5) / 0.016;
        float majorLine = 1.0 - min(min(majorUv.x, majorUv.y), 1.0);

        float ring1 = smoothstep(0.12, 0.0, abs(dist - 5.2));
        float ring2 = smoothstep(0.14, 0.0, abs(dist - 10.6));
        float ring3 = smoothstep(0.16, 0.0, abs(dist - 16.5));
        float rings = max(ring1, max(ring2, ring3));

        // Range tick marks along the outer DMZ ring
        float ang = atan(vWorldXZ.y, vWorldXZ.x);
        float ticks = smoothstep(0.92, 1.0, abs(sin(ang * 36.0))) * smoothstep(0.5, 0.0, abs(dist - 17.3));

        // Rotating holographic radar sweep beam with crisp leading edge
        float sweepAngle = mod(-uTime * 0.62, 6.2831853) - 3.1415926;
        float diff = mod(ang - sweepAngle + 6.2831853, 6.2831853);
        float sweepTrail = smoothstep(0.95, 0.0, diff) * smoothstep(23.5, 2.0, dist) * uRadarEnabled;
        float sweepEdge = smoothstep(0.04, 0.0, diff) * smoothstep(23.5, 1.8, dist) * uRadarEnabled;

        float pulseRadius = mod(uTime * 4.2, 24.0);
        float pulse = smoothstep(0.5, 0.0, abs(dist - pulseRadius)) * smoothstep(24.0, 3.0, pulseRadius) * uRadarEnabled;

        vec3 accent = mix(uBaseColor, uThreatColor, clamp(uThreatIntensity, 0.0, 0.78));
        float alpha = (minorLine * 0.08 + majorLine * 0.17 + rings * 0.36 + ticks * 0.3 + sweepTrail * 0.2 + sweepEdge * 0.46 + pulse * 0.18) * radialFade;
        vec3 finalColor = accent * (0.6 + rings * 0.45 + sweepTrail * 0.7 + sweepEdge * 1.1 + pulse * 0.6);

        gl_FragColor = vec4(finalColor, clamp(alpha, 0.0, 0.7));
        ${OUTPUT_CHUNK}
      }
    `,
  });
}

/** Custom GLSL Fresnel atmospheric rim-glow (rendered on the back faces of a slightly larger sphere). */
export function createAtmosphereMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uGlowColor: { value: new THREE.Color('#00B8FF') },
      uThreatColor: { value: new THREE.Color('#FF2A55') },
      uThreatIntensity: { value: 0 },
      uPostureBoost: { value: 1.0 },
      uSunDir: { value: new THREE.Vector3(1, 0, 0) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vWorldNormal;
      void main() {
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uGlowColor;
      uniform vec3 uThreatColor;
      uniform float uThreatIntensity;
      uniform float uPostureBoost;
      uniform vec3 uSunDir;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vWorldNormal;

      void main() {
        float rim = 1.0 - max(dot(vNormal, -vViewDir), 0.0);
        float intensity = pow(clamp(rim, 0.0, 1.0), 3.6) * 1.05 * uPostureBoost;
        float sunSide = smoothstep(-0.5, 0.6, dot(-vWorldNormal, normalize(uSunDir)));
        vec3 col = mix(uGlowColor, uThreatColor, clamp(uThreatIntensity * 0.4, 0.0, 0.4));
        intensity *= mix(0.45, 1.0, sunSide);
        gl_FragColor = vec4(col, clamp(intensity, 0.0, 0.8));
        ${OUTPUT_CHUNK}
      }
    `,
  });
}

/** Earth surface: real-geography canvas texture with real-time solar day/night terminator. */
export function createEarthMaterial(map: THREE.Texture): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: map },
      uSunDir: { value: new THREE.Vector3(1, 0.2, 0).normalize() },
      uThreat: { value: 0 },
      uThreatColor: { value: new THREE.Color('#FF2A55') },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform vec3 uSunDir;
      uniform float uThreat;
      uniform vec3 uThreatColor;
      varying vec2 vUv;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;

      void main() {
        vec3 n = normalize(vWorldNormal);
        vec3 tex = texture2D(uMap, vUv).rgb;
        float ndl = dot(n, normalize(uSunDir));
        float day = smoothstep(-0.16, 0.3, ndl);

        vec3 col = tex * mix(0.42, 1.0, day);
        // Night hemisphere: cool sodium-free "grid lights" emphasis on the dot-matrix
        col += tex * (1.0 - day) * vec3(0.02, 0.09, 0.16);
        // Solar terminator band
        float term = exp(-pow(ndl / 0.075, 2.0));
        col += vec3(1.0, 0.6, 0.28) * term * 0.035;
        // Inner limb fresnel
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        float fres = pow(1.0 - max(dot(n, viewDir), 0.0), 3.2);
        col += vec3(0.0, 0.42, 0.7) * fres * 0.32;
        col += uThreatColor * uThreat * 0.025;

        gl_FragColor = vec4(col, 1.0);
        ${OUTPUT_CHUNK}
      }
    `,
  });
}

/**
 * Hundreds of high-arcing animated laser trails rendered in a single LineSegments draw call.
 * aKind: 0 = DC backbone, 1 = inbound traffic, 2 = geo-blocked (deflected at perimeter).
 */
export function createArcTrailMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uDensity: { value: 1 },
      uThreat: { value: 0 },
      uColorBackbone: { value: new THREE.Color('#38BDF8') },
      uColorTraffic: { value: new THREE.Color('#00E5FF') },
      uColorBlocked: { value: new THREE.Color('#FF2A55') },
    },
    vertexShader: /* glsl */ `
      attribute float aT;
      attribute float aSeed;
      attribute float aKind;
      attribute float aSpeed;
      varying float vT;
      varying float vSeed;
      varying float vKind;
      varying float vSpeed;
      void main() {
        vT = aT;
        vSeed = aSeed;
        vKind = aKind;
        vSpeed = aSpeed;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uDensity;
      uniform float uThreat;
      uniform vec3 uColorBackbone;
      uniform vec3 uColorTraffic;
      uniform vec3 uColorBlocked;
      varying float vT;
      varying float vSeed;
      varying float vKind;
      varying float vSpeed;

      void main() {
        float blocked = step(1.5, vKind);
        float isTraffic = step(0.5, vKind) * (1.0 - blocked);
        float maxT = mix(1.0, 0.84, blocked);
        float len = mix(0.18, 0.12, blocked);

        float head = fract(uTime * vSpeed + vSeed) * (maxT + len);
        float d = head - vT;
        float trail = (d >= 0.0 && d <= len) ? pow(1.0 - d / len, 2.4) : 0.0;
        trail *= step(vT, maxT);

        // Density slider gates how many traffic arcs are animated
        float gate = mix(1.0, step(fract(vSeed * 7.31), uDensity / 1.8), isTraffic);

        vec3 col = vKind < 0.5 ? uColorBackbone : (vKind < 1.5 ? uColorTraffic : uColorBlocked);
        float baseAlpha = vKind < 0.5 ? 0.13 : (blocked > 0.5 ? 0.12 : 0.045);
        baseAlpha *= mix(1.0, step(vT, maxT), blocked);
        float endFade = smoothstep(0.0, 0.025, vT) * smoothstep(1.0, 0.975, vT);
        float alpha = (baseAlpha * (1.0 - uThreat * 0.35) + trail * 0.95 * gate) * endFade;

        gl_FragColor = vec4(col * (0.55 + trail * 1.5), alpha);
        ${OUTPUT_CHUNK}
      }
    `,
  });
}

/** Additive vertical beacon beam for protected Data Center pillars. */
export function createBeamMaterial(colorHex = '#00E5FF'): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(colorHex) },
      uIntensity: { value: 1 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uIntensity;
      varying vec2 vUv;
      void main() {
        float fade = pow(1.0 - vUv.y, 1.5);
        float scan = 0.78 + 0.22 * sin(uTime * 3.2 - vUv.y * 18.0);
        float alpha = fade * scan * 0.75 * uIntensity;
        gl_FragColor = vec4(uColor * 1.1, clamp(alpha, 0.0, 0.9));
        ${OUTPUT_CHUNK}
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
      uColorB: { value: new THREE.Color('#00E5FF') },
    },
    vertexShader: /* glsl */ `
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
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uOpacity;
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      varying vec3 vNormal;
      varying vec3 vViewPos;
      varying vec3 vLocalPos;

      // Hexagonal tiling distance field
      float hexDist(vec2 p) {
        p = abs(p);
        return max(dot(p, normalize(vec2(1.0, 1.7320508))), p.x);
      }
      float hexGrid(vec2 uv) {
        vec2 r = vec2(1.0, 1.7320508);
        vec2 h = r * 0.5;
        vec2 a = mod(uv, r) - h;
        vec2 b = mod(uv - h, r) - h;
        vec2 g = dot(a, a) < dot(b, b) ? a : b;
        return smoothstep(0.44, 0.5, hexDist(g));
      }

      void main() {
        vec3 viewDir = normalize(vViewPos);
        float fresnel = pow(1.0 - abs(dot(viewDir, normalize(vNormal))), 2.2);
        vec3 nl = normalize(vLocalPos);
        vec2 sph = vec2(atan(nl.z, nl.x) * 3.0, nl.y * 5.0);
        float hex = hexGrid(sph * 1.6);
        float bands = sin(vLocalPos.y * 9.0 - uTime * 3.2) * 0.5 + 0.5;

        vec3 col = mix(uColorA, uColorB, fresnel * 0.6 + bands * 0.2);
        float alpha = (fresnel * 0.6 + hex * 0.42 + bands * 0.06 + 0.04) * uOpacity;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.85));
        ${OUTPUT_CHUNK}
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
    vertexShader: /* glsl */ `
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
    fragmentShader: /* glsl */ `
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
        float alpha = (fresnel * 0.6 + scan * 0.24) * pulse * uOpacity;
        gl_FragColor = vec4(uColor * 1.15, clamp(alpha, 0.0, 0.8));
        ${OUTPUT_CHUNK}
      }
    `,
  });
}
