import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  MC_FORMAT_COLORS,
  MC_FORMAT_STYLES,
  configureMcUi,
  formatMcText,
  parseMcFormat,
  startMcObfuscation,
  stripMcFormat,
} from "@shulker-studio/bedrock-ui";
import { ClassicShell } from "../components/ClassicShell";
import {
  buildPreservedQuery,
  copyText,
  fetchJsonStrict,
  getUrlParams,
  iconDirFor,
  loadWithFallback,
  resolveDataPaths,
  resolveUiBaseUrl,
} from "../lib/cdn";
import { useSiteSettings, useToast } from "../lib/useSite";

type ColorInfo = { name: string; zh: string; hex: string; bedrockOnly?: boolean };

const COLOR_INFO = MC_FORMAT_COLORS as Record<string, ColorInfo>;
const COLOR_CODES = Object.keys(MC_FORMAT_COLORS);
const STYLE_CODES = Object.keys(MC_FORMAT_STYLES) as Array<keyof typeof MC_FORMAT_STYLES>;

const SIGN_WOODS = [
  { id: "oak", label: "橡木", color: "#A3854F" },
  { id: "spruce", label: "云杉木", color: "#725531" },
  { id: "birch", label: "白桦木", color: "#BEAE76" },
  { id: "jungle", label: "丛林木", color: "#A77853" },
  { id: "acacia", label: "金合欢木", color: "#A55831" },
  { id: "dark_oak", label: "深色橡木", color: "#422A14" },
  { id: "crimson", label: "绯红木", color: "#673148" },
  { id: "warped", label: "诡异木", color: "#226D67" },
];

const PRESETS: Array<{ label: string; text: string }> = [
  { label: "服务器菜单", text: "§l§6传送菜单§r\n§7点击选择目的地" },
  { label: "全彩虹", text: "§4红§c红§6金§e黄§2绿§a绿§b天§3湖§1蓝§9蓝§d粉§5紫§f白§7灰§8灰§0黑" },
  { label: "材料色", text: "§h石英 §i铁 §j下界合金 §m红石 §n铜 §p金 §q绿宝石 §s钻石 §t青金石 §u紫水晶 §v树脂 §g硬币金" },
  { label: "格式叠加", text: "§l粗体 §o粗斜体 §c颜色不清除格式 §r重置后 §k乱码§r 正常" },
  { label: "危险按钮", text: "§l§c删除存档" },
  { label: "低对比度", text: "§f白字 §e黄字 §a亮绿 §2深绿 §0黑字 §1深蓝 §8深灰" },
];

/** Background / base text color of each preview surface (used by the contrast checker). */
const SURFACES: Array<{ id: string; label: string; bg: string; base: string }> = [
  { id: "chat", label: "聊天栏 / 动作栏（黑色半透明底）", bg: "#262626", base: "#FFFFFF" },
  { id: "btn", label: "表单按钮 · 默认", bg: "#C6C6C6", base: "#4D4D4D" },
  { id: "btn-hover", label: "表单按钮 · 悬停 / 按下", bg: "#218306", base: "#FFFFFF" },
  { id: "btn-locked", label: "表单按钮 · 禁用", bg: "#757575", base: "#4D4D4D" },
  { id: "tooltip", label: "物品提示框", bg: "#100010", base: "#FFFFFF" },
  { id: "book", label: "书页", bg: "#FDF8EC", base: "#2B2014" },
];

const BUTTON_STATES = [
  ["默认", ""],
  ["悬停", "is-hover"],
  ["按下", "is-pressed"],
  ["禁用", "is-locked"],
] as const;

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.replace("#", ""), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Converts literal `\n` (as typed in commands / JSON) into real line breaks for previews. */
function normalizeNewlines(s: string): string {
  return s.replace(/\\n/g, "\n");
}

