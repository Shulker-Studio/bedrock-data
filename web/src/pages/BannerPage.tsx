import React, { useEffect, useState } from "react";
import {
  BANNER_COLORS,
  BANNER_COLOR_HEX,
  BANNER_PATTERNS,
  buildBannerPayload,
  decodeBanner,
  encodeBanner,
  encodeBase64Url,
} from "@shulker-studio/bedrock-codec";
import { ClassicShell } from "../components/ClassicShell";
import {
  buildPreservedQuery,
  copyText,
  dataPathUrl,
  fetchJsonStrict,
  getUrlParams,
  loadWithFallback,
  resolveDataPaths,
  resolveUiBaseUrl,
} from "../lib/cdn";
import { useSiteSettings, useToast } from "../lib/useSite";

const COLOR_ZH: Record<string, string> = {
  white: "白色", orange: "橙色", magenta: "品红色", light_blue: "淡蓝色",
  yellow: "黄色", lime: "黄绿色", pink: "粉红色", gray: "灰色",
  light_gray: "淡灰色", cyan: "青色", purple: "紫色", blue: "蓝色",
  brown: "棕色", green: "绿色", red: "红色", black: "黑色",
};

const PAT_ZH: Record<string, string> = {
  border: "方框边", bricks: "砖纹", circle: "圆形", creeper: "苦力怕盾徽",
  cross: "斜十字", curly_border: "锯齿边", diagonal_left: "左上斜三角",
  diagonal_right: "右下斜三角", diagonal_up_left: "左下斜三角", diagonal_up_right: "右上斜三角",
  flow: "涡流", flower: "花朵盾徽", globe: "地球", gradient: "自上渐变",
  gradient_up: "自下渐变", guster: "旋风", half_horizontal: "上半横条",
  half_horizontal_bottom: "下半横条", half_vertical: "左半竖条", half_vertical_right: "右半竖条",
  mojang: "Mojang徽章", piglin: "猪鼻", rhombus: "菱形", skull: "头颅盾徽",
  small_stripes: "竖条纹", square_bottom_left: "左下角块", square_bottom_right: "右下角块",
  square_top_left: "左上角块", square_top_right: "右上角块", straight_cross: "正十字",
  stripe_bottom: "底横条", stripe_center: "中竖条", stripe_downleft: "左斜条",
  stripe_downright: "右斜条", stripe_left: "左竖条", stripe_middle: "中横条",
  stripe_right: "右竖条", stripe_top: "顶横条", triangle_bottom: "底三角",
  triangle_top: "顶三角", triangles_bottom: "底锯齿", triangles_top: "顶锯齿",
};

interface BannerLayer {
  pattern: string;
  color: string;
}

