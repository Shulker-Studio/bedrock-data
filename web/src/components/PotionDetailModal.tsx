import React, { useEffect, useState } from "react";
import {
  type IconSize,
  type LocaleKey,
  type MetaLike,
  type PotionMetaEntry,
  type ResolveIndex,
  buildGithubIssueUrl,
  copyText,
  getResourceTexturePaths,
  iconUrlFor,
} from "../lib/cdn";
import { buildCatalogShareUrl } from "../lib/catalogUrl";
import { POTION_RECIPES, getBrewingChain } from "../lib/potionRecipes";
import { CopyCode } from "./CopyCode";

interface PotionDetailModalProps {
  potion: PotionMetaEntry;
  potionsByAux: Map<number, PotionMetaEntry>;
  locale: LocaleKey;
  repo: string;
  versionText: string;
  dataBase: string;
  uiBase: string;
  /** 对外复制直链使用的干净根地址（保留 `@data` 或显式 Tag）；未传时回退 `dataBase` */
  shareBase?: string;
  meta: MetaLike | null;
  resolveIndex: ResolveIndex | null;
  selectedSize: IconSize;
  onChangeSize: (sz: IconSize) => void;
  onSelectAux: (aux: number) => void;
  onClose: () => void;
  onToast: (msg: string) => void;
}

