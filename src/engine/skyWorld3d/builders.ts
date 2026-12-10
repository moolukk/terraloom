import * as THREE from 'three';
import type { SkyWorldTheme } from './terrain';
import type { PainterlyTexturePack } from './textures';
import { buildWaterfall3D, createGhibliFoliageMaterial } from './shaders';

export interface MaterialBank {
  textures: PainterlyTexturePack;
  theme: SkyWorldTheme;
  sharedTime: { value: number };
  stone: THREE.MeshStandardMaterial;
  stoneDark: THREE.MeshStandardMaterial;
  timber: THREE.MeshStandardMaterial;
  windowGlow: THREE.MeshStandardMaterial;
  lanternGlow: THREE.MeshStandardMaterial;
  gold: THREE.MeshStandardMaterial;
  creamSail: THREE.MeshStandardMaterial;
  walls: THREE.MeshStandardMaterial[];
  roofs: THREE.MeshStandardMaterial[];
  shutterColors: THREE.MeshStandardMaterial[];
  foliagePrimary: THREE.ShaderMaterial[];
  foliageSecondary: THREE.ShaderMaterial[];
  ivyMat: THREE.MeshStandardMaterial;
  bark: THREE.MeshStandardMaterial;
  waterTile: THREE.MeshStandardMaterial;
  awningColors: THREE.MeshStandardMaterial[];
  flowerAccent: THREE.MeshStandardMaterial[];
}

