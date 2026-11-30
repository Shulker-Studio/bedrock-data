import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { MetaSummary, Trims3dManifest } from "../packages/schema/index.ts";

export interface VerifyDataOptions {
  warnMb?: number;
  maxMb?: number;
}

export interface VerifyDataReport {
  ok: boolean;
  distDir: string;
  totalBytes: number;
  totalMb: number;
  fileCount: number;
  dirSizes: Record<string, number>;
  scannedModelFiles: number;
  warnings: string[];
  errors: string[];
}

const DEFAULT_WARN_MB = 47;
const DEFAULT_MAX_MB = 49;
const MB = 1024 * 1024;

const REQUIRED_LOCALES = ["zh_CN", "zh_TW", "en_US"] as const;
const REQUIRED_SDK_KEYS = [
  "resolver",
  "durability",
  "codec",
  "ui",
  "overlaysCss",
  "uiComponentsCss",
  "renderer",
] as const;

const WIN_ABS_PATH_RE = /(?:^|[\s"'`])[A-Za-z]:[\\/]/;
const UNIX_ABS_PATH_RE = /(?:^|[\s"'`])\/(?:home|Users|tmp|var)\//;
const FILE_URL_RE = /file:\/\//i;
const DATA_IMAGE_RE = /data:image\//i;
const TGA_EXT_RE = /\.tga(?:[?#]|$)/i;

function resolveInside(rootDir: string, relPath: string): string | null {
  const clean = String(relPath || "").trim();
  if (!clean || path.isAbsolute(clean)) return null;
  const resolvedRoot = path.resolve(rootDir);
  const resolved = path.resolve(resolvedRoot, clean);
  if (resolved !== resolvedRoot && !resolved.startsWith(resolvedRoot + path.sep)) {
    return null;
  }
  return resolved;
}

function walkDirStats(
  dir: string,
  rootDir: string,
  dirSizes: Record<string, number>
): { totalBytes: number; fileCount: number } {
  let totalBytes = 0;
  let fileCount = 0;

  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === ".git") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const sub = walkDirStats(full, rootDir, dirSizes);
      totalBytes += sub.totalBytes;
      fileCount += sub.fileCount;
    } else if (entry.isFile()) {
      const size = fs.statSync(full).size;
      totalBytes += size;
      fileCount++;
      const rel = path.relative(rootDir, full);
      const topSegment = rel.split(path.sep)[0] || rel;
      dirSizes[topSegment] = (dirSizes[topSegment] || 0) + size;
    }
  }
  return { totalBytes, fileCount };
}

function readJsonChecked<T>(
  filePath: string,
  label: string,
  errors: string[]
): T | null {
  if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
    errors.push(`Missing required file (${label}): ${filePath}`);
    return null;
  }
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8")) as T;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    errors.push(`Invalid JSON in ${label} (${filePath}): ${msg}`);
    return null;
  }
}

function checkPurityString(value: string, hits: string[]): void {
  if (DATA_IMAGE_RE.test(value)) hits.push("inline data:image");
  if (WIN_ABS_PATH_RE.test(value)) hits.push("Windows absolute path");
  if (UNIX_ABS_PATH_RE.test(value)) hits.push("Unix host absolute path");
  if (FILE_URL_RE.test(value)) hits.push("file:// URL");
  if (TGA_EXT_RE.test(value)) hits.push(".tga texture reference");
}

function scanModelJsonPurity(
  node: unknown,
  hits: Set<string>
): void {
  if (typeof node === "string") {
    const found: string[] = [];
    checkPurityString(node, found);
    for (const f of found) hits.add(f);
    return;
  }
  if (Array.isArray(node)) {
    for (const item of node) scanModelJsonPurity(item, hits);
    return;
  }
  if (node && typeof node === "object") {
    const obj = node as Record<string, unknown>;
    if (obj.kind === "png-data-url" || obj.kind === "rgba-base64") {
      hits.add(`inline texture source (${String(obj.kind)})`);
    }
    for (const val of Object.values(obj)) {
      scanModelJsonPurity(val, hits);
    }
  }
}

function scanModelsDirectory(
  dirPath: string,
  relLabel: string,
  errors: string[]
): number {
  if (!fs.existsSync(dirPath) || !fs.statSync(dirPath).isDirectory()) {
    errors.push(`Missing models directory (${relLabel}): ${dirPath}`);
    return 0;
  }
  const files = fs.readdirSync(dirPath).filter((f) => f.endsWith(".json")).sort();
  if (files.length === 0) {
    errors.push(`Models directory has zero .json files (${relLabel}): ${dirPath}`);
    return 0;
  }

  const violations: string[] = [];
  for (const file of files) {
    const full = path.join(dirPath, file);
    let raw: string;
    let parsed: unknown;
    try {
      raw = fs.readFileSync(full, "utf8");
      parsed = JSON.parse(raw);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      violations.push(`${relLabel}/${file}: invalid JSON (${msg})`);
      continue;
    }

    const hits = new Set<string>();
    if (DATA_IMAGE_RE.test(raw)) hits.add("inline data:image");
    if (FILE_URL_RE.test(raw)) hits.add("file:// URL");
    scanModelJsonPurity(parsed, hits);

    if (hits.size > 0) {
      violations.push(`${relLabel}/${file}: ${[...hits].join(", ")}`);
    }
  }

  if (violations.length > 0) {
    const shown = violations.slice(0, 20);
    for (const v of shown) errors.push(`Model purity violation -> ${v}`);
    if (violations.length > shown.length) {
      errors.push(`... and ${violations.length - shown.length} more model purity violations in ${relLabel}`);
    }
  }

  return files.length;
}

export function verifyDataDist(
  distDir: string,
  options: VerifyDataOptions = {}
): VerifyDataReport {
  const warnMb = options.warnMb ?? DEFAULT_WARN_MB;
  const maxMb = options.maxMb ?? DEFAULT_MAX_MB;
  const resolvedDist = path.resolve(distDir);
  const warnings: string[] = [];
  const errors: string[] = [];
  const dirSizes: Record<string, number> = {};

  if (!fs.existsSync(resolvedDist) || !fs.statSync(resolvedDist).isDirectory()) {
    errors.push(`Output directory does not exist: ${resolvedDist}`);
    return {
      ok: false,
      distDir: resolvedDist,
      totalBytes: 0,
      totalMb: 0,
      fileCount: 0,
      dirSizes,
      scannedModelFiles: 0,
      warnings,
      errors,
    };
  }

  const { totalBytes, fileCount } = walkDirStats(resolvedDist, resolvedDist, dirSizes);
  const totalMb = totalBytes / MB;

  if (totalBytes > maxMb * MB) {
    errors.push(
      `Bundle size ${totalMb.toFixed(2)} MB (${totalBytes} bytes) exceeds ${maxMb} MB safety threshold (jsDelivr 50 MB hard limit).`
    );
  } else if (totalBytes > warnMb * MB) {
    warnings.push(
      `Bundle size ${totalMb.toFixed(2)} MB (${totalBytes} bytes) exceeds ${warnMb} MB warning threshold (approaching jsDelivr 50 MB limit).`
    );
  }

  const meta = readJsonChecked<Partial<MetaSummary>>(
    path.join(resolvedDist, "meta.json"),
    "meta.json",
    errors
  );
  if (!meta) {
    return {
      ok: false,
      distDir: resolvedDist,
      totalBytes,
      totalMb,
      fileCount,
      dirSizes,
      scannedModelFiles: 0,
      warnings,
      errors,
    };
  }

  if (meta.schemaVersion !== 1) {
    errors.push(`Expected meta.schemaVersion === 1, got ${String(meta.schemaVersion)}`);
  }
  const paths = meta.paths;
  if (!paths || typeof paths !== "object") {
    errors.push("Missing meta.paths object in meta.json");
    return {
      ok: false,
      distDir: resolvedDist,
      totalBytes,
      totalMb,
      fileCount,
      dirSizes,
      scannedModelFiles: 0,
      warnings,
      errors,
    };
  }

  // 1. Locales
  for (const loc of REQUIRED_LOCALES) {
    const rel = paths.locales?.[loc];
    const resolved = rel ? resolveInside(resolvedDist, rel) : null;
    if (!resolved) {
      errors.push(`Invalid or missing paths.locales.${loc} in meta.json`);
      continue;
    }
    const doc = readJsonChecked<Record<string, unknown>>(resolved, `paths.locales.${loc}`, errors);
    if (doc && (!Array.isArray(doc.item) || !Array.isArray(doc.block) || !Array.isArray(doc.entity))) {
      errors.push(`Locale JSON missing item/block/entity arrays: ${rel}`);
    }
  }

  // 2. Structured data JSON files
  const resolveMapPath = resolveInside(resolvedDist, paths.resolveMap);
  if (!resolveMapPath) {
    errors.push("Invalid or missing paths.resolveMap in meta.json");
  } else {
    const rmap = readJsonChecked<Record<string, unknown>>(resolveMapPath, "paths.resolveMap", errors);
    if (rmap && !Array.isArray(rmap.icons)) {
      errors.push(`resolve-map.json missing icons array: ${paths.resolveMap}`);
    }
  }

  const recipesPath = paths.recipes ? resolveInside(resolvedDist, paths.recipes) : null;
  if (!recipesPath) {
    errors.push("Invalid or missing paths.recipes in meta.json");
  } else {
    const rec = readJsonChecked<Record<string, unknown>>(recipesPath, "paths.recipes", errors);
    if (rec && (!rec.byOutput || typeof rec.byOutput !== "object")) {
      errors.push(`recipes.json missing byOutput map: ${paths.recipes}`);
    }
  }

  const renderHashesPath = paths.renderHashes ? resolveInside(resolvedDist, paths.renderHashes) : null;
  if (!renderHashesPath) {
    errors.push("Invalid or missing paths.renderHashes in meta.json");
  } else {
    readJsonChecked<Record<string, unknown>>(renderHashesPath, "paths.renderHashes", errors);
  }

  if (paths.variants) {
    const variantsPath = resolveInside(resolvedDist, paths.variants);
    if (!variantsPath) {
      errors.push(`Invalid paths.variants in meta.json: ${paths.variants}`);
    } else {
      const vdoc = readJsonChecked<Record<string, unknown>>(variantsPath, "paths.variants", errors);
      if (vdoc && (!vdoc.blocks || !vdoc.entities || typeof vdoc.blocks !== "object" || typeof vdoc.entities !== "object")) {
        errors.push(`variants.json missing blocks/entities maps: ${paths.variants}`);
      }
    }
  }

  // 3. trims3d manifest (+ optional palettesJson)
  const trimsDir = resolveInside(resolvedDist, paths.trims3d);
  if (!trimsDir || !fs.existsSync(trimsDir) || !fs.statSync(trimsDir).isDirectory()) {
    errors.push(`Missing trims3d directory: ${String(paths.trims3d)}`);
  } else {
    const manifest = readJsonChecked<Partial<Trims3dManifest>>(
      path.join(trimsDir, "manifest.json"),
      "trims3d/manifest.json",
      errors
    );
    if (manifest?.palettesJson) {
      const palPath = resolveInside(trimsDir, manifest.palettesJson);
      if (!palPath) {
        errors.push(`Invalid palettesJson path in trims3d/manifest.json: ${manifest.palettesJson}`);
      } else {
        readJsonChecked<Record<string, unknown>>(palPath, "trims3d palettesJson", errors);
      }
    }
  }

  // 4. All 7 SDK bundles
  for (const key of REQUIRED_SDK_KEYS) {
    const rel = paths.sdk?.[key];
    const resolved = rel ? resolveInside(resolvedDist, rel) : null;
    if (!resolved) {
      errors.push(`Invalid or missing paths.sdk.${key} in meta.json`);
      continue;
    }
    if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile() || fs.statSync(resolved).size === 0) {
      errors.push(`Missing or empty SDK artifact (paths.sdk.${key}): ${rel}`);
    }
  }

  // 5. Icons, textures, overlays directories
  const iconEntries = paths.icons ? Object.entries(paths.icons) : [];
  if (iconEntries.length === 0) {
    errors.push("meta.paths.icons is empty");
  } else {
    for (const [sizeKey, rel] of iconEntries) {
      const dir = resolveInside(resolvedDist, rel);
      if (!dir || !fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) {
        errors.push(`Missing icons directory for size ${sizeKey}: ${rel}`);
      } else if (fs.readdirSync(dir).length === 0) {
        errors.push(`Icons directory for size ${sizeKey} is empty: ${rel}`);
      }
    }
  }

  for (const [label, rel] of [
    ["textures", paths.textures],
    ["overlays", paths.overlays],
  ] as const) {
    const dir = resolveInside(resolvedDist, rel);
    if (!dir || !fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) {
      errors.push(`Missing ${label} directory: ${String(rel)}`);
    }
  }

  // 6. Purity scan for models/blocks & models/entities
  let scannedModelFiles = 0;
  const blockModelsDir = paths.models?.blocks ? resolveInside(resolvedDist, paths.models.blocks) : null;
  const entityModelsDir = paths.models?.entities ? resolveInside(resolvedDist, paths.models.entities) : null;
  if (!blockModelsDir) {
    errors.push("Invalid or missing paths.models.blocks in meta.json");
  } else {
    scannedModelFiles += scanModelsDirectory(blockModelsDir, paths.models!.blocks, errors);
  }
  if (!entityModelsDir) {
    errors.push("Invalid or missing paths.models.entities in meta.json");
  } else {
    scannedModelFiles += scanModelsDirectory(entityModelsDir, paths.models!.entities, errors);
  }

  return {
    ok: errors.length === 0,
    distDir: resolvedDist,
    totalBytes,
    totalMb,
    fileCount,
    dirSizes,
    scannedModelFiles,
    warnings,
    errors,
  };
}

