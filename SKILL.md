---
name: terraloom-world-builder
description: Generate and register a new interactive 2.5D style pack (16:9 terrain + Normal/Depth PBR maps + tight-trimmed RGBA sprites) into TerraLoom using Nano Banana 3 or any image generator.
---

# TerraLoom Agent 工作流规范（给用户的 AI Agent 看）

当用户说「帮我用 TerraLoom 生成一个 XX 风格的新小镇 / 替换资产」时，Agent 只需完成以下 4 步，无需修改任何前端 React 代码：

## 1. 生成 16:9 地形基底 + PBR 贴图

在临时目录（例如 `./raw_<packId>/`）中生成：

- `terrain.jpg`（必填，16:9）：无树木、无建筑的干净 3/4 等距浮岛空地，留出可建造草地与河道。
  - 若希望与内置三套风格 **1:1 坐标对齐秒切**，请直接以 `public/assets/autumn/terrain.jpg` 作为参考图做 img2img 风格迁移，并加约束：`Keep exact 1:1 island silhouette, hills, waterfall, brook and camera angle`。
- `terrain_normal.png`（可选，16:9）：切线空间 RGB 法线图（默认平地 `#8080FF`），用于 WebGL 实时重打光。若与默认地形 1:1 对齐，可省略（自动复用 `shared/terrain_normal.png`）。
- `terrain_depth.png`（可选，16:9）：纯黑背景灰度深度/高度图，高处亮白、河道较暗。若与默认地形 1:1 对齐，可省略。

## 2. 生成透明 RGBA 游戏物件（1:1 PNG）

在同一目录生成原生透明背景（`alpha=0`）的 3/4 等距物件 PNG，保持一致的左上角斜射光照、无地面底座：

| 标准文件名 | 角色 | 默认特性 |
| --- | --- | --- |
| `cottage.png` | 民居建筑 | 自动炊烟 + 夜晚暖窗光 |
| `windmill.png` | 地标塔楼/风车 | 高建筑 Y-Sort |
| `bridge.png` | 跨河拱桥 | 左下→右上斜向 |
| `tree_primary.png` | 主景大树 | 自动微风摇曳 |
| `tree_secondary.png` | 副景高树 | 自动微风摇曳 |
| `rock_flower.png` | 石块与花丛 | 地面装饰 |
| `lantern.png` / `lamp.png` | 路灯/落地灯 | 可选绑定实时跟随点光源（`emitPointLight`），拖动灯具时自带光移动 |

> 也可以放任意自定义文件名（例如 `sofa.png`、`table.png`、`bakery.png`、`torii.png`），CLI 和网页拖拽导入均支持自动识别。

### 实景室内场景说明（如家装/展厅摄影）

如果要制作全画幅实景室内分层项目（参考内置「实景原木客厅」）：
1. 基于原始实拍图做空房修复得到无家具 `terrain.jpg`；
2. 基于**空房底图**生成 1:1 对齐的 `terrain_normal.png`（避免家具移走后墙面留下法线残影）与 `terrain_depth.png`；
3. 将每件独立家具抠成原生透明 PNG，并在配置里对灯具开启 `glowOffset.emitPointLight`，拖动灯具即可在自然日光下实时带光移动。

## 3. 一键裁切并注册进 TerraLoom

执行内置零依赖脚本（自动检测 RGBA 透明通道、紧致裁切透明留白、写入 `public/assets/packs.json`）：

```bash
node scripts/add-pack.mjs \
  --id winter \
  --name "冬夜雪村" \
  --dir ./raw_winter \
  --accent "#38BDF8" \
  --particles fireflies
```

若是像素风可追加 `--pixelated`。

## 4. 启动或刷新页面即可交互 & 导出

```bash
npm run dev
```

打开页面后，新风格会自动出现在顶部风格切换栏，立即继承所有能力：点击建造、引水生景、3D 法线重打光、3D 立体分层视图、以及一键导出 Godot 4 `.tscn` / Unity / Phaser 资产包。

> **免改代码快速方式**：如果不跑脚本，用户也可以直接在网页右上角点 **「导入」**，或直接把透明 PNG / 地形图 / 导出的 `.zip` 资产包拖进画布窗口。
