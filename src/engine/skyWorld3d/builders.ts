import * as THREE from 'three';
import type { SkyWorldTheme } from './terrain';
import type { PainterlyTexturePack } from './textures';

export interface MaterialBank {
  textures: PainterlyTexturePack;
  theme: SkyWorldTheme;
  stone: THREE.MeshStandardMaterial;
  stoneDark: THREE.MeshStandardMaterial;
  timber: THREE.MeshStandardMaterial;
  windowGlow: THREE.MeshStandardMaterial;
  lanternGlow: THREE.MeshStandardMaterial;
  gold: THREE.MeshStandardMaterial;
  creamSail: THREE.MeshStandardMaterial;
  walls: THREE.MeshStandardMaterial[];
  roofs: THREE.MeshStandardMaterial[];
  foliagePrimary: THREE.MeshStandardMaterial[];
  foliageSecondary: THREE.MeshStandardMaterial[];
  bark: THREE.MeshStandardMaterial;
  waterTile: THREE.MeshStandardMaterial;
  awningColors: THREE.MeshStandardMaterial[];
  flowerAccent: THREE.MeshStandardMaterial[];
}

export function createMaterialBank(
  theme: SkyWorldTheme,
  textures: PainterlyTexturePack
): MaterialBank {
  const std = (
    hex: string,
    opts?: {
      map?: THREE.Texture;
      bumpMap?: THREE.Texture;
      bumpScale?: number;
      roughness?: number;
      side?: THREE.Side;
    }
  ) =>
    new THREE.MeshStandardMaterial({
      color: hex,
      map: opts?.map,
      bumpMap: opts?.bumpMap,
      bumpScale: opts?.bumpScale ?? 0.08,
      roughness: opts?.roughness ?? 0.88,
      metalness: 0.02,
      side: opts?.side ?? THREE.FrontSide,
    });

  // Alpha-cutout painterly Studio Ghibli leaf cluster material (zero low-poly spheres!)
  const makeLeafMat = (hex: string) =>
    new THREE.MeshStandardMaterial({
      color: hex,
      map: textures.leafCluster,
      alphaTest: 0.34,
      side: THREE.DoubleSide,
      roughness: 0.86,
      metalness: 0,
      emissive: new THREE.Color(hex),
      emissiveIntensity: theme.isNight ? 0.14 : 0.08,
    });

  return {
    textures,
    theme,
    stone: std(theme.isNight ? '#8286A0' : '#DED6C4', {
      map: textures.plasterWall,
      roughness: 0.92,
    }),
    stoneDark: std(theme.isNight ? '#565A74' : '#9B927F', {
      map: textures.plasterWall,
      roughness: 0.95,
    }),
    timber: std(theme.timberColor, {
      map: textures.woodTimber,
      roughness: 0.86,
    }),
    windowGlow: new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      map: textures.windowPane,
      emissive: new THREE.Color(theme.windowGlow),
      emissiveMap: textures.windowPane,
      emissiveIntensity: theme.windowGlowIntensity * 1.15,
      roughness: 0.3,
    }),
    lanternGlow: new THREE.MeshStandardMaterial({
      color: '#FFF9E0',
      emissive: new THREE.Color(theme.lanternGlow),
      emissiveIntensity: theme.isNight ? 3.2 : 2.1,
      roughness: 0.18,
    }),
    gold: new THREE.MeshStandardMaterial({
      color: '#F6CB6E',
      emissive: new THREE.Color('#E3A23B'),
      emissiveIntensity: 0.55,
      metalness: 0.32,
      roughness: 0.32,
    }),
    creamSail: std('#FAF2E0', { side: THREE.DoubleSide, roughness: 0.92 }),
    walls: theme.wallColors.map((c) =>
      std(c, { map: textures.plasterWall, roughness: 0.91 })
    ),
    roofs: theme.roofColors.map((c) =>
      std(c, {
        map: textures.roofTiles,
        bumpMap: textures.roofBump,
        bumpScale: 0.14,
        roughness: 0.82,
      })
    ),
    foliagePrimary: theme.foliagePrimary.map(makeLeafMat),
    foliageSecondary: theme.foliageSecondary.map(makeLeafMat),
    bark: std(theme.isNight ? '#4A3B44' : '#7A5941', {
      map: textures.woodTimber,
      roughness: 0.94,
    }),
    waterTile: new THREE.MeshStandardMaterial({
      color: theme.waterShallow,
      emissive: new THREE.Color(theme.waterDeep),
      emissiveIntensity: 0.35,
      roughness: 0.12,
      transparent: true,
      opacity: 0.9,
    }),
    awningColors: [
      std('#DC624A', { roughness: 0.9 }),
      std('#4D8FB8', { roughness: 0.9 }),
      std('#E5A944', { roughness: 0.9 }),
      std('#5CA272', { roughness: 0.9 }),
    ],
    flowerAccent: [
      std('#F26D6D', { roughness: 0.8 }),
      std('#FFD166', { roughness: 0.8 }),
      std('#FFA4C8', { roughness: 0.8 }),
      std('#FFF7E0', { roughness: 0.8 }),
    ],
  };
}