export function createMaterialBank(
  theme: SkyWorldTheme,
  textures: PainterlyTexturePack,
  sharedTime: { value: number }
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

  const sunDir = new THREE.Vector3(...theme.sunPos).normalize();
  // Rich cool periwinkle/indigo shadow tint (Ghibli / Sky color theory — never muddy brown!)
  const shadowTint = theme.isNight ? '#2B2B5C' : '#586BA8';

  const makeFoliage = (hex: string) =>
    createGhibliFoliageMaterial(
      hex,
      theme.sunColor,
      shadowTint,
      textures.leafCluster,
      theme.fogColor,
      theme.fogNear,
      theme.fogFar,
      sunDir,
      sharedTime
    );

  return {
    textures,
    theme,
    sharedTime,
    stone: std(theme.isNight ? '#8287A8' : '#E2DAC8', {
      map: textures.plasterWall,
      roughness: 0.92,
    }),
    stoneDark: std(theme.isNight ? '#53587A' : '#968D7E', {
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
      emissiveIntensity: theme.windowGlowIntensity * 1.18,
      roughness: 0.28,
    }),
    lanternGlow: new THREE.MeshStandardMaterial({
      color: '#FFF9E2',
      emissive: new THREE.Color(theme.lanternGlow),
      emissiveIntensity: theme.isNight ? 3.2 : 2.15,
      roughness: 0.16,
    }),
    gold: new THREE.MeshStandardMaterial({
      color: '#F6CB6E',
      emissive: new THREE.Color('#E3A23B'),
      emissiveIntensity: 0.55,
      metalness: 0.35,
      roughness: 0.3,
    }),
    creamSail: std('#FAF2E0', { side: THREE.DoubleSide, roughness: 0.92 }),
    walls: theme.wallColors.map((c) => std(c, { map: textures.plasterWall, roughness: 0.91 })),
    roofs: theme.roofColors.map((c) =>
      std(c, {
        map: textures.roofTiles,
        bumpMap: textures.roofBump,
        bumpScale: 0.16,
        roughness: 0.8,
      })
    ),
    shutterColors: [
      std('#4D7A68', { map: textures.woodTimber, roughness: 0.85 }),
      std('#537396', { map: textures.woodTimber, roughness: 0.85 }),
      std('#8C5242', { map: textures.woodTimber, roughness: 0.85 }),
    ],
    foliagePrimary: theme.foliagePrimary.map(makeFoliage),
    foliageSecondary: theme.foliageSecondary.map(makeFoliage),
    ivyMat: std(theme.isNight ? '#356E5E' : '#528A44', { roughness: 0.88 }),
    bark: std(theme.isNight ? '#4A3C48' : '#785840', {
      map: textures.woodTimber,
      roughness: 0.94,
    }),
    waterTile: new THREE.MeshStandardMaterial({
      color: theme.waterShallow,
      emissive: new THREE.Color(theme.waterDeep),
      emissiveIntensity: 0.36,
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

// ============================================================================
// 1. DETAILED STORYBOOK GHIBLI TOWNHOUSE / COTTAGE
//    - Bell-cast curved shingled roofs + protruding roof dormer window!
//    - Recessed multi-pane glowing windows + angled painted wooden shutters + flowerboxes!
//    - Carved wooden upper balcony with balusters on tall townhouses!
//    - Climbing ivy vine clusters along stone plinth & corners!
// ============================================================================

export function buildCottage3D(
  bank: MaterialBank,
  variant: number
): { group: THREE.Group; chimneyTop: THREE.Vector3 } {
  const g = new THREE.Group();
  const isTall = variant % 3 === 0;
  const w = isTall ? 5.8 : 5.0 + (variant % 2) * 0.7;
  const d = isTall ? 5.2 : 4.6;
  const h = isTall ? 5.7 : 3.7;

  const wallMat = bank.walls[variant % bank.walls.length];
  const roofMat = bank.roofs[variant % bank.roofs.length];
  const shutterMat = bank.shutterColors[variant % bank.shutterColors.length];

  // Deep stone foundation plinth so cottages sit organically on sloped hills
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.48, 3.6, d + 0.48), bank.stoneDark);
  plinth.position.y = -1.25;
  g.add(plinth);

  // Carved stone corner quoins on plinth
  const cornerGeo = new THREE.BoxGeometry(0.45, 0.85, 0.45);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const q = new THREE.Mesh(cornerGeo, bank.stone);
      q.position.set(sx * (w * 0.5 + 0.12), 0.72, sz * (d * 0.5 + 0.12));
      g.add(q);
    }
  }

  // Main plaster body (with cantilevered storybook upper floor on tall townhouses!)
  if (isTall) {
    const groundFloor = new THREE.Mesh(new THREE.BoxGeometry(w, 2.95, d), wallMat);
    groundFloor.position.y = 1.88;
    const upperFloor = new THREE.Mesh(new THREE.BoxGeometry(w + 0.46, 2.85, d + 0.38), wallMat);
    upperFloor.position.y = 4.75;
    g.add(groundFloor, upperFloor);

    // Timber corbel brackets supporting the cantilevered upper floor
    for (const bx of [-w * 0.38, 0, w * 0.38]) {
      const corb = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.52, 0.44), bank.timber);
      corb.position.set(bx, 3.16, d * 0.5 + 0.08);
      corb.rotation.x = 0.35;
      g.add(corb);
    }
  } else {
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    body.position.y = h * 0.5 + 0.42;
    g.add(body);
  }

  // Warm oak half-timber posts, mid-beams & diagonal X-braces
  const postGeo = new THREE.BoxGeometry(0.24, h + 0.2, 0.24);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const post = new THREE.Mesh(postGeo, bank.timber);
      post.position.set(sx * (w * 0.5 + 0.05), h * 0.5 + 0.42, sz * (d * 0.5 + 0.05));
      g.add(post);
    }
  }
  const midBeam = new THREE.Mesh(new THREE.BoxGeometry(w + 0.52, 0.24, d + 0.46), bank.timber);
  midBeam.position.y = isTall ? 3.32 : 2.4;
  g.add(midBeam);

  // Bell-Cast Curved Ghibli Shingled Roof + Exposed Rafters
  const roofH = isTall ? 3.35 : 2.85;
  const rx = w * 0.5 + 0.95;
  const shape = new THREE.Shape();
  shape.moveTo(-rx, -0.22);
  shape.quadraticCurveTo(-rx * 0.46, roofH * 0.24, 0, roofH);
  shape.quadraticCurveTo(rx * 0.46, roofH * 0.24, rx, -0.22);
  shape.closePath();

  const roofGeo = new THREE.ExtrudeGeometry(shape, {
    depth: d + 1.85,
    bevelEnabled: false,
    curveSegments: 10,
  });
  roofGeo.translate(0, 0, -(d * 0.5 + 0.925));
  const uvAttr = roofGeo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uvAttr.count; i++) {
    uvAttr.setXY(i, uvAttr.getX(i) * 0.28, uvAttr.getY(i) * 0.28);
  }
  const roof = new THREE.Mesh(roofGeo, roofMat);
  roof.position.y = h + 0.42;
  g.add(roof);

  // Timber ridge beam + gable peak finial
  const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, d + 2.1), bank.timber);
  ridge.position.set(0, h + 0.42 + roofH, 0);
  g.add(ridge);

  // Protruding Roof Dormer Window (gives authentic European / Ghibli silhouette!)
  const dormer = new THREE.Group();
  const dormBox = new THREE.Mesh(new THREE.BoxGeometry(1.45, 1.25, 1.5), wallMat);
  const dormRoof = new THREE.Mesh(new THREE.ConeGeometry(1.18, 0.95, 4), roofMat);
  dormRoof.rotation.y = Math.PI / 4;
  dormRoof.position.y = 1.05;
  const dormPane = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.85), bank.windowGlow);
  dormPane.position.set(0, 0.02, 0.77);
  dormer.add(dormBox, dormRoof, dormPane);
  dormer.position.set(isTall ? -0.95 : 0.75, h + roofH * 0.48, d * 0.28);
  dormer.rotation.y = Math.PI / 2 * (isTall ? -1 : 1);
  g.add(dormer);

  // Recessed Arched Stone-Framed Doorway + Stone Steps + Timber Awning Porch
  const doorArch = new THREE.Mesh(new THREE.BoxGeometry(1.58, 2.32, 0.26), bank.stone);
  doorArch.position.set(0, 1.52, d * 0.5 + 0.04);
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.12, 2.02, 0.32), bank.timber);
  door.position.set(0, 1.4, d * 0.5 + 0.06);
  const step1 = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.24, 1.05), bank.stone);
  step1.position.set(0, 0.46, d * 0.5 + 0.48);
  const step2 = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.22, 1.45), bank.stoneDark);
  step2.position.set(0, 0.24, d * 0.5 + 0.62);
  const porchRoof = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.16, 1.55), roofMat);
  porchRoof.position.set(0, 2.8, d * 0.5 + 0.68);
  porchRoof.rotation.x = 0.28;
  // Porch support posts
  for (const px of [-1.02, 1.02]) {
    const pp = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.3, 0.16), bank.timber);
    pp.position.set(px, 1.62, d * 0.5 + 1.15);
    g.add(pp);
  }
  const porchLamp = new THREE.Mesh(new THREE.SphereGeometry(0.17, 8, 8), bank.lanternGlow);
  porchLamp.position.set(0.86, 2.42, d * 0.5 + 0.62);
  g.add(doorArch, door, step1, step2, porchRoof, porchLamp);

  // Detailed Recessed Glowing Window + Angled Wooden Shutters + Flowerbox!
  const addWindow = (x: number, y: number, z: number, ry: number, withFlowers = true) => {
    const wg = new THREE.Group();
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.12, 1.24, 0.18), bank.timber);
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.02), bank.windowGlow);
    pane.position.z = 0.105;
    const sill = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.16, 0.4), bank.timber);
    sill.position.set(0, -0.65, 0.14);

    // Open angled wooden shutters on both sides!
    const shGeo = new THREE.BoxGeometry(0.46, 1.16, 0.07);
    const shL = new THREE.Mesh(shGeo, shutterMat);
    shL.position.set(-0.78, 0, 0.08);
    shL.rotation.y = 0.24;
    const shR = new THREE.Mesh(shGeo, shutterMat);
    shR.position.set(0.78, 0, 0.08);
    shR.rotation.y = -0.24;
    wg.add(frame, pane, sill, shL, shR);

    if (withFlowers) {
      for (let f = 0; f < 5; f++) {
        const bl = new THREE.Mesh(
          new THREE.IcosahedronGeometry(0.13, 0),
          bank.flowerAccent[(variant + f) % bank.flowerAccent.length]
        );
        bl.position.set(-0.42 + f * 0.21, -0.47, 0.24 + (f % 2) * 0.04);
        wg.add(bl);
      }
    }
    wg.position.set(x, y, z);
    wg.rotation.y = ry;
    g.add(wg);
  };

  addWindow(-w * 0.31, 1.85, d * 0.5 + 0.04, 0, true);
  addWindow(w * 0.31, 1.85, d * 0.5 + 0.04, 0, true);
  addWindow(-w * 0.26, 1.85, -d * 0.5 - 0.04, Math.PI, false);
  addWindow(w * 0.26, 1.85, -d * 0.5 - 0.04, Math.PI, false);
  addWindow(w * 0.5 + 0.04, 1.9, 0, Math.PI / 2, true);
  addWindow(-w * 0.5 - 0.04, 1.9, 0, -Math.PI / 2, true);

  if (isTall) {
    addWindow(-w * 0.28, 4.65, d * 0.5 + 0.22, 0, true);
    addWindow(w * 0.28, 4.65, d * 0.5 + 0.22, 0, true);
    addWindow(0, 4.65, -d * 0.5 - 0.22, Math.PI, false);

    // Carved Wooden Upper Balcony with Balusters!
    const balDeck = new THREE.Mesh(new THREE.BoxGeometry(w * 0.72, 0.16, 1.05), bank.timber);
    balDeck.position.set(0, 3.65, d * 0.5 + 0.65);
    const balRail = new THREE.Mesh(new THREE.BoxGeometry(w * 0.72, 0.12, 0.12), bank.timber);
    balRail.position.set(0, 4.32, d * 0.5 + 1.12);
    g.add(balDeck, balRail);
    for (let b = -3; b <= 3; b++) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.65, 0.08), bank.timber);
      post.position.set(b * (w * 0.1), 3.98, d * 0.5 + 1.12);
      g.add(post);
    }
  }

  // Organic Climbing Ivy & Blossom Clusters creeping up the corner walls!
  for (let k = 0; k < 7; k++) {
    const ivy = new THREE.Mesh(new THREE.IcosahedronGeometry(0.28 + (k % 3) * 0.09, 0), bank.ivyMat);
    const side = variant % 2 === 0 ? 1 : -1;
    ivy.position.set(
      side * (w * 0.5 + 0.08 - (k % 2) * 0.16),
      0.7 + k * 0.46,
      d * 0.5 - 0.25 - k * 0.14
    );
    g.add(ivy);
  }

  // Stone Chimney with Brick Collar
  const chX = w * 0.29;
  const chZ = -d * 0.18;
  const chY = h + roofH * 0.72;
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.92, 2.45, 0.92), bank.stone);
  chimney.position.set(chX, chY, chZ);
  const collar = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.28, 1.16), bank.stoneDark);
  collar.position.set(chX, chY + 1.22, chZ);
  g.add(chimney, collar);

  enableShadows(g, true, true);
  return { group: g, chimneyTop: new THREE.Vector3(chX, chY + 1.48, chZ) };
}

