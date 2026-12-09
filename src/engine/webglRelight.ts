import type { LightingState, ViewMode } from '../types/world';
import { TIME_PRESET_CONFIG } from './presets';

// ---------------------------------------------------------------------------
// 1. Flat / Frameless 2.5D Relighting Shader (for interactive build/play mode)
// ---------------------------------------------------------------------------
const FLAT_VERT_SRC = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  vUv.y = 1.0 - vUv.y;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

// ---------------------------------------------------------------------------
// 2. True 3D Depth-Displaced Surface & Point-Cloud Mesh Shader (xikhar-style!)
// ---------------------------------------------------------------------------
const MESH_VERT_SRC = `
attribute vec2 aUv;
uniform sampler2D uDepthTex;
uniform float uDepthStrength;
uniform float uYaw;
uniform float uPitch;
uniform float uZoom;
uniform float uPointSize;

varying vec2 vUv;
varying float vDepth;
varying float vEdgeDrop;

void main() {
  vUv = aUv;
  float d = texture2D(uDepthTex, aUv).r;
  // Detect silhouette / steep cliff edge jump for clean edge-cut
  float px = 1.0 / 220.0;
  float py = 1.0 / 124.0;
  float dL = texture2D(uDepthTex, clamp(aUv + vec2(-px, 0.0), 0.0, 1.0)).r;
  float dR = texture2D(uDepthTex, clamp(aUv + vec2(px, 0.0), 0.0, 1.0)).r;
  float dU = texture2D(uDepthTex, clamp(aUv + vec2(0.0, -py), 0.0, 1.0)).r;
  float dD = texture2D(uDepthTex, clamp(aUv + vec2(0.0, py), 0.0, 1.0)).r;
  vEdgeDrop = max(max(abs(d - dL), abs(d - dR)), max(abs(d - dU), abs(d - dD)));
  vDepth = d;

  // Map UV to 16:9 3D world space centered at origin
  vec3 pos = vec3((aUv.x - 0.5) * 1.7778, (0.5 - aUv.y), (d - 0.35) * uDepthStrength);

  // Orbit rotation: pitch around X, yaw around Y
  float cy = cos(uYaw), sy = sin(uYaw);
  vec3 p1 = vec3(pos.x * cy + pos.z * sy, pos.y, -pos.x * sy + pos.z * cy);

  float cp = cos(uPitch), sp = sin(uPitch);
  vec3 p2 = vec3(p1.x, p1.y * cp - p1.z * sp, p1.y * sp + p1.z * cp);

  // Perspective camera
  float camDist = 2.35 / max(uZoom, 0.45);
  float zView = camDist - p2.z;
  float fovScale = 2.15;
  vec2 proj = vec2(p2.x / 1.7778, p2.y) * (fovScale / max(zView, 0.2));

  gl_Position = vec4(proj.x, proj.y, clamp(-p2.z * 0.35, -0.95, 0.95), 1.0);
  gl_PointSize = max(1.5, uPointSize * (2.2 / max(zView, 0.4)));
}
`;

