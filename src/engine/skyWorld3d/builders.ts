import * as THREE from 'three';
import type { SkyWorldTheme } from './terrain';

export interface MaterialBank {
  gradientMap: THREE.DataTexture;
  theme: SkyWorldTheme;
  stone: THREE.MeshToonMaterial;
  stoneDark: THREE.MeshToonMaterial;
  timber: THREE.MeshToonMaterial;
  windowGlow: THREE.MeshStandardMaterial;
  lanternGlow: THREE.MeshStandardMaterial;
  gold: THREE.MeshStandardMaterial;
  creamSail: THREE.MeshToonMaterial;
  walls: THREE.MeshToonMaterial[];
  roofs: THREE.MeshToonMaterial[];
  foliagePrimary: THREE.MeshToonMaterial[];
  foliageSecondary: THREE.MeshToonMaterial[];
  bark: THREE.MeshToonMaterial;
  waterTile: THREE.MeshStandardMaterial;
  awningColors: THREE.MeshToonMaterial[];
}

export function createMaterialBank(
  theme: SkyWorldTheme,
  gradientMap: THREE.DataTexture
): MaterialBank {
  const toon = (hex: string, side: THREE.Side = THREE.FrontSide) =>
    new THREE.MeshToonMaterial({ color: hex, gradientMap, side });

  return {
    gradientMap,
    theme,
    stone: toon(theme.isNight ? '#6E728A' : '#C7BFA9'),
    stoneDark: toon(theme.isNight ? '#4B4F66' : '#8C8472'),
    timber: toon(theme.timberColor),
    windowGlow: new THREE.MeshStandardMaterial({
      color: theme.windowGlow,
      emissive: new THREE.Color(theme.windowGlow),
      emissiveIntensity: theme.windowGlowIntensity,
      roughness: 0.25,
    }),
    lanternGlow: new THREE.MeshStandardMaterial({
      color: '#FFF6D6',
      emissive: new THREE.Color(theme.lanternGlow),
      emissiveIntensity: theme.isNight ? 2.8 : 1.7,
      roughness: 0.2,
    }),
    gold: new THREE.MeshStandardMaterial({
      color: '#F5C869',
      emissive: new THREE.Color('#D99B38'),
      emissiveIntensity: 0.35,
      metalness: 0.35,
      roughness: 0.35,
    }),
    creamSail: toon('#FAF3E3', THREE.DoubleSide),
    walls: theme.wallColors.map((c) => toon(c)),
    roofs: theme.roofColors.map((c) => toon(c)),
    foliagePrimary: theme.foliagePrimary.map((c) => toon(c)),
    foliageSecondary: theme.foliageSecondary.map((c) => toon(c)),
    bark: toon(theme.isNight ? '#3D303A' : '#6A4D38'),
    waterTile: new THREE.MeshStandardMaterial({
      color: theme.waterShallow,
      emissive: new THREE.Color(theme.waterDeep),
      emissiveIntensity: 0.28,
      roughness: 0.15,
      transparent: true,
      opacity: 0.88,
    }),
    awningColors: [toon('#D95D48'), toon('#4E8FB5'), toon('#E3A842'), toon('#5DA072')],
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

// ---------- 1. True 3D Half-Timbered Townhouse / Cottage ----------

export function buildCottage3D(
  bank: MaterialBank,
  variant: number
): { group: THREE.Group; chimneyTop: THREE.Vector3 } {
  const g = new THREE.Group();
  const isTall = variant % 3 === 0;
  const w = isTall ? 5.6 : 4.8 + (variant % 2) * 0.8;
  const d = isTall ? 5.0 : 4.4;
  const h = isTall ? 5.4 : 3.6;

  const wallMat = bank.walls[variant % bank.walls.length];
  const roofMat = bank.roofs[variant % bank.roofs.length];

  // Deep stone foundation plinth so cottages NEVER float on hillside slopes
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.36, 3.4, d + 0.36), bank.stoneDark);
  plinth.position.y = -1.25;
  g.add(plinth);

  // Main plaster house body
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
  body.position.y = h * 0.5 + 0.4;
  g.add(body);

  // Exposed half-timber corner posts & mid-beam
  const postGeo = new THREE.BoxGeometry(0.26, h + 0.15, 0.26);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const post = new THREE.Mesh(postGeo, bank.timber);
      post.position.set(sx * (w * 0.5 + 0.02), h * 0.5 + 0.4, sz * (d * 0.5 + 0.02));
      g.add(post);
    }
  }
  const midBeam = new THREE.Mesh(new THREE.BoxGeometry(w + 0.16, 0.22, d + 0.16), bank.timber);
  midBeam.position.y = isTall ? 3.15 : 2.35;
  g.add(midBeam);

  // True 3D Pitched Gable Roof (extruded triangular prism with overhanging eaves!)
  const roofH = isTall ? 3.1 : 2.55;
  const roofOverX = 0.65;
  const roofOverZ = 0.72;
  const shape = new THREE.Shape();
  shape.moveTo(-(w * 0.5 + roofOverX), 0);
  shape.lineTo(w * 0.5 + roofOverX, 0);
  shape.lineTo(0, roofH);
  shape.closePath();

  const roofGeo = new THREE.ExtrudeGeometry(shape, {
    depth: d + roofOverZ * 2,
    bevelEnabled: false,
  });
  roofGeo.translate(0, 0, -(d * 0.5 + roofOverZ));
  const roof = new THREE.Mesh(roofGeo, roofMat);
  roof.position.y = h + 0.32;
  g.add(roof);

  // Timber ridge beam along roof peak
  const ridge = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.28, d + roofOverZ * 2 + 0.25),
    bank.timber
  );
  ridge.position.set(0, h + 0.32 + roofH, 0);
  g.add(ridge);

  // Wooden front doorway + warm porch overhang
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.05, 0.22), bank.timber);
  door.position.set(0, 1.42, d * 0.5 + 0.04);
  g.add(door);

  const porchRoof = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.18, 1.25), roofMat);
  porchRoof.position.set(0, 2.68, d * 0.5 + 0.55);
  porchRoof.rotation.x = 0.22;
  g.add(porchRoof);

  // Warm glowing framed windows on front, back, and sides!
  const addWindow = (x: number, y: number, z: number, ry: number) => {
    const wg = new THREE.Group();
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.02, 1.15, 0.14), bank.timber);
    const pane = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.88, 0.17), bank.windowGlow);
    const sill = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.14, 0.28), bank.timber);
    sill.position.y = -0.58;
    wg.add(frame, pane, sill);
    wg.position.set(x, y, z);
    wg.rotation.y = ry;
    g.add(wg);
  };

  addWindow(-w * 0.29, 1.78, d * 0.5 + 0.04, 0);
  addWindow(w * 0.29, 1.78, d * 0.5 + 0.04, 0);
  addWindow(-w * 0.26, 1.78, -d * 0.5 - 0.04, Math.PI);
  addWindow(w * 0.26, 1.78, -d * 0.5 - 0.04, Math.PI);
  addWindow(w * 0.5 + 0.04, 1.85, 0, Math.PI / 2);
  addWindow(-w * 0.5 - 0.04, 1.85, 0, -Math.PI / 2);

  if (isTall) {
    addWindow(-w * 0.27, 4.15, d * 0.5 + 0.04, 0);
    addWindow(w * 0.27, 4.15, d * 0.5 + 0.04, 0);
    addWindow(0, 4.15, -d * 0.5 - 0.04, Math.PI);
  }

  // Cozy Stone Chimney on roof slope
  const chX = w * 0.26;
  const chZ = -d * 0.18;
  const chY = h + roofH * 0.72;
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.85, 2.2, 0.85), bank.stone);
  chimney.position.set(chX, chY, chZ);
  const cap = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.22, 1.06), bank.stoneDark);
  cap.position.set(chX, chY + 1.12, chZ);
  g.add(chimney, cap);

  enableShadows(g, true, true);
  return { group: g, chimneyTop: new THREE.Vector3(chX, chY + 1.35, chZ) };
}

