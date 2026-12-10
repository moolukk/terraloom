import type { PlacedInstance, SpriteDefinition, StylePack, WaterStroke } from '../types/world';
import type { WorldPortal } from './skyRealms';

// World physical dimensions matching 16:9 stage
export const WORLD_W = 16.0;
export const WORLD_D = 9.0;
export const HEIGHT_SCALE = 1.65;

const GRID_X = 144;
const GRID_Z = 82;

export interface Hd2dCamera {
  eye: [number, number, number];
  yaw: number;
  pitch: number;
  fovDeg: number;
}

export interface Hd2dPulse {
  wx: number;
  wz: number;
  radius: number;
  alpha: number;
}

export interface Hd2dSkyTheme {
  zenith: [number, number, number];
  horizon: [number, number, number];
  fog: [number, number, number];
  sunDir: [number, number, number];
  sunColor: [number, number, number];
  ambient: [number, number, number];
  cloudTint: string;
}

export function getHd2dSkyTheme(styleId: string, timePreset: string): Hd2dSkyTheme {
  if (styleId === 'cyber' || timePreset === 'night') {
    return {
      zenith: [0.05, 0.08, 0.19],
      horizon: [0.16, 0.22, 0.39],
      fog: [0.13, 0.18, 0.33],
      sunDir: [-0.35, 0.42, -0.84],
      sunColor: [0.46, 0.78, 1.0],
      ambient: [0.68, 0.74, 0.92],
      cloudTint: 'rgba(130, 178, 255, 0.22)',
    };
  }
  if (styleId === 'ghibli') {
    return {
      zenith: [0.22, 0.56, 0.89],
      horizon: [0.78, 0.91, 1.0],
      fog: [0.76, 0.89, 0.99],
      sunDir: [0.42, 0.52, -0.74],
      sunColor: [1.0, 0.96, 0.84],
      ambient: [0.96, 0.97, 1.0],
      cloudTint: 'rgba(255, 255, 255, 0.58)',
    };
  }
  if (styleId === 'pixel') {
    return {
      zenith: [0.15, 0.12, 0.27],
      horizon: [0.46, 0.35, 0.52],
      fog: [0.35, 0.27, 0.42],
      sunDir: [-0.45, 0.38, -0.8],
      sunColor: [1.0, 0.82, 0.64],
      ambient: [0.85, 0.82, 0.94],
      cloudTint: 'rgba(255, 212, 232, 0.32)',
    };
  }
  if (timePreset === 'sunset') {
    return {
      zenith: [0.32, 0.26, 0.48],
      horizon: [0.97, 0.68, 0.48],
      fog: [0.94, 0.69, 0.52],
      sunDir: [0.55, 0.28, -0.78],
      sunColor: [1.0, 0.78, 0.5],
      ambient: [0.96, 0.84, 0.76],
      cloudTint: 'rgba(255, 224, 186, 0.45)',
    };
  }
  // Default: Golden Autumn Sky Valley (Sky: Children of the Light Daylight Prairie warmth)
  return {
    zenith: [0.42, 0.58, 0.78],
    horizon: [0.97, 0.87, 0.72],
    fog: [0.94, 0.85, 0.72],
    sunDir: [0.48, 0.46, -0.75],
    sunColor: [1.0, 0.91, 0.72],
    ambient: [0.98, 0.94, 0.88],
    cloudTint: 'rgba(255, 246, 224, 0.52)',
  };
}

// ---------- Minimal 4x4 Column-Major Matrix Helpers ----------

function mat4Perspective(fovRad: number, aspect: number, near: number, far: number): Float32Array {
  const f = 1.0 / Math.tan(fovRad / 2);
  const nf = 1 / (near - far);
  return new Float32Array([
    f / aspect, 0, 0, 0,
    0, f, 0, 0,
    0, 0, (far + near) * nf, -1,
    0, 0, 2 * far * near * nf, 0,
  ]);
}

function mat4LookAt(
  eye: [number, number, number],
  center: [number, number, number],
  up: [number, number, number]
): Float32Array {
  let zx = eye[0] - center[0];
  let zy = eye[1] - center[1];
  let zz = eye[2] - center[2];
  let zlen = Math.hypot(zx, zy, zz) || 1;
  zx /= zlen;
  zy /= zlen;
  zz /= zlen;

  let xx = up[1] * zz - up[2] * zy;
  let xy = up[2] * zx - up[0] * zz;
  let xz = up[0] * zy - up[1] * zx;
  let xlen = Math.hypot(xx, xy, xz) || 1;
  xx /= xlen;
  xy /= xlen;
  xz /= xlen;

  const yx = zy * xz - zz * xy;
  const yy = zz * xx - zx * xz;
  const yz = zx * xy - zy * xx;

  return new Float32Array([
    xx, yx, zx, 0,
    xy, yy, zy, 0,
    xz, yz, zz, 0,
    -(xx * eye[0] + xy * eye[1] + xz * eye[2]),
    -(yx * eye[0] + yy * eye[1] + yz * eye[2]),
    -(zx * eye[0] + zy * eye[1] + zz * eye[2]),
    1,
  ]);
}