function parseCliArgs(argv: string[]): { distDir: string; options: VerifyDataOptions } {
  let distDir = "./data-dist";
  const options: VerifyDataOptions = {};

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if ((arg === "--dir" || arg === "--out") && argv[i + 1]) {
      distDir = argv[++i];
    } else if (arg === "--warn-mb" && argv[i + 1]) {
      options.warnMb = Number(argv[++i]);
    } else if (arg === "--max-mb" && argv[i + 1]) {
      options.maxMb = Number(argv[++i]);
    } else if (!arg.startsWith("-")) {
      distDir = arg;
    }
  }
  return { distDir, options };
}

function printReport(report: VerifyDataReport): void {
  const isGha = process.env.GITHUB_ACTIONS === "true";
  console.log(`[verify-data] Target: ${report.distDir}`);
  console.log(
    `[verify-data] Total size: ${report.totalMb.toFixed(2)} MB (${report.totalBytes.toLocaleString("en-US")} bytes, ${report.fileCount} files)`
  );

  const sortedDirs = Object.entries(report.dirSizes).sort((a, b) => b[1] - a[1]);
  if (sortedDirs.length > 0) {
    const breakdown = sortedDirs
      .map(([name, bytes]) => `${name}=${(bytes / MB).toFixed(2)} MB`)
      .join(" | ");
    console.log(`[verify-data] Breakdown: ${breakdown}`);
  }
  console.log(`[verify-data] Scanned model JSON files: ${report.scannedModelFiles}`);

  for (const w of report.warnings) {
    if (isGha) console.log(`::warning::${w}`);
    else console.warn(`[verify-data] WARN: ${w}`);
  }
  for (const e of report.errors) {
    if (isGha) console.log(`::error::${e}`);
    else console.error(`[verify-data] ERROR: ${e}`);
  }
  if (report.ok) {
    console.log("[verify-data] PASS: Schema v1 contract, size budget, and model purity verified.");
  }
}

const isMain =
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isMain) {
  const { distDir, options } = parseCliArgs(process.argv.slice(2));
  const report = verifyDataDist(distDir, options);
  printReport(report);
  if (!report.ok) {
    process.exit(1);
  }
}