// ---------- 2. Towering Spinning 3D Windmill ----------

export function buildWindmill3D(bank: MaterialBank, variant = 0): {
  group: THREE.Group;
  blades: THREE.Group;
} {
  const g = new THREE.Group();
  const roofMat = bank.roofs[variant % bank.roofs.length];
  const wallMat = bank.walls[variant % bank.walls.length];

  // Deep stone base plinth
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(3.7, 4.3, 4.0, 12), bank.stoneDark);
  plinth.position.y = -1.2;
  g.add(plinth);

  // Lower stone skirt
  const lower = new THREE.Mesh(new THREE.CylinderGeometry(3.0, 3.65, 4.2, 12), bank.stone);
  lower.position.y = 2.6;
  g.add(lower);

  // Upper plastered tower shaft
  const upper = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 3.0, 6.2, 12), wallMat);
  upper.position.y = 7.8;
  g.add(upper);

  // Timber balcony ring
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(3.25, 3.25, 0.35, 12), bank.timber);
  ring.position.y = 4.75;
  g.add(ring);

  // Conical tiled cap + golden finial
  const cap = new THREE.Mesh(new THREE.ConeGeometry(2.85, 3.6, 12), roofMat);
  cap.position.y = 12.6;
  g.add(cap);

  const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.42), bank.gold);
  finial.position.y = 14.65;
  g.add(finial);

  // Glowing tower windows & doorway
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.3, 2.3, 0.5), bank.timber);
  door.position.set(0, 1.55, 3.4);
  g.add(door);

  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.82, 1.15, 0.22), bank.windowGlow);
    win.position.set(Math.sin(a) * 2.68, 7.6, Math.cos(a) * 2.68);
    win.rotation.y = a;
    g.add(win);
  }

  // Spinning 4-Sail Rotor Hub!
  const blades = new THREE.Group();
  blades.position.set(0, 10.1, 2.65);

  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.9, 10), bank.timber);
  hub.rotation.x = Math.PI / 2;
  blades.add(hub);

  for (let i = 0; i < 4; i++) {
    const arm = new THREE.Group();
    arm.rotation.z = (i * Math.PI) / 2;

    const spar = new THREE.Mesh(new THREE.BoxGeometry(0.22, 6.4, 0.22), bank.timber);
    spar.position.y = 3.2;
    arm.add(spar);

    const sail = new THREE.Mesh(new THREE.BoxGeometry(1.45, 5.1, 0.08), bank.creamSail);
    sail.position.set(0.76, 3.55, 0.05);
    sail.rotation.y = 0.14;
    arm.add(sail);

    // Cross lattice ribs on sail
    for (let r = 0; r < 4; r++) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.1, 0.12), bank.timber);
      rib.position.set(0.76, 1.5 + r * 1.35, 0.06);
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

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(5.6, 4.0, 5.6), bank.stoneDark);
  plinth.position.y = -1.2;
  g.add(plinth);

  const shaft = new THREE.Mesh(new THREE.BoxGeometry(4.6, 10.5, 4.6), wallMat);
  shaft.position.y = 5.8;
  g.add(shaft);

  // Corner stone buttresses
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.7, 10.8, 0.7), bank.stone);
      col.position.set(sx * 2.2, 5.8, sz * 2.2);
      g.add(col);
    }
  }

  // Glowing clock / rose medallions on 4 sides
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const face = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 0.2, 16), bank.windowGlow);
    face.rotation.x = Math.PI / 2;
    face.rotation.z = a;
    face.position.set(Math.sin(a) * 2.32, 8.6, Math.cos(a) * 2.32);
    g.add(face);
  }

  // Open belfry pillars + hanging golden bell
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.55, 3.4, 0.55), bank.stone);
      p.position.set(sx * 1.75, 12.7, sz * 1.75);
      g.add(p);
    }
  }
  const bell = new THREE.Mesh(new THREE.ConeGeometry(0.78, 1.35, 10), bank.gold);
  bell.position.y = 12.9;
  g.add(bell);

  // Tall graceful spire
  const spire = new THREE.Mesh(new THREE.ConeGeometry(3.2, 5.8, 4), roofMat);
  spire.rotation.y = Math.PI / 4;
  spire.position.y = 17.2;
  g.add(spire);

  // Floating rotating golden starlight crystal above spire!
  const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.82), bank.lanternGlow);
  crystal.position.y = 21.3;
  g.add(crystal);

  // Subtle translucent Sky-style vertical starlight beam rising into the clouds
  const beamMat = new THREE.MeshBasicMaterial({
    color: bank.theme.lanternGlow,
    transparent: true,
    opacity: 0.16,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 1.4, 46, 12, 1, true), beamMat);
  beam.position.y = 42;
  g.add(beam);

  enableShadows(g, true, true);
  beam.castShadow = false;
  return { group: g, crystal };
}

