import * as fs from "node:fs";
import * as path from "node:path";
import {
  BedrockEntityLoader,
  BedrockPack,
  BedrockTextureMapper,
  EXTRA_VARIANT_ITEMS,
  JavaModelLoader,
  buildAllLocaleDataValueDocs,
  buildBedrockRecipes,
  buildBedrockTexturePaths,
  buildBlockRenderModel,
  buildEntityRenderModel,
  buildResolveMap,
  createTextureEncoder,
  isExtraVariantItem,
  loadBedrockMetadata,
  stripMcPrefix,
} from "../packages/pack-parser/index.ts";
import type { MetaSummary, OverlayManifest, RenderSceneModel, SupportedLocale } from "../packages/schema/index.ts";
import { buildSdkToDir } from "./build-sdk.ts";
import { ThreeBatchRenderer } from "./data/batch-renderer.ts";
import { ensureOfficialAssets } from "./data/download-assets.ts";
import { exportLightweightModels } from "./data/export-models.ts";
import { exportBedrockTextures, exportCssOverlays, exportTrims3dAssets } from "./data/export-overlays.ts";
import { exportVariantsBundle } from "./data/export-variants.ts";
import { RENDERER_VERSION, type RenderHashManifest, computeJobHash } from "./data/incremental.ts";
import { optimizePngBuffer } from "./data/png-optimize.ts";
import { type EntryAuditRecord, buildCoverageReport } from "./data/report.ts";

export interface CliOptions {
  bedrockDir?: string;
  javaDir?: string;
  metaDir?: string;
  autoDownload: boolean;
  cacheDir: string;
  forceRefresh: boolean;
  outDir: string;
  reuseDir?: string;
  size: number;
  sizes: number[];
  exportBeDataValue: boolean;
  exportTrims3dDir?: string;
  dataRevision: number;
  onlyIds?: string[];
  entitiesOnly: boolean;
  dryRun: boolean;
}

function parseCliArgs(argv: string[]): CliOptions {
  const opts: Partial<CliOptions> = {
    autoDownload: false,
    cacheDir: path.resolve(process.cwd(), ".cache", "mcbe-assets"),
    forceRefresh: false,
    size: 128,
    sizes: [],
    exportBeDataValue: false,
    dataRevision: 1,
    entitiesOnly: false,
    dryRun: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const next = argv[i + 1];
    if (arg === "--bedrock-dir" && next) {
      opts.bedrockDir = next;
      i++;
    } else if (arg === "--java-dir" && next) {
      opts.javaDir = next;
      i++;
    } else if (arg === "--meta-dir" && next) {
      opts.metaDir = next;
      i++;
    } else if (arg === "--auto-download") {
      opts.autoDownload = true;
    } else if (arg === "--cache-dir" && next) {
      opts.cacheDir = next;
      i++;
    } else if (arg === "--force-refresh") {
      opts.forceRefresh = true;
    } else if (arg === "--out" && next) {
      opts.outDir = next;
      i++;
    } else if (arg === "--reuse-dir" && next) {
      opts.reuseDir = next;
      i++;
    } else if (arg === "--size" && next) {
      opts.size = parseInt(next, 10) || 128;
      i++;
    } else if (arg === "--sizes" && next) {
      opts.sizes = next
        .split(",")
        .map((s) => parseInt(s.trim(), 10))
        .filter((n) => Number.isFinite(n) && n > 0);
      i++;
    } else if (arg === "--export-bedatavalue") {
      opts.exportBeDataValue = true;
    } else if (arg === "--export-trims3d" && next) {
      opts.exportTrims3dDir = next;
      i++;
    } else if (arg === "--data-revision" && next) {
      const rev = parseInt(next, 10);
      if (Number.isFinite(rev) && rev >= 1) {
        opts.dataRevision = rev;
      }
      i++;
    } else if (arg === "--only" && next) {
      opts.onlyIds = next
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      i++;
    } else if (arg === "--entities-only") {
      opts.entitiesOnly = true;
    } else if (arg === "--dry-run") {
      opts.dryRun = true;
    }
  }

  if (!opts.outDir || (!opts.autoDownload && (!opts.bedrockDir || !opts.javaDir))) {
    console.error(
      "Usage: node ./scripts/build-data.ts (--auto-download | --bedrock-dir <rp> --java-dir <assets/minecraft> [--meta-dir <meta>]) --out <outDir> [--reuse-dir <prevDataDir>] [--sizes 256,128,64,48] [--export-bedatavalue] [--data-revision 1] [--only id1,id2] [--dry-run]"
    );
    process.exit(1);
  }

  const resolvedSizes =
    opts.sizes && opts.sizes.length > 0
      ? [...new Set(opts.sizes)].sort((a, b) => b - a)
      : [opts.size ?? 128];
  opts.sizes = resolvedSizes;
  opts.size = resolvedSizes[0];

  return opts as CliOptions;
}