function enableShadows(obj: THREE.Object3D, cast = true, receive = true) {
  obj.traverse((c) => {
    if ((c as THREE.Mesh).isMesh) {
      c.castShadow = cast;
      c.receiveShadow = receive;
    }
  });
}

// ---------- 1. Storybook Curved-Eave Half-Timbered Cottage with Flowerboxes ----------

export function buildCottage3D(
  bank: MaterialBank,
  variant: number
): { group: THREE.Group; chimneyTop: THREE.Vector3 } {
  const g = new THREE.Group();
  const isTall = variant % 3 === 0;
  const w = isTall ? 5.6 : 4.9 + (variant % 2) * 0.7;
  const d = isTall ? 5.1 : 4.5;
  const h = isTall ? 5.5 : 3.65;

  const wallMat = bank.walls[variant % bank.walls.length];
  const roofMat = bank.roofs[variant % bank.roofs.length];

  // Deep stone foundation plinth so cottages NEVER float on hillside slopes
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.42, 3.4, d + 0.42), bank.stoneDark);
  plinth.position.y = -1.25;
  g.add(plinth);

  // Main textured stucco plaster walls (with slight upper-story storybook overhang on tall houses!)
  if (isTall) {
    const groundFloor = new THREE.Mesh(new THREE.BoxGeometry(w, 2.85, d), wallMat);
    groundFloor.position.y = 1.82;
    const upperFloor = new THREE.Mesh(new THREE.BoxGeometry(w + 0.36, 2.75, d + 0.32), wallMat);
    upperFloor.position.y = 4.6;
    g.add(groundFloor, upperFloor);
  } else {
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    body.position.y = h * 0.5 + 0.4;
    g.add(body);
  }

  // Warm oak half-timber corner posts, horizontal beams & diagonal storybook braces
  const postGeo = new THREE.BoxGeometry(0.24, h + 0.18, 0.24);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const post = new THREE.Mesh(postGeo, bank.timber);
      post.position.set(sx * (w * 0.5 + 0.04), h * 0.5 + 0.4, sz * (d * 0.5 + 0.04));
      g.add(post);
    }
  }
  const midBeam = new THREE.Mesh(new THREE.BoxGeometry(w + 0.44, 0.24, d + 0.4), bank.timber);
  midBeam.position.y = isTall ? 3.22 : 2.38;
  g.add(midBeam);

  // Bell-Cast Curved Ghibli Shingled Roof (flares gently outward at the eaves!)
  const roofH = isTall ? 3.25 : 2.7;
  const rx = w * 0.5 + 0.85;
  const shape = new THREE.Shape();
  shape.moveTo(-rx, -0.18);
  shape.quadraticCurveTo(-rx * 0.48, roofH * 0.26, 0, roofH);
  shape.quadraticCurveTo(rx * 0.48, roofH * 0.26, rx, -0.18);
  shape.closePath();

  const roofGeo = new THREE.ExtrudeGeometry(shape, {
    depth: d + 1.65,
    bevelEnabled: false,
    curveSegments: 8,
  });
  roofGeo.translate(0, 0, -(d * 0.5 + 0.825));
  // Normalize UVs smoothly so shingled roofTiles wrap evenly!
  const uvAttr = roofGeo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uvAttr.count; i++) {
    uvAttr.setXY(i, uvAttr.getX(i) * 0.28, uvAttr.getY(i) * 0.28);
  }
  const roof = new THREE.Mesh(roofGeo, roofMat);
  roof.position.y = h + 0.36;
  g.add(roof);

  // Timber ridge beam + curved gable bargeboards
  const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, d + 1.9), bank.timber);
  ridge.position.set(0, h + 0.36 + roofH, 0);
  g.add(ridge);

  // Arched wooden front doorway + stone doorstep + pitched timber awning porch
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.05, 0.22), bank.timber);
  door.position.set(0, 1.42, d * 0.5 + 0.04);
  const step = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.28, 0.95), bank.stone);
  step.position.set(0, 0.48, d * 0.5 + 0.45);
  const porchRoof = new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.16, 1.35), roofMat);
  porchRoof.position.set(0, 2.7, d * 0.5 + 0.6);
  porchRoof.rotation.x = 0.26;
  const porchLamp = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), bank.lanternGlow);
  porchLamp.position.set(0.85, 2.38, d * 0.5 + 0.38);
  g.add(door, step, porchRoof, porchLamp);

  // Multi-pane glowing windows with wooden flowerboxes & colored blossoms!
  const addWindow = (x: number, y: number, z: number, ry: number, withFlowers = true) => {
    const wg = new THREE.Group();
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.06, 1.18, 0.15), bank.timber);
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.98), bank.windowGlow);
    pane.position.z = 0.09;
    const sill = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.16, 0.36), bank.timber);
    sill.position.set(0, -0.62, 0.12);
    wg.add(frame, pane, sill);

    if (withFlowers) {
      for (let f = 0; f < 4; f++) {
        const bl = new THREE.Mesh(
          new THREE.SphereGeometry(0.12, 6, 6),
          bank.flowerAccent[(variant + f) % bank.flowerAccent.length]
        );
        bl.position.set(-0.36 + f * 0.24, -0.46, 0.22);
        wg.add(bl);
      }
    }

    wg.position.set(x, y, z);
    wg.rotation.y = ry;
    g.add(wg);
  };

  addWindow(-w * 0.3, 1.82, d * 0.5 + 0.04, 0, true);
  addWindow(w * 0.3, 1.82, d * 0.5 + 0.04, 0, true);
  addWindow(-w * 0.26, 1.82, -d * 0.5 - 0.04, Math.PI, false);
  addWindow(w * 0.26, 1.82, -d * 0.5 - 0.04, Math.PI, false);
  addWindow(w * 0.5 + 0.04, 1.88, 0, Math.PI / 2, true);
  addWindow(-w * 0.5 - 0.04, 1.88, 0, -Math.PI / 2, true);

  if (isTall) {
    addWindow(-w * 0.28, 4.45, d * 0.5 + 0.18, 0, true);
    addWindow(w * 0.28, 4.45, d * 0.5 + 0.18, 0, true);
    addWindow(0, 4.45, -d * 0.5 - 0.18, Math.PI, false);
  }

  // Stone chimney with cap
  const chX = w * 0.28;
  const chZ = -d * 0.18;
  const chY = h + roofH * 0.72;
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.88, 2.3, 0.88), bank.stone);
  chimney.position.set(chX, chY, chZ);
  const cap = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.24, 1.12), bank.stoneDark);
  cap.position.set(chX, chY + 1.18, chZ);
  g.add(chimney, cap);

  enableShadows(g, true, true);
  return { group: g, chimneyTop: new THREE.Vector3(chX, chY + 1.4, chZ) };
}

