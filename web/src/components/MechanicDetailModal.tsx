import React, { useEffect, useState } from "react";
import {
  type LocaleKey,
  type MetaLike,
  type PotionMetaEntry,
  type ResolveIndex,
  type ResolveMapDocument,
  copyText,
  effectIconUrlFor,
  iconUrlFor,
} from "../lib/cdn";
import { buildCatalogShareUrl } from "../lib/catalogUrl";
import {
  EFFECT_POLARITY_META,
  ENCHANT_EQUIP_GROUPS,
  findPotionsForEffect,
  getEffectMeta,
  getEnchantMeta,
} from "../lib/mechanicsMeta";
import type { CatalogEntry } from "./ItemDetailModal";
import { CopyCode } from "./CopyCode";

const ROMAN = ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];

interface MechanicDetailModalProps {
  cat: "effect" | "enchant";
  entry: CatalogEntry;
  allNames: { zh_CN: string; zh_TW: string; en_US: string };
  locale: LocaleKey;
  dataBase: string;
  uiBase: string;
  shareUiBase?: string;
  meta: MetaLike | null;
  resolveMap: ResolveMapDocument | null;
  resolveIndex: ResolveIndex | null;
  lookupEnchantName: (ns: string) => string;
  onSelectPotion: (aux: number) => void;
  onSelectItem: (ns: string) => void;
  onSelectEnchant: (ns: string) => void;
  onClose: () => void;
  onToast: (msg: string) => void;
}

