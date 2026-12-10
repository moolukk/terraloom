# TerraLoom

**Walkable floating sky worlds made from Nano Banana 3 layered PNGs — explore, call out light, cross portals, and conjure new spaces on the spot.**

*An open-source poetic 2.5D/3D floating-island sandbox inspired by **Sky: Children of the Light** and painted diorama art — zero API key required to play.*

**[Play Live on Vercel](https://terraloom-hazel.vercel.app/?lang=en)** · [中文说明](#中文简介) · [Quick Start](#quick-start) · [Agent Skill (`SKILL.md`)](./SKILL.md)

---

<p align="center">
  <img src="./docs/media/sky-autumn.jpg" width="49%" alt="Autumn Sky Valley — Walkable Floating Island" />
  <img src="./docs/media/sky-lightcall.jpg" width="49%" alt="Sky-Inspired Golden Light Call Shockwave" />
</p>
<p align="center">
  <img src="./docs/media/sky-sakura.jpg" width="49%" alt="Walking Through an Edge Portal into Sakura Sky Valley" />
  <img src="./docs/media/sky-conjure.jpg" width="49%" alt="Instant New Space Conjuring with Carved River" />
</p>

## What You Can Do

- **Walk & Glide Naturally From Frame One**
  Move the hand-painted **Sky-Child** traveler across floating islands with `WASD` / Arrow keys or by clicking/tapping anywhere. Full Y-sorting lets you walk behind cottages, windmills, trees, and across arched stone bridges, leaving stardust cape trails, water splash ripples, and proximity-lit lanterns as you pass.
- **Light Call (`Space` or Star Button)**
  Send out an expanding golden *Sky*-inspired light wave with a procedural pentatonic bell/harp chime (`Web Audio API`) that awakens nearby lanterns and cottages.
- **Step Through Glowing Sky-Portals**
  Walk into any luminous portal arch at the edge of an island (or click it) to pass through a cloud flash directly into another connected world:
  - **Autumn Sky Valley** (`autumn`) — golden floating valley with warm cottages, spinning windmill, drifting autumn leaves, and sunbeams
  - **Sakura Sky Valley** (`ghibli`) — painterly spring floating island with stone lanterns and drifting sakura petals
  - **Pixel Starlight** (`pixel`) — crisp 16-bit twilight island with fireflies
  - **Neon Rain Isle** (`cyber`) — atmospheric rain-lit neon street island with dedicated normal/depth maps
- **Conjure a New Space Anytime (`New Space` / `R`)**
  Generate a fresh walkable island layout, carved glowing river, and sky atmosphere in 0.3 seconds — or open `+` to conjure brand-new Nano Banana 3 transparent sprites and custom worlds with your own prompt.
- **Shape the Island Live**
  Carve luminous streams that bloom wildflowers along the banks, sprout cottages, windmills, bridges, trees, and stone lanterns directly underfoot, or rearrange anything on the fly.
- **Studio Drawer (On-Demand 3D & Game-Engine Export)**
  Keep the sky pure while exploring, or click **Studio** in the top-right corner to inspect the **3D Exploded Layer Stack**, **54,000-Tri WebGL Depth Mesh & Point Cloud**, **Depth / Normal Channels**, dynamic WebGL relighting, and one-click `.zip` export (**Godot 4 `.tscn`**, **Unity 2D**, **Phaser 3**).
- **Full EN / 中文 UI & Agent-Native Workflow**
  Auto-detects browser language with one-click `EN / 中` toggle (`?lang=en` / `?lang=zh`), drag-and-drop PNG/ZIP import, and [`SKILL.md`](./SKILL.md) + `npm run add-pack` so any AI coding agent can author and register new worlds.

---

## Quick Start

```bash
git clone https://github.com/moolukk/terraloom.git
cd terraloom
npm install
npm run dev
```

Open `http://localhost:5178/` in your browser. All 4 connected sky worlds, Light Call chimes, portals, New Space conjuring, and 3D Studio views work locally with zero API keys.

### Optional: Live Nano Banana 3 Generation in UI

Click **Studio → AI** (or `+` in the top-right) and enter your own Gemini API key (`gemini-nano-banana-3`) or OpenRouter key to conjure brand-new transparent RGBA sprites or worlds from a prompt. Keys stay strictly in your browser `localStorage`.

### Adding a New World Pack via CLI / Agent

```bash
node scripts/add-pack.mjs \
  --id winter \
  --name "Winter Sky Isle" \
  --dir ./raw_winter \
  --accent "#38BDF8" \
  --particles fireflies
```

See [`SKILL.md`](./SKILL.md) for the asset layout and prompt guidelines.

---

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite 6, Tailwind CSS v4
- **Rendering**: Custom WebGL shader pipeline (`src/engine/webglRelight.ts`) for tangent-space normal relighting and depth-displaced 220×124 3D mesh / point cloud + layered 2D canvas compositor (`src/components/IslandStage.tsx`)
- **Audio & Realms**: Procedural Web Audio pentatonic chime synthesizer (`src/engine/soundscape.ts`), connected Sky-Portal graph & 0.3s procedural space conjurer (`src/engine/skyRealms.ts`)
- **Persistence & Export**: IndexedDB multi-project store (`src/engine/projectStore.ts`) + JSZip game-engine exporter (`src/engine/exporter.ts`)

---

## 中文简介

**TerraLoom** 是一个开源的浏览器端可漫游浮空世界沙盒，结合了《光·遇》式诗意氛围、手绘浮空岛美术与 Nano Banana 3 原生透明图层（免 API Key 开箱即玩）：

- **自然漫游**：打开网页即进入阳光洒落的浮空岛，用 `WASD` / 方向键或点击地面即可操控星斗篷旅人穿梭在小屋、风车、石桥与树林之间，自带真实前后遮挡、星尘拖尾、踏水涟漪与走近自动点亮的石灯。
- **光之呼唤（`Space` 空格 / 星光按钮）**：向四周荡开金色半透明光波，并伴随 Web Audio 实时合成的五声音阶钟琴和弦，同时唤醒沿途灯光。
- **实体传送门串游 4 大世界**：走到岛屿边缘发光的传送门（或点击它），穿过云光转场直接抵达下一座浮空岛（暖秋浮空谷 ↔ 樱风春日谷 ↔ 像素星尘村 ↔ 雨夜霓虹岛）。
- **随手变出新空间（`变新空间` / `R`）**：0.3 秒即时重塑可漫游的浮空岛格局、流光溪流与天光氛围，也可随时手绘引水、种下建筑与树林，或接上 Nano Banana 3 提示词现场生成新世界。
- **纯净界面 + 按需工坊**：默认收起所有开发调试栏，点击右上角 **工坊（Studio）** 即可切换 `3D分层`、`54,000 面 WebGL 3D 网格 / 点云`、`深度 / 法线贴图` 及一键导出 **Godot 4 / Unity / Phaser** 游戏资产包。

## License

[MIT](./LICENSE)