// ============================================================================
// 2. OVERHEAD CATENARY FESTOON LANTERN STRINGS (Cozy Ghibli Town Street Glow!)
// ============================================================================

export function buildLanternString3D(
  bank: MaterialBank,
  start: THREE.Vector3,
  end: THREE.Vector3,
  sag = 1.65,
  lanternCount = 6
): THREE.Group {
  const g = new THREE.Group();
  const mid = start.clone().add(end).multiplyScalar(0.5);
  mid.y -= sag;

  const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
  const cableGeo = new THREE.TubeGeometry(curve, 18, 0.035, 5, false);
  const cable = new THREE.Mesh(cableGeo, bank.timber);
  g.add(cable);

  for (let i = 1; i <= lanternCount; i++) {
    const t = i / (lanternCount + 1);
    const pt = curve.getPoint(t);
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.45, 4), bank.timber);
    cord.position.set(pt.x, pt.y - 0.22, pt.z);
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), bank.lanternGlow);
    orb.scale.set(0.92, 1.18, 0.92);
    orb.position.set(pt.x, pt.y - 0.52, pt.z);
    g.add(cord, orb);
  }
  return g;
}

// ============================================================================
// 3. MAJESTIC ARCHED STONE AQUEDUCT (Sweeping Ghibli Horizon Landmark!)
// ============================================================================

export function buildAqueduct3D(bank: MaterialBank, spans = 7): THREE.Group {
  const g = new THREE.Group();
  const spanW = 10.5;
  const totalW = spans * spanW;
  const height = 16.0;

  // Top water trough channel
  const channel = new THREE.Mesh(new THREE.BoxGeometry(totalW, 1.8, 3.2), bank.stone);
  channel.position.y = height;
  const waterStrip = new THREE.Mesh(new THREE.PlaneGeometry(totalW - 1, 1.8), bank.waterTile);
  waterStrip.rotation.x = -Math.PI / 2;
  waterStrip.position.y = height + 0.94;
  g.add(channel, waterStrip);

  // Tall stone piers & arched crowns
  for (let i = 0; i <= spans; i++) {
    const x = -totalW * 0.5 + i * spanW;
    const pier = new THREE.Mesh(new THREE.BoxGeometry(2.4, height + 6, 3.0), bank.stoneDark);
    pier.position.set(x, height * 0.5 - 3, 0);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.65, 3.5), bank.stone);
    cap.position.set(x, height - 1.2, 0);
    g.add(pier, cap);

    if (i < spans) {
      // Half-ring arch crown between piers
      const arch = new THREE.Mesh(
        new THREE.TorusGeometry(spanW * 0.5 - 1.1, 0.95, 8, 16, Math.PI),
        bank.stone
      );
      arch.position.set(x + spanW * 0.5, height - 4.8, 0);
      g.add(arch);
    }
  }

  enableShadows(g, true, true);
  return g;
}

// ============================================================================
// 4. SCULPTED ORGANIC FLOATING SKY-ISLAND WITH CASCADING WATERFALL!
//    (ZERO upside-down cones! Stratified rocky crag + mossy grass top + ruins + waterfall!)
// ============================================================================

