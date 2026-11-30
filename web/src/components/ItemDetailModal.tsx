import React, { useEffect, useMemo, useRef, useState } from "react";
import type { BedrockRecipesBundle, CompactRecipe } from "@shulker-studio/bedrock-schema";
import { calcDurability, getMaxDurability } from "@shulker-studio/bedrock-resolver/durability";
import { CREATIVE_CATEGORIES, classifyCreativeCategory } from "@shulker-studio/bedrock-ui";
import { buildCatalogShareUrl } from "../lib/catalogUrl";
import {
  type RecipeUsageEntry,
  type RecipeUsageIndex,
  buildRecipeUsageIndex,
  lookupIngredientUsages,
  lookupStationUsages,
} from "../lib/recipeIndex";
import { CopyCode } from "./CopyCode";
import { Mc3DViewer } from "./Mc3DViewer";
import {
  type BlockPropertyDef,
  type BlockStateVariantSpec,
  type BlockStatesEntry,
  type CdnSourceKey,
  type EntityFormVariantSpec,
  type IconSize,
  type LegacyRef,
  type LocaleKey,
  type MetaLike,
  type ResolveIndex,
  buildGithubIssueUrl,
  copyText,
  formatHex,
  formatInt16Hex,
  getResourceTexturePaths,
  iconUrlFor,
  resolveDataPaths,
} from "../lib/cdn";

const MC_COLORS: Record<string, { zh: string; en: string; hex: string }> = {
  white: { zh: "白色", en: "White", hex: "#F9FFFE" },
  orange: { zh: "橙色", en: "Orange", hex: "#F9801D" },
  magenta: { zh: "品红色", en: "Magenta", hex: "#C74EBD" },
  light_blue: { zh: "淡蓝色", en: "Light Blue", hex: "#3AB3DA" },
  yellow: { zh: "黄色", en: "Yellow", hex: "#FED83D" },
  lime: { zh: "黄绿色", en: "Lime", hex: "#80C71F" },
  pink: { zh: "粉红色", en: "Pink", hex: "#F38BAA" },
  gray: { zh: "灰色", en: "Gray", hex: "#474F52" },
  light_gray: { zh: "淡灰色", en: "Light Gray", hex: "#9D9D97" },
  cyan: { zh: "青色", en: "Cyan", hex: "#169C9C" },
  purple: { zh: "紫色", en: "Purple", hex: "#8932B8" },
  blue: { zh: "蓝色", en: "Blue", hex: "#3C44AA" },
  brown: { zh: "棕色", en: "Brown", hex: "#835432" },
  green: { zh: "绿色", en: "Green", hex: "#5E7C16" },
  red: { zh: "红色", en: "Red", hex: "#B02E26" },
  black: { zh: "黑色", en: "Black", hex: "#1D1D21" },
};

const BED_COLOR_ORDER = [
  "white", "orange", "magenta", "light_blue", "yellow", "lime", "pink", "gray",
  "light_gray", "cyan", "purple", "blue", "brown", "green", "red", "black",
];

const BANNER_COLOR_ORDER = [
  "black", "red", "green", "brown", "blue", "purple", "cyan", "light_gray",
  "gray", "pink", "lime", "yellow", "light_blue", "magenta", "orange", "white",
];

const DYEABLE_ITEM_DEFAULTS: Record<string, { defaultHex: string; label: string; isFirework?: boolean }> = {
  leather_helmet: { defaultHex: "#A06540", label: "皮革帽子染色预览" },
  leather_chestplate: { defaultHex: "#A06540", label: "皮革外套染色预览" },
  leather_leggings: { defaultHex: "#A06540", label: "皮革裤子染色预览" },
  leather_boots: { defaultHex: "#A06540", label: "皮革靴子染色预览" },
  leather_horse_armor: { defaultHex: "#A06540", label: "皮革马铠染色预览" },
  wolf_armor: { defaultHex: "#D7A098", label: "狼铠染色预览" },
  firework_star: { defaultHex: "#8A8A8A", label: "烟火之星染色预览", isFirework: true },
};

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.replace(/^#/, ""), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export interface CatalogEntry {
  ID?: string | number;
  Hex?: string;
  namespace: string;
  name: string;
  maxLevel?: number;
}

export type { BedrockRecipesBundle as RecipesBundle, CompactRecipe };

const STATION_LABELS: Record<string, { zh: string; icon: string }> = {
  crafting_table: { zh: "工作台", icon: "crafting_table" },
  furnace: { zh: "熔炉", icon: "furnace" },
  blast_furnace: { zh: "高炉", icon: "blast_furnace" },
  smoker: { zh: "烟熏炉", icon: "smoker" },
  campfire: { zh: "营火", icon: "campfire" },
  soul_campfire: { zh: "灵魂营火", icon: "soul_campfire" },
  stonecutter: { zh: "切石机", icon: "stonecutter_block" },
  smithing_table: { zh: "锻造台", icon: "smithing_table" },
  cartography_table: { zh: "制图台", icon: "cartography_table" },
};

const EXTRA_3D_PREVIEW_ITEMS = new Set(["shield", "banner"]);