// ---------- 4. Lively Town Market Stall with Striped Awning ----------

export function buildMarketStall3D(bank: MaterialBank, idx: number): THREE.Group {
  const g = new THREE.Group();
  const awningMat = bank.awningColors[idx % bank.awningColors.length];

  const counter = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.05, 1.5), bank.timber);
  counter.position.y = 0.52;
  g.add(counter);

  for (const sx of [-1.45, 1.45]) {
    for (const sz of [-0.62, 0.62]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.7, 0.14), bank.timber);
      post.position.set(sx, 1.35, sz);
      g.add(post);
    }
  }

  // Striped colorful cloth awning
  for (let s = 0; s < 5; s++) {
    const strip = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.1, 2.15),
      s % 2 === 0 ? awningMat : bank.creamSail
    );
    strip.position.set(-1.36 + s * 0.68, 2.75, 0.08);
    strip.rotation.x = 0.24;
    g.add(strip);
  }

  // Hanging stall lantern
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), bank.lanternGlow);
  lamp.position.set(0, 2.38, 0.72);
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

  const rim = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.7, 0.95, 8), bank.stone);
  rim.position.y = 0.45;
  g.add(rim);

  const water = new THREE.Mesh(new THREE.CylinderGeometry(2.95, 2.95, 0.15, 8), bank.waterTile);
  water.position.y = 0.88;
  g.add(water);

  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.85, 2.5, 8), bank.stone);
  pillar.position.y = 1.6;
  g.add(pillar);

  const topBowl = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 0.65, 0.55, 8), bank.stone);
  topBowl.position.y = 2.65;
  g.add(topBowl);

  const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.45), bank.gold);
  finial.position.y = 3.55;
  g.add(finial);

  const spray = new THREE.Group();
  const dropMat = new THREE.MeshBasicMaterial({
    color: '#DDF7FF',
    transparent: true,
    opacity: 0.82,
  });
  for (let i = 0; i < 10; i++) {
    const d = new THREE.Mesh(new THREE.SphereGeometry(0.14, 6, 6), dropMat);
    const a = (i / 10) * Math.PI * 2;
    d.position.set(Math.cos(a) * 0.9, 2.6 + (i % 3) * 0.35, Math.sin(a) * 0.9);
    spray.add(d);
  }
  g.add(spray);

  enableShadows(g, true, true);
  return { group: g, spray };
}

