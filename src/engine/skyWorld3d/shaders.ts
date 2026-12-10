import * as THREE from 'three';
import { getRoadMask, sampleTerrainHeight, WATER_LEVEL, type SkyWorldTheme } from './terrain';

// ============================================================================
// 1. CAMERA-FOLLOWING DENSE VELVETY GHIBLI WIND-GRASS (30,000 Interactive Blades!)
//    - Concentrates densely within 52m around the player so grass is ALWAYS lush & thick
//    - Rolling sunlit wind waves (Zelda: BotW / Sky: Daylight Prairie look)
//    - Interactive player-foot parting (grass bends away smoothly as you walk through!)
//    - Auto-hides cleanly on cobblestone roads, plazas, and underwater!
// ============================================================================

export function buildDenseInteractiveGrass(
  theme: SkyWorldTheme,
  seed: number
): {
  mesh: THREE.InstancedMesh;
  uniforms: Record<string, THREE.IUniform>;
  updateCenter: (px: number, pz: number, playerY: number) => void;
} {
  const COUNT = 26000;
  const PATCH_RADIUS = 56; // 112m x 112m dense carpet following player

  // Gracefully curved 5-vertex slender grass blade tapering to a delicate tip
  const geo = new THREE.BufferGeometry();
  const verts = new Float32Array([
    -0.065, 0.0, 0.0,
     0.065, 0.0, 0.0,
    -0.042, 0.34, 0.03,
     0.042, 0.34, 0.03,
     0.0,   0.76, 0.11,
  ]);
  const indices = [0, 1, 2, 1, 3, 2, 2, 3, 4];
  const heights = new Float32Array([0, 0, 0.45, 0.45, 1.0]);
  geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  geo.setAttribute('aTip', new THREE.BufferAttribute(heights, 1));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  // Per-instance random seed & wildflower flag
  const aRand = new Float32Array(COUNT * 3);
  let s = (seed * 1664525 + 1013904223) >>> 0;
  const nextR = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
  for (let i = 0; i < COUNT; i++) {
    aRand[i * 3] = nextR();
    aRand[i * 3 + 1] = nextR();
    aRand[i * 3 + 2] = nextR();
  }
  geo.setAttribute('aRand', new THREE.InstancedBufferAttribute(aRand, 3));

  const uniforms: Record<string, THREE.IUniform> = {
    uTime: { value: 0 },
    uPlayerPos: { value: new THREE.Vector3(0, 0, 0) },
    uBaseColor: { value: new THREE.Color(theme.grassBase).multiplyScalar(0.72) },
    uMidColor: { value: new THREE.Color(theme.grassBase).lerp(new THREE.Color(theme.grassTip), 0.48) },
    uTipColor: { value: new THREE.Color(theme.grassTip).multiplyScalar(1.16) },
    uWindHighlight: { value: new THREE.Color(theme.sunColor) },
    uFogColor: { value: new THREE.Color(theme.fogColor) },
    uFogNear: { value: theme.fogNear * 0.52 },
    uFogFar: { value: Math.min(theme.fogFar * 0.55, 62) },
    uFlowerColorA: { value: new THREE.Color(theme.particleColors[0] || '#FFE699') },
    uFlowerColorB: { value: new THREE.Color(theme.particleColors[1] || '#FFB8D2') },
  };

  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms,
    vertexShader: `
      attribute float aTip;
      attribute vec3 aRand;
      uniform float uTime;
      uniform vec3 uPlayerPos;
      varying float vTip;
      varying float vWindWave;
      varying float vFlower;
      varying float vFlowerMix;
      varying vec3 vWorldPos;

      void main() {
        vTip = aTip;
        vFlower = step(0.955, aRand.z);
        vFlowerMix = aRand.x;

        vec4 instOrigin = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);

        // Rolling Ghibli sunlit wind waves sweeping across the whole meadow!
        float wave = sin(instOrigin.x * 0.14 + instOrigin.z * 0.11 - uTime * 2.15) * 0.5 + 0.5;
        float gust = sin(instOrigin.x * 0.34 - instOrigin.z * 0.25 + uTime * 3.1) * 0.22;
        vWindWave = clamp(wave * 0.78 + gust, 0.0, 1.0);

        vec3 p = position;
        float bend = (0.14 + wave * 0.36 + gust * 0.2) * aTip * aTip;
        p.x += bend;
        p.z += bend * 0.45;
        p.y *= (0.72 + aRand.y * 0.62);

        // Interactive parting when Sky-Child walks through the grass!
        vec2 toBlade = instOrigin.xz - uPlayerPos.xz;
        float distToPlayer = length(toBlade);
        if (distToPlayer < 1.85 && abs(instOrigin.y - uPlayerPos.y) < 2.2) {
          float push = (1.0 - distToPlayer / 1.85);
          vec2 dir = normalize(toBlade + vec2(0.0001));
          p.x += dir.x * push * 0.72 * aTip;
          p.z += dir.y * push * 0.72 * aTip;
          p.y *= (1.0 - push * 0.38 * aTip);
        }

        // Smooth distance shrink at patch edge so nothing pops
        float camDist = length(instOrigin.xz - uPlayerPos.xz);
        float edgeFade = 1.0 - smoothstep(${(PATCH_RADIUS * 0.76).toFixed(1)}, ${(PATCH_RADIUS * 0.98).toFixed(1)}, camDist);
        p *= edgeFade;

        vec4 wp = modelMatrix * instanceMatrix * vec4(p, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uBaseColor;
      uniform vec3 uMidColor;
      uniform vec3 uTipColor;
      uniform vec3 uWindHighlight;
      uniform vec3 uFogColor;
      uniform float uFogNear;
      uniform float uFogFar;
      uniform vec3 uFlowerColorA;
      uniform vec3 uFlowerColorB;

      varying float vTip;
      varying float vWindWave;
      varying float vFlower;
      varying float vFlowerMix;
      varying vec3 vWorldPos;

      void main() {
        vec3 col = mix(uBaseColor, uMidColor, smoothstep(0.0, 0.55, vTip));
        col = mix(col, uTipColor, smoothstep(0.42, 1.0, vTip));
        // Sunlit shimmer riding the crests of rolling wind waves
        col = mix(col, uWindHighlight, vWindWave * vTip * 0.24);

        // Delicate wildflower tips scattered organically through the meadow
        if (vFlower > 0.5 && vTip > 0.72) {
          vec3 fCol = mix(uFlowerColorA, uFlowerColorB, vFlowerMix);
          col = mix(col, fCol, 0.88);
        }

        float dist = length(cameraPosition - vWorldPos);
        float fogAmt = smoothstep(uFogNear, uFogFar, dist);
        col = mix(col, uFogColor, clamp(fogAmt, 0.0, 1.0));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const mesh = new THREE.InstancedMesh(geo, mat, COUNT);
  mesh.frustumCulled = false;

  // Pre-compute relative offsets inside the 112m x 112m sliding carpet
  const relOffsets = new Float32Array(COUNT * 3); // dx, dz, rotY
  for (let i = 0; i < COUNT; i++) {
    const r = Math.sqrt(nextR()) * PATCH_RADIUS;
    const ang = nextR() * Math.PI * 2;
    relOffsets[i * 3] = Math.cos(ang) * r;
    relOffsets[i * 3 + 1] = Math.sin(ang) * r;
    relOffsets[i * 3 + 2] = nextR() * Math.PI * 2;
  }

  const dummy = new THREE.Object3D();
  let lastSnapX = 99999;
  let lastSnapZ = 99999;

  const updateCenter = (px: number, pz: number, playerY: number) => {
    uniforms.uPlayerPos.value.set(px, playerY, pz);
    // Re-snap the dense meadow patch only when player moves > 9m (keeps 60fps effortless!)
    const snapX = Math.round(px / 9) * 9;
    const snapZ = Math.round(pz / 9) * 9;
    if (snapX === lastSnapX && snapZ === lastSnapZ) return;
    lastSnapX = snapX;
    lastSnapZ = snapZ;

    let idx = 0;
    for (let i = 0; i < COUNT; i++) {
      const wx = snapX + relOffsets[i * 3];
      const wz = snapZ + relOffsets[i * 3 + 1];
      const wy = sampleTerrainHeight(wx, wz, seed);
      if (wy < WATER_LEVEL + 0.55) continue;
      if (getRoadMask(wx, wz) > 0.22) continue;

      dummy.position.set(wx, wy - 0.05, wz);
      dummy.rotation.set(0, relOffsets[i * 3 + 2], 0);
      const sc = 0.78 + (i % 7) * 0.085;
      dummy.scale.set(sc, sc, sc);
      dummy.updateMatrix();
      mesh.setMatrixAt(idx++, dummy.matrix);
    }
    mesh.count = idx;
    mesh.instanceMatrix.needsUpdate = true;
  };

  updateCenter(0, -32, 1.5);
  return { mesh, uniforms, updateCenter };
}

// ============================================================================
// 2. CUSTOM GHIBLI SUBSURFACE-SCATTERING (SSS) TREE FOLIAGE MATERIAL
//    - Warm golden backlit glow when sunlight shines through leaves
//    - Cool violet-blue shadow tint (NEVER muddy brown-black!)
//    - Gentle continuous wind flutter right in the vertex shader!
// ============================================================================

export function createGhibliFoliageMaterial(
  baseHex: string,
  sunColorHex: string,
  shadowTintHex: string,
  leafTex: THREE.Texture,
  fogColor: string,
  fogNear: number,
  fogFar: number,
  sunDir: THREE.Vector3,
  sharedTimeUniform: { value: number }
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      uTime: sharedTimeUniform,
      uMap: { value: leafTex },
      uBaseColor: { value: new THREE.Color(baseHex) },
      uSunColor: { value: new THREE.Color(sunColorHex) },
      uShadowTint: { value: new THREE.Color(shadowTintHex) },
      uSunDir: { value: sunDir.clone().normalize() },
      uFogColor: { value: new THREE.Color(fogColor) },
      uFogNear: { value: fogNear },
      uFogFar: { value: fogFar },
    },
    vertexShader: `
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vCanopyNormal;

      void main() {
        vUv = uv;
        vec3 p = position;
        // Soft leaf flutter in the breeze
        vec4 wp0 = modelMatrix * vec4(p, 1.0);
        float flutter = sin(uTime * 2.4 + wp0.x * 0.65 + wp0.z * 0.55) * 0.14;
        p.x += flutter * (uv.y - 0.3);
        p.y += cos(uTime * 1.9 + wp0.z * 0.7) * 0.08;

        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWorldPos = wp.xyz;
        // Spherical outward normal from tree canopy center -> silky Ghibli volume shading!
        vec3 localCenter = vec3(0.0, 4.4, 0.0);
        vec3 outN = normalize((modelMatrix * vec4(position - localCenter, 0.0)).xyz + vec3(0.0, 0.35, 0.0));
        vCanopyNormal = normalize(outN);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform vec3 uBaseColor;
      uniform vec3 uSunColor;
      uniform vec3 uShadowTint;
      uniform vec3 uSunDir;
      uniform vec3 uFogColor;
      uniform float uFogNear;
      uniform float uFogFar;

      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vCanopyNormal;

      void main() {
        vec4 tex = texture2D(uMap, vUv);
        if (tex.a < 0.36) discard;

        vec3 N = normalize(vCanopyNormal);
        float ndl = dot(N, normalize(uSunDir)) * 0.5 + 0.5;
        // Soft 3-tone Ghibli painterly wrap: cool shadow -> rich base -> warm sunlit rim
        float litBand = smoothstep(0.24, 0.78, ndl);
        vec3 shadowCol = mix(uBaseColor * 0.62, uShadowTint * uBaseColor * 1.15, 0.45);
        vec3 sunlitCol = mix(uBaseColor, uSunColor, 0.28) * 1.14;
        vec3 col = mix(shadowCol, sunlitCol, litBand);

        // Subsurface translucency glow when looking toward the sun through the canopy!
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        float backLit = pow(max(dot(-viewDir, normalize(uSunDir)), 0.0), 3.0);
        col += uBaseColor * uSunColor * backLit * 0.45;

        // Preserve painterly leaf-by-leaf tonal variation from texture
        col *= (0.78 + tex.r * 0.32);

        float dist = length(cameraPosition - vWorldPos);
        float fogAmt = smoothstep(uFogNear, uFogFar, dist);
        col = mix(col, uFogColor, clamp(fogAmt, 0.0, 0.96));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

// ============================================================================
// 3. ANIMATED CASCADING WATERFALL + FOAM RING SHADER (For Cliffs & Floating Islands!)
// ============================================================================

export function buildWaterfall3D(
  width: number,
  height: number,
  theme: SkyWorldTheme,
  sharedTimeUniform: { value: number }
): THREE.Group {
  const g = new THREE.Group();

  const geo = new THREE.PlaneGeometry(width, height, 6, 18);
  geo.translate(0, -height * 0.5, 0);
  // Subtle outward cascade curve at the top lip
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const t = -pos.getY(i) / height; // 0 at top -> 1 at bottom
    pos.setZ(i, Math.sin(Math.min(1, t * 2.2) * Math.PI * 0.5) * 1.25);
  }
  geo.computeVertexNormals();

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
    uniforms: {
      uTime: sharedTimeUniform,
      uShallow: { value: new THREE.Color(theme.waterShallow) },
      uDeep: { value: new THREE.Color(theme.waterDeep) },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uShallow;
      uniform vec3 uDeep;
      varying vec2 vUv;

      void main() {
        float flow1 = sin(vUv.x * 16.0 + sin(vUv.y * 12.0 + uTime * 4.5)) * 0.5 + 0.5;
        float flow2 = sin(vUv.x * 28.0 - uTime * 2.2 + vUv.y * 22.0 + uTime * 6.5) * 0.5 + 0.5;
        float foam = smoothstep(0.55, 0.88, flow1 * 0.55 + flow2 * 0.45);
        float topFoam = smoothstep(0.82, 1.0, vUv.y);
        float botMist = smoothstep(0.18, 0.0, vUv.y);
        float edgeFade = smoothstep(0.0, 0.16, vUv.x) * smoothstep(1.0, 0.84, vUv.x);

        vec3 col = mix(uDeep, uShallow, 0.55 + flow1 * 0.35);
        col = mix(col, vec3(0.96, 0.99, 1.0), clamp(foam * 0.65 + topFoam * 0.75 + botMist * 0.85, 0.0, 1.0));
        float alpha = edgeFade * (0.72 + foam * 0.22) * (1.0 - botMist * 0.55);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  const sheet = new THREE.Mesh(geo, mat);
  g.add(sheet);
  return g;
}

// ============================================================================
// 4. ROLLING SEA OF SUNLIT CLOUDS BELOW THE VALLEY HORIZON (*Sky* Signature!)
// ============================================================================

export function buildHorizonCloudSea(
  theme: SkyWorldTheme,
  sharedTimeUniform: { value: number }
): THREE.Mesh {
  const geo = new THREE.RingGeometry(115, 310, 64, 6);
  geo.rotateX(-Math.PI / 2);

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: sharedTimeUniform,
      uCloudColor: { value: new THREE.Color(theme.cloudColor) },
      uHorizonColor: { value: new THREE.Color(theme.fogColor) },
    },
    vertexShader: `
      uniform float uTime;
      varying vec2 vWorldXZ;
      varying float vDist;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        wp.y += sin(wp.x * 0.03 + uTime * 0.45) * 2.4 + cos(wp.z * 0.025 - uTime * 0.35) * 2.1;
        vWorldXZ = wp.xz;
        vDist = length(wp.xz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uCloudColor;
      uniform vec3 uHorizonColor;
      varying vec2 vWorldXZ;
      varying float vDist;

      float hash21(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 34.5);
        return fract(p.x * p.y);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      void main() {
        float c1 = noise(vWorldXZ * 0.018 + vec2(uTime * 0.04, 0.0));
        float c2 = noise(vWorldXZ * 0.042 - vec2(0.0, uTime * 0.03));
        float billow = smoothstep(0.28, 0.78, c1 * 0.65 + c2 * 0.35);
        float innerFade = smoothstep(118.0, 165.0, vDist);
        float outerFade = smoothstep(308.0, 240.0, vDist);
        vec3 col = mix(uHorizonColor, uCloudColor, billow * 0.78);
        gl_FragColor = vec4(col, innerFade * outerFade * (0.55 + billow * 0.4));
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = -4.5;
  return mesh;
}