export function PotionDetailModal({
  potion,
  potionsByAux,
  locale,
  repo,
  versionText,
  dataBase,
  uiBase,
  shareBase,
  meta,
  resolveIndex,
  selectedSize,
  onChangeSize,
  onSelectAux,
  onClose,
  onToast,
}: PotionDetailModalProps) {
  const [enchanted, setEnchanted] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const aux: number = potion.aux;
  const recipe = POTION_RECIPES[aux];
  const chain = getBrewingChain(aux);
  const name = potion[locale] || potion.zh_CN || potion.en_US;
  const glintUrl = `${uiBase.replace(/\/+$/, "")}/overlays/glint.png`;
  const copyBase = shareBase || dataBase;

  const forms = [
    {
      key: "drink",
      label: "饮用药水",
      cmdId: `potion:${aux}`,
      itemId: potion.item,
      url: iconUrlFor(dataBase, meta, resolveIndex, "item", potion.item, selectedSize),
      copyUrl: iconUrlFor(copyBase, meta, resolveIndex, "item", potion.item, selectedSize),
    },
    {
      key: "splash",
      label: "喷溅药水",
      cmdId: `splash_potion:${aux}`,
      itemId: potion.splash,
      url: iconUrlFor(dataBase, meta, resolveIndex, "item", potion.splash, selectedSize),
      copyUrl: iconUrlFor(copyBase, meta, resolveIndex, "item", potion.splash, selectedSize),
      hint: "+ 火药",
    },
    {
      key: "lingering",
      label: "滞留药水",
      cmdId: `lingering_potion:${aux}`,
      itemId: potion.lingering,
      url: iconUrlFor(dataBase, meta, resolveIndex, "item", potion.lingering, selectedSize),
      copyUrl: iconUrlFor(copyBase, meta, resolveIndex, "item", potion.lingering, selectedSize),
      hint: "+ 龙息",
    },
    ...(potion.arrow
      ? [
          {
            key: "arrow",
            label: "药箭",
            cmdId: `arrow:${potion.arrowAux}`,
            itemId: potion.arrow,
            url: iconUrlFor(dataBase, meta, resolveIndex, "item", potion.arrow, selectedSize),
            copyUrl: iconUrlFor(copyBase, meta, resolveIndex, "item", potion.arrow, selectedSize),
            hint: "炼药锅蘸箭 / 滞留合成",
          },
        ]
      : []),
  ];

  const potionName = (a: number) => {
    const p = potionsByAux.get(a);
    return p ? p[locale] || p.zh_CN || p.en_US : `potion:${a}`;
  };

  const potionIcon = (a: number) => {
    const p = potionsByAux.get(a);
    return p ? iconUrlFor(dataBase, meta, resolveIndex, "item", p.item, "64") : "";
  };

  const ingIcon = (id: string) => iconUrlFor(dataBase, meta, resolveIndex, "item", id, "64");

  return (
    <div className="mc-modal-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="mc-modal" style={{ width: 640 }}>
        <div className="mc-modal-head">
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
            <span>{name}</span>
            <CopyCode value={`potion:${aux}`} onToast={onToast} style={{ fontSize: 11 }} />
            <span style={{ opacity: 0.78, fontWeight: 500, fontSize: 12 }}>({potion.en_US})</span>
          </span>
          <button type="button" className="mc-btn sm" onClick={onClose}>×</button>
        </div>

        <div className="mc-modal-body">
          {/* Brewing Recipe Chain */}
          <div className="mc-sec-title" style={{ marginTop: 0 }}>
            <span>基岩版酿造配方（酿造台需烈焰粉供能）</span>
          </div>
          <div className="mc-well" style={{ marginBottom: 14 }}>
            {chain.length === 0 ? (
              <div style={{ fontSize: 12, fontWeight: 700, padding: "4px 2px" }}>
                {recipe?.note || "无酿造配方"}
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {chain.map((st, idx) => (
                  <div
                    key={idx}
                    style={{
                      display: "flex",
                      flexWrap: "wrap",
                      alignItems: "center",
                      gap: 8,
                      padding: "6px 8px",
                      background: "#b5b5b5",
                      border: "2px solid #000",
                      boxShadow: "inset 2px 2px 0 #e6e6e6, inset -2px -2px 0 #5f5f5f",
                      fontSize: 12,
                    }}
                  >
                    <span style={{ fontWeight: 800, minWidth: 36 }}>第 {idx + 1} 步</span>
                    <button
                      type="button"
                      className="mc-btn sm"
                      onClick={() => onSelectAux(st.fromAux)}
                      title="点击查看该前置药水"
                    >
                      <img src={potionIcon(st.fromAux)} alt="" />
                      <span>{potionName(st.fromAux)}</span>
                    </button>
                    <strong>+</strong>
                    <button
                      type="button"
                      className="mc-btn sm"
                      onClick={() => copyText(`minecraft:${st.ingredient.id}`, onToast)}
                      title={`点击复制 minecraft:${st.ingredient.id}`}
                    >
                      <img src={ingIcon(st.ingredient.id)} alt="" />
                      <span>{st.ingredient.name}</span>
                    </button>
                    <strong>→</strong>
                    <button
                      type="button"
                      className={`mc-btn sm${st.toAux === aux ? " active" : ""}`}
                      onClick={() => st.toAux !== aux && onSelectAux(st.toAux)}
                    >
                      <img src={potionIcon(st.toAux)} alt="" />
                      <span>{potionName(st.toAux)}</span>
                    </button>
                  </div>
                ))}
                {recipe?.altFromAux !== undefined && (
                  <div style={{ fontSize: 11, color: "#1f1f1f" }}>
                    替代路线：也可由「
                    <button
                      type="button"
                      className="mc-btn sm"
                      style={{ padding: "1px 6px", margin: "0 3px" }}
                      onClick={() => onSelectAux(recipe.altFromAux!)}
                    >
                      {potionName(recipe.altFromAux)}
                    </button>
                    」加 <strong>{(recipe.altIngredient || recipe.ingredient)?.name}</strong> 酿造。
                  </div>
                )}
                {recipe?.note && (
                  <div style={{ fontSize: 11, color: "#1f1f1f" }}>说明：{recipe.note}</div>
                )}
              </div>
            )}

            <div style={{ marginTop: 8, paddingTop: 8, borderTop: "1px solid #5f5f5f", fontSize: 11, display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                <img src={ingIcon("gunpowder")} width={16} height={16} className="pixel" alt="" /> +火药 → 喷溅
              </span>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                <img src={ingIcon("dragon_breath")} width={16} height={16} className="pixel" alt="" /> +龙息 → 滞留
              </span>
              {potion.arrow && (
                <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                  <img src={ingIcon("cauldron")} width={16} height={16} className="pixel" alt="" /> 基岩版炼药锅装入药水，手持普通箭点击即可批量蘸取药箭
                </span>
              )}
            </div>
          </div>

          {/* 4 Forms Preview & Copy */}
          <div className="mc-sec-title">
            <span>4 种形态与图标（当前分辨率：{selectedSize}×{selectedSize}）</span>
            <div style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
              <label className="mc-check-btn" style={{ padding: "3px 8px", fontSize: 11 }}>
                <input type="checkbox" checked={enchanted} onChange={(e) => setEnchanted(e.target.checked)} />
                附魔预览
              </label>
              <select
                className="mc-select"
                style={{ height: 28 }}
                value={selectedSize}
                onChange={(e) => onChangeSize(e.target.value as IconSize)}
              >
                <option value="256">256px</option>
                <option value="128">128px</option>
                <option value="64">64px</option>
                <option value="48">48px</option>
              </select>
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))", gap: 8 }}>
            {forms.map((f) => (
              <div
                key={f.key}
                className="mc-well"
                style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6, textAlign: "center" }}
              >
                <span
                  className={`mc-icon mc-copy-icon${enchanted ? " enchanted" : ""}`}
                  style={{
                    "--mc-size": "64px",
                    "--mc-icon": `url('${f.url}')`,
                    "--mc-glint-url": `url('${glintUrl}')`,
                  }}
                  title={`点击复制 ${selectedSize}px 图片直链`}
                  onClick={() => copyText(f.copyUrl, onToast)}
                >
                  <img src={f.url} alt={f.itemId} width={64} height={64} />
                </span>
                <div style={{ fontSize: 12, fontWeight: 800 }}>{f.label}</div>
                <CopyCode value={f.cmdId} onToast={onToast} style={{ fontSize: 11 }} />
                {(() => {
                  const tp = getResourceTexturePaths(resolveIndex, f.itemId)[0]?.path;
                  return tp ? (
                    <CopyCode
                      value={tp}
                      onToast={onToast}
                      style={{ fontSize: 10, maxWidth: "100%", overflow: "hidden", textOverflow: "ellipsis" }}
                      title={`点击复制材质包路径: ${tp}`}
                    />
                  ) : null;
                })()}
                <div style={{ display: "flex", gap: 4, flexWrap: "wrap", justifyContent: "center" }}>
                  <button type="button" className="mc-btn sm" onClick={() => copyText(f.cmdId, onToast)}>
                    复制 ID
                  </button>
                  <button type="button" className="mc-btn sm primary" onClick={() => copyText(f.copyUrl, onToast)}>
                    复制图片
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div style={{ marginTop: 12, display: "flex", justifyContent: "flex-end", gap: 8, flexWrap: "wrap" }}>
            <button
              type="button"
              className="mc-btn sm"
              onClick={() => copyText(buildCatalogShareUrl(location.href, { kind: "potion", aux }), onToast)}
            >
              复制条目链接
            </button>
            <a
              className="mc-btn sm"
              href={buildGithubIssueUrl(repo, {
                title: `[药水纠错] potion:${aux} (${potion.zh_CN || potion.en_US})`,
                labels: ["bug"],
                body: [
                  `### 药水信息`,
                  `- 命令 ID：\`potion:${aux}\`${potion.arrowAux !== null ? ` / \`arrow:${potion.arrowAux}\`` : ""}`,
                  `- 名称：${potion.zh_CN || "-"} / ${potion.en_US || "-"}`,
                  `- 数据版本：\`${versionText}\``,
                  ``,
                  `### 问题描述（配方 / 翻译 / 图标）`,
                  `（请描述发现的问题及正确内容）`,
                ].join("\n"),
              })}
              target="_blank"
              rel="noopener noreferrer"
            >
              反馈此药水/配方
            </a>
            <button type="button" className="mc-btn sm primary" onClick={onClose}>
              关闭
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
