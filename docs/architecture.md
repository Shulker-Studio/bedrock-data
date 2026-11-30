# bedrock-data 代码架构与模块索引

> 本文档面向源码贡献者与 AI Agent，说明 `main` 分支的跨端模块边界、单向依赖、几何解析约定与按功能域定位源码/测试的索引表。  
> 数据协议与 SDK API 请见 [`docs/api.md`](./api.md)；构建参数、增量缓存与 GitHub Actions 请见 [`docs/deployment.md`](./deployment.md)。

---

## 目录

- [1. 端到端统一管线](#1-端到端统一管线)
- [2. main 分支目录与职责边界](#2-main-分支目录与职责边界)
- [3. 基岩版几何与贴图边界](#3-基岩版几何与贴图边界)
- [4. 模块单向依赖图](#4-模块单向依赖图)
- [5. 按改动域定位源码与测试](#5-按改动域定位源码与测试)
- [6. 产物压缩与体积预算策略](#6-产物压缩与体积预算策略)

---

## 1. 端到端统一管线

离线批渲染与网页实时预览（图鉴 3D 弹窗、材质包工坊）共享同一套场景 IR（`@shulker-studio/bedrock-schema`）与 Three.js 渲染内核（`@shulker-studio/bedrock-renderer`）：

```text
资源来源（本地目录 / .mcpack / .mcaddon / .zip / CDN）
   │
   ▼  [虚拟文件系统 PackFileSystem]  ── 抹平 node:fs、浏览器 Zip 与 HTTP CDN 差异
资源包解析器（@shulker-studio/bedrock-pack-parser）
   │  解析 blocks.json / terrain_texture.json / item_texture.json
   │  *.lang / *.geo.json / entity/*.json / recipes / TGA & PNG 贴图
   │  支持多包叠加覆盖（官方基岩包 + 自定义材质包 / Add-On）
   ▼  [几何补全 + Scene IR 编译]
纯数据 3D 场景描述（Block3DModel / Entity3DModel / Sprite2DModel）
   │
   ├──► 离线批渲染宿主（scripts/data/batch-renderer.ts）──► 生成 data 分支 PNG + JSON
   └──► 网页实时视口（web/ + @shulker-studio/bedrock-renderer）──► 图鉴 3D 预览 / 材质包工坊
```

---

## 2. `main` 分支目录与职责边界

```text
bedrock-data/ (main 分支)
├── packages/                        # 【跨端核心库层】纯 TS/JS，禁止直接绑定 node:*
│   ├── schema/                      #   共享数据协议与 Scene IR 类型（MetaSummary / VariantsManifest / IR）
│   ├── codec/                       #   旗帜 & 盔甲纹饰 URL 紧凑编解码
│   ├── resolver/                    #   旧版 ID / Aux 解析、贴图路径查询与物品耐久计算
│   ├── pack-parser/                 #   资源包解析与几何编译
│   │   ├── browser.ts               #     浏览器端多包叠加、Add-On 解析与变体折叠入口（零 node:*）
│   │   ├── index.ts                 #     全量解析导出入口
│   │   ├── vfs.ts / jsonc.ts / compiler.ts
│   │   ├── image/                   #     tga.ts（纯 JS TGA 解码 & overlay 合成）/ png.ts
│   │   ├── bedrock/                 #     pack.ts / entityGeo.ts / geoCore.ts / recipes.ts / metadata.ts / legacyItemMap.ts
│   │   └── geometry/                #     javaModels.ts / specialBlocks.ts / textureMapper.ts
│   ├── renderer/                    #   纯 Three.js 渲染内核（buildBlock / buildEntity / geometry / shading / textureCache / viewport）
│   └── ui/                          #   Classic UI Web Components（10 个组件）+ lib/ + styles/
│
├── web/                             # 【在线预览站层】Vite + React + TS 多页站点
│   ├── index.html / pack.html / trims.html / banner.html / text.html / form.html / dev.html
│   └── src/
│       ├── entries/                 #   7 个页面入口
│       ├── pages/                   #   CatalogPage / PackStudioPage / TrimsPage / BannerPage / TextPage / FormPage / DevPage
│       ├── components/              #   ClassicShell / ItemDetailModal / PotionDetailModal / MechanicDetailModal / Mc3DViewer / form/ / trims/
│       ├── hooks/                   #   useBedrockData.ts（含 ref==="data" 短 SHA 缓存穿透）
│       ├── lib/                     #   cdn.ts / useSite.ts / catalogUrl.ts / recipeIndex.ts / potionRecipes.ts / mechanicsMeta.ts / packStudio.ts / formCodegen.ts
│       ├── styles/                  #   tokens / layout / components / pages
│       └── types/                   #   CSS 变量与 Web Components JSX 声明
│
├── scripts/                         # 【构建与运维脚本层】Node 侧 I/O、Puppeteer 与 CI
│   ├── build-data.ts                #   CLI 主入口：拉取资源 -> 解析 -> 增量渲染 -> 导出 data-dist/
│   ├── build-sdk.ts                 #   打包 packages/{resolver,codec,ui,renderer} 为单文件 ESM/CSS
│   ├── verify-data.ts               #   校验 Schema v1 契约、50 MB 预算与模型 JSON 纯净度
│   ├── data/                        #   node-vfs / download-assets / batch-renderer / sprite2d / incremental /
│   │                                #   export-overlays / export-models / export-variants / png-optimize / report
│   └── ci/                          #   check-version / detect-chrome / fetch-prev-data / publish-data / sync-sdk / deploy-web
│
├── tests/                           # 【测试层】Node 原生 node --test 单元测试（14 个套件）
├── docs/                            # 【文档层】api.md / architecture.md / deployment.md
├── AGENTS.md                        # AI Agent 常驻开发护栏与索引
└── README.md                        # 项目门面与快速上手
```

---

## 3. 基岩版几何与贴图边界

| 资源类型 | 基岩版资源包原生几何 | 解析策略 |
| --- | --- | --- |
| **原版实体 & Add-On 实体** | 完整提供（`models/entity/*.geo.json` + `entity/*.entity.json`） | 由 `bedrock/entityGeo.ts` + `geoCore.ts` 解析成年/幼年 `Entity3DModel` |
| **自定义 Add-On 方块** | 完整提供（`models/blocks/*.geo.json`） | 由 `pack-parser/browser.ts` + `compiler.ts` 直接编译为 `Block3DModel` |
| **原版标准六面体方块** | 由 `blocks.json` + `terrain_texture.json` 决定各面贴图 | 直接编译为标准 `16×16×16` 立方体 |
| **原版异形方块**（楼梯、门、火把、灯笼、避雷针、展示架、钟等） | 无独立几何文件（硬编码于基岩客户端） | 构建期通过 `javaModels.ts` 与 `specialBlocks.ts` 补全几何后，100% 贴入基岩版官方贴图；网页端优先读取 `data` 分支 `models/blocks/*.json` |

---

## 4. 模块单向依赖图

```mermaid
flowchart TD
    Schema["@shulker-studio/bedrock-schema (数据协议与 Scene IR)"]
    Codec["@shulker-studio/bedrock-codec (旗帜/纹饰编码)"]
    Resolver["@shulker-studio/bedrock-resolver (ID解析与耐久)"]
    Renderer["@shulker-studio/bedrock-renderer (Three.js 渲染内核)"]
    Parser["@shulker-studio/bedrock-pack-parser (资源包与几何解析)"]
    Ui["@shulker-studio/bedrock-ui (Web Components + CSS)"]
    Scripts["scripts/build-data.ts & build-sdk.ts & verify-data.ts"]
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
    Web --> Parser
    Web --> Ui
```

---

## 5. 按改动域定位源码与测试

| 改动域 | 核心源码 | 对应单测 |
| --- | --- | --- |
| **图鉴展示 / 配方反查 / 深链 / 3D 弹窗** | `web/src/pages/CatalogPage.tsx`、`components/ItemDetailModal.tsx`、`components/Mc3DViewer.tsx`、`lib/recipeIndex.ts`、`lib/catalogUrl.ts` | `tests/catalogUrl.test.ts`、`tests/recipeIndex.test.ts` |
| **状态效果 & 魔咒详情与元数据** | `web/src/lib/mechanicsMeta.ts`、`components/MechanicDetailModal.tsx`、`pages/CatalogPage.tsx` | `tests/mechanicsMeta.test.ts` |
| **材质包 / Add-On 工坊与 TGA/实体识别** | `packages/pack-parser/browser.ts`、`packages/pack-parser/image/tga.ts`、`web/src/lib/packStudio.ts`、`web/src/pages/PackStudioPage.tsx` | `tests/pack-browser.test.ts`、`tests/pack-parser.test.ts` |
| **方块状态 & 幼年/变种实体模型** | `packages/pack-parser/bedrock/entityGeo.ts`、`scripts/data/export-variants.ts`、`web/src/lib/cdn.ts` | `tests/variants.test.ts` |
| **特殊方块几何 / Java 几何映射** | `packages/pack-parser/geometry/specialBlocks.ts`、`javaModels.ts`、`textureMapper.ts` | `tests/pack-parser.test.ts` |
| **Three.js 渲染核 / 盔甲纹饰 / 旗帜 / 表单** | `packages/renderer/*`、`packages/codec/index.ts`、`packages/resolver/*`、`web/src/lib/formCodegen.ts` | `tests/renderer.test.ts`、`tests/codec.test.ts`、`tests/durability.test.ts`、`tests/resolver.test.ts`、`tests/formCodegen.test.ts` |
| **数据构建 / PNG 压缩 / 契约校验** | `scripts/build-data.ts`、`scripts/data/png-optimize.ts`、`scripts/verify-data.ts` | `tests/png-optimize.test.ts`、`tests/verify-data.test.ts` |

---

## 6. 产物压缩与体积预算策略

为确保 `data` 分支始终安全控制在 jsDelivr 50 MB 限制内（由 `npm run verify:data` 执行 47 MB 告警 / 49 MB 阻断检查），数据管线执行三项优化：

1. **PNG 无损最小化编码**：`scripts/data/png-optimize.ts` 对每张 PNG 同时尝试 RGBA、RGB 与索引调色板（1/2/4/8 bit + tRNS）三种编码并取最小结果（仅在内容哈希变更时重算，保持增量复用）。
2. **紧凑单行 JSON**：`data/locales/*.json`、`resolve-map.json`、`recipes.json`、`variants.json` 与 `models/**` 全部以无缩进紧凑 JSON 导出。
3. **几何按需去重**：标准六面体方块不落盘 `models/blocks/<id>.json`，由消费端直接结合 `resolve-map.json` 的 `textures` 表合成；`icons/<size>/` 仅在物品栏与放置态确实不同时额外写入 `icons/<size>/block/<id>.png`。

> 体积预算以文件实际字节总数为准（`du` 会因 4 KB 文件系统块分配放大统计值）。