export function MechanicDetailModal({
  cat,
  entry,
  allNames,
  locale,
  dataBase,
  uiBase,
  shareUiBase,
  meta,
  resolveMap,
  resolveIndex,
  lookupEnchantName,
  onSelectPotion,
  onSelectItem,
  onSelectEnchant,
  onClose,
  onToast,
}: MechanicDetailModalProps) {
  const maxLvl = entry.maxLevel ?? 1;
  const [effectDuration, setEffectDuration] = useState<string>("30");
  const [effectAmp, setEffectAmp] = useState<number>(0);
  const [enchantLvl, setEnchantLvl] = useState<number>(maxLvl);

  useEffect(() => {
    setEnchantLvl(entry.maxLevel ?? 1);
  }, [entry.namespace, entry.maxLevel]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const fullId = `minecraft:${entry.namespace}`;
  const cleanUiCopyBase = shareUiBase || uiBase;
  const glintUrl = `${uiBase.replace(/\/+$/, "")}/overlays/glint.png`;

  const effectMeta = cat === "effect" ? getEffectMeta(entry.namespace) : null;
  const polarityStyle = effectMeta ? EFFECT_POLARITY_META[effectMeta.polarity] : null;
  const hudIconUrl = cat === "effect" ? effectIconUrlFor(uiBase, resolveMap, entry.namespace) : "";
  const hudIconCopyUrl = cat === "effect" ? effectIconUrlFor(cleanUiCopyBase, resolveMap, entry.namespace) : "";
  const fallbackIconUrl =
    cat === "effect" && !hudIconUrl && effectMeta?.fallbackItemIcon && dataBase
      ? iconUrlFor(dataBase, meta, resolveIndex, "item", effectMeta.fallbackItemIcon, "64")
      : "";
  const relatedPotions: PotionMetaEntry[] =
    cat === "effect" ? findPotionsForEffect(entry.namespace, resolveMap?.potions || []) : [];

  const enchantMeta = cat === "enchant" ? getEnchantMeta(entry.namespace) : null;
  const enchantedBookUrl =
    cat === "enchant" && dataBase
      ? iconUrlFor(dataBase, meta, resolveIndex, "item", "enchanted_book", "128")
      : "";

  const cmdText =
    cat === "effect"
      ? `/effect @s ${entry.namespace} ${effectDuration} ${effectAmp}`
      : `/enchant @s ${entry.namespace} ${Math.max(1, Math.min(maxLvl, enchantLvl))}`;

  return (
    <div className="mc-modal-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="mc-modal" style={{ width: 620 }}>
        <div className="mc-modal-head">
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
            <span>{entry.name}</span>
            <CopyCode value={fullId} onToast={onToast} style={{ fontSize: 11 }} />
            {allNames.en_US && (
              <span style={{ opacity: 0.78, fontWeight: 500, fontSize: 12 }}>({allNames.en_US})</span>
            )}
          </span>
          <button type="button" className="mc-btn sm" onClick={onClose}>×</button>
        </div>

        <div className="mc-modal-body">
          {/* Header Summary Card */}
          <div className="mc-well" style={{ display: "flex", gap: 14, alignItems: "center", flexWrap: "wrap", marginBottom: 12 }}>
            {cat === "effect" && effectMeta && (
              <div
                style={{
                  width: 68,
                  height: 68,
                  background: "#3a3a3a",
                  border: `3px solid ${effectMeta.color}`,
                  boxShadow: "inset 0 0 10px rgba(0,0,0,0.65)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
              >
                {hudIconUrl ? (
                  <img
                    src={hudIconUrl}
                    alt={entry.namespace}
                    width={48}
                    height={48}
                    className="pixel mc-copy-icon"
                    title="点击复制官方状态 HUD 图标直链"
                    onClick={() => copyText(hudIconCopyUrl, onToast)}
                  />
                ) : fallbackIconUrl ? (
                  <img
                    src={fallbackIconUrl}
                    alt={entry.namespace}
                    width={48}
                    height={48}
                    className="pixel"
                    style={{ opacity: 0.85 }}
                    title="Mojang 未提供独立 HUD 图标，展示代表物品"
                  />
                ) : (
                  <span style={{ fontSize: 11, color: "#ccc", fontWeight: 700 }}>无图标</span>
                )}
              </div>
            )}

            {cat === "enchant" && enchantedBookUrl && (
              <div
                style={{
                  width: 68,
                  height: 68,
                  background: "#3a3a3a",
                  border: "2px solid #1b1b1b",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
              >
                <span
                  className="mc-icon enchanted"
                  style={{
                    "--mc-size": "54px",
                    "--mc-icon": `url('${enchantedBookUrl}')`,
                    "--mc-glint-url": `url('${glintUrl}')`,
                  }}
                >
                  <img src={enchantedBookUrl} alt={entry.namespace} width={54} height={54} />
                </span>
              </div>
            )}

            <div style={{ flex: 1, minWidth: 220 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap", marginBottom: 6 }}>
                {entry.ID !== undefined && (
                  <CopyCode value={String(entry.ID)} onToast={onToast} title="数字 ID">
                    ID {entry.ID}
                  </CopyCode>
                )}
                {polarityStyle && (
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: 800,
                      padding: "2px 7px",
                      background: polarityStyle.bg,
                      color: polarityStyle.fg,
                      border: `1px solid ${polarityStyle.border}`,
                    }}
                  >
                    {polarityStyle.label}
                  </span>
                )}
                {effectMeta && (
                  <span
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 4,
                      fontSize: 11,
                      padding: "1px 6px",
                      background: "#d5d5d5",
                      border: "1px solid #555",
                    }}
                  >
                    <span
                      style={{
                        width: 10,
                        height: 10,
                        background: effectMeta.color,
                        border: "1px solid #000",
                        display: "inline-block",
                      }}
                    />
                    {effectMeta.color}
                  </span>
                )}
                {cat === "enchant" && (
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: 800,
                      padding: "2px 7px",
                      background: "#4a3269",
                      color: "#fff",
                      border: "1px solid #24133a",
                    }}
                  >
                    最高 {ROMAN[maxLvl] || maxLvl} 级 ({maxLvl})
                  </span>
                )}
                {enchantMeta?.isTreasure && (
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: 800,
                      padding: "2px 7px",
                      background: "#9b6b16",
                      color: "#fff",
                      border: "1px solid #553906",
                    }}
                  >
                    宝藏魔咒
                  </span>
                )}
                {enchantMeta?.isCurse && (
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: 800,
                      padding: "2px 7px",
                      background: "#9e2d24",
                      color: "#fff",
                      border: "1px solid #55130f",
                    }}
                  >
                    诅咒
                  </span>
                )}
              </div>

              <div style={{ fontSize: 13, lineHeight: 1.5, marginBottom: 6 }}>
                {effectMeta?.summary || enchantMeta?.summary}
              </div>

              <div style={{ fontSize: 11, color: "#444", display: "flex", flexWrap: "wrap", gap: 10 }}>
                <span>简中：{allNames.zh_CN || "-"}</span>
                <span>繁中：{allNames.zh_TW || "-"}</span>
                <span>English：{allNames.en_US || "-"}</span>
              </div>
              {cat === "effect" && !hudIconUrl && (
                <div style={{ fontSize: 11, color: "#6a4c18", marginTop: 4 }}>
                  注：Mojang 官方未给该状态提供独立 HUD 图标，左侧以代表物品代为示意。
                </div>
              )}
            </div>
          </div>

          {/* Command Builder */}
          <div className="mc-sec-title" style={{ marginTop: 6 }}>
            <span>常用命令</span>
          </div>
          <div className="mc-well" style={{ marginBottom: 12 }}>
            {cat === "effect" ? (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", marginBottom: 8 }}>
                <span style={{ fontSize: 12, fontWeight: 700 }}>时长：</span>
                {(
                  [
                    ["30", "30秒"],
                    ["180", "3分"],
                    ["600", "10分"],
                    ["infinite", "无限"],
                  ] as const
                ).map(([d, label]) => (
                  <button
                    key={d}
                    type="button"
                    className={`mc-btn sm${effectDuration === d ? " active" : ""}`}
                    onClick={() => setEffectDuration(d)}
                  >
                    {label}
                  </button>
                ))}
                <span style={{ fontSize: 12, fontWeight: 700, marginLeft: 4 }}>倍率：</span>
                {[0, 1, 2, 4].map((amp) => (
                  <button
                    key={amp}
                    type="button"
                    className={`mc-btn sm${effectAmp === amp ? " active" : ""}`}
                    onClick={() => setEffectAmp(amp)}
                  >
                    {ROMAN[amp + 1]} ({amp})
                  </button>
                ))}
              </div>
            ) : (
              maxLvl > 1 && (
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center", marginBottom: 8 }}>
                  <span style={{ fontSize: 12, fontWeight: 700 }}>附魔等级：</span>
                  {Array.from({ length: maxLvl }, (_, i) => i + 1).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      className={`mc-btn sm${enchantLvl === lvl ? " active" : ""}`}
                      onClick={() => setEnchantLvl(lvl)}
                    >
                      {ROMAN[lvl] || lvl}
                    </button>
                  ))}
                </div>
              )
            )}
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
              <CopyCode value={cmdText} onToast={onToast} style={{ fontSize: 12 }} />
              <button type="button" className="mc-btn sm primary" onClick={() => copyText(cmdText, onToast)}>
                复制指令
              </button>
            </div>
          </div>

          {/* Effect Specific: Sources & Related Potions */}
          {cat === "effect" && effectMeta && (
            <>
              <div className="mc-sec-title">
                <span>主要获取途径</span>
              </div>
              <div className="mc-well" style={{ marginBottom: 12, display: "flex", flexWrap: "wrap", gap: 6 }}>
                {effectMeta.sources.map((src) => (
                  <span
                    key={src}
                    style={{
                      fontSize: 12,
                      padding: "3px 8px",
                      background: "#d5d5d5",
                      border: "1px solid #4d4d4d",
                    }}
                  >
                    {src}
                  </span>
                ))}
              </div>

              {relatedPotions.length > 0 && (
                <>
                  <div className="mc-sec-title">
                    <span>关联药水与药箭（点击直达药水配方与 Aux 详情）</span>
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(175px, 1fr))", gap: 6, marginBottom: 12 }}>
                    {relatedPotions.map((p) => {
                      const pIcon = dataBase ? iconUrlFor(dataBase, meta, resolveIndex, "item", p.item, "48") : "";
                      const pName = p[locale] || p.zh_CN || p.en_US;
                      return (
                        <button
                          key={p.aux}
                          type="button"
                          className="mc-btn"
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 8,
                            justifyContent: "flex-start",
                            textAlign: "left",
                            padding: "5px 8px",
                          }}
                          onClick={() => onSelectPotion(p.aux)}
                        >
                          {pIcon && <img src={pIcon} width={24} height={24} className="pixel" alt="" />}
                          <span style={{ minWidth: 0, flex: 1 }}>
                            <div style={{ fontSize: 12, fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                              {pName}
                            </div>
                            <div style={{ fontSize: 10, color: "#444" }}>
                              potion:{p.aux}
                              {p.arrowAux !== null ? ` · arrow:${p.arrowAux}` : ""}
                            </div>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </>
          )}

          {/* Enchant Specific: Target Equipment & Mutual Conflicts */}
          {cat === "enchant" && enchantMeta && (
            <>
              <div className="mc-sec-title">
                <span>适用装备与工具（点击跳转对应物品详情）</span>
              </div>
              <div className="mc-well" style={{ marginBottom: 12, display: "flex", flexDirection: "column", gap: 10 }}>
                {enchantMeta.primaryTargets.length > 0 && (
                  <div>
                    <div style={{ fontSize: 11, fontWeight: 700, color: "#444", marginBottom: 6 }}>
                      附魔台 / 常规可直接附魔：
                    </div>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                      {enchantMeta.primaryTargets.map((gid) => {
                        const grp = ENCHANT_EQUIP_GROUPS[gid];
                        const gIcon = dataBase ? iconUrlFor(dataBase, meta, resolveIndex, "item", grp.iconItem, "48") : "";
                        return (
                          <button
                            key={gid}
                            type="button"
                            className="mc-btn sm"
                            style={{ display: "inline-flex", alignItems: "center", gap: 5 }}
                            onClick={() => onSelectItem(grp.iconItem)}
                          >
                            {gIcon && <img src={gIcon} width={18} height={18} className="pixel" alt="" />}
                            <span>{grp.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {enchantMeta.anvilTargets && enchantMeta.anvilTargets.length > 0 && (
                  <div>
                    <div style={{ fontSize: 11, fontWeight: 700, color: "#444", marginBottom: 6 }}>
                      仅可通过铁砧（附魔书）附加：
                    </div>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                      {enchantMeta.anvilTargets.map((gid) => {
                        const grp = ENCHANT_EQUIP_GROUPS[gid];
                        const gIcon = dataBase ? iconUrlFor(dataBase, meta, resolveIndex, "item", grp.iconItem, "48") : "";
                        return (
                          <button
                            key={gid}
                            type="button"
                            className="mc-btn sm"
                            style={{ display: "inline-flex", alignItems: "center", gap: 5 }}
                            onClick={() => onSelectItem(grp.iconItem)}
                          >
                            {gIcon && <img src={gIcon} width={18} height={18} className="pixel" alt="" />}
                            <span>{grp.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              <div className="mc-sec-title">
                <span>互斥魔咒</span>
              </div>
              <div className="mc-well" style={{ marginBottom: 12 }}>
                {enchantMeta.conflicts.length === 0 ? (
                  <span style={{ fontSize: 12, color: "#3b5e2a", fontWeight: 700 }}>
                    无互斥魔咒（可与其他任意兼容魔咒共存）
                  </span>
                ) : (
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                    {enchantMeta.conflicts.map((cid) => (
                      <button
                        key={cid}
                        type="button"
                        className="mc-btn sm"
                        style={{ display: "inline-flex", alignItems: "center", gap: 5 }}
                        onClick={() => onSelectEnchant(cid)}
                      >
                        <span style={{ color: "#9e2d24", fontWeight: 800 }}>×</span>
                        <span>{lookupEnchantName(cid)}</span>
                        <code style={{ fontSize: 10 }}>{cid}</code>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          {/* Footer Actions */}
          <div style={{ marginTop: 12, display: "flex", justifyContent: "flex-end", gap: 8, flexWrap: "wrap" }}>
            {hudIconCopyUrl && (
              <button type="button" className="mc-btn sm" onClick={() => copyText(hudIconCopyUrl, onToast)}>
                复制官方图标直链
              </button>
            )}
            <button
              type="button"
              className="mc-btn sm"
              onClick={() => copyText(buildCatalogShareUrl(location.href, { kind: "entry", cat, namespace: entry.namespace }), onToast)}
            >
              复制条目链接
            </button>
            <button type="button" className="mc-btn sm primary" onClick={onClose}>
              关闭
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
