# bedrock-data 后续演进路线图与新会话执行手册

> 本文档面向新一轮开发会话编写：既整理了架构重构收官后最值得投入的产品与工程方向，也为每个方向给出**范围边界、涉及文件、技术设计、验收标准与可直接复用的启动指令**。

---

## 0. 当前基线与必须遵守的工程护栏

### 0.1 当前基线
- **主干基线**：`main` 已合入完整重构（提交 `59a318a`，涵盖 6 个 `@shulker-studio/bedrock-*` 核心包、`scripts/` 数据与 SDK 管线、`web/` Vite + React 多页站点与 `docs/`）。
- **`data` 分支**：已切换为 `schemaVersion: 1`（根目录仅 `meta.json` + `data/`、`sdk/`、`icons/`、`textures/`、`overlays/`、`models/`）。
- **三条自动化工作流**：`.github/workflows/update-data.yml`、`sync-sdk.yml`、`deploy-web.yml` 均已打通。
- **前端加载与缓存策略**：`web/src/hooks/useBedrockData.ts` 在 `ref === "data"` 时自动解析最新 7 位短 SHA（`fetchDataBranchShortSha`）绕过 jsDelivr 分支缓存，且渲染 URL 与对外复制直链/示例代码已通过 `shareBase` / `buildShareBaseUrl` 解耦。

### 0.2 工程护栏（所有后续迭代必守）
1. **Node 22 原生 TypeScript 兼容规范**：
   - `packages/` 之间互相导入必须使用相对 `.ts` 路径，不能依赖 `tsconfig.web.json` 别名（否则 `node --test` 会报错）；
   - Core 包（`schema`、`codec`、`resolver`、`pack-parser`、`renderer`、`ui`）严禁引入 `node:fs` / `node:path` / `node:child_process`，Node 侧代码统一收口在 `scripts/`；
   - 新增工具函数需使用显式 TypeScript 类型并保持 `erasableSyntaxOnly` / `verbatimModuleSyntax` 兼容。
2. **前端类型与渲染/复制解耦**：
   - `web/src/` 内保持 **零 `any`**（`git grep -n -E "(: any\b|as any\b|<any>)" -- web/src/` 必须无匹配）；
   - 页面展示用的带短 hash CDN 地址与用户复制直链/生成代码用的干净 `@data` / `@Tag` 地址继续保持分离。
3. **每轮改动必跑验收命令**：
   - `npm run typecheck`
   - `npm test`
   - `npm run build:web`（新增/修改交互或核心模块时，按需加跑 `npm run build:sdk` 与对应单元测）。

---

## 1. 优先级总览

| Epic | 方向 | 优先级 | 投入产出比 | 主要改动域 |
| --- | --- | --- | --- | --- |
| **Epic 1** | 图鉴快赢三件套：配方反向查询（Uses）、条目 Deep Link、弹窗 3D 截图与自转 | **P0** | 极高（纯前端闭环，不改 `data`） | `web/src/pages/CatalogPage.tsx`、`ItemDetailModal.tsx`、`Mc3DViewer.tsx`、`packages/renderer/viewport.ts` |
| **Epic 2** | 浏览器端 `.mcpack` / `.zip` 自定义材质包与 Add-On 3D 预览及图标导出工坊 | **P0** | 极高（最大化发挥 `pack-parser` + `renderer` 跨端价值） | `packages/pack-parser/`、新增 `web/pack.html` + `PackStudioPage.tsx`、`ClassicShell.tsx`、`vite.config.ts` |
| **Epic 3** | `data` 50 MB 红线与契约自检、Actions 升级（Node 24）、发布首个 v1 修订快照 Tag | **P1** | 高（保障自动化管线长期不翻车） | `scripts/verify-data.ts`、`.github/workflows/*.yml`、`package.json` |
| **Epic 4** | 前端超大文件模块化拆分与分支清理 | **P2** | 中（提升可维护性，零功能变更） | `TrimsPage.tsx`、`FormPage.tsx`、`classic.css` |
| **Epic 5** | `@shulker-studio/bedrock-*` 正式发布 npm（JS + `.d.ts`） | **P2 / 可选** | 视外部 TS/Node 集成需求而定 | `packages/*/package.json`、构建脚本、发布工作流 |

---

## 2. 各 Epic 详细设计与验收标准

### Epic 1：图鉴体验快赢三件套（推荐最先执行）