// ---------- 2. Towering Shingled Spinning 3D Windmill ----------

export function buildWindmill3D(bank: MaterialBank, variant = 0): {
  group: THREE.Group;
  blades: THREE.Group;
} {
  const g = new THREE.Group();
  const roofMat = bank.roofs[variant % bank.roofs.length];
  const wallMat = bank.walls[variant % bank.walls.length];

  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 4.4, 4.0, 14), bank.stoneDark);
  plinth.position.y = -1.2;
  g.add(plinth);

  const lower = new THREE.Mesh(new THREE.CylinderGeometry(3.05, 3.7, 4.4, 14), bank.stone);
  lower.position.y = 2.6;
  g.add(lower);

  const upper = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 3.05, 6.4, 14), wallMat);
  upper.position.y = 7.9;
  g.add(upper);

  // Wooden gallery balcony & posts
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(3.38, 3.38, 0.32, 14), bank.timber);
  ring.position.y = 4.8;
  g.add(ring);

  // Shingled conical roof cap + golden star finial
  const cap = new THREE.Mesh(new THREE.ConeGeometry(2.95, 3.8, 14), roofMat);
  cap.position.y = 12.8;
  g.add(cap);

  const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.45), bank.gold);
  finial.position.y = 14.95;
  g.add(finial);

  const door = new THREE.Mesh(new THREE.BoxGeometry(1.3, 2.35, 0.5), bank.timber);
  door.position.set(0, 1.55, 3.42);
  g.add(door);

  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    const win = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 1.15), bank.windowGlow);
    win.position.set(Math.sin(a) * 2.75, 7.6, Math.cos(a) * 2.75);
    win.rotation.y = a;
    g.add(win);
  }

  // Spinning 4-Sail Rotor Hub
  const blades = new THREE.Group();
  blades.position.set(0, 10.2, 2.7);

  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.95, 12), bank.timber);
  hub.rotation.x = Math.PI / 2;
  blades.add(hub);

  for (let i = 0; i < 4; i++) {
    const arm = new THREE.Group();
    arm.rotation.z = (i * Math.PI) / 2;

    const spar = new THREE.Mesh(new THREE.BoxGeometry(0.22, 6.6, 0.22), bank.timber);
    spar.position.y = 3.3;
    arm.add(spar);

    const sail = new THREE.Mesh(new THREE.BoxGeometry(1.52, 5.2, 0.07), bank.creamSail);
    sail.position.set(0.8, 3.6, 0.05);
    sail.rotation.y = 0.14;
    arm.add(sail);

    for (let r = 0; r < 4; r++) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.1, 0.12), bank.timber);
      rib.position.set(0.8, 1.55 + r * 1.35, 0.06);
      arm.add(rib);
    }
    blades.add(arm);
  }
  g.add(blades);

  enableShadows(g, true, true);
  return { group: g, blades };
}

// ---------- 3. Grand Town Bell Tower & Sky Sanctuary Spire ----------