const SHARED_FRAG_SRC = `
precision mediump float;
varying vec2 vUv;

uniform sampler2D uColorTex;
uniform sampler2D uPrevColorTex;
uniform sampler2D uNormalTex;
uniform sampler2D uDepthTex;

uniform float uBlend;
uniform int uViewMode; // 0 = color, 1 = depth, 2 = normals, 3 = mesh3d
uniform float uCutoutSky;
uniform float uIsMesh;
uniform float uIsPoints;
uniform float uRelightStrength;
uniform float uSunStrength;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uAmbientColor;
uniform float uLightBoost;
uniform vec2 uParallax;
uniform float uTime;

uniform int uLightCount;
uniform vec3 uLightPos[6];
uniform vec3 uLightColor[6];
uniform float uLightIntensity[6];
uniform float uLightRadius[6];

uniform float uTorchActive;
uniform vec2 uTorchPos;
uniform vec3 uTorchColor;
uniform float uTorchRadius;

vec3 turboColormap(float x) {
  x = clamp(x, 0.0, 1.0);
  vec4 kRedVec4 = vec4(0.13572138, 4.61539260, -42.66032258, 132.13108234);
  vec4 kGreenVec4 = vec4(0.09140261, 2.19418839, 4.84296658, -14.18503333);
  vec4 kBlueVec4 = vec4(0.10667330, 12.64194608, -60.58204836, 110.36276771);
  vec2 kRedVec2 = vec2(-152.94239396, 59.28637943);
  vec2 kGreenVec2 = vec2(4.27729857, 2.82956604);
  vec2 kBlueVec2 = vec2(-89.90310912, 27.34824973);
  vec4 v4 = vec4(1.0, x, x * x, x * x * x);
  vec2 v2 = v4.zw * v4.z;
  return vec3(
    dot(v4, kRedVec4) + dot(v2, kRedVec2),
    dot(v4, kGreenVec4) + dot(v2, kGreenVec2),
    dot(v4, kBlueVec4) + dot(v2, kBlueVec2)
  );
}

void main() {
  if (uIsPoints > 0.5) {
    vec2 c = gl_PointCoord - vec2(0.5);
    if (dot(c, c) > 0.25) discard;
  }

  float rawDepth = texture2D(uDepthTex, vUv).r;
  vec2 uv = uIsMesh > 0.5
    ? vUv
    : clamp(vUv + uParallax * (rawDepth - 0.35) * 0.018, 0.001, 0.999);

  float depth = texture2D(uDepthTex, uv).r;
  float islandAlpha = smoothstep(0.025, 0.085, depth);

  // Frameless floating cutout (removes rectangular sky box!)
  if (uCutoutSky > 0.5 && islandAlpha < 0.03) {
    discard;
  }

  vec3 normalSample = texture2D(uNormalTex, uv).rgb;
  vec3 N = normalize(normalSample * 2.0 - 1.0);

  if (uViewMode == 1) {
    vec3 col = depth < 0.03 ? vec3(0.05, 0.06, 0.09) : turboColormap(depth);
    gl_FragColor = vec4(col, uCutoutSky > 0.5 ? islandAlpha : 1.0);
    return;
  }

  if (uViewMode == 2) {
    gl_FragColor = vec4(normalSample, uCutoutSky > 0.5 ? islandAlpha : 1.0);
    return;
  }

  vec4 cCurr = texture2D(uColorTex, uv);
  vec4 cPrev = texture2D(uPrevColorTex, uv);
  vec3 albedo = mix(cPrev.rgb, cCurr.rgb, clamp(uBlend, 0.0, 1.0));
  float islandMask = smoothstep(0.03, 0.14, depth);

  // Directional Sun lighting using Nano Banana 3 Normal Map
  vec3 Lsun = normalize(uSunDir);
  float ndotl = max(dot(N, Lsun), 0.0);
  float wrapDiffuse = pow(ndotl * 0.58 + 0.42, 1.35);
  vec3 directSun = uSunColor * wrapDiffuse * uSunStrength;

  // Dynamic 3D Point Lights
  vec3 surfPos = vec3(uv.x, uv.y, depth * 0.25);
  vec3 pointAccum = vec3(0.0);

  for (int i = 0; i < 6; i++) {
    if (i >= uLightCount) break;
    vec3 toLight = uLightPos[i] - surfPos;
    vec3 metric = vec3(toLight.x * 1.777, toLight.y, toLight.z * 1.4);
    float dist = length(metric);
    float atten = 1.0 / (1.0 + (dist / max(uLightRadius[i], 0.05)) * (dist / max(uLightRadius[i], 0.05)) * 3.8);
    atten *= smoothstep(uLightRadius[i] * 2.4, 0.0, dist);
    vec3 Lpt = normalize(vec3(toLight.x, -toLight.y, max(toLight.z, 0.04)));
    float ptNdotL = max(dot(N, Lpt), 0.0) * 0.72 + 0.28;
    vec3 H = normalize(Lpt + vec3(0.0, 0.0, 1.0));
    float spec = pow(max(dot(N, H), 0.0), 18.0) * 0.24;
    pointAccum += uLightColor[i] * (ptNdotL + spec) * atten * uLightIntensity[i] * uLightBoost;
  }

  // Subtle animated shimmer along blue water pixels
  float isWater = clamp((albedo.b - max(albedo.r, albedo.g) * 0.88) * 5.5, 0.0, 1.0) * islandMask;
  float ripple = sin(uv.x * 95.0 + uTime * 2.6 + sin(uv.y * 60.0)) * 0.5 + 0.5;
  vec3 waterSparkle = vec3(0.18, 0.24, 0.28) * isWater * pow(ripple, 5.0) * (0.45 + 0.55 * uSunStrength);

  vec3 relitIsland = albedo * (uAmbientColor * 0.62 + directSun * 0.74 + pointAccum) + waterSparkle;
  vec3 skyTinted = albedo * mix(vec3(1.0), uAmbientColor * 0.82 + uSunColor * 0.22, uRelightStrength * 0.78);

  vec3 combined = mix(skyTinted, relitIsland, islandMask);
  vec3 finalRgb = mix(albedo + waterSparkle * 0.7, combined, clamp(uRelightStrength, 0.0, 1.0));
  finalRgb += albedo * pointAccum * (1.0 - uRelightStrength) * 0.65;

  // Angaisb-inspired Cinematic Chiaroscuro Spotlight / Torch Mode
  if (uTorchActive > 0.01) {
    vec3 torchPos3 = vec3(uTorchPos.x, uTorchPos.y, 0.24);
    vec3 toTorch = torchPos3 - surfPos;
    vec3 metricT = vec3(toTorch.x * 1.777, toTorch.y, toTorch.z * 0.9);
    float d = length(metricT);
    float cone = smoothstep(uTorchRadius * 1.65, uTorchRadius * 0.12, d);
    cone = pow(cone, 1.55);
    vec3 Lt = normalize(vec3(toTorch.x, -toTorch.y, max(toTorch.z, 0.08)));
    float ndt = max(dot(N, Lt), 0.0);
    float diffuseT = pow(ndt * 0.72 + 0.28, 1.4);
    vec3 Ht = normalize(Lt + vec3(0.0, 0.0, 1.0));
    float specT = pow(max(dot(N, Ht), 0.0), 26.0) * 0.58;
    vec3 darkBase = albedo * mix(vec3(0.02, 0.025, 0.04), vec3(0.055, 0.065, 0.095), islandMask);
    vec3 litBeam = albedo * uTorchColor * (diffuseT * 1.52 + specT) * cone + waterSparkle * cone * 1.6;
    vec3 torchScene = darkBase + litBeam * mix(0.25, 1.0, islandMask);
    finalRgb = mix(finalRgb, torchScene, uTorchActive);
  }

  float outAlpha = uCutoutSky > 0.5 ? islandAlpha : 1.0;
  gl_FragColor = vec4(finalRgb, outAlpha);
}
`;

