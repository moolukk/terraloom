# TerraLoom

**Walk, glide, and build across stylized 3D Sky-inspired open towns & Nano Banana 3 layered floating worlds — live in the browser.**

*An open-source playable 3D open-town sandbox + Nano Banana 3 layered 2.5D/3D spatial studio inspired by **Sky: Children of the Light** and Studio Ghibli art — zero API key required to play.*

**[Play Live on Vercel](https://terraloom-hazel.vercel.app/?lang=en)** · **[中文体验版](https://terraloom-hazel.vercel.app/?lang=zh)** · [中文说明](#中文简介) · [Quick Start](#quick-start) · [Agent Skill (`SKILL.md`)](./SKILL.md)

---

<p align="center">
  <img src="./docs/media/true3d-autumn-town.jpg" width="49%" alt="Amberhill Windmill Town — 3D Plaza, Festoon Lanterns & Companions" />
  <img src="./docs/media/true3d-gliding-sky.jpg" width="49%" alt="Soaring on Feathered Light Wings Toward Sculpted Waterfall Sky Sanctuary" />
</p>
<p align="center">
  <img src="./docs/media/true3d-starlight-town.jpg" width="49%" alt="Starlight Dusk Town with UnrealBloom Lantern Strings & Companions" />
  <img src="./docs/media/sky-autumn.jpg" width="49%" alt="Nano Banana 3 Layered Floating-Island Diorama Studio" />
</p>

## What You Can Do

### 1. True Stylized 3D Open Town World (`Three.js` + Custom Ghibli / Sky Shaders)
- **4 Connected 3D Towns & Floating Sky Sanctuaries**
  - **Amberhill Windmill Town** — cobblestone fountain plaza with arcing water jets, overhead catenary festoon lantern strings, shuttered half-timbered townhouses with balconies & roof dormers, striped market stalls, walkable stone arch bridge, walk-through town gate, twin spinning windmills, and swinging bell tower.
  - **Sakura Terrace Town** (East Highlands) — elevated mountain town framed by curved-branch backlit Ghibli SSS trees.
  - **Sunharbor Lighthouse Town** (West Lakefront) — 21m rotating coastal lighthouse, wooden piers, and gently bobbing sailboats.
  - **Cloudspire Sky Sanctuaries** (North Sky) — sculpted rocky floating sky-islands with cascading animated waterfalls you can fly up to and land on.
- **Sky-Child Movement, Winged Gliding & Responsive Companions**
  - Walk/sprint (`WASD` / `Shift`), 360° orbit (`Drag`), scroll seamlessly between **First-Person (`V`)**, **Over-Shoulder**, and **Wide Aerial** views.
  - Press `F` or double-tap `Space` to unfold **feathered golden Starlight Wings** and soar past luminous **Sky-Mantas** and soaring birds over 26,000 interactive foot-parting wind-grass blades.
  - Tap `Space` (`Light Call`) to send out an expanding golden shockwave + pentatonic chime (`Web Audio API`) — **nearby strolling AI Sky-Child companions chime back** with their own pastel light spheres!
- **Live 3D World Building & Instant Atmosphere Remix**
  - Pick **House / Windmill / Tree / Lantern / Arch** in the bottom bar and click anywhere on the 3D hills or streets to sprout real 3D architecture with spring pop-in animation.
  - Switch live across **4 visual worlds** (`Autumn Valley`, `Sakura Highlands`, `Starlight Dusk`, `Neon Harbor`) or press `R` (`New Space`) to conjure a fresh valley seed instantly.

### 2. Nano Banana 3 Layered Island Studio (`Island Studio` Toggle)
- Click **Island Studio** in the top-right to switch anytime to the Nano Banana 3 layered 2.5D floating-island sandbox:
  - Native transparent RGBA layers, river carving brush, smooth `1.0×–2.8×` zoom-in follow camera, glowing edge portals, **3D Exploded Layer Stack**, **54,000-Tri WebGL Depth Mesh & Point Cloud**, **Depth / Normal Channels**, drag-and-drop PNG/ZIP import, optional live Gemini Nano Banana 3 generation, and one-click `.zip` export (**Godot 4 `.tscn`**, **Unity 2D**, **Phaser 3**).

---

## Quick Start

```bash
git clone https://github.com/moolukk/terraloom.git
cd terraloom
npm install
npm run dev
```

Open `http://localhost:5178/` in your browser. Everything works locally with zero API keys.

### Optional: Live Nano Banana 3 Generation & Agent Pack CLI

- Click **Island Studio → Studio → AI** to enter your own Gemini (`gemini-nano-banana-3`) or OpenRouter key (stored strictly in browser `localStorage`).
- See [`SKILL.md`](./SKILL.md) and `npm run add-pack` for agent-native world-pack authoring.

---

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite 6, Tailwind CSS v4
- **3D Open World**: Three.js (`EffectComposer` + `UnrealBloomPass` + `OutputPass`), procedural painterly textures & bump maps (`src/engine/skyWorld3d/textures.ts`), custom GLSL wind-grass / Ghibli SSS foliage / waterfall / horizon cloud-sea shaders (`src/engine/skyWorld3d/shaders.ts`), procedural 3D towns & Sky-Child/Sky-Manta rigs (`src/engine/skyWorld3d/builders.ts`)
- **2.5D Layered Studio**: Custom WebGL normal-relighting & depth-mesh pipeline (`src/engine/webglRelight.ts`), Web Audio pentatonic soundscape (`src/engine/soundscape.ts`), IndexedDB store & JSZip engine exporter

---

## 中文简介

**TerraLoom** 是一个开源的浏览器端 **真 3D 风格化开放城镇沙盒 + Nano Banana 3 分层浮空岛工坊**，融合了《光·遇》式诗意氛围与吉卜力手绘光影（免 API Key 开箱即玩）：

- **真 3D 开放城镇漫游与展翼飞行**：打开即置身于带悬链暖光灯串、弧形喷泉、旋转大风车、老虎窗百叶木屋、集市摊位、石拱桥与 7 孔高架水渠的 3D 城镇；支持 **第一视角 / 越肩漫游** 切换，按 `F` 或连按空格展开金色羽毛光翼，飞越 26,000 株随脚步拨开的交互风浪草海，与发光白光鲲一同飞上带动态瀑布的雕塑浮空圣殿。
- **光之呼唤与同伴回鸣**：按空格发出金色光波与五声音阶钟琴声，广场上自由漫步的星斗篷同伴会实时回鸣出各自颜色的光球波纹。
- **随手现场造镇 & 4 套画风秒切**：底部栏可直接点选木屋/风车/树林/路灯/城门，点击 3D 地面实时种下立体建筑；一键切换 **暖秋风车谷 / 樱风春日城 / 暮光星尘镇 / 雨夜浮空港**，按 `R` 即时重塑山谷。
- **一键切入 Nano Banana 3 浮空工坊**：点击右上角 **浮空工坊** 即可使用原生透明图层、引水成溪、`3D分层`、`54,000 面 WebGL 3D 深度网格 / 点云`、及一键导出 **Godot 4 / Unity / Phaser** 游戏资产包。

## License

[MIT](./LICENSE)
