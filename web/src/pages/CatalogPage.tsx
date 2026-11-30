import React, { useEffect, useMemo, useRef, useState } from "react";
import type { BedrockRecipesBundle, DataValueDocument } from "@shulker-studio/bedrock-schema";
import { CREATIVE_CATEGORIES, classifyCreativeCategory, configureMcUi } from "@shulker-studio/bedrock-ui";
import { ClassicShell } from "../components/ClassicShell";
import { CopyCode } from "../components/CopyCode";
import { type CatalogEntry, ItemDetailModal } from "../components/ItemDetailModal";
import { MechanicDetailModal } from "../components/MechanicDetailModal";
import { PotionDetailModal } from "../components/PotionDetailModal";
import { useBedrockData } from "../hooks/useBedrockData";
import { type CatalogTab, buildCatalogUrl, parseCatalogDeepLink } from "../lib/catalogUrl";
import {
  EFFECT_POLARITY_META,
  ENCHANT_EQUIP_GROUPS,
  type EffectPolarity,
  findPotionsForEffect,
  getEffectMeta,
  getEnchantCategoryBuckets,
  getEnchantMeta,
} from "../lib/mechanicsMeta";
import { POTION_RECIPES } from "../lib/potionRecipes";
import { buildRecipeUsageIndex } from "../lib/recipeIndex";
import {
  type IconSize,
  type LocaleKey,
  type MetaLike,
  type PotionMetaEntry,
  type ResolveIndex,
  type ResolveMapDocument,
  type VariantsManifest,
  buildLegacyReverseIndex,
  buildPreservedQuery,
  buildShareBaseUrl,
  buildShareUiBaseUrl,
  copyText,
  dataPathUrl,
  effectIconUrlFor,
  fetchJsonOptional,
  fetchJsonStrict,
  formatHex,
  formatInt16Hex,
  getResourceTexturePaths,
  getUrlParams,
  iconUrlFor,
  resolveLegacyQuery,
} from "../lib/cdn";
import { useSiteSettings, useToast } from "../lib/useSite";

type CreativeCategoryFilter = "all" | "construction" | "nature" | "equipment" | "items";
type EnchantFilter = "all" | "armor" | "melee" | "ranged" | "tool" | "treasure" | "curse";

type IndexedLocaleDoc = DataValueDocument & {
  __byCat: Record<string, Map<string, CatalogEntry>>;
};

interface HoverTipState {
  title: string;
  ns: string;
  idText: string;
  legacyText?: string;
  x: number;
  y: number;
}

const ROMAN = ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];