const MESH_FRAG_SRC = `
precision mediump float;
varying vec2 vUv;
varying float vDepth;
varying float vEdgeDrop;

uniform sampler2D uColorTex;
uniform sampler2D uPrevColorTex;
uniform sampler2D uNormalTex;
uniform sampler2D uDepthTex;

uniform float uBlend;
uniform int uViewMode;
uniform float uCutoutSky;
uniform float uIsMesh;
uniform float uIsPoints;
uniform float uRelightStrength;
uniform float uSunStrength;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uAmbientColor;
uniform float uLightBoost;
uniform vec2 uParallax;
uniform float uTime;

uniform int uLightCount;
uniform vec3 uLightPos[6];
uniform vec3 uLightColor[6];
uniform float uLightIntensity[6];
uniform float uLightRadius[6];

uniform float uTorchActive;
uniform vec2 uTorchPos;
uniform vec3 uTorchColor;
uniform float uTorchRadius;

void main() {
  if (uIsPoints > 0.5) {
    vec2 c = gl_PointCoord - vec2(0.5);
    if (dot(c, c) > 0.25) discard;
  }
  if (uCutoutSky > 0.5 && vDepth < 0.045) discard;
  // Clean edge-cut on floating islands only; keep continuous solid interior rooms tear-free
  if (uIsPoints < 0.5 && uCutoutSky > 0.5 && vEdgeDrop > 0.22) discard;

  vec3 albedo = texture2D(uColorTex, vUv).rgb;
  vec3 normalSample = texture2D(uNormalTex, vUv).rgb;
  vec3 N = normalize(normalSample * 2.0 - 1.0);

  vec3 Lsun = normalize(uSunDir);
  float ndotl = max(dot(N, Lsun), 0.0);
  float wrapDiffuse = pow(ndotl * 0.6 + 0.4, 1.35);
  vec3 directSun = uSunColor * wrapDiffuse * uSunStrength;

  vec3 surfPos = vec3(vUv.x, vUv.y, vDepth * 0.25);
  vec3 pointAccum = vec3(0.0);
  for (int i = 0; i < 6; i++) {
    if (i >= uLightCount) break;
    vec3 toLight = uLightPos[i] - surfPos;
    vec3 metric = vec3(toLight.x * 1.777, toLight.y, toLight.z * 1.4);
    float dist = length(metric);
    float atten = 1.0 / (1.0 + (dist / max(uLightRadius[i], 0.05)) * (dist / max(uLightRadius[i], 0.05)) * 3.8);
    atten *= smoothstep(uLightRadius[i] * 2.4, 0.0, dist);
    vec3 Lpt = normalize(vec3(toLight.x, -toLight.y, max(toLight.z, 0.04)));
    float ptNdotL = max(dot(N, Lpt), 0.0) * 0.72 + 0.28;
    vec3 H = normalize(Lpt + vec3(0.0, 0.0, 1.0));
    float spec = pow(max(dot(N, H), 0.0), 18.0) * 0.25;
    pointAccum += uLightColor[i] * (ptNdotL + spec) * atten * uLightIntensity[i] * uLightBoost;
  }

  vec3 relit = albedo * (uAmbientColor * 0.65 + directSun * 0.72 + pointAccum);
  vec3 finalRgb = mix(albedo, relit, clamp(uRelightStrength, 0.0, 1.0));
  finalRgb += albedo * pointAccum * (1.0 - uRelightStrength) * 0.65;

  if (uTorchActive > 0.01) {
    vec3 torchPos3 = vec3(uTorchPos.x, uTorchPos.y, 0.24);
    vec3 toTorch = torchPos3 - surfPos;
    vec3 metricT = vec3(toTorch.x * 1.777, toTorch.y, toTorch.z * 0.9);
    float d = length(metricT);
    float cone = pow(smoothstep(uTorchRadius * 1.65, uTorchRadius * 0.12, d), 1.55);
    vec3 Lt = normalize(vec3(toTorch.x, -toTorch.y, max(toTorch.z, 0.08)));
    float ndt = max(dot(N, Lt), 0.0);
    vec3 Ht = normalize(Lt + vec3(0.0, 0.0, 1.0));
    float specT = pow(max(dot(N, Ht), 0.0), 26.0) * 0.58;
    vec3 darkBase = albedo * vec3(0.05, 0.06, 0.09);
    vec3 litBeam = albedo * uTorchColor * (pow(ndt * 0.72 + 0.28, 1.4) * 1.55 + specT) * cone;
    finalRgb = mix(finalRgb, darkBase + litBeam, uTorchActive);
  }

  gl_FragColor = vec4(finalRgb, 1.0);
}
`;