// ---------- 6. Real Walkable 3D Stone Arch Bridge ----------

export function buildStoneArchBridge3D(
  bank: MaterialBank,
  length = 17.5,
  width = 5.4,
  archHeight = 2.15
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

    // Side stone parapets
    for (const sx of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.85, segLen + 0.12), bank.stoneDark);
      rail.position.set(sx * (width * 0.5 - 0.2), arch + 0.38, z0);
      rail.rotation.x = -Math.atan(slope);
      g.add(rail);
    }
  }

  // Bridge piers descending into riverbed
  for (const pz of [-length * 0.34, length * 0.34]) {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(width + 0.4, 5.2, 1.8), bank.stoneDark);
    pier.position.set(0, -1.8, pz);
    g.add(pier);
  }

  // 4 Corner glowing stone bridge lanterns!
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const lx = sx * (width * 0.5 - 0.2);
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
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.4, 7.2, 1.4), bank.stone);
    pillar.position.set(sx, 2.4, 0);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.5, 1.8), bank.stoneDark);
    cap.position.set(sx, 6.1, 0);
    g.add(pillar, cap);
  }

  // Overhead timber-and-tile arch lintel (6m high clearance to walk cleanly under!)
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(9.2, 1.05, 1.65), bank.timber);
  lintel.position.set(0, 6.35, 0);
  g.add(lintel);

  const gateRoof = new THREE.Mesh(new THREE.ConeGeometry(5.8, 2.2, 4), bank.roofs[0]);
  gateRoof.rotation.y = Math.PI / 4;
  gateRoof.scale.set(1.15, 1, 0.36);
  gateRoof.position.set(0, 7.85, 0);
  g.add(gateRoof);

  // Hanging lanterns & fluttering cloth banners
  for (const sx of [-2.4, 2.4]) {
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 8), bank.lanternGlow);
    lamp.position.set(sx, 5.45, 0);
    g.add(lamp);
  }
  for (const sx of [-3.6, 3.6]) {
    const b = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 2.6), bank.awningColors[0]);
    b.position.set(sx, 4.1, 0.78);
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
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 4.2, 4.0, 12), bank.stoneDark);
  plinth.position.y = -1.2;
  g.add(plinth);

  const bands = 5;
  for (let i = 0; i < bands; i++) {
    const rBot = 3.1 - i * 0.28;
    const rTop = 3.1 - (i + 1) * 0.28;
    const seg = new THREE.Mesh(
      new THREE.CylinderGeometry(rTop, rBot, 3.2, 12),
      i % 2 === 0 ? bank.walls[0] : bank.roofs[0]
    );
    seg.position.y = 2.2 + i * 3.15;
    g.add(seg);
  }

  const gallery = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 2.1, 0.45, 12), bank.timber);
  gallery.position.y = 17.9;
  g.add(gallery);

  const lampRoom = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 2.4, 10), bank.lanternGlow);
  lampRoom.position.y = 19.3;
  g.add(lampRoom);

  const dome = new THREE.Mesh(new THREE.ConeGeometry(2.1, 2.4, 10), bank.roofs[0]);
  dome.position.y = 21.6;
  g.add(dome);

  // Rotating volumetric lighthouse beam!
  const beacon = new THREE.Group();
  beacon.position.y = 19.3;
  const coneMat = new THREE.MeshBasicMaterial({
    color: '#FFE9A8',
    transparent: true,
    opacity: 0.14,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  for (const dir of [-1, 1]) {
    const beam = new THREE.Mesh(new THREE.ConeGeometry(5.5, 38, 12, 1, true), coneMat);
    beam.rotation.z = (dir * Math.PI) / 2;
    beam.position.x = dir * 19.5;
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
    new THREE.BufferAttribute(
      new Float32Array([0, 4.5, 0.18, 0, 1.1, 0.18, 0.25, 1.3, 2.2]),
      3
    )
  );
  sailGeo.computeVertexNormals();
  const sail = new THREE.Mesh(sailGeo, idx % 2 === 0 ? bank.creamSail : bank.awningColors[idx % 4]);
  g.add(sail);

  enableShadows(g, true, true);
  return g;
}

// ---------- 9. Lush Stylized Ghibli 3D Tree & Street Lantern ----------

export function buildTree3D(
  bank: MaterialBank,
  variant: number,
  useSecondary = false
): THREE.Group {
  const g = new THREE.Group();
  const scale = 0.85 + ((variant * 37) % 100) * 0.0055;
  const hTrunk = 2.8 * scale;

  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22 * scale, 0.44 * scale, hTrunk + 1.0, 7),
    bank.bark
  );
  trunk.position.y = hTrunk * 0.5 - 0.35;
  g.add(trunk);

  const mats = useSecondary ? bank.foliageSecondary : bank.foliagePrimary;
  const puffs: Array<[number, number, number, number]> = [
    [0, hTrunk + 1.5 * scale, 0, 2.05 * scale],
    [1.15 * scale, hTrunk + 0.8 * scale, 0.55 * scale, 1.48 * scale],
    [-1.12 * scale, hTrunk + 0.9 * scale, 0.45 * scale, 1.52 * scale],
    [0.4 * scale, hTrunk + 0.95 * scale, -1.1 * scale, 1.45 * scale],
    [-0.55 * scale, hTrunk + 1.15 * scale, -0.85 * scale, 1.38 * scale],
    [0.2 * scale, hTrunk + 2.45 * scale, 0.15 * scale, 1.25 * scale],
  ];
  puffs.forEach(([x, y, z, r], i) => {
    const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), mats[(variant + i) % mats.length]);
    puff.position.set(x, y, z);
    puff.rotation.set(i * 0.7, variant * 0.5, 0);
    g.add(puff);
  });

  enableShadows(g, true, true);
  return g;
}