function mat4Mul(a: Float32Array, b: Float32Array): Float32Array {
  const out = new Float32Array(16);
  for (let col = 0; col < 4; col++) {
    for (let row = 0; row < 4; row++) {
      out[col * 4 + row] =
        a[0 * 4 + row] * b[col * 4 + 0] +
        a[1 * 4 + row] * b[col * 4 + 1] +
        a[2 * 4 + row] * b[col * 4 + 2] +
        a[3 * 4 + row] * b[col * 4 + 3];
    }
  }
  return out;
}

export function projectWorldPoint(
  vp: Float32Array,
  wx: number,
  wy: number,
  wz: number,
  width: number,
  height: number
): { sx: number; sy: number; ndcZ: number; visible: boolean } {
  const cx = vp[0] * wx + vp[4] * wy + vp[8] * wz + vp[12];
  const cy = vp[1] * wx + vp[5] * wy + vp[9] * wz + vp[13];
  const cz = vp[2] * wx + vp[6] * wy + vp[10] * wz + vp[14];
  const cw = vp[3] * wx + vp[7] * wy + vp[11] * wz + vp[15];
  if (cw <= 0.05) {
    return { sx: -9999, sy: -9999, ndcZ: 2, visible: false };
  }
  const nx = cx / cw;
  const ny = cy / cw;
  const nz = cz / cw;
  return {
    sx: (nx * 0.5 + 0.5) * width,
    sy: (0.5 - ny * 0.5) * height,
    ndcZ: nz,
    visible: nx >= -1.25 && nx <= 1.25 && ny >= -1.25 && ny <= 1.25 && nz >= -1 && nz <= 1,
  };
}

// ---------- Shaders ----------

const SKY_VERT = `
attribute vec2 aPos;
varying vec2 vNdc;
void main() {
  vNdc = aPos;
  gl_Position = vec4(aPos, 0.9999, 1.0);
}
`;

const SKY_FRAG = `
precision mediump float;
varying vec2 vNdc;
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uSunColor;
uniform float uYaw;
uniform float uPitch;
uniform float uTime;
uniform float uAspect;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p *= 2.04;
    a *= 0.5;
  }
  return v;
}

void main() {
  // Approximate view ray elevation & azimuth for smooth sky dome
  float elev = clamp(vNdc.y * 0.55 + uPitch * 1.15, -0.6, 1.0);
  float skyGrad = smoothstep(-0.18, 0.72, elev);
  vec3 col = mix(uHorizon, uZenith, pow(skyGrad, 0.85));

  // Warm sun disc & atmospheric bloom in the sky
  float az = vNdc.x * uAspect * 0.58 + uYaw;
  vec2 sunDelta = vec2(sin(az - 0.52), elev - 0.34);
  float sunD = length(sunDelta);
  float sunHalo = exp(-sunD * 3.8) * 0.42 + exp(-sunD * 14.0) * 0.65;
  float sunCore = smoothstep(0.055, 0.022, sunD);
  col += uSunColor * (sunHalo + sunCore * 0.9);

  // Dreamy drifting upper clouds & sunlit lower cloud sea (Sky: Children of the Light horizon!)
  vec2 cUv = vec2(az * 1.8 + uTime * 0.022, elev * 3.2);
  float c1 = fbm(cUv);
  float upperCloud = smoothstep(0.50, 0.78, c1) * smoothstep(-0.02, 0.24, elev) * smoothstep(0.85, 0.35, elev);
  col = mix(col, mix(uHorizon, vec3(1.0, 0.98, 0.94), 0.75), upperCloud * 0.55);

  // Luminous sea of clouds below the horizon line
  float below = smoothstep(0.08, -0.32, elev);
  float seaWave = fbm(vec2(az * 2.6 - uTime * 0.035, elev * 5.0 + 2.4));
  vec3 cloudSea = mix(uHorizon * 0.95, vec3(1.0, 0.97, 0.92), seaWave * 0.62);
  col = mix(col, cloudSea, below * 0.88);

  gl_FragColor = vec4(col, 1.0);
}
`;

const TERRAIN_VERT = `
attribute vec3 aPos;
attribute vec2 aUv;
attribute float aRawDepth;

uniform mat4 uVP;

varying vec2 vUv;
varying float vRawDepth;
varying vec3 vWorldPos;

void main() {
  vUv = aUv;
  vRawDepth = aRawDepth;
  vWorldPos = aPos;
  gl_Position = uVP * vec4(aPos, 1.0);
}
`;