interface ItemDetailModalProps {
  cat: "item" | "block" | "entity";
  entry: CatalogEntry;
  hasBlockForm?: boolean;
  blockStates?: BlockStatesEntry | null;
  propertyDefs?: Record<string, BlockPropertyDef>;
  entityVariants?: EntityFormVariantSpec[] | null;
  allNames: { zh_CN: string; zh_TW: string; en_US: string };
  legacyRefs?: LegacyRef[];
  locale?: LocaleKey;
  recipesData?: BedrockRecipesBundle | null;
  recipeUsageIndex?: RecipeUsageIndex | null;
  lookupItemName?: (ns: string) => string;
  onSelectItem?: (ns: string) => void;
  repo: string;
  versionText: string;
  dataBase: string;
  uiBase: string;
  /** 对外复制直链使用的干净根地址（保留 `@data` 或显式 Tag）；未传时回退 `dataBase` */
  shareBase?: string;
  source?: CdnSourceKey;
  meta: MetaLike | null;
  resolveIndex: ResolveIndex | null;
  selectedSize: IconSize;
  onClose: () => void;
  onToast: (msg: string) => void;
}

export function ItemDetailModal({
  cat,
  entry,
  hasBlockForm,
  blockStates,
  propertyDefs,
  entityVariants,
  allNames,
  legacyRefs,
  locale = "zh_CN",
  recipesData,
  recipeUsageIndex,
  lookupItemName,
  onSelectItem,
  repo,
  versionText,
  dataBase,
  uiBase,
  shareBase,
  source = "jsdmirror",
  meta,
  resolveIndex,
  selectedSize,
  onClose,
  onToast,
}: ItemDetailModalProps) {
  const [enchanted, setEnchanted] = useState(false);
  const [show3D, setShow3D] = useState(false);
  const [selectedStateKey, setSelectedStateKey] = useState<string>("default");
  const [damage, setDamage] = useState(0);
  const [unbreaking, setUnbreaking] = useState(0);
  const [recipeIdx, setRecipeIdx] = useState(0);
  const [usesExpanded, setUsesExpanded] = useState(true);
  const [usesMode, setUsesMode] = useState<"ingredient" | "station">("ingredient");
  const [showAllUses, setShowAllUses] = useState(false);
  const dyeConfig = cat === "item" ? DYEABLE_ITEM_DEFAULTS[entry.namespace] || null : null;
  const [dyeHex, setDyeHex] = useState<string>(dyeConfig?.defaultHex || "#B02E26");
  const dyeCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const fallbackUsageIndex = useMemo(
    () => (recipeUsageIndex ? null : buildRecipeUsageIndex(recipesData)),
    [recipeUsageIndex, recipesData]
  );
  const effectiveUsageIndex = recipeUsageIndex || fallbackUsageIndex;

  const ingredientUsages = useMemo<RecipeUsageEntry[]>(
    () => (cat !== "entity" ? lookupIngredientUsages(effectiveUsageIndex, entry.namespace) : []),
    [cat, effectiveUsageIndex, entry.namespace]
  );
  const stationUsages = useMemo<RecipeUsageEntry[]>(
    () => (cat !== "entity" ? lookupStationUsages(effectiveUsageIndex, entry.namespace) : []),
    [cat, effectiveUsageIndex, entry.namespace]
  );

  useEffect(() => {
    setEnchanted(false);
    setShow3D(false);
    setSelectedStateKey("default");
    setDamage(0);
    setUnbreaking(0);
    setRecipeIdx(0);
    setShowAllUses(false);
    setUsesMode(ingredientUsages.length > 0 ? "ingredient" : stationUsages.length > 0 ? "station" : "ingredient");
    const cfg = cat === "item" ? DYEABLE_ITEM_DEFAULTS[entry.namespace] : null;
    setDyeHex(cfg?.defaultHex || "#B02E26");
  }, [cat, entry.namespace, ingredientUsages.length, stationUsages.length]);

  useEffect(() => {
    if (!dyeConfig) return;
    const canvas = dyeCanvasRef.current;
    if (!canvas) return;
    let cancelled = false;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      if (cancelled) return;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) return;
      const w = 128;
      const h = 128;
      canvas.width = w;
      canvas.height = h;
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      if (dyeHex.toUpperCase() === dyeConfig.defaultHex.toUpperCase()) return;
      const imgData = ctx.getImageData(0, 0, w, h);
      const data = imgData.data;
      const [dr, dg, db] = hexToRgb(dyeConfig.defaultHex);
      const [tr, tg, tb] = hexToRgb(dyeHex);
      const defLum = (0.299 * dr + 0.587 * dg + 0.114 * db) || 1;
      for (let i = 0; i < data.length; i += 4) {
        const a = data[i + 3];
        if (a < 10) continue;
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        if (dyeConfig.isFirework) {
          // Only re-tint the inner bright sparkle pixels of firework_star; preserve dark sphere
          if (lum > 105) {
            const factor = Math.min(1.25, lum / 170);
            data[i] = Math.min(255, Math.round(tr * factor));
            data[i + 1] = Math.min(255, Math.round(tg * factor));
            data[i + 2] = Math.min(255, Math.round(tb * factor));
          }
        } else {
          // Re-tint leather / wolf armor proportional to pixel luminance relative to default tint
          const factor = Math.min(1.45, lum / defLum);
          data[i] = Math.min(255, Math.round(tr * factor));
          data[i + 1] = Math.min(255, Math.round(tg * factor));
          data[i + 2] = Math.min(255, Math.round(tb * factor));
        }
      }
      ctx.putImageData(imgData, 0, 0);
    };
    img.src = iconUrlFor(dataBase, meta, resolveIndex, cat, entry.namespace, "128");
    return () => { cancelled = true; };
  }, [dyeConfig, dyeHex, dataBase, meta, resolveIndex, cat, entry.namespace]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const fullId = `minecraft:${entry.namespace}`;
  const texturePaths = cat !== "entity" ? getResourceTexturePaths(resolveIndex, entry.namespace) : [];
  const primaryTexPath = texturePaths[0]?.path || "";
  const maxDur = cat === "item" ? getMaxDurability(entry.namespace) : null;
  const creativeCatId = cat === "item" ? classifyCreativeCategory(entry.namespace) : null;
  const creativeCatInfo = creativeCatId ? CREATIVE_CATEGORIES.find((c) => c.id === creativeCatId) : null;
  const itemRecipes: CompactRecipe[] = cat !== "entity" ? (recipesData?.byOutput?.[entry.namespace] || []) : [];
  const activeRecipe = itemRecipes[recipeIdx] || itemRecipes[0] || null;
  const durInfo = maxDur ? calcDurability(entry.namespace, damage, { mode: "damage", unbreaking }) : null;

  const renderRecipeSlot = (rawId: string | null | undefined, count?: number, isOutput = false) => {
    if (!rawId) {
      return <span className={`mc-slot${isOutput ? " mc-slot-lg" : ""}`} />;
    }
    const isTag = rawId.startsWith("#");
    const tagMeta = isTag ? recipesData?.tags?.[rawId] : null;
    const iconId = isTag ? (tagMeta?.icon || rawId.slice(1)) : rawId;
    const label = isTag
      ? `${tagMeta?.[locale] || tagMeta?.zh_CN || rawId} (${rawId})`
      : (lookupItemName ? lookupItemName(rawId) : rawId);
    const src = iconUrlFor(dataBase, meta, resolveIndex, "item", iconId, "64");
    const clickable = !isTag && !isOutput && Boolean(onSelectItem);
    return (
      <span
        className={`mc-slot${isOutput ? " mc-slot-lg" : ""}${clickable ? " mc-slot-interactive" : ""}`}
        title={clickable ? `${label} (点击查看详情)` : label}
        onClick={clickable ? () => onSelectItem!(rawId) : undefined}
        style={{ cursor: clickable ? "pointer" : "default", position: "relative" }}
      >
        <span className="mc-icon">
          <img src={src} alt={iconId} />
          {count && count > 1 && <span className="mc-count">{count}</span>}
        </span>
        {isTag && (
          <span
            style={{
              position: "absolute",
              top: 1,
              left: 2,
              fontSize: 9,
              fontWeight: 800,
              color: "#ffd966",
              textShadow: "1px 1px 0 #000",
              lineHeight: 1,
              pointerEvents: "none",
            }}
          >
            #
          </span>
        )}
      </span>
    );
  };

  const renderRecipeStage = (rec: CompactRecipe) => {
    const outSlot = renderRecipeSlot(entry.namespace, rec.out, true);
    if (rec.t === "shaped" || (rec.t === "shapeless" && rec.s.includes("crafting_table"))) {
      const cells: Array<string | null> = Array(9).fill(null);
      if (rec.t === "shaped" && rec.p && rec.k) {
        for (let r = 0; r < Math.min(3, rec.p.length); r++) {
          const patternRow: string = rec.p[r];
          for (let c = 0; c < Math.min(3, patternRow.length); c++) {
            const ch = patternRow[c];
            if (ch && ch !== " " && rec.k[ch]) cells[r * 3 + c] = rec.k[ch];
          }
        }
      } else if (rec.t === "shapeless" && Array.isArray(rec.in)) {
        rec.in.slice(0, 9).forEach((id, i) => { cells[i] = id; });
      }
      return (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 14, flexWrap: "wrap", padding: "4px 0" }}>
          <div className="mc-grid" style={{ "--mc-cols": 3, "--mc-slot-size": "38px" }}>
            {cells.map((id, i) => <React.Fragment key={i}>{renderRecipeSlot(id)}</React.Fragment>)}
          </div>
          <span className="mc-progress-arrow" style={{ width: 38, height: 26 }} />
          {outSlot}
        </div>
      );
    }
    if (rec.t === "furnace") {
      const inp = typeof rec.in === "string" ? rec.in : "";
      return (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 18, padding: "4px 0" }}>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6 }}>
            {renderRecipeSlot(inp)}
            <span className="mc-furnace-flame" style={{ "--mc-burn": "85%" }}><i /></span>
            {renderRecipeSlot("coal")}
          </div>
          <span className="mc-progress-arrow" style={{ "--mc-progress": "70%", width: 40, height: 28 }}><i /></span>
          {outSlot}
        </div>
      );
    }
    if (rec.t === "smithing") {
      return (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 12, flexWrap: "wrap", padding: "6px 0" }}>
          <div style={{ display: "inline-flex", gap: 2 }}>
            {renderRecipeSlot(rec.tpl)}
            {renderRecipeSlot(rec.base)}
            {renderRecipeSlot(rec.add)}
          </div>
          <span className="mc-progress-arrow" style={{ width: 36, height: 24 }} />
          {outSlot}
        </div>
      );
    }
    // Stonecutter / Cartography shapeless
    const ins = Array.isArray(rec.in) ? rec.in : [];
    return (
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 14, flexWrap: "wrap", padding: "6px 0" }}>
        <div style={{ display: "inline-flex", gap: 4 }}>
          {ins.map((id, i) => <React.Fragment key={i}>{renderRecipeSlot(id)}</React.Fragment>)}
        </div>
        <span className="mc-progress-arrow" style={{ width: 38, height: 26 }} />
        {outSlot}
      </div>
    );
  };
  const iconMap = resolveDataPaths(meta).icons;
  const sizes: IconSize[] = (
    Object.keys(iconMap)
      .filter((k): k is IconSize => ["48", "64", "128", "256"].includes(k))
      .sort((a, b) => Number(b) - Number(a))
  );
  const visualBlockStates: BlockStateVariantSpec[] =
    cat !== "entity" ? (blockStates?.visualStates || []) : [];
  const entityVariantList: EntityFormVariantSpec[] =
    cat === "entity" ? (entityVariants || []) : [];
  const activeBlockState =
    selectedStateKey !== "default"
      ? visualBlockStates.find((s) => s.key === selectedStateKey) || null
      : null;
  const activeEntityVariant =
    selectedStateKey !== "default"
      ? entityVariantList.find((v) => v.key === selectedStateKey) || null
      : null;
  const hasBabyVariant = entityVariantList.some((v) => v.isBaby);
  const blockPropNames = cat !== "entity" ? (blockStates?.properties || []) : [];

  const canPreview3D =
    cat === "block" ||
    cat === "entity" ||
    Boolean(hasBlockForm) ||
    EXTRA_3D_PREVIEW_ITEMS.has(entry.namespace) ||
    visualBlockStates.length > 0 ||
    entityVariantList.length > 0 ||
    Boolean(resolveIndex?.blocks.has(entry.namespace)) ||
    texturePaths.some((tp) => tp.path.startsWith("textures/blocks/"));
  const activeUsesMode: "ingredient" | "station" =
    usesMode === "station" && stationUsages.length > 0
      ? "station"
      : ingredientUsages.length > 0
        ? "ingredient"
        : "station";
  const activeUsages = activeUsesMode === "station" ? stationUsages : ingredientUsages;
  const visibleUsages = showAllUses ? activeUsages : activeUsages.slice(0, 24);
  const itemShareUrl = buildCatalogShareUrl(location.href, {
    kind: "entry",
    cat,
    namespace: entry.namespace,
  });
  const displayPx: Record<string, number> = { "256": 108, "128": 76, "64": 56, "48": 44 };
  const glintUrl = `${uiBase.replace(/\/+$/, "")}/overlays/glint.png`;
  const copyBase = shareBase || dataBase;
  const directUrl = iconUrlFor(copyBase, meta, resolveIndex, cat, entry.namespace, selectedSize);
  const i16 = formatInt16Hex(entry.ID);
  const reportUrl = buildGithubIssueUrl(repo, {
    title: `[条目纠错] ${fullId} (${allNames.zh_CN || entry.name})`,
    labels: ["bug"],
    body: [
      `### 条目信息`,
      `- 分类：\`${cat}\``,
      `- Namespace：\`${fullId}\``,
      `- 简体中文：${allNames.zh_CN || "-"}`,
      `- 繁體中文：${allNames.zh_TW || "-"}`,
      `- English：${allNames.en_US || "-"}`,
      `- 数字 ID：\`${entry.ID ?? "-"}\``,
      `- 当前图标：${directUrl}`,
      `- 数据版本：\`${versionText}\``,
      ``,
      `### 问题描述（图标有误 / 翻译有误 / 其他）`,
      `（请描述发现的问题及正确内容）`,
    ].join("\n"),
  });

  return (
    <div className="mc-modal-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="mc-modal">
        <div className="mc-modal-head">
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
            <span>{entry.name}</span>
            <CopyCode value={fullId} onToast={onToast} style={{ fontSize: 11 }} />
          </span>
          <button type="button" className="mc-btn sm" onClick={onClose}>
            ×
          </button>
        </div>

        <div className="mc-modal-body">
          <div className="mc-well" style={{ display: "flex", justifyContent: "center", alignItems: "flex-end", gap: 14, flexWrap: "wrap", marginBottom: 12 }}>
            {sizes.map((sz) => {
              const u = iconUrlFor(dataBase, meta, resolveIndex, cat, entry.namespace, sz);
              const copyU = iconUrlFor(copyBase, meta, resolveIndex, cat, entry.namespace, sz);
              const d = displayPx[sz] || 64;
              return (
                <figure
                  key={sz}
                  style={{ margin: 0, textAlign: "center", cursor: "pointer" }}
                  title={`点击复制 ${sz}×${sz} 图片直链`}
                  onClick={() => copyText(copyU, onToast)}
                >
                  <span
                    className={`mc-icon mc-copy-icon${enchanted ? " enchanted" : ""}`}
                    style={{
                      "--mc-size": `${d}px`,
                      "--mc-icon": `url('${u}')`,
                      "--mc-glint-url": `url('${glintUrl}')`,
                      background: "rgba(0,0,0,0.18)",
                      border: "1px solid #373737",
                    }}
                  >
                    <img src={u} alt={entry.namespace} width={d} height={d} />
                    {durInfo && durInfo.showBar && (
                      <span
                        className="mc-durability"
                        style={{
                          "--mc-durability-pct": durInfo.cssVars["--mc-durability-pct"],
                          "--mc-durability-color": durInfo.cssVars["--mc-durability-color"],
                        }}
                      />
                    )}
                  </span>
                  <figcaption className="mc-copy-text" style={{ fontSize: 11, fontWeight: 700, marginTop: 4, color: "#1f1f1f" }}>
                    {sz}×{sz}
                  </figcaption>
                </figure>
              );
            })}
          </div>

          {(visualBlockStates.length > 0 || entityVariantList.length > 0) && (
            <div className="mc-well" style={{ marginBottom: 12 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap", fontSize: 12 }}>
                <strong style={{ marginRight: 2 }}>
                  {cat === "entity" ? "形态 / 变体：" : "方块状态："}
                </strong>
                <button
                  type="button"
                  className={`mc-btn sm${selectedStateKey === "default" ? " active" : ""}`}
                  onClick={() => setSelectedStateKey("default")}
                >
                  {cat === "entity" && hasBabyVariant ? "成年 (默认)" : "默认"}
                </button>
                {visualBlockStates.map((st) => (
                  <button
                    key={st.key}
                    type="button"
                    className={`mc-btn sm${selectedStateKey === st.key ? " active" : ""}`}
                    onClick={() => {
                      setSelectedStateKey(st.key);
                      setShow3D(true);
                    }}
                  >
                    {st.label}
                  </button>
                ))}
                {entityVariantList.map((ev) => (
                  <button
                    key={ev.key}
                    type="button"
                    className={`mc-btn sm${selectedStateKey === ev.key ? " active" : ""}`}
                    onClick={() => {
                      setSelectedStateKey(ev.key);
                      setShow3D(true);
                    }}
                  >
                    {ev.label}
                  </button>
                ))}
              </div>
              {!show3D && (
                <div style={{ fontSize: 11, color: "#4f4f4f", marginTop: 4 }}>
                  点击任意状态或形态即可直接展开 3D 实时预览
                </div>
              )}
            </div>
          )}

          {show3D && canPreview3D && (
            <div className="mc-well" style={{ marginBottom: 12 }}>
              <Mc3DViewer
                cat={cat}
                namespace={entry.namespace}
                dataBase={dataBase}
                meta={meta}
                resolveIndex={resolveIndex}
                source={source}
                activeBlockState={activeBlockState}
                activeEntityVariant={activeEntityVariant}
                onToast={onToast}
              />
            </div>
          )}

          {durInfo && (
            <div className="mc-well" style={{ marginBottom: 12, fontSize: 12 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 6 }}>
                <strong>耐久度模拟（durability.js）</strong>
                <span>
                  剩余 <code>{durInfo.remaining} / {durInfo.max}</code> ({durInfo.percent}%) ·{" "}
                  <span style={{ display: "inline-block", width: 10, height: 10, background: durInfo.colorHex, border: "1px solid #000", verticalAlign: "middle" }} />{" "}
                  <CopyCode value={durInfo.colorHex} onToast={onToast} />
                </span>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
                <span>损耗:</span>
                <input
                  type="range"
                  min={0}
                  max={durInfo.max}
                  value={damage}
                  onChange={(e) => setDamage(Number(e.target.value))}
                  style={{ flex: 1, minWidth: 130, accentColor: "#3c8527" }}
                />
                <code>{damage}</code>
                <select className="mc-select" style={{ height: 28 }} value={unbreaking} onChange={(e) => setUnbreaking(Number(e.target.value))}>
                  <option value={0}>无耐久附魔</option>
                  <option value={1}>耐久 I</option>
                  <option value={2}>耐久 II</option>
                  <option value={3}>耐久 III</option>
                </select>
              </div>
              {unbreaking > 0 && (
                <div style={{ marginTop: 6 }}>
                  期望有效剩余：<code>~{durInfo.effectiveRemaining}</code> / <code>~{durInfo.effectiveMax}</code> 次
                </div>
              )}
            </div>
          )}

          {dyeConfig && (
            <div className="mc-well" style={{ marginBottom: 12, fontSize: 12 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 6, marginBottom: 8 }}>
                <strong>{dyeConfig.label}</strong>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                  <CopyCode value={dyeHex.toUpperCase()} onToast={onToast} title="点击复制十六进制色值" />
                  <CopyCode
                    value={String(parseInt(dyeHex.replace(/^#/, ""), 16))}
                    onToast={onToast}
                    title="点击复制十进制颜色数值（NBT / 命令用）"
                  />
                </span>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
                <canvas
                  ref={dyeCanvasRef}
                  width={128}
                  height={128}
                  style={{
                    width: 80,
                    height: 80,
                    imageRendering: "pixelated",
                    background: "rgba(0,0,0,0.22)",
                    border: "2px solid #373737",
                    flexShrink: 0,
                  }}
                />
                <div style={{ flex: 1, minWidth: 200 }}>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginBottom: 8 }}>
                    {BED_COLOR_ORDER.map((c) => {
                      const info = MC_COLORS[c];
                      const active = dyeHex.toUpperCase() === info.hex.toUpperCase();
                      return (
                        <button
                          key={c}
                          type="button"
                          title={`${info.zh} (${info.en}) ${info.hex}`}
                          onClick={() => setDyeHex(info.hex)}
                          style={{
                            width: 22,
                            height: 22,
                            padding: 0,
                            background: info.hex,
                            border: active ? "2px solid #3c8527" : "2px solid #222",
                            boxShadow: active ? "0 0 0 1px #fff" : "inset 1px 1px 0 rgba(255,255,255,0.35)",
                            cursor: "pointer",
                          }}
                        />
                      );
                    })}
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <label style={{ display: "inline-flex", alignItems: "center", gap: 4, cursor: "pointer" }}>
                      <span>自定义:</span>
                      <input
                        type="color"
                        value={dyeHex}
                        onChange={(e) => setDyeHex(e.target.value)}
                        style={{ width: 28, height: 24, padding: 0, border: "1px solid #333", cursor: "pointer" }}
                      />
                    </label>
                    <button type="button" className="mc-btn sm" onClick={() => setDyeHex(dyeConfig.defaultHex)}>
                      恢复原色
                    </button>
                    <button
                      type="button"
                      className="mc-btn sm primary"
                      onClick={() => {
                        const cv = dyeCanvasRef.current;
                        if (!cv) return;
                        const a = document.createElement("a");
                        a.href = cv.toDataURL("image/png");
                        a.download = `${entry.namespace}_${dyeHex.replace(/^#/, "")}.png`;
                        a.click();
                      }}
                    >
                      下载染色 PNG
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {cat === "item" && (entry.namespace === "bed" || entry.namespace === "banner") && (() => {
            const isBed = entry.namespace === "bed";
            const order = isBed ? BED_COLOR_ORDER : BANNER_COLOR_ORDER;
            const suffix = isBed ? "_bed" : "_banner";
            const unitZh = isBed ? "床" : "旗帜";
            return (
              <div className="mc-well" style={{ marginBottom: 12, fontSize: 12 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 6, marginBottom: 8 }}>
                  <strong>16 色数据值变体（{entry.namespace}:0–15）</strong>
                  <span style={{ fontSize: 11, color: "#4f4f4f" }}>点击图标复制直链 · 点击代码复制旧版/命令数据值</span>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(112px, 1fr))", gap: 6 }}>
                  {order.map((c, idx) => {
                    const info = MC_COLORS[c];
                    const variantId = `${c}${suffix}`;
                    const u = iconUrlFor(dataBase, meta, resolveIndex, "item", variantId, selectedSize);
                    const copyU = iconUrlFor(copyBase, meta, resolveIndex, "item", variantId, selectedSize);
                    const auxCode = `${entry.namespace}:${idx}`;
                    return (
                      <div
                        key={c}
                        style={{
                          display: "flex",
                          flexDirection: "column",
                          alignItems: "center",
                          gap: 3,
                          padding: "6px 4px",
                          background: "rgba(0,0,0,0.08)",
                          border: "1px solid #8b8b8b",
                        }}
                      >
                        <img
                          src={u}
                          alt={variantId}
                          width={36}
                          height={36}
                          className="pixel mc-copy-icon"
                          title={`点击复制 ${info.zh}${unitZh} (${selectedSize}px) 图片直链`}
                          onClick={() => copyText(copyU, onToast)}
                        />
                        <div style={{ fontSize: 11, fontWeight: 700, color: "#1c1c1c" }}>{info.zh}{unitZh}</div>
                        <CopyCode value={auxCode} onToast={onToast} style={{ fontSize: 10 }} />
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })()}

          {activeRecipe && (
            <div className="mc-well" style={{ marginBottom: 12, fontSize: 12 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 6, marginBottom: 8 }}>
                <strong style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                  <span>获取配方</span>
                  <span style={{ fontWeight: 400, color: "#4f4f4f" }}>
                    ({activeRecipe.s.map((st) => STATION_LABELS[st]?.zh || st).join(" / ")}
                    {activeRecipe.t === "shapeless" && activeRecipe.s.includes("crafting_table") ? " · 无序" : ""})
                  </span>
                </strong>
                {itemRecipes.length > 1 && (
                  <div style={{ display: "inline-flex", flexWrap: "wrap", gap: 4 }}>
                    {itemRecipes.map((rec, idx) => {
                      const st = rec.s[0] || "crafting_table";
                      const stInfo = STATION_LABELS[st] || { zh: st, icon: "crafting_table" };
                      return (
                        <button
                          key={idx}
                          type="button"
                          className={`mc-btn sm${idx === recipeIdx ? " active" : ""}`}
                          style={{ height: 24, padding: "0 7px", display: "inline-flex", alignItems: "center", gap: 4 }}
                          onClick={() => setRecipeIdx(idx)}
                        >
                          <img src={iconUrlFor(dataBase, meta, resolveIndex, "item", stInfo.icon, "48")} width={14} height={14} className="pixel" alt="" />
                          <span>{stInfo.zh}{itemRecipes.length > 2 ? ` #${idx + 1}` : ""}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
              {renderRecipeStage(activeRecipe)}
              <div style={{ textAlign: "center", fontSize: 11, color: "#4f4f4f", marginTop: 4 }}>
                点击配方原料格子可直接跳转查看原料详情{activeRecipe.t === "shaped" || activeRecipe.t === "shapeless" ? " · 标注 # 的格子表示通用标签材料" : ""}
              </div>
            </div>
          )}

          {(ingredientUsages.length > 0 || stationUsages.length > 0) && (
            <div className="mc-well" style={{ marginBottom: 12, fontSize: 12 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 6 }}>
                <strong style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                  <span>
                    {activeUsesMode === "station" ? "作为工作站可用于" : "作为原料可用于"}（{activeUsages.length} 个配方）
                  </span>
                </strong>
                <div style={{ display: "inline-flex", alignItems: "center", gap: 4, flexWrap: "wrap" }}>
                  {ingredientUsages.length > 0 && stationUsages.length > 0 && (
                    <>
                      <button
                        type="button"
                        className={`mc-btn sm${activeUsesMode === "ingredient" ? " active" : ""}`}
                        onClick={() => {
                          setUsesMode("ingredient");
                          setShowAllUses(false);
                          setUsesExpanded(true);
                        }}
                      >
                        作为原料 ({ingredientUsages.length})
                      </button>
                      <button
                        type="button"
                        className={`mc-btn sm${activeUsesMode === "station" ? " active" : ""}`}
                        onClick={() => {
                          setUsesMode("station");
                          setShowAllUses(false);
                          setUsesExpanded(true);
                        }}
                      >
                        工作站配方 ({stationUsages.length})
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    className="mc-btn sm"
                    onClick={() => setUsesExpanded((v) => !v)}
                  >
                    {usesExpanded ? "收起" : "展开"}
                  </button>
                </div>
              </div>

              {usesExpanded && (
                <>
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(auto-fill, minmax(168px, 1fr))",
                      gap: 6,
                      marginTop: 8,
                    }}
                  >
                    {visibleUsages.map((u) => {
                      const outName = lookupItemName ? lookupItemName(u.outputId) : u.outputId;
                      const outSrc = iconUrlFor(dataBase, meta, resolveIndex, "item", u.outputId, "64");
                      const stInfo = STATION_LABELS[u.station] || { zh: u.station, icon: "crafting_table" };
                      const stSrc = iconUrlFor(dataBase, meta, resolveIndex, "item", stInfo.icon, "48");
                      return (
                        <button
                          key={`${u.outputId}::${u.recipeIndex}::${u.matchedVia}`}
                          type="button"
                          className="mc-usage-card"
                          title={`点击查看 ${outName} (${u.outputId})`}
                          onClick={() => onSelectItem?.(u.outputId)}
                        >
                          <span className="mc-slot" style={{ "--mc-slot-size": "38px", flexShrink: 0 }}>
                            <span className="mc-icon">
                              <img src={outSrc} alt={u.outputId} />
                              {u.recipe.out > 1 && <span className="mc-count">{u.recipe.out}</span>}
                            </span>
                          </span>
                          <span style={{ minWidth: 0, flex: 1, display: "flex", flexDirection: "column", gap: 2 }}>
                            <span
                              style={{
                                fontSize: 12,
                                fontWeight: 700,
                                whiteSpace: "nowrap",
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                              }}
                            >
                              {outName}
                            </span>
                            <span style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 10, color: "#4f4f4f" }}>
                              <img src={stSrc} width={14} height={14} className="pixel" style={{ width: 14, height: 14, flexShrink: 0 }} alt="" />
                              <span>{stInfo.zh}</span>
                              {u.viaTag && <span>· {u.matchedVia}</span>}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {activeUsages.length > 24 && !showAllUses && (
                    <div style={{ textAlign: "center", marginTop: 8 }}>
                      <button
                        type="button"
                        className="mc-btn sm"
                        onClick={() => setShowAllUses(true)}
                      >
                        展开剩余 {activeUsages.length - 24} 个配方
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          <div className="mc-table-wrap">
            <table className="mc-table" style={{ fontSize: 12 }}>
              <tbody>
                <tr><td style={{ width: 92, fontWeight: 700 }}>简体中文</td><td>{allNames.zh_CN || "-"}</td></tr>
                <tr><td style={{ fontWeight: 700 }}>繁體中文</td><td>{allNames.zh_TW || "-"}</td></tr>
                <tr><td style={{ fontWeight: 700 }}>English</td><td>{allNames.en_US || "-"}</td></tr>
                <tr><td style={{ fontWeight: 700 }}>Namespace</td><td><CopyCode value={fullId} onToast={onToast} /></td></tr>
                {creativeCatInfo && (
                  <tr>
                    <td style={{ fontWeight: 700 }}>创造栏分类</td>
                    <td>
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                        <img src={iconUrlFor(dataBase, meta, resolveIndex, "item", creativeCatInfo.itemIcon, "48")} width={16} height={16} className="pixel" alt="" />
                        <strong>{creativeCatInfo.title}</strong>
                        <span style={{ color: "#555" }}>({creativeCatInfo.en})</span>
                      </span>
                    </td>
                  </tr>
                )}
                {legacyRefs && legacyRefs.length > 0 && (
                  <tr>
                    <td style={{ fontWeight: 700 }}>旧版 ID</td>
                    <td>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 5, alignItems: "center" }}>
                        {legacyRefs.map((lr) => (
                          <CopyCode
                            key={lr.label}
                            value={lr.label}
                            onToast={onToast}
                            title={`点击复制旧版 ID${lr.data !== undefined ? "/数据值" : ""}: ${lr.label}`}
                          />
                        ))}
                      </div>
                    </td>
                  </tr>
                )}
                {blockPropNames.length > 0 && (
                  <tr>
                    <td style={{ fontWeight: 700, verticalAlign: "top" }}>方块状态属性</td>
                    <td>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
                        {blockPropNames.map((propName) => {
                          const def = propertyDefs?.[propName];
                          let valDesc = "";
                          if (def && def.values.length > 0) {
                            if (def.type === "int" && def.values.length > 3) {
                              valDesc = `: ${def.values[0]}..${def.values[def.values.length - 1]}`;
                            } else {
                              valDesc = `: ${def.values.slice(0, 4).join("/")}${def.values.length > 4 ? "…" : ""}`;
                            }
                          }
                          return (
                            <CopyCode
                              key={propName}
                              value={propName}
                              onToast={onToast}
                              title={`点击复制方块状态属性名 ${propName}`}
                              style={{ fontSize: 11 }}
                            >
                              {propName}{valDesc}
                            </CopyCode>
                          );
                        })}
                      </div>
                    </td>
                  </tr>
                )}
                {maxDur && <tr><td style={{ fontWeight: 700 }}>最大耐久</td><td><CopyCode value={String(maxDur)} onToast={onToast} /></td></tr>}
                {entry.ID !== undefined && (
                  <tr>
                    <td style={{ fontWeight: 700 }}>数字 ID</td>
                    <td>
                      <CopyCode value={String(entry.ID)} onToast={onToast} />
                      {entry.Hex && <> · <CopyCode value={formatHex(entry.Hex)} onToast={onToast} /></>}
                      {i16 && <> · int16 <CopyCode value={i16} onToast={onToast} /></>}
                    </td>
                  </tr>
                )}
                {texturePaths.length > 0 && (
                  <tr>
                    <td style={{ fontWeight: 700, verticalAlign: "top" }}>材质包路径</td>
                    <td>
                      {texturePaths.length === 1 ? (
                        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
                          <CopyCode
                            value={texturePaths[0].path}
                            onToast={onToast}
                            title={
                              texturePaths[0].isEntitySheet
                                ? "点击复制该条目对应的实体模型贴图路径"
                                : "点击复制材质包内贴图路径（可直接用作表单按钮图标）"
                            }
                          />
                          <span style={{ fontSize: 11, color: "#555" }}>
                            {texturePaths[0].isEntitySheet
                              ? "3D 实体 UV 贴图（原版无独立 2D 表单图标）"
                              : "表单图标可用"}
                          </span>
                        </div>
                      ) : (
                        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                          {texturePaths.map((tp) => (
                            <div key={tp.key} style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
                              <span
                                style={{
                                  display: "inline-block",
                                  minWidth: 46,
                                  padding: "1px 5px",
                                  fontSize: 11,
                                  fontWeight: 700,
                                  textAlign: "center",
                                  background: "#b8b8b8",
                                  color: "#222",
                                  border: "1px solid #6b6b6b",
                                }}
                              >
                                {tp.label}
                              </span>
                              <CopyCode
                                value={tp.path}
                                onToast={onToast}
                                title={`点击复制${tp.label}材质路径（可直接用作表单按钮图标）`}
                              />
                            </div>
                          ))}
                          <span style={{ fontSize: 11, color: "#555" }}>点击任意面路径即可复制，可直接作为 Script API / LSE 表单按钮图标</span>
                        </div>
                      )}
                    </td>
                  </tr>
                )}
                <tr>
                  <td style={{ fontWeight: 700 }}>图标直链</td>
                  <td style={{ wordBreak: "break-all" }}>
                    <CopyCode value={directUrl} onToast={onToast} title="点击复制图标直链" />
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div style={{ marginTop: 14, display: "flex", flexWrap: "wrap", gap: 8, justifyContent: "center" }}>
            <label className="mc-check-btn">
              <input type="checkbox" checked={enchanted} onChange={(e) => setEnchanted(e.target.checked)} />
              附魔流光预览
            </label>
            {canPreview3D && (
              <button
                type="button"
                className={`mc-btn${show3D ? " active" : ""}`}
                onClick={() => setShow3D((v) => !v)}
              >
                {show3D ? "隐藏 3D 预览" : "3D 实时预览"}
              </button>
            )}
            <button type="button" className="mc-btn" onClick={() => copyText(fullId, onToast)}>
              复制 ID
            </button>
            {primaryTexPath && (
              <button
                type="button"
                className="mc-btn"
                onClick={() => copyText(primaryTexPath, onToast)}
                title={`复制材质包路径: ${primaryTexPath}`}
              >
                复制材质路径
              </button>
            )}
            <button type="button" className="mc-btn" onClick={() => copyText(directUrl, onToast)}>
              复制图标直链
            </button>
            <button type="button" className="mc-btn" onClick={() => copyText(itemShareUrl, onToast)}>
              复制条目链接
            </button>
            <a className="mc-btn" href={reportUrl} target="_blank" rel="noopener noreferrer" title="在 GitHub 提交该条目的图标或翻译纠错 Issue">
              反馈此条目
            </a>
            <button type="button" className="mc-btn primary" onClick={onClose}>
              关闭
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