export function buildBellTower3D(bank: MaterialBank): {
  group: THREE.Group;
  crystal: THREE.Mesh;
} {
  const g = new THREE.Group();
  const roofMat = bank.roofs[0];
  const wallMat = bank.walls[0];

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(5.8, 4.0, 5.8), bank.stoneDark);
  plinth.position.y = -1.2;
  g.add(plinth);

  const shaft = new THREE.Mesh(new THREE.BoxGeometry(4.7, 10.6, 4.7), wallMat);
  shaft.position.y = 5.8;
  g.add(shaft);

  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.75, 11.0, 0.75), bank.stone);
      col.position.set(sx * 2.25, 5.8, sz * 2.25);
      g.add(col);
    }
  }

  // Radiant glowing rose-clock medallions on 4 sides (blooms beautifully!)
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.12, 0.14, 8, 20), bank.gold);
    rim.rotation.y = a;
    rim.position.set(Math.sin(a) * 2.38, 8.6, Math.cos(a) * 2.38);
    const face = new THREE.Mesh(new THREE.CircleGeometry(1.05, 18), bank.lanternGlow);
    face.rotation.y = a;
    face.position.set(Math.sin(a) * 2.42, 8.6, Math.cos(a) * 2.42);
    g.add(rim, face);
  }

  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.58, 3.6, 0.58), bank.stone);
      p.position.set(sx * 1.78, 12.8, sz * 1.78);
      g.add(p);
    }
  }
  const bell = new THREE.Mesh(new THREE.ConeGeometry(0.82, 1.45, 12), bank.gold);
  bell.position.y = 13.0;
  g.add(bell);

  const spire = new THREE.Mesh(new THREE.ConeGeometry(3.35, 6.2, 4), roofMat);
  spire.rotation.y = Math.PI / 4;
  spire.position.y = 17.4;
  g.add(spire);

  const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.88), bank.lanternGlow);
  crystal.position.y = 21.8;
  g.add(crystal);

  const beamMat = new THREE.MeshBasicMaterial({
    color: bank.theme.lanternGlow,
    transparent: true,
    opacity: 0.15,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 1.6, 52, 12, 1, true), beamMat);
  beam.position.y = 44;
  g.add(beam);

  enableShadows(g, true, true);
  beam.castShadow = false;
  return { group: g, crystal };
}

// ---------- 4. Lively Town Market Stall with Striped Awning & Crates ----------

export function buildMarketStall3D(bank: MaterialBank, idx: number): THREE.Group {
  const g = new THREE.Group();
  const awningMat = bank.awningColors[idx % bank.awningColors.length];

  const counter = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.05, 1.5), bank.timber);
  counter.position.y = 0.52;
  g.add(counter);

  // Cute fruit/flower baskets on the stall counter
  for (let b = 0; b < 3; b++) {
    const basket = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 8, 8),
      bank.flowerAccent[(idx + b) % bank.flowerAccent.length]
    );
    basket.scale.set(1.2, 0.72, 1.1);
    basket.position.set(-0.9 + b * 0.9, 1.14, 0.1);
    g.add(basket);
  }

  for (const sx of [-1.45, 1.45]) {
    for (const sz of [-0.62, 0.62]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.75, 0.14), bank.timber);
      post.position.set(sx, 1.38, sz);
      g.add(post);
    }
  }

  for (let s = 0; s < 5; s++) {
    const strip = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.1, 2.2),
      s % 2 === 0 ? awningMat : bank.creamSail
    );
    strip.position.set(-1.36 + s * 0.68, 2.78, 0.08);
    strip.rotation.x = 0.24;
    g.add(strip);
  }

  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 8), bank.lanternGlow);
  lamp.position.set(0, 2.38, 0.75);
  g.add(lamp);

  enableShadows(g, true, true);
  return g;
}

// ---------- 5. Octagonal Carved Stone Plaza Fountain ----------

export function buildFountain3D(bank: MaterialBank): {
  group: THREE.Group;
  spray: THREE.Group;
} {
  const g = new THREE.Group();

  const rim = new THREE.Mesh(new THREE.CylinderGeometry(3.5, 3.85, 0.98, 8), bank.stone);
  rim.position.y = 0.46;
  g.add(rim);

  const water = new THREE.Mesh(new THREE.CylinderGeometry(3.05, 3.05, 0.16, 8), bank.waterTile);
  water.position.y = 0.92;
  g.add(water);

  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.88, 2.6, 8), bank.stone);
  pillar.position.y = 1.65;
  g.add(pillar);

  const topBowl = new THREE.Mesh(new THREE.CylinderGeometry(1.62, 0.68, 0.56, 8), bank.stone);
  topBowl.position.y = 2.7;
  g.add(topBowl);

  const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.48), bank.lanternGlow);
  finial.position.y = 3.65;
  g.add(finial);

  const spray = new THREE.Group();
  const dropMat = new THREE.MeshBasicMaterial({
    color: '#E6FAFF',
    transparent: true,
    opacity: 0.86,
  });
  for (let i = 0; i < 12; i++) {
    const d = new THREE.Mesh(new THREE.SphereGeometry(0.13, 6, 6), dropMat);
    const a = (i / 12) * Math.PI * 2;
    d.position.set(Math.cos(a) * 0.96, 2.65 + (i % 3) * 0.35, Math.sin(a) * 0.96);
    spray.add(d);
  }
  g.add(spray);

  enableShadows(g, true, true);
  return { group: g, spray };
}