export function buildFloatingSkyIsland3D(
  bank: MaterialBank,
  radius: number,
  seed: number
): THREE.Group {
  const g = new THREE.Group();

  // Organic multi-layered rock mass sculpted from subdivided icosahedron
  const rockGeo = new THREE.IcosahedronGeometry(radius, 3);
  const pos = rockGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const ang = Math.atan2(z, x);
    const rHoriz = Math.hypot(x, z) / radius;
    const n1 = Math.sin(ang * 3.0 + seed) * 0.16 + Math.cos(ang * 5.0 - seed * 0.7) * 0.1;
    const strata = Math.sin(y * 1.4) * 0.08;

    if (y > 0) {
      // Gently rolling sunlit plateau on top
      y = y * 0.16 + Math.sin(x * 0.3 + seed) * 0.35;
      x *= 1.0 + n1 * 0.65;
      z *= 1.0 + n1 * 0.65;
    } else {
      // Tapered, craggy, stratified floating root cliff underneath!
      const depthT = Math.min(1, -y / radius);
      const taper = Math.pow(1 - depthT * 0.78, 1.35);
      x = x * (taper + n1 * 0.45 + strata) * (0.92 + rHoriz * 0.12);
      z = z * (taper + n1 * 0.45 - strata) * (0.92 + rHoriz * 0.12);
      y = y * 1.18 - Math.abs(Math.sin(ang * 4 + seed)) * depthT * 2.2;
    }
    pos.setXYZ(i, x, y, z);
  }
  rockGeo.computeVertexNormals();

  const rockMesh = new THREE.Mesh(rockGeo, bank.stoneDark);
  rockMesh.position.y = -0.35;
  g.add(rockMesh);

  // Soft sculpted grassy cap hugging the island top
  const capGeo = new THREE.CylinderGeometry(radius * 0.94, radius * 0.99, 1.1, 24, 3);
  const cPos = capGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < cPos.count; i++) {
    const x = cPos.getX(i);
    const z = cPos.getZ(i);
    const ang = Math.atan2(z, x);
    const jitter = 1.0 + Math.sin(ang * 3 + seed) * 0.1 + Math.cos(ang * 5 - seed * 0.7) * 0.06;
    cPos.setX(i, x * jitter);
    cPos.setZ(i, z * jitter);
    if (cPos.getY(i) > 0) {
      cPos.setY(i, cPos.getY(i) + Math.sin(x * 0.25 + seed) * 0.3);
    }
  }
  capGeo.computeVertexNormals();
  const capMesh = new THREE.Mesh(
    capGeo,
    new THREE.MeshStandardMaterial({
      color: bank.theme.grassTip,
      map: bank.textures.meadowGrass,
      roughness: 0.92,
    })
  );
  capMesh.position.y = -0.15;
  g.add(capMesh);

  // Small orbiting satellite boulders floating gently beside the main island!
  for (let b = 0; b < 3; b++) {
    const ba = b * 2.1 + seed;
    const sat = new THREE.Mesh(new THREE.IcosahedronGeometry(1.4 + (b % 2) * 0.7, 1), bank.stoneDark);
    sat.scale.set(1.1, 1.35, 0.9);
    sat.position.set(
      Math.cos(ba) * (radius + 3.2 + b * 1.4),
      -3.5 - b * 2.2,
      Math.sin(ba) * (radius + 3.2)
    );
    g.add(sat);
  }

  // Ancient Sky-Style Carved Stone Sanctuary Colonnade + Radiant Star Shrine!
  for (const sx of [-2.8, 2.8]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.54, 5.2, 10), bank.stone);
    col.position.set(sx, 2.6, 0);
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.6, 1.3), bank.stoneDark);
    base.position.set(sx, 0.3, 0);
    g.add(col, base);
  }
  const archTop = new THREE.Mesh(new THREE.TorusGeometry(2.8, 0.45, 8, 20, Math.PI), bank.stone);
  archTop.position.set(0, 5.1, 0);
  const shrineOrb = new THREE.Mesh(new THREE.OctahedronGeometry(0.85), bank.lanternGlow);
  shrineOrb.position.set(0, 3.0, 0);
  g.add(archTop, shrineOrb);

  // Animated Sparkling Waterfall cascading off the floating cliff edge into mist!
  const wf = buildWaterfall3D(3.2, 24.0, bank.theme, bank.sharedTime);
  wf.position.set(0, 0.1, radius * 0.9);
  g.add(wf);

  // 4 Lush Ghibli SSS Trees crowning the floating sky sanctuary
  const treeOffsets: Array<[number, number]> = [
    [-radius * 0.46, -radius * 0.22],
    [radius * 0.48, -radius * 0.18],
    [-radius * 0.18, -radius * 0.56],
    [radius * 0.28, -radius * 0.52],
  ];
  treeOffsets.forEach(([tx, tz], i) => {
    const tree = buildTree3D(bank, seed + i * 11, i % 2 === 1);
    tree.scale.setScalar(0.86);
    tree.position.set(tx, 0.25, tz);
    g.add(tree);
  });

  enableShadows(g, true, true);
  wf.traverse((c) => (c.castShadow = false));
  return g;
}

// ============================================================================
// 5. TOWERING SHINGLED SPINNING 3D WINDMILL
// ============================================================================

