# bedrock-data 架构设计与重构规范

> 本文档定义 `bedrock-data` 在 `refact` 分支推进的正式架构（`schemaVersion: 1`）。项目当前处于开发期，尚未发布正式 v1，本轮重构不背历史路径包袱，旨在建立统一、跨端、零冗余的资源解析与 3D 渲染管线。

---

## 目录

- [1. 概述与核心设计原则](#1-概述与核心设计原则)
- [2. main 分支目录架构](#2-main-分支目录架构)
- [3. data 分支产物规范（schemaVersion: 1）](#3-data-分支产物规范schemaversion-1)
- [4. 分支、Tag 与 CI/Release 机制](#4-分支tag-与-cirelease-机制)
- [5. 工程规范与质量护栏](#5-工程规范与质量护栏)
- [6. 分阶段重构路线图](#6-分阶段重构路线图)

---

## 1. 概述与核心设计原则

### 1.1 端到端统一管线

整个项目的核心是一条从 Minecraft 资源包到多端消费的统一管线，离线批渲染与在线网页实时预览共享同一套解析与 Three.js 渲染内核：

```text
资源来源（本地目录 / .mcpack / .zip / CDN）
   │
   ▼  [虚拟文件系统 PackFileSystem]  ── 抹平 node:fs、浏览器 Zip 与 HTTP CDN 差异
资源包解析器（@shulker-studio/bedrock-pack-parser）
   │  解析 blocks.json / terrain_texture.json / item_texture.json
   │  *.lang / *.geo.json / entity/*.json / recipes / TGA & PNG 贴图
   │  支持多包叠加覆盖（如：官方 bedrock-samples + 自定义材质包）
   ▼  [几何补全 + Scene IR 编译]
纯数据 3D 场景描述（Block3DModel / Entity3DModel / Sprite2DModel）
   │
   ├──► 离线批渲染宿主（scripts/data/batch-renderer.ts）──► 生成 data 分支 PNG + JSON
   └──► 网页实时视口（web/ + @shulker-studio/bedrock-renderer）          ──► 详情页交互 3D 预览 / 自定义材质包预览
```

### 1.2 核心约束

1. **不背历史兼容包袱**：`data` 分支直接启用 `schemaVersion: 1` 的规范化目录布局，彻底清理旧根目录平铺文件与过渡补丁。
2. **`main` 分支零游戏贴图资产**：将原提交在 `web/public/assets/trims3d/` 中的 Mojang 贴图移出 `main`，改为构建期从官方资源提取至 `data` 分支 `overlays/trims3d/`，随版本自动更新。
3. **单一真源与零重复文件**：消除重复的 `codec.js` 与 `trims3d/` 副本；跨端能力下沉至 `packages/`，不再出现 `web/` 通过深层相对路径导入 `src/assets/` 的耦合。
4. **严格单向依赖**：核心库零 Node `fs` 强绑定，离线脚本统一收口至 `scripts/`，取消顶层 `src/`。

---

## 2. main 分支目录架构

取消原有的顶层 `src/`，将 `main` 分支收敛为 **`packages/` + `web/` + `scripts/` + `tests/` + `docs/`** 五个职责正交的目录：

```text
bedrock-data/ (main 分支)
├── packages/                        # 【跨端核心库层】纯 TS 模块（零 node:fs 强耦合）
│   ├── schema/                      #   共享数据协议与 Scene IR 类型定义
│   │   └── index.ts
│   ├── codec/                       #   旗帜 & 盔甲纹饰 URL 紧凑编解码（唯一真源）
│   │   └── index.ts
│   ├── resolver/                    #   旧版 ID / Aux 解析 + 物品耐久计算
│   │   ├── durability.ts
│   │   ├── resolver.ts
│   │   └── index.ts
│   ├── pack-parser/                 #   资源包解析器（VFS / 多包叠加 / 贴图 / 几何 / IR 编译）
│   │   ├── vfs.ts                   #     PackFileSystem 接口 + LayeredFileSystem 多包叠加
│   │   ├── jsonc.ts                 #     支持 BOM 与注释的基岩版 JSON 解析
│   │   ├── image/
│   │   │   ├── tga.ts               #     纯 JS TGA 解码 & overlay/dyeable 通道合成
│   │   │   └── png.ts               #     跨端 PNG 编解码抽象
│   │   ├── bedrock/
│   │   │   ├── pack.ts              #     blocks.json / terrain_texture / item_texture / .lang 索引
│   │   │   ├── entityGeo.ts         #     .geo.json (1.8 / 1.12 / 1.16+) & entity/*.json 解析
│   │   │   ├── recipes.ts           #     行为包配方解析
│   │   │   ├── metadata.ts          #     vanilladata_modules 元数据与多语言构建
│   │   │   └── legacyItemMap.ts     #     扁平化映射表 + legacy-item-data.json
│   │   ├── geometry/
│   │   │   ├── javaModels.ts        #     Java blockstates / models / items 原版异形方块几何解析
│   │   │   ├── textureMapper.ts     #     几何面 -> 基岩版官方贴图映射
│   │   │   └── specialBlocks/       #     箱子 / 床 / 旗帜 / 头颅 / 栅栏玻璃板 / 基岩独占模型
│   │   ├── compiler.ts              #     编译生成标准 Scene IR
│   │   └── index.ts
│   ├── renderer/                    #   纯 Three.js 3D 渲染内核（仅依赖 three + @shulker-studio/bedrock-schema）
│   │   ├── textureCache.ts          #     URL / DataURL / RGBA 贴图加载与序列帧裁切
│   │   ├── geometry.ts              #     面片顶点、UV 旋转与内缩防渗色
│   │   ├── buildBlock.ts            #     Block3D IR -> THREE.Group（含 6 面贴图快速构方 + cargoBlock）
│   │   ├── buildEntity.ts           #     Entity3D IR（骨骼层级）-> THREE.Group
│   │   ├── shading.ts               #     Minecraft GUI 方向着色（静态烘焙 + 交互旋转实时更新）
│   │   ├── viewport.ts              #     WebGLRenderer / 相机 / 自动取景 / 拖拽旋转 / 多尺寸离屏输出 / dispose
│   │   └── index.ts
│   └── ui/                          #   Classic UI Web Components + CSS（按组件拆分）
│       ├── components/              #     10 个 Web Component 各一文件（slot / grid / tooltip / text / inventory /
│       │                            #     chest / workstation / book / hud / hotbar），仅依赖 lib/
│       ├── lib/                     #     10 个共享模块（config / runtime / format / dom / icons / slot / creative /
│       │                            #     recipes / samples / inventory-engine）
│       ├── styles/                  #     overlays.css（纯 CSS 叠加）+ ui-components.css（组件布局）
│       └── index.js                 #     唯一公开入口：重导出全部公共 API 并注册自定义元素
│
├── web/                             # 【在线预览站层】Vite + React + TS 多页站点
│   ├── index.html                   #   数据图鉴
│   ├── trims.html                   #   3D 盔甲纹饰试衣间
│   ├── banner.html                  #   旗帜工坊
│   ├── text.html                    #   基岩版 § 格式化文本预览
│   ├── form.html                    #   Script API & LSE 表单工坊
│   ├── dev.html                     #   开发者组件展厅与调试台
│   ├── public/                      #   仅保留站点自身静态资源（无 trims3d，无重复 codec.js）
│   └── src/
│       ├── entries/                 #   各页面挂载入口
│       ├── components/              #   ClassicShell / ItemDetailModal / PotionDetailModal / Mc3DViewer（按需懒加载）
│       ├── hooks/                   #   useSite.ts / useBedrockData.ts（统一 CDN 加载逻辑）
│       ├── lib/                     #   cdn.ts / formCodegen.ts / potionRecipes.ts
│       ├── pages/                   #   拆分 TrimsPage 3D 场景与 FormPage 子组件
│       ├── styles/                  #   拆分 classic.css（tokens / layout / components / pages）
│       └── types/                   #   CSS 变量类型扩展与 Web Components 类型声明
│
├── scripts/                         # 【构建与运维脚本层】数据生成、SDK 打包与 CI 脚本统一收口
│   ├── build-data.ts                #   CLI 主入口：拉取资源 -> 解析 -> 增量渲染 -> 导出 data-dist/
│   │                                #   （data/locales、resolve-map、recipes、meta.json 的导出内联在本文件）
│   ├── build-sdk.ts                 #   将 packages/{resolver,codec,ui,renderer} 打包为单文件 ESM/CSS
│   ├── data/                        #   build-data.ts 内部流水线模块
│   │   ├── node-vfs.ts              #     基于 node:fs 的 PackFileSystem 实现
│   │   ├── download-assets.ts       #     下载与缓存 Mojang/bedrock-samples 及 Java client.jar
│   │   ├── batch-renderer.ts        #     薄层 Puppeteer 宿主（注入 @shulker-studio/bedrock-renderer，单次 evaluate 出全档尺寸）
│   │   ├── sprite2d.ts              #     2D 图标纯 Node 侧最近邻缩放与染色
│   │   ├── incremental.ts           #     确定性 SHA-256 哈希计算与 prev-data 字节级复用
│   │   ├── export-overlays.ts       #     导出 glint / trims / trims3d / banner / ui 与原始 textures
│   │   ├── export-models.ts         #     导出轻量纯几何 JSON（models/blocks 与 models/entities）
│   │   ├── png-optimize.ts          #     PNG 无损压缩优化（RGBA / RGB / 调色板三选一，均为无损）
│   │   └── report.ts                #     覆盖率与审计统计
│   └── ci/                          #   GitHub Actions 辅助脚本
│       ├── check-version.sh         #     版本检测与不可变 Tag（v<ver> / v<ver>-r<N>）计算
│       ├── detect-chrome.sh         #     检测预装 Chrome/Edge
│       ├── fetch-prev-data.sh       #     拉取现有 data 分支用于增量复用
│       ├── publish-data.sh          #     推送 data 分支与可选打不可变 Tag
│       ├── sync-sdk.sh              #     仅同步 sdk/* 至 data 分支
│       └── deploy-web.sh            #     发布 site-dist/ 至 gh-pages 分支
│
├── tests/                           # 【测试层】Node 22 原生 node --test 单元测试
├── docs/                            # 【文档层】架构、API 与部署指南
├── .editorconfig
├── .gitattributes
├── package.json
├── tsconfig.json
├── tsconfig.web.json
└── vite.config.ts
```

### 2.1 基岩版几何边界说明

`@shulker-studio/bedrock-pack-parser` 通过 `PackFileSystem` 抽象文件读取，并在设计上明确区分基岩版资产的几何来源边界：

| 资源类型 | 基岩版资源包原生几何 | 解析策略 |
| --- | --- | --- |
| **原版实体 & Add-On 实体** | 完整提供（`models/entity/*.geo.json` + `entity/*.entity.json`） | 由 `@shulker-studio/bedrock-pack-parser` 直接解析生成 `Entity3DModel` |
| **自定义 Add-On 方块** | 完整提供（`models/blocks/*.geo.json`） | 由 `@shulker-studio/bedrock-pack-parser` 直接解析生成 `Block3DModel` |
| **原版标准六面体方块** | 由 `blocks.json` + `terrain_texture.json` 决定各面贴图 | 直接由贴图配置编译为标准 `16×16×16` 立方体 |
| **原版异形方块**（楼梯、门、火把、灯笼、箱子、床等） | 无独立几何文件（硬编码于基岩客户端） | 通过可插拔的 `GeometryProvider` 注入：离线构建时读取 Java `blockstates/`、`models/` 与 `specialBlocks`；网页端则从 `data` 分支 `models/blocks/` 读取纯几何后再贴入基岩贴图 |

### 2.2 模块单向依赖图

```mermaid
flowchart TD
    Schema["@shulker-studio/bedrock-schema (数据协议与 Scene IR)"]
    Codec["@shulker-studio/bedrock-codec (旗帜/纹饰编码)"]
    Resolver["@shulker-studio/bedrock-resolver (ID解析与耐久)"]
    Renderer["@shulker-studio/bedrock-renderer (Three.js 渲染内核)"]
    Parser["@shulker-studio/bedrock-pack-parser (资源包与几何解析)"]
    Ui["@shulker-studio/bedrock-ui (Web Components + CSS)"]
    Scripts["scripts/build-data.ts & build-sdk.ts"]
    Web["web/ (Vite + React 预览站)"]

    Codec --> Schema
    Resolver --> Schema
    Renderer --> Schema
    Parser --> Schema
    Parser --> Codec
    Ui --> Resolver

    Scripts --> Parser
    Scripts --> Renderer
    Scripts --> Resolver
    Scripts --> Codec
    Scripts --> Ui

    Web --> Schema
    Web --> Codec
    Web --> Resolver
    Web --> Renderer
    Web --> Ui
```

### 2.3 目标 `package.json` 脚本清单

| 脚本名 | 命令 | 用途 |
| --- | --- | --- |
| `build:sdk` | `node ./scripts/build-sdk.ts` | 将 `packages/{resolver,codec,ui,renderer}` 编译打包为零依赖浏览器 ESM/CSS 产物 |
| `build:data` | `node ./scripts/build-data.ts --auto-download --out ./data-dist --sizes 256,128,64,48` | 执行完整增量数据与多分辨率图标构建 |
| `dev:web` | `vite` | 启动前端热更新开发服务器（自动挂载本地 `/data`） |
| `build:web` | `vite build` | 构建前端多页站点至 `site-dist/` |
| `preview:web` | `vite preview` | 本地预览构建后的 `site-dist/` |
| `typecheck` | `tsc --noEmit && tsc -p tsconfig.web.json --noEmit` | 同时校验全量包、脚本与前端的类型安全 |
| `test` | `node --test tests/**/*.test.ts` | 运行 Node 22 原生 TypeScript 单元测试 |

---

## 3. data 分支产物规范（schemaVersion: 1）

### 3.1 目录布局

根目录仅保留自描述入口 `meta.json`，其余产物按职责分为六个一级目录：

```text
data 分支/
├── meta.json                        # 唯一根入口（schemaVersion: 1、MC 版本、路径清单、统计信息）
│
├── data/                            # 结构化 JSON（全部紧凑单行压缩输出）
│   ├── locales/
│   │   ├── zh_CN.json
│   │   ├── zh_TW.json
│   │   └── en_US.json
│   ├── resolve-map.json             # 旧版 ID / Aux / 贴图路径 / overlays 索引
│   ├── recipes.json                 # 合成与配方表
│   └── render-hashes.json           # 确定性增量渲染哈希清单
│
├── sdk/                             # 零依赖对外发布的浏览器/Node 运行时（由 build:sdk 产出）
│   ├── resolver.js
│   ├── durability.js
│   ├── codec.js
│   ├── ui.js
│   ├── overlays.css              # 纯 CSS 叠加（glint / trims / durability / stack / banner）
│   ├── ui-components.css         # 组件布局（背包/面板/Tooltip/HUD），需在 overlays.css 之后加载
│   └── renderer.js               # 纯 Three.js 渲染内核 ESM（external: three）
│
├── icons/                           # 预渲染成品 PNG（四档分辨率，统一扁平命名空间布局）
│   ├── 256/                         #   <ns>.png | block/<ns>.png | entity/<ns>.png
│   ├── 128/
│   ├── 64/
│   └── 48/
│
├── textures/                        # 原版 2D 贴图（PNG，供表单图标与实时 3D 渲染直接读取）
│   ├── blocks/
│   ├── items/
│   └── entity/
│
├── overlays/                        # 2D / 3D 叠加素材
│   ├── glint.png
│   ├── trims/                       # 2D 物品栏纹饰叠加
│   ├── trims3d/                     # 3D 试衣间盔甲/纹饰/调色板（由构建期自动导出）
│   ├── banner/
│   └── ui/
│
└── models/                          # 轻量纯几何 IR（仅引用 textures/ 相对路径，零 Base64）
    ├── blocks/                      # 仅存非标准立方体的异形方块（标准六面体由 resolve-map.textures 直接合成）
    └── entities/                    # 实体骨骼模型 IR
```

### 3.2 `meta.json` 自描述清单示例

`meta.json` 作为 `data` 分支的路径真相源，前端与 SDK 均通过读取其中的 `paths` 字段解析各资源位置：

```json
{
  "schemaVersion": 1,
  "bedrockVersion": "1.26.60.5",
  "dataRevision": 1,
  "rendererVersion": "v2",
  "generatedAt": "2026-11-30T00:00:00.000Z",
  "paths": {
    "locales": {
      "zh_CN": "data/locales/zh_CN.json",
      "zh_TW": "data/locales/zh_TW.json",
      "en_US": "data/locales/en_US.json"
    },
    "resolveMap": "data/resolve-map.json",
    "recipes": "data/recipes.json",
    "renderHashes": "data/render-hashes.json",
    "icons": {
      "48": "icons/48",
      "64": "icons/64",
      "128": "icons/128",
      "256": "icons/256"
    },
    "textures": "textures",
    "overlays": "overlays",
    "trims3d": "overlays/trims3d",
    "models": {
      "blocks": "models/blocks",
      "entities": "models/entities"
    },
    "sdk": {
      "resolver": "sdk/resolver.js",
      "durability": "sdk/durability.js",
      "codec": "sdk/codec.js",
      "ui": "sdk/ui.js",
      "overlaysCss": "sdk/overlays.css",
      "uiComponentsCss": "sdk/ui-components.css",
      "renderer": "sdk/renderer.js"
    }
  },
  "counts": {
    "block": 1466,
    "item": 1627,
    "entity": 131,
    "biome": 90,
    "effect": 38,
    "enchant": 42,
    "potionAux": 47,
    "itemVariants": 113,
    "recipes": 1769
  }
}
```

### 3.3 体积预算与 jsDelivr 50 MB 上限控制

旧扁平布局（`images_<size>/` + 根目录平铺 JSON）实测文件总字节为 **46.27 MB**，距 jsDelivr 50 MB 上限仅余 ~3.7 MB。`schemaVersion: 1` 新布局实测（MC 1.26.60.5，四档 48/64/128/256）：

| 目录 | 体积 | 说明 |
| --- | --- | --- |
| `icons/` | 29.21 MB → **25.5 MB** | 9,256 张 PNG；调色板编码上线后 256 档再降 ~30% |
| `models/` | 2.44 MB | 952 个异形方块 + 112 个实体骨骼几何（紧凑 JSON） |
| `data/` | 1.25 MB | locales / resolve-map / recipes / render-hashes（无缩进紧凑 JSON） |
| `textures/` | 0.85 MB | 1,861 张原版贴图 |
| `overlays/` | 0.12 MB | glint / trims / trims3d / banner / ui |
| `sdk/` | 0.26 MB | 7 个零依赖 ESM/CSS 产物 |
| **合计** | 34.14 MB → **约 30.5 MB** | 预算 32–37 MB 内，对 50 MB 上限余量充足 |

三项压缩策略：

1. **PNG 无损压缩**：`scripts/data/png-optimize.ts` 对每张 PNG 同时尝试 RGBA、RGB（完全不透明时省掉 alpha 通道）与索引调色板（1/2/4/8 bit + tRNS）三种编码，取最小者；仅在像素哈希变更时触发，不破坏增量复用。
2. **紧凑 JSON**：`data/locales/*.json`、`resolve-map.json`、`recipes.json`、`models/**` 均输出无缩进紧凑 JSON。
3. **几何按需最小化导出**：标准六面体方块不额外落盘 `models/blocks/<id>.json`，由前端/消费者直接读取 `resolve-map.json` 的贴图映射合成；`models/blocks/` 仅存异形方块几何。

> 注：`du` 统计会因 4 KB 块分配把小文件放大近一倍（旧布局 `du` 显示 72 MB、新布局 59 MB），体积预算一律以文件字节总数为准。

---

## 4. 分支、Tag 与 CI/Release 机制

### 4.1 分支与不可变 Tag 职责

| 分支 / Tag | 定位 | 可变性 | 更新时机 |
| --- | --- | --- | --- |
| **`main`** | 正式源码分支 | 受保护主干 | 各阶段验证通过并合入后 |
| **`refact`** | 当前统一重构开发分支 | 开发推进中 | 全部分阶段重构均在此分支完成 |
| **`data`** | 最新滚动资源产物频道 | 滚动前进 | ① 每日定时检测 MC 新版；② SDK 同步；③ 手动触发全量/增量更新 |
| **`gh-pages`** | 在线预览站点 | 滚动前进 | `web/**` 或 `packages/**` 变更时自动部署 |
| **`v<mcVersion>`**（如 `v1.26.70`） | 某 MC 版本首次正式数据快照 | **永久不可变** | 该 MC 版本首次发布时打在 `data` 分支对应提交上 |
| **`v<mcVersion>-r<N>`**（如 `v1.26.60-r2`） | 同 MC 版本下的架构/渲染/数据修订快照 | **永久不可变** | 已存在 `v<mcVersion>` 时，需要发布修订版则自动递增 `-rN` |

**Tag 不可变原则**：
- 禁止对已公开的 Tag 执行 `git push --force` 覆盖，防止 jsDelivr 长期缓存出现新旧文件混杂。
- 日常 `main` 调整渲染器、代码或修正少量数据时，默认只滚动更新 **`data` 分支**，不频繁打 Tag；仅在 MC 更新或确需固化版本时发布新 Tag（`v<mcVersion>` 或 `v<mcVersion>-r<N>`）。

### 4.2 三条解耦 GitHub Actions 工作流

| 工作流 | 触发条件 | 执行内容 | 预计耗时 |
| --- | --- | --- | --- |
| **`update-data.yml`** | 每日 `UTC 02:00` 定时检测 MC 新版；或 `workflow_dispatch`（可选 `version` / `force` / `publish_tag`） | 运行 `typecheck` + `test` + `scripts/build-data.ts`（增量复用），推送至 `data` 分支并按规则打不可变 Tag | 无图变更 ~30–60 秒；新版本增量约数分钟 |
| **`sync-sdk.yml`** | `main` 上仅改动 `packages/{ui,resolver,codec,renderer}/**` 或 `scripts/build-sdk.ts` | 不下载 Mojang 资源、不启动 Chrome，拉取 `data` 分支后执行 `npm run build:sdk` 覆盖 `sdk/*` 并推送 | ~15 秒 |
| **`deploy-web.yml`** | `main` 上改动 `web/**`、`packages/**`、`vite.config.ts`、`package.json` 或部署脚本 | 运行 `npm run typecheck`、`npm test`、`npm run build:web`，同步 `site-dist/` 至 `gh-pages` | ~30 秒 |

---

## 5. 工程规范与质量护栏

1. **行尾符与缩进统一**：
   - 新增 `.editorconfig`（UTF-8、LF、2 空格缩进）与扩展 `.gitattributes`（全文本文件统一 `text eol=lf`），消除当前 14 个 CRLF 与 51 个 LF 混杂、以及 `src/`（4 空格）与 `web/`（2 空格）缩进不一致的问题。
2. **Node 内置模块导入规范**：
   - 所有 Node 侧文件统一使用 `node:` 协议前缀（如 `node:fs`、`node:path`、`node:crypto`、`node:os`、`node:child_process`、`node:zlib`）。
3. **TypeScript 严格零 `any`**：
   - 借助 `@shulker-studio/bedrock-schema` 统一定义 `MetaSummary`、`ResolveMap`、`RecipesBundle`、`LocaleDoc`、`Block3DModel`、`Entity3DModel`；
   - 在 `web/src/types/` 中扩展 `React.CSSProperties` 允许 `--${string}` 自定义属性，消除内联样式中数十处 `as any`。
4. **开发服务器安全边界**：
   - `vite.config.ts` 中 `/data` 本地静态中间件增加 `decodeURIComponent` 异常捕获与 `path.resolve(DATA_DIST, rel)` 前缀边界校验，拦截 `..` 路径穿越请求并消除中间件回调中的 `any`。
5. **渲染管线性能目标**：
   - 改造 `ThreeBatchRenderer.renderJobMultiSize`，在同一次 `page.evaluate` 中基于当前 WebGL 画布直接缩放输出全部尺寸 PNG，彻底消除“PNG 编码回传 Node → 再传回 Chromium 解码缩放”的二次 CDP 往返；
   - `sprite2d` 任务移至 `scripts/data/sprite2d.ts` 在 Node 侧完成最近邻缩放与染色，避免启动无头页面处理 2D 图标；
   - 贴图编码增加路径级缓存与异步落盘队列。
6. **原生单元测试（`node --test`）**：
   - 在 `tests/` 下使用 Node 22 原生 `node --test` 覆盖 `@shulker-studio/bedrock-codec`、`@shulker-studio/bedrock-resolver`（含耐久计算）、`@shulker-studio/bedrock-pack-parser`（JSONC / TGA / PNG / 贴图解析）与 `formCodegen`。

---

## 6. 分阶段重构路线图

以下四个阶段均在 **`refact`** 分支上按顺序推进与验证，全部完成后合并回 `main`：

### 阶段 1：工程规范、清理与轻量基础包（已完成）
- [x] 新增 `.editorconfig`、更新 `.gitattributes` 统一全文本 LF；
- [x] 修复 `vite.config.ts` `/data` 中间件路径穿越与类型，配置 `@shulker-studio/bedrock-*` 路径别名；
- [x] 删除重复文件 `web/assets/trims3d/` 与双份 `web/codec.js` / `web/public/codec.js`；
- [x] 建立 `packages/schema`、`packages/codec`、`packages/resolver`；
- [x] 在 `tests/` 补充 `codec`、`durability`、`resolver`、`formCodegen` 单元测试，确保 `npm run typecheck` 与 `npm test` 通过。

### 阶段 2：核心管线抽离（`@shulker-studio/bedrock-pack-parser` + `@shulker-studio/bedrock-renderer` + `scripts/`）（已完成）
- [x] 抽离 `packages/pack-parser`：实现 `PackFileSystem`、`LayeredFileSystem`、JSONC、跨端 TGA/PNG 解码、基岩包索引、`.geo.json`、配方、Java 几何与特殊方块模块、以及 Scene IR 编译器；
- [x] 抽离 `packages/renderer`：统一 `block3d` / `entity3d` / `cargoBlock` 构建、UV 防渗色、MC GUI 方向着色与 `viewport.ts` 生命周期管理；
- [x] 将原 `src/` 构建逻辑迁移重构为 `scripts/build-data.ts` 与 `scripts/data/*`，落地单次 CDP 多尺寸出图与纯 Node `sprite2d` 处理；
- [x] 使用 `--only` 样本验证离线渲染产出视觉一致。

### 阶段 3：`ui` 包整合、`data` 新布局与 CI/Release 改造（已完成）
- [x] 将原 `src/assets/mcUi.js` 按组件拆分迁移至 `packages/ui/`（`components/` 10 个组件 + `lib/` 10 个共享模块 + 唯一入口 `index.js`），`overlays.css` 按职责拆为 `overlays.css` + `ui-components.css`；
- [x] 实现 `scripts/build-sdk.ts` 编译产出零依赖单文件 `sdk/*`（含两份 CSS）；
- [x] 落地 `data` 分支新目录结构（`meta.json` `schemaVersion: 1`、`data/`、`sdk/`、`icons/<size>/`、`textures/`、`overlays/trims3d/`、`models/`）与 PNG 无损压缩（RGBA/RGB/调色板三选一）；
- [x] 将原 `web/public/assets/trims3d/` 移出 `main`，改由构建期导出至 `overlays/trims3d/`，前端经 `meta.paths.trims3d` 读取；
- [x] 升级 `scripts/ci/*` 与 `.github/workflows/`（新增 `sync-sdk.yml`，落地不可变 `-rN` Tag 逻辑）；
- [x] 图标目录命名统一为 `icons/<size>/`，删除无法运行的 `build:3d` 脚本，`resolve-map.json` 移除过时的 `layout: "flat"` 字段。

### 阶段 4：前端适配、网页实时 3D 预览与文档定稿（已完成）
- [x] `web/src/lib/cdn.ts` 全面收紧 Schema v1 类型并修复 `iconDirFor(dataPaths)` 兼容判定，抽取 `web/src/hooks/useBedrockData.ts` 消除 6 页重复代码，清理前端全部 `any`；
- [x] `TrimsPage` 的 `trims3d` 素材经由 `meta.paths.trims3d` 从 `data` 分支（及本地 `/data`）加载；
- [x] 在 `ItemDetailModal` 中新增 `Mc3DViewer` 组件，基于动态加载 `@shulker-studio/bedrock-renderer` 提供按需懒加载 **3D 实时预览**（支持异形方块模型 JSON、实体骨骼模型 JSON 及标准六面体方块实时合成）；
- [x] 补全 [`docs/api.md`](./api.md) 与 [`docs/deployment.md`](./deployment.md)，精简重写 [`README.md`](../README.md)，完成全量 `typecheck`、`test`、`build:sdk`、`build:web` 验收。
