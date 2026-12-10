import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import {
  Compass,
  Eye,
  Feather,
  Home,
  Lamp,
  Landmark,
  Sparkles,
  Trees,
  User,
  Wand2,
  Wind,
} from 'lucide-react';
import {
  buildSkyDome,
  buildTerrainMesh,
  buildWaterSurface,
  getRiverCenterZ,
  getRoadMask,
  sampleTerrainHeight,
  sampleWalkableHeight,
  SKY_WORLD_THEMES,
  WATER_LEVEL,
  type BridgeSpan,
  type FloatingPlatform,
  type WorldStyleId,
} from '../engine/skyWorld3d/terrain';
import {
  buildAqueduct3D,
  buildBellTower3D,
  buildCloud3D,
  buildCottage3D,
  buildFloatingSkyIsland3D,
  buildFountain3D,
  buildGodRays3D,
  buildLanternString3D,
  buildLighthouse3D,
  buildMarketStall3D,
  buildSailboat3D,
  buildSkyBird3D,
  buildSkyChild3D,
  buildSkyManta3D,
  buildStoneArchBridge3D,
  buildStreetLantern3D,
  buildTownArchGate3D,
  buildTree3D,
  buildWindmill3D,
  createMaterialBank,
  type MaterialBank,
  type SkyBirdRig,
  type SkyChildRig,
  type SkyMantaRig,
} from '../engine/skyWorld3d/builders';
import { buildDenseInteractiveGrass, buildHorizonCloudSea } from '../engine/skyWorld3d/shaders';
import { createPainterlyTexturePack } from '../engine/skyWorld3d/textures';
import { skySound } from '../engine/soundscape';
import type { Lang } from '../i18n';

export type Spawn3DKind = 'walk' | 'cottage' | 'windmill' | 'tree' | 'lantern' | 'arch';

interface SkyWorld3DStageProps {
  styleId: WorldStyleId;
  worldSeed: number;
  callSignal: number;
  onConjureNewSpace: () => void;
  onTriggerLightCall: () => void;
  hideHint?: boolean;
  lang: Lang;
}

interface TownMarker {
  id: string;
  x: number;
  y: number;
  z: number;
  nameEn: string;
  nameZh: string;
  color: string;
}

interface PopAnim {
  obj: THREE.Object3D;
  targetScale: number;
  age: number;
}

interface SmokePuff3D {
  mesh: THREE.Mesh;
  origin: THREE.Vector3;
  age: number;
  speed: number;
}