export function buildWindmill3D(bank: MaterialBank, variant = 0): {
  group: THREE.Group;
  blades: THREE.Group;
} {
  const g = new THREE.Group();
  const roofMat = bank.roofs[variant % bank.roofs.length];
  const wallMat = bank.walls[variant % bank.walls.length];

  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(3.9, 4.5, 4.0, 16), bank.stoneDark);
  plinth.position.y = -1.2;
  g.add(plinth);

  const lower = new THREE.Mesh(new THREE.CylinderGeometry(3.1, 3.75, 4.6, 16), bank.stone);
  lower.position.y = 2.7;
  g.add(lower);

  const upper = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 3.1, 6.6, 16), wallMat);
  upper.position.y = 8.1;
  g.add(upper);

  // Wooden wrap-around balcony with rail posts!
  const deck = new THREE.Mesh(new THREE.CylinderGeometry(3.55, 3.45, 0.3, 16), bank.timber);
  deck.position.y = 4.9;
  const topRail = new THREE.Mesh(new THREE.TorusGeometry(3.45, 0.08, 6, 20), bank.timber);
  topRail.rotation.x = Math.PI / 2;
  topRail.position.y = 5.75;
  g.add(deck, topRail);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.85, 0.1), bank.timber);
    p.position.set(Math.cos(a) * 3.45, 5.35, Math.sin(a) * 3.45);
    g.add(p);
  }

  const cap = new THREE.Mesh(new THREE.ConeGeometry(3.05, 4.0, 16), roofMat);
  cap.position.y = 13.1;
  const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.48), bank.gold);
  finial.position.y = 15.35;
  g.add(cap, finial);

  const door = new THREE.Mesh(new THREE.BoxGeometry(1.32, 2.38, 0.52), bank.timber);
  door.position.set(0, 1.58, 3.46);
  g.add(door);

  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    const win = new THREE.Mesh(new THREE.PlaneGeometry(0.88, 1.18), bank.windowGlow);
    win.position.set(Math.sin(a) * 2.8, 7.8, Math.cos(a) * 2.8);
    win.rotation.y = a;
    g.add(win);
  }

  // Spinning 4-Sail Rotor
  const blades = new THREE.Group();
  blades.position.set(0, 10.4, 2.75);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.95, 12), bank.timber);
  hub.rotation.x = Math.PI / 2;
  blades.add(hub);

  for (let i = 0; i < 4; i++) {
    const arm = new THREE.Group();
    arm.rotation.z = (i * Math.PI) / 2;
    const spar = new THREE.Mesh(new THREE.BoxGeometry(0.22, 6.9, 0.22), bank.timber);
    spar.position.y = 3.45;
    arm.add(spar);

    const sail = new THREE.Mesh(new THREE.BoxGeometry(1.56, 5.4, 0.06), bank.creamSail);
    sail.position.set(0.82, 3.75, 0.05);
    sail.rotation.y = 0.14;
    arm.add(sail);

    for (let r = 0; r < 4; r++) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.1, 0.12), bank.timber);
      rib.position.set(0.82, 1.6 + r * 1.4, 0.06);
      arm.add(rib);
    }
    blades.add(arm);
  }
  g.add(blades);

  enableShadows(g, true, true);
  return { group: g, blades };
}

// ============================================================================
// 6. SCULPTED GRAND CATHEDRAL BELL TOWER & SKY SANCTUARY SPIRE
// ============================================================================

export function buildBellTower3D(bank: MaterialBank): {
  group: THREE.Group;
  crystal: THREE.Mesh;
  bell: THREE.Mesh;
} {
  const g = new THREE.Group();
  const roofMat = bank.roofs[0];
  const wallMat = bank.walls[0];

  // Stepped stone foundation
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(6.2, 4.2, 6.2), bank.stoneDark);
  plinth.position.y = -1.2;
  const baseTrim = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.65, 5.5), bank.stone);
  baseTrim.position.y = 1.1;
  g.add(plinth, baseTrim);

  // Main tower shaft + stone cornices
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(4.7, 10.8, 4.7), wallMat);
  shaft.position.y = 6.2;
  g.add(shaft);
  for (const cy of [4.8, 11.4]) {
    const cornice = new THREE.Mesh(new THREE.BoxGeometry(5.35, 0.45, 5.35), bank.stone);
    cornice.position.y = cy;
    g.add(cornice);
  }

  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.76, 11.2, 0.76), bank.stone);
      col.position.set(sx * 2.25, 6.2, sz * 2.25);
      g.add(col);
    }
  }

  // Glowing golden rose-window medallions on 4 faces
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.16, 10, 22), bank.gold);
    rim.rotation.y = a;
    rim.position.set(Math.sin(a) * 2.4, 8.8, Math.cos(a) * 2.4);
    const face = new THREE.Mesh(new THREE.CircleGeometry(1.08, 20), bank.lanternGlow);
    face.rotation.y = a;
    face.position.set(Math.sin(a) * 2.44, 8.8, Math.cos(a) * 2.44);
    g.add(rim, face);
  }

  // Open belfry arches + swinging golden cathedral bell
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 3.9, 10), bank.stone);
      p.position.set(sx * 1.82, 13.4, sz * 1.82);
      g.add(p);
    }
  }
  const bellGeo = new THREE.ConeGeometry(0.88, 1.55, 14);
  bellGeo.translate(0, -0.75, 0);
  const bell = new THREE.Mesh(bellGeo, bank.gold);
  bell.position.y = 14.7;
  g.add(bell);

  // Graceful flared octagonal spire
  const spire = new THREE.Mesh(new THREE.ConeGeometry(3.45, 6.8, 8), roofMat);
  spire.position.y = 18.4;
  g.add(spire);

  // Floating spinning golden starlight crystal + halo ring
  const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.92), bank.lanternGlow);
  crystal.position.y = 23.0;
  const haloRing = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.08, 8, 24), bank.gold);
  haloRing.position.y = 23.0;
  haloRing.rotation.x = Math.PI / 2.6;
  g.add(crystal, haloRing);

  const beamMat = new THREE.MeshBasicMaterial({
    color: bank.theme.lanternGlow,
    transparent: true,
    opacity: 0.14,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 1.65, 56, 12, 1, true), beamMat);
  beam.position.y = 48;
  g.add(beam);

  enableShadows(g, true, true);
  beam.castShadow = false;
  return { group: g, crystal, bell };
}

// ============================================================================
// 7. MARKET STALL, FOUNTAIN, BRIDGE, ARCH GATE, LIGHTHOUSE & SAILBOATS
// ============================================================================

export function buildMarketStall3D(bank: MaterialBank, idx: number): THREE.Group {
  const g = new THREE.Group();
  const awningMat = bank.awningColors[idx % bank.awningColors.length];

  const counter = new THREE.Mesh(new THREE.BoxGeometry(3.3, 1.05, 1.55), bank.timber);
  counter.position.y = 0.52;
  const cloth = new THREE.Mesh(new THREE.BoxGeometry(3.36, 0.25, 1.62), bank.creamSail);
  cloth.position.y = 1.02;
  g.add(counter, cloth);

  // Wooden crates + colorful flower/fruit arrangements
  for (let b = 0; b < 3; b++) {
    const crate = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.36, 0.65), bank.timber);
    crate.position.set(-0.95 + b * 0.95, 1.24, 0.08);
    g.add(crate);
    for (let k = 0; k < 3; k++) {
      const fruit = new THREE.Mesh(
        new THREE.SphereGeometry(0.14, 7, 7),
        bank.flowerAccent[(idx + b + k) % bank.flowerAccent.length]
      );
      fruit.position.set(-1.12 + b * 0.95 + k * 0.17, 1.46, 0.08 + ((k % 2) - 0.5) * 0.14);
      g.add(fruit);
    }
  }

  for (const sx of [-1.5, 1.5]) {
    for (const sz of [-0.65, 0.65]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.8, 0.14), bank.timber);
      post.position.set(sx, 1.4, sz);
      g.add(post);
    }
  }

  for (let s = 0; s < 5; s++) {
    const strip = new THREE.Mesh(
      new THREE.BoxGeometry(0.7, 0.1, 2.3),
      s % 2 === 0 ? awningMat : bank.creamSail
    );
    strip.position.set(-1.4 + s * 0.7, 2.82, 0.1);
    strip.rotation.x = 0.26;
    g.add(strip);
  }

  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), bank.lanternGlow);
  lamp.position.set(0, 2.38, 0.78);
  g.add(lamp);

  enableShadows(g, true, true);
  return g;
}

