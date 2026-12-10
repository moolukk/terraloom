import * as THREE from 'three';

export interface PainterlyTexturePack {
  roofTiles: THREE.CanvasTexture;
  roofBump: THREE.CanvasTexture;
  plasterWall: THREE.CanvasTexture;
  cobbleStone: THREE.CanvasTexture;
  meadowGrass: THREE.CanvasTexture;
  woodTimber: THREE.CanvasTexture;
  leafCluster: THREE.CanvasTexture;
  cloudPuff: THREE.CanvasTexture;
  windowPane: THREE.CanvasTexture;
  skyCape: THREE.CanvasTexture;
  lightWing: THREE.CanvasTexture;
  dispose: () => void;
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeRepeatTex(canvas: HTMLCanvasElement, rx: number, ry: number, srgb = true): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

// 1. Hand-painted Ghibli Scalloped Clay Roof Shingles (Color + Matching Bump!)
function createRoofTileTextures(): { color: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const S = 512;
  const c = document.createElement('canvas');
  const b = document.createElement('canvas');
  c.width = b.width = S;
  c.height = b.height = S;
  const ctx = c.getContext('2d')!;
  const bctx = b.getContext('2d')!;
  const rand = seededRand(401);

  ctx.fillStyle = '#D9D3CC';
  ctx.fillRect(0, 0, S, S);
  bctx.fillStyle = '#606060';
  bctx.fillRect(0, 0, S, S);

  const rows = 10;
  const cols = 8;
  const rh = S / rows;
  const cw = S / cols;

  for (let r = -1; r <= rows; r++) {
    const xOff = (r % 2) * (cw * 0.5);
    for (let col = -1; col <= cols + 1; col++) {
      const x = col * cw + xOff;
      const y = r * rh;
      // Neutral-warm brightness variation so tinting by theme.roofColors looks super painterly!
      const v = 205 + Math.floor((rand() - 0.5) * 46);
      const warm = Math.floor(rand() * 14);

      const g = ctx.createLinearGradient(x, y, x, y + rh * 1.15);
      g.addColorStop(0, `rgb(${Math.min(255, v + warm)}, ${v}, ${Math.max(150, v - 12)})`);
      g.addColorStop(0.76, `rgb(${Math.max(120, v - 22)}, ${Math.max(115, v - 26)}, ${Math.max(110, v - 32)})`);
      g.addColorStop(1, `rgb(${Math.max(90, v - 58)}, ${Math.max(85, v - 62)}, ${Math.max(85, v - 65)})`);

      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.roundRect(x + 2, y + 1, cw - 4, rh * 1.14, [4, 4, 14, 14]);
      ctx.fill();

      // Subtle painted edge highlight + mortar shadow
      ctx.strokeStyle = 'rgba(42, 26, 18, 0.34)';
      ctx.lineWidth = 2.2;
      ctx.stroke();

      // Painterly gouache stroke across tile
      ctx.fillStyle = `rgba(255, 250, 240, ${(0.08 + rand() * 0.1).toFixed(2)})`;
      ctx.fillRect(x + 8, y + 6, cw - 16, rh * 0.28);

      // Tiny sage moss speckle in occasional crevices
      if (rand() > 0.78) {
        ctx.fillStyle = 'rgba(118, 148, 88, 0.36)';
        ctx.beginPath();
        ctx.arc(x + cw * (0.25 + rand() * 0.5), y + rh * 0.92, 5 + rand() * 6, 0, Math.PI * 2);
        ctx.fill();
      }

      // Matching bump height
      const bg = bctx.createLinearGradient(x, y, x, y + rh * 1.15);
      bg.addColorStop(0, '#E8E8E8');
      bg.addColorStop(0.8, '#B8B8B8');
      bg.addColorStop(1, '#303030');
      bctx.fillStyle = bg;
      bctx.beginPath();
      bctx.roundRect(x + 2, y + 1, cw - 4, rh * 1.14, [4, 4, 14, 14]);
      bctx.fill();
    }
  }

  return {
    color: makeRepeatTex(c, 1.4, 1.2, true),
    bump: makeRepeatTex(b, 1.4, 1.2, false),
  };
}

// 2. Hand-painted Storybook Stucco Plaster + Weathered Stone Base
function createPlasterWallTexture(): THREE.CanvasTexture {
  const S = 512;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const ctx = c.getContext('2d')!;
  const rand = seededRand(509);

  ctx.fillStyle = '#F5EFE4';
  ctx.fillRect(0, 0, S, S);

  // Soft watercolor plaster mottling & brush dabs
  for (let i = 0; i < 420; i++) {
    const x = rand() * S;
    const y = rand() * S;
    const r = 14 + rand() * 44;
    const bright = rand() > 0.48;
    ctx.fillStyle = bright
      ? `rgba(255, 252, 244, ${(0.06 + rand() * 0.08).toFixed(2)})`
      : `rgba(186, 166, 142, ${(0.05 + rand() * 0.09).toFixed(2)})`;
    ctx.beginPath();
    ctx.ellipse(x, y, r * 1.2, r * 0.75, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle horizontal trowel strokes
  for (let i = 0; i < 120; i++) {
    ctx.strokeStyle = `rgba(160, 140, 118, ${(0.05 + rand() * 0.06).toFixed(2)})`;
    ctx.lineWidth = 1.5 + rand() * 2;
    const y = rand() * S;
    ctx.beginPath();
    ctx.moveTo(rand() * S, y);
    ctx.lineTo(rand() * S, y + (rand() - 0.5) * 14);
    ctx.stroke();
  }

  // Cozy weathered stone masonry band along lower edge
  const bandTop = S * 0.78;
  for (let r = 0; r < 2; r++) {
    let x = -20;
    const y = bandTop + r * 56;
    while (x < S + 30) {
      const bw = 56 + rand() * 42;
      const shade = 165 + Math.floor((rand() - 0.5) * 32);
      ctx.fillStyle = `rgb(${shade + 8}, ${shade + 2}, ${shade - 8})`;
      ctx.beginPath();
      ctx.roundRect(x + 2, y + 2, bw - 4, 50, 8);
      ctx.fill();
      ctx.strokeStyle = 'rgba(72, 62, 52, 0.35)';
      ctx.lineWidth = 2;
      ctx.stroke();
      x += bw;
    }
  }

  return makeRepeatTex(c, 1.2, 1.0, true);
}

// 3. Hand-painted Sunlit Cobblestone Plaza Pavement
function createCobbleStoneTexture(): THREE.CanvasTexture {
  const S = 512;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const ctx = c.getContext('2d')!;
  const rand = seededRand(613);

  // Soft mossy earthy grout base
  ctx.fillStyle = '#9D8E74';
  ctx.fillRect(0, 0, S, S);

  const rows = 8;
  const rh = S / rows;
  for (let r = 0; r < rows; r++) {
    const cols = 7;
    const cw = S / cols;
    const offset = (r % 2) * (cw * 0.5);
    for (let col = -1; col <= cols + 1; col++) {
      const x = col * cw + offset + (rand() - 0.5) * 4;
      const y = r * rh + (rand() - 0.5) * 3;
      const v = 212 + Math.floor((rand() - 0.5) * 34);

      const g = ctx.createRadialGradient(x + cw * 0.4, y + rh * 0.35, 4, x + cw * 0.5, y + rh * 0.5, cw * 0.65);
      g.addColorStop(0, `rgb(${Math.min(255, v + 14)}, ${Math.min(255, v + 8)}, ${v - 4})`);
      g.addColorStop(1, `rgb(${v - 22}, ${v - 28}, ${v - 38})`);

      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.roundRect(x + 3, y + 3, cw - 6, rh - 6, 12);
      ctx.fill();
      ctx.strokeStyle = 'rgba(84, 72, 54, 0.32)';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Tiny moss speck in seams
      if (rand() > 0.72) {
        ctx.fillStyle = 'rgba(116, 152, 82, 0.38)';
        ctx.beginPath();
        ctx.arc(x + 3, y + rh - 2, 4 + rand() * 5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  return makeRepeatTex(c, 22, 22, true);
}

// 4. Hand-painted Ghibli Sunlit Watercolor Meadow Grass
function createMeadowGrassTexture(): THREE.CanvasTexture {
  const S = 512;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const ctx = c.getContext('2d')!;
  const rand = seededRand(719);

  // Neutral-bright sage base so multiplying by vertex colors works cleanly across all 4 biomes!
  ctx.fillStyle = '#E5E8DC';
  ctx.fillRect(0, 0, S, S);

  // Broad soft watercolor dapple clouds
  for (let i = 0; i < 140; i++) {
    const x = rand() * S;
    const y = rand() * S;
    const r = 24 + rand() * 52;
    ctx.fillStyle =
      rand() > 0.5
        ? `rgba(255, 255, 240, ${(0.1 + rand() * 0.14).toFixed(2)})`
        : `rgba(170, 185, 150, ${(0.08 + rand() * 0.14).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // 1,600 crisp painterly grass brushstroke blades
  for (let i = 0; i < 1600; i++) {
    const x = rand() * S;
    const y = rand() * S;
    const len = 8 + rand() * 14;
    const ang = -Math.PI * 0.5 + (rand() - 0.5) * 0.75;
    const v = 185 + Math.floor(rand() * 68);
    ctx.strokeStyle = `rgba(${v}, ${Math.min(255, v + 8)}, ${v - 12}, 0.52)`;
    ctx.lineWidth = 1.6 + rand() * 1.4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(
      x + Math.cos(ang) * len * 0.5 + 3,
      y + Math.sin(ang) * len * 0.5,
      x + Math.cos(ang) * len,
      y + Math.sin(ang) * len
    );
    ctx.stroke();
  }

  return makeRepeatTex(c, 32, 32, true);
}

// 5. Hand-painted Warm Oak Wood Timber
function createWoodTimberTexture(): THREE.CanvasTexture {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const ctx = c.getContext('2d')!;
  const rand = seededRand(823);

  ctx.fillStyle = '#C9B39A';
  ctx.fillRect(0, 0, S, S);
  for (let i = 0; i < 90; i++) {
    const y = rand() * S;
    ctx.strokeStyle =
      rand() > 0.5 ? 'rgba(92, 62, 42, 0.26)' : 'rgba(255, 240, 220, 0.18)';
    ctx.lineWidth = 1.5 + rand() * 3.5;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(S * 0.33, y + (rand() - 0.5) * 10, S * 0.66, y + (rand() - 0.5) * 10, S, y);
    ctx.stroke();
  }
  return makeRepeatTex(c, 1, 1, true);
}

// 6. Fluffy Studio Ghibli Hand-Painted Leaf-Cluster Alpha Sprite (Zero Faceted Balls!)
function createLeafClusterTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);

  const core = ctx.createRadialGradient(128, 122, 16, 128, 128, 98);
  core.addColorStop(0, 'rgba(244, 244, 244, 0.96)');
  core.addColorStop(0.58, 'rgba(218, 218, 218, 0.78)');
  core.addColorStop(1, 'rgba(180, 180, 180, 0)');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(128, 128, 100, 0, Math.PI * 2);
  ctx.fill();

  for (let i = 0; i < 52; i++) {
    const t = i / 52;
    const ang = i * 2.39996;
    const dist = 14 + Math.sqrt(t) * 88;
    const lx = 128 + Math.cos(ang) * dist;
    const ly = 128 + Math.sin(ang) * dist;
    const rx = 20 + (i % 5) * 4.0;
    const ry = 12 + (i % 4) * 2.6;
    const shade = Math.round(182 + (1 - ly / 256) * 72);

    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(ang + ((i % 3) - 1) * 0.35);
    ctx.fillStyle = `rgba(${shade}, ${shade}, ${shade}, 0.98)`;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// 7. Dreamy Soft Ghibli Cumulus Cloud Puff
function createCloudPuffTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);

  const puffs: Array<[number, number, number, number]> = [
    [128, 140, 76, 0.85],
    [78, 152, 56, 0.76],
    [178, 152, 58, 0.76],
    [104, 104, 54, 0.88],
    [154, 108, 52, 0.88],
    [128, 84, 46, 0.92],
  ];
  for (const [x, y, r, alpha] of puffs) {
    const g = ctx.createRadialGradient(x - r * 0.1, y - r * 0.22, r * 0.08, x, y, r);
    g.addColorStop(0, `rgba(255, 254, 250, ${alpha})`);
    g.addColorStop(0.55, `rgba(248, 245, 242, ${alpha * 0.68})`);
    g.addColorStop(1, 'rgba(235, 232, 240, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// 8. Cozy Multi-Pane Glowing Storybook Window
function createWindowPaneTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;

  const g = ctx.createRadialGradient(64, 58, 6, 64, 64, 74);
  g.addColorStop(0, '#FFFDF2');
  g.addColorStop(0.52, '#FFE099');
  g.addColorStop(1, '#E29244');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);

  // Subtle warm curtain corners + wooden lattice muntin bars
  ctx.fillStyle = 'rgba(140, 72, 42, 0.25)';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(42, 0);
  ctx.quadraticCurveTo(22, 45, 0, 72);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(128, 0);
  ctx.lineTo(86, 0);
  ctx.quadraticCurveTo(106, 45, 128, 72);
  ctx.fill();

  ctx.fillStyle = '#4B3221';
  ctx.fillRect(0, 0, 128, 11);
  ctx.fillRect(0, 117, 128, 11);
  ctx.fillRect(0, 0, 11, 128);
  ctx.fillRect(117, 0, 11, 128);
  ctx.fillRect(60, 0, 8, 128);
  ctx.fillRect(0, 60, 128, 8);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// 9. Sky: Children of the Light Star-Trimmed Cream-Gold Cape
function createSkyCapeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#FFF9EB');
  grad.addColorStop(0.62, '#F7DD9F');
  grad.addColorStop(0.86, '#F0BD62');
  grad.addColorStop(1, '#FFF3CC');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = '#E09A34';
  ctx.fillRect(0, 212, 256, 10);
  ctx.fillStyle = '#FFF9DF';
  ctx.fillRect(0, 224, 256, 5);

  ctx.fillStyle = '#FFFDF0';
  for (let i = 0; i < 8; i++) {
    const cx = 16 + i * 32;
    const cy = 200;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 10);
    ctx.lineTo(cx + 6, cy);
    ctx.lineTo(cx, cy + 10);
    ctx.lineTo(cx - 6, cy);
    ctx.closePath();
    ctx.fill();
  }
  for (let k = 0; k < 4; k++) {
    const cy = 58 + k * 34;
    ctx.beginPath();
    ctx.moveTo(128, cy - 11);
    ctx.lineTo(136, cy);
    ctx.lineTo(128, cy + 11);
    ctx.lineTo(120, cy);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// 10. Radiant Feathered Starlight Wing
function createLightWingTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);

  for (let i = 0; i < 7; i++) {
    const a = -0.35 + i * 0.16;
    const len = 188 - i * 16;
    ctx.save();
    ctx.translate(20, 130);
    ctx.rotate(a);
    const g = ctx.createLinearGradient(0, 0, len, 0);
    g.addColorStop(0, 'rgba(255, 252, 232, 0.96)');
    g.addColorStop(0.55, 'rgba(255, 224, 138, 0.76)');
    g.addColorStop(1, 'rgba(255, 200, 100, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(len * 0.5, 0, len * 0.52, 20 - i * 1.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createPainterlyTexturePack(): PainterlyTexturePack {
  const roof = createRoofTileTextures();
  const plasterWall = createPlasterWallTexture();
  const cobbleStone = createCobbleStoneTexture();
  const meadowGrass = createMeadowGrassTexture();
  const woodTimber = createWoodTimberTexture();
  const leafCluster = createLeafClusterTexture();
  const cloudPuff = createCloudPuffTexture();
  const windowPane = createWindowPaneTexture();
  const skyCape = createSkyCapeTexture();
  const lightWing = createLightWingTexture();

  return {
    roofTiles: roof.color,
    roofBump: roof.bump,
    plasterWall,
    cobbleStone,
    meadowGrass,
    woodTimber,
    leafCluster,
    cloudPuff,
    windowPane,
    skyCape,
    lightWing,
    dispose: () => {
      roof.color.dispose();
      roof.bump.dispose();
      plasterWall.dispose();
      cobbleStone.dispose();
      meadowGrass.dispose();
      woodTimber.dispose();
      leafCluster.dispose();
      cloudPuff.dispose();
      windowPane.dispose();
      skyCape.dispose();
      lightWing.dispose();
    },
  };
}