export const SkyWorld3DStage: React.FC<SkyWorld3DStageProps> = ({
  styleId,
  worldSeed,
  callSignal,
  onConjureNewSpace,
  onTriggerLightCall,
  hideHint = false,
  lang,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const hudCanvasRef = useRef<HTMLCanvasElement>(null);

  const [perspective, setPerspective] = useState<'third' | 'first'>('third');
  const perspectiveRef = useRef<'third' | 'first'>('third');
  perspectiveRef.current = perspective;

  const [spawnTool, setSpawnTool] = useState<Spawn3DKind>('walk');
  const spawnToolRef = useRef<Spawn3DKind>('walk');
  spawnToolRef.current = spawnTool;

  const [isGlidingUi, setIsGlidingUi] = useState(false);
  const [statusHud, setStatusHud] = useState<{ areaEn: string; areaZh: string; alt: number }>({
    areaEn: 'Amberhill Windmill Town',
    areaZh: '琥珀山风车镇',
    alt: 0,
  });

  // Shared live refs for controls & animation loop
  const keysRef = useRef<Set<string>>(new Set());
  const dragRef = useRef<{ active: boolean; moved: boolean; lastX: number; lastY: number }>({
    active: false,
    moved: false,
    lastX: 0,
    lastY: 0,
  });
  const camZoomRef = useRef<number>(7.2); // smooth scroll zoom: 0 (1st-person) <-> 7.2 (over-shoulder) <-> 18 (aerial)
  const playerRef = useRef({
    x: 0,
    y: 3.0,
    z: 6.5,
    vy: 0,
    yaw: 0, // camera yaw (0 = facing north -Z across bridge into town!)
    charYaw: 0,
    pitch: 0.12,
    gliding: false,
    glideBoost: false,
    walkPhase: 0,
    wingOpen: 0,
  });

  const pulseRef = useRef<{ active: boolean; age: number; origin: THREE.Vector3 }>({
    active: false,
    age: 0,
    origin: new THREE.Vector3(),
  });
  const markerBoxesRef = useRef<Array<{ m: TownMarker; x: number; y: number; w: number; h: number }>>([]);
  const sceneHooksRef = useRef<{
    spawnAtPoint?: (clientX: number, clientY: number) => void;
    launchPulse?: () => void;
    toggleGlide?: () => void;
  }>({});
  const langRef = useRef<Lang>(lang);
  langRef.current = lang;

  // Trigger golden Light-Call wave from external signal
  useEffect(() => {
    if (callSignal > 0) {
      sceneHooksRef.current.launchPulse?.();
    }
  }, [callSignal]);

  // Main Three.js World Lifecycle (rebuilds cleanly on styleId or worldSeed change!)
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const theme = SKY_WORLD_THEMES[styleId] || SKY_WORLD_THEMES.autumn;
    const sharedTime = { value: 0 };
    const textures = createPainterlyTexturePack();
    const bank: MaterialBank = createMaterialBank(theme, textures, sharedTime);

    // 1) Renderer + Scene + Camera + UnrealBloom Post-Processing (Sky: Children of the Light soft luminous glow!)
    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = theme.isNight ? 1.12 : 1.06;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(theme.fogColor, theme.fogNear, theme.fogFar);

    const camera = new THREE.PerspectiveCamera(
      60,
      window.innerWidth / Math.max(1, window.innerHeight),
      0.2,
      460
    );

    const composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      theme.isNight ? 0.44 : 0.26, // Crisp vivid sky + dreamy golden glow strictly on lanterns, windows & wings!
      0.68,
      theme.isNight ? 0.74 : 0.92
    );
    composer.addPass(bloomPass);
    composer.addPass(new OutputPass());

    // 2) Studio Ghibli / Sky Atmospheric Lighting (Warm Golden Sun + Cool Periwinkle Shadows!)
    const hemi = new THREE.HemisphereLight(
      theme.hemiSky,
      theme.isNight ? '#2B2B5C' : '#6F7EB2',
      theme.hemiIntensity * 1.08
    );
    scene.add(hemi);

    // Subtle cool sky fill opposite the sun so shadowed facades glow softly instead of muddy grey
    const rimFill = new THREE.DirectionalLight(theme.isNight ? '#6E82D9' : '#B9D7FF', 0.42);
    rimFill.position.set(-theme.sunPos[0] * 0.6, 45, -theme.sunPos[2] * 0.6);
    scene.add(rimFill);

    const sun = new THREE.DirectionalLight(theme.sunColor, theme.sunIntensity);
    sun.position.set(...theme.sunPos);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 10;
    sun.shadow.camera.far = 280;
    const shExtent = 95;
    sun.shadow.camera.left = -shExtent;
    sun.shadow.camera.right = shExtent;
    sun.shadow.camera.top = shExtent;
    sun.shadow.camera.bottom = -shExtent;
    sun.shadow.bias = -0.0002;
    sun.shadow.normalBias = 0.065;
    scene.add(sun);
    scene.add(sun.target);

    // Warm player light aura so traveler softly illuminates nearby walls at dusk/night!
    const playerLight = new THREE.PointLight(theme.lanternGlow, theme.isNight ? 3.2 : 1.1, 18, 1.5);
    scene.add(playerLight);

    // 3) Sky Dome + Rolling Horizon Cloud Sea + Painterly Terrain + Cobblestone Plazas + 26,000 Interactive Grass + God-Rays!
    const sky = buildSkyDome(theme);
    scene.add(sky.mesh);

    const cloudSea = buildHorizonCloudSea(theme, sharedTime);
    scene.add(cloudSea);

    const { terrain: terrainMesh, cobbleOverlay } = buildTerrainMesh(theme, worldSeed, textures);
    scene.add(terrainMesh);
    scene.add(cobbleOverlay);

    const water = buildWaterSurface(theme);
    scene.add(water.mesh);

    const grass = buildDenseInteractiveGrass(theme, worldSeed);
    scene.add(grass.mesh);

    const godRays = buildGodRays3D(theme);
    scene.add(godRays);

    // Collections for live animation
    const bridges: BridgeSpan[] = [];
    const platforms: FloatingPlatform[] = [];
    const windmillRotors: THREE.Group[] = [];
    const floatingCrystals: THREE.Mesh[] = [];
    const swingingBells: THREE.Mesh[] = [];
    const lighthouseBeacons: THREE.Group[] = [];
    const fountainSprays: THREE.Group[] = [];
    const flutteringBanners: THREE.Mesh[] = [];
    const bobbingBoats: Array<{ mesh: THREE.Group; baseY: number; phase: number }> = [];
    const clouds: Array<{ mesh: THREE.Group; speed: number }> = [];
    const birds: SkyBirdRig[] = [];
    const mantas: SkyMantaRig[] = [];
    const companions: Array<{
      rig: SkyChildRig;
      centerX: number;
      centerZ: number;
      radiusX: number;
      radiusZ: number;
      speed: number;
      phase: number;
      replyPulse: THREE.Mesh;
      replyAge: number;
    }> = [];
    const smokePuffs: SmokePuff3D[] = [];
    const popAnims: PopAnim[] = [];
    const markers: TownMarker[] = [];

    const userGroup = new THREE.Group();
    scene.add(userGroup);

    // Helper to ground any 3D building onto terrain
    const placeOnTerrain = (obj: THREE.Object3D, x: number, z: number, ry = 0, yOff = 0) => {
      const y = sampleTerrainHeight(x, z, worldSeed) + yOff;
      obj.position.set(x, y, z);
      obj.rotation.y = ry;
      scene.add(obj);
      return y;
    };

    const smokeGeo = new THREE.SphereGeometry(0.42, 7, 7);
    const smokeMat = new THREE.MeshBasicMaterial({
      color: '#FFFFFF',
      transparent: true,
      opacity: 0.42,
    });
    const addChimneySmoke = (worldOrigin: THREE.Vector3) => {
      for (let k = 0; k < 2; k++) {
        const m = new THREE.Mesh(smokeGeo, smokeMat);
        m.position.copy(worldOrigin);
        scene.add(m);
        smokePuffs.push({
          mesh: m,
          origin: worldOrigin.clone(),
          age: k * 0.5,
          speed: 0.28 + Math.random() * 0.12,
        });
      }
    };

    // =========================================================================
    // TOWN 1: AMBERHILL WINDMILL TOWN (Hero Central Hillside Town, z = -18..-84)
    // =========================================================================
    const mainRiverZ = getRiverCenterZ(0, worldSeed);
    const mainBridgeY = 1.0;
    const mainBridge = buildStoneArchBridge3D(bank, 18.5, 5.8, 1.55);
    mainBridge.position.set(0, mainBridgeY, mainRiverZ);
    scene.add(mainBridge);
    bridges.push({
      x: 0,
      z: mainRiverZ,
      length: 18.5,
      width: 5.8,
      angle: 0,
      archHeight: 1.55,
      deckBaseY: mainBridgeY,
    });

    // Walk-through Grand Town Arch Gate right after crossing the river bridge!
    const gateZ = mainRiverZ - 12.2;
    const archGate = buildTownArchGate3D(bank);
    placeOnTerrain(archGate.group, 0, gateZ, 0);
    flutteringBanners.push(...archGate.banners);

    // Central Octagonal Plaza Fountain (0, -48) + 6 Colorful Striped Market Stalls
    const fountain = buildFountain3D(bank);
    placeOnTerrain(fountain.group, 0, -48, 0);
    fountainSprays.push(fountain.spray);

    const stallSpots: Array<[number, number, number]> = [
      [-8.5, -43.5, 0.55],
      [8.5, -43.5, -0.55],
      [-9.5, -51.5, 1.35],
      [9.5, -51.5, -1.35],
      [-6.5, -38.5, 0.3],
      [6.5, -38.5, -0.3],
    ];
    stallSpots.forEach(([sx, sz, rot], idx) => {
      placeOnTerrain(buildMarketStall3D(bank, idx), sx, sz, rot);
    });

    // Grand Bell Tower & Sky Sanctuary Spire rising on the north town acropolis (0, -76)
    const bell = buildBellTower3D(bank);
    const bellY = placeOnTerrain(bell.group, 0, -76, 0);
    floatingCrystals.push(bell.crystal);
    swingingBells.push(bell.bell);

    // Overhead Catenary Festoon Lantern Strings crisscrossing cozy rooftops across the Town Square!
    const festoonPairs: Array<[number, number, number, number]> = [
      [-11.5, -35.5, 11.5, -38.5],
      [-13.5, -42.0, 13.5, -44.0],
      [-12.5, -54.5, 12.5, -53.0],
      [-10.5, -62.5, 10.5, -63.5],
    ];
    festoonPairs.forEach(([x1, z1, x2, z2]) => {
      const y1 = sampleTerrainHeight(x1, z1, worldSeed) + 6.4;
      const y2 = sampleTerrainHeight(x2, z2, worldSeed) + 6.4;
      scene.add(
        buildLanternString3D(
          bank,
          new THREE.Vector3(x1, y1, z1),
          new THREE.Vector3(x2, y2, z2),
          1.75,
          6
        )
      );
    });

    // Sweeping Multi-Arch Stone Aqueduct framing the distant eastern hills!
    const aqueduct = buildAqueduct3D(bank, 7);
    placeOnTerrain(aqueduct, 48, -96, -0.32, -2.5);
    markers.push({
      id: 'town_main',
      x: 0,
      y: bellY + 24,
      z: -76,
      nameEn: theme.id === 'ghibli' ? 'Blossom Bell Town' : 'Amberhill Windmill Town',
      nameZh: theme.id === 'ghibli' ? '樱风钟楼城' : '琥珀山风车镇',
      color: theme.lanternGlow,
    });

    // Twin Towering Spinning Windmills overlooking the town!
    const wm1 = buildWindmill3D(bank, 0);
    placeOnTerrain(wm1.group, 20, -56, -0.42);
    windmillRotors.push(wm1.blades);

    const wm2 = buildWindmill3D(bank, 1);
    placeOnTerrain(wm2.group, -22, -62, 0.48);
    windmillRotors.push(wm2.blades);

    // 18 Clustered Terraced 3D Cottages & Two-Story Townhouses lining the streets & plaza!
    const townHouses: Array<[number, number, number, number]> = [
      // [x, z, rotY, variant]
      [-10.5, gateZ - 4.5, 0.35, 0],
      [10.5, gateZ - 4.5, -0.35, 1],
      [-15.5, -41, 0.72, 2],
      [15.5, -41, -0.72, 3],
      [-16.2, -49.5, 1.48, 0],
      [16.2, -49.5, -1.48, 1],
      [-14.0, -58.5, 0.95, 2],
      [14.0, -58.5, -0.95, 0],
      [-8.8, -66.0, 0.42, 3],
      [8.8, -66.0, -0.42, 1],
      [-23.5, -45.0, 1.1, 2],
      [23.5, -45.0, -1.1, 0],
      [-25.0, -54.0, 0.85, 1],
      [25.5, -66.0, -0.65, 3],
      [-17.5, -73.0, 0.52, 0],
      [17.5, -73.0, -0.52, 2],
      [-8.5, -83.0, 0.2, 1],
      [9.5, -83.0, -0.25, 3],
    ];
    townHouses.forEach(([hx, hz, ry, v], idx) => {
      const c = buildCottage3D(bank, v + (worldSeed % 4));
      const hy = placeOnTerrain(c.group, hx, hz, ry);
      if (idx % 3 === 0) {
        const chW = c.chimneyTop.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), ry);
        chW.add(new THREE.Vector3(hx, hy, hz));
        addChimneySmoke(chW);
      }
    });

    // Warm Street Lanterns lining the avenue & plaza!
    for (let z = 4; z >= -72; z -= 9.5) {
      if (Math.abs(z - mainRiverZ) < 10) continue;
      for (const side of [-1, 1]) {
        const lx = side * (z < -36 && z > -58 ? 7.8 : 4.2);
        placeOnTerrain(buildStreetLantern3D(bank), lx, z, side > 0 ? Math.PI : 0);
      }
    }

    // =========================================================================
    // TOWN 2: SAKURA HIGHLAND TOWN (East Mountain Terrace, x = +96, z = -54)
    // =========================================================================
    const sakuraGate = buildTownArchGate3D(bank);
    placeOnTerrain(sakuraGate.group, 78, -51, Math.PI / 2);
    flutteringBanners.push(...sakuraGate.banners);

    const wmSakura = buildWindmill3D(bank, 2);
    const wmSakuraY = placeOnTerrain(wmSakura.group, 108, -62, -0.7);
    windmillRotors.push(wmSakura.blades);

    const sakuraFountain = buildFountain3D(bank);
    placeOnTerrain(sakuraFountain.group, 96, -54, 0);
    fountainSprays.push(sakuraFountain.spray);

    const sakuraHouses: Array<[number, number, number, number]> = [
      [87, -45, 0.5, 1],
      [98, -42, -0.2, 0],
      [108, -46, -0.7, 2],
      [86, -62, 1.1, 3],
      [96, -67, 0.1, 0],
      [112, -54, -1.4, 1],
      [83, -55, 1.5, 2],
      [104, -71, -0.35, 3],
      [90, -73, 0.4, 1],
      [116, -64, -1.0, 0],
    ];
    sakuraHouses.forEach(([hx, hz, ry, v]) => {
      const c = buildCottage3D(bank, v + 1);
      placeOnTerrain(c.group, hx, hz, ry);
    });
    for (let x = 32; x <= 74; x += 14) {
      const rz = -48 - x * 0.06 + Math.sin(x * 0.05) * 3.5;
      placeOnTerrain(buildStreetLantern3D(bank), x, rz + 3.6, -Math.PI / 2);
    }
    markers.push({
      id: 'town_east',
      x: 108,
      y: wmSakuraY + 18,
      z: -62,
      nameEn: 'Sakura Terrace Town',
      nameZh: '樱风高台镇',
      color: '#FFB7D5',
    });

    // =========================================================================
    // TOWN 3: SUNHARBOR LIGHTHOUSE TOWN (West Lakefront, x = -80, z = -34)
    // =========================================================================
    const lh = buildLighthouse3D(bank);
    const lhY = placeOnTerrain(lh.group, -92, -46, 0.4);
    lighthouseBeacons.push(lh.beacon);

    // Wooden harbor piers over the turquoise lake + 5 bobbing sailboats!
    for (const pz of [-26, -38]) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(14, 0.45, 3.2), bank.timber);
      pier.position.set(-92, WATER_LEVEL + 0.55, pz);
      pier.castShadow = true;
      pier.receiveShadow = true;
      scene.add(pier);
      bridges.push({
        x: -92,
        z: pz,
        length: 3.2,
        width: 14,
        angle: 0,
        archHeight: 0,
        deckBaseY: WATER_LEVEL + 0.78,
      });
    }

    const boatCoords: Array<[number, number, number]> = [
      [-104, -22, 0.4],
      [-112, -35, -0.7],
      [-103, -44, 1.1],
      [-122, -28, 0.2],
      [-116, -16, -1.2],
    ];
    boatCoords.forEach(([bx, bz, ry], idx) => {
      const boat = buildSailboat3D(bank, idx);
      boat.position.set(bx, WATER_LEVEL + 0.08, bz);
      boat.rotation.y = ry;
      scene.add(boat);
      bobbingBoats.push({ mesh: boat, baseY: WATER_LEVEL + 0.08, phase: idx * 1.4 });
    });

    const harborHouses: Array<[number, number, number, number]> = [
      [-76, -24, 1.3, 0],
      [-72, -33, 1.5, 2],
      [-76, -42, 1.2, 1],
      [-83, -18, 0.7, 3],
      [-65, -28, 1.6, 0],
      [-67, -39, 1.4, 1],
      [-82, -52, 0.5, 2],
    ];
    harborHouses.forEach(([hx, hz, ry, v]) => {
      placeOnTerrain(buildCottage3D(bank, v + 2).group, hx, hz, ry);
    });
    for (let i = 0; i < 3; i++) {
      placeOnTerrain(buildMarketStall3D(bank, i + 1), -82, -28 - i * 5.2, Math.PI / 2);
    }
    markers.push({
      id: 'town_west',
      x: -92,
      y: lhY + 25,
      z: -46,
      nameEn: 'Sunharbor Lighthouse',
      nameZh: '晴港灯塔镇',
      color: '#7DD3FC',
    });

    // =========================================================================
    // LANDMARK 4: FLOATING 3D SKY-ISLANDS (Spread your wings & fly up to land!)
    // =========================================================================
    const skyIslandDefs: Array<[number, number, number, number]> = [
      [12, 26, -112, 13.5],
      [-36, 32, -98, 10.0],
      [56, 30, -104, 10.5],
    ];
    skyIslandDefs.forEach(([ix, iy, iz, ir], idx) => {
      const isle = buildFloatingSkyIsland3D(bank, ir, worldSeed + idx * 31);
      isle.position.set(ix, iy, iz);
      scene.add(isle);
      platforms.push({ x: ix, y: iy, z: iz, radius: ir });
    });
    markers.push({
      id: 'sky_sanctuary',
      x: 12,
      y: 35,
      z: -112,
      nameEn: 'Cloudspire Sky Sanctuary',
      nameZh: '云端浮空圣殿',
      color: '#FFE599',
    });

    // =========================================================================
    // FORESTS, GROVES, VOLUMETRIC CLOUDS & SOARING WHITE SKY-BIRDS
    // =========================================================================
    const treeCount = 175;
    for (let i = 0; i < treeCount; i++) {
      const a = (i * 2.39996 + worldSeed * 0.13) % (Math.PI * 2);
      const r = 14 + Math.sqrt(i / treeCount) * 145;
      const tx = Math.cos(a) * r;
      const tz = -42 + Math.sin(a) * r * 0.88;

      const ty = sampleTerrainHeight(tx, tz, worldSeed);
      if (ty < WATER_LEVEL + 0.8) continue;
      if (getRoadMask(tx, tz) > 0.25) continue;
      // Keep town plazas & building cores clear
      if (Math.hypot(tx, tz + 48) < 22) continue;
      if (Math.hypot(tx - 96, tz + 54) < 18) continue;
      if (Math.hypot(tx + 80, tz + 34) < 16) continue;
      if (Math.hypot(tx, tz - 6.5) < 9) continue;

      const isSakuraZone = tx > 48;
      const useSec = isSakuraZone ? i % 4 === 0 : i % 2 === 1;
      const tree = buildTree3D(bank, i + worldSeed, useSec);
      placeOnTerrain(tree, tx, tz, (i * 1.7) % (Math.PI * 2));
    }

    // Lush pocket trees framing the Main Town edges & spawn vista
    const accentTrees: Array<[number, number, boolean]> = [
      [-11, 2, false],
      [12, 1, true],
      [-17, -14, true],
      [16, -15, false],
      [-21, -33, false],
      [21, -34, true],
      [-31, -50, false],
      [31, -50, true],
      [-14, -79, true],
      [15, -79, false],
      [80, -40, false],
      [115, -42, false],
      [88, -76, false],
    ];
    accentTrees.forEach(([tx, tz, sec], idx) => {
      const ty = sampleTerrainHeight(tx, tz, worldSeed);
      if (ty > WATER_LEVEL + 0.4) {
        placeOnTerrain(buildTree3D(bank, idx * 9 + 3, sec), tx, tz, idx * 1.1);
      }
    });

    // Volumetric Drifting 3D Clouds high in the sky
    for (let i = 0; i < 24; i++) {
      const c = buildCloud3D(bank, 1.4 + (i % 4) * 0.65);
      c.position.set(
        ((i * 47) % 340) - 170,
        42 + (i % 5) * 8,
        ((i * 61) % 300) - 180
      );
      scene.add(c);
      clouds.push({ mesh: c, speed: 0.55 + (i % 3) * 0.25 });
    }

    // Flocks of Soaring White Sky-Birds circling above the towns & bell tower!
    const birdFlocks: Array<[number, number, number, number]> = [
      [0, 26, -54, 24],
      [96, 30, -54, 20],
      [-92, 24, -36, 22],
      [12, 42, -112, 18],
    ];
    birdFlocks.forEach(([bx, by, bz, br], fi) => {
      for (let b = 0; b < 4; b++) {
        const bird = buildSkyBird3D(
          new THREE.Vector3(bx, by + b * 1.4, bz),
          br + b * 2.2,
          0.32 + b * 0.04,
          fi * 1.7 + b * 1.5
        );
        scene.add(bird.root);
        birds.push(bird);
      }
    });

    // Luminous Swimming Sky-Mantas (光鲲) gliding gracefully overhead above the town & floating sanctuaries!
    const mantaSpecs: Array<[number, number, number, number, number]> = [
      [0, 32, -62, 34, 0.22],
      [22, 40, -104, 28, -0.26],
      [-32, 34, -76, 30, 0.19],
    ];
    mantaSpecs.forEach(([mx, my, mz, mr, spd], idx) => {
      const m = buildSkyManta3D(new THREE.Vector3(mx, my, mz), mr, spd, idx * 2.1);
      scene.add(m.root);
      mantas.push(m);
    });

    // 3 Friendly Strolling Glowing-Caped Companion Travelers around the Town Plaza!
    const compSpecs: Array<[string, number, number, number, number, number]> = [
      ['#8ED8FF', 0, -48, 7.6, 6.8, 0.34],
      ['#FFB3C6', 0, -48, 10.5, 9.2, -0.25],
      ['#C8B6FF', -2, -37, 4.5, 6.5, 0.42],
    ];
    compSpecs.forEach(([tint, cx, cz, rx, rz, spd], idx) => {
      const rig = buildSkyChild3D(bank, tint);
      rig.root.scale.setScalar(0.92);
      scene.add(rig.root);
      const replyMat = new THREE.MeshBasicMaterial({
        color: tint,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const replyPulse = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), replyMat);
      replyPulse.visible = false;
      scene.add(replyPulse);
      companions.push({
        rig,
        centerX: cx,
        centerZ: cz,
        radiusX: rx,
        radiusZ: rz,
        speed: spd,
        phase: idx * 2.2,
        replyPulse,
        replyAge: 2,
      });
    });

    // =========================================================================
    // 3D SKY-CHILD PROTAGONIST + EXPANDING GOLDEN LIGHT-CALL SPHERE + PARTICLES
    // =========================================================================
    const skyChild: SkyChildRig = buildSkyChild3D(bank);
    scene.add(skyChild.root);

    // Expanding translucent golden Light-Call shockwave sphere!
    const pulseMat = new THREE.MeshBasicMaterial({
      color: '#FFE79A',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const pulseSphere = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 18), pulseMat);
    pulseSphere.visible = false;
    scene.add(pulseSphere);

    // Ambient floating 3D petals / autumn leaves / starlight fireflies
    const ptCount = 260;
    const ptPositions = new Float32Array(ptCount * 3);
    const ptColors = new Float32Array(ptCount * 3);
    const ptVel: Array<[number, number, number]> = [];
    for (let i = 0; i < ptCount; i++) {
      ptPositions[i * 3] = (Math.random() - 0.5) * 120;
      ptPositions[i * 3 + 1] = 1 + Math.random() * 24;
      ptPositions[i * 3 + 2] = -40 + (Math.random() - 0.5) * 120;
      const col = new THREE.Color(theme.particleColors[i % theme.particleColors.length]);
      ptColors[i * 3] = col.r;
      ptColors[i * 3 + 1] = col.g;
      ptColors[i * 3 + 2] = col.b;
      ptVel.push([
        (Math.random() - 0.35) * 1.4,
        theme.isNight ? (Math.random() - 0.5) * 0.5 : -0.7 - Math.random() * 0.7,
        (Math.random() - 0.5) * 1.0,
      ]);
    }
    const ptGeo = new THREE.BufferGeometry();
    ptGeo.setAttribute('position', new THREE.BufferAttribute(ptPositions, 3));
    ptGeo.setAttribute('color', new THREE.BufferAttribute(ptColors, 3));
    const ptMat = new THREE.PointsMaterial({
      size: theme.isNight ? 0.42 : 0.34,
      vertexColors: true,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    const airPoints = new THREE.Points(ptGeo, ptMat);
    scene.add(airPoints);

    // Position player right on the sunlit Town Avenue centered on the curved cobblestone path!
    const pl = playerRef.current;
    pl.x = -1.8;
    pl.z = -31.5;
    pl.y = sampleWalkableHeight(pl.x, pl.z, 10, worldSeed, bridges, platforms).y;
    pl.vy = 0;
    pl.yaw = 0;
    pl.charYaw = Math.PI;
    pl.pitch = 0.14;
    pl.gliding = false;
    pl.glideBoost = false;
    setIsGlidingUi(false);

    // Hook interactive 3D spawning (click anywhere on terrain to sprout real 3D buildings/trees!)
    const raycaster = new THREE.Raycaster();
    let userSpawnCounter = 0;
    sceneHooksRef.current.spawnAtPoint = (clientX: number, clientY: number) => {
      const kind = spawnToolRef.current;
      if (kind === 'walk') return;
      const ndc = new THREE.Vector2(
        (clientX / window.innerWidth) * 2 - 1,
        -(clientY / window.innerHeight) * 2 + 1
      );
      raycaster.setFromCamera(ndc, camera);
      const hits = raycaster.intersectObject(terrainMesh, false);
      if (hits.length === 0) return;
      const pt = hits[0].point;
      if (pt.y < WATER_LEVEL + 0.15) return;

      userSpawnCounter++;
      let obj: THREE.Object3D;
      if (kind === 'cottage') {
        const c = buildCottage3D(bank, userSpawnCounter + worldSeed);
        obj = c.group;
      } else if (kind === 'windmill') {
        const wm = buildWindmill3D(bank, userSpawnCounter);
        windmillRotors.push(wm.blades);
        obj = wm.group;
      } else if (kind === 'tree') {
        obj = buildTree3D(bank, userSpawnCounter * 7 + worldSeed, userSpawnCounter % 2 === 1);
      } else if (kind === 'lantern') {
        obj = buildStreetLantern3D(bank);
      } else {
        const ag = buildTownArchGate3D(bank);
        flutteringBanners.push(...ag.banners);
        obj = ag.group;
      }

      obj.position.set(pt.x, pt.y, pt.z);
      obj.rotation.y = Math.atan2(playerRef.current.x - pt.x, playerRef.current.z - pt.z);
      obj.scale.setScalar(0.01);
      userGroup.add(obj);
      popAnims.push({ obj, targetScale: 1.0, age: 0 });
      skySound.playSprout();
    };

    const launchPulse = () => {
      pulseRef.current = {
        active: true,
        age: 0,
        origin: new THREE.Vector3(playerRef.current.x, playerRef.current.y + 1.2, playerRef.current.z),
      };
      skySound.playLightCall();
      // Nearby friendly AI Sky-Child companions joyfully chime back with their own golden light ripples!
      for (const c of companions) {
        const dist = Math.hypot(
          c.rig.root.position.x - playerRef.current.x,
          c.rig.root.position.z - playerRef.current.z
        );
        if (dist < 42) {
          c.replyAge = -0.28 - Math.random() * 0.35; // slight joyful echo delay
        }
      }
    };
    sceneHooksRef.current.launchPulse = launchPulse;

    const toggleGlide = () => {
      const p = playerRef.current;
      if (!p.gliding) {
        p.gliding = true;
        p.glideBoost = true;
        p.vy = Math.max(p.vy, 11.5);
        setIsGlidingUi(true);
        launchPulse();
      } else {
        p.glideBoost = !p.glideBoost;
        if (p.glideBoost) {
          p.vy = Math.max(p.vy, 8.8);
          skySound.playLightCall();
        }
      }
    };
    sceneHooksRef.current.toggleGlide = toggleGlide;

    // Resize listener
    const onResize = () => {
      const w = window.innerWidth;
      const h = Math.max(1, window.innerHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      composer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    // =========================================================================
    // 60 FPS RENDER & PHYSICS LOOP
    // =========================================================================
    let rafId = 0;
    let lastNow = performance.now();
    let hudFrame = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastNow) * 0.001);
      lastNow = now;
      const timeSec = now * 0.001;

      const p = playerRef.current;
      const keys = keysRef.current;

      // Keyboard camera turn
      if (keys.has('q')) p.yaw -= 1.75 * dt;
      if (keys.has('e')) p.yaw += 1.75 * dt;

      let fwd = 0;
      let strafe = 0;
      if (keys.has('w') || keys.has('arrowup')) fwd += 1;
      if (keys.has('s') || keys.has('arrowdown')) fwd -= 1;
      if (keys.has('d') || keys.has('arrowright')) strafe += 1;
      if (keys.has('a') || keys.has('arrowleft')) strafe -= 1;

      const sprinting = keys.has('shift');
      const holdingSpace = keys.has('space');
      if (p.gliding && fwd === 0) fwd = 0.78;

      const moving = Math.hypot(fwd, strafe) > 0.01;
      if (moving) {
        const len = Math.hypot(fwd, strafe);
        fwd /= len;
        strafe /= len;
        const speed = p.gliding ? (sprinting ? 27 : 20.5) : sprinting ? 14.5 : 8.8;
        const moveX = Math.sin(p.yaw) * fwd + Math.cos(p.yaw) * strafe;
        const moveZ = -Math.cos(p.yaw) * fwd + Math.sin(p.yaw) * strafe;

        const nx = Math.max(-185, Math.min(185, p.x + moveX * speed * dt));
        const nz = Math.max(-185, Math.min(185, p.z + moveZ * speed * dt));

        // Prevent walking deep underwater unless flying or on a bridge!
        const nextGround = sampleWalkableHeight(nx, nz, p.y, worldSeed, bridges, platforms);
        if (p.gliding || nextGround.onBridge || nextGround.onPlatform || nextGround.y > WATER_LEVEL - 0.35) {
          p.x = nx;
          p.z = nz;
        }

        // Smoothly rotate 3D Sky-Child toward movement direction!
        const targetCharYaw = Math.atan2(moveX, moveZ);
        let diff = targetCharYaw - p.charYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        p.charYaw += diff * Math.min(1, dt * 11);

        if (!p.gliding) {
          p.walkPhase += dt * (sprinting ? 12.5 : 8.8);
        }
      }

      // Vertical physics (ground + bridges + floating sky-islands + Sky gliding!)
      const groundInfo = sampleWalkableHeight(p.x, p.z, p.y, worldSeed, bridges, platforms);
      if (p.gliding || p.y > groundInfo.y + 0.05 || p.vy > 0) {
        if (p.gliding && (holdingSpace || p.glideBoost)) {
          const desiredY = Math.max(groundInfo.y + 22, 28) - p.pitch * 18;
          const lift = Math.max(-2.5, Math.min(13.0, (desiredY - p.y) * 1.8));
          p.vy += (lift - p.vy) * Math.min(1, dt * 3.8);
          if (p.y > 56) p.vy = Math.min(p.vy, 0);
        } else if (p.gliding) {
          p.vy = Math.max(-2.6, p.vy - 4.2 * dt);
        } else {
          p.vy -= 21.0 * dt;
        }
        p.y += p.vy * dt;
        if (p.y <= groundInfo.y) {
          p.y = groundInfo.y;
          p.vy = 0;
          if (p.gliding) {
            p.gliding = false;
            p.glideBoost = false;
            setIsGlidingUi(false);
          }
        }
      } else {
        p.y = groundInfo.y;
      }

      // Animate 3D Sky-Child Traveler (cape billow, legs, unfolding golden starlight wings!)
      skyChild.root.position.set(p.x, p.y, p.z);
      skyChild.root.rotation.y = p.charYaw + Math.PI;
      skyChild.root.visible = perspectiveRef.current === 'third' && camZoomRef.current > 1.3;

      const legSwing = moving && !p.gliding ? Math.sin(p.walkPhase) * 0.55 : 0;
      skyChild.leftLeg.rotation.x = legSwing;
      skyChild.rightLeg.rotation.x = -legSwing;
      skyChild.leftArm.rotation.x = p.gliding ? -0.35 : -legSwing * 0.7;
      skyChild.rightArm.rotation.x = p.gliding ? -0.35 : legSwing * 0.7;
      skyChild.leftArm.rotation.z = p.gliding ? 1.18 : 0.22;
      skyChild.rightArm.rotation.z = p.gliding ? -1.18 : -0.22;
      skyChild.cape.rotation.x = p.gliding
        ? 0.92 + Math.sin(timeSec * 8) * 0.08
        : moving
        ? 0.42 + Math.sin(p.walkPhase * 0.5) * 0.1
        : 0.22 + Math.sin(timeSec * 2.2) * 0.05;
      skyChild.scarfL.rotation.x = (p.gliding ? 1.15 : moving ? 0.65 : 0.3) + Math.sin(timeSec * 5.2) * 0.14;
      skyChild.scarfR.rotation.x = (p.gliding ? 1.2 : moving ? 0.72 : 0.36) + Math.cos(timeSec * 4.8) * 0.14;

      const targetWing = p.gliding ? 1 : 0;
      p.wingOpen += (targetWing - p.wingOpen) * Math.min(1, dt * 8);
      const wScale = Math.max(0.001, p.wingOpen * 1.25);
      const wingFlap = p.gliding ? Math.sin(timeSec * 7.5) * 0.24 : 0;
      skyChild.rightWing.scale.set(wScale, wScale, wScale);
      skyChild.leftWing.scale.set(-wScale, wScale, wScale);
      skyChild.rightWing.rotation.y = -0.35 + wingFlap;
      skyChild.leftWing.rotation.y = 0.35 - wingFlap;
      skyChild.starHalo.rotation.y = timeSec * 2.2;

      playerLight.position.set(p.x, p.y + 2.2, p.z);

      // Keep sun shadow frustum centered nicely near player so shadows stay razor-sharp everywhere!
      sun.position.set(p.x + theme.sunPos[0] * 0.85, theme.sunPos[1], p.z + theme.sunPos[2] * 0.85);
      sun.target.position.set(p.x, p.y, p.z);
      sun.target.updateMatrixWorld();

      // Update Camera (smooth Over-Shoulder <-> 1st-Person <-> Wide Aerial Glide)
      const isFirst = perspectiveRef.current === 'first';
      const targetDist = isFirst ? 0 : p.gliding ? Math.max(camZoomRef.current, 11.2) : camZoomRef.current;
      if (targetDist < 0.4) {
        const bob = moving && !p.gliding ? Math.sin(p.walkPhase) * 0.075 : 0;
        camera.position.set(p.x, p.y + 1.85 + bob, p.z);
        camera.lookAt(
          p.x + Math.sin(p.yaw) * Math.cos(p.pitch) * 20,
          p.y + 1.85 - Math.sin(p.pitch) * 20,
          p.z - Math.cos(p.yaw) * Math.cos(p.pitch) * 20
        );
      } else {
        const pitchClamped = Math.max(-0.35, Math.min(0.85, p.pitch));
        const camX = p.x - Math.sin(p.yaw) * Math.cos(pitchClamped) * targetDist;
        const camZ = p.z + Math.cos(p.yaw) * Math.cos(pitchClamped) * targetDist;
        const rawCamY = p.y + 2.1 + Math.sin(pitchClamped) * targetDist;
        const minCamY = sampleTerrainHeight(camX, camZ, worldSeed) + 1.1;
        camera.position.set(camX, Math.max(rawCamY, minCamY), camZ);
        camera.lookAt(
          p.x + Math.sin(p.yaw) * 4.5,
          p.y + 2.0,
          p.z - Math.cos(p.yaw) * 4.5
        );
      }

      // Animate Living World Elements!
      sharedTime.value = timeSec;
      sky.uniforms.uTime.value = timeSec;
      water.uniforms.uTime.value = timeSec;
      grass.uniforms.uTime.value = timeSec;
      grass.updateCenter(p.x, p.z, p.y);

      for (const r of windmillRotors) r.rotation.z -= dt * 0.65;
      for (const cr of floatingCrystals) {
        cr.rotation.y = timeSec * 1.4;
        cr.position.y = 23.0 + Math.sin(timeSec * 2.4) * 0.35;
      }
      for (const sb of swingingBells) {
        sb.rotation.z = Math.sin(timeSec * 1.8) * 0.14;
      }
      for (const mt of mantas) {
        const ang = timeSec * mt.speed + mt.phase;
        const mx = mt.center.x + Math.cos(ang) * mt.radius;
        const mz = mt.center.z + Math.sin(ang) * mt.radius;
        const my = mt.center.y + Math.sin(timeSec * 0.9 + mt.phase) * 2.8;
        mt.root.position.set(mx, my, mz);
        mt.root.rotation.y = mt.speed > 0 ? -ang : -ang + Math.PI;
        const wave = Math.sin(timeSec * 2.8 + mt.phase) * 0.32;
        mt.rightFin.rotation.z = wave;
        mt.leftFin.rotation.z = -wave;
        mt.tail.rotation.y = Math.sin(timeSec * 3.4 + mt.phase) * 0.25;
      }
      for (const c of companions) {
        const a = timeSec * c.speed + c.phase;
        const cx = c.centerX + Math.cos(a) * c.radiusX;
        const cz = c.centerZ + Math.sin(a) * c.radiusZ;
        const cy = sampleTerrainHeight(cx, cz, worldSeed);
        const dx = -Math.sin(a) * c.radiusX * c.speed;
        const dz = Math.cos(a) * c.radiusZ * c.speed;
        c.rig.root.position.set(cx, cy, cz);
        c.rig.root.rotation.y = Math.atan2(dx, dz) + Math.PI;
        const sw = Math.sin(timeSec * 6.5 + c.phase) * 0.42;
        c.rig.leftLeg.rotation.x = sw;
        c.rig.rightLeg.rotation.x = -sw;
        c.rig.cape.rotation.x = 0.32 + Math.sin(timeSec * 3.2 + c.phase) * 0.08;
        c.rig.scarfL.rotation.x = 0.45 + Math.sin(timeSec * 4.5 + c.phase) * 0.12;
        c.rig.scarfR.rotation.x = 0.52 + Math.cos(timeSec * 4.2 + c.phase) * 0.12;

        if (c.replyAge < 1.0) {
          c.replyAge += dt * 0.95;
          if (c.replyAge > 0 && c.replyAge < 1.0) {
            c.replyPulse.visible = true;
            c.replyPulse.position.set(cx, cy + 1.3, cz);
            c.replyPulse.scale.setScalar(0.8 + Math.pow(c.replyAge, 0.72) * 14.0);
            (c.replyPulse.material as THREE.MeshBasicMaterial).opacity =
              Math.pow(1 - c.replyAge, 1.5) * 0.28;
          } else {
            c.replyPulse.visible = false;
          }
        }
      }
      for (const lb of lighthouseBeacons) lb.rotation.y = timeSec * 0.45;
      for (const fs of fountainSprays) {
        fs.rotation.y = timeSec * 1.6;
        fs.position.y = Math.sin(timeSec * 6.0) * 0.14;
      }
      for (let i = 0; i < flutteringBanners.length; i++) {
        flutteringBanners[i].rotation.x = Math.sin(timeSec * 3.8 + i) * 0.16;
      }
      for (const b of bobbingBoats) {
        b.mesh.position.y = b.baseY + Math.sin(timeSec * 1.7 + b.phase) * 0.14;
        b.mesh.rotation.z = Math.sin(timeSec * 1.3 + b.phase) * 0.05;
      }
      for (const c of clouds) {
        c.mesh.position.x += c.speed * dt;
        if (c.mesh.position.x > 190) c.mesh.position.x = -190;
      }
      for (const bd of birds) {
        const ang = timeSec * bd.orbitSpeed + bd.phase;
        const bx = bd.orbitCenter.x + Math.cos(ang) * bd.orbitRadius;
        const bz = bd.orbitCenter.z + Math.sin(ang) * bd.orbitRadius;
        const by = bd.baseY + Math.sin(timeSec * 1.4 + bd.phase) * 1.8;
        bd.root.position.set(bx, by, bz);
        bd.root.rotation.y = -ang;
        const flap = Math.sin(timeSec * 9.5 + bd.phase) * 0.52;
        bd.rightWing.rotation.z = flap;
        bd.leftWing.rotation.z = -flap;
      }

      // Rising chimney smoke puffs
      for (const sp of smokePuffs) {
        sp.age = (sp.age + dt * sp.speed) % 1;
        sp.mesh.position.set(
          sp.origin.x + Math.sin(timeSec * 1.4 + sp.age * 4) * 0.65 + sp.age * 1.4,
          sp.origin.y + sp.age * 5.2,
          sp.origin.z + sp.age * 0.5
        );
        const sc = 0.5 + sp.age * 1.8;
        sp.mesh.scale.setScalar(sc);
      }

      // Spring pop-in animations for newly conjured 3D buildings/trees!
      for (let i = popAnims.length - 1; i >= 0; i--) {
        const pa = popAnims[i];
        pa.age = Math.min(1, pa.age + dt * 2.4);
        const t = pa.age;
        const s =
          t >= 1
            ? 1
            : Math.pow(2, -9 * t) * Math.sin(((t * 9 - 0.75) * 2 * Math.PI) / 3.2) + 1;
        pa.obj.scale.setScalar(Math.max(0.01, s * pa.targetScale));
        if (pa.age >= 1) popAnims.splice(i, 1);
      }

      // Expanding 3D Golden Light-Call Shockwave Sphere!
      if (pulseRef.current.active) {
        pulseRef.current.age += dt * 0.8;
        if (pulseRef.current.age >= 1) {
          pulseRef.current.active = false;
          pulseSphere.visible = false;
        } else {
          const a = pulseRef.current.age;
          pulseSphere.visible = true;
          pulseSphere.position.copy(pulseRef.current.origin);
          const rad = 1.2 + Math.pow(a, 0.72) * 34.0;
          pulseSphere.scale.setScalar(rad);
          pulseMat.opacity = Math.pow(1 - a, 1.5) * 0.36;
        }
      }

      // Floating 3D seasonal petals / leaves wrapping around player
      const posAttr = ptGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < ptCount; i++) {
        let px = posAttr.getX(i) + ptVel[i][0] * dt;
        let py = posAttr.getY(i) + ptVel[i][1] * dt;
        let pz = posAttr.getZ(i) + ptVel[i][2] * dt;
        if (px - p.x > 60) px -= 120;
        if (px - p.x < -60) px += 120;
        if (pz - p.z > 60) pz -= 120;
        if (pz - p.z < -60) pz += 120;
        if (py < p.y - 4) py = p.y + 18 + Math.random() * 8;
        if (py > p.y + 30) py = p.y + 2;
        posAttr.setXYZ(i, px, py, pz);
      }
      posAttr.needsUpdate = true;

      composer.render();

      // Update Region & Altitude HUD + Projected Crisp 3D Town Beacon Pills!
      hudFrame++;
      if (hudFrame % 12 === 0) {
        const alt = Math.max(0, Math.round(p.y - sampleTerrainHeight(p.x, p.z, worldSeed)));
        let areaEn = theme.nameEn;
        let areaZh = theme.nameZh;
        if (p.y > 22 && Math.hypot(p.x - 12, p.z + 112) < 35) {
          areaEn = 'Cloudspire Sky Sanctuary';
          areaZh = '云端浮空圣殿';
        } else if (p.x > 52) {
          areaEn = 'Sakura Terrace Town';
          areaZh = '樱风高台镇';
        } else if (p.x < -48) {
          areaEn = 'Sunharbor Lighthouse';
          areaZh = '晴港灯塔镇';
        }
        setStatusHud((prev) =>
          prev.areaEn === areaEn && prev.alt === alt ? prev : { areaEn, areaZh, alt }
        );
      }

      const hCanvas = hudCanvasRef.current;
      if (hCanvas) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const cw = Math.floor(window.innerWidth * dpr);
        const ch = Math.floor(window.innerHeight * dpr);
        if (hCanvas.width !== cw || hCanvas.height !== ch) {
          hCanvas.width = cw;
          hCanvas.height = ch;
        }
        const ctx = hCanvas.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, cw, ch);
          const boxes: Array<{ m: TownMarker; x: number; y: number; w: number; h: number }> = [];
          const vProj = new THREE.Vector3();

          for (const m of markers) {
            const dist = Math.hypot(m.x - p.x, m.z - p.z);
            if (dist < 22 || dist > 210) continue;
            vProj.set(m.x, m.y, m.z).project(camera);
            if (vProj.z > 1 || Math.abs(vProj.x) > 1.05 || Math.abs(vProj.y) > 1.05) continue;

            const sx = (vProj.x * 0.5 + 0.5) * cw;
            const sy = (0.5 - vProj.y * 0.5) * ch;
            const label = `✦ ${langRef.current === 'en' ? m.nameEn : m.nameZh} · ${Math.round(dist)}m`;

            ctx.save();
            ctx.font = `600 ${Math.round(11.5 * dpr)}px Inter, Noto Sans SC, sans-serif`;
            const tw = ctx.measureText(label).width;
            const pillW = tw + 20 * dpr;
            const pillH = 24 * dpr;
            const rx = sx - pillW / 2;
            const ry = sy - pillH / 2;
            ctx.fillStyle = 'rgba(15, 18, 28, 0.65)';
            ctx.beginPath();
            ctx.roundRect(rx, ry, pillW, pillH, pillH / 2);
            ctx.fill();
            ctx.strokeStyle = `${m.color}CC`;
            ctx.lineWidth = 1.2 * dpr;
            ctx.stroke();
            ctx.fillStyle = '#FFFFFF';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(label, sx, sy);
            ctx.restore();

            boxes.push({ m, x: rx / dpr, y: ry / dpr, w: pillW / dpr, h: pillH / dpr });
          }
          markerBoxesRef.current = boxes;
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      composer.dispose();
      renderer.dispose();
      textures.dispose();
    };
  }, [styleId, worldSeed]);

  // Keyboard Controls
  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (document.activeElement?.tagName === 'INPUT' || document.activeElement?.tagName === 'TEXTAREA') {
        return;
      }
      const k = e.key.toLowerCase();
      if (e.code === 'Space') {
        e.preventDefault();
        const p = playerRef.current;
        if (!p.gliding && p.vy === 0) {
          p.vy = 9.5;
          sceneHooksRef.current.launchPulse?.();
        } else {
          p.gliding = true;
          p.vy = Math.max(p.vy + 5.2, 8.5);
          setIsGlidingUi(true);
          skySound.playLightCall();
        }
        keysRef.current.add('space');
        return;
      }
      if (k === 'f') {
        e.preventDefault();
        sceneHooksRef.current.toggleGlide?.();
        return;
      }
      if (k === 'c') {
        e.preventDefault();
        sceneHooksRef.current.launchPulse?.();
        return;
      }
      if (k === 'v') {
        e.preventDefault();
        setPerspective((v) => (v === 'third' ? 'first' : 'third'));
        return;
      }
      if (['w', 'a', 's', 'd', 'q', 'e', 'shift', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        e.preventDefault();
        keysRef.current.add(k);
      }
    };
    const onUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        keysRef.current.delete('space');
        return;
      }
      keysRef.current.delete(e.key.toLowerCase());
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }, []);

  const handlePointerDown = (e: React.PointerEvent) => {
    // Clicking any distant Town Marker smoothly turns & launches wings straight toward that town!
    for (const box of markerBoxesRef.current) {
      if (
        e.clientX >= box.x &&
        e.clientX <= box.x + box.w &&
        e.clientY >= box.y &&
        e.clientY <= box.y + box.h
      ) {
        const p = playerRef.current;
        p.yaw = Math.atan2(box.m.x - p.x, -(box.m.z - p.z));
        p.gliding = true;
        p.glideBoost = true;
        p.vy = Math.max(p.vy, 11.5);
        setIsGlidingUi(true);
        sceneHooksRef.current.launchPulse?.();
        return;
      }
    }
    dragRef.current = { active: true, moved: false, lastX: e.clientX, lastY: e.clientY };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.lastX;
    const dy = e.clientY - dragRef.current.lastY;
    if (Math.hypot(dx, dy) > 3) dragRef.current.moved = true;
    dragRef.current.lastX = e.clientX;
    dragRef.current.lastY = e.clientY;
    playerRef.current.yaw += dx * 0.0048;
    playerRef.current.pitch = Math.max(
      -0.36,
      Math.min(0.72, playerRef.current.pitch + dy * 0.0038)
    );
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    const wasClick = dragRef.current.active && !dragRef.current.moved;
    dragRef.current.active = false;
    if (wasClick && spawnToolRef.current !== 'walk') {
      sceneHooksRef.current.spawnAtPoint?.(e.clientX, e.clientY);
    }
  };

  const handleWheel = (e: React.WheelEvent) => {
    const next = Math.max(0, Math.min(18, camZoomRef.current + e.deltaY * 0.008));
    camZoomRef.current = next;
    if (next < 0.8 && perspective !== 'first') setPerspective('first');
    else if (next >= 1.2 && perspective === 'first') setPerspective('third');
  };

  const buildTools: Array<{ id: Spawn3DKind; labelEn: string; labelZh: string; icon: React.ReactNode }> = [
    { id: 'walk', labelEn: 'Explore', labelZh: '漫游', icon: <Compass className="w-3.5 h-3.5" /> },
    { id: 'cottage', labelEn: 'House', labelZh: '木屋', icon: <Home className="w-3.5 h-3.5" /> },
    { id: 'windmill', labelEn: 'Windmill', labelZh: '风车', icon: <Wind className="w-3.5 h-3.5" /> },
    { id: 'tree', labelEn: 'Tree', labelZh: '树林', icon: <Trees className="w-3.5 h-3.5" /> },
    { id: 'lantern', labelEn: 'Lantern', labelZh: '路灯', icon: <Lamp className="w-3.5 h-3.5" /> },
    { id: 'arch', labelEn: 'Arch', labelZh: '城门', icon: <Landmark className="w-3.5 h-3.5" /> },
  ];

  const hintText =
    spawnTool !== 'walk'
      ? lang === 'en'
        ? 'Click anywhere on the 3D hills or town to sprout real 3D architecture · Drag to orbit'
        : '点击任意 3D 草地或街道即可现场种下立体建筑/风车 · 拖拽旋转视角'
      : lang === 'en'
      ? 'WASD walk · Drag orbit · F or double-Space to glide · Click any town beacon to fly there'
      : 'WASD 漫游城镇 · 拖拽 360° 环顾 · F 或连按空格展翼飞行 · 点击远处地标直接飞往';

  return (
    <div
      className={`fixed inset-0 z-10 select-none overflow-hidden ${
        spawnTool !== 'walk' ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing'
      }`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onWheel={handleWheel}
    >
      <div ref={containerRef} className="w-full h-full" />
      <canvas
        ref={hudCanvasRef}
        className="pointer-events-none fixed inset-0 w-full h-full z-20"
      />

      {/* Top-center Poetic Hint Pill */}
      {!hideHint && (
        <div className="pointer-events-none fixed top-4 left-1/2 -translate-x-1/2 z-30 glass-pill px-4 py-1.5 rounded-full text-[11px] font-medium text-white/90">
          {hintText}
        </div>
      )}

      {/* Bottom-left Subtle Live Region & Altitude Pill */}
      <div className="pointer-events-none fixed bottom-5 left-5 z-30 glass-pill h-8 px-3 rounded-full flex items-center gap-2 text-[11px] font-medium text-white/85">
        <Compass className="w-3.5 h-3.5 text-amber-200" />
        <span>{lang === 'en' ? statusHud.areaEn : statusHud.areaZh}</span>
        {statusHud.alt > 2 && (
          <>
            <span className="text-white/30">·</span>
            <span className="font-mono text-amber-200">{statusHud.alt}m</span>
          </>
        )}
      </div>

      {/* Bottom-center Minimal True-3D Game & Live Crafting Hotbar */}
      <div
        className="fixed bottom-4 left-1/2 -translate-x-1/2 z-30 glass-pill flex items-center gap-1.5 px-2.5 py-1.5 rounded-2xl max-w-[96vw]"
        onPointerDown={(e) => e.stopPropagation()}
      >
        {/* Perspective + Flight + Light Call */}
        <button
          onClick={() => {
            setPerspective((p) => {
              const next = p === 'third' ? 'first' : 'third';
              camZoomRef.current = next === 'first' ? 0 : 7.2;
              return next;
            });
          }}
          className="h-9 px-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-medium flex items-center gap-1.5 transition cursor-pointer"
          title={lang === 'en' ? 'Switch Over-Shoulder / First-Person (V)' : '切换越肩漫游 / 第一视角 (V)'}
        >
          {perspective === 'first' ? (
            <Eye className="w-3.5 h-3.5 text-amber-200" />
          ) : (
            <User className="w-3.5 h-3.5 text-amber-200" />
          )}
          <span className="hidden sm:inline">
            {perspective === 'first'
              ? lang === 'en'
                ? '1st Person'
                : '第一视角'
              : lang === 'en'
              ? 'Sky-Child'
              : '越肩漫游'}
          </span>
        </button>

        <button
          onClick={() => sceneHooksRef.current.toggleGlide?.()}
          className={`h-9 px-2.5 rounded-xl text-xs font-medium flex items-center gap-1.5 transition cursor-pointer ${
            isGlidingUi
              ? 'bg-sky-300 text-zinc-950 font-semibold shadow-sm'
              : 'bg-sky-300/20 hover:bg-sky-300/35 text-sky-100 border border-sky-300/35'
          }`}
          title={lang === 'en' ? 'Unfold Wings & Glide (F / Double-Space)' : '展开光翼飞行 (F / 连按空格)'}
        >
          <Feather className="w-3.5 h-3.5" />
          <span>
            {isGlidingUi
              ? lang === 'en'
                ? 'Soaring'
                : '滑翔中'
              : lang === 'en'
              ? 'Glide'
              : '展翼飞行'}
          </span>
        </button>

        <button
          onClick={() => {
            sceneHooksRef.current.launchPulse?.();
            onTriggerLightCall();
          }}
          className="h-9 px-2.5 rounded-xl bg-amber-300/20 hover:bg-amber-300/35 text-amber-100 border border-amber-300/35 text-xs font-medium flex items-center gap-1.5 transition cursor-pointer"
          title={lang === 'en' ? 'Light Call (Space / C)' : '光之呼唤 (空格 / C)'}
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span className="hidden md:inline">{lang === 'en' ? 'Call' : '光波'}</span>
        </button>

        <div className="w-px h-5 bg-white/15 mx-0.5" />

        {/* Live 3D Sprout / Build Tools */}
        <div className="flex items-center gap-1">
          {buildTools.map((bt) => {
            const active = spawnTool === bt.id;
            return (
              <button
                key={bt.id}
                onClick={() => setSpawnTool(bt.id)}
                title={lang === 'en' ? bt.labelEn : bt.labelZh}
                className={`h-9 px-2.5 rounded-xl text-xs font-medium flex items-center gap-1 transition cursor-pointer ${
                  active
                    ? 'bg-white text-zinc-950 font-semibold shadow-sm'
                    : 'text-white/75 hover:text-white hover:bg-white/10'
                }`}
              >
                {bt.icon}
                <span className="hidden lg:inline">{lang === 'en' ? bt.labelEn : bt.labelZh}</span>
              </button>
            );
          })}
        </div>

        <div className="w-px h-5 bg-white/15 mx-0.5" />

        {/* Conjure Fresh 3D Valley */}
        <button
          onClick={onConjureNewSpace}
          title={lang === 'en' ? 'Conjure a fresh 3D valley & sky (R)' : '一键变幻全新 3D 城镇山谷 (R)'}
          className="h-9 px-3 rounded-xl bg-gradient-to-r from-amber-300 via-amber-200 to-rose-200 hover:brightness-105 text-zinc-950 font-semibold text-xs flex items-center gap-1.5 shadow-sm transition cursor-pointer"
        >
          <Wand2 className="w-3.5 h-3.5" />
          <span>{lang === 'en' ? 'New Space' : '变新空间'}</span>
        </button>
      </div>
    </div>
  );
};
