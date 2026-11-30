# bedrock-data

基于 Mojang 官方资源的 Minecraft 基岩版（Minecraft: Bedrock Edition）数据值、多语言译名、配方、方块状态与实体形态 3D 模型、Classic UI 组件库、多分辨率 3D/2D 图标生成项目，以及纯浏览器端材质包 / Add-On 渲染工坊。

- **在线预览**：https://shulker-studio.github.io/bedrock-data/
- **仓库地址**：https://github.com/Shulker-Studio/bedrock-data
- **开发指南**：[`AGENTS.md`](./AGENTS.md)
- **文档中心**：
  - [数据协议与 SDK API 参考（`docs/api.md`）](./docs/api.md)
  - [部署、CI 与本地运行指南（`docs/deployment.md`）](./docs/deployment.md)
  - [代码架构与模块索引（`docs/architecture.md`）](./docs/architecture.md)

---

## 在线站点与工坊

| 页面 | 说明 |
| --- | --- |
| **`index.html`** | 基岩版数据图鉴：检索方块、物品、药水与药箭、实体、状态效果、魔咒与生物群系；弹窗支持按需 3D 预览、方块状态与实体成年/幼年/变种切换、双向配方反查与直链分享，支持 `?embed=1` 嵌入 |
| **`pack.html`** | 材质包与 Add-On 渲染工坊：纯浏览器离线加载 `.mcpack` / `.mcaddon` / `.zip` 多包堆叠，兼容原版覆写与自定义 Add-On 方块/实体 `.geo.json`，折叠管理多状态与多形态，支持单张或批量多分辨率 ZIP 导出 |
| **`trims.html`** | 盔甲纹饰 3D 试衣间：支持全套纹饰、矿石调色板、皮革染色及副手物品切换，支持短链编码分享 |
| **`banner.html`** | 旗帜工坊：多层图案可视化编辑、纯 CSS 片段与基岩版指令生成 |
| **`text.html`** | 格式化文本工坊：`§` 样式实时预览与 JSON Tellraw 生成 |
| **`form.html`** | 表单 UI 工坊：`ActionFormData` / `MessageFormData` / `ModalFormData` 预览，导出 Script API JS/TS、LSE 与 Raw JSON |
| **`dev.html`** | 开发者与原生 UI 展厅：`sdk/*` 接口调试与 10 个 Classic UI Web Components 实时预览 |

---

## 快速上手

所有已构建资源发布在 `data` 分支（最新）与 `v<mcVersion>` 不可变 Tag（生产环境推荐锁定版本 Tag）。以 JSDMirror 为例：

- **数据根路径**：`https://cdn.jsdmirror.com/gh/Shulker-Studio/bedrock-data@data`
- **入口清单**：`meta.json`（完整 CDN 镜像表、全部 JSON 协议、Python 示例与纯 CSS 叠加用法见 [`docs/api.md`](./docs/api.md)）

### 1. 解析图标、数据值与贴图路径（`sdk/resolver.js`）

```html
<script type="module">
  import { createBedrockResolver } from "https://cdn.jsdmirror.com/gh/Shulker-Studio/bedrock-data@data/sdk/resolver.js";

  const bedrock = await createBedrockResolver();

  bedrock.iconUrl("minecraft:wool", 14, 128);                       // .../icons/128/red_wool.png
  bedrock.iconUrl("minecraft:potion", 43, 128);                     // .../icons/128/potion_wind_charged.png
  bedrock.iconUrl("minecraft:wooden_door", 0, 128, { type: "block" }); // .../icons/128/block/wooden_door.png
  bedrock.iconUrl("minecraft:creeper", 0, 256, { type: "entity" }); // .../icons/256/entity/creeper.png
  bedrock.texturePath("furnace", 0, "front");                       // "textures/blocks/furnace_front_off"
</script>
```

### 2. 引入原生基岩版 Classic UI 组件（`sdk/ui.js`）

```html
<link rel="stylesheet" href="https://cdn.jsdmirror.com/gh/Shulker-Studio/bedrock-data@data/sdk/overlays.css" />
<link rel="stylesheet" href="https://cdn.jsdmirror.com/gh/Shulker-Studio/bedrock-data@data/sdk/ui-components.css" />
<script type="module" src="https://cdn.jsdmirror.com/gh/Shulker-Studio/bedrock-data@data/sdk/ui.js"></script>

<mc-slot item="netherite_sword" damage="320" enchanted></mc-slot>
<mc-slot item="netherite_chestplate" trim="chestplate_gold" enchanted></mc-slot>
<mc-workstation kind="brewing"></mc-workstation>
```

---

## 分支与版本结构

| 分支 / Tag | 定位 | 内容 |
| --- | --- | --- |
| **`main`** | 纯生成器与站点源码 | `packages/`（跨端核心包）、`web/`（Vite + React 多页站点）、`scripts/`、`tests/`、`docs/` |
| **`data`** | 纯资源与 SDK 产物 | `meta.json`、`data/`（locales / `resolve-map.json` / `recipes.json` / `variants.json`）、`sdk/`、`icons/`、`textures/`、`overlays/`、`models/` |
| **`v*` Tag** | 不可变版本快照 | 打在 `data` 分支提交上，用于生产环境锁定版本与强缓存 |
| **`gh-pages`** | 在线预览静态站 | 由 `deploy-web.yml` 自动构建发布的静态页面 |

---

## 本地开发

需要 **Node.js >= 22.18**（直接基于原生 TypeScript 类型剥离运行）：

```bash
npm ci               # 安装依赖
npm run typecheck    # 校验全量核心包、脚本与前端类型
npm test             # 运行 Node 原生单元测试
npm run build:sdk    # 构建零依赖 ESM/CSS 运行时至 sdk-dist/
npm run build:data   # 下载官方资产并增量生成 data-dist/
npm run verify:data  # 校验 data-dist/ 协议与 50 MB 体积预算
npm run dev:web      # 启动本地热更新预览站（自动挂载 ./data-dist 为 /data）
npm run build:web    # 构建静态多页站点到 site-dist/
```

CLI 参数、增量缓存恢复及 GitHub Actions 配置请参阅 [`docs/deployment.md`](./docs/deployment.md)。

---

## 版权声明与 Mojang 归属说明

> **NOT AN OFFICIAL MINECRAFT PRODUCT. NOT APPROVED BY OR ASSOCIATED WITH MOJANG OR MICROSOFT.**
>
> 本项目并非 Minecraft 官方产品，未获得 Mojang AB 或 Microsoft 的批准，亦与 Mojang AB 或 Microsoft 没有任何关联。

### 上游官方资源来源

1. **[Mojang/bedrock-samples](https://github.com/Mojang/bedrock-samples)**：提供基岩版全部元数据、官方多语言译名、配方、全部 2D/方块/物品/实体贴图以及实体 3D 几何模型（渲染输出的所有贴图面均 100% 映射为基岩版官方贴图）。
2. **Minecraft: Java Edition 官方客户端资源**：仅用于补充基岩版未发布的原版方块 3D 放置几何与朝向定义（`blockstates/`、`models/`、`items/`）。

### 许可区分

- **源码部分（`main` / `gh-pages`）**：生成器源码、脚本与预览网页遵循 [LICENSE](./LICENSE)（ISC License）。
- **游戏资产与派生数据（`data` 分支）**：所有 Minecraft 贴图、渲染图标、官方译名与数据值相关知识产权归 **Mojang AB / Microsoft** 所有；使用时请遵守 [Minecraft Usage Guidelines](https://www.minecraft.net/en-us/usage-guidelines) 与 [Minecraft EULA](https://www.minecraft.net/en-us/eula)。