export function CatalogPage() {
  const { settings, updateSettings } = useSiteSettings();
  const { toastMsg, showToast } = useToast();

  const initialCat = (() => {
    const params = getUrlParams();
    const raw = params.get("cat") || "item";
    if (raw === "ui") {
      // Redirect legacy ?cat=ui links cleanly to dev.html
      location.replace(`./dev.html${buildPreservedQuery({ cat: null })}`);
      return "item";
    }
    return parseCatalogDeepLink(params).tab;
  })();

  const [tab, setTab] = useState<CatalogTab>(initialCat);
  const [query, setQuery] = useState("");
  const [viewMode, setViewMode] = useState<"card" | "slot">("card");
  const [blockFilter, setBlockFilter] = useState<"all" | "distinct">("all");
  const [creativeCat, setCreativeCat] = useState<CreativeCategoryFilter>("all");
  const [effectPolarityFilter, setEffectPolarityFilter] = useState<"all" | EffectPolarity>("all");
  const [enchantFilter, setEnchantFilter] = useState<EnchantFilter>("all");
  const [limit, setLimit] = useState(240);

  const [meta, setMeta] = useState<MetaLike | null>(null);
  const [resolveMap, setResolveMap] = useState<ResolveMapDocument | null>(null);
  const [recipesData, setRecipesData] = useState<BedrockRecipesBundle | null>(null);
  const [variantsData, setVariantsData] = useState<VariantsManifest | null>(null);
  const [resolveIndex, setResolveIndex] = useState<ResolveIndex | null>(null);
  const [docs, setDocs] = useState<Record<LocaleKey, IndexedLocaleDoc | null>>({
    zh_CN: null,
    zh_TW: null,
    en_US: null,
  });

  const [detailTarget, setDetailTarget] = useState<{ cat: "item" | "block" | "entity"; entry: CatalogEntry } | null>(null);
  const [potionDetailAux, setPotionDetailAux] = useState<number | null>(null);
  const [mechanicTarget, setMechanicTarget] = useState<{ cat: "effect" | "enchant"; entry: CatalogEntry } | null>(null);
  const [hoverTip, setHoverTip] = useState<HoverTipState | null>(null);
  const deepLinkAppliedRef = useRef(false);

  const { loading, error } = useBedrockData({
    settings,
    updateSettings,
    errorVersionText: "加载失败",
    load: async ({ base, paths }) => {
      const [zhCN, zhTW, enUS, rmap, rec, variants] = await Promise.all([
        fetchJsonStrict<DataValueDocument>(dataPathUrl(base, paths.locales.zh_CN)),
        fetchJsonStrict<DataValueDocument>(dataPathUrl(base, paths.locales.zh_TW)),
        fetchJsonStrict<DataValueDocument>(dataPathUrl(base, paths.locales.en_US)),
        fetchJsonOptional<ResolveMapDocument>(dataPathUrl(base, paths.resolveMap)),
        fetchJsonOptional<BedrockRecipesBundle>(dataPathUrl(base, paths.recipes)),
        fetchJsonOptional<VariantsManifest>(dataPathUrl(base, paths.variants)),
      ]);
      return { zhCN, zhTW, enUS, rmap, rec, variants };
    },
    onSuccess: (result, { base, uiBase, meta: loadedMeta, paths }) => {
      const rIdx: ResolveIndex | null = result.rmap
        ? {
            map: result.rmap,
            icons: new Set(result.rmap.icons || []),
            blocks: new Set(result.rmap.blocks || []),
            entities: new Set(result.rmap.entities || []),
          }
        : null;

      const nextDocs: Record<LocaleKey, IndexedLocaleDoc | null> = {
        zh_CN: null,
        zh_TW: null,
        en_US: null,
      };
      for (const [loc, doc] of [
        ["zh_CN", result.zhCN],
        ["zh_TW", result.zhTW],
        ["en_US", result.enUS],
      ] as const) {
        const byCat: Record<string, Map<string, CatalogEntry>> = {};
        for (const k of ["item", "block", "entity", "effect", "enchant", "biome"] as const) {
          byCat[k] = new Map(doc[k].map((x) => [x.namespace, x]));
        }
        nextDocs[loc] = { ...doc, __byCat: byCat };
      }

      setMeta(loadedMeta);
      setResolveMap(result.rmap);
      setRecipesData(result.rec || null);
      setVariantsData(result.variants || null);
      setResolveIndex(rIdx);
      setDocs(nextDocs);
      configureMcUi({
        baseUrl: base,
        uiBaseUrl: uiBase,
        size: settings.size,
        imageDirs: paths.icons,
        resolveIndex: rIdx,
        effectAliases: result.rmap?.overlays?.ui?.effectAliases || {},
        effects: result.rmap?.overlays?.ui?.effects || null,
        creativeItems: result.zhCN.item.map((x) => x.namespace),
        recipes: result.rec || null,
      });
    },
  });

  const syncUrlState = (nextTab: CatalogTab, target: Parameters<typeof buildCatalogUrl>[1]["target"]) => {
    try {
      history.replaceState(null, "", buildCatalogUrl(location.href, { tab: nextTab, target }));
    } catch {
      // ignore URL update failures
    }
  };

  const openDetailTarget = (next: { cat: "item" | "block" | "entity"; entry: CatalogEntry } | null) => {
    setPotionDetailAux(null);
    setMechanicTarget(null);
    setDetailTarget(next);
    if (next) {
      syncUrlState(next.cat, { kind: "entry", cat: next.cat, namespace: next.entry.namespace });
    } else {
      syncUrlState(tab, null);
    }
  };

  const openPotionDetail = (aux: number | null) => {
    setDetailTarget(null);
    setMechanicTarget(null);
    setPotionDetailAux(aux);
    if (aux !== null) {
      syncUrlState("potion", { kind: "potion", aux });
    } else {
      syncUrlState(tab, null);
    }
  };

  const openMechanicDetail = (next: { cat: "effect" | "enchant"; entry: CatalogEntry } | null) => {
    setDetailTarget(null);
    setPotionDetailAux(null);
    setMechanicTarget(next);
    if (next) {
      syncUrlState(next.cat, { kind: "entry", cat: next.cat, namespace: next.entry.namespace });
    } else {
      syncUrlState(tab, null);
    }
  };

  const switchTab = (next: CatalogTab) => {
    setTab(next);
    setLimit(240);
    setHoverTip(null);
    setDetailTarget(null);
    setPotionDetailAux(null);
    setMechanicTarget(null);
    syncUrlState(next, null);
  };

  const legacyHit = useMemo(() => resolveLegacyQuery(resolveIndex, query), [resolveIndex, query]);
  const legacyReverse = useMemo(() => buildLegacyReverseIndex(resolveMap), [resolveMap]);
  const recipeUsageIndex = useMemo(() => buildRecipeUsageIndex(recipesData), [recipesData]);

  const activeDoc = docs[settings.locale];

  const potionsByAux = useMemo(() => {
    const m = new Map<number, PotionMetaEntry>();
    for (const p of resolveMap?.potions || []) m.set(p.aux, p);
    return m;
  }, [resolveMap]);

  useEffect(() => {
    if (!activeDoc || deepLinkAppliedRef.current) return;
    deepLinkAppliedRef.current = true;
    const { target, hasExplicitCat } = parseCatalogDeepLink(getUrlParams());
    if (!target) return;

    if (target.kind === "potion") {
      if (potionsByAux.has(target.aux)) {
        setTab("potion");
        setPotionDetailAux(target.aux);
      }
      return;
    }

    if (target.cat === "effect" || target.cat === "enchant") {
      const found = activeDoc.__byCat?.[target.cat]?.get(target.namespace);
      if (found) {
        setTab(target.cat);
        setMechanicTarget({ cat: target.cat, entry: found });
      }
      return;
    }

    const searchCats: Array<"item" | "block" | "entity"> = hasExplicitCat
      ? [target.cat]
      : ["item", "block", "entity"];
    const aliasTarget = resolveMap?.aliases?.[target.namespace];
    const candidateIds = aliasTarget && aliasTarget !== target.namespace
      ? [target.namespace, aliasTarget]
      : [target.namespace];

    for (const candidateId of candidateIds) {
      for (const candidateCat of searchCats) {
        const found = activeDoc.__byCat?.[candidateCat]?.get(candidateId);
        if (found) {
          setTab(candidateCat);
          setDetailTarget({ cat: candidateCat, entry: found });
          return;
        }
      }
    }
  }, [activeDoc, potionsByAux, resolveMap]);

  const counts = useMemo(
    () => ({
      item: activeDoc?.item?.length ?? 0,
      potion: resolveMap?.potions?.length ?? 0,
      block: activeDoc?.block?.length ?? 0,
      entity: activeDoc?.entity?.length ?? 0,
      effect: activeDoc?.effect?.length ?? 0,
      enchant: activeDoc?.enchant?.length ?? 0,
      biome: activeDoc?.biome?.length ?? 0,
    }),
    [activeDoc, resolveMap]
  );

  const creativeCounts = useMemo(() => {
    const c: Record<string, number> = { all: 0, construction: 0, nature: 0, equipment: 0, items: 0 };
    for (const it of (activeDoc?.item || []) as CatalogEntry[]) {
      c.all++;
      const k = classifyCreativeCategory(it.namespace);
      c[k] = (c[k] || 0) + 1;
    }
    return c;
  }, [activeDoc]);

  const filteredItems = useMemo<CatalogEntry[]>(() => {
    if (!activeDoc || tab === "potion") return [];
    let list: CatalogEntry[] = activeDoc[tab] || [];
    if (tab === "item" && creativeCat !== "all") {
      list = list.filter((it) => classifyCreativeCategory(it.namespace) === creativeCat);
    }
    if (tab === "block" && blockFilter === "distinct" && resolveIndex) {
      list = list.filter((it) => resolveIndex.blocks.has(it.namespace));
    }
    if (tab === "effect" && effectPolarityFilter !== "all") {
      list = list.filter((it) => getEffectMeta(it.namespace).polarity === effectPolarityFilter);
    }
    if (tab === "enchant" && enchantFilter !== "all") {
      list = list.filter((it) => {
        const em = getEnchantMeta(it.namespace);
        if (enchantFilter === "treasure") return Boolean(em.isTreasure);
        if (enchantFilter === "curse") return Boolean(em.isCurse);
        const buckets = getEnchantCategoryBuckets(em);
        return buckets.includes(enchantFilter) || buckets.includes("universal");
      });
    }
    const q = query.trim().toLowerCase();
    if (!q) return list;
    const qClean = q.replace(/^minecraft:/, "");
    return list.filter((it) => {
      if ((it.namespace || "").toLowerCase().includes(qClean)) return true;
      if ((it.name || "").toLowerCase().includes(q)) return true;
      if (it.ID !== undefined && String(it.ID).toLowerCase() === q) return true;
      if (it.Hex && (it.Hex.toLowerCase() === q || formatHex(it.Hex).toLowerCase() === q)) return true;
      const i16 = it.ID !== undefined ? formatInt16Hex(it.ID).toLowerCase() : "";
      if (i16 && (i16 === q || i16.slice(2) === q)) return true;
      const legList = legacyReverse.get(it.namespace);
      if (legList && legList.some((lr) => lr.label.toLowerCase().includes(qClean) || lr.id.toLowerCase().includes(qClean))) {
        return true;
      }
      for (const loc of ["zh_CN", "zh_TW", "en_US"] as LocaleKey[]) {
        const alt = docs[loc]?.__byCat?.[tab]?.get(it.namespace)?.name;
        if (alt && alt.toLowerCase().includes(q)) return true;
      }
      if (tab === "effect" && getEffectMeta(it.namespace).summary.toLowerCase().includes(q)) return true;
      if (tab === "enchant" && getEnchantMeta(it.namespace).summary.toLowerCase().includes(q)) return true;
      if (tab === "item" || tab === "block") {
        const tps = getResourceTexturePaths(resolveIndex, it.namespace);
        if (tps.some((tp) => tp.path.toLowerCase().includes(q))) return true;
      }
      return false;
    });
  }, [activeDoc, docs, tab, creativeCat, blockFilter, effectPolarityFilter, enchantFilter, resolveIndex, legacyReverse, query]);

  const filteredPotions = useMemo<PotionMetaEntry[]>(() => {
    const potions = resolveMap?.potions || [];
    const q = query.trim().toLowerCase();
    if (!q) return potions;
    return potions.filter(
      (p) =>
        String(p.aux) === q ||
        (p.arrowAux !== null && String(p.arrowAux) === q) ||
        (p.effect || "").toLowerCase().includes(q) ||
        (p.zh_CN || "").toLowerCase().includes(q) ||
        (p.zh_TW || "").toLowerCase().includes(q) ||
        (p.en_US || "").toLowerCase().includes(q) ||
        `potion:${p.aux}` === q ||
        `splash_potion:${p.aux}` === q ||
        `lingering_potion:${p.aux}` === q
    );
  }, [resolveMap, query]);

  const getAllNames = (cat: string, ns: string) => ({
    zh_CN: docs.zh_CN?.__byCat?.[cat]?.get(ns)?.name || "",
    zh_TW: docs.zh_TW?.__byCat?.[cat]?.get(ns)?.name || "",
    en_US: docs.en_US?.__byCat?.[cat]?.get(ns)?.name || "",
  });

  const isVisualTab = tab === "item" || tab === "block" || tab === "entity";
  const shareBase = buildShareBaseUrl(settings);
  const shareUiBase = buildShareUiBaseUrl(settings);
  const glintOverlayUrl = `${settings.uiBase.replace(/\/+$/, "")}/overlays/glint.png`;
  const sideIcon = (ns: string, c: "item" | "block" | "entity" = "item") =>
    settings.dataBase ? iconUrlFor(settings.dataBase, meta, resolveIndex, c, ns, "48") : "";

  const sidebarGroups: Array<{ heading: string; items: Array<{ key: CatalogTab; label: string; iconNs: string; iconCat?: "item" | "block" | "entity" }> }> = [
    {
      heading: "实体与物品",
      items: [
        { key: "item", label: "物品 Items", iconNs: "diamond_sword" },
        { key: "potion", label: "药水 & 药箭", iconNs: "potion_healing" },
        { key: "block", label: "方块 Blocks", iconNs: "grass_block" },
        { key: "entity", label: "实体 Entities", iconNs: "creeper", iconCat: "entity" },
      ],
    },
    {
      heading: "机制与世界",
      items: [
        { key: "effect", label: "状态效果", iconNs: "beacon" },
        { key: "enchant", label: "魔咒", iconNs: "enchanted_book" },
        { key: "biome", label: "生物群系", iconNs: "filled_map" },
      ],
    },
  ];

  const tabTitles: Record<CatalogTab, string> = {
    item: "物品 Items",
    potion: "药水 & 药箭数据值 (0–46)",
    block: "方块 Blocks",
    entity: "实体 Entities",
    effect: "状态效果 Effects",
    enchant: "魔咒 Enchantments",
    biome: "生物群系 Biomes",
  };

  const cardIconBoxPx = settings.size === "48" ? 56 : settings.size === "64" ? 64 : settings.size === "256" ? 86 : 74;

  return (
    <ClassicShell
      activePillar="catalog"
      settings={settings}
      onChangeSettings={(patch) => updateSettings(patch)}
      toastMsg={toastMsg}
    >
      <div className="mc-sidebar-layout">
        {/* Left Classic Sidebar Tree */}
        <aside className="mc-sidebar mc-box">
          {sidebarGroups.map((g) => (
            <div key={g.heading} className="mc-sidebar-group">
              <div className="mc-sidebar-heading">{g.heading}</div>
              <div className="mc-sidebar-list">
                {g.items.map((item) => {
                  const src = sideIcon(item.iconNs, item.iconCat || "item");
                  return (
                    <button
                      key={item.key}
                      type="button"
                      className={`mc-btn mc-side-btn${tab === item.key ? " active" : ""}`}
                      onClick={() => switchTab(item.key)}
                    >
                      <span className="mc-side-btn-left">
                        {src && <img src={src} alt="" />}
                        <span>{item.label}</span>
                      </span>
                      <span className="cnt">{counts[item.key]}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </aside>

        {/* Right Main Content Panel */}
        <section className="mc-box">
          <div className="mc-box-header">
            <h1 className="mc-box-title">{tabTitles[tab]}</h1>
            <span className="mc-box-sub">
              {loading
                ? "正在加载..."
                : tab === "potion"
                  ? `共 ${filteredPotions.length} 个药水数据值`
                  : `共 ${filteredItems.length} 项${isVisualTab && filteredItems.length > limit ? `（当前显示前 ${limit} 项）` : ""}`}
            </span>
          </div>

          {/* Search & View Toolbar */}
          <div className="mc-toolbar">
            <input
              type="search"
              className="mc-input mc-search-grow"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setLimit(240);
              }}
              placeholder="搜索中文 / English / Namespace / 数字 ID / 旧版 ID:数据值（如 wool:14, potion:43, 钻石剑）..."
            />

            {tab === "block" && (
              <div style={{ display: "inline-flex", gap: 4 }}>
                <button
                  type="button"
                  className={`mc-btn${blockFilter === "all" ? " active" : ""}`}
                  onClick={() => setBlockFilter("all")}
                >
                  全部方块
                </button>
                <button
                  type="button"
                  className={`mc-btn${blockFilter === "distinct" ? " active" : ""}`}
                  onClick={() => setBlockFilter("distinct")}
                  title="仅显示放置态 3D 外观与物品栏不同的方块"
                >
                  独立 3D 放置态
                </button>
              </div>
            )}

            {(isVisualTab || tab === "potion") && (
              <>
                {isVisualTab && (
                  <div style={{ display: "inline-flex", gap: 4 }}>
                    <button
                      type="button"
                      className={`mc-btn${viewMode === "card" ? " active" : ""}`}
                      onClick={() => setViewMode("card")}
                    >
                      卡片
                    </button>
                    <button
                      type="button"
                      className={`mc-btn${viewMode === "slot" ? " active" : ""}`}
                      onClick={() => setViewMode("slot")}
                    >
                      纯格子
                    </button>
                  </div>
                )}

                <select
                  className="mc-select"
                  value={settings.size}
                  onChange={(e) => updateSettings({ size: e.target.value as IconSize })}
                  title="图标分辨率"
                >
                  <option value="256">256px</option>
                  <option value="128">128px</option>
                  <option value="64">64px</option>
                  <option value="48">48px</option>
                </select>
              </>
            )}
          </div>

          {/* Bedrock Creative Inventory Category Filter Bar (Items Tab) */}
          {tab === "item" && !loading && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 10, alignItems: "center" }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: "#4f4f4f", marginRight: 2 }}>创造栏分类：</span>
              <button
                type="button"
                className={`mc-btn sm${creativeCat === "all" ? " active" : ""}`}
                onClick={() => { setCreativeCat("all"); setLimit(240); }}
              >
                全部 ({creativeCounts.all})
              </button>
              {CREATIVE_CATEGORIES.map((c) => {
                const ic = sideIcon(c.itemIcon, "item");
                return (
                  <button
                    key={c.id}
                    type="button"
                    className={`mc-btn sm${creativeCat === c.id ? " active" : ""}`}
                    style={{ display: "inline-flex", alignItems: "center", gap: 5 }}
                    onClick={() => { setCreativeCat(c.id as CreativeCategoryFilter); setLimit(240); }}
                  >
                    {ic && <img src={ic} width={15} height={15} className="pixel" alt="" />}
                    <span>{c.title}</span>
                    <span style={{ fontSize: 11, opacity: 0.78 }}>({creativeCounts[c.id] || 0})</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Effect Polarity Filter Bar */}
          {tab === "effect" && !loading && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 10, alignItems: "center" }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: "#4f4f4f", marginRight: 2 }}>效果性质：</span>
              {(
                [
                  ["all", "全部"],
                  ["beneficial", "正面增益"],
                  ["harmful", "负面减益"],
                  ["neutral", "中性状态"],
                ] as const
              ).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  className={`mc-btn sm${effectPolarityFilter === k ? " active" : ""}`}
                  onClick={() => { setEffectPolarityFilter(k); setLimit(240); }}
                >
                  {label}
                </button>
              ))}
            </div>
          )}

          {/* Enchantment Category Filter Bar */}
          {tab === "enchant" && !loading && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 10, alignItems: "center" }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: "#4f4f4f", marginRight: 2 }}>魔咒分类：</span>
              {(
                [
                  ["all", "全部"],
                  ["armor", "护甲"],
                  ["melee", "近战武器"],
                  ["ranged", "远程武器"],
                  ["tool", "工具与杂项"],
                  ["treasure", "宝藏魔咒"],
                  ["curse", "诅咒"],
                ] as const
              ).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  className={`mc-btn sm${enchantFilter === k ? " active" : ""}`}
                  onClick={() => { setEnchantFilter(k); setLimit(240); }}
                >
                  {label}
                </button>
              ))}
            </div>
          )}

          {/* Legacy ID:Data Resolver Banner */}
          {legacyHit && settings.dataBase && (() => {
            const legacyUrl = iconUrlFor(settings.dataBase, meta, resolveIndex, legacyHit.category, legacyHit.target, settings.size);
            const legacyCopyUrl = iconUrlFor(shareBase, meta, resolveIndex, legacyHit.category, legacyHit.target, settings.size);
            return (
              <div className="mc-resolve-banner">
                <img
                  src={legacyUrl}
                  alt={legacyHit.target}
                  className="mc-copy-icon"
                  title="点击复制图标直链"
                  onClick={() => copyText(legacyCopyUrl, showToast)}
                />
                <div style={{ flex: 1, minWidth: 180 }}>
                  <div>
                    <strong>旧版 ID / 数据值解析命中</strong> · {legacyHit.via}
                  </div>
                  <div style={{ marginTop: 3, display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
                    <span>目标 ID：</span>
                    <CopyCode value={legacyHit.target} onToast={showToast} />
                    <span>直链：</span>
                    <CopyCode value={legacyCopyUrl} onToast={showToast} title="点击复制图标直链" style={{ wordBreak: "break-all" }}>
                      {legacyHit.target}.png
                    </CopyCode>
                  </div>
                </div>
                <button
                  type="button"
                  className="mc-btn primary sm"
                  onClick={() => copyText(legacyCopyUrl, showToast)}
                >
                  复制图标直链
                </button>
              </div>
            );
          })()}

          {/* Body */}
          {loading ? (
            <div className="mc-well" style={{ textAlign: "center", padding: 36, fontWeight: 700 }}>
              正在从资源源加载基岩版数据...
            </div>
          ) : error ? (
            <div className="mc-well" style={{ textAlign: "center", padding: 30 }}>
              <strong>加载失败</strong>：{error}
            </div>
          ) : tab === "potion" ? (
            <div className="mc-table-wrap">
              <table className="mc-table">
                <thead>
                  <tr>
                    <th>Aux</th>
                    <th>饮用 / 喷溅 / 滞留 / 药箭</th>
                    <th>名称 ({settings.locale})</th>
                    <th>直接酿造配方</th>
                    <th>命令 ID</th>
                    <th>操作</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredPotions.map((p) => {
                    const uDrink = iconUrlFor(settings.dataBase, meta, resolveIndex, "item", p.item, settings.size);
                    const uSplash = iconUrlFor(settings.dataBase, meta, resolveIndex, "item", p.splash, settings.size);
                    const uLinger = iconUrlFor(settings.dataBase, meta, resolveIndex, "item", p.lingering, settings.size);
                    const uArrow = p.arrow ? iconUrlFor(settings.dataBase, meta, resolveIndex, "item", p.arrow, settings.size) : "";
                    const cDrink = iconUrlFor(shareBase, meta, resolveIndex, "item", p.item, settings.size);
                    const cSplash = iconUrlFor(shareBase, meta, resolveIndex, "item", p.splash, settings.size);
                    const cLinger = iconUrlFor(shareBase, meta, resolveIndex, "item", p.lingering, settings.size);
                    const cArrow = p.arrow ? iconUrlFor(shareBase, meta, resolveIndex, "item", p.arrow, settings.size) : "";
                    const rec = POTION_RECIPES[p.aux];
                    const parentPot = rec?.fromAux !== null && rec?.fromAux !== undefined ? potionsByAux.get(rec.fromAux) : null;
                    return (
                      <tr key={p.aux} style={{ cursor: "pointer" }} onClick={() => openPotionDetail(p.aux)}>
                        <td><CopyCode value={String(p.aux)} onToast={showToast} title={`点击复制数据值 ${p.aux}`} /></td>
                        <td onClick={(e) => e.stopPropagation()}>
                          <span className="mc-potion-icons">
                            <img loading="lazy" className="mc-copy-icon" src={uDrink} alt="drink" title={`饮用 potion:${p.aux} (点击复制 ${settings.size}px 图片直链)`} onClick={() => copyText(cDrink, showToast)} />
                            <img loading="lazy" className="mc-copy-icon" src={uSplash} alt="splash" title={`喷溅 splash_potion:${p.aux} (点击复制 ${settings.size}px 图片直链)`} onClick={() => copyText(cSplash, showToast)} />
                            <img loading="lazy" className="mc-copy-icon" src={uLinger} alt="lingering" title={`滞留 lingering_potion:${p.aux} (点击复制 ${settings.size}px 图片直链)`} onClick={() => copyText(cLinger, showToast)} />
                            {uArrow && <img loading="lazy" className="mc-copy-icon" src={uArrow} alt="arrow" title={`药箭 arrow:${p.arrowAux} (点击复制 ${settings.size}px 图片直链)`} onClick={() => copyText(cArrow, showToast)} />}
                          </span>
                        </td>
                        <td>
                          <strong>{p[settings.locale] || p.zh_CN || p.en_US}</strong>
                          <div style={{ fontSize: 11, color: "#4f4f4f" }}>{p.en_US}</div>
                        </td>
                        <td>
                          {parentPot && rec?.ingredient ? (
                            <span style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12, flexWrap: "wrap" }}>
                              <img src={iconUrlFor(settings.dataBase, meta, resolveIndex, "item", parentPot.item, "48")} width={20} height={20} className="pixel" alt="" />
                              <span>{parentPot[settings.locale] || parentPot.zh_CN}</span>
                              <strong>+</strong>
                              <img src={iconUrlFor(settings.dataBase, meta, resolveIndex, "item", rec.ingredient.id, "48")} width={20} height={20} className="pixel" alt="" />
                              <span>{rec.ingredient.name}</span>
                            </span>
                          ) : (
                            <span style={{ fontSize: 11, color: "#4f4f4f" }}>{rec?.note || "-"}</span>
                          )}
                        </td>
                        <td style={{ whiteSpace: "nowrap" }}>
                          <CopyCode value={`potion:${p.aux}`} onToast={showToast} />
                          {p.arrowAux !== null && <> / <CopyCode value={`arrow:${p.arrowAux}`} onToast={showToast} /></>}
                        </td>
                        <td style={{ whiteSpace: "nowrap" }} onClick={(e) => e.stopPropagation()}>
                          <button type="button" className="mc-btn sm primary" onClick={() => openPotionDetail(p.aux)}>
                            配方与详情
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : !isVisualTab ? (
            <div className="mc-table-wrap">
              <table className="mc-table">
                <thead>
                  <tr>
                    <th>ID</th>
                    {(tab === "effect" || tab === "enchant") && <th>图标</th>}
                    <th>Namespace</th>
                    <th>名称 ({settings.locale})</th>
                    {tab === "effect" ? (
                      <>
                        <th>性质</th>
                        <th>关联药水</th>
                      </>
                    ) : tab === "enchant" ? (
                      <>
                        <th>最高等级</th>
                        <th>适用装备</th>
                        <th>互斥魔咒</th>
                      </>
                    ) : (
                      <th>English</th>
                    )}
                    <th>操作</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredItems.slice(0, limit).map((it) => {
                    const fullId = `minecraft:${it.namespace}`;
                    const names = getAllNames(tab, it.namespace);
                    const efMeta = tab === "effect" ? getEffectMeta(it.namespace) : null;
                    const efPolarity = efMeta ? EFFECT_POLARITY_META[efMeta.polarity] : null;
                    const efUrl = tab === "effect" ? effectIconUrlFor(settings.uiBase, resolveMap, it.namespace) : "";
                    const efCopyUrl = tab === "effect" ? effectIconUrlFor(shareUiBase, resolveMap, it.namespace) : "";
                    const efFallbackUrl =
                      tab === "effect" && !efUrl && efMeta?.fallbackItemIcon && settings.dataBase
                        ? iconUrlFor(settings.dataBase, meta, resolveIndex, "item", efMeta.fallbackItemIcon, "48")
                        : "";
                    const efPotions = tab === "effect" ? findPotionsForEffect(it.namespace, resolveMap?.potions || []) : [];

                    const enMeta = tab === "enchant" ? getEnchantMeta(it.namespace) : null;
                    const allEquipIds = enMeta ? [...enMeta.primaryTargets, ...(enMeta.anvilTargets || [])] : [];
                    const bookIconUrl =
                      tab === "enchant" && settings.dataBase
                        ? iconUrlFor(settings.dataBase, meta, resolveIndex, "item", "enchanted_book", "48")
                        : "";

                    const isInteractiveMech = tab === "effect" || tab === "enchant";

                    return (
                      <tr
                        key={it.namespace}
                        style={isInteractiveMech ? { cursor: "pointer" } : undefined}
                        onClick={
                          isInteractiveMech
                            ? () => openMechanicDetail({ cat: tab, entry: it })
                            : undefined
                        }
                      >
                        <td onClick={(e) => e.stopPropagation()}>
                          {it.ID !== undefined ? (
                            <CopyCode value={String(it.ID)} onToast={showToast} />
                          ) : (
                            <code>-</code>
                          )}
                        </td>

                        {tab === "effect" && (
                          <td onClick={(e) => e.stopPropagation()}>
                            {efUrl ? (
                              <img
                                src={efUrl}
                                alt={it.namespace}
                                width={28}
                                height={28}
                                className="pixel mc-copy-icon"
                                style={{
                                  background: "#444",
                                  padding: 2,
                                  border: `2px solid ${efMeta?.color || "#000"}`,
                                }}
                                title="点击复制官方状态 HUD 图标直链"
                                onClick={() => copyText(efCopyUrl, showToast)}
                              />
                            ) : efFallbackUrl ? (
                              <img
                                src={efFallbackUrl}
                                alt={it.namespace}
                                width={28}
                                height={28}
                                className="pixel"
                                style={{
                                  background: "#3f3f3f",
                                  padding: 2,
                                  border: "1px dashed #888",
                                  opacity: 0.88,
                                }}
                                title="Mojang 未提供独立 HUD 图标，显示代表物品（点击打开详情）"
                                onClick={() => openMechanicDetail({ cat: "effect", entry: it })}
                              />
                            ) : (
                              <span
                                style={{ fontSize: 11, color: "#555555", whiteSpace: "nowrap" }}
                                title="Mojang 基岩版官方资源包未提供该状态的 HUD 贴图"
                              >
                                无原版图标
                              </span>
                            )}
                          </td>
                        )}

                        {tab === "enchant" && (
                          <td>
                            {bookIconUrl && (
                              <span
                                className="mc-icon enchanted"
                                style={{
                                  "--mc-size": "28px",
                                  "--mc-icon": `url('${bookIconUrl}')`,
                                  "--mc-glint-url": `url('${glintOverlayUrl}')`,
                                }}
                              >
                                <img src={bookIconUrl} alt={it.namespace} width={28} height={28} />
                              </span>
                            )}
                          </td>
                        )}

                        <td onClick={(e) => e.stopPropagation()}>
                          <CopyCode value={fullId} onToast={showToast} />
                        </td>

                        <td>
                          <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                            <strong>{it.name}</strong>
                            {names.en_US && names.en_US !== it.name && (
                              <span style={{ fontSize: 11, color: "#555" }}>{names.en_US}</span>
                            )}
                            {enMeta?.isTreasure && (
                              <span style={{ fontSize: 10, fontWeight: 700, padding: "1px 4px", background: "#9b6b16", color: "#fff" }}>
                                宝藏
                              </span>
                            )}
                            {enMeta?.isCurse && (
                              <span style={{ fontSize: 10, fontWeight: 700, padding: "1px 4px", background: "#9e2d24", color: "#fff" }}>
                                诅咒
                              </span>
                            )}
                          </div>
                          {(efMeta?.summary || enMeta?.summary) && (
                            <div style={{ fontSize: 11, color: "#4a4a4a", marginTop: 2, maxWidth: 320 }}>
                              {efMeta?.summary || enMeta?.summary}
                            </div>
                          )}
                        </td>

                        {tab === "effect" && efPolarity && (
                          <>
                            <td>
                              <span
                                style={{
                                  fontSize: 11,
                                  fontWeight: 700,
                                  padding: "2px 6px",
                                  background: efPolarity.bg,
                                  color: efPolarity.fg,
                                  border: `1px solid ${efPolarity.border}`,
                                  whiteSpace: "nowrap",
                                }}
                              >
                                {efPolarity.label}
                              </span>
                            </td>
                            <td onClick={(e) => e.stopPropagation()}>
                              {efPotions.length > 0 ? (
                                <div style={{ display: "inline-flex", gap: 3, alignItems: "center", flexWrap: "wrap" }}>
                                  {efPotions.slice(0, 4).map((p) => {
                                    const pIcon = settings.dataBase
                                      ? iconUrlFor(settings.dataBase, meta, resolveIndex, "item", p.item, "48")
                                      : "";
                                    return (
                                      <button
                                        key={p.aux}
                                        type="button"
                                        className="mc-btn sm"
                                        style={{ padding: 2 }}
                                        title={`${p[settings.locale] || p.zh_CN} (potion:${p.aux})`}
                                        onClick={() => openPotionDetail(p.aux)}
                                      >
                                        {pIcon && <img src={pIcon} width={18} height={18} className="pixel" alt="" />}
                                      </button>
                                    );
                                  })}
                                  {efPotions.length > 4 && (
                                    <span style={{ fontSize: 11, color: "#444" }}>+{efPotions.length - 4}</span>
                                  )}
                                </div>
                              ) : (
                                <span style={{ fontSize: 11, color: "#666" }}>-</span>
                              )}
                            </td>
                          </>
                        )}

                        {tab === "enchant" && enMeta && (
                          <>
                            <td style={{ whiteSpace: "nowrap" }}>
                              {it.maxLevel !== undefined ? (
                                <><code>{ROMAN[it.maxLevel] || it.maxLevel}</code> ({it.maxLevel})</>
                              ) : "-"}
                            </td>
                            <td onClick={(e) => e.stopPropagation()}>
                              {allEquipIds.length >= 18 ? (
                                <span style={{ fontSize: 11, fontWeight: 700, color: "#3d3d3d" }}>全耐久装备通用</span>
                              ) : (
                                <div style={{ display: "inline-flex", gap: 3, alignItems: "center", flexWrap: "wrap" }}>
                                  {allEquipIds.slice(0, 6).map((gid) => {
                                    const grp = ENCHANT_EQUIP_GROUPS[gid];
                                    const gIcon = settings.dataBase
                                      ? iconUrlFor(settings.dataBase, meta, resolveIndex, "item", grp.iconItem, "48")
                                      : "";
                                    return (
                                      <button
                                        key={gid}
                                        type="button"
                                        className="mc-btn sm"
                                        style={{ padding: 2 }}
                                        title={`点击查看 ${grp.label} (${grp.iconItem})`}
                                        onClick={() => {
                                          const found = activeDoc?.__byCat?.item?.get(grp.iconItem);
                                          if (found) openDetailTarget({ cat: "item", entry: found });
                                        }}
                                      >
                                        {gIcon && <img src={gIcon} width={18} height={18} className="pixel" alt={grp.label} />}
                                      </button>
                                    );
                                  })}
                                  {allEquipIds.length > 6 && (
                                    <span style={{ fontSize: 11, color: "#444" }}>+{allEquipIds.length - 6}</span>
                                  )}
                                </div>
                              )}
                            </td>
                            <td onClick={(e) => e.stopPropagation()}>
                              {enMeta.conflicts.length === 0 ? (
                                <span style={{ fontSize: 11, color: "#555" }}>无</span>
                              ) : (
                                <div style={{ display: "inline-flex", gap: 4, flexWrap: "wrap" }}>
                                  {enMeta.conflicts.map((cid) => (
                                    <button
                                      key={cid}
                                      type="button"
                                      className="mc-btn sm"
                                      style={{ fontSize: 10, padding: "1px 5px" }}
                                      onClick={() => {
                                        const cEntry = activeDoc?.__byCat?.enchant?.get(cid);
                                        if (cEntry) openMechanicDetail({ cat: "enchant", entry: cEntry });
                                      }}
                                    >
                                      {activeDoc?.__byCat?.enchant?.get(cid)?.name || cid}
                                    </button>
                                  ))}
                                </div>
                              )}
                            </td>
                          </>
                        )}

                        {tab === "biome" && <td>{names.en_US || "-"}</td>}

                        <td style={{ whiteSpace: "nowrap" }} onClick={(e) => e.stopPropagation()}>
                          {isInteractiveMech && (
                            <button
                              type="button"
                              className="mc-btn sm primary"
                              style={{ marginRight: 5 }}
                              onClick={() => openMechanicDetail({ cat: tab, entry: it })}
                            >
                              详情
                            </button>
                          )}
                          <button type="button" className="mc-btn sm" onClick={() => copyText(fullId, showToast)}>
                            复制 ID
                          </button>
                          {efCopyUrl && (
                            <button type="button" className="mc-btn sm" style={{ marginLeft: 5 }} onClick={() => copyText(efCopyUrl, showToast)}>
                              复制图标
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : viewMode === "slot" ? (
            <>
              <div className="mc-slot-wall" onMouseLeave={() => setHoverTip(null)}>
                {filteredItems.slice(0, limit).map((it) => {
                  const u = iconUrlFor(settings.dataBase, meta, resolveIndex, tab, it.namespace, settings.size === "256" ? "128" : settings.size);
                  const idText = it.ID !== undefined ? `ID ${it.ID}${it.Hex ? ` / ${formatHex(it.Hex)}` : ""}` : "";
                  const leg = legacyReverse.get(it.namespace);
                  const legacyText = leg && leg.length > 0 ? `旧版: ${leg.slice(0, 2).map((x) => x.label).join(", ")}${leg.length > 2 ? ` +${leg.length - 2}` : ""}` : "";
                  return (
                    <div
                      key={it.namespace}
                      className="mc-wall-cell"
                      onClick={() => openDetailTarget({ cat: tab, entry: it })}
                      onMouseMove={(e) => setHoverTip({ title: it.name, ns: `minecraft:${it.namespace}`, idText, legacyText, x: e.clientX, y: e.clientY })}
                    >
                      <img loading="lazy" src={u} alt={it.namespace} />
                    </div>
                  );
                })}
              </div>
              {filteredItems.length > limit && (
                <div style={{ textAlign: "center", marginTop: 14 }}>
                  <button type="button" className="mc-btn primary" onClick={() => setLimit((n) => n + 320)}>
                    加载更多（剩余 {filteredItems.length - limit} 项）
                  </button>
                </div>
              )}
            </>
          ) : (
            <>
              <div className="mc-card-grid" style={{ "--card-icon-box": `${cardIconBoxPx}px` }}>
                {filteredItems.slice(0, limit).map((it) => {
                  const u = iconUrlFor(settings.dataBase, meta, resolveIndex, tab, it.namespace, settings.size);
                  const fullId = `minecraft:${it.namespace}`;
                  const hexStr = it.Hex ? formatHex(it.Hex) : "";
                  return (
                    <div key={it.namespace} className="mc-item-card" onClick={() => openDetailTarget({ cat: tab, entry: it })}>
                      <div className="mc-item-slot-well">
                        <img loading="lazy" src={u} alt={it.namespace} />
                      </div>
                      <div className="mc-item-name" title={it.name}>{it.name}</div>
                      <div
                        className="mc-item-ns mc-copy-text"
                        title={`点击复制 ${fullId}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          copyText(fullId, showToast);
                        }}
                      >
                        {it.namespace}
                      </div>
                      {it.ID !== undefined && (
                        <div className="mc-item-id">
                          <span
                            className="mc-copy-text"
                            title={`点击复制数字 ID: ${it.ID}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              copyText(String(it.ID), showToast);
                            }}
                          >
                            ID {it.ID}
                          </span>
                          {hexStr && (
                            <>
                              {" / "}
                              <span
                                className="mc-copy-text"
                                title={`点击复制十六进制 ID: ${hexStr}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  copyText(hexStr, showToast);
                                }}
                              >
                                {hexStr}
                              </span>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
              {filteredItems.length > limit && (
                <div style={{ textAlign: "center", marginTop: 14 }}>
                  <button type="button" className="mc-btn primary" onClick={() => setLimit((n) => n + 320)}>
                    加载更多（剩余 {filteredItems.length - limit} 项）
                  </button>
                </div>
              )}
            </>
          )}
        </section>
      </div>

      {/* Hover Tooltip in Pure Slot View */}
      {hoverTip && (
        <div
          className="mc-tooltip mc-tooltip-floating"
          style={{
            left: Math.min(window.innerWidth - 260, hoverTip.x + 14),
            top: Math.max(8, hoverTip.y - 12),
          }}
        >
          <div className="mc-tooltip-title mc-tooltip-rare">{hoverTip.title}</div>
          <div className="mc-tooltip-uncommon">{hoverTip.ns}</div>
          {hoverTip.idText && <div>{hoverTip.idText}</div>}
          {hoverTip.legacyText && <div style={{ color: "#ffd966" }}>{hoverTip.legacyText}</div>}
          <div className="mc-tooltip-muted">点击查看多分辨率与耐久详情</div>
        </div>
      )}

      {/* Classic Detail Modal */}
      {detailTarget && (
        <ItemDetailModal
          cat={detailTarget.cat}
          entry={detailTarget.entry}
          hasBlockForm={Boolean(activeDoc?.__byCat?.block?.has(detailTarget.entry.namespace))}
          blockStates={detailTarget.cat !== "entity" ? variantsData?.blocks?.[detailTarget.entry.namespace] || null : null}
          propertyDefs={variantsData?.propertyDefs}
          entityVariants={detailTarget.cat === "entity" ? variantsData?.entities?.[detailTarget.entry.namespace] || null : null}
          allNames={getAllNames(detailTarget.cat, detailTarget.entry.namespace)}
          legacyRefs={legacyReverse.get(detailTarget.entry.namespace)}
          locale={settings.locale}
          recipesData={recipesData}
          recipeUsageIndex={recipeUsageIndex}
          lookupItemName={(ns) =>
            activeDoc?.__byCat?.item?.get(ns)?.name ||
            activeDoc?.__byCat?.block?.get(ns)?.name ||
            ns
          }
          onSelectItem={(ns) => {
            const foundItem = activeDoc?.__byCat?.item?.get(ns);
            if (foundItem) {
              openDetailTarget({ cat: "item", entry: foundItem });
              return;
            }
            const foundBlock = activeDoc?.__byCat?.block?.get(ns);
            if (foundBlock) {
              openDetailTarget({ cat: "block", entry: foundBlock });
            }
          }}
          repo={settings.repo}
          versionText={settings.versionText}
          dataBase={settings.dataBase}
          uiBase={settings.uiBase}
          shareBase={shareBase}
          source={settings.source}
          meta={meta}
          resolveIndex={resolveIndex}
          selectedSize={settings.size}
          onClose={() => openDetailTarget(null)}
          onToast={showToast}
        />
      )}

      {/* Classic Potion Brewing & 4-Form Detail Modal */}
      {potionDetailAux !== null && potionsByAux.has(potionDetailAux) && (
        <PotionDetailModal
          potion={potionsByAux.get(potionDetailAux)!}
          potionsByAux={potionsByAux}
          locale={settings.locale}
          repo={settings.repo}
          versionText={settings.versionText}
          dataBase={settings.dataBase}
          uiBase={settings.uiBase}
          shareBase={shareBase}
          meta={meta}
          resolveIndex={resolveIndex}
          selectedSize={settings.size}
          onChangeSize={(sz) => updateSettings({ size: sz })}
          onSelectAux={(aux) => openPotionDetail(aux)}
          onClose={() => openPotionDetail(null)}
          onToast={showToast}
        />
      )}
      {/* Classic Effect & Enchantment Detail Modal */}
      {mechanicTarget && (
        <MechanicDetailModal
          cat={mechanicTarget.cat}
          entry={mechanicTarget.entry}
          allNames={getAllNames(mechanicTarget.cat, mechanicTarget.entry.namespace)}
          locale={settings.locale}
          dataBase={settings.dataBase}
          uiBase={settings.uiBase}
          shareUiBase={shareUiBase}
          meta={meta}
          resolveMap={resolveMap}
          resolveIndex={resolveIndex}
          lookupEnchantName={(ns) => activeDoc?.__byCat?.enchant?.get(ns)?.name || ns}
          onSelectPotion={(aux) => openPotionDetail(aux)}
          onSelectItem={(ns) => {
            const foundItem = activeDoc?.__byCat?.item?.get(ns);
            if (foundItem) {
              openDetailTarget({ cat: "item", entry: foundItem });
              return;
            }
            const foundBlock = activeDoc?.__byCat?.block?.get(ns);
            if (foundBlock) {
              openDetailTarget({ cat: "block", entry: foundBlock });
            }
          }}
          onSelectEnchant={(ns) => {
            const found = activeDoc?.__byCat?.enchant?.get(ns);
            if (found) openMechanicDetail({ cat: "enchant", entry: found });
          }}
          onClose={() => openMechanicDetail(null)}
          onToast={showToast}
        />
      )}
    </ClassicShell>
  );
}