// ---------- 6. Real Walkable 3D Stone Arch Bridge ----------

export function buildStoneArchBridge3D(
  bank: MaterialBank,
  length = 18.5,
  width = 5.8,
  archHeight = 1.55
): THREE.Group {
  const g = new THREE.Group();
  const segs = 12;
  const segLen = length / segs;

  for (let i = 0; i < segs; i++) {
    const z0 = -length * 0.5 + (i + 0.5) * segLen;
    const t = z0 / (length * 0.5);
    const arch = Math.max(0, 1 - t * t) * archHeight;
    const slope = (-2 * t * archHeight) / (length * 0.5);

    const deck = new THREE.Mesh(new THREE.BoxGeometry(width, 0.72, segLen + 0.16), bank.stone);
    deck.position.set(0, arch - 0.36, z0);
    deck.rotation.x = -Math.atan(slope);
    g.add(deck);

    for (const sx of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.88, segLen + 0.12), bank.stoneDark);
      rail.position.set(sx * (width * 0.5 - 0.22), arch + 0.38, z0);
      rail.rotation.x = -Math.atan(slope);
      g.add(rail);
    }
  }

  for (const pz of [-length * 0.34, length * 0.34]) {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(width + 0.4, 5.2, 1.8), bank.stoneDark);
    pier.position.set(0, -1.8, pz);
    g.add(pier);
  }

  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const lx = sx * (width * 0.5 - 0.22);
      const lz = sz * (length * 0.46);
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.48, 1.85, 0.48), bank.stone);
      post.position.set(lx, 1.0, lz);
      const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.32), bank.lanternGlow);
      orb.position.set(lx, 2.15, lz);
      g.add(post, orb);
    }
  }

  enableShadows(g, true, true);
  return g;
}

// ---------- 7. Walk-Through Grand Town Entrance Arch Gate ----------

export function buildTownArchGate3D(bank: MaterialBank): {
  group: THREE.Group;
  banners: THREE.Mesh[];
} {
  const g = new THREE.Group();
  const banners: THREE.Mesh[] = [];

  for (const sx of [-3.6, 3.6]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.45, 7.2, 1.45), bank.stone);
    pillar.position.set(sx, 2.4, 0);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.5, 1.85), bank.stoneDark);
    cap.position.set(sx, 6.1, 0);
    g.add(pillar, cap);
  }

  const lintel = new THREE.Mesh(new THREE.BoxGeometry(9.4, 1.05, 1.7), bank.timber);
  lintel.position.set(0, 6.35, 0);
  g.add(lintel);

  const gateRoof = new THREE.Mesh(new THREE.ConeGeometry(6.0, 2.3, 4), bank.roofs[0]);
  gateRoof.rotation.y = Math.PI / 4;
  gateRoof.scale.set(1.15, 1, 0.38);
  gateRoof.position.set(0, 7.9, 0);
  g.add(gateRoof);

  for (const sx of [-2.4, 2.4]) {
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 8), bank.lanternGlow);
    lamp.position.set(sx, 5.45, 0);
    g.add(lamp);
  }
  for (const sx of [-3.6, 3.6]) {
    const b = new THREE.Mesh(new THREE.PlaneGeometry(0.88, 2.7), bank.awningColors[0]);
    b.position.set(sx, 4.1, 0.8);
    banners.push(b);
    g.add(b);
  }

  enableShadows(g, true, true);
  return { group: g, banners };
}

// ---------- 8. Coastal Harbor Lighthouse & Sailboats ----------

