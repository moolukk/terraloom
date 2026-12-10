# TerraLoom

**Turn Nano Banana 3 layered PNGs + Depth/Normal maps into live, interactive 2.5D/3D worlds in the browser.**

*Open-source spatial studio for interactive interior staging, isometric world-building, real-time WebGL relighting, 3D depth-mesh inspection, and game-engine asset export — zero API key required to explore.*

**[Live Demo (Vercel)](https://terraloom-hazel.vercel.app/?lang=en)** · [中文说明](#中文简介) · [Quick Start](#quick-start) · [Agent Skill (`SKILL.md`)](./SKILL.md)

---

<p align="center">
  <img src="./docs/media/living-room-orig.jpg" width="49%" alt="Photorealistic Living Room Original" />
  <img src="./docs/media/glow-balls.jpg" width="49%" alt="Throwing Glowing Physics Balls with Live WebGL Relighting" />
</p>
<p align="center">
  <img src="./docs/media/living-room-lamp-right.jpg" width="49%" alt="Lamp Lighting Oak Wall Paneling in Natural Daylight" />
  <img src="./docs/media/showcase-preview.jpg" width="49%" alt="Isometric Worlds and 3D Depth Mesh" />
</p>

## What It Does

Most AI image demos stop at static PNG cutouts or a single relighting filter. **TerraLoom** connects Nano Banana 3's native RGBA decomposition and PBR maps into one interactive spatial canvas (full **EN / 中文** UI with auto-detection):

- **Play Mode (Turn Any Scene Into a Playable Mini-Game)**
  Click **Play** to drop a lantern-carrying explorer into any room or island. Walk with `WASD` / Arrow keys or tap anywhere on mobile — full Y-sorting lets you walk *behind* the coffee table, sofa, cottages, and trees while your hand lantern lights up walls and floors in real time.
- **Physics Glow Balls (Throw Luminous Orbs Into a Real Photo)**
  Click **Glow Balls** and flick-throw colorful physics spheres across the sunlit living room or floating islands. Each bouncing sphere emits a real-time WebGL normal-mapped point light across the limewash wall, woven jute rug, and oak paneling.
- **Draggable Lamps That Carry Real Light + Interior Swaps & Daylight Arc**
  In **Real Interior Studio**, every piece of furniture (including swappable Boucle / Olive Linen sofas, Brass Arc / Akari Paper lamps, and Olive Tree / Fiddle-Leaf Fig) is a 1:1 transparent RGBA layer over an inpainted empty room + empty-room normal map. Drag any lamp and its warm light follows live in bright daylight; scrub the **Daylight** arc slider to shift sunlight across the room.
- **5 Built-In Worlds (Zero API Key Needed)**
  - **Real Interior Studio (`loft`)** — Eye-level architectural living room with 5 independent RGBA furniture layers + bound daylight lamp lighting
  - **Autumn Valley (`autumn`)** — Frameless floating painterly island with interactive river carving, chimney smoke, and autumn leaves
  - **Ghibli Spring (`ghibli`)** — Sunlit watercolor floating island with drifting sakura petals
  - **16-bit Pixel Village (`pixel`)** — Crisp nearest-neighbor pixel island with fireflies
  - **Neon Rain Alley (`cyber`)** — Rainy cyberpunk street block with dedicated normal/depth maps and bound street lamps
- **Interactive World-Building & Physics**
  - Click-to-place sprites with spring pop-in, Y-sorting, pixel-accurate alpha picking, scale, horizontal flip, undo (`⌘Z`), and ambient wind sway.
  - **Water Carving Brush**: draw glowing rivers across floating islands with auto-blooming shorelines.
- **Real-Time WebGL 3D & PBR Inspector**
  - **3D Exploded Layer Stack** (`3D分层`): orbit the stacked terrain, PBR maps, water, transparent sprites, and atmosphere layers.
  - **54,000-Tri WebGL Depth Mesh & Point Cloud** (`3D网格`): real-time depth-displaced 3D surface mesh with orbit & zoom.
  - **Depth & Normal Channels** (`深度` / `法线`) + interactive Spotlight / Chiaroscuro mode.
- **Zero-Key Local Import & Game Engine Export**
  - Drag and drop any transparent PNG, terrain, normal/depth map, or exported `.zip` directly onto the viewport.
  - One-click `.zip` export with tight-trimmed RGBA sprites, PBR maps, **Godot 4 `.tscn`** (`y_sort_enabled = true`), **Unity 2D metadata**, and **Phaser 3 scene JSON**.
- **Agent-Native Workflow (`SKILL.md`)**
  - Includes a zero-dependency CLI (`npm run add-pack`) and [`SKILL.md`](./SKILL.md) so any AI coding agent can generate, auto-trim, and register a brand-new world pack without touching React code.

---

## Quick Start

```bash
git clone https://github.com/moolukk/terraloom.git
cd terraloom
npm install
npm run dev
```

Open `http://localhost:5178/` in your browser. Everything works locally out of the box.

### Adding Your Own World Pack (CLI / Agent)

```bash
node scripts/add-pack.mjs \
  --id winter \
  --name "Winter Village" \
  --dir ./raw_winter \
  --accent "#38BDF8" \
  --particles fireflies
```

See [`SKILL.md`](./SKILL.md) for the exact asset layout and prompt guidelines for your AI agent.

### Optional: Live Nano Banana 3 Generation in UI

Open the **AI** panel in the top-right pill and enter your own Gemini API key (`gemini-nano-banana-3`) or OpenRouter key to generate new transparent RGBA assets or decompose uploaded scenes directly in the browser. Keys stay in your browser `localStorage` only.

---

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite 6, Tailwind CSS v4
- **Rendering**: Custom WebGL shader pipeline (`src/engine/webglRelight.ts`) for tangent-space normal relighting, bound point lights, depth-displaced 220×124 3D mesh & point cloud + layered 2D canvas compositor (`src/components/IslandStage.tsx`)
- **Persistence & Export**: IndexedDB multi-project store (`src/engine/projectStore.ts`) + JSZip engine exporter (`src/engine/exporter.ts`)

## Current Limitations

- **2.5D normal relighting, not raytraced shadows**: moving lamps accurately illuminate walls, textures, and nearby objects using the room's normal map and soft spill, but do not cast hard dynamic shadows onto other furniture sprites.
- **Single-view 3D depth mesh**: extreme grazing orbit angles on flat rectangular rooms show standard depth-map stretching; floating islands look cleanest in 3D Mesh mode.

---

## 中文简介

**TerraLoom** 是一个开源的浏览器端 2.5D/3D 分层世界与实景空间工坊，把 Nano Banana 3 生成的原生透明 PNG 图层与深度/法线贴图变成可直接交互的活场景（免 API Key 开箱即玩）：

- **实景家装分层 + 全日光拖灯带光**：基于真实家装实拍拆解出空房底图、纯空房法线贴图与 5 个 1:1 像素对齐的透明家具层；拖动黄铜落地灯时，真实暖光在自然日光下同步照亮墙面、窗帘与木饰面，放多盏灯即多光源实时叠加。
- **5 套内置风格世界**：实景原木客厅、暖秋微缩岛、樱风春日谷、像素暮光村、赛博雨夜巷；支持点击种植建造、手绘引水成溪、自由新建/持久化多项目。
- **3D 空间与 PBR 检视**：支持 `3D分层` 立体拆层、`54,000 面 WebGL 3D 深度网格 / 点云`、`深度图 / 法线图` 实时切换。
- **零门槛导入导出 & Agent 原生接入**：支持网页直接拖入透明 PNG / `.zip`，一键导出 Godot 4 `.tscn` / Unity / Phaser 资产包，内置 [`SKILL.md`](./SKILL.md) 与 `scripts/add-pack.mjs`，可让任意 AI Agent 直接生成并注册新世界。

## License

[MIT](./LICENSE)