function McFmt({ text, className = "", style }: { text: string; className?: string; style?: React.CSSProperties }) {
  return <span className={`mc-text ${className}`} style={style} dangerouslySetInnerHTML={{ __html: formatMcText(text) }} />;
}

export function TextPage() {
  const params = getUrlParams();
  const { settings, updateSettings } = useSiteSettings();
  const { toastMsg, showToast } = useToast();

  const [raw, setRaw] = useState(() => params.get("t") ?? PRESETS[0].text);
  const [wood, setWood] = useState("oak");
  const [glow, setGlow] = useState(false);
  const [anvilItalic, setAnvilItalic] = useState(false);
  const [hudAlpha, setHudAlpha] = useState(0.5);
  const [ready, setReady] = useState(false);
  const taRef = useRef<HTMLTextAreaElement | null>(null);

  const text = useMemo(() => normalizeNewlines(raw), [raw]);
  const firstLine = useMemo(() => text.split("\n")[0] ?? "", [text]);

  useEffect(() => {
    let cancelled = false;
    loadWithFallback({
      repo: settings.repo,
      ref: settings.ref,
      source: settings.source,
      customBase: settings.customBase,
      loader: async (base): Promise<any> => fetchJsonStrict(`${base}/meta.json`),
    })
      .then(({ base, source, result }) => {
        if (cancelled) return;
        const uiBase = resolveUiBaseUrl(settings.repo, source, settings.customBase);
        const paths = resolveDataPaths(result);
        configureMcUi({ baseUrl: base, uiBaseUrl: uiBase, size: "64", imageDirs: paths.icons });
        const ver = result?.bedrockVersion && result.bedrockVersion !== "local" ? `Bedrock ${result.bedrockVersion}` : settings.ref;
        updateSettings({ dataBase: base, uiBase, source, versionText: ver, dataPaths: paths });
        setReady(true);
      })
      .catch(console.error);
    return () => { cancelled = true; };
  }, [settings.repo, settings.ref, settings.source, settings.customBase]);

  useEffect(() => {
    startMcObfuscation();
  }, []);

  useEffect(() => {
    const u = new URL(location.href);
    u.searchParams.set("t", raw);
    history.replaceState(null, "", u.pathname + u.search);
  }, [raw]);

  const insertCode = (code: string) => {
    const ta = taRef.current;
    const ins = `§${code}`;
    if (!ta) {
      setRaw((r) => r + ins);
      return;
    }
    const start = ta.selectionStart ?? raw.length;
    const end = ta.selectionEnd ?? raw.length;
    setRaw(raw.slice(0, start) + ins + raw.slice(end));
    requestAnimationFrame(() => {
      ta.focus();
      ta.setSelectionRange(start + ins.length, start + ins.length);
    });
  };

  const woodInfo = SIGN_WOODS.find((w) => w.id === wood) || SIGN_WOODS[0];

  // Colors actually used in visible text (null = inherits each surface's base color)
  const usedColors = useMemo(() => {
    const set = new Set<string | null>();
    for (const r of parseMcFormat(text)) {
      if (r.text.trim()) set.add(r.color);
    }
    return [...set];
  }, [text]);

  const contrastIssues = useMemo(() => {
    const out: Array<{ surface: string; color: string; code: string; ratio: number }> = [];
    const surfaces = [
      ...SURFACES,
      { id: "sign", label: `告示牌（${woodInfo.label}）`, bg: woodInfo.color, base: glow ? "#F0EBCC" : "#000000" },
    ];
    for (const s of surfaces) {
      for (const c of usedColors) {
        const hex = c ?? s.base;
        const ratio = contrastRatio(hex, s.bg);
        if (ratio < 2.2) {
          const code = c ? COLOR_CODES.find((k) => COLOR_INFO[k].hex === c) : null;
          out.push({ surface: s.label, color: hex, code: code ? `§${code}` : "默认色", ratio });
        }
      }
    }
    return out.sort((a, b) => a.ratio - b.ratio);
  }, [usedColors, woodInfo, glow]);

  const jsonText = JSON.stringify(text);
  const commands = [
    { label: "聊天消息 /tellraw", code: `/tellraw @a {"rawtext":[{"text":${jsonText}}]}` },
    { label: "标题 /titleraw（取第一行）", code: `/titleraw @a title {"rawtext":[{"text":${JSON.stringify(firstLine)}}]}` },
    { label: "动作栏 /titleraw", code: `/titleraw @a actionbar {"rawtext":[{"text":${jsonText}}]}` },
    { label: "Script API 表单按钮", code: `new ActionFormData()\n  .title(${JSON.stringify(firstLine)})\n  .button(${jsonText});` },
    { label: "代码字符串（§ 转义为 \\u00a7）", code: jsonText.replace(/§/g, "\\u00a7") },
    { label: "纯文本（去除格式码）", code: stripMcFormat(text) },
  ];

  const qs = buildPreservedQuery({ t: null });
  const signTex = settings.uiBase ? `url('${settings.uiBase}/overlays/ui/sign_${wood}.png')` : "none";
  const iconUrl = settings.dataBase ? `${settings.dataBase}/${iconDirFor(settings.dataPaths, "64")}/ender_pearl.png` : "";
  const signLines = text.split("\n").slice(0, 4);
  const styleSample = (k: string) => (k === "r" ? "§c§l红粗§r普通" : `§${k}Aa 文字`);

  return (
    <ClassicShell
      activePillar="studio"
      settings={settings}
      onChangeSettings={(patch) => updateSettings(patch)}
      toastMsg={toastMsg}
    >
      <div className="mc-box mc-studio-subbar" style={{ padding: "10px 14px" }}>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <span style={{ fontWeight: 800, fontSize: 13 }}>工坊工具：</span>
          <a className="mc-btn" href={`./trims.html${qs}`}>盔甲纹饰 3D 试衣间</a>
          <a className="mc-btn" href={`./banner.html${qs}`}>旗帜工坊</a>
          <a className="mc-btn active" href={`./text.html${qs}`}>文本颜色代码</a>
          <a className="mc-btn" href={`./form.html${qs}`}>表单工坊</a>
        </div>
        <span className="mc-box-sub">基岩版 § 格式码 · {COLOR_CODES.length} 种颜色 · 多界面实时预览</span>
      </div>

      <div className="mc-text-grid">
        {/* Left: editor */}
        <div className="mc-sticky-col mc-box">
          <div className="mc-box-header">
            <h1 className="mc-box-title">编辑文本</h1>
            <span className="mc-box-sub">支持真实换行与 \n</span>
          </div>

          <textarea
            ref={taRef}
            className="mc-textarea"
            value={raw}
            onChange={(e) => setRaw(e.target.value)}
            spellCheck={false}
            placeholder="输入带 § 的文本，例如 §l§6传送菜单"
          />

          <div className="mc-sec-title"><span>颜色（点击插入到光标处）</span></div>
          <div className="mc-code-palette">
            {COLOR_CODES.map((k) => {
              const c = COLOR_INFO[k];
              const dark = luminance(c.hex) < 0.35;
              return (
                <button
                  key={k}
                  type="button"
                  className="mc-code-chip"
                  style={{ background: c.hex, color: dark ? "#FFFFFF" : "#000000" }}
                  title={`§${k} ${c.zh}（${c.name}）${c.hex}${c.bedrockOnly ? " · 基岩版独有" : ""}`}
                  onClick={() => insertCode(k)}
                >
                  {k}
                </button>
              );
            })}
          </div>

          <div className="mc-sec-title"><span>格式</span></div>
          <div className="mc-code-palette">
            {STYLE_CODES.map((k) => (
              <button
                key={k}
                type="button"
                className="mc-code-chip style"
                title={`§${k} ${MC_FORMAT_STYLES[k].zh}`}
                onClick={() => insertCode(k)}
                style={{ gridColumn: "span 2" }}
              >
                §{k} {MC_FORMAT_STYLES[k].zh}
              </button>
            ))}
          </div>

          <div className="mc-sec-title"><span>示例</span></div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
            {PRESETS.map((p) => (
              <button key={p.label} type="button" className="mc-btn sm" onClick={() => setRaw(p.text)}>{p.label}</button>
            ))}
          </div>

          <div className="mc-sec-title"><span>可读性检查</span></div>
          {contrastIssues.length === 0 ? (
            <div className="mc-contrast-item">所用颜色在各界面上都能看清。</div>
          ) : (
            <div className="mc-contrast-list">
              {contrastIssues.slice(0, 8).map((it, i) => (
                <div key={i} className={`mc-contrast-item ${it.ratio < 1.5 ? "bad" : "warn"}`}>
                  <span className="mc-swatch-dot" style={{ background: it.color }} />
                  <span><strong>{it.code}</strong> 在「{it.surface}」上{it.ratio < 1.5 ? "几乎看不见" : "较难辨认"}（对比度 {it.ratio.toFixed(2)}）</span>
                </div>
              ))}
              {contrastIssues.length > 8 && <div className="mc-box-sub">另有 {contrastIssues.length - 8} 项…</div>}
            </div>
          )}

          <div className="mc-sec-title">
            <span>复制</span>
            <button type="button" className="mc-btn sm" onClick={() => copyText(location.href, showToast)}>分享链接</button>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {commands.map((c) => (
              <div key={c.label}>
                <div className="mc-box-sub" style={{ marginBottom: 2 }}>{c.label}</div>
                <pre
                  className="mc-code mc-copy"
                  title="点击复制"
                  onClick={() => copyText(c.code, showToast)}
                  style={{ margin: 0, whiteSpace: "pre-wrap", wordBreak: "break-all" }}
                >
                  {c.code}
                </pre>
              </div>
            ))}
          </div>
        </div>

        {/* Right: previews */}
        <div style={{ display: "flex", flexDirection: "column", gap: 16, minWidth: 0 }}>
          <section className="mc-box">
            <div className="mc-box-header">
              <h2 className="mc-box-title">表单按钮（ActionFormData / NPC 对话）</h2>
              <span className="mc-box-sub">未指定颜色的文字：默认深灰 #4D4D4D，悬停 / 按下变白 #FFFFFF</span>
            </div>
            <div className="mc-text-stage form-bg">
              {(["", "dark"] as const).map((variant) => (
                <div key={variant || "light"} className="mc-btn-state-grid">
                  {BUTTON_STATES.map(([lbl, cls]) => (
                    <div key={lbl} className="mc-preview-cell">
                      <span className="mc-preview-label">{variant ? "深色" : "浅色"}按钮 · {lbl}</span>
                      <div className={`mc-form-btn is-static ${variant} ${cls}`}>
                        <McFmt text={text} />
                      </div>
                    </div>
                  ))}
                </div>
              ))}
              <div className="mc-preview-cell">
                <span className="mc-preview-label">完整表单（鼠标悬停按钮可看真实状态切换）</span>
                <div className="mc-form-panel">
                  <div className="mc-form-titlebar">
                    <McFmt text={firstLine} />
                    <span className="mc-form-close" aria-hidden="true" />
                  </div>
                  <div className="mc-form-body">
                    <div className="mc-form-content"><McFmt text="§7请选择一个选项：" /></div>
                    <div className="mc-form-row">
                      {iconUrl && <img className="mc-form-row-icon" src={iconUrl} alt="" />}
                      <div className="mc-form-btn">
                        <McFmt text={text} />
                      </div>
                    </div>
                    <div className="mc-form-btn"><McFmt text="普通按钮" /></div>
                    <div className="mc-form-btn"><McFmt text="§c关闭" /></div>
                  </div>
                </div>
              </div>
            </div>
          </section>

          <section className="mc-box">
            <div className="mc-box-header">
              <h2 className="mc-box-title">聊天栏 · 标题 · 动作栏 · 计分板</h2>
              <label className="mc-box-sub" style={{ display: "flex", alignItems: "center", gap: 6 }}>
                文字背景不透明度
                <input type="range" min={0} max={1} step={0.05} value={hudAlpha} onChange={(e) => setHudAlpha(Number(e.target.value))} />
                {Math.round(hudAlpha * 100)}%
              </label>
            </div>
            {(["world", "night"] as const).map((scene) => (
              <div
                key={scene}
                className={`mc-text-stage ${scene} mc-hud-text`}
                style={{ ["--mc-hud-bg-alpha" as any]: hudAlpha, marginBottom: 10, minHeight: 230 }}
              >
                <span className="mc-preview-label">{scene === "world" ? "白天场景" : "夜晚场景"}</span>
                <div className="mc-hud-top-row">
                  <div className="mc-hud-chat-col">
                    <span className="mc-chat-line"><McFmt text="<Steve> 大家好" className="mc-text-shadow" /></span>
                    <span className="mc-chat-line"><McFmt text={text} className="mc-text-shadow" /></span>
                  </div>
                  <div className="mc-scoreboard">
                    <div className="mc-scoreboard-title"><McFmt text={firstLine} className="mc-text-shadow" /></div>
                    {[["§e金币", "1280"], ["§a在线人数", "32"], ["§b§l服务器", "1"]].map(([n, v]) => (
                      <div key={n} className="mc-scoreboard-row">
                        <McFmt text={n} className="mc-text-shadow" />
                        <McFmt text={v} className="mc-text-shadow mc-scoreboard-score" />
                      </div>
                    ))}
                  </div>
                </div>
                <div style={{ marginTop: 14 }}>
                  <McFmt text={firstLine} className="mc-text-shadow mc-title-text" />
                  <McFmt text="§7副标题示例" className="mc-text-shadow mc-subtitle-text" />
                </div>
                <div style={{ textAlign: "center", marginTop: 12 }}>
                  <span className="mc-actionbar-text"><McFmt text={text} className="mc-text-shadow" /></span>
                </div>
              </div>
            ))}
          </section>

          <section className="mc-box">
            <div className="mc-box-header">
              <h2 className="mc-box-title">告示牌</h2>
              <span className="mc-box-sub">默认黑字、无阴影，最多 4 行</span>
            </div>
            <div className="mc-toolbar">
              {SIGN_WOODS.map((w) => (
                <button key={w.id} type="button" className={`mc-btn sm${wood === w.id ? " active" : ""}`} onClick={() => setWood(w.id)}>
                  {w.label}
                </button>
              ))}
              <label className="mc-check-btn" style={{ padding: "4px 8px", fontSize: 11 }}>
                <input type="checkbox" checked={glow} onChange={(e) => setGlow(e.target.checked)} /> 荧光墨囊（近似效果）
              </label>
            </div>
            <div className="mc-well-dark" style={{ display: "flex", justifyContent: "center", padding: 20 }}>
              <div
                className={`mc-sign${glow ? " glow" : ""}`}
                style={{ ["--mc-sign-wood" as any]: woodInfo.color, ["--mc-sign-texture" as any]: signTex }}
              >
                {signLines.map((ln, i) => <McFmt key={i} text={ln || " "} />)}
              </div>
            </div>
          </section>

          <section className="mc-box">
            <div className="mc-box-header">
              <h2 className="mc-box-title">物品提示框 · 书</h2>
              <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                <label className="mc-check-btn" style={{ padding: "3px 8px", fontSize: 11 }}>
                  <input type="checkbox" checked={anvilItalic} onChange={(e) => setAnvilItalic(e.target.checked)} /> 铁砧重命名（默认斜体，可用 §r 取消）
                </label>
                <span className="mc-box-sub">提示框白字带阴影；书页深棕字、无阴影</span>
              </div>
            </div>
            <div className="mc-well-dark" style={{ display: "flex", flexWrap: "wrap", gap: 18, alignItems: "flex-start" }}>
              {ready ? (
                <>
                  <mc-tooltip
                    key={`tip-${anvilItalic ? "o" : "n"}-${text}`}
                    title={(anvilItalic ? `§o${firstLine}` : firstLine) || " "}
                    lines={JSON.stringify(text.split("\n").slice(1).filter(Boolean).concat(["§9+7 攻击伤害"]))}
                    muted="minecraft:diamond_sword"
                  />
                  <div style={{ maxWidth: "100%", overflowX: "auto", WebkitOverflowScrolling: "touch", paddingBottom: 4 }}>
                    <mc-book key={`book-${text}`} mode="read" pages={JSON.stringify([text, "§8第二页"])} />
                  </div>
                </>
              ) : (
                <div style={{ padding: 24 }}>正在加载组件素材...</div>
              )}
            </div>
          </section>

          <section className="mc-box">
            <div className="mc-box-header">
              <h2 className="mc-box-title">基岩版格式码对照表</h2>
              <span className="mc-box-sub">点击行插入 · 颜色码不会清除粗体/斜体，只有 §r 会 · 基岩版没有删除线和下划线</span>
            </div>
            <div style={{ overflowX: "auto" }}>
              <table className="mc-color-table">
                <thead>
                  <tr>
                    <th>代码</th><th>名称</th><th>色值</th><th>深色底</th><th>浅色按钮</th><th>书页</th><th>备注</th>
                  </tr>
                </thead>
                <tbody>
                  {COLOR_CODES.map((k) => {
                    const c = COLOR_INFO[k];
                    return (
                      <tr key={k} onClick={() => insertCode(k)} title={`§${k} ${c.zh} (${c.name})`}>
                        <td><code>§{k}</code></td>
                        <td>{c.zh}</td>
                        <td>
                          <span className="mc-swatch-dot" style={{ background: c.hex, display: "inline-block", verticalAlign: "middle", marginRight: 4 }} />
                          {c.hex}
                        </td>
                        <td style={{ background: "#262626" }}><McFmt text={`§${k}Aa 文字`} className="mc-text-shadow" /></td>
                        <td style={{ background: "#C6C6C6" }}><McFmt text={`§${k}Aa 文字`} /></td>
                        <td style={{ background: "#FDF8EC" }}><McFmt text={`§${k}Aa 文字`} /></td>
                        <td>{c.bedrockOnly ? "基岩版独有" : ""}</td>
                      </tr>
                    );
                  })}
                  {STYLE_CODES.map((k) => (
                    <tr key={k} onClick={() => insertCode(k)} title={`§${k} ${MC_FORMAT_STYLES[k].zh} (${MC_FORMAT_STYLES[k].name})`}>
                      <td><code>§{k}</code></td>
                      <td>{MC_FORMAT_STYLES[k].zh}</td>
                      <td>—</td>
                      <td style={{ background: "#262626" }}><McFmt text={styleSample(k)} className="mc-text-shadow" style={{ color: "#FFFFFF" }} /></td>
                      <td style={{ background: "#C6C6C6" }}><McFmt text={styleSample(k)} style={{ color: "#4D4D4D" }} /></td>
                      <td style={{ background: "#FDF8EC" }}><McFmt text={styleSample(k)} style={{ color: "#2B2014" }} /></td>
                      <td>
                        {k === "r"
                          ? "清除颜色与全部格式"
                          : k === "k"
                            ? "按原版 default8.png 同像素宽度随机替换（不会生成随机汉字）"
                            : ""}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </div>
    </ClassicShell>
  );
}