const TERRAIN_FRAG = `
precision mediump float;
varying vec2 vUv;
varying float vRawDepth;
varying vec3 vWorldPos;

uniform sampler2D uTerrainTex;
uniform vec3 uCamPos;
uniform vec3 uFogColor;
uniform vec3 uAmbient;
uniform vec3 uSunColor;
uniform float uTime;
uniform float uCutoutSky;

uniform vec2 uPulsePos;
uniform float uPulseRadius;
uniform float uPulseAlpha;

void main() {
  if (uCutoutSky > 0.5 && vRawDepth < 0.055) discard;

  vec3 albedo = texture2D(uTerrainTex, vUv).rgb;

  // Painterly organic micro-grain so ground feels textured rather than flat bilinear blur up close
  float g1 = sin(vWorldPos.x * 26.0 + sin(vWorldPos.z * 21.0)) * sin(vWorldPos.z * 29.0);
  float g2 = sin(vWorldPos.x * 61.0 - vWorldPos.z * 54.0);
  float micro = (g1 * 0.6 + g2 * 0.4) * 0.028;
  albedo *= (1.0 + micro);

  // Animated sparkle on river / water pixels
  float isWater = clamp((albedo.b - max(albedo.r, albedo.g) * 0.88) * 5.2, 0.0, 1.0);
  float shimmer = pow(0.5 + 0.5 * sin(vWorldPos.x * 11.0 + uTime * 3.0 + sin(vWorldPos.z * 9.0)), 4.0);
  albedo += vec3(0.20, 0.28, 0.34) * isWater * shimmer * 0.65;

  // Gentle sunlit height shading
  float elevShade = clamp(0.86 + vWorldPos.y * 0.16, 0.78, 1.12);
  vec3 col = albedo * uAmbient * elevShade;

  // 3D expanding Sky Light-Call golden ring sweeping across the hills!
  if (uPulseAlpha > 0.01) {
    float pd = length(vWorldPos.xz - uPulsePos);
    float ring = exp(-pow((pd - uPulseRadius) / 0.42, 2.0));
    float innerWash = smoothstep(uPulseRadius + 0.3, 0.0, pd) * 0.22;
    col += vec3(1.0, 0.88, 0.55) * (ring * 0.85 + innerWash) * uPulseAlpha;
  }

  // Soft cliff rim fade + poetic aerial perspective fog
  float dist = length(vWorldPos - uCamPos);
  float fogAmt = smoothstep(3.8, 16.5, dist) * 0.78;
  col = mix(col, uFogColor, fogAmt);

  float rimAlpha = uCutoutSky > 0.5 ? smoothstep(0.055, 0.12, vRawDepth) : 1.0;
  gl_FragColor = vec4(col, rimAlpha);
}
`;

const SPRITE_VERT = `
attribute vec2 aCorner; // x: -0.5..0.5, y: 0..1

uniform mat4 uVP;
uniform vec3 uWorldBase;
uniform vec2 uSize;
uniform vec3 uCamRight;
uniform float uFlipX;
uniform float uSway;
uniform float uFlatGround;

varying vec2 vUv;
varying vec3 vWorldPos;

void main() {
  vec3 pos;
  if (uFlatGround > 0.5) {
    // Ground contact shadow ellipse lying flat on terrain
    pos = uWorldBase + vec3(aCorner.x * uSize.x, 0.018, (aCorner.y - 0.5) * uSize.y);
    vUv = vec2(aCorner.x + 0.5, aCorner.y);
  } else {
    float swayOffset = uSway * aCorner.y * aCorner.y;
    pos = uWorldBase + uCamRight * (aCorner.x * uSize.x + swayOffset) + vec3(0.0, aCorner.y * uSize.y, 0.0);
    float uvX = uFlipX > 0.5 ? (0.5 - aCorner.x) : (aCorner.x + 0.5);
    vUv = vec2(uvX, 1.0 - aCorner.y);
  }
  vWorldPos = pos;
  gl_Position = uVP * vec4(pos, 1.0);
}
`;

const SPRITE_FRAG = `
precision mediump float;
varying vec2 vUv;
varying vec3 vWorldPos;

uniform sampler2D uTex;
uniform vec3 uCamPos;
uniform vec3 uFogColor;
uniform float uIsShadow;
uniform float uIsPortal;
uniform vec3 uPortalColor;
uniform float uWarmBoost;
uniform float uOpacity;
uniform float uTime;

void main() {
  if (uIsShadow > 0.5) {
    vec2 c = (vUv - vec2(0.5)) * 2.0;
    float d = dot(c, c);
    if (d > 1.0) discard;
    float a = (1.0 - d) * (1.0 - d) * 0.34 * uOpacity;
    gl_FragColor = vec4(0.08, 0.06, 0.05, a);
    return;
  }

  if (uIsPortal > 0.5) {
    // Luminous vertical Sky-Gate energy arch in 3D space
    vec2 p = vec2((vUv.x - 0.5) * 2.0, vUv.y);
    float arch = 1.0 - length(vec2(p.x * 1.18, (p.y - 0.52) * 1.05));
    float core = smoothstep(0.0, 0.72, arch);
    float shimmer = 0.85 + 0.15 * sin(uTime * 4.0 + p.y * 10.0);
    // Floating center diamond star
    vec2 dp = vec2(p.x * 3.8, (p.y - 0.5 + sin(uTime * 3.2) * 0.04) * 3.2);
    float diamond = smoothstep(0.65, 0.08, abs(dp.x) + abs(dp.y));
    vec3 col = mix(uPortalColor, vec3(1.0, 0.99, 0.96), clamp(core * 0.65 + diamond, 0.0, 1.0));
    float alpha = clamp((core * 0.78 * shimmer + diamond * 0.95) * uOpacity, 0.0, 1.0);
    if (alpha < 0.02) discard;
    gl_FragColor = vec4(col, alpha);
    return;
  }

  vec4 tex = texture2D(uTex, vUv);
  if (tex.a < 0.06) discard;

  vec3 col = tex.rgb;
  // Warm glow when Light Call sweeps by or near lanterns/cottages
  col += vec3(1.0, 0.88, 0.62) * uWarmBoost * 0.32;

  float dist = length(vWorldPos - uCamPos);
  float fogAmt = smoothstep(4.2, 17.5, dist) * 0.72;
  col = mix(col, uFogColor, fogAmt);

  gl_FragColor = vec4(col, tex.a * uOpacity);
}
`;

