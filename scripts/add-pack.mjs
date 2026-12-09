#!/usr/bin/env node
/**
 * TerraLoom Agent CLI: Register a new style pack folder into public/assets/packs.json
 *
 * Usage:
 *   node scripts/add-pack.mjs --id winter --name "冬夜雪村" --dir ./raw_winter \
 *     [--accent "#3B82F6"] [--particles fireflies|leaves|sakura] [--pixelated]
 *
 * Expected files inside --dir:
 *   terrain.jpg (or terrain.png)    [required] 16:9 clean empty terrain base
 *   terrain_normal.png / .jpg       [optional] 1:1 tangent-space normal map (falls back to shared)
 *   terrain_depth.png / .jpg        [optional] 1:1 grayscale depth map (falls back to shared)
 *   *.png                           [optional] transparent RGBA sprites (canonical names:
 *                                   cottage, windmill, bridge, lantern, tree_primary,
 *                                   tree_secondary, rock_flower — or any custom sprite names!)
 */

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) {
        out[key] = true;
      } else {
        out[key] = next;
        i++;
      }
    }
  }
  return out;
}

// Pure Node zero-dependency RGBA PNG tight-trimmer
function trimPngIfRgba(srcPath, dstPath) {
  const buf = fs.readFileSync(srcPath);
  if (buf.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') {
    fs.copyFileSync(srcPath, dstPath);
    return { trimmed: false };
  }
  let pos = 8;
  let w = 0, h = 0, bd = 0, ct = 0;
  const idats = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.subarray(pos + 4, pos + 8).toString('ascii');
    const data = buf.subarray(pos + 8, pos + 8 + len);
    pos += 12 + len;
    if (type === 'IHDR') {
      w = data.readUInt32BE(0);
      h = data.readUInt32BE(4);
      bd = data[8];
      ct = data[9];
    } else if (type === 'IDAT') {
      idats.push(data);
    }
  }
  if (bd !== 8 || ct !== 6) {
    fs.copyFileSync(srcPath, dstPath);
    return { trimmed: false, w, h, colorType: ct };
  }

  const raw = zlib.inflateSync(Buffer.concat(idats));
  const stride = w * 4;
  const rows = [];
  let prev = Buffer.alloc(stride);
  let rpos = 0;
  for (let y = 0; y < h; y++) {
    const ft = raw[rpos++];
    const row = Buffer.from(raw.subarray(rpos, rpos + stride));
    rpos += stride;
    for (let i = 0; i < stride; i++) {
      const a = i >= 4 ? row[i - 4] : 0;
      const b = prev[i];
      const c = i >= 4 ? prev[i - 4] : 0;
      if (ft === 1) row[i] = (row[i] + a) & 0xff;
      else if (ft === 2) row[i] = (row[i] + b) & 0xff;
      else if (ft === 3) row[i] = (row[i] + ((a + b) >> 1)) & 0xff;
      else if (ft === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
        row[i] = (row[i] + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 0xff;
      }
    }
    prev = row;
    rows.push(row);
  }

  let minX = w, minY = h, maxX = 0, maxY = 0, zeroA = 0;
  for (let y = 0; y < h; y++) {
    const r = rows[y];
    for (let x = 0; x < w; x++) {
      const a = r[x * 4 + 3];
      if (a === 0) zeroA++;
      if (a > 16) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  const alphaZeroPct = Math.round((zeroA / (w * h)) * 100);
  if (minX >= maxX || minY >= maxY) {
    fs.copyFileSync(srcPath, dstPath);
    return { trimmed: false, w, h, alphaZeroPct };
  }

  const pad = 8;
  const sx = Math.max(0, minX - pad);
  const sy = Math.max(0, minY - pad);
  const ex = Math.min(w, maxX + 1 + pad);
  const ey = Math.min(h, maxY + 1 + pad);
  const tw = ex - sx;
  const th = ey - sy;

  const outRaw = Buffer.alloc(th * (1 + tw * 4));
  for (let y = 0; y < th; y++) {
    outRaw[y * (1 + tw * 4)] = 0;
    rows[sy + y].copy(outRaw, y * (1 + tw * 4) + 1, sx * 4, ex * 4);
  }

  const crcTable = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crcTable[n] = c >>> 0;
  }
  const crc32 = (b) => {
    let c = 0xffffffff;
    for (let i = 0; i < b.length; i++) c = crcTable[(c ^ b[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const makeChunk = (type, data) => {
    const lenBuf = Buffer.alloc(4);
    lenBuf.writeUInt32BE(data.length, 0);
    const typeBuf = Buffer.from(type, 'ascii');
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
    return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
  };

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(tw, 0);
  ihdr.writeUInt32BE(th, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const pngOut = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', zlib.deflateSync(outRaw, { level: 6 })),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
  fs.writeFileSync(dstPath, pngOut);
  return { trimmed: true, w: tw, h: th, alphaZeroPct };
}

const args = parseArgs(process.argv.slice(2));
if (!args.id || !args.dir) {
  console.error('Usage: node scripts/add-pack.mjs --id <packId> --name "<显示名称>" --dir <assetFolder>');
  process.exit(1);
}

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const srcDir = path.resolve(args.dir);
const packId = String(args.id).replace(/[^a-z0-9_-]/gi, '').toLowerCase();
const dstDir = path.join(root, 'public', 'assets', packId);
fs.mkdirSync(dstDir, { recursive: true });

const files = fs.readdirSync(srcDir);
const terrainFile = files.find((f) => /^terrain\.(jpg|jpeg|png|webp)$/i.test(f));
if (!terrainFile) {
  console.error('Missing terrain.jpg / terrain.png in', srcDir);
  process.exit(1);
}
fs.copyFileSync(path.join(srcDir, terrainFile), path.join(dstDir, terrainFile));

let normalUrl = '/assets/shared/terrain_normal.png';
const normalFile = files.find((f) => /^(terrain_)?normal\.(jpg|jpeg|png)$/i.test(f));
if (normalFile) {
  fs.copyFileSync(path.join(srcDir, normalFile), path.join(dstDir, normalFile));
  normalUrl = `/assets/${packId}/${normalFile}`;
}

let depthUrl = '/assets/shared/terrain_depth.png';
const depthFile = files.find((f) => /^(terrain_)?depth\.(jpg|jpeg|png)$/i.test(f));
if (depthFile) {
  fs.copyFileSync(path.join(srcDir, depthFile), path.join(dstDir, depthFile));
  depthUrl = `/assets/${packId}/${depthFile}`;
}

const sprites = {};
for (const f of files) {
  if (!f.toLowerCase().endsWith('.png')) continue;
  if (/^(terrain|normal|depth|terrain_normal|terrain_depth)\./i.test(f)) continue;
  const kind = path.basename(f, '.png').toLowerCase();
  const info = trimPngIfRgba(path.join(srcDir, f), path.join(dstDir, `${kind}.png`));
  sprites[kind] = `/assets/${packId}/${kind}.png`;
  console.log(`  sprite: ${kind}.png ->`, info);
}

const packsJsonPath = path.join(root, 'public', 'assets', 'packs.json');
const registry = JSON.parse(fs.readFileSync(packsJsonPath, 'utf8'));
const newEntry = {
  id: packId,
  name: args.name || packId,
  nameEn: args.nameEn || packId,
  tagline: args.tagline || '自定义风格',
  accent: args.accent || '#6366F1',
  accentSoft: '#EEF2FF',
  particleType: args.particles || 'fireflies',
  pixelated: Boolean(args.pixelated),
  terrainUrl: `/assets/${packId}/${terrainFile}`,
  normalUrl,
  depthUrl,
  sprites,
};

const existingIdx = registry.packs.findIndex((p) => p.id === packId);
if (existingIdx >= 0) registry.packs[existingIdx] = newEntry;
else registry.packs.push(newEntry);

fs.writeFileSync(packsJsonPath, JSON.stringify(registry, null, 2) + '\n');
console.log(`\nRegistered pack "${packId}" (${Object.keys(sprites).length} sprites) into public/assets/packs.json`);