const KNOWN_ITEM_ONLY_IDS = new Set([
  "diamond_sword",
  "creeper_spawn_egg",
]);

async function main(): Promise<void> {
  const opts = parseCliArgs(process.argv.slice(2));
  fs.mkdirSync(opts.outDir, { recursive: true });

  let bedrockDir = opts.bedrockDir;
  let javaDir = opts.javaDir;
  let metaDir = opts.metaDir;
  let recipesDir: string | undefined;
  let bedrockVersion = "local";

  if (opts.autoDownload) {
    const prepared = await ensureOfficialAssets({
      cacheDir: opts.cacheDir,
      forceRefresh: opts.forceRefresh,
    });
    bedrockDir = prepared.bedrockResourcePackDir;
    metaDir = prepared.bedrockMetaDir;
    recipesDir = prepared.bedrockRecipesDir;
    javaDir = prepared.javaAssetsDir;
    bedrockVersion = prepared.bedrockVersion;
  } else if (metaDir) {
    const autoRecipesDir = path.join(metaDir, "..", "..", "behavior_pack", "recipes");
    if (fs.existsSync(autoRecipesDir)) {
      recipesDir = autoRecipesDir;
    }
    for (const cand of [path.join(metaDir, "version.json"), path.join(metaDir, "..", "..", "version.json")]) {
      if (fs.existsSync(cand)) {
        try {
          const v = JSON.parse(fs.readFileSync(cand, "utf8")) as { latest?: { version?: string } };
          if (v.latest?.version) {
            bedrockVersion = v.latest.version;
            break;
          }
        } catch {
          // ignore
        }
      }
    }
  }

  if (!bedrockDir || !javaDir) {
    throw new Error("Missing resolved bedrockDir or javaDir");
  }

  const directJavaBlockModels = path.join(javaDir, "models", "block");
  if (!fs.existsSync(directJavaBlockModels)) {
    const nestedJavaDir = path.join(javaDir, "assets", "minecraft");
    const nestedJavaBlockModels = path.join(nestedJavaDir, "models", "block");
    if (fs.existsSync(nestedJavaBlockModels)) {
      console.log(`Notice: --java-dir auto-resolved to ${nestedJavaDir}`);
      javaDir = nestedJavaDir;
    } else {
      throw new Error(
        `Invalid --java-dir "${javaDir}": expected models/block under "${javaDir}" or "${nestedJavaDir}". Pass <java-assets>/assets/minecraft.`,
      );
    }
  }

  const bedrock = new BedrockPack(bedrockDir);
  const java = new JavaModelLoader(javaDir);
  const mapper = new BedrockTextureMapper(bedrock, java);
  const entityLoader = new BedrockEntityLoader(bedrock);
  const encoder = createTextureEncoder(opts.dryRun);

  const meta = metaDir ? loadBedrockMetadata(metaDir) : null;
  const blockIdSet = new Set<string>((meta?.blocks ?? []).map((b) => stripMcPrefix(b.name)));

  type TargetItem = { id: string; kind: "block" | "item" | "entity"; rawId?: number };
  const targets: TargetItem[] = [];

  if (opts.onlyIds && opts.onlyIds.length > 0) {
    for (const raw of opts.onlyIds) {
      if (raw.startsWith("item:")) {
        targets.push({ id: raw.slice(5), kind: "item" });
      } else if (raw.startsWith("block:")) {
        targets.push({ id: raw.slice(6), kind: "block" });
      } else if (raw.startsWith("entity:")) {
        targets.push({ id: raw.slice(7), kind: "entity" });
      } else {
        const isItem =
          KNOWN_ITEM_ONLY_IDS.has(raw) ||
          isExtraVariantItem(raw) ||
          raw.endsWith("_spawn_egg") ||
          raw.endsWith("_sword") ||
          (!blockIdSet.has(raw) && Boolean(bedrock.getItemSpriteTexture(raw)) && !bedrock.getBlockDef(raw));
        targets.push({ id: raw, kind: isItem ? "item" : "block" });
      }
    }
  } else if (meta) {
    if (!opts.entitiesOnly) {
      for (const b of meta.blocks) {
        targets.push({ id: stripMcPrefix(b.name), kind: "block", rawId: b.raw_id });
      }
      const seenItems = new Set<string>();
      for (const it of meta.items) {
        const clean = stripMcPrefix(it.name);
        seenItems.add(clean);
        targets.push({ id: clean, kind: "item", rawId: it.raw_id });
      }
      for (const variantId of EXTRA_VARIANT_ITEMS) {
        if (!seenItems.has(variantId)) {
          seenItems.add(variantId);
          targets.push({ id: variantId, kind: "item" });
        }
      }
    }
    for (const ent of meta.entities) {
      const clean = stripMcPrefix(ent.name);
      targets.push({ id: clean, kind: "entity", rawId: ent.raw_id });
    }
  } else {
    for (const k of Object.keys(bedrock.blocksJson)) {
      if (k === "format_version") continue;
      targets.push({ id: k, kind: "block" });
    }
  }

  const jobs: Array<{ target: TargetItem; job: RenderSceneModel }> = [];
  const auditRecords: EntryAuditRecord[] = [];

  for (const t of targets) {
    const loc = bedrock.getLocalization(t.kind, t.id);
    const job =
      t.kind === "entity"
        ? buildEntityRenderModel(t.id, bedrock, java, mapper, entityLoader, opts.dryRun, encoder)
        : buildBlockRenderModel(t.id, t.kind, bedrock, java, mapper, opts.dryRun, encoder);
    if (job) {
      jobs.push({ target: t, job });
      auditRecords.push({
        id: t.id,
        kind: t.kind,
        rawId: t.rawId,
        zh_CN: loc.zh_CN,
        zh_TW: loc.zh_TW,
        en_US: loc.en_US,
        renderType: job.type,
        source: job.source,
        textureOrigin: job.textureOriginSummary,
      });
    } else {
      auditRecords.push({
        id: t.id,
        kind: t.kind,
        rawId: t.rawId,
        zh_CN: loc.zh_CN,
        zh_TW: loc.zh_TW,
        en_US: loc.en_US,
        renderType: "missing",
        source: "none",
        textureOrigin: "none",
      });
    }
  }

  const isFullRender = !opts.onlyIds?.length && !opts.entitiesOnly;
  const primarySize = opts.sizes[0];
  // 图标目录恒为 `icons/<size>`，与 schemaVersion: 1 的 data 分支布局保持一致。
  // 旧扁平布局（`images_<size>`）仅作为前端读取历史 data 分支时的回退，不再由本脚本产出。
  const imageFolderForSize = (sizeVal: number): string => `icons/${sizeVal}`;
  const resolveRelFileForEntry = (slot: "root" | "block" | "entity", id: string): string =>
    slot === "root" ? `${id}.png` : `${slot}/${id}.png`;
  const resolveHashKeyForEntry = (slot: "root" | "block" | "entity", id: string): string =>
    slot === "root" ? id : `${slot}/${id}`;

  const nextIconsHashes: Record<string, string> = {};
  let reusedCount = 0;
  let renderedCount = 0;
  let dedupedCount = 0;

  const jobEntriesWithHash = jobs.map((entry) => ({
    ...entry,
    jobHash: computeJobHash(entry.job),
  }));
  const itemHashById = new Map<string, string>();
  for (const entry of jobEntriesWithHash) {
    if (entry.target.kind === "item") {
      itemHashById.set(entry.target.id, entry.jobHash);
    }
  }

  type EmittedJob = {
    target: TargetItem;
    job: RenderSceneModel;
    jobHash: string;
    slot: "root" | "block" | "entity";
    hashKey: string;
    relFile: string;
  };

  const sharedBlockIds = new Set<string>();
  const distinctBlockIds = new Set<string>();
  const rootIconIds = new Set<string>();
  const emittedJobs: EmittedJob[] = [];

  for (const entry of jobEntriesWithHash) {
    const { target, job, jobHash } = entry;
    if (target.kind === "entity") {
      emittedJobs.push({
        target,
        job,
        jobHash,
        slot: "entity",
        hashKey: resolveHashKeyForEntry("entity", target.id),
        relFile: resolveRelFileForEntry("entity", target.id),
      });
      continue;
    }
    if (target.kind === "item") {
      rootIconIds.add(target.id);
      emittedJobs.push({
        target,
        job,
        jobHash,
        slot: "root",
        hashKey: resolveHashKeyForEntry("root", target.id),
        relFile: resolveRelFileForEntry("root", target.id),
      });
      continue;
    }
    const itemHash = itemHashById.get(target.id);
    if (itemHash === undefined) {
      rootIconIds.add(target.id);
      emittedJobs.push({
        target,
        job,
        jobHash,
        slot: "root",
        hashKey: resolveHashKeyForEntry("root", target.id),
        relFile: resolveRelFileForEntry("root", target.id),
      });
    } else if (itemHash === jobHash) {
      sharedBlockIds.add(target.id);
    } else {
      distinctBlockIds.add(target.id);
      emittedJobs.push({
        target,
        job,
        jobHash,
        slot: "block",
        hashKey: resolveHashKeyForEntry("block", target.id),
        relFile: resolveRelFileForEntry("block", target.id),
      });
    }
  }

  for (const rec of auditRecords) {
    if (rec.kind === "block" && sharedBlockIds.has(rec.id)) {
      rec.sharedWithItem = true;
    }
  }

  if (!opts.dryRun && emittedJobs.length > 0) {
    let prevManifest: RenderHashManifest | null = null;
    const prevRelByHash = new Map<string, string>();
    const prevRelByKey = new Map<string, { hash: string; relFile: string }>();
    if (opts.reuseDir) {
      const prevManifestPath = path.join(opts.reuseDir, "data", "render-hashes.json");
      if (fs.existsSync(prevManifestPath)) {
        try {
          prevManifest = JSON.parse(fs.readFileSync(prevManifestPath, "utf8")) as RenderHashManifest;
          if (prevManifest?.rendererVersion === RENDERER_VERSION && prevManifest.icons) {
            for (const [k, h] of Object.entries(prevManifest.icons)) {
              const relFile = `${k}.png`;
              prevRelByKey.set(k, { hash: h, relFile });
              if (!prevRelByHash.has(h)) {
                prevRelByHash.set(h, relFile);
              }
            }
          }
        } catch {
          prevManifest = null;
        }
      }
    }

    const outAbs = path.resolve(opts.outDir);
    const reuseAbs = opts.reuseDir ? path.resolve(opts.reuseDir) : null;
    const inPlaceReuse = reuseAbs !== null && reuseAbs === outAbs;

    if (opts.exportBeDataValue && isFullRender && !inPlaceReuse) {
      for (const s of opts.sizes) {
        const sizeDir = path.join(opts.outDir, imageFolderForSize(s));
        if (fs.existsSync(sizeDir)) {
          fs.rmSync(sizeDir, { recursive: true, force: true });
        }
        fs.mkdirSync(sizeDir, { recursive: true });
      }
    }

    const renderGroupsByHash = new Map<string, { job: RenderSceneModel; items: EmittedJob[] }>();
    const validFilesByDir = new Map<string, Set<string>>();

    for (const entry of emittedJobs) {
      const { job, jobHash, hashKey, relFile } = entry;
      nextIconsHashes[hashKey] = jobHash;

      for (const s of opts.sizes) {
        const dstFile = path.join(opts.outDir, imageFolderForSize(s), relFile);
        const subDir = path.dirname(dstFile);
        let set = validFilesByDir.get(subDir);
        if (!set) {
          set = new Set();
          validFilesByDir.set(subDir, set);
        }
        set.add(path.basename(dstFile));
      }

      let canReuse = false;
      if (opts.reuseDir && prevManifest && prevManifest.rendererVersion === RENDERER_VERSION) {
        const exactPrev = prevRelByKey.get(hashKey);
        const prevRel =
          exactPrev && exactPrev.hash === jobHash
            ? exactPrev.relFile
            : prevRelByHash.get(jobHash);
        if (prevRel) {
          const srcPaths = opts.sizes.map((s) => {
            const prevFolder = prevManifest!.imageDirs?.[String(s)] ?? imageFolderForSize(s);
            return {
              size: s,
              src: path.join(opts.reuseDir!, prevFolder, prevRel),
              dst: path.join(opts.outDir, imageFolderForSize(s), relFile),
            };
          });
          if (srcPaths.every((p) => fs.existsSync(p.src))) {
            for (const p of srcPaths) {
              if (path.resolve(p.src) !== path.resolve(p.dst)) {
                fs.mkdirSync(path.dirname(p.dst), { recursive: true });
                fs.copyFileSync(p.src, p.dst);
              }
            }
            canReuse = true;
            reusedCount++;
          }
        }
      }

      if (!canReuse) {
        const existingGroup = renderGroupsByHash.get(jobHash);
        if (existingGroup) {
          existingGroup.items.push(entry);
          dedupedCount++;
        } else {
          renderGroupsByHash.set(jobHash, { job, items: [entry] });
        }
      }
    }

    if (opts.exportBeDataValue && isFullRender && inPlaceReuse) {
      for (const s of opts.sizes) {
        const sizeRoot = path.join(opts.outDir, imageFolderForSize(s));
        for (const sub of ["", "block", "entity"]) {
          const dir = sub ? path.join(sizeRoot, sub) : sizeRoot;
          if (!fs.existsSync(dir)) continue;
          const keep = validFilesByDir.get(dir) ?? new Set<string>();
          for (const file of fs.readdirSync(dir)) {
            if (file.endsWith(".png") && !keep.has(file)) {
              fs.unlinkSync(path.join(dir, file));
            }
          }
        }
      }
    }

    const uniqueRenderGroups = [...renderGroupsByHash.values()];
    if (uniqueRenderGroups.length > 0) {
      const renderer = new ThreeBatchRenderer(primarySize);
      const t0 = Date.now();
      try {
        let doneCount = 0;
        for (const { job, items: groupItems } of uniqueRenderGroups) {
          const buffersBySize = await renderer.renderJobMultiSize(job, opts.sizes);
          const optimizedBySize = new Map<number, Buffer>();
          for (const [s, png] of buffersBySize.entries()) {
            optimizedBySize.set(s, optimizePngBuffer(png));
          }
          for (const em of groupItems) {
            for (const [s, png] of optimizedBySize.entries()) {
              const dst = path.join(opts.outDir, imageFolderForSize(s), em.relFile);
              fs.mkdirSync(path.dirname(dst), { recursive: true });
              fs.writeFileSync(dst, png);
            }
          }
          doneCount++;
          renderedCount++;
          if (!opts.exportBeDataValue || doneCount % 250 === 0 || doneCount === uniqueRenderGroups.length) {
            const first = groupItems[0];
            const extra = groupItems.length > 1 ? ` (+${groupItems.length - 1} shared)` : "";
            console.log(
              `[${doneCount}/${uniqueRenderGroups.length}] Rendered [${first.slot}] ${first.target.id}${extra} -> ${job.type} (${job.source}, ${job.textureOriginSummary})`
            );
          }
        }
      } finally {
        await renderer.close();
      }
      console.log(
        `Incremental summary: ${reusedCount} reused, ${renderedCount} rendered, ${dedupedCount} deduped in-run, ${sharedBlockIds.size} blocks shared in root x [${opts.sizes.join(", ")}px] in ${Date.now() - t0}ms`
      );
    } else {
      console.log(
        `Incremental summary: all ${reusedCount} icons reused unchanged (${sharedBlockIds.size} blocks shared in root, 0 rendered, Chromium skipped)`
      );
    }
  }

  const report = buildCoverageReport({
    dryRun: opts.dryRun,
    size: opts.size,
    auditRecords,
    stats: mapper.stats,
  });

  if (opts.exportBeDataValue && metaDir) {
    const dataDir = path.join(opts.outDir, "data");
    const localesDir = path.join(dataDir, "locales");
    fs.mkdirSync(localesDir, { recursive: true });

    const docs = buildAllLocaleDataValueDocs(bedrock, metaDir);
    const localePaths = {} as Record<SupportedLocale, string>;
    for (const [locale, doc] of Object.entries(docs)) {
      const rel = `data/locales/${locale}.json`;
      localePaths[locale as SupportedLocale] = rel;
      fs.writeFileSync(path.join(opts.outDir, rel), JSON.stringify(doc), "utf8");
    }

    const imageDirsMap = Object.fromEntries(
      opts.sizes.map((s) => [String(s), imageFolderForSize(s)])
    );
    const renderedEntityIds = auditRecords
      .filter((r) => r.kind === "entity" && r.renderType !== "missing")
      .map((r) => r.id);

    let overlaysManifest: OverlayManifest | undefined;
    if (!opts.dryRun) {
      overlaysManifest = exportCssOverlays({
        bedrockDir,
        javaDir,
        outDir: opts.outDir,
      });
      console.log(
        `Exported CSS overlays: glint=${Boolean(overlaysManifest.glint)}, trims=${overlaysManifest.trims.slots.length}x${overlaysManifest.trims.palettes.length}, bannerPatterns=${overlaysManifest.banner.patterns.length}, ui=${overlaysManifest.ui.assets.length}, effects=${overlaysManifest.ui.effects.length}`
      );
      const trims3dOut = opts.exportTrims3dDir ?? path.join(opts.outDir, "overlays", "trims3d");
      const t3d = exportTrims3dAssets({
        bedrockDir,
        outDir: trims3dOut,
      });
      console.log(
        `Exported 3D Armor Studio assets to ${trims3dOut}: patterns=${t3d.patterns.length}, armors=${t3d.armorMaterials.length}, wearables=${t3d.wearables.length}`
      );
    }

    const texturePathIds = [
      ...rootIconIds,
      ...distinctBlockIds,
      ...docs.zh_CN.item.map((x) => x.namespace),
      ...docs.zh_CN.block.map((x) => x.namespace),
    ];
    const texturePaths = buildBedrockTexturePaths(bedrock, texturePathIds);
    if (!opts.dryRun) {
      const exportedTex = exportBedrockTextures({
        bedrockDir,
        outDir: opts.outDir,
        texturePaths,
      });
      console.log(
        `Exported raw Bedrock textures: ${exportedTex.total} (${exportedTex.copiedPng} png + ${exportedTex.convertedTga} tga->png)`
      );
    }

    const resolveMap = buildResolveMap({
      version: bedrockVersion,
      generatedAt: report.generatedAt,
      sizes: opts.sizes,
      imageDirs: imageDirsMap,
      renderedIcons: rootIconIds,
      renderedDistinctBlocks: distinctBlockIds,
      renderedEntities: renderedEntityIds,
      overlays: overlaysManifest,
      textures: texturePaths,
    });
    fs.writeFileSync(path.join(dataDir, "resolve-map.json"), JSON.stringify(resolveMap), "utf8");

    const recipesBundle = recipesDir ? buildBedrockRecipes(recipesDir, bedrockVersion) : null;
    const hasRecipes = Boolean(recipesBundle && recipesBundle.totalRecipes > 0);
    if (hasRecipes && recipesBundle) {
      fs.writeFileSync(path.join(dataDir, "recipes.json"), JSON.stringify(recipesBundle), "utf8");
      console.log(
        `Exported Bedrock recipes.json: ${recipesBundle.totalRecipes} recipes across ${recipesBundle.outputCount} outputs`
      );
    }

    if (!opts.dryRun) {
      const modelStats = exportLightweightModels({
        jobs,
        bedrockDir,
        outDir: opts.outDir,
      });
      console.log(
        `Exported lightweight 3D models: blocks=${modelStats.blocks}, entities=${modelStats.entities}, extraTextures=${modelStats.extraTextures}`
      );
    }

    const localeBlockSet = new Set(docs.zh_CN.block.map((b) => b.namespace));
    const allEntityTargetIds = [...new Set(docs.zh_CN.entity.map((e) => e.namespace))];
    const variantsResult = exportVariantsBundle({
      bedrockDir,
      metaDir,
      outDir: opts.outDir,
      bedrockVersion,
      generatedAt: report.generatedAt,
      bedrock,
      entityLoader,
      mapper,
      resolveMap,
      entityIds: allEntityTargetIds,
      localeBlockIds: localeBlockSet,
      dryRun: opts.dryRun,
    });
    console.log(
      `Exported variants.json: blockProps=${Object.keys(variantsResult.manifest.propertyDefs).length}, blockStates=${variantsResult.blockVisualStates}, babyModels=${variantsResult.babyModels}, entityVariants=${variantsResult.entityVariants}, extraTextures=${variantsResult.extraTextures}`
    );

    const sdkDir = path.join(opts.outDir, "sdk");
    const sdkFiles = await buildSdkToDir(sdkDir);
    console.log(`Built SDK bundles into ${sdkDir}: ${sdkFiles.join(", ")}`);

    if (!opts.dryRun && Object.keys(nextIconsHashes).length > 0) {
      const sortedIcons = Object.fromEntries(
        Object.entries(nextIconsHashes).sort(([a], [b]) => a.localeCompare(b))
      );
      const hashManifest: RenderHashManifest = {
        rendererVersion: RENDERER_VERSION,
        sizes: opts.sizes,
        imageDirs: imageDirsMap,
        icons: sortedIcons,
      };
      fs.writeFileSync(
        path.join(dataDir, "render-hashes.json"),
        JSON.stringify(hashManifest),
        "utf8"
      );
    }

    const metaSummary: MetaSummary & {
      renderedIcons: {
        root: number;
        distinctBlock: number;
        blockSharedInRoot: number;
        entity: number;
        reused: number;
        rendered: number;
        deduped: number;
        bedrockFaceHitRate: string;
      };
    } = {
      schemaVersion: 1,
      bedrockVersion,
      dataRevision: opts.dataRevision,
      rendererVersion: RENDERER_VERSION,
      generatedAt: report.generatedAt,
      paths: {
        locales: localePaths,
        resolveMap: "data/resolve-map.json",
        ...(hasRecipes ? { recipes: "data/recipes.json" } : {}),
        variants: "data/variants.json",
        ...(!opts.dryRun && Object.keys(nextIconsHashes).length > 0 ? { renderHashes: "data/render-hashes.json" } : {}),
        icons: imageDirsMap,
        textures: "textures",
        overlays: "overlays",
        trims3d: "overlays/trims3d",
        models: {
          blocks: "models/blocks",
          entities: "models/entities",
        },
        sdk: {
          resolver: "sdk/resolver.js",
          durability: "sdk/durability.js",
          codec: "sdk/codec.js",
          ui: "sdk/ui.js",
          overlaysCss: "sdk/overlays.css",
          uiComponentsCss: "sdk/ui-components.css",
          renderer: "sdk/renderer.js",
        },
      },
      counts: {
        block: docs.zh_CN.block.length,
        item: docs.zh_CN.item.length,
        entity: docs.zh_CN.entity.length,
        biome: docs.zh_CN.biome.length,
        effect: docs.zh_CN.effect.length,
        enchant: docs.zh_CN.enchant.length,
        potionAux: resolveMap.potions.length,
        itemVariants: EXTRA_VARIANT_ITEMS.length,
        recipes: recipesBundle?.totalRecipes ?? 0,
      },
      renderedIcons: {
        root: rootIconIds.size,
        distinctBlock: distinctBlockIds.size,
        blockSharedInRoot: sharedBlockIds.size,
        entity: renderedEntityIds.length,
        reused: reusedCount,
        rendered: renderedCount,
        deduped: dedupedCount,
        bedrockFaceHitRate: report.faceTextureStats.bedrockFaceHitRate,
      },
    };
    fs.writeFileSync(path.join(opts.outDir, "meta.json"), JSON.stringify(metaSummary, null, 2), "utf8");
    console.log(
      `Exported schemaVersion=1 bundle (meta.json + data/ + sdk/ + icons/ + overlays/ + models/) to ${opts.outDir}`
    );
  } else {
    fs.writeFileSync(path.join(opts.outDir, "coverage-report.json"), JSON.stringify(report, null, 2), "utf8");
    fs.writeFileSync(path.join(opts.outDir, "metadata.json"), JSON.stringify(auditRecords, null, 2), "utf8");
  }

  console.log("\n=== Coverage Report ===");
  console.log(JSON.stringify(report, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