export function buildStreetLantern3D(bank: MaterialBank): THREE.Group {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 0.7, 6), bank.stoneDark);
  base.position.y = 0.25;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 3.6, 6), bank.timber);
  pole.position.y = 2.1;
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.12, 0.12), bank.timber);
  arm.position.set(0.38, 3.72, 0);
  const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.28), bank.lanternGlow);
  orb.position.set(0.78, 3.35, 0);
  g.add(base, pole, arm, orb);
  enableShadows(g, true, true);
  return g;
}

// ---------- 10. Floating 3D Sky-Islands (Fly Up and Land On Them!) ----------

export function buildFloatingSkyIsland3D(
  bank: MaterialBank,
  radius: number,
  seed: number
): THREE.Group {
  const g = new THREE.Group();

  // Lush top grassy cap
  const top = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius * 0.94, 1.4, 14),
    new THREE.MeshToonMaterial({ color: bank.theme.grassTip, gradientMap: bank.gradientMap })
  );
  top.position.y = -0.5;
  g.add(top);

  // Tapered rocky floating underside cliff
  const under = new THREE.Mesh(new THREE.ConeGeometry(radius * 0.95, radius * 1.15, 11), bank.stoneDark);
  under.rotation.x = Math.PI;
  under.position.y = -1.1 - radius * 0.56;
  g.add(under);

  // Ancient Sky-style stone shrine arch on top of the floating island!
  for (const sx of [-2.4, 2.4]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.85, 4.6, 0.85), bank.stone);
    p.position.set(sx, 2.3, 0);
    g.add(p);
  }
  const topBar = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.72, 1.05), bank.stone);
  topBar.position.set(0, 4.85, 0);
  g.add(topBar);

  const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.65), bank.lanternGlow);
  orb.position.set(0, 2.6, 0);
  g.add(orb);

  // 3 stylized trees framing the floating sky sanctuary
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

