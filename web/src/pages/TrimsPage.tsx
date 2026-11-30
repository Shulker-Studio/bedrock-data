import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  BANNER_COLOR_HEX,
  type BannerState,
  DEFAULT_LEATHER_DYE,
  NON_TRIMMABLE_WEARABLES,
  TRIM_SLOTS as SLOTS,
  buildTrimsPayload,
  decodeBanner,
  decodeTrims,
  encodeBase64Url,
  encodeTrims,
} from "@shulker-studio/bedrock-codec";
import { ClassicShell } from "../components/ClassicShell";
import { TrimsStageCanvas, type TrimsStageCanvasHandle } from "../components/trims/TrimsStageCanvas";
import {
  ARMOR_MATERIALS,
  type BodyMode,
  DEFAULT_BANNER,
  type EditSlot,
  LEATHER_DYES,
  ORE_INFO,
  type OffhandKind,
  PATTERN_ZH,
  POSES,
  POSE_BY_ID,
  PRESET_SETS,
  type PieceState,
  SLOT_ZH,
  SPECIAL_BY_ID,
  SPECIAL_WEARABLES,
  type SlotKey,
  getArmorItemId,
  loadImage,
  resolvePaletteName,
  tintBedrockLeather,
} from "../components/trims/trimsConstants";
import { useBedrockData } from "../hooks/useBedrockData";
import {
  type OverlayManifest,
  type ResolveMapDocument,
  type Trims3dManifest,
  type Trims3dPalettes,
  buildPreservedQuery,
  copyText,
  dataPathUrl,
  getUrlParams,
  iconDirFor,
  loadTrims3dAssets,
} from "../lib/cdn";
import { useSiteSettings, useToast } from "../lib/useSite";