export function buildFountain3D(bank: MaterialBank): {
  group: THREE.Group;
  spray: THREE.Group;
} {
  const g = new THREE.Group();

  // Stepped carved octagonal stone base
  const step = new THREE.Mesh(new THREE.CylinderGeometry(4.3, 4.5, 0.32, 8), bank.stoneDark);
  step.position.y = 0.14;
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(3.65, 3.9, 1.0, 8), bank.stone);
  rim.position.y = 0.65;
  const water = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, 0.18, 8), bank.waterTile);
  water.position.y = 1.08;
  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.92, 2.7, 10), bank.stone);
  pillar.position.y = 1.8;
  const topBowl = new THREE.Mesh(new THREE.CylinderGeometry(1.72, 0.68, 0.56, 10), bank.stone);
  topBowl.position.y = 2.9;
  const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.52), bank.lanternGlow);
  finial.position.y = 3.9;
  g.add(step, rim, water, pillar, topBowl, finial);

  // Graceful arcing translucent water jets!
  const spray = new THREE.Group();
  const arcMat = new THREE.MeshBasicMaterial({
    color: '#DDF9FF',
    transparent: true,
    opacity: 0.72,
  });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const curve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(Math.cos(a) * 0.45, 3.1, Math.sin(a) * 0.45),
      new THREE.Vector3(Math.cos(a) * 1.65, 3.65, Math.sin(a) * 1.65),
      new THREE.Vector3(Math.cos(a) * 2.35, 1.12, Math.sin(a) * 2.35)
    );
    const jet = new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.065, 5, false), arcMat);
    spray.add(jet);
  }
  g.add(spray);

  enableShadows(g, true, true);
  return { group: g, spray };
}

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

export function buildTownArchGate3D(bank: MaterialBank): {
  group: THREE.Group;
  banners: THREE.Mesh[];
} {
  const g = new THREE.Group();
  const banners: THREE.Mesh[] = [];

  for (const sx of [-3.7, 3.7]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.5, 7.2, 1.5), bank.stone);
    pillar.position.set(sx, 2.4, 0);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.52, 1.9), bank.stoneDark);
    cap.position.set(sx, 6.1, 0);
    g.add(pillar, cap);
  }

  // Curved stone arch crown under the gate lintel!
  const arch = new THREE.Mesh(new THREE.TorusGeometry(3.0, 0.52, 8, 18, Math.PI), bank.stone);
  arch.position.set(0, 3.6, 0);
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(9.6, 1.0, 1.75), bank.timber);
  lintel.position.set(0, 6.45, 0);
  const gateRoof = new THREE.Mesh(new THREE.ConeGeometry(6.2, 2.4, 4), bank.roofs[0]);
  gateRoof.rotation.y = Math.PI / 4;
  gateRoof.scale.set(1.15, 1, 0.38);
  gateRoof.position.set(0, 8.05, 0);
  g.add(arch, lintel, gateRoof);

  for (const sx of [-2.4, 2.4]) {
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), bank.lanternGlow);
    lamp.position.set(sx, 5.5, 0);
    g.add(lamp);
  }
  for (const sx of [-3.7, 3.7]) {
    const b = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 2.8), bank.awningColors[0]);
    b.position.set(sx, 4.1, 0.82);
    banners.push(b);
    g.add(b);
  }

  enableShadows(g, true, true);
  return { group: g, banners };
}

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
  const lampRoom = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 2.4, 12), bank.lanternGlow);
  lampRoom.position.y = 19.3;
  const dome = new THREE.Mesh(new THREE.ConeGeometry(2.15, 2.45, 12), bank.roofs[0]);
  dome.position.y = 21.65;
  g.add(gallery, lampRoom, dome);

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
    const beam = new THREE.Mesh(new THREE.ConeGeometry(5.6, 42, 12, 1, true), coneMat);
    beam.rotation.z = (dir * Math.PI) / 2;
    beam.position.x = dir * 21;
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
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 4.6, 6), bank.timber);
  mast.position.set(0, 2.45, 0.15);
  const sailGeo = new THREE.BufferGeometry();
  sailGeo.setAttribute(
    'position',
    new THREE.BufferAttribute(new Float32Array([0, 4.5, 0.18, 0, 1.1, 0.18, 0.25, 1.3, 2.2]), 3)
  );
  sailGeo.computeVertexNormals();
  const sail = new THREE.Mesh(sailGeo, idx % 2 === 0 ? bank.creamSail : bank.awningColors[idx % 4]);
  g.add(hull, mast, sail);
  enableShadows(g, true, true);
  return g;
}

// ============================================================================
// 8. CURVED-TRUNK GHIBLI SSS TREE (Organic Curved Trunk + Backlit Alpha Foliage!)
// ============================================================================