function hexToVec3(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export class TerrainRelightRenderer {
  private gl: WebGLRenderingContext | null = null;
  private flatProgram: WebGLProgram | null = null;
  private meshProgram: WebGLProgram | null = null;
  private flatBuf: WebGLBuffer | null = null;
  private meshUvBuf: WebGLBuffer | null = null;
  private meshIdxBuf: WebGLBuffer | null = null;
  private meshIndexCount = 0;
  private meshVertexCount = 0;
  private textures: Record<string, WebGLTexture> = {};
  private ready = false;
  private supportsMesh3d = false;

  constructor(private canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl', {
      preserveDrawingBuffer: true,
      alpha: true,
      premultipliedAlpha: false,
      antialias: true,
      depth: true,
    });
    if (!gl) return;
    this.gl = gl;

    // 1. Flat program
    this.flatProgram = this.linkProgram(FLAT_VERT_SRC, SHARED_FRAG_SRC);
    if (!this.flatProgram) return;

    this.flatBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.flatBuf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );

    // 2. True 3D Depth-Displaced Mesh program (requires vertex texture fetch + OES_element_index_uint)
    const vtf = gl.getParameter(gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS);
    const uintExt = gl.getExtension('OES_element_index_uint');
    if (vtf > 0 && uintExt) {
      this.meshProgram = this.linkProgram(MESH_VERT_SRC, MESH_FRAG_SRC);
      if (this.meshProgram) {
        this.buildGridMesh(220, 124);
        this.supportsMesh3d = true;
      }
    }

    // Default placeholder 1x1 textures
    this.createSolidTexture('color', [180, 180, 170, 255]);
    this.createSolidTexture('prevColor', [180, 180, 170, 255]);
    this.createSolidTexture('meshColor', [180, 180, 170, 255]);
    this.createSolidTexture('normal', [128, 128, 255, 255]);
    this.createSolidTexture('depth', [140, 140, 140, 255]);

    this.ready = true;
  }

  private linkProgram(vsSrc: string, fsSrc: string): WebGLProgram | null {
    const gl = this.gl!;
    const vs = this.compile(gl.VERTEX_SHADER, vsSrc);
    const fs = this.compile(gl.FRAGMENT_SHADER, fsSrc);
    if (!vs || !fs) return null;
    const prog = gl.createProgram()!;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.error('WebGL link error:', gl.getProgramInfoLog(prog));
      return null;
    }
    return prog;
  }

  private compile(type: number, src: string): WebGLShader | null {
    const gl = this.gl!;
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, src);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      console.error('Shader error:', gl.getShaderInfoLog(shader));
      return null;
    }
    return shader;
  }

  private buildGridMesh(cols: number, rows: number) {
    const gl = this.gl!;
    const uvs = new Float32Array((cols + 1) * (rows + 1) * 2);
    let ptr = 0;
    for (let r = 0; r <= rows; r++) {
      const v = r / rows;
      for (let c = 0; c <= cols; c++) {
        uvs[ptr++] = c / cols;
        uvs[ptr++] = v;
      }
    }
    this.meshVertexCount = (cols + 1) * (rows + 1);

    const indices = new Uint32Array(cols * rows * 6);
    let ip = 0;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const i0 = r * (cols + 1) + c;
        const i1 = i0 + 1;
        const i2 = i0 + (cols + 1);
        const i3 = i2 + 1;
        indices[ip++] = i0;
        indices[ip++] = i2;
        indices[ip++] = i1;
        indices[ip++] = i1;
        indices[ip++] = i2;
        indices[ip++] = i3;
      }
    }
    this.meshIndexCount = indices.length;

    this.meshUvBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.meshUvBuf);
    gl.bufferData(gl.ARRAY_BUFFER, uvs, gl.STATIC_DRAW);

    this.meshIdxBuf = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.meshIdxBuf);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
  }

  private createSolidTexture(slot: string, rgba: [number, number, number, number]) {
    const gl = this.gl!;
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      1,
      1,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      new Uint8Array(rgba)
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    this.textures[slot] = tex;
  }

  public isReady(): boolean {
    return this.ready;
  }

  public uploadImage(
    slot: 'color' | 'prevColor' | 'meshColor' | 'normal' | 'depth',
    img: TexImageSource,
    pixelated = false
  ) {
    if (!this.gl || !this.ready) return;
    const gl = this.gl;
    const tex = this.textures[slot] || gl.createTexture()!;
    this.textures[slot] = tex;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const filter =
      pixelated && (slot === 'color' || slot === 'prevColor' || slot === 'meshColor')
        ? gl.NEAREST
        : gl.LINEAR;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  }

  public render(params: {
    lighting: LightingState;
    viewMode: ViewMode;
    blend: number;
    parallax: { x: number; y: number };
    timeSec: number;
    cutoutSky?: boolean;
    torch?: { active: number; x: number; y: number; color: string; radius: number };
    mesh3d?: {
      yaw: number;
      pitch: number;
      zoom: number;
      depthStrength: number;
      pointCloud: boolean;
      useCompositeColor: boolean;
    };
  }) {
    if (!this.gl || !this.flatProgram || !this.ready) return;
    const gl = this.gl;

    const isMesh3d = params.viewMode === 'mesh3d' && this.supportsMesh3d && this.meshProgram;
    const prog = isMesh3d ? this.meshProgram! : this.flatProgram;

    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    if (isMesh3d) {
      gl.enable(gl.DEPTH_TEST);
    } else {
      gl.disable(gl.DEPTH_TEST);
    }

    gl.useProgram(prog);

    const bindTex = (slot: string, unit: number, uniform: string) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, this.textures[slot]);
      gl.uniform1i(gl.getUniformLocation(prog, uniform), unit);
    };

    const colorSlot =
      isMesh3d && params.mesh3d?.useCompositeColor ? 'meshColor' : 'color';
    bindTex(colorSlot, 0, 'uColorTex');
    bindTex('prevColor', 1, 'uPrevColorTex');
    bindTex('normal', 2, 'uNormalTex');
    bindTex('depth', 3, 'uDepthTex');

    const preset = TIME_PRESET_CONFIG[params.lighting.timePreset] || TIME_PRESET_CONFIG.golden;
    const az = (params.lighting.sunAngle * Math.PI) / 180;
    const el = (params.lighting.sunElevation * Math.PI) / 180;
    const sunDir = [Math.cos(az) * Math.cos(el), Math.sin(az) * Math.cos(el), Math.sin(el)];
    const modeInt = params.viewMode === 'depth' ? 1 : params.viewMode === 'normals' ? 2 : 0;

    gl.uniform1f(gl.getUniformLocation(prog, 'uBlend'), params.blend);
    gl.uniform1i(gl.getUniformLocation(prog, 'uViewMode'), modeInt);
    gl.uniform1f(gl.getUniformLocation(prog, 'uCutoutSky'), params.cutoutSky ? 1 : 0);
    gl.uniform1f(gl.getUniformLocation(prog, 'uIsMesh'), isMesh3d ? 1 : 0);
    gl.uniform1f(
      gl.getUniformLocation(prog, 'uIsPoints'),
      isMesh3d && params.mesh3d?.pointCloud ? 1 : 0
    );
    gl.uniform1f(gl.getUniformLocation(prog, 'uRelightStrength'), params.lighting.relightStrength);
    gl.uniform1f(gl.getUniformLocation(prog, 'uSunStrength'), params.lighting.sunStrength);
    gl.uniform3fv(gl.getUniformLocation(prog, 'uSunDir'), sunDir);
    gl.uniform3fv(gl.getUniformLocation(prog, 'uSunColor'), hexToVec3(preset.sunHex));
    gl.uniform3fv(gl.getUniformLocation(prog, 'uAmbientColor'), hexToVec3(preset.ambientHex));
    gl.uniform1f(gl.getUniformLocation(prog, 'uLightBoost'), preset.lightBoost);
    gl.uniform2f(
      gl.getUniformLocation(prog, 'uParallax'),
      params.parallax.x * params.lighting.depthParallax,
      params.parallax.y * params.lighting.depthParallax
    );
    gl.uniform1f(gl.getUniformLocation(prog, 'uTime'), params.timeSec);

    const activeLights = params.lighting.lights.filter((l) => l.enabled).slice(0, 6);
    gl.uniform1i(gl.getUniformLocation(prog, 'uLightCount'), activeLights.length);

    const posArr = new Float32Array(18);
    const colArr = new Float32Array(18);
    const intArr = new Float32Array(6);
    const radArr = new Float32Array(6);

    activeLights.forEach((l, idx) => {
      posArr[idx * 3] = l.x;
      posArr[idx * 3 + 1] = l.y;
      posArr[idx * 3 + 2] = l.z;
      const rgb = hexToVec3(l.color);
      colArr[idx * 3] = rgb[0];
      colArr[idx * 3 + 1] = rgb[1];
      colArr[idx * 3 + 2] = rgb[2];
      intArr[idx] = l.intensity;
      radArr[idx] = l.radius;
    });

    gl.uniform3fv(gl.getUniformLocation(prog, 'uLightPos'), posArr);
    gl.uniform3fv(gl.getUniformLocation(prog, 'uLightColor'), colArr);
    gl.uniform1fv(gl.getUniformLocation(prog, 'uLightIntensity'), intArr);
    gl.uniform1fv(gl.getUniformLocation(prog, 'uLightRadius'), radArr);

    const t = params.torch;
    gl.uniform1f(gl.getUniformLocation(prog, 'uTorchActive'), t ? t.active : 0);
    gl.uniform2f(gl.getUniformLocation(prog, 'uTorchPos'), t ? t.x : 0.5, t ? t.y : 0.5);
    gl.uniform3fv(
      gl.getUniformLocation(prog, 'uTorchColor'),
      hexToVec3(t ? t.color : '#FFD28A')
    );
    gl.uniform1f(gl.getUniformLocation(prog, 'uTorchRadius'), t ? t.radius : 0.34);

    if (isMesh3d && params.mesh3d) {
      gl.uniform1f(gl.getUniformLocation(prog, 'uDepthStrength'), params.mesh3d.depthStrength);
      gl.uniform1f(gl.getUniformLocation(prog, 'uYaw'), params.mesh3d.yaw);
      gl.uniform1f(gl.getUniformLocation(prog, 'uPitch'), params.mesh3d.pitch);
      gl.uniform1f(gl.getUniformLocation(prog, 'uZoom'), params.mesh3d.zoom);
      gl.uniform1f(gl.getUniformLocation(prog, 'uPointSize'), 4.2);

      const loc = gl.getAttribLocation(prog, 'aUv');
      gl.bindBuffer(gl.ARRAY_BUFFER, this.meshUvBuf);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

      if (params.mesh3d.pointCloud) {
        gl.drawArrays(gl.POINTS, 0, this.meshVertexCount);
      } else {
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.meshIdxBuf);
        gl.drawElements(gl.TRIANGLES, this.meshIndexCount, gl.UNSIGNED_INT, 0);
      }
    } else {
      const loc = gl.getAttribLocation(prog, 'aPos');
      gl.bindBuffer(gl.ARRAY_BUFFER, this.flatBuf);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }
  }
}