export function TrimsPage() {
  const params = getUrlParams();
  const isEmbed = params.get("embed") === "1";
  const { settings, updateSettings } = useSiteSettings();
  const { toastMsg, showToast } = useToast();

  const [trims3d, setTrims3d] = useState<Trims3dManifest | null>(null);
  const [palettesData, setPalettesData] = useState<Trims3dPalettes | null>(null);
  /** `overlays/trims3d` 的绝对 URL（与数据分支同一 CDN 源） */
  const [trims3dBase, setTrims3dBase] = useState<string>("");
  const [overlays, setOverlays] = useState<OverlayManifest | null>(null);
  const [editSlot, setEditSlot] = useState<EditSlot>("all");
  const [bodyMode, setBodyMode] = useState<BodyMode>("stand");
  const [pose, setPose] = useState<string>("default");
  const [customSkinUrl, setCustomSkinUrl] = useState<string | null>(null);
  const [customSkinName, setCustomSkinName] = useState<string>("");
  const [skinOverlay, setSkinOverlay] = useState(true);
  const [enchanted, setEnchanted] = useState(false);
  const [autoRotate, setAutoRotate] = useState(true);
  const [offhand, setOffhand] = useState<OffhandKind>("banner_shield");
  const [offhandBanner, setOffhandBanner] = useState<BannerState>(DEFAULT_BANNER);
  const [codeModalOpen, setCodeModalOpen] = useState(false);
  const [importInput, setImportInput] = useState("");
  const [importError, setImportError] = useState("");
  const [leatherIcons, setLeatherIcons] = useState<Record<string, string>>({});
  const skinInputRef = useRef<HTMLInputElement | null>(null);
  const stageCanvasRef = useRef<TrimsStageCanvasHandle | null>(null);
  const [pieces, setPieces] = useState<Record<SlotKey, PieceState>>({
    helmet: { armor: "netherite", pattern: "silence", ore: "gold", dye: DEFAULT_LEATHER_DYE },
    chestplate: { armor: "netherite", pattern: "silence", ore: "gold", dye: DEFAULT_LEATHER_DYE },
    leggings: { armor: "netherite", pattern: "silence", ore: "gold", dye: DEFAULT_LEATHER_DYE },
    boots: { armor: "netherite", pattern: "silence", ore: "gold", dye: DEFAULT_LEATHER_DYE },
  });

  useEffect(() => {
    if (isEmbed) document.body.classList.add("embed");
    const raw = params.get("t") || params.get("data");
    if (raw) {
      try {
        const dec = decodeTrims(raw);
        setBodyMode((dec.bodyMode as BodyMode) || "stand");
        if (dec.pose && POSE_BY_ID[dec.pose]) setPose(dec.pose);
        setEnchanted(dec.enchanted);
        setPieces(dec.pieces as Record<SlotKey, PieceState>);
        if (dec.offhand) setOffhand(dec.offhand as OffhandKind);
        if (dec.offhandBanner) setOffhandBanner(dec.offhandBanner);
      } catch {}
    }
  }, []);

  // 从数据分支加载 trims3d 素材与 resolve-map（同一次 loadWithFallback，保证同源）
  useBedrockData({
    settings,
    updateSettings,
    allowMissingMeta: true,
    load: async ({ base, paths }) => {
      const res = await fetch(dataPathUrl(base, paths.resolveMap));
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const map = (await res.json()) as ResolveMapDocument;
      if (!map?.overlays?.trims) return null;
      const t3d = await loadTrims3dAssets(base, paths);
      return { map, t3d };
    },
    getVersionText: ({ map }) => (map.version ? `Bedrock ${map.version}` : settings.ref),
    onSuccess: ({ map, t3d }) => {
      setTrims3d(t3d.manifest);
      setPalettesData(t3d.palettes);
      setTrims3dBase(t3d.baseUrl);
      setOverlays(map.overlays ?? null);
    },
    onError: (err) => {
      console.error("[trims3d] 加载数据分支素材失败", err);
    },
  });

  // Dyed 2D leather icon cache
  useEffect(() => {
    if (!trims3d) return;
    SLOTS.forEach(async (slot) => {
      const p = pieces[slot as SlotKey];
      if (p.armor !== "leather") return;
      const key = `${slot}:${p.dye.toUpperCase()}`;
      if (leatherIcons[key]) return;
      try {
        const img = await loadImage(`${trims3dBase}/${trims3d.armorDir}/leather_item_${slot}.png`);
        const url = tintBedrockLeather(img, p.dye || DEFAULT_LEATHER_DYE).toDataURL("image/png");
        setLeatherIcons((prev) => ({ ...prev, [key]: url }));
      } catch {}
    });
  }, [trims3d, trims3dBase, pieces]);

  // Sync `?t=` URL
  useEffect(() => {
    if (!overlays || isEmbed) return;
    const b64 = encodeTrims({ bodyMode, pose, enchanted, offhand, offhandBanner, pieces });
    const u = new URL(location.href);
    u.searchParams.set("t", b64);
    history.replaceState(null, "", u.pathname + u.search);
  }, [overlays, isEmbed, bodyMode, pose, enchanted, offhand, offhandBanner, pieces]);

  const handleSkinUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setCustomSkinUrl(reader.result);
        setCustomSkinName(file.name);
        if (bodyMode === "stand") setBodyMode("steve");
        showToast(`已载入自定义皮肤：${file.name}`);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const applyToTargets = (fn: (p: PieceState, slot: SlotKey) => PieceState) => {
    const targets: SlotKey[] = editSlot === "all" ? (SLOTS as SlotKey[]) : [editSlot];
    setPieces((prev) => {
      const next = { ...prev };
      for (const s of targets) next[s] = fn({ ...prev[s] }, s);
      return next;
    });
  };

  const refPiece = useMemo(() => {
    if (editSlot !== "all") return pieces[editSlot];
    return (SLOTS as SlotKey[]).map((s) => pieces[s]).find((p) => !NON_TRIMMABLE_WEARABLES.has(p.armor) && p.armor !== "none") || pieces.chestplate;
  }, [editSlot, pieces]);

  const handleImportCode = () => {
    const raw = importInput.trim();
    if (!raw) {
      setImportError("请先粘贴 Base64URL、JSON 或包含 ?t= 的分享链接");
      return;
    }
    try {
      let parsedInput: unknown = raw;
      if (raw.startsWith("{") || raw.startsWith("[")) {
        parsedInput = JSON.parse(raw);
      } else if (raw.includes("t=")) {
        const u = new URL(raw, location.href);
        parsedInput = u.searchParams.get("t") || u.searchParams.get("data") || raw;
      }
      if (typeof parsedInput === "object" && parsedInput !== null) {
        const obj = parsedInput as Record<string, unknown>;
        const validObj = Array.isArray(parsedInput)
          ? parsedInput.length > 0 && parsedInput.length <= 4
          : Array.isArray(obj.p) || (Boolean(obj.pieces) && typeof obj.pieces === "object");
        if (!validObj) throw new Error("JSON 结构不是有效的盔甲纹饰配置");
      }
      const dec = decodeTrims(parsedInput);
      setBodyMode((dec.bodyMode as BodyMode) || "stand");
      setPose(dec.pose && POSE_BY_ID[dec.pose] ? dec.pose : "default");
      setEnchanted(Boolean(dec.enchanted));
      setPieces(dec.pieces as Record<SlotKey, PieceState>);
      setOffhand((dec.offhand as OffhandKind) || "none");
      if (dec.offhandBanner) setOffhandBanner(dec.offhandBanner);
      setImportError("");
      setImportInput("");
      setCodeModalOpen(false);
      showToast("已导入盔甲纹饰配置");
    } catch (err: unknown) {
      setImportError(`无法解析：${err instanceof Error ? err.message : "格式不正确"}`);
    }
  };

  const handlePasteBanner = () => {
    const input = prompt("粘贴旗帜工坊的 ?b= 参数或完整分享链接：");
    if (!input) return;
    try {
      let code = input.trim();
      if (code.includes("b=")) code = new URL(code, location.href).searchParams.get("b") || code;
      setOffhandBanner(decodeBanner(code));
      setOffhand("banner_shield");
      showToast("已应用自定义旗帜到 3D 旗帜盾");
    } catch {
      showToast("无法解析旗帜 Base64 参数");
    }
  };

  const handleRandom = () => {
    const mats = ["netherite", "diamond", "iron", "gold", "copper", "chainmail", "leather"];
    const pats: string[] = trims3d?.patterns || ["silence", "coast", "flow", "bolt"];
    const ores = Object.keys(ORE_INFO);
    const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];
    const sameMat = pick(mats);
    const dye = pick(LEATHER_DYES).hex;
    setPieces({
      helmet: { armor: sameMat, pattern: pick(pats), ore: pick(ores), dye },
      chestplate: { armor: sameMat, pattern: pick(pats), ore: pick(ores), dye },
      leggings: { armor: sameMat, pattern: pick(pats), ore: pick(ores), dye },
      boots: { armor: sameMat, pattern: pick(pats), ore: pick(ores), dye },
    });
    setOffhand(pick(["shield", "banner_shield", "totem", "none"] as OffhandKind[]));
  };

  const stageElement = (
    <TrimsStageCanvas
      ref={stageCanvasRef}
      isEmbed={isEmbed}
      trims3d={trims3d}
      trims3dBase={trims3dBase}
      palettesData={palettesData}
      overlays={overlays}
      uiBase={settings.uiBase}
      dataBase={settings.dataBase}
      dataPaths={settings.dataPaths}
      bodyMode={bodyMode}
      pose={pose}
      customSkinUrl={customSkinUrl}
      skinOverlay={skinOverlay}
      enchanted={enchanted}
      autoRotate={autoRotate}
      pieces={pieces}
      offhand={offhand}
      offhandBanner={offhandBanner}
      onExportSuccess={() => showToast("已导出 640×800 透明背景 PNG")}
    />
  );

  if (isEmbed) {
    return stageElement;
  }

  const qs = buildPreservedQuery();
  const sampleSlot: SlotKey = editSlot === "all" ? "chestplate" : editSlot;
  const showDye = editSlot === "all" ? (SLOTS as SlotKey[]).some((s) => pieces[s].armor === "leather") : refPiece.armor === "leather";
  const curDye = (refPiece.dye || DEFAULT_LEATHER_DYE).toUpperCase();
  const patterns: string[] = ["none", ...(trims3d?.patterns || [])];
  const ores = Object.keys(ORE_INFO).filter((o) => (trims3d?.palettes || []).includes(o));
  const payload = buildTrimsPayload({ bodyMode, pose, enchanted, offhand, offhandBanner, pieces });
  const b64 = encodeBase64Url(payload);

  const bodyLabel =
    bodyMode === "stand"
      ? "盔甲架"
      : customSkinUrl
        ? `自定义皮肤 (${bodyMode === "alex" ? "细臂 3px" : "粗臂 4px"})`
        : bodyMode === "alex"
          ? "玩家 Alex (细臂)"
          : "玩家 Steve (粗臂)";

  return (
    <ClassicShell
      activePillar="studio"
      settings={settings}
      onChangeSettings={(patch) => updateSettings(patch)}
      toastMsg={toastMsg}
    >
      {/* Studio Sub-Navigation */}
      <div className="mc-box mc-studio-subbar" style={{ padding: "10px 14px" }}>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <span style={{ fontWeight: 800, fontSize: 13 }}>工坊工具：</span>
          <a className="mc-btn active" href={`./trims.html${qs}`}>盔甲纹饰 3D 试衣间</a>
          <a className="mc-btn" href={`./banner.html${qs}`}>旗帜工坊</a>
          <a className="mc-btn" href={`./text.html${qs}`}>文本颜色代码</a>
          <a className="mc-btn" href={`./form.html${qs}`}>表单工坊</a>
          <a className="mc-btn" href={`./pack.html${qs}`}>材质包工坊</a>
        </div>
        <span className="mc-box-sub">Three.js WebGL 实时渲染 · 支持 18 种纹饰 / 3D 旗帜盾 / 透明 PNG 导出</span>
      </div>

      <div className="mc-studio-grid">
        {/* Left Sticky 3D Preview Column */}
        <div className="mc-sticky-col mc-box">
          <div className="mc-box-header">
            <h1 className="mc-box-title">3D 穿戴预览</h1>
            <span className="mc-box-sub">{bodyLabel} · {(POSE_BY_ID[pose] || POSES[0]).label}</span>
          </div>

          {stageElement}

          {/* 5-Slot Classic Equipment Strip */}
          <div className="mc-equip-strip">
            {(SLOTS as SlotKey[]).map((slot) => {
              const p = pieces[slot];
              const itemId = getArmorItemId(p.armor, slot);
              const special = SPECIAL_BY_ID[p.armor];
              const dyeKey = `${slot}:${p.dye.toUpperCase()}`;
              const iconSrc = itemId
                ? p.armor === "leather" && leatherIcons[dyeKey]
                  ? leatherIcons[dyeKey]
                  : settings.dataBase
                    ? `${settings.dataBase}/${iconDirFor(settings.dataPaths, "128")}/${itemId}.png`
                    : ""
                : "";
              const hasTrim = !special && itemId && p.pattern !== "none" && p.ore && settings.uiBase;
              const trimSrc = hasTrim
                ? `${settings.uiBase}/overlays/trims/${slot}_${resolvePaletteName(palettesData, p.armor, p.ore)}.png`
                : "";
              return (
                <button
                  key={slot}
                  type="button"
                  className={`mc-equip-cell${editSlot === slot ? " active" : ""}`}
                  onClick={() => setEditSlot(slot)}
                >
                  <span
                    className={`mc-icon${enchanted && iconSrc ? " enchanted" : ""}`}
                    style={{
                      "--mc-size": "38px",
                      "--mc-icon": iconSrc ? `url('${iconSrc}')` : undefined,
                      "--mc-glint-url": settings.uiBase ? `url('${settings.uiBase}/overlays/glint.png')` : undefined,
                    }}
                  >
                    {iconSrc ? <img src={iconSrc} alt={slot} /> : <span style={{ fontSize: 11, color: "#444" }}>空</span>}
                    {trimSrc && <img className="mc-trim" src={trimSrc} alt="" />}
                  </span>
                  <span>{SLOT_ZH[slot]}</span>
                </button>
              );
            })}
            <button
              type="button"
              className="mc-equip-cell"
              onClick={() => {
                const order: OffhandKind[] = ["none", "shield", "banner_shield", "totem"];
                setOffhand(order[(order.indexOf(offhand) + 1) % order.length]);
              }}
              title="点击切换副手"
            >
              <span className="mc-icon" style={{ "--mc-size": "38px", display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
                {offhand === "none" ? (
                  <span style={{ fontSize: 11, color: "#444" }}>无</span>
                ) : offhand === "banner_shield" && settings.uiBase ? (
                  <span
                    className="mc-banner"
                    style={{
                      "--mc-banner-width": "16px",
                      "--mc-banner-base": (BANNER_COLOR_HEX as Record<string, string>)[offhandBanner.baseColor] || "#B02E26",
                      "--mc-banner-fabric": `url('${settings.uiBase}/overlays/banner/base.png')`,
                    }}
                  >
                    {(offhandBanner.layers || []).map((ly, i) => (
                      <i
                        key={i}
                        style={{
                          "--mc-layer-color": (BANNER_COLOR_HEX as Record<string, string>)[ly.color] || "#FED83D",
                          "--mc-layer-mask": `url('${settings.uiBase}/overlays/banner/${ly.pattern}.png')`,
                        }}
                      />
                    ))}
                  </span>
                ) : settings.dataBase ? (
                  <img src={`${settings.dataBase}/${iconDirFor(settings.dataPaths, "128")}/${offhand === "totem" ? "totem_of_undying" : "shield"}.png`} alt={offhand} />
                ) : null}
              </span>
              <span>副手</span>
            </button>
          </div>

          {/* Body Model & Custom Skin Controls */}
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 10 }}>
            <button type="button" className={`mc-btn sm${bodyMode === "stand" ? " active" : ""}`} onClick={() => setBodyMode("stand")}>盔甲架</button>
            <button type="button" className={`mc-btn sm${bodyMode === "steve" ? " active" : ""}`} onClick={() => setBodyMode("steve")}>Steve (粗臂)</button>
            <button type="button" className={`mc-btn sm${bodyMode === "alex" ? " active" : ""}`} onClick={() => setBodyMode("alex")}>Alex (细臂)</button>
            <input ref={skinInputRef} type="file" accept="image/png" style={{ display: "none" }} onChange={handleSkinUpload} />
            <button
              type="button"
              className={`mc-btn sm${customSkinUrl ? " blue" : ""}`}
              onClick={() => skinInputRef.current?.click()}
              title="支持标准 64×64 或经典 64×32 Minecraft 皮肤 PNG（纯本地渲染，不上传服务器）"
            >
              {customSkinUrl ? "换皮肤 PNG" : "上传皮肤 PNG"}
            </button>
            {customSkinUrl && (
              <button
                type="button"
                className="mc-btn sm danger"
                onClick={() => {
                  setCustomSkinUrl(null);
                  setCustomSkinName("");
                  showToast("已恢复原版默认皮肤");
                }}
                title={`当前：${customSkinName}`}
              >
                清除皮肤
              </button>
            )}
          </div>

          {/* Pose & Render Toggles */}
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 8, alignItems: "center" }}>
            <select
              className="mc-select"
              style={{ height: 28, fontSize: 11, padding: "0 8px" }}
              value={pose}
              onChange={(e) => setPose(e.target.value)}
              title="切换盔甲架 / 玩家动作姿态（基岩版 13 种官方姿态）"
            >
              {POSES.map((p, idx) => (
                <option key={p.id} value={p.id}>
                  姿态 {idx + 1}：{p.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="mc-btn sm"
              onClick={() => {
                const idx = POSES.findIndex((p) => p.id === pose);
                setPose(POSES[(idx + 1) % POSES.length].id);
              }}
              title="按基岩版盔甲架顺序切换下一个姿态"
            >
              下个动作
            </button>
            <label className="mc-check-btn" style={{ padding: "3px 8px", fontSize: 11 }}>
              <input type="checkbox" checked={autoRotate} onChange={(e) => setAutoRotate(e.target.checked)} /> 自动旋转
            </label>
            <label className="mc-check-btn" style={{ padding: "3px 8px", fontSize: 11 }}>
              <input type="checkbox" checked={enchanted} onChange={(e) => setEnchanted(e.target.checked)} /> 附魔流光
            </label>
            {bodyMode !== "stand" && (
              <label className="mc-check-btn" style={{ padding: "3px 8px", fontSize: 11 }}>
                <input type="checkbox" checked={skinOverlay} onChange={(e) => setSkinOverlay(e.target.checked)} /> 皮肤外层
              </label>
            )}
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 8 }}>
            <button type="button" className="mc-btn sm" onClick={() => { setAutoRotate(false); stageCanvasRef.current?.setViewAngle(-0.3, 0.14); }}>正面</button>
            <button type="button" className="mc-btn sm" onClick={() => { setAutoRotate(false); stageCanvasRef.current?.setViewAngle(Math.PI - 0.3, 0.14); }}>背面</button>
            <button type="button" className="mc-btn sm" onClick={handleRandom}>随机混搭</button>
            <button type="button" className="mc-btn sm" onClick={() => applyToTargets((p) => ({ ...p, pattern: "none" }))}>清除纹饰</button>
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 10 }}>
            <button type="button" className="mc-btn primary" onClick={() => stageCanvasRef.current?.exportPng()}>导出高清透明 PNG</button>
            <button type="button" className="mc-btn" onClick={() => copyText(location.href, showToast)}>复制分享链接</button>
            <button type="button" className="mc-btn" onClick={() => { setImportError(""); setCodeModalOpen(true); }}>导入 / 导出</button>
          </div>
        </div>

        {/* Right Spacious Configuration Column */}
        <div className="mc-box">
          <div className="mc-box-header">
            <h2 className="mc-box-title">搭配面板</h2>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
              {([["all", "整套统一"], ["helmet", "头盔"], ["chestplate", "胸甲"], ["leggings", "护腿"], ["boots", "靴子"]] as const).map(([k, lbl]) => (
                <button key={k} type="button" className={`mc-btn sm${editSlot === k ? " active" : ""}`} onClick={() => setEditSlot(k)}>
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          <div className="mc-sec-title">
            <span>1. 盔甲材质</span>
            <div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>
              {PRESET_SETS.map((pr) => (
                <button
                  key={pr.id}
                  type="button"
                  className="mc-btn sm"
                  onClick={() => {
                    const pc = { armor: pr.armor, pattern: pr.pattern, ore: pr.ore, dye: pr.dye || DEFAULT_LEATHER_DYE };
                    setPieces({ helmet: { ...pc }, chestplate: { ...pc }, leggings: { ...pc }, boots: { ...pc } });
                    setOffhand(pr.offhand);
                    showToast(`已应用套装：${pr.label}`);
                  }}
                >
                  {pr.label}
                </button>
              ))}
            </div>
          </div>
          <div className="mc-chip-grid">
            {ARMOR_MATERIALS.filter((m) => !(m.helmetOnly && editSlot !== "helmet" && editSlot !== "all")).map((m) => {
              const itemId = getArmorItemId(m.id, m.helmetOnly ? "helmet" : sampleSlot);
              return (
                <button
                  key={m.id}
                  type="button"
                  className={`mc-btn mc-chip${refPiece.armor === m.id ? " active" : ""}`}
                  onClick={() =>
                    applyToTargets((p, slot) => (m.id === "turtle" && slot !== "helmet" ? p : { ...p, armor: m.id }))
                  }
                >
                  {itemId && settings.dataBase && <img src={`${settings.dataBase}/${iconDirFor(settings.dataPaths, "64")}/${itemId}.png`} alt="" />}
                  <span>{m.label}</span>
                </button>
              );
            })}
          </div>

          {showDye && (
            <div className="mc-well" style={{ marginTop: 10 }}>
              <div className="mc-sec-title" style={{ marginTop: 0 }}>
                <span>皮革染色（16 原版染料 + 任意 RGB）</span>
                <button
                  type="button"
                  className="mc-btn sm"
                  onClick={() => applyToTargets((p) => (p.armor === "leather" ? { ...p, dye: DEFAULT_LEATHER_DYE } : p))}
                >
                  恢复原色
                </button>
              </div>
              <div className="mc-dye-row">
                {LEATHER_DYES.map((d) => (
                  <button
                    key={d.hex}
                    type="button"
                    className={`mc-dye-swatch${curDye === d.hex.toUpperCase() ? " active" : ""}`}
                    style={{ background: d.hex }}
                    title={`${d.name} (${d.hex})`}
                    onClick={() => applyToTargets((p) => (p.armor === "leather" ? { ...p, dye: d.hex.toUpperCase() } : p))}
                  />
                ))}
                <input
                  type="color"
                  value={curDye}
                  onChange={(e) => {
                    const hex = e.target.value.toUpperCase();
                    applyToTargets((p) => (p.armor === "leather" ? { ...p, dye: hex } : p));
                  }}
                  style={{ width: 32, height: 28, border: "2px solid #000", padding: 0, cursor: "pointer" }}
                  title="自定义 RGB"
                />
                <code>{curDye}</code>
              </div>
            </div>
          )}

          <div className="mc-sec-title">
            <span>2. 副手装备（3D 盾牌 / 旗帜盾 / 图腾）</span>
            {offhand === "banner_shield" && (
              <button type="button" className="mc-btn sm primary" onClick={handlePasteBanner}>
                粘贴旗帜工坊 ?b= 码
              </button>
            )}
          </div>
          <div className="mc-chip-grid">
            {[
              { id: "none" as OffhandKind, label: "不装备副手", icon: "" },
              { id: "shield" as OffhandKind, label: "原版 3D 盾牌", icon: "shield" },
              { id: "banner_shield" as OffhandKind, label: "3D 旗帜盾", icon: "shield" },
              { id: "totem" as OffhandKind, label: "不死图腾", icon: "totem_of_undying" },
            ].map((o) => (
              <button key={o.id} type="button" className={`mc-btn mc-chip${offhand === o.id ? " active" : ""}`} onClick={() => setOffhand(o.id)}>
                {o.icon && settings.dataBase && <img src={`${settings.dataBase}/${iconDirFor(settings.dataPaths, "64")}/${o.icon}.png`} alt="" />}
                <span>{o.label}</span>
              </button>
            ))}
          </div>

          <div className="mc-sec-title"><span>3. 特殊穿戴（鞘翅 / 南瓜头 / 7 种怪物头颅）</span></div>
          <div className="mc-chip-grid">
            {SPECIAL_WEARABLES.filter((w) => editSlot === "all" || w.slot === editSlot).map((w) => (
              <button
                key={w.id}
                type="button"
                className={`mc-btn mc-chip${pieces[w.slot].armor === w.id ? " active" : ""}`}
                onClick={() => setPieces((prev) => ({ ...prev, [w.slot]: { ...prev[w.slot], armor: w.id, pattern: "none" } }))}
              >
                {settings.dataBase && <img src={`${settings.dataBase}/${iconDirFor(settings.dataPaths, "64")}/${w.itemId}.png`} alt="" />}
                <span>{w.label}</span>
              </button>
            ))}
          </div>

          <div className="mc-sec-title"><span>4. 纹饰图案（全部 18 种官方 3D 纹饰）</span></div>
          <div className="mc-chip-grid">
            {patterns.map((pat) => {
              const tpl = pat === "none" ? "" : `${pat}_armor_trim_smithing_template`;
              return (
                <button
                  key={pat}
                  type="button"
                  className={`mc-btn mc-chip${refPiece.pattern === pat ? " active" : ""}`}
                  onClick={() => applyToTargets((p) => (NON_TRIMMABLE_WEARABLES.has(p.armor) ? p : { ...p, pattern: pat }))}
                >
                  {tpl && settings.dataBase && <img src={`${settings.dataBase}/${iconDirFor(settings.dataPaths, "64")}/${tpl}.png`} alt="" />}
                  <span>{PATTERN_ZH[pat] || pat}</span>
                </button>
              );
            })}
          </div>

          <div className="mc-sec-title"><span>5. 纹饰矿石颜色（同材质自动采用深色色板）</span></div>
          <div className="mc-chip-grid">
            {ores.map((ore) => {
              const info = ORE_INFO[ore];
              return (
                <button
                  key={ore}
                  type="button"
                  className={`mc-btn mc-chip${refPiece.ore === ore ? " active" : ""}`}
                  onClick={() =>
                    applyToTargets((p) =>
                      NON_TRIMMABLE_WEARABLES.has(p.armor)
                        ? p
                        : { ...p, ore, pattern: p.pattern === "none" ? "silence" : p.pattern }
                    )
                  }
                >
                  <span className="mc-ore-dot" style={{ background: info.color }} />
                  {settings.dataBase && <img src={`${settings.dataBase}/${iconDirFor(settings.dataPaths, "64")}/${info.itemId}.png`} alt="" />}
                  <span>{info.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {codeModalOpen && (
        <div className="mc-modal-backdrop" onClick={(e) => e.target === e.currentTarget && setCodeModalOpen(false)}>
          <div className="mc-modal">
            <div className="mc-modal-head">
              <span>导入 / 导出盔甲纹饰参数（Base64 / JSON）</span>
              <button type="button" className="mc-btn sm" onClick={() => setCodeModalOpen(false)}>×</button>
            </div>
            <div className="mc-modal-body">
              <div style={{ fontSize: 12, fontWeight: 700 }}>导出 · Base64URL (<code>?t=</code>，点击代码块直接复制)</div>
              <pre className="mc-code mc-copy" title="点击复制 Base64URL" onClick={() => copyText(b64, showToast)}>{b64}</pre>
              <div style={{ fontSize: 12, fontWeight: 700 }}>导出 · Compact JSON</div>
              <pre className="mc-code mc-copy" title="点击复制 JSON" onClick={() => copyText(JSON.stringify(payload), showToast)}>{JSON.stringify(payload)}</pre>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 14 }}>
                <button type="button" className="mc-btn primary" onClick={() => copyText(location.href, showToast)}>复制分享链接</button>
                <button type="button" className="mc-btn" onClick={() => copyText(b64, showToast)}>复制 Base64</button>
                <button type="button" className="mc-btn" onClick={() => copyText(JSON.stringify(payload), showToast)}>复制 JSON</button>
              </div>

              <div className="mc-well">
                <div style={{ fontSize: 12, fontWeight: 800, marginBottom: 6 }}>
                  导入配置（支持 Base64URL、Compact/完整 JSON 或含 <code>?t=</code> 的分享链接）
                </div>
                <textarea
                  className="mc-input"
                  rows={3}
                  style={{ width: "100%", height: "auto", padding: "7px 9px", fontFamily: "ui-monospace, Consolas, monospace", fontSize: 11, resize: "vertical" }}
                  value={importInput}
                  onChange={(e) => {
                    setImportInput(e.target.value);
                    if (importError) setImportError("");
                  }}
                  placeholder='例如粘贴 eyJwIjpbWzYsMTEsNV0uLi5dfQ 或 {"p":[[6,11,5],[6,11,5],[6,11,5],[6,11,5]],"m":2,"a":12}'
                />
                {importError && (
                  <div style={{ color: "#7f1d1d", background: "#fecaca", border: "1px solid #7f1d1d", padding: "4px 8px", fontSize: 11, fontWeight: 700, marginTop: 6 }}>
                    {importError}
                  </div>
                )}
                <div style={{ display: "flex", gap: 6, marginTop: 8, flexWrap: "wrap" }}>
                  <button type="button" className="mc-btn primary sm" onClick={handleImportCode}>
                    导入并应用
                  </button>
                  <button
                    type="button"
                    className="mc-btn sm"
                    onClick={() => {
                      setImportInput(JSON.stringify(payload));
                      setImportError("");
                    }}
                  >
                    填入当前 JSON 编辑
                  </button>
                  {importInput && (
                    <button type="button" className="mc-btn sm" onClick={() => { setImportInput(""); setImportError(""); }}>
                      清空
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </ClassicShell>
  );
}