export function buildTree3D(
  bank: MaterialBank,
  variant: number,
  useSecondary = false
): THREE.Group {
  const g = new THREE.Group();
  const scale = 0.9 + ((variant * 37) % 100) * 0.0055;
  const hTrunk = 3.2 * scale;
  const leanX = ((variant % 5) - 2) * 0.28 * scale;
  const leanZ = (((variant * 3) % 5) - 2) * 0.22 * scale;

  // Curved organic trunk using CatmullRomCurve3 + TubeGeometry (ZERO straight cylinder sticks!)
  const trunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.5, 0),
    new THREE.Vector3(leanX * 0.35, hTrunk * 0.45, leanZ * 0.35),
    new THREE.Vector3(leanX, hTrunk, leanZ),
  ]);
  const trunk = new THREE.Mesh(new THREE.TubeGeometry(trunkCurve, 7, 0.34 * scale, 7, false), bank.bark);
  g.add(trunk);

  // 3 organic spreading limbs
  for (let b = 0; b < 3; b++) {
    const ba = (b / 3) * Math.PI * 2 + variant * 0.7;
    const limbCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(leanX * 0.8, hTrunk * 0.78, leanZ * 0.8),
      new THREE.Vector3(leanX + Math.cos(ba) * 1.15 * scale, hTrunk * 1.18, leanZ + Math.sin(ba) * 1.15 * scale),
    ]);
    const limb = new THREE.Mesh(new THREE.TubeGeometry(limbCurve, 4, 0.14 * scale, 5, false), bank.bark);
    g.add(limb);
  }

  // 22 angled painterly SSS backlit leaf-cluster cards forming a rich Ghibli canopy!
  const mats = useSecondary ? bank.foliageSecondary : bank.foliagePrimary;
  const cardGeo = new THREE.PlaneGeometry(3.1 * scale, 3.1 * scale);
  const spots: Array<[number, number, number, number]> = [
    [leanX, hTrunk + 2.4 * scale, leanZ, 1.08],
    [leanX, hTrunk + 1.5 * scale, leanZ, 1.18],
    [leanX + 1.45 * scale, hTrunk + 1.2 * scale, leanZ + 0.45 * scale, 1.0],
    [leanX - 1.42 * scale, hTrunk + 1.25 * scale, leanZ + 0.55 * scale, 1.0],
    [leanX + 0.5 * scale, hTrunk + 1.3 * scale, leanZ - 1.4 * scale, 0.98],
    [leanX - 0.55 * scale, hTrunk + 1.35 * scale, leanZ + 1.38 * scale, 0.98],
    [leanX + 1.22 * scale, hTrunk + 1.95 * scale, leanZ - 0.9 * scale, 0.92],
    [leanX - 1.18 * scale, hTrunk + 2.0 * scale, leanZ - 0.8 * scale, 0.92],
    [leanX + 0.85 * scale, hTrunk + 2.15 * scale, leanZ + 0.95 * scale, 0.9],
    [leanX - 0.8 * scale, hTrunk + 2.1 * scale, leanZ + 0.9 * scale, 0.9],
    [leanX, hTrunk + 0.95 * scale, leanZ + 0.2 * scale, 0.88],
  ];

  spots.forEach(([x, y, z, s], i) => {
    const mat = mats[(variant + i) % mats.length];
    for (let k = 0; k < 2; k++) {
      const card = new THREE.Mesh(cardGeo, mat);
      card.position.set(x, y, z);
      card.rotation.set(
        ((i % 3) - 1) * 0.34,
        variant * 0.6 + i * 0.95 + k * (Math.PI * 0.5),
        ((k % 2) - 0.5) * 0.28
      );
      card.scale.setScalar(s);
      g.add(card);
    }
  });

  enableShadows(g, true, true);
  return g;
}

export function buildStreetLantern3D(bank: MaterialBank): THREE.Group {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.44, 0.72, 8), bank.stoneDark);
  base.position.y = 0.25;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 3.7, 8), bank.timber);
  pole.position.y = 2.12;
  const arm = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.12, 0.12), bank.timber);
  arm.position.set(0.4, 3.78, 0);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.22, 6), bank.timber);
  cap.position.set(0.82, 3.62, 0);
  const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.29), bank.lanternGlow);
  orb.position.set(0.82, 3.35, 0);
  g.add(base, pole, arm, cap, orb);
  enableShadows(g, true, true);
  return g;
}

export function buildCloud3D(bank: MaterialBank, scale = 1): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.SpriteMaterial({
    map: bank.textures.cloudPuff,
    color: new THREE.Color(bank.theme.cloudColor),
    transparent: true,
    opacity: bank.theme.isNight ? 0.46 : 0.85,
    depthWrite: false,
  });

  const offsets: Array<[number, number, number, number]> = [
    [0, 0, 0, 14.5],
    [6.8, -0.8, 0.8, 10.8],
    [-6.5, -0.6, -0.6, 11.2],
    [2.6, 2.1, -0.8, 9.8],
  ];
  offsets.forEach(([x, y, z, s]) => {
    const sp = new THREE.Sprite(mat);
    sp.position.set(x, y, z);
    sp.scale.set(s * 1.48, s * 0.9, 1);
    g.add(sp);
  });
  g.scale.setScalar(scale);
  return g;
}

export function buildGodRays3D(theme: SkyWorldTheme): THREE.Group {
  const g = new THREE.Group();
  if (theme.isNight) return g;

  const mat = new THREE.MeshBasicMaterial({
    color: theme.sunColor,
    transparent: true,
    opacity: 0.024,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const positions: Array<[number, number, number]> = [
    [-12, 24, -44],
    [8, 26, -54],
    [26, 28, -42],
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

// ============================================================================
// 9. ICONIC *SKY: CHILDREN OF THE LIGHT* LUMINOUS SKY-MANTAS (光鲲!)
// ============================================================================

export interface SkyMantaRig {
  root: THREE.Group;
  leftFin: THREE.Mesh;
  rightFin: THREE.Mesh;
  tail: THREE.Mesh;
  center: THREE.Vector3;
  radius: number;
  speed: number;
  phase: number;
}

export function buildSkyManta3D(
  center: THREE.Vector3,
  radius: number,
  speed: number,
  phase: number
): SkyMantaRig {
  const root = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: '#FFFDF6',
    emissive: new THREE.Color('#CBE8FF'),
    emissiveIntensity: 0.85,
    roughness: 0.25,
    side: THREE.DoubleSide,
  });
  const goldTrim = new THREE.MeshBasicMaterial({
    color: '#FFE8A3',
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
  });

  // Streamlined luminous manta torso
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.62, 12, 10), bodyMat);
  body.scale.set(1.15, 0.34, 2.3);
  root.add(body);

  // Graceful sweeping translucent wings
  const finShape = new THREE.Shape();
  finShape.moveTo(0, 0.9);
  finShape.quadraticCurveTo(1.8, 0.65, 3.1, -0.15);
  finShape.quadraticCurveTo(1.6, -0.75, 0, -1.05);
  finShape.closePath();
  const finGeo = new THREE.ShapeGeometry(finShape);
  finGeo.rotateX(-Math.PI / 2);

  const rightFin = new THREE.Mesh(finGeo, bodyMat);
  rightFin.position.set(0.35, 0, 0);
  const leftFin = new THREE.Mesh(finGeo, bodyMat);
  leftFin.scale.x = -1;
  leftFin.position.set(-0.35, 0, 0);
  root.add(rightFin, leftFin);

  // Long luminous flowing ribbon tail
  const tail = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 4.4), goldTrim);
  tail.rotation.x = -Math.PI / 2;
  tail.position.set(0, 0, -2.8);
  root.add(tail);

  return { root, leftFin, rightFin, tail, center, radius, speed, phase };
}