function compileShader(gl: WebGLRenderingContext, type: number, src: string): WebGLShader {
  const s = gl.createShader(type)!;
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    throw new Error(gl.getShaderInfoLog(s) || 'HD2D shader compile error');
  }
  return s;
}

function linkProgram(gl: WebGLRenderingContext, vsSrc: string, fsSrc: string): WebGLProgram {
  const p = gl.createProgram()!;
  gl.attachShader(p, compileShader(gl, gl.VERTEX_SHADER, vsSrc));
  gl.attachShader(p, compileShader(gl, gl.FRAGMENT_SHADER, fsSrc));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(p) || 'HD2D program link error');
  }
  return p;
}

export class Hd2dWorldRenderer {
  private gl: WebGLRenderingContext | null = null;
  private skyProg: WebGLProgram | null = null;
  private terrainProg: WebGLProgram | null = null;
  private spriteProg: WebGLProgram | null = null;

  private skyVbo: WebGLBuffer | null = null;
  private terrainVbo: WebGLBuffer | null = null;
  private terrainIbo: WebGLBuffer | null = null;
  private terrainIdxCount = 0;
  private spriteVbo: WebGLBuffer | null = null;

  private terrainTex: WebGLTexture | null = null;
  private spriteTexCache = new Map<string, { tex: WebGLTexture; aspect: number }>();

  // Smoothed CPU heightfield & raw depth grid for instant physics grounding
  private heightGrid = new Float32Array(GRID_X * GRID_Z);
  private rawDepthGrid = new Float32Array(GRID_X * GRID_Z);
  private hasTerrainMesh = false;