export function buildLighthouse3D(bank: MaterialBank): {
  group: THREE.Group;
  beacon: THREE.Group;
} {
  const g = new THREE.Group();
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 4.2, 4.0, 14), bank.stoneDark);
  plinth.position.y = -1.2;
  g.add(plinth);

  for (let i = 0; i < 5; i++) {
    const rBot = 3.1 - i * 0.28;
    const rTop = 3.1 - (i + 1) * 0.28;
    const seg = new THREE.Mesh(
      new THREE.CylinderGeometry(rTop, rBot, 3.2, 14),
      i % 2 === 0 ? bank.walls[0] : bank.roofs[0]
    );
    seg.position.y = 2.2 + i * 3.15;
    g.add(seg);
  }

  const gallery = new THREE.Mesh(new THREE.CylinderGeometry(2.38, 2.1, 0.45, 14), bank.timber);
  gallery.position.y = 17.9;
  g.add(gallery);

  const lampRoom = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 2.4, 12), bank.lanternGlow);
  lampRoom.position.y = 19.3;
  g.add(lampRoom);

  const dome = new THREE.Mesh(new THREE.ConeGeometry(2.15, 2.45, 12), bank.roofs[0]);
  dome.position.y = 21.65;
  g.add(dome);

  const beacon = new THREE.Group();
  beacon.position.y = 19.3;
  const coneMat = new THREE.MeshBasicMaterial({
    color: '#FFEAA8',
    transparent: true,
    opacity: 0.16,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  for (const dir of [-1, 1]) {
    const beam = new THREE.Mesh(new THREE.ConeGeometry(5.6, 40, 12, 1, true), coneMat);
    beam.rotation.z = (dir * Math.PI) / 2;
    beam.position.x = dir * 20;
    beacon.add(beam);
  }
  g.add(beacon);

  enableShadows(g, true, true);
  beacon.traverse((c) => (c.castShadow = false));
  return { group: g, beacon };
}

export function buildSailboat3D(bank: MaterialBank, idx: number): THREE.Group {
  const g = new THREE.Group();
  const hull = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.72, 4.4), bank.timber);
  hull.position.y = 0.22;
  g.add(hull);

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 4.6, 6), bank.timber);
  mast.position.set(0, 2.45, 0.15);
  g.add(mast);

  const sailGeo = new THREE.BufferGeometry();
  sailGeo.setAttribute(
    'position',
    new THREE.BufferAttribute(new Float32Array([0, 4.5, 0.18, 0, 1.1, 0.18, 0.25, 1.3, 2.2]), 3)
  );
  sailGeo.computeVertexNormals();
  const sail = new THREE.Mesh(sailGeo, idx % 2 === 0 ? bank.creamSail : bank.awningColors[idx % 4]);
  g.add(sail);

  enableShadows(g, true, true);
  return g;
}

// ---------- 9. Lush Studio Ghibli Painterly Alpha-Leaf Canopy 3D Tree! ----------

export function buildTree3D(
  bank: MaterialBank,
  variant: number,
  useSecondary = false
): THREE.Group {
  const g = new THREE.Group();
  const scale = 0.88 + ((variant * 37) % 100) * 0.0052;
  const hTrunk = 3.0 * scale;

  // Slightly bent organic main trunk + 3 wooden limbs
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22 * scale, 0.46 * scale, hTrunk + 1.1, 8),
    bank.bark
  );
  trunk.position.y = hTrunk * 0.5 - 0.35;
  trunk.rotation.z = ((variant % 5) - 2) * 0.04;
  g.add(trunk);

  for (let b = 0; b < 3; b++) {
    const ba = (b / 3) * Math.PI * 2 + variant * 0.7;
    const limb = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09 * scale, 0.18 * scale, 1.8 * scale, 6),
      bank.bark
    );
    limb.position.set(Math.cos(ba) * 0.55 * scale, hTrunk * 0.88, Math.sin(ba) * 0.55 * scale);
    limb.rotation.set(Math.sin(ba) * 0.65, 0, -Math.cos(ba) * 0.65);
    g.add(limb);
  }

  // 20 overlapping angled painterly leaf-cluster cards forming a fluffy Ghibli foliage dome!
  const mats = useSecondary ? bank.foliageSecondary : bank.foliagePrimary;
  const cardGeo = new THREE.PlaneGeometry(2.85 * scale, 2.85 * scale);
  const clusterSpots: Array<[number, number, number, number]> = [
    [0, hTrunk + 2.35 * scale, 0, 1.05],
    [0, hTrunk + 1.45 * scale, 0, 1.15],
    [1.35 * scale, hTrunk + 1.15 * scale, 0.45 * scale, 0.96],
    [-1.32 * scale, hTrunk + 1.2 * scale, 0.55 * scale, 0.96],
    [0.5 * scale, hTrunk + 1.25 * scale, -1.3 * scale, 0.95],
    [-0.55 * scale, hTrunk + 1.3 * scale, 1.28 * scale, 0.95],
    [1.15 * scale, hTrunk + 1.85 * scale, -0.85 * scale, 0.88],
    [-1.12 * scale, hTrunk + 1.9 * scale, -0.75 * scale, 0.88],
    [0.82 * scale, hTrunk + 2.05 * scale, 0.92 * scale, 0.86],
    [-0.75 * scale, hTrunk + 2.0 * scale, 0.85 * scale, 0.86],
  ];

  clusterSpots.forEach(([x, y, z, s], i) => {
    const mat = mats[(variant + i) % mats.length];
    // Crossed pair of tilted cards at each cluster point for full 360° lush volume!
    for (let k = 0; k < 2; k++) {
      const card = new THREE.Mesh(cardGeo, mat);
      card.position.set(x, y, z);
      card.rotation.set(
        ((i % 3) - 1) * 0.32,
        variant * 0.6 + i * 0.95 + k * (Math.PI * 0.5),
        ((k % 2) - 0.5) * 0.28
      );
      card.scale.setScalar(s);
      card.castShadow = true;
      card.receiveShadow = true;
      g.add(card);
    }
  });

  enableShadows(g, true, true);
  return g;
}