// ---------- 11. Volumetric Stylized 3D Cloud Cluster ----------

export function buildCloud3D(bank: MaterialBank, scale = 1): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshToonMaterial({
    color: bank.theme.cloudColor,
    gradientMap: bank.gradientMap,
    transparent: true,
    opacity: 0.88,
  });
  const blobs: Array<[number, number, number, number]> = [
    [0, 0, 0, 4.2],
    [3.8, -0.5, 0.6, 3.1],
    [-3.6, -0.4, -0.4, 3.3],
    [1.8, 1.3, -0.7, 2.8],
    [-1.6, 1.0, 0.8, 2.5],
  ];
  blobs.forEach(([x, y, z, r]) => {
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), mat);
    m.position.set(x, y, z);
    m.scale.set(1.25, 0.72, 1.05);
    g.add(m);
  });
  g.scale.setScalar(scale);
  return g;
}

// ---------- 12. True 3D Sky-Child Traveler with Flowing Cape & Unfolding Golden Wings! ----------

export interface SkyChildRig {
  root: THREE.Group;
  cape: THREE.Mesh;
  leftWing: THREE.Mesh;
  rightWing: THREE.Mesh;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  starHalo: THREE.Mesh;
}

export function buildSkyChild3D(bank: MaterialBank): SkyChildRig {
  const root = new THREE.Group();

  const robeMat = new THREE.MeshToonMaterial({
    color: '#F6E8CC',
    gradientMap: bank.gradientMap,
  });
  const capeMat = new THREE.MeshToonMaterial({
    color: '#FFE099',
    emissive: new THREE.Color('#D99B3A'),
    emissiveIntensity: 0.28,
    gradientMap: bank.gradientMap,
    side: THREE.DoubleSide,
  });
  const darkSkin = new THREE.MeshToonMaterial({
    color: '#342B30',
    gradientMap: bank.gradientMap,
  });

  // Legs
  const legGeo = new THREE.CapsuleGeometry(0.11, 0.36, 4, 8);
  const leftLeg = new THREE.Mesh(legGeo, darkSkin);
  leftLeg.position.set(-0.16, 0.34, 0);
  const rightLeg = new THREE.Mesh(legGeo, darkSkin);
  rightLeg.position.set(0.16, 0.34, 0);
  root.add(leftLeg, rightLeg);

  // Tunic body
  const body = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.95, 10), robeMat);
  body.position.y = 0.92;
  root.add(body);

  // Head + cozy Sky-style hood & scarf collar wrapping cleanly around the head
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), darkSkin);
  head.position.set(0, 1.52, -0.04);
  root.add(head);

  const hood = new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.74, 12), robeMat);
  hood.position.set(0, 1.72, 0.04);
  hood.rotation.x = 0.22;
  root.add(hood);

  const hoodBack = new THREE.Mesh(new THREE.SphereGeometry(0.30, 12, 10), robeMat);
  hoodBack.position.set(0, 1.54, 0.05);
  root.add(hoodBack);

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.09, 8, 14), capeMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 1.38, 0.01);
  root.add(collar);

  // Glowing starlight clasp on back/chest
  const starHalo = new THREE.Mesh(new THREE.OctahedronGeometry(0.14), bank.lanternGlow);
  starHalo.position.set(0, 1.24, 0.32);
  root.add(starHalo);

  // Flowing Star-Trimmed Cape (pivoted cleanly at shoulders!)
  const capeGeo = new THREE.ConeGeometry(0.62, 1.05, 10, 1, true);
  capeGeo.translate(0, -0.52, 0);
  const cape = new THREE.Mesh(capeGeo, capeMat);
  cape.position.set(0, 1.44, 0.06);
  cape.rotation.x = 0.22;
  root.add(cape);

  // Radiant Translucent Golden Starlight Wings (scale up smoothly when gliding!)
  const wingMat = new THREE.MeshBasicMaterial({
    color: '#FFE8A0',
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, 0);
  wingShape.quadraticCurveTo(0.85, 0.45, 1.85, 0.15);
  wingShape.quadraticCurveTo(1.2, -0.35, 0.2, -0.55);
  wingShape.closePath();
  const wingGeo = new THREE.ShapeGeometry(wingShape);

  const rightWing = new THREE.Mesh(wingGeo, wingMat);
  rightWing.position.set(0.18, 1.28, 0.24);
  rightWing.scale.setScalar(0.001);

  const leftWing = new THREE.Mesh(wingGeo, wingMat);
  leftWing.position.set(-0.18, 1.28, 0.24);
  leftWing.scale.set(-0.001, 0.001, 0.001);

  root.add(rightWing, leftWing);

  enableShadows(root, true, true);
  leftWing.castShadow = false;
  rightWing.castShadow = false;
  return { root, cape, leftWing, rightWing, leftLeg, rightLeg, starHalo };
}

// ---------- 13. Animated Soaring 3D White Sky-Bird ----------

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

  const body = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.72, 5), mat);
  body.rotation.x = Math.PI / 2;
  root.add(body);

  const wGeo = new THREE.PlaneGeometry(0.85, 0.28);
  wGeo.translate(0.42, 0, 0);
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