export function BannerPage() {
  const params = getUrlParams();
  const isEmbed = params.get("embed") === "1";
  const { settings, updateSettings } = useSiteSettings();
  const { toastMsg, showToast } = useToast();

  const [overlays, setOverlays] = useState<any>(null);
  const [baseColor, setBaseColor] = useState("red");
  const [fabric, setFabric] = useState(true);
  const [enchanted, setEnchanted] = useState(false);
  const [selectedIdx, setSelectedIdx] = useState(1);
  const [codeModalOpen, setCodeModalOpen] = useState(false);
  const [importInput, setImportInput] = useState("");
  const [importError, setImportError] = useState("");
  const [layers, setLayers] = useState<BannerLayer[]>([
    { pattern: "gradient", color: "black" },
    { pattern: "creeper", color: "yellow" },
    { pattern: "border", color: "black" },
  ]);

  useEffect(() => {
    if (isEmbed) document.body.classList.add("embed");
    const raw = params.get("b") || params.get("data");
    if (raw) {
      try {
        const dec = decodeBanner(raw);
        setBaseColor(dec.baseColor);
        setLayers(dec.layers);
        setFabric(dec.fabric);
        setEnchanted(dec.enchanted);
        setSelectedIdx(Math.max(0, dec.layers.length - 1));
      } catch {}
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    loadWithFallback({
      repo: settings.repo,
      ref: settings.ref,
      source: settings.source,
      customBase: settings.customBase,
      loader: async (base) => {
        const meta = await fetchJsonStrict<any>(`${base}/meta.json`).catch(() => null);
        const paths = resolveDataPaths(meta);
        const res = await fetch(dataPathUrl(base, paths.resolveMap));
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const map = await res.json();
        return map?.overlays?.banner ? { map, paths } : null;
      },
    })
      .then((loaded) => {
        if (cancelled) return;
        const uiBase = resolveUiBaseUrl(settings.repo, loaded.source, settings.customBase);
        setOverlays(loaded.result.map.overlays);
        updateSettings({
          dataBase: loaded.base,
          uiBase,
          source: loaded.source,
          versionText: loaded.result.map.version ? `Bedrock ${loaded.result.map.version}` : settings.ref,
          dataPaths: loaded.result.paths,
        });
      })
      .catch(console.error);
    return () => { cancelled = true; };
  }, [settings.repo, settings.ref, settings.source, settings.customBase]);

  useEffect(() => {
    if (!overlays || isEmbed) return;
    const b64 = encodeBanner({ baseColor, layers, fabric, enchanted });
    const u = new URL(location.href);
    u.searchParams.set("b", b64);
    history.replaceState(null, "", u.pathname + u.search);
  }, [overlays, isEmbed, baseColor, layers, fabric, enchanted]);

  const paths = settings.dataPaths ?? resolveDataPaths(null);
  const bannerDir = settings.uiBase ? dataPathUrl(settings.uiBase, `${paths.overlays}/banner`) : "";
  const glintUrl = settings.uiBase ? dataPathUrl(settings.uiBase, `${paths.overlays}/glint.png`) : "";
  const colorMap = BANNER_COLOR_HEX as Record<string, string>;
  const colorOrder = [...BANNER_COLORS].reverse();
  const patterns: string[] = overlays?.banner?.patterns || BANNER_PATTERNS;
  const safeIdx = Math.min(selectedIdx, Math.max(0, layers.length - 1));
  const curLayer = layers[safeIdx] || null;

  const renderBannerEl = (widthPx: number) => (
    <span
      className={`mc-banner${enchanted ? " enchanted" : ""}`}
      style={{
        ["--mc-banner-width" as any]: `${widthPx}px`,
        ["--mc-banner-base" as any]: colorMap[baseColor],
        ["--mc-banner-fabric" as any]: fabric && bannerDir ? `url('${bannerDir}/base.png')` : "none",
        ["--mc-glint-url" as any]: glintUrl ? `url('${glintUrl}')` : undefined,
      }}
    >
      {layers.map((ly, i) => (
        <i
          key={i}
          style={{
            ["--mc-layer-color" as any]: colorMap[ly.color],
            ["--mc-layer-mask" as any]: bannerDir ? `url('${bannerDir}/${ly.pattern}.png')` : undefined,
          }}
        />
      ))}
    </span>
  );

  if (isEmbed) {
    return (
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", minHeight: "100vh" }}>
        {overlays ? renderBannerEl(120) : null}
      </div>
    );
  }

  const exportPng = async () => {
    if (!bannerDir) return;
    const w = 200, h = 400;
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    const ctx = c.getContext("2d")!;
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = colorMap[baseColor] || "#F9FFFE";
    ctx.fillRect(0, 0, w, h);

    const loadImg = (u: string) =>
      new Promise<HTMLImageElement>((res, rej) => {
        const img = new Image();
        img.crossOrigin = "anonymous";
        img.onload = () => res(img);
        img.onerror = rej;
        img.src = u;
      });
    const tmp = document.createElement("canvas");
    tmp.width = w; tmp.height = h;
    const tctx = tmp.getContext("2d")!;
    tctx.imageSmoothingEnabled = false;

    for (const ly of layers) {
      const mask = await loadImg(`${bannerDir}/${ly.pattern}.png`);
      tctx.clearRect(0, 0, w, h);
      tctx.globalCompositeOperation = "source-over";
      tctx.drawImage(mask, 0, 0, w, h);
      tctx.globalCompositeOperation = "source-in";
      tctx.fillStyle = colorMap[ly.color] || "#1D1D21";
      tctx.fillRect(0, 0, w, h);
      ctx.drawImage(tmp, 0, 0);
    }
    if (fabric) {
      const fab = await loadImg(`${bannerDir}/base.png`);
      ctx.globalCompositeOperation = "multiply";
      ctx.drawImage(fab, 0, 0, w, h);
    }
    const a = document.createElement("a");
    a.download = `banner-${baseColor}-${layers.length}layers.png`;
    a.href = c.toDataURL("image/png");
    a.click();
    showToast("已导出 200×400 PNG");
  };

  const cssSnippet = `<link rel="stylesheet" href="${dataPathUrl(settings.uiBase, paths.sdk.overlaysCss)}" />\n<span class="mc-banner${enchanted ? " enchanted" : ""}" style="--mc-banner-width:64px;--mc-banner-base:${colorMap[baseColor]}">\n${layers.map((ly) => `  <i style="--mc-layer-color:${colorMap[ly.color]};--mc-layer-mask:url('${bannerDir}/${ly.pattern}.png')"></i>`).join("\n")}\n</span>`;
  const javaGive = `/give @p minecraft:${baseColor}_banner[minecraft:banner_patterns=[${layers.map((ly) => `{pattern:"minecraft:${ly.pattern}",color:"${ly.color}"}`).join(",")}]] 1`;
  const payload = buildBannerPayload({ baseColor, layers, fabric, enchanted });
  const b64 = encodeBase64Url(payload);
  const qs = buildPreservedQuery();

  const handleImportBanner = () => {
    const raw = importInput.trim();
    if (!raw) {
      setImportError("请先粘贴 Base64URL、JSON 或含 ?b= 的分享链接");
      return;
    }
    try {
      let parsedInput: any = raw;
      if (raw.startsWith("{") || raw.startsWith("[")) {
        parsedInput = JSON.parse(raw);
      } else if (raw.includes("b=") || raw.includes("data=")) {
        const u = new URL(raw, location.href);
        parsedInput = u.searchParams.get("b") || u.searchParams.get("data") || raw;
      }
      if (typeof parsedInput === "object" && parsedInput !== null) {
        const validObj =
          parsedInput.c !== undefined ||
          parsedInput.b !== undefined ||
          parsedInput.baseColor !== undefined ||
          Array.isArray(parsedInput.l) ||
          Array.isArray(parsedInput.layers);
        if (!validObj) throw new Error("JSON 结构不是有效的旗帜配置");
      }
      const dec = decodeBanner(parsedInput);
      setBaseColor(dec.baseColor);
      setLayers(dec.layers);
      setFabric(dec.fabric);
      setEnchanted(dec.enchanted);
      setSelectedIdx(Math.max(0, dec.layers.length - 1));
      setImportError("");
      setImportInput("");
      setCodeModalOpen(false);
      showToast("已导入旗帜配置");
    } catch (err: any) {
      setImportError(`无法解析：${err?.message || "格式不正确"}`);
    }
  };

  const previewHex = curLayer ? colorMap[curLayer.color] : "#FED83D";
  const thumbBg = baseColor === (curLayer?.color || "") ? "#334155" : colorMap[baseColor];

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
          <a className="mc-btn" href={`./trims.html${qs}`}>盔甲纹饰 3D 试衣间</a>
          <a className="mc-btn active" href={`./banner.html${qs}`}>旗帜工坊</a>
          <a className="mc-btn" href={`./text.html${qs}`}>文本颜色代码</a>
          <a className="mc-btn" href={`./form.html${qs}`}>表单工坊</a>
        </div>
        <span className="mc-box-sub">42 种官方图案 · 无限叠加 · 支持导入到 3D 旗帜盾</span>
      </div>

      <div className="mc-banner-grid">
        {/* Left Sticky Preview & Layer Stack */}
        <div className="mc-sticky-col mc-box">
          <div className="mc-box-header">
            <h1 className="mc-box-title">实时旗帜预览</h1>
            <span className="mc-box-sub">共 {layers.length} 层</span>
          </div>

          <div className="mc-banner-stage">{overlays ? renderBannerEl(116) : "加载中..."}</div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 8 }}>
            <label className="mc-check-btn" style={{ padding: "4px 8px", fontSize: 11 }}>
              <input type="checkbox" checked={fabric} onChange={(e) => setFabric(e.target.checked)} /> 布纹阴影
            </label>
            <label className="mc-check-btn" style={{ padding: "4px 8px", fontSize: 11 }}>
              <input type="checkbox" checked={enchanted} onChange={(e) => setEnchanted(e.target.checked)} /> 附魔流光
            </label>
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 10 }}>
            <button type="button" className="mc-btn primary" onClick={exportPng}>导出 PNG</button>
            <button type="button" className="mc-btn" onClick={() => copyText(location.href, showToast)}>分享链接</button>
            <button type="button" className="mc-btn" onClick={() => copyText(cssSnippet, showToast)}>复制纯 CSS</button>
            <button type="button" className="mc-btn" onClick={() => { setImportError(""); setCodeModalOpen(true); }}>导入 / 导出</button>
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 5, marginBottom: 12 }}>
            <button
              type="button"
              className="mc-btn sm"
              onClick={() => {
                setBaseColor("white");
                setLayers([
                  { pattern: "rhombus", color: "cyan" },
                  { pattern: "stripe_bottom", color: "light_gray" },
                  { pattern: "stripe_center", color: "gray" },
                  { pattern: "border", color: "light_gray" },
                  { pattern: "stripe_middle", color: "black" },
                  { pattern: "half_horizontal", color: "light_gray" },
                  { pattern: "circle", color: "light_gray" },
                  { pattern: "border", color: "black" },
                ]);
                setSelectedIdx(0);
              }}
            >
              灾厄旗帜 (8层)
            </button>
            <button
              type="button"
              className="mc-btn sm"
              onClick={() => {
                setBaseColor("green");
                setLayers([
                  { pattern: "bricks", color: "lime" },
                  { pattern: "gradient", color: "black" },
                  { pattern: "creeper", color: "yellow" },
                  { pattern: "curly_border", color: "black" },
                ]);
                setSelectedIdx(2);
              }}
            >
              苦力怕王旗
            </button>
            <button
              type="button"
              className="mc-btn sm"
              onClick={() => {
                setBaseColor("red");
                setLayers([
                  { pattern: "gradient_up", color: "orange" },
                  { pattern: "mojang", color: "white" },
                  { pattern: "border", color: "red" },
                ]);
                setSelectedIdx(1);
              }}
            >
              Mojang 徽章
            </button>
          </div>

          <div className="mc-sec-title">
            <span>图层栈（可无限叠加）</span>
            <div style={{ display: "flex", gap: 5 }}>
              <button
                type="button"
                className="mc-btn sm primary"
                onClick={() => {
                  setLayers((prev) => {
                    const next = [...prev, { pattern: "stripe_middle", color: "white" }];
                    setSelectedIdx(next.length - 1);
                    return next;
                  });
                }}
              >
                + 添加图层
              </button>
              <button type="button" className="mc-btn sm danger" onClick={() => { setLayers([]); setSelectedIdx(0); }}>
                清空
              </button>
            </div>
          </div>

          <div className="mc-well">
            {layers.length === 0 ? (
              <div style={{ fontSize: 12, textAlign: "center", padding: 12 }}>暂无叠加图层，点击「+ 添加图层」或直接点右侧图案。</div>
            ) : (
              <div className="mc-layer-list">
                {layers.map((ly, i) => (
                  <div
                    key={i}
                    className={`mc-layer-item${i === safeIdx ? " active" : ""}`}
                    onClick={() => setSelectedIdx(i)}
                  >
                    <span style={{ minWidth: 22, fontWeight: 700 }}>#{i + 1}</span>
                    <span style={{ width: 14, height: 14, background: colorMap[ly.color], border: "1px solid #000", flexShrink: 0 }} />
                    <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {PAT_ZH[ly.pattern] || ly.pattern} · {COLOR_ZH[ly.color]}
                    </span>
                    <button
                      type="button"
                      className="mc-btn sm"
                      disabled={i === 0}
                      onClick={(e) => {
                        e.stopPropagation();
                        setLayers((prev) => {
                          const next = [...prev];
                          [next[i - 1], next[i]] = [next[i], next[i - 1]];
                          return next;
                        });
                        setSelectedIdx(i - 1);
                      }}
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      className="mc-btn sm"
                      disabled={i === layers.length - 1}
                      onClick={(e) => {
                        e.stopPropagation();
                        setLayers((prev) => {
                          const next = [...prev];
                          [next[i + 1], next[i]] = [next[i], next[i + 1]];
                          return next;
                        });
                        setSelectedIdx(i + 1);
                      }}
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      className="mc-btn sm"
                      onClick={(e) => {
                        e.stopPropagation();
                        setLayers((prev) => prev.filter((_, idx) => idx !== i));
                        setSelectedIdx((s) => Math.max(0, Math.min(s, layers.length - 2)));
                      }}
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Spacious Dyes & 42 Patterns Panel */}
        <div className="mc-box">
          <div className="mc-sec-title" style={{ marginTop: 0 }}>
            <span>1. 旗帜底色（当前：{COLOR_ZH[baseColor]}）</span>
          </div>
          <div className="mc-dye-row" style={{ marginBottom: 14 }}>
            {colorOrder.map((c) => (
              <button
                key={c}
                type="button"
                className={`mc-dye-swatch${c === baseColor ? " active" : ""}`}
                style={{ background: colorMap[c] }}
                title={`${COLOR_ZH[c]} (${colorMap[c]})`}
                onClick={() => setBaseColor(c)}
              />
            ))}
          </div>

          <div className="mc-sec-title">
            <span>
              2. 当前编辑图层颜色：
              {curLayer ? `第 #${safeIdx + 1} 层（${PAT_ZH[curLayer.pattern] || curLayer.pattern} · ${COLOR_ZH[curLayer.color]}）` : "暂无图层（点选自动添加）"}
            </span>
          </div>
          <div className="mc-dye-row" style={{ marginBottom: 14 }}>
            {colorOrder.map((c) => (
              <button
                key={c}
                type="button"
                className={`mc-dye-swatch${curLayer?.color === c ? " active" : ""}`}
                style={{ background: colorMap[c] }}
                title={`${COLOR_ZH[c]} (${colorMap[c]})`}
                onClick={() => {
                  setLayers((prev) => {
                    if (!prev[safeIdx]) {
                      setSelectedIdx(prev.length);
                      return [...prev, { pattern: "creeper", color: c }];
                    }
                    const next = [...prev];
                    next[safeIdx] = { ...next[safeIdx], color: c };
                    return next;
                  });
                }}
              />
            ))}
          </div>

          <div className="mc-sec-title"><span>3. 选择图案（全部 42 种官方图案，点击直接应用到当前层）</span></div>
          <div className="mc-pattern-grid">
            {patterns.map((p) => (
              <button
                key={p}
                type="button"
                className={`mc-pat-card${curLayer?.pattern === p ? " active" : ""}`}
                title={`${PAT_ZH[p] || p} (${p})`}
                onClick={() => {
                  setLayers((prev) => {
                    if (!prev[safeIdx]) {
                      setSelectedIdx(prev.length);
                      return [...prev, { pattern: p, color: "white" }];
                    }
                    const next = [...prev];
                    next[safeIdx] = { ...next[safeIdx], pattern: p };
                    return next;
                  });
                }}
              >
                <span
                  className="mc-banner"
                  style={{
                    ["--mc-banner-width" as any]: "24px",
                    ["--mc-banner-base" as any]: thumbBg,
                    ["--mc-banner-fabric" as any]: bannerDir ? `url('${bannerDir}/base.png')` : "none",
                  }}
                >
                  <i
                    style={{
                      ["--mc-layer-color" as any]: previewHex,
                      ["--mc-layer-mask" as any]: bannerDir ? `url('${bannerDir}/${p}.png')` : undefined,
                    }}
                  />
                </span>
                <span style={{ maxWidth: "100%", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {PAT_ZH[p] || p}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {codeModalOpen && (
        <div className="mc-modal-backdrop" onClick={(e) => e.target === e.currentTarget && setCodeModalOpen(false)}>
          <div className="mc-modal">
            <div className="mc-modal-head">
              <span>导入 / 导出旗帜代码与参数</span>
              <button type="button" className="mc-btn sm" onClick={() => setCodeModalOpen(false)}>×</button>
            </div>
            <div className="mc-modal-body">
              <div style={{ fontSize: 12, fontWeight: 700 }}>纯 CSS <code>.mc-banner</code> HTML（点击代码块直接复制）</div>
              <pre className="mc-code mc-copy" title="点击复制纯 CSS" onClick={() => copyText(cssSnippet, showToast)}>{cssSnippet}</pre>
              <div style={{ fontSize: 12, fontWeight: 700 }}>Base64URL (<code>?b=</code>，可直接粘贴到 3D 旗帜盾)</div>
              <pre className="mc-code mc-copy" title="点击复制 Base64URL" onClick={() => copyText(b64, showToast)}>{b64}</pre>
              <div style={{ fontSize: 12, fontWeight: 700 }}>Compact JSON</div>
              <pre className="mc-code mc-copy" title="点击复制 JSON" onClick={() => copyText(JSON.stringify(payload), showToast)}>{JSON.stringify(payload)}</pre>
              <div style={{ fontSize: 12, fontWeight: 700 }}>Java 版 1.20.5+ <code>/give</code> 命令（基岩版原生 <code>/give</code> 不支持旗帜图案 NBT）</div>
              <pre className="mc-code mc-copy" title="点击复制 Java /give" onClick={() => copyText(javaGive, showToast)}>{javaGive}</pre>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 14 }}>
                <button type="button" className="mc-btn primary" onClick={() => copyText(cssSnippet, showToast)}>复制纯 CSS</button>
                <button type="button" className="mc-btn" onClick={() => copyText(b64, showToast)}>复制 Base64</button>
                <button type="button" className="mc-btn" onClick={() => copyText(JSON.stringify(payload), showToast)}>复制 JSON</button>
                <button type="button" className="mc-btn" onClick={() => copyText(javaGive, showToast)}>复制 Java /give</button>
              </div>

              <div className="mc-well">
                <div style={{ fontSize: 12, fontWeight: 800, marginBottom: 6 }}>
                  导入旗帜（支持 Base64URL、Compact/完整 JSON 或含 <code>?b=</code> 的分享链接）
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
                  placeholder='例如粘贴 eyJiIjoxLCJsIjpbWzEzLDBdLFsyLDExXV19 或 {"b":1,"l":[[13,0],[2,11]]}'
                />
                {importError && (
                  <div style={{ color: "#7f1d1d", background: "#fecaca", border: "1px solid #7f1d1d", padding: "4px 8px", fontSize: 11, fontWeight: 700, marginTop: 6 }}>
                    {importError}
                  </div>
                )}
                <div style={{ display: "flex", gap: 6, marginTop: 8, flexWrap: "wrap" }}>
                  <button type="button" className="mc-btn primary sm" onClick={handleImportBanner}>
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