export function buildStreetLantern3D(bank: MaterialBank): THREE.Group {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 0.72, 8), bank.stoneDark);
  base.position.y = 0.25;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 3.65, 8), bank.timber);
  pole.position.y = 2.1;
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.12, 0.12), bank.timber);
  arm.position.set(0.38, 3.74, 0);
  const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.3), bank.lanternGlow);
  orb.position.set(0.78, 3.35, 0);
  g.add(base, pole, arm, orb);
  enableShadows(g, true, true);
  return g;
}

// ---------- 10. Floating 3D Sky-Islands ----------

export function buildFloatingSkyIsland3D(
  bank: MaterialBank,
  radius: number,
  seed: number
): THREE.Group {
  const g = new THREE.Group();

  const top = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius * 0.94, 1.4, 18),
    new THREE.MeshStandardMaterial({
      color: bank.theme.grassTip,
      map: bank.textures.meadowGrass,
      roughness: 0.92,
    })
  );
  top.position.y = -0.5;
  g.add(top);

  const under = new THREE.Mesh(new THREE.ConeGeometry(radius * 0.95, radius * 1.15, 14), bank.stoneDark);
  under.rotation.x = Math.PI;
  under.position.y = -1.1 - radius * 0.56;
  g.add(under);

  for (const sx of [-2.4, 2.4]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.88, 4.6, 0.88), bank.stone);
    p.position.set(sx, 2.3, 0);
    g.add(p);
  }
  const topBar = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.72, 1.08), bank.stone);
  topBar.position.set(0, 4.85, 0);
  g.add(topBar);

  const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.72), bank.lanternGlow);
  orb.position.set(0, 2.6, 0);
  g.add(orb);

  const treeOffsets: Array<[number, number]> = [
    [-radius * 0.45, -radius * 0.25],
    [radius * 0.48, -radius * 0.2],
    [0.4, -radius * 0.52],
  ];
  treeOffsets.forEach(([tx, tz], i) => {
    const tree = buildTree3D(bank, seed + i * 7, i % 2 === 1);
    tree.scale.setScalar(0.82);
    tree.position.set(tx, 0.2, tz);
    g.add(tree);
  });

  enableShadows(g, true, true);
  return g;
}

// ---------- 11. Dreamy Soft Painterly Cloud Cluster (Sprite Puffs — Zero Faceted Rocks!) ----------

export function buildCloud3D(bank: MaterialBank, scale = 1): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.SpriteMaterial({
    map: bank.textures.cloudPuff,
    color: new THREE.Color(bank.theme.cloudColor),
    transparent: true,
    opacity: bank.theme.isNight ? 0.45 : 0.84,
    depthWrite: false,
  });

  const offsets: Array<[number, number, number, number]> = [
    [0, 0, 0, 14],
    [6.5, -0.8, 0.8, 10.5],
    [-6.2, -0.6, -0.6, 11.0],
    [2.5, 2.0, -0.8, 9.5],
  ];
  offsets.forEach(([x, y, z, s]) => {
    const sp = new THREE.Sprite(mat);
    sp.position.set(x, y, z);
    sp.scale.set(s * 1.45, s * 0.88, 1);
    g.add(sp);
  });
  g.scale.setScalar(scale);
  return g;
}

// ---------- 12. Volumetric Sunbeam God-Rays Slanting Across Town Square ----------

