import JSZip from 'jszip';
import type {
  LightingState,
  PlacedInstance,
  SpriteDefinition,
  StylePack,
  WaterStroke,
} from '../types/world';

async function fetchAsBlob(url: string): Promise<Blob> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to fetch asset: ${url}`);
  return res.blob();
}

function generateGodotTscn(
  style: StylePack,
  instances: PlacedInstance[],
  spriteDefs: SpriteDefinition[],
  stageWidth = 1344,
  stageHeight = 756
): string {
  const defMap = new Map(spriteDefs.map((d) => [d.kind, d]));
  const uniqueKinds = Array.from(new Set(instances.map((i) => i.kind)));

  const extLines: string[] = [];
  let extId = 1;
  const terrainExtId = extId++;
  extLines.push(`[ext_resource type="Texture2D" path="res://maps/terrain_${style.id}.jpg" id="${terrainExtId}"]`);

  const kindToExtId = new Map<string, number>();
  for (const kind of uniqueKinds) {
    const id = extId++;
    kindToExtId.set(kind, id);
    extLines.push(`[ext_resource type="Texture2D" path="res://sprites/${kind}.png" id="${id}"]`);
  }

  const nodeLines: string[] = [
    `[node name="TerraLoomIsland" type="Node2D"]`,
    ``,
    `[node name="TerrainBase" type="Sprite2D" parent="."]`,
    `position = Vector2(${stageWidth / 2}, ${stageHeight / 2})`,
    `texture = ExtResource("${terrainExtId}")`,
    ``,
    `[node name="YSortEntities" type="Node2D" parent="."]`,
    `y_sort_enabled = true`,
  ];

  const sorted = [...instances].sort((a, b) => a.y - b.y);
  sorted.forEach((inst, idx) => {
    const def = defMap.get(inst.kind);
    const id = kindToExtId.get(inst.kind);
    if (!id) return;
    const px = Math.round(inst.x * stageWidth);
    const py = Math.round(inst.y * stageHeight);
    const pivotY = def?.footPivot.y ?? 0.9;
    const scaleX = inst.flipX ? -inst.scale : inst.scale;
    const safeName = `${inst.kind}_${idx + 1}`.replace(/[^a-zA-Z0-9_]/g, '_');

    nodeLines.push(
      ``,
      `[node name="${safeName}" type="Sprite2D" parent="YSortEntities"]`,
      `position = Vector2(${px}, ${py})`,
      `scale = Vector2(${(scaleX * 0.35).toFixed(3)}, ${(inst.scale * 0.35).toFixed(3)})`,
      `texture = ExtResource("${id}")`,
      `offset = Vector2(0, ${Math.round((0.5 - pivotY) * 512)})`
    );
  });

  return [
    `[gd_scene load_steps=${extId} format=3]`,
    ``,
    ...extLines,
    ``,
    ...nodeLines,
    ``,
  ].join('\n');
}

export async function exportGameAssetPackZip(params: {
  style: StylePack;
  instances: PlacedInstance[];
  spriteDefs: SpriteDefinition[];
  waterStrokes: WaterStroke[];
  lighting: LightingState;
  compositeDataUrl?: string | null;
}): Promise<void> {
  const { style, instances, spriteDefs, waterStrokes, lighting, compositeDataUrl } = params;
  const zip = new JSZip();

  const mapsFolder = zip.folder('maps')!;
  const spritesFolder = zip.folder('sprites')!;
  const enginesFolder = zip.folder('engines')!;

  // 1. Maps (Terrain Color + Normal + Depth)
  const [terrainBlob, normalBlob, depthBlob] = await Promise.all([
    fetchAsBlob(style.terrainUrl),
    fetchAsBlob(style.normalUrl),
    fetchAsBlob(style.depthUrl),
  ]);
  mapsFolder.file(`terrain_${style.id}.jpg`, terrainBlob);
  mapsFolder.file('terrain_normal.png', normalBlob);
  mapsFolder.file('terrain_depth.png', depthBlob);

  // 2. All RGBA Sprites (core + custom)
  const exportedSprites: Array<{
    kind: string;
    label: string;
    category: string;
    file: string;
    footPivot: { x: number; y: number };
    windWeight: number;
    defaultWidthRatio: number;
  }> = [];

  for (const def of spriteDefs) {
    const url = def.customUrl || style.sprites[def.kind];
    if (!url) continue;
    try {
      const blob = await fetchAsBlob(url);
      const filename = `${def.kind}.png`;
      spritesFolder.file(filename, blob);
      exportedSprites.push({
        kind: def.kind,
        label: def.label,
        category: def.category,
        file: `sprites/${filename}`,
        footPivot: def.footPivot,
        windWeight: def.windWeight,
        defaultWidthRatio: def.defaultWidthRatio,
      });
    } catch (err) {
      console.warn('Skipped sprite in export:', def.kind, err);
    }
  }

  // 3. Universal Manifest
  const manifest = {
    generator: 'TerraLoom — Nano Banana 3 Isometric Asset Studio',
    exportedAt: new Date().toISOString(),
    stageDimensions: { width: 1344, height: 756, aspectRatio: '16:9' },
    style: {
      id: style.id,
      name: style.name,
      nameEn: style.nameEn,
      pixelated: Boolean(style.pixelated),
    },
    maps: {
      terrain: `maps/terrain_${style.id}.jpg`,
      normal: 'maps/terrain_normal.png',
      depth: 'maps/terrain_depth.png',
    },
    sprites: exportedSprites,
    instances: [...instances]
      .sort((a, b) => a.y - b.y)
      .map((inst, zOrder) => ({
        id: inst.id,
        kind: inst.kind,
        positionNorm: { x: Number(inst.x.toFixed(4)), y: Number(inst.y.toFixed(4)) },
        positionPx: { x: Math.round(inst.x * 1344), y: Math.round(inst.y * 756) },
        scale: inst.scale,
        flipX: Boolean(inst.flipX),
        ySortOrder: zOrder,
      })),
    waterStrokes,
    lighting,
  };

  zip.file('manifest.json', JSON.stringify(manifest, null, 2));

  // 4. Godot 4 .tscn scene
  enginesFolder.file(
    'godot_4_island.tscn',
    generateGodotTscn(style, instances, spriteDefs, 1344, 756)
  );

  // 5. Unity Sprite Atlas Metadata
  const unityMeta = {
    format: 'TerraLoom-Unity-2D-Isometric-v1',
    pixelsPerUnit: style.pixelated ? 32 : 100,
    filterMode: style.pixelated ? 'Point' : 'Bilinear',
    sprites: exportedSprites.map((s) => ({
      name: s.kind,
      path: s.file,
      pivot: { x: s.footPivot.x, y: Number((1 - s.footPivot.y).toFixed(3)) },
      sortingLayer: s.category,
      windSwayWeight: s.windWeight,
    })),
  };
  enginesFolder.file('unity_sprites_meta.json', JSON.stringify(unityMeta, null, 2));

  // 6. Phaser 3 Scene JSON
  const phaserScene = {
    key: `TerraLoom_${style.id}`,
    width: 1344,
    height: 756,
    pixelArt: Boolean(style.pixelated),
    terrainKey: `terrain_${style.id}`,
    objects: manifest.instances.map((i) => ({
      texture: i.kind,
      x: i.positionPx.x,
      y: i.positionPx.y,
      depth: i.positionPx.y,
      scale: i.scale,
      flipX: i.flipX,
    })),
  };
  enginesFolder.file('phaser_3_scene.json', JSON.stringify(phaserScene, null, 2));

  // 7. Composite preview PNG
  if (compositeDataUrl) {
    const base64 = compositeDataUrl.split(',')[1];
    if (base64) {
      zip.file('preview_composite.png', base64, { base64: true });
    }
  }

  zip.file(
    'README.txt',
    [
      'TerraLoom Game Asset Pack (Powered by Nano Banana 3)',
      '====================================================',
      `Style: ${style.name} (${style.nameEn})`,
      `Exported: ${new Date().toLocaleString()}`,
      '',
      'Contents:',
      '  - maps/terrain_*.jpg       : Clean 16:9 inpainted terrain base',
      '  - maps/terrain_normal.png  : OpenGL tangent-space Normal Map for 2D/3D relighting',
      '  - maps/terrain_depth.png   : Grayscale Depth/Height Map for parallax & mesh displacement',
      '  - sprites/*.png            : Tight-trimmed native RGBA PNG sprites with Foot Pivots',
      '  - manifest.json            : Universal scene + pivot + lighting manifest',
      '  - engines/godot_4_island.tscn  : Ready-to-open Godot 4 Y-sorted Node2D scene',
      '  - engines/unity_sprites_meta.json : Unity PPU & bottom-pivot import metadata',
      '  - engines/phaser_3_scene.json  : Phaser 3 depth-sorted scene layout',
    ].join('\n')
  );

  const blob = await zip.generateAsync({ type: 'blob' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `terraloom-${style.id}-asset-pack.zip`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(link.href), 5000);
}