#### 1.1 配方反向查询（「用途 / Uses」）
- **背景**：当前 `data/recipes.json` 仅按产出 `byOutput` 索引；用户在 [ItemDetailModal.tsx](file:///e:/Dev/WorkSpace/VibeCoding/mcbe_identifier/web/src/components/ItemDetailModal.tsx) 可以看某物品如何合成，但无法查看「这个原料（如铜锭、红石、木板）能合成哪些物品」。
- **设计**：
  1. 在 `web/src/lib/recipeIndex.ts`（或扩展工具模块）基于 `BedrockRecipesBundle.byOutput` 在内存构建一次反向索引：`Map<string, RecipeUsageEntry[]>`，同时支持精确 ID 匹配，也可选支持常见物品对应的工作台 `#tag`（例如 `oak_planks` 同时归属其关联标签，需注意仅在明确匹配或安全映射时展示）。
  2. 涉及原料提取覆盖全部四种配方：
     - `shaped`：`Object.values(rec.k)`（去重）
     - `shapeless`：`rec.in`（去重）
     - `furnace`：`rec.in`
     - `smithing`：`[rec.tpl, rec.base, rec.add]`
  3. 在 `ItemDetailModal.tsx` 增加「作为原料可用于（N 个配方）」折叠/切换区块，展示产出槽位与工作台标识，点击产出物品直接调用 `onSelectItem(outputId)` 在弹窗内连跳浏览。
- **边界**：`data/recipes.json` 体积 **0 字节增长**，完全前端即时构建并 `useMemo` 缓存。

#### 1.2 条目详情直链分享（Deep Link）
- **背景**：当前分享 `index.html` URL 只保留 `cat` / `ref` / `source` / `locale` / `size`，无法直接分享具体物品/药水弹窗链接。
- **设计**：
  1. 支持 URL 查询参数：
     - `?cat=block&item=oak_stairs`（或默认 `cat=item` 时省略 `cat`）打开 `ItemDetailModal`；
     - `?cat=potion&aux=43` 打开 `PotionDetailModal`。
  2. 在 `CatalogPage.tsx` 数据加载完成后首次根据 URL 自动打开对应详情弹窗（找不到时安全忽略不报错）；弹窗打开/切换/关闭时用 `history.replaceState` 同步参数（保留 `base` / `repo` / `ref` / `source` / `locale` / `size`）。
  3. 在 `ItemDetailModal.tsx` 与 `PotionDetailModal.tsx` 操作栏增加 **「复制条目链接」** 按钮。

#### 1.3 弹窗 3D 实时预览增强（[Mc3DViewer.tsx](file:///e:/Dev/WorkSpace/VibeCoding/mcbe_identifier/web/src/components/Mc3DViewer.tsx)）
- **设计**：
  1. 在 [packages/renderer/viewport.ts](file:///e:/Dev/WorkSpace/VibeCoding/mcbe_identifier/packages/renderer/viewport.ts) 给 `InteractiveViewerHandle` 扩展能力（保持零 DOM 框架耦合）：
     - `setAutoRotate(enabled: boolean): void`（使用 `requestAnimationFrame` 仅在开启时驱动旋转，关闭或 `dispose()` 时取消）；
     - `snapshotPng(size?: number): string`（或直接开启 `preserveDrawingBuffer` / 在捕获瞬间同步 `renderFrame()` 后 `toDataURL("image/png")` 并支持重采到 256×256 透明底 PNG，比长期开 `preserveDrawingBuffer` 更省性能）。
  2. 在 `Mc3DViewer.tsx` 工具栏新增 **「自动旋转」** 开关与 **「导出 PNG」** 按钮（下载 `<namespace>-3d.png`）；对同时存在差异放置态与标准物品态的方块（如 `wooden_door`、`torch` 等在 `resolveIndex.blocks` 且 `cat === "item"` / `cat === "block"`），明确标识当前预览的是放置态 3D 模型。

- **Epic 1 验收标准**：
  - 打开 `diamond`、`iron_ingot`、`smithing_table` 均可见对应「用途」配方列表且点击可无缝跳转；
  - 访问 `/?cat=block&item=oak_stairs` 或 `/?cat=potion&aux=43` 页面刷新后自动弹出对应详情框；
  - 弹窗开启 3D 预览可切换旋转、下载透明背景 PNG；
  - `npm run typecheck`、`npm test`、`npm run build:web` 全通，且 `index.html` 仍不急切加载 `three`。

---

### Epic 2：浏览器端 `.mcpack` / `.zip` 自定义材质包与 Add-On 3D 预览工坊

#### 背景与可行性
- 本轮重构已将解析器抽象为跨端纯 TS 模块 `@shulker-studio/bedrock-pack-parser`（通过 `PackFileSystem` / `MemoryPackFileSystem` / `LayeredPackFileSystem` 彻底解耦 `node:fs`），配合 `@shulker-studio/bedrock-renderer`，核心渲染与解析链路**已具备浏览器运行基础**。

#### 设计方案
1. **引入轻量浏览器 Zip 读取层**：
   - 在 `web` 依赖引入轻量、零 Node 依赖的解压库（推荐 `fflate` 的 `unzipSync`，体积仅数 KB），将用户拖入的 `.mcpack` / `.zip` 转为 `MemoryPackFileSystem`（自动剥离包内顶层嵌套目录如 `MyPack/manifest.json` -> `manifest.json`）。
2. **远程官方基包适配器（`HttpBedrockBaseVfs` / 按需懒读）**：
   - 以 `data` 分支已导出的 `textures/`、`overlays/`、`models/` 与可选 `Mojang/bedrock-samples` 作为底层只读基包，再用用户的 `MemoryPackFileSystem` 通过 `LayeredPackFileSystem` 叠加覆盖（支持一次叠加多个材质包调整优先级）。
   - 解析并汇总「本包覆盖了哪些原版方块/物品/实体」以及「新增了哪些 `models/entity/*.geo.json`、`models/blocks/*.geo.json`、自定义物品图标」。
3. **新增工坊子页 `web/pack.html`（并在 `ClassicShell` 导航「工坊」下加入口）**：
   - 拖拽/选择 `.mcpack` / `.zip`（纯本地浏览器内存处理，不上传服务器）；
   - 左侧/列表浏览包内识别到的方块、物品与实体（显示原版 vs 替换包对比，或直接列出 Add-On 自定义条目）；
   - 右侧提供基于 `mountInteractiveViewer` 的 **3D 实时交互预览**，支持一键渲染导出 `48 / 64 / 128 / 256px` 透明背景 PNG（单张或批量打包 ZIP），直接服务腐竹做表单图标/菜单文档/机器人图库。
   - **代码分割要求**：Zip 解压 + `pack-parser` + `renderer` 只在 `pack.html` 页面包内使用，不影响 `index.html` 等其他页面首屏体积。

- **Epic 2 验收标准**：
  - `packages/pack-parser` 新增浏览器的导出或测试仍在 `node --test` 下 0 `node:fs` 依赖、0 `any`；
  - 在 `tests/` 补充「自定义贴图覆盖包 + 自定义实体 `.geo.json` 内存叠加解析」单测；
  - `vite.config.ts` 新增 `pack` 多页入口并确保 `npm run typecheck`、`npm test`、`npm run build:web` 全部通过。

---

### Epic 3：产物质量守卫、CI 维护与正式修订 Tag

1. **产物校验脚本（`scripts/verify-data.ts` + CI 接入）**：
   - 接收输出目录参数（默认 `./data-dist`），在 `update-data.yml` 推送 `data` 分支**之前**强制运行：
     - **体积红线**：统计总文件字节数，超过 **47 MB** 发警告，超过 **49 MB** 直接失败阻断推送（距离 jsDelivr 50 MB 硬限制留出安全缓冲）；
     - **契约一致性**：解析 `meta.json`，校验 `schemaVersion === 1`，逐项核对 `paths.locales`、`resolveMap`、`recipes`、`renderHashes`、`sdk`（全部 7 个产物）、`trims3d/manifest.json` 均实际存在且可解析 JSON；
     - **纯净性检查**：抽样/全量扫描 `models/blocks/*.json` 与 `models/entities/*.json`，确保零 `data:image` 内联 Base64、零本机磁盘绝对路径（`C:\`、`/home/`、`file://`）及零 `.tga` 残留路径。
2. **GitHub Actions Action 主版本升级**：
   - 检查并将 `.github/workflows/{update-data,sync-sdk,deploy-web}.yml` 中的 `actions/checkout@v4`、`actions/setup-node@v4` 升级至兼容 Node 24 的最新主版本（或在发布稳定后再切换），消除 `Node.js 20 is deprecated` 注解。
3. **发布首个 `schemaVersion: 1` 不可变快照 Tag**：
   - 在上述守卫脚本合入且在线站点充分验证无误后，手动执行一次：
     `gh workflow run update-data.yml --ref main -f force=true -f publish_tag=true`
     由 [check-version.sh](file:///e:/Dev/WorkSpace/VibeCoding/mcbe_identifier/scripts/ci/check-version.sh) 自动生成不可变的 `-r2` 修订 Tag（例如 `v1.26.60.5-r2`），供生产环境外部调用方稳定锁定版本。

---

### Epic 4：前端大文件拆分与本地分支清理（代码整理）

1. **拆分 [TrimsPage.tsx](file:///e:/Dev/WorkSpace/VibeCoding/mcbe_identifier/web/src/pages/TrimsPage.tsx)（~1,510 行）**：
   - `web/src/components/trims/trimsConstants.ts`（`POSES`、`ARMOR_MATERIALS`、`SPECIAL_WEARABLES`、`ORE_INFO`、`PRESET_SETS` 等纯静态配置）；
   - `web/src/components/trims/TrimsStageCanvas.tsx`（3D 人偶 / 盔甲架 / 皮肤加载 / 附魔着色器 / 旗帜盾牌构建与导出 640×800 PNG）；
   - `TrimsPage.tsx` 仅保留页面状态协调、装备槽位面板与导入导出弹窗。
2. **拆分 [FormPage.tsx](file:///e:/Dev/WorkSpace/VibeCoding/mcbe_identifier/web/src/pages/FormPage.tsx)（~1,204 行）**：
   - 拆分 `FormActionEditor.tsx`、`FormModalEditor.tsx`、`FormLiveSimulator.tsx`、`FormIconPickerModal.tsx`，保持 [formCodegen.ts](file:///e:/Dev/WorkSpace/VibeCoding/mcbe_identifier/web/src/lib/formCodegen.ts) 的 `node --test` 独立可测性不变。
3. **拆分 [classic.css](file:///e:/Dev/WorkSpace/VibeCoding/mcbe_identifier/web/src/styles/classic.css)（~33 KB）**：
   - 按职责拆为 `tokens.css`、`layout.css`、`components.css`、`pages.css`，由页面统一样式入口导入。
4. **清理已合入的本地分支**：
   - `git branch -d refact`（若已不再使用，仅在确认无未合入提交后删除）。

---

### Epic 5：将 `@shulker-studio/bedrock-*` 正式发布 npm（可选长期）

当需要将 `schema`、`codec`、`resolver`、`pack-parser`、`renderer`、`ui` 提供给外部 TypeScript / Node / Vite 工程通过 `npm install`（而非 CDN ESM）安装时执行：
- 在 `packages/*` 中补齐干净的 `exports`、`types`、构建输出目录（如使用 `tsc` / `tsup` / Vite 输出 `.js` + `.d.ts` 至各包 `dist/`）；
- 保持 `packages/*/index.ts` 在仓库内开发期依然能被 Node 22 原生类型剥离和 Vite 直接引用；
- 新增 `.github/workflows/publish-packages.yml`（通过 npm Provenance / OIDC 或 `NPM_TOKEN` 发布，不干扰 `data` 分支与 `gh-pages` 流程）。

---

## 3. 新会话快捷启动指令（可直接复制使用）

开新会话时，只需复制下面任意一段话即可直接推进对应模块：

- **执行 Epic 1（图鉴快赢三件套）**：
  > 请阅读 [`docs/roadmap.md`](./docs/roadmap.md) 的第 0 节工程护栏与 Epic 1，逐项实现配方反向查询（Uses）、条目详情 Deep Link，以及 `Mc3DViewer` 自动旋转与透明 PNG 截图导出，完成后运行 `typecheck`、`test`、`build:web` 并保留改动等我确认。

- **执行 Epic 2（浏览器端 `.mcpack` 3D 预览与图标导出工坊）**：
  > 请先阅读 [`docs/roadmap.md`](./docs/roadmap.md)（第 0 节与 Epic 2）及 [`docs/architecture.md`](./docs/architecture.md)，设计并实现浏览器端 `.mcpack`/`.zip` 自定义材质包与 Add-On 预览工坊（`web/pack.html`），复用 `pack-parser` 与 `renderer`，补齐单元测试并完成全量验证。

- **执行 Epic 3（`data` 产物 50 MB 红线自检与 CI 完善）**：
  > 请阅读 [`docs/roadmap.md`](./docs/roadmap.md) 的 Epic 3，编写并测试 `scripts/verify-data.ts` 产物大小与 Schema v1 契约自检脚本，接入 `update-data.yml` 并顺便检查工作流 Action 版本升级。

- **执行 Epic 4（拆分 `TrimsPage`、`FormPage` 与 `classic.css`）**：
  > 请按 [`docs/roadmap.md`](./docs/roadmap.md) 的 Epic 4 将 `TrimsPage.tsx`、`FormPage.tsx` 和 `classic.css` 做职责拆分（不改变现有交互与 URL 协议），完成后执行 `typecheck`、`test` 与 `build:web`。