export function buildGodRays3D(theme: SkyWorldTheme): THREE.Group {
  const g = new THREE.Group();
  if (theme.isNight) return g;

  const mat = new THREE.MeshBasicMaterial({
    color: theme.sunColor,
    transparent: true,
    opacity: 0.026,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const positions: Array<[number, number, number]> = [
    [-12, 24, -44],
    [8, 26, -54],
    [26, 28, -42],
    [-24, 26, -60],
  ];
  positions.forEach(([x, y, z], i) => {
    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(2.6 + i * 0.4, 8.5 + i * 0.6, 62, 12, 1, true),
      mat
    );
    shaft.position.set(x, y, z);
    shaft.rotation.set(0.28, 0, -0.36);
    g.add(shaft);
  });
  return g;
}

// ---------- 13. Graceful Smooth-Shaded 3D Sky-Child with Star-Trimmed Cape & Feathered Wings! ----------

export interface SkyChildRig {
  root: THREE.Group;
  cape: THREE.Mesh;
  scarfL: THREE.Mesh;
  scarfR: THREE.Mesh;
  leftWing: THREE.Mesh;
  rightWing: THREE.Mesh;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  starHalo: THREE.Mesh;
}

export function buildSkyChild3D(bank: MaterialBank): SkyChildRig {
  const root = new THREE.Group();

  const robeMat = new THREE.MeshStandardMaterial({
    color: '#FAF0DC',
    roughness: 0.85,
  });
  const capeMat = new THREE.MeshStandardMaterial({
    map: bank.textures.skyCape,
    emissive: new THREE.Color('#E3A842'),
    emissiveIntensity: 0.24,
    roughness: 0.78,
    side: THREE.DoubleSide,
  });
  const darkSkin = new THREE.MeshStandardMaterial({
    color: '#2F272E',
    roughness: 0.85,
  });

  // Legs
  const legGeo = new THREE.CapsuleGeometry(0.10, 0.38, 6, 10);
  const leftLeg = new THREE.Mesh(legGeo, darkSkin);
  leftLeg.position.set(-0.14, 0.34, 0);
  const rightLeg = new THREE.Mesh(legGeo, darkSkin);
  rightLeg.position.set(0.14, 0.34, 0);
  root.add(leftLeg, rightLeg);

  // Tunic body
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.42, 0.98, 16), robeMat);
  body.position.y = 0.92;
  root.add(body);

  // Smooth rounded Sky-Child head + teardrop hood (no sharp spiky pyramid!)
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 14), darkSkin);
  head.position.set(0, 1.54, -0.05);
  root.add(head);

  const hoodSphere = new THREE.Mesh(new THREE.SphereGeometry(0.32, 18, 16), robeMat);
  hoodSphere.scale.set(1.04, 1.08, 1.12);
  hoodSphere.position.set(0, 1.58, 0.03);
  root.add(hoodSphere);

  const hoodTip = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.42, 16), robeMat);
  hoodTip.position.set(0, 1.84, 0.14);
  hoodTip.rotation.x = 0.52;
  root.add(hoodTip);

  // Soft golden collar + twin flowing scarf ribbons!
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.085, 10, 18), capeMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 1.38, 0.01);
  root.add(collar);

  const scarfGeo = new THREE.BoxGeometry(0.11, 0.72, 0.04);
  scarfGeo.translate(0, -0.36, 0);
  const scarfL = new THREE.Mesh(scarfGeo, robeMat);
  scarfL.position.set(-0.11, 1.38, 0.24);
  scarfL.rotation.x = 0.35;
  const scarfR = new THREE.Mesh(scarfGeo, robeMat);
  scarfR.position.set(0.11, 1.38, 0.24);
  scarfR.rotation.x = 0.45;
  root.add(scarfL, scarfR);

  // Radiant star clasp glowing on cape back
  const starHalo = new THREE.Mesh(new THREE.OctahedronGeometry(0.14), bank.lanternGlow);
  starHalo.position.set(0, 1.24, 0.34);
  root.add(starHalo);

  // Bell-flared pleated Star-Trimmed Cape (LatheGeometry with smooth curve!)
  const capePts = [
    new THREE.Vector2(0.22, 0),
    new THREE.Vector2(0.34, -0.25),
    new THREE.Vector2(0.50, -0.62),
    new THREE.Vector2(0.68, -1.02),
  ];
  const capeGeo = new THREE.LatheGeometry(capePts, 20);
  const cape = new THREE.Mesh(capeGeo, capeMat);
  cape.position.set(0, 1.44, 0.04);
  cape.rotation.x = 0.22;
  root.add(cape);

  // Radiant Feathered Translucent Starlight Wings!
  const wingMat = new THREE.MeshBasicMaterial({
    map: bank.textures.lightWing,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const wingGeo = new THREE.PlaneGeometry(2.35, 1.65);
  wingGeo.translate(1.1, 0, 0);

  const rightWing = new THREE.Mesh(wingGeo, wingMat);
  rightWing.position.set(0.15, 1.28, 0.22);
  rightWing.scale.setScalar(0.001);

  const leftWing = new THREE.Mesh(wingGeo, wingMat);
  leftWing.position.set(-0.15, 1.28, 0.22);
  leftWing.scale.set(-0.001, 0.001, 0.001);

  root.add(rightWing, leftWing);

  enableShadows(root, true, true);
  leftWing.castShadow = false;
  rightWing.castShadow = false;
  return { root, cape, scarfL, scarfR, leftWing, rightWing, leftLeg, rightLeg, starHalo };
}

// ---------- 14. Animated Soaring 3D White Sky-Bird ----------

export interface SkyBirdRig {
  root: THREE.Group;
  leftWing: THREE.Mesh;
  rightWing: THREE.Mesh;
  orbitCenter: THREE.Vector3;
  orbitRadius: number;
  orbitSpeed: number;
  phase: number;
  baseY: number;
}

export function buildSkyBird3D(
  center: THREE.Vector3,
  radius: number,
  speed: number,
  phase: number
): SkyBirdRig {
  const root = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: '#FFFDF7', side: THREE.DoubleSide });

  const body = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.72, 6), mat);
  body.rotation.x = Math.PI / 2;
  root.add(body);

  const wGeo = new THREE.PlaneGeometry(0.92, 0.30);
  wGeo.translate(0.46, 0, 0);
  const rightWing = new THREE.Mesh(wGeo, mat);
  const leftWing = new THREE.Mesh(wGeo, mat);
  leftWing.scale.x = -1;
  root.add(rightWing, leftWing);

  return {
    root,
    leftWing,
    rightWing,
    orbitCenter: center,
    orbitRadius: radius,
    orbitSpeed: speed,
    phase,
    baseY: center.y,
  };
}