  constructor(canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl', {
      alpha: false,
      antialias: true,
      depth: true,
      preserveDrawingBuffer: true,
    });
    if (!gl) return;
    this.gl = gl;

    this.skyProg = linkProgram(gl, SKY_VERT, SKY_FRAG);
    this.terrainProg = linkProgram(gl, TERRAIN_VERT, TERRAIN_FRAG);
    this.spriteProg = linkProgram(gl, SPRITE_VERT, SPRITE_FRAG);

    // Full-screen sky quad
    this.skyVbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.skyVbo);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );

    // Reusable billboard quad (x: -0.5..0.5, y: 0..1)
    this.spriteVbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.spriteVbo);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-0.5, 0, 0.5, 0, -0.5, 1, -0.5, 1, 0.5, 0, 0.5, 1]),
      gl.STATIC_DRAW
    );

    this.terrainTex = this.createEmptyTex(gl);
    this.buildFlatFallbackMesh();
  }

  private createEmptyTex(gl: WebGLRenderingContext): WebGLTexture {
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      1,
      1,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      new Uint8Array([140, 160, 120, 255])
    );
    return t;
  }

  private buildFlatFallbackMesh() {
    this.rawDepthGrid.fill(0.5);
    this.heightGrid.fill(0.0);
    this.uploadTerrainBuffers();
  }

  public uploadTerrainAndDepth(
    terrainImg: HTMLImageElement,
    depthImg: HTMLImageElement | null,
    waterStrokes: WaterStroke[],
    stylePack: StylePack
  ) {
    const gl = this.gl;
    if (!gl || !this.terrainTex) return;

    // 1. Composite terrain + user-carved water rivers into one live texture
    const comp = document.createElement('canvas');
    comp.width = 1344;
    comp.height = 756;
    const cctx = comp.getContext('2d')!;
    cctx.drawImage(terrainImg, 0, 0, comp.width, comp.height);

    if (waterStrokes.length > 0) {
      const bankColor =
        stylePack.id === 'ghibli'
          ? 'rgba(72, 168, 92, 0.55)'
          : stylePack.id === 'pixel'
          ? 'rgba(54, 148, 108, 0.72)'
          : 'rgba(132, 152, 74, 0.56)';
      const waterOuter =
        stylePack.id === 'ghibli' ? 'rgba(66, 178, 224, 0.90)' : 'rgba(52, 158, 192, 0.90)';
      const waterInner = 'rgba(166, 232, 252, 0.80)';

      for (const stroke of waterStrokes) {
        if (stroke.points.length < 2) continue;
        const trace = () => {
          cctx.beginPath();
          cctx.moveTo(stroke.points[0].x * comp.width, stroke.points[0].y * comp.height);
          for (let i = 1; i < stroke.points.length; i++) {
            cctx.lineTo(stroke.points[i].x * comp.width, stroke.points[i].y * comp.height);
          }
        };
        const wPx = Math.max(12, stroke.radius * 2);
        cctx.lineCap = 'round';
        cctx.lineJoin = 'round';
        trace();
        cctx.strokeStyle = bankColor;
        cctx.lineWidth = wPx + 18;
        cctx.stroke();
        trace();
        cctx.strokeStyle = waterOuter;
        cctx.lineWidth = wPx;
        cctx.stroke();
        trace();
        cctx.strokeStyle = waterInner;
        cctx.lineWidth = Math.max(4, wPx * 0.42);
        cctx.stroke();
      }
    }

    gl.bindTexture(gl.TEXTURE_2D, this.terrainTex);
    const filter = stylePack.pixelated ? gl.NEAREST : gl.LINEAR;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, comp);

    // 2. Sample & smoothly blur depth map to produce organic rolling 3D terrain relief
    if (depthImg && depthImg.complete && depthImg.naturalWidth > 0) {
      const dc = document.createElement('canvas');
      dc.width = GRID_X;
      dc.height = GRID_Z;
      const dctx = dc.getContext('2d', { willReadFrequently: true })!;
      dctx.drawImage(depthImg, 0, 0, GRID_X, GRID_Z);
      const pixels = dctx.getImageData(0, 0, GRID_X, GRID_Z).data;

      const raw = new Float32Array(GRID_X * GRID_Z);
      for (let i = 0; i < GRID_X * GRID_Z; i++) {
        raw[i] = pixels[i * 4] / 255;
      }
      this.rawDepthGrid.set(raw);

      // Two-pass gentle smoothing inside the island so hills roll poetically without spiky vertices
      const tmp = new Float32Array(GRID_X * GRID_Z);
      const smooth = new Float32Array(raw);
      for (let pass = 0; pass < 3; pass++) {
        for (let z = 0; z < GRID_Z; z++) {
          for (let x = 0; x < GRID_X; x++) {
            const idx = z * GRID_X + x;
            if (raw[idx] < 0.05) {
              tmp[idx] = 0;
              continue;
            }
            let sum = 0;
            let wsum = 0;
            for (let dz = -2; dz <= 2; dz++) {
              const nz = Math.max(0, Math.min(GRID_Z - 1, z + dz));
              for (let dx = -2; dx <= 2; dx++) {
                const nx = Math.max(0, Math.min(GRID_X - 1, x + dx));
                const nidx = nz * GRID_X + nx;
                if (raw[nidx] >= 0.05) {
                  sum += smooth[nidx];
                  wsum += 1;
                }
              }
            }
            tmp[idx] = wsum > 0 ? sum / wsum : smooth[idx];
          }
        }
        smooth.set(tmp);
      }

      // Convert depth to pleasant gentle valley elevation (higher toward the north hills!)
      for (let z = 0; z < GRID_Z; z++) {
        const vNorm = z / (GRID_Z - 1);
        for (let x = 0; x < GRID_X; x++) {
          const idx = z * GRID_X + x;
          if (raw[idx] < 0.05) {
            this.heightGrid[idx] = -0.35;
          } else {
            // Blend real depth relief with gentle northward hill rise so looking across the valley feels expansive
            const northSlope = (0.65 - vNorm) * 0.42;
            this.heightGrid[idx] = (smooth[idx] - 0.45) * HEIGHT_SCALE + northSlope;
          }
        }
      }
      this.uploadTerrainBuffers();
    }
  }

  private uploadTerrainBuffers() {
    const gl = this.gl;
    if (!gl) return;

    // 6 floats per vertex: x, y, z, u, v, rawDepth
    const verts = new Float32Array(GRID_X * GRID_Z * 6);
    let ptr = 0;
    for (let gz = 0; gz < GRID_Z; gz++) {
      const v = gz / (GRID_Z - 1);
      const wz = (v - 0.5) * WORLD_D;
      for (let gx = 0; gx < GRID_X; gx++) {
        const u = gx / (GRID_X - 1);
        const wx = (u - 0.5) * WORLD_W;
        const idx = gz * GRID_X + gx;
        verts[ptr++] = wx;
        verts[ptr++] = this.heightGrid[idx];
        verts[ptr++] = wz;
        verts[ptr++] = u;
        verts[ptr++] = v;
        verts[ptr++] = this.rawDepthGrid[idx];
      }
    }

    const indices: number[] = [];
    for (let gz = 0; gz < GRID_Z - 1; gz++) {
      for (let gx = 0; gx < GRID_X - 1; gx++) {
        const a = gz * GRID_X + gx;
        const b = a + 1;
        const c = a + GRID_X;
        const d = c + 1;
        // Skip cliff-edge stretched triangles
        const dMin = Math.min(
          this.rawDepthGrid[a],
          this.rawDepthGrid[b],
          this.rawDepthGrid[c],
          this.rawDepthGrid[d]
        );
        if (dMin < 0.04) continue;
        indices.push(a, c, b, b, c, d);
      }
    }

    if (!this.terrainVbo) this.terrainVbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.terrainVbo);
    gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);

    if (!this.terrainIbo) this.terrainIbo = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.terrainIbo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices), gl.STATIC_DRAW);
    this.terrainIdxCount = indices.length;
    this.hasTerrainMesh = true;
  }

  public sampleHeight(u: number, v: number): number {
    const fx = Math.max(0, Math.min(GRID_X - 1.001, u * (GRID_X - 1)));
    const fz = Math.max(0, Math.min(GRID_Z - 1.001, v * (GRID_Z - 1)));
    const x0 = Math.floor(fx);
    const z0 = Math.floor(fz);
    const tx = fx - x0;
    const tz = fz - z0;
    const i00 = z0 * GRID_X + x0;
    const i10 = i00 + 1;
    const i01 = i00 + GRID_X;
    const i11 = i01 + 1;
    const h0 = this.heightGrid[i00] * (1 - tx) + this.heightGrid[i10] * tx;
    const h1 = this.heightGrid[i01] * (1 - tx) + this.heightGrid[i11] * tx;
    return h0 * (1 - tz) + h1 * tz;
  }

  public sampleRawDepth(u: number, v: number): number {
    const gx = Math.max(0, Math.min(GRID_X - 1, Math.round(u * (GRID_X - 1))));
    const gz = Math.max(0, Math.min(GRID_Z - 1, Math.round(v * (GRID_Z - 1))));
    return this.rawDepthGrid[gz * GRID_X + gx];
  }

  public ensureSpriteTexture(url: string, img: HTMLImageElement, pixelated: boolean) {
    const gl = this.gl;
    if (!gl || !img.complete || img.naturalWidth === 0) return null;
    const existing = this.spriteTexCache.get(url);
    if (existing) return existing;

    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const f = pixelated ? gl.NEAREST : gl.LINEAR;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, f);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    const entry = { tex, aspect: img.naturalHeight / img.naturalWidth };
    this.spriteTexCache.set(url, entry);
    return entry;
  }

  public render(params: {
    camera: Hd2dCamera;
    sky: Hd2dSkyTheme;
    timeSec: number;
    cutoutSky: boolean;
    windEnabled: boolean;
    windStrength: number;
    instances: PlacedInstance[];
    spriteDefs: SpriteDefinition[];
    stylePack: StylePack;
    imgCache: Map<string, HTMLImageElement>;
    portals: WorldPortal[];
    pulse: Hd2dPulse | null;
    thirdPersonTraveler?: {
      u: number;
      v: number;
      bob: number;
      img: HTMLImageElement | null;
    } | null;
  }): Float32Array | null {
    const gl = this.gl;
    if (!gl || !this.skyProg || !this.terrainProg || !this.spriteProg) return null;

    const w = gl.canvas.width;
    const h = gl.canvas.height;
    const aspect = w / Math.max(1, h);
    gl.viewport(0, 0, w, h);
    gl.clearColor(params.sky.fog[0], params.sky.fog[1], params.sky.fog[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    const { eye, yaw, pitch, fovDeg } = params.camera;
    const lookDir: [number, number, number] = [
      Math.sin(yaw) * Math.cos(pitch),
      Math.sin(pitch),
      -Math.cos(yaw) * Math.cos(pitch),
    ];
    const center: [number, number, number] = [
      eye[0] + lookDir[0],
      eye[1] + lookDir[1],
      eye[2] + lookDir[2],
    ];
    const proj = mat4Perspective((fovDeg * Math.PI) / 180, aspect, 0.08, 60.0);
    const view = mat4LookAt(eye, center, [0, 1, 0]);
    const vp = mat4Mul(proj, view);

    // 1) Draw Atmospheric Sky Dome & Horizon Cloud Sea (depth write off)
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.useProgram(this.skyProg);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.skyVbo);
    const skyPosLoc = gl.getAttribLocation(this.skyProg, 'aPos');
    gl.enableVertexAttribArray(skyPosLoc);
    gl.vertexAttribPointer(skyPosLoc, 2, gl.FLOAT, false, 0, 0);
    gl.uniform3fv(gl.getUniformLocation(this.skyProg, 'uZenith'), params.sky.zenith);
    gl.uniform3fv(gl.getUniformLocation(this.skyProg, 'uHorizon'), params.sky.horizon);
    gl.uniform3fv(gl.getUniformLocation(this.skyProg, 'uSunColor'), params.sky.sunColor);
    gl.uniform1f(gl.getUniformLocation(this.skyProg, 'uYaw'), yaw);
    gl.uniform1f(gl.getUniformLocation(this.skyProg, 'uPitch'), pitch);
    gl.uniform1f(gl.getUniformLocation(this.skyProg, 'uTime'), params.timeSec);
    gl.uniform1f(gl.getUniformLocation(this.skyProg, 'uAspect'), aspect);
    gl.drawArrays(gl.TRIANGLES, 0, 6);

    // 2) Draw Displaced 3D Terrain Surface
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

    if (this.hasTerrainMesh && this.terrainVbo && this.terrainIbo && this.terrainTex) {
      gl.useProgram(this.terrainProg);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.terrainVbo);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.terrainIbo);
      const stride = 6 * 4;
      const aPos = gl.getAttribLocation(this.terrainProg, 'aPos');
      const aUv = gl.getAttribLocation(this.terrainProg, 'aUv');
      const aRawDepth = gl.getAttribLocation(this.terrainProg, 'aRawDepth');
      gl.enableVertexAttribArray(aPos);
      gl.vertexAttribPointer(aPos, 3, gl.FLOAT, false, stride, 0);
      gl.enableVertexAttribArray(aUv);
      gl.vertexAttribPointer(aUv, 2, gl.FLOAT, false, stride, 3 * 4);
      gl.enableVertexAttribArray(aRawDepth);
      gl.vertexAttribPointer(aRawDepth, 1, gl.FLOAT, false, stride, 5 * 4);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.terrainTex);
      gl.uniform1i(gl.getUniformLocation(this.terrainProg, 'uTerrainTex'), 0);
      gl.uniformMatrix4fv(gl.getUniformLocation(this.terrainProg, 'uVP'), false, vp);
      gl.uniform3fv(gl.getUniformLocation(this.terrainProg, 'uCamPos'), eye);
      gl.uniform3fv(gl.getUniformLocation(this.terrainProg, 'uFogColor'), params.sky.fog);
      gl.uniform3fv(gl.getUniformLocation(this.terrainProg, 'uAmbient'), params.sky.ambient);
      gl.uniform3fv(gl.getUniformLocation(this.terrainProg, 'uSunColor'), params.sky.sunColor);
      gl.uniform1f(gl.getUniformLocation(this.terrainProg, 'uTime'), params.timeSec);
      gl.uniform1f(gl.getUniformLocation(this.terrainProg, 'uCutoutSky'), params.cutoutSky ? 1 : 0);

      if (params.pulse) {
        gl.uniform2f(
          gl.getUniformLocation(this.terrainProg, 'uPulsePos'),
          params.pulse.wx,
          params.pulse.wz
        );
        gl.uniform1f(gl.getUniformLocation(this.terrainProg, 'uPulseRadius'), params.pulse.radius);
        gl.uniform1f(gl.getUniformLocation(this.terrainProg, 'uPulseAlpha'), params.pulse.alpha);
      } else {
        gl.uniform2f(gl.getUniformLocation(this.terrainProg, 'uPulsePos'), 0, 0);
        gl.uniform1f(gl.getUniformLocation(this.terrainProg, 'uPulseRadius'), 0);
        gl.uniform1f(gl.getUniformLocation(this.terrainProg, 'uPulseAlpha'), 0);
      }

      gl.drawElements(gl.TRIANGLES, this.terrainIdxCount, gl.UNSIGNED_SHORT, 0);
    }

    // 3) Build Back-to-Front Sorted List of 3D HD-2D Billboard Sprites, Traveler & Sky-Portals
    const camRight: [number, number, number] = [Math.cos(yaw), 0, Math.sin(yaw)];
    const defMap = new Map(params.spriteDefs.map((d) => [d.kind, d]));

    interface RenderBillboard {
      wx: number;
      wy: number;
      wz: number;
      w: number;
      h: number;
      distSq: number;
      tex: WebGLTexture | null;
      flipX: boolean;
      sway: number;
      isPortal: boolean;
      portalColor: [number, number, number];
      warmBoost: number;
      shadowW: number;
      opacity: number;
    }

    const billboards: RenderBillboard[] = [];

    for (const inst of params.instances) {
      const def = defMap.get(inst.kind);
      if (!def) continue;
      const url = inst.customUrl || def.customUrl || params.stylePack.sprites[inst.kind];
      if (!url) continue;
      const img = params.imgCache.get(url);
      if (!img) continue;
      const entry = this.ensureSpriteTexture(url, img, Boolean(params.stylePack.pixelated));
      if (!entry) continue;

      const wx = (inst.x - 0.5) * WORLD_W;
      const wz = (inst.y - 0.5) * WORLD_D;
      const wy = this.sampleHeight(inst.x, inst.y) - 0.04;
      const w3d = def.defaultWidthRatio * WORLD_W * inst.scale * 0.92;
      const h3d = w3d * entry.aspect;

      const dx = wx - eye[0];
      const dz = wz - eye[2];
      const distSq = dx * dx + dz * dz;
      // Gently fade sprites that are right on top of the 1st-person lens so they never block vision harshly
      const dist = Math.sqrt(distSq);
      const nearFade = Math.min(1, Math.max(0.18, (dist - 0.25) / 0.55));

      let warmBoost = 0;
      const isWarmProp =
        def.category === 'architecture' || inst.kind === 'lantern' || Boolean(def.glowOffset);
      if (isWarmProp) {
        warmBoost += Math.max(0, 1 - dist / 4.2) * 0.6;
        if (params.pulse) {
          const pd = Math.hypot(wx - params.pulse.wx, wz - params.pulse.wz);
          const waveHit = Math.exp(-Math.pow((pd - params.pulse.radius) / 1.1, 2));
          warmBoost += waveHit * params.pulse.alpha * 1.3;
        }
      }

      const sway =
        params.windEnabled && def.windWeight > 0
          ? Math.sin(params.timeSec * 2.1 + wx * 1.3 + wz * 1.7) * 0.08 * def.windWeight * params.windStrength
          : 0;

      billboards.push({
        wx,
        wy,
        wz,
        w: w3d,
        h: h3d,
        distSq,
        tex: entry.tex,
        flipX: Boolean(inst.flipX),
        sway,
        isPortal: false,
        portalColor: [1, 1, 1],
        warmBoost,
        shadowW: w3d * 0.72,
        opacity: nearFade,
      });
    }

    // Optional Over-Shoulder Sky-Child Traveler
    if (params.thirdPersonTraveler && params.thirdPersonTraveler.img) {
      const tr = params.thirdPersonTraveler;
      const trImg = tr.img;
      const entry = trImg ? this.ensureSpriteTexture('/assets/shared/sky_traveler.png', trImg, false) : null;
      if (entry) {
        const wx = (tr.u - 0.5) * WORLD_W;
        const wz = (tr.v - 0.5) * WORLD_D;
        const wy = this.sampleHeight(tr.u, tr.v) + tr.bob;
        const h3d = 0.88;
        const w3d = h3d / entry.aspect;
        const dx = wx - eye[0];
        const dz = wz - eye[2];
        billboards.push({
          wx,
          wy,
          wz,
          w: w3d,
          h: h3d,
          distSq: dx * dx + dz * dz,
          tex: entry.tex,
          flipX: false,
          sway: 0,
          isPortal: false,
          portalColor: [1, 1, 1],
          warmBoost: 0.45,
          shadowW: 0.55,
          opacity: 1,
        });
      }
    }

    // Glowing 3D Edge Sky-Portals
    for (const portal of params.portals) {
      const wx = (portal.x - 0.5) * WORLD_W;
      const wz = (portal.y - 0.5) * WORLD_D;
      const wy = this.sampleHeight(portal.x, portal.y) - 0.02;
      const dx = wx - eye[0];
      const dz = wz - eye[2];
      const hex = portal.color.replace('#', '');
      const r = parseInt(hex.slice(0, 2), 16) / 255 || 1;
      const g = parseInt(hex.slice(2, 4), 16) / 255 || 0.9;
      const b = parseInt(hex.slice(4, 6), 16) / 255 || 0.7;
      billboards.push({
        wx,
        wy,
        wz,
        w: 1.05,
        h: 1.85,
        distSq: dx * dx + dz * dz,
        tex: this.terrainTex,
        flipX: false,
        sway: 0,
        isPortal: true,
        portalColor: [r, g, b],
        warmBoost: 0,
        shadowW: 0,
        opacity: 1,
      });
    }

    // Painter's back-to-front sort for crisp alpha blending
    billboards.sort((a, b) => b.distSq - a.distSq);

    gl.useProgram(this.spriteProg);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.spriteVbo);
    const aCorner = gl.getAttribLocation(this.spriteProg, 'aCorner');
    gl.enableVertexAttribArray(aCorner);
    gl.vertexAttribPointer(aCorner, 2, gl.FLOAT, false, 0, 0);

    const uVP = gl.getUniformLocation(this.spriteProg, 'uVP');
    const uWorldBase = gl.getUniformLocation(this.spriteProg, 'uWorldBase');
    const uSize = gl.getUniformLocation(this.spriteProg, 'uSize');
    const uCamRight = gl.getUniformLocation(this.spriteProg, 'uCamRight');
    const uFlipX = gl.getUniformLocation(this.spriteProg, 'uFlipX');
    const uSway = gl.getUniformLocation(this.spriteProg, 'uSway');
    const uFlatGround = gl.getUniformLocation(this.spriteProg, 'uFlatGround');
    const uTex = gl.getUniformLocation(this.spriteProg, 'uTex');
    const uCamPos = gl.getUniformLocation(this.spriteProg, 'uCamPos');
    const uFogColor = gl.getUniformLocation(this.spriteProg, 'uFogColor');
    const uIsShadow = gl.getUniformLocation(this.spriteProg, 'uIsShadow');
    const uIsPortal = gl.getUniformLocation(this.spriteProg, 'uIsPortal');
    const uPortalColor = gl.getUniformLocation(this.spriteProg, 'uPortalColor');
    const uWarmBoost = gl.getUniformLocation(this.spriteProg, 'uWarmBoost');
    const uOpacity = gl.getUniformLocation(this.spriteProg, 'uOpacity');
    const uTime = gl.getUniformLocation(this.spriteProg, 'uTime');

    gl.uniformMatrix4fv(uVP, false, vp);
    gl.uniform3fv(uCamRight, camRight);
    gl.uniform3fv(uCamPos, eye);
    gl.uniform3fv(uFogColor, params.sky.fog);
    gl.uniform1f(uTime, params.timeSec);
    gl.uniform1i(uTex, 0);

    // Soft transparent passes: keep depth test on against terrain, disable depth writes for clean alpha overlaps
    gl.depthMask(false);

    // 3a. Ground contact shadows first
    gl.uniform1f(uFlatGround, 1);
    gl.uniform1f(uIsShadow, 1);
    gl.uniform1f(uIsPortal, 0);
    for (const b of billboards) {
      if (b.shadowW <= 0) continue;
      gl.uniform3f(uWorldBase, b.wx, b.wy + 0.04, b.wz);
      gl.uniform2f(uSize, b.shadowW, b.shadowW * 0.55);
      gl.uniform1f(uOpacity, b.opacity);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }

    // 3b. Upright HD-2D Sprites & Glowing Portals
    gl.uniform1f(uFlatGround, 0);
    gl.uniform1f(uIsShadow, 0);

    for (const b of billboards) {
      if (!b.tex) continue;
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, b.tex);
      gl.uniform3f(uWorldBase, b.wx, b.wy, b.wz);
      gl.uniform2f(uSize, b.w, b.h);
      gl.uniform1f(uFlipX, b.flipX ? 1 : 0);
      gl.uniform1f(uSway, b.sway);
      gl.uniform1f(uIsPortal, b.isPortal ? 1 : 0);
      gl.uniform3fv(uPortalColor, b.portalColor);
      gl.uniform1f(uWarmBoost, b.warmBoost);
      gl.uniform1f(uOpacity, b.opacity);
      if (b.isPortal) {
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      } else {
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      }
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }

    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(true);
    return vp;
  }

  public dispose() {
    const gl = this.gl;
    if (!gl) return;
    if (this.terrainTex) gl.deleteTexture(this.terrainTex);
    this.spriteTexCache.forEach((v) => gl.deleteTexture(v.tex));
    this.spriteTexCache.clear();
  }
}