// ============================================================================
// 10. REDESIGNED GRACEFUL 3D SKY-CHILD (Arms, Eyes, Scarf, Star Cape, Feathered Wings!)
// ============================================================================

export interface SkyChildRig {
  root: THREE.Group;
  cape: THREE.Mesh;
  scarfL: THREE.Mesh;
  scarfR: THREE.Mesh;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  leftWing: THREE.Mesh;
  rightWing: THREE.Mesh;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  starHalo: THREE.Mesh;
}

export function buildSkyChild3D(bank: MaterialBank, capeTintHex?: string): SkyChildRig {
  const root = new THREE.Group();

  const robeMat = new THREE.MeshStandardMaterial({
    color: '#FAF1DF',
    roughness: 0.85,
  });
  const capeMat = new THREE.MeshStandardMaterial({
    color: capeTintHex ? new THREE.Color(capeTintHex) : new THREE.Color('#FFFFFF'),
    map: bank.textures.skyCape,
    emissive: new THREE.Color(capeTintHex || '#E3A842'),
    emissiveIntensity: 0.28,
    roughness: 0.78,
    side: THREE.DoubleSide,
  });
  const darkSkin = new THREE.MeshStandardMaterial({
    color: '#2B242B',
    roughness: 0.84,
  });

  // Legs
  const legGeo = new THREE.CapsuleGeometry(0.095, 0.38, 6, 10);
  const leftLeg = new THREE.Mesh(legGeo, darkSkin);
  leftLeg.position.set(-0.14, 0.34, 0);
  const rightLeg = new THREE.Mesh(legGeo, darkSkin);
  rightLeg.position.set(0.14, 0.34, 0);
  root.add(leftLeg, rightLeg);

  // Sculpted graceful arms (swing while walking & spread wide when gliding!)
  const armGeo = new THREE.CapsuleGeometry(0.075, 0.42, 6, 8);
  armGeo.translate(0, -0.22, 0);
  const leftArm = new THREE.Mesh(armGeo, robeMat);
  leftArm.position.set(-0.34, 1.32, 0);
  leftArm.rotation.z = 0.22;
  const rightArm = new THREE.Mesh(armGeo, robeMat);
  rightArm.position.set(0.34, 1.32, 0);
  rightArm.rotation.z = -0.22;
  root.add(leftArm, rightArm);

  // Tunic body
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.40, 0.98, 16), robeMat);
  body.position.y = 0.92;
  root.add(body);

  // Head + glowing diamond eyes + soft rounded teardrop hood
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 14), darkSkin);
  head.position.set(0, 1.54, -0.05);
  root.add(head);

  for (const ex of [-0.085, 0.085]) {
    const eye = new THREE.Mesh(new THREE.OctahedronGeometry(0.042), bank.lanternGlow);
    eye.position.set(ex, 1.56, -0.27);
    root.add(eye);
  }

  const hoodSphere = new THREE.Mesh(new THREE.SphereGeometry(0.31, 18, 16), robeMat);
  hoodSphere.scale.set(1.04, 1.08, 1.12);
  hoodSphere.position.set(0, 1.58, 0.04);
  const hoodTip = new THREE.Mesh(new THREE.ConeGeometry(0.21, 0.42, 16), robeMat);
  hoodTip.position.set(0, 1.84, 0.15);
  hoodTip.rotation.x = 0.56;
  root.add(hoodSphere, hoodTip);

  // Golden collar + flowing twin scarf tails
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.085, 10, 18), capeMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 1.38, 0.01);
  root.add(collar);

  const scarfGeo = new THREE.BoxGeometry(0.11, 0.78, 0.04);
  scarfGeo.translate(0, -0.39, 0);
  const scarfL = new THREE.Mesh(scarfGeo, robeMat);
  scarfL.position.set(-0.11, 1.38, 0.25);
  scarfL.rotation.x = 0.35;
  const scarfR = new THREE.Mesh(scarfGeo, robeMat);
  scarfR.position.set(0.11, 1.38, 0.25);
  scarfR.rotation.x = 0.45;
  root.add(scarfL, scarfR);

  const starHalo = new THREE.Mesh(new THREE.OctahedronGeometry(0.14), bank.lanternGlow);
  starHalo.position.set(0, 1.24, 0.34);
  root.add(starHalo);

  // Bell-flared pleated Star-Trimmed Cape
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

  // Radiant Feathered Translucent Starlight Wings
  const wingMat = new THREE.MeshBasicMaterial({
    map: bank.textures.lightWing,
    transparent: true,
    opacity: 0.94,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const wingGeo = new THREE.PlaneGeometry(2.45, 1.72);
  wingGeo.translate(1.15, 0, 0);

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
  return { root, cape, scarfL, scarfR, leftArm, rightArm, leftWing, rightWing, leftLeg, rightLeg, starHalo };
}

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

  const wGeo = new THREE.PlaneGeometry(0.92, 0.3);
  wGeo.translate(0.46, 0, 0);
  const rightWing = new THREE.Mesh(wGeo, mat);
  const leftWing = new THREE.Mesh(wGeo, mat);
  leftWing.scale.x = -1;
  root.add(rightWing, leftWing);

  return { root, leftWing, rightWing, orbitCenter: center, orbitRadius: radius, orbitSpeed: speed, phase, baseY: center.y };
}
