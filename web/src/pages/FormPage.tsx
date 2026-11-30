import React, { useEffect, useMemo, useState } from "react";
import {
  configureMcUi,
  formatMcText,
  startMcObfuscation,
  stripMcFormat,
} from "@shulker-studio/bedrock-ui";
import { ClassicShell } from "../components/ClassicShell";
import {
  type CdnSourceKey,
  type DataPaths,
  buildPreservedQuery,
  buildPublicIconUrl,
  buildResourceTextureUrls,
  copyText,
  dataPathUrl,
  fetchJsonOptional,
  fetchJsonStrict,
  getResourceTexturePaths,
  iconDirFor,
  loadWithFallback,
  resolveDataPaths,
  resolveUiBaseUrl,
} from "../lib/cdn";
import {
  type ActionButtonItem,
  FORM_PRESETS,
  type FormKind,
  type FormStudioState,
  type ModalFieldItem,
  type ModalFieldKind,
  QUICK_ICONS,
  QUICK_ICON_BY_PATH,
  generateLseCode,
  generateRawFormJson,
  generateScriptApiCode,
  normalizeLines,
  uid,
} from "../lib/formCodegen";
import { useSiteSettings, useToast } from "../lib/useSite";

type CodeTab = "script-js" | "script-ts" | "lse" | "json";

const QUICK_COLORS = [
  { code: "0", hex: "#000000" }, { code: "4", hex: "#AA0000" }, { code: "c", hex: "#FF5555" },
  { code: "6", hex: "#FFAA00" }, { code: "e", hex: "#FFFF55" }, { code: "2", hex: "#00AA00" },
  { code: "a", hex: "#55FF55" }, { code: "b", hex: "#55FFFF" }, { code: "3", hex: "#00AAAA" },
  { code: "9", hex: "#5555FF" }, { code: "d", hex: "#FF55FF" }, { code: "f", hex: "#FFFFFF" },
  { code: "7", hex: "#AAAAAA" }, { code: "8", hex: "#555555" }, { code: "g", hex: "#DDD605" },
  { code: "l", hex: "#C6C6C6", label: "§l" }, { code: "o", hex: "#C6C6C6", label: "§o" }, { code: "r", hex: "#C6C6C6", label: "§r" },
];

const MODAL_FIELD_LABELS: Record<ModalFieldKind, string> = {
  label: "文本标签",
  header: "分区标题",
  divider: "分割线",
  input: "输入框",
  toggle: "开关",
  dropdown: "下拉选择",
  slider: "数值滑块",
  step_slider: "步骤滑块",
};

function McFmt({ text, className = "" }: { text: string; className?: string }) {
  return <span className={`mc-text ${className}`} dangerouslySetInnerHTML={{ __html: formatMcText(normalizeLines(text)) }} />;
}

function FormTextureImg({
  iconPath,
  dataBase,
  dataPaths,
  source,
  className = "",
  style,
  alt = "",
  showPlaceholder = false,
}: {
  iconPath: string;
  dataBase: string;
  /** 当前数据分支路径真相源（缺省时按旧扁平布局回退） */
  dataPaths?: DataPaths | null;
  source: CdnSourceKey;
  className?: string;
  style?: React.CSSProperties;
  alt?: string;
  showPlaceholder?: boolean;
}) {
  const trimmed = iconPath.trim();
  const isUrl = /^https?:\/\//i.test(trimmed);

  const { primary, fallback } = useMemo<{ primary: string; fallback: string }>(() => {
    if (!trimmed) return { primary: "", fallback: "" };
    if (isUrl) {
      // 指向 bedrock-data 自身渲染图（icons/<size>/... 或旧 images_<size>/...）时，优先用当前数据根做即时预览
      const ownMatch = /\/(?:icons\/(?:48|64|128|256)|images_(?:48|64|128|256))\/((?:(?:block|entity)\/)?[^/?#]+\.png)$/i.exec(trimmed);
      if (ownMatch && dataBase) {
        return { primary: `${dataBase.replace(/\/+$/, "")}/${iconDirFor(dataPaths, "128")}/${ownMatch[1]}`, fallback: trimmed };
      }
      return { primary: trimmed, fallback: "" };
    }
    return buildResourceTextureUrls(trimmed, dataBase, source);
  }, [trimmed, isUrl, dataBase, dataPaths, source]);

  const [stage, setStage] = useState<0 | 1 | 2>(0);
  useEffect(() => {
    setStage(0);
  }, [primary, fallback]);

  const activeSrc = stage === 0 ? primary : stage === 1 ? fallback : "";

  if (!activeSrc) {
    if (!showPlaceholder) return null;
    return (
      <div
        className={className}
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#1f2021",
          border: "1px dashed #6a6c70",
          color: "#aaa",
          fontSize: 10,
          ...style,
        }}
        title={trimmed}
      >
        IMG
      </div>
    );
  }

  return (
    <img
      className={className}
      src={activeSrc}
      alt={alt}
      style={{ imageRendering: isUrl ? "auto" : "pixelated", ...style }}
      onError={() => {
        if (stage === 0 && fallback) setStage(1);
        else setStage(2);
      }}
    />
  );
}

function clonePreset(preset: FormStudioState): FormStudioState {
  return JSON.parse(JSON.stringify(preset));
}

function moveItem<T>(arr: T[], idx: number, dir: -1 | 1): T[] {
  const next = idx + dir;
  if (next < 0 || next >= arr.length) return arr;
  const copy = [...arr];
  const [it] = copy.splice(idx, 1);
  copy.splice(next, 0, it);
  return copy;
}

export function FormPage() {
  const { settings, updateSettings } = useSiteSettings();
  const dataPaths = settings.dataPaths;
  const { toastMsg, showToast } = useToast();

  const [form, setForm] = useState<FormStudioState>(() => clonePreset(FORM_PRESETS[0].state));
  const [codeTab, setCodeTab] = useState<CodeTab>("script-js");
  const [openIconPickerId, setOpenIconPickerId] = useState<string | null>(null);
  const [iconPickerMode, setIconPickerMode] = useState<"pack" | "url">("pack");
  const [iconQuery, setIconQuery] = useState("");
  const [openDropdownId, setOpenDropdownId] = useState<string | null>(null);
  const [resolveMap, setResolveMap] = useState<any>(null);
  const [catalogNames, setCatalogNames] = useState<Record<string, string>>({});

  // Live interactive values for ModalForm preview
  const [liveValues, setLiveValues] = useState<Record<string, any>>({});
  const [simResult, setSimResult] = useState<{ scriptApi: string; lse: string } | null>(null);

  useEffect(() => {
    startMcObfuscation();
  }, []);

  useEffect(() => {
    let cancelled = false;
    loadWithFallback({
      repo: settings.repo,
      ref: settings.ref,
      source: settings.source,
      customBase: settings.customBase,
      loader: async (base): Promise<any> => {
        const metaDoc = await fetchJsonStrict<any>(`${base}/meta.json`);
        const paths = resolveDataPaths(metaDoc);
        const [rmap, locDoc] = await Promise.all([
          fetchJsonOptional(dataPathUrl(base, paths.resolveMap)),
          fetchJsonOptional(dataPathUrl(base, paths.locales[settings.locale])),
        ]);
        return { metaDoc, paths, rmap, locDoc };
      },
    })
      .then(({ base, source, result }) => {
        if (cancelled) return;
        const uiBase = resolveUiBaseUrl(settings.repo, source, settings.customBase);
        configureMcUi({ baseUrl: base, uiBaseUrl: uiBase, size: "64", imageDirs: result?.paths?.icons });
        setResolveMap(result?.rmap || null);
        const names: Record<string, string> = {};
        for (const cat of ["item", "block"]) {
          for (const e of result?.locDoc?.[cat] || []) {
            if (e?.namespace && e?.name && !names[e.namespace]) names[e.namespace] = e.name;
          }
        }
        setCatalogNames(names);
        const ver = result?.metaDoc?.bedrockVersion && result.metaDoc.bedrockVersion !== "local"
          ? `Bedrock ${result.metaDoc.bedrockVersion}`
          : settings.ref;
        updateSettings({ dataBase: base, uiBase, source, versionText: ver, dataPaths: result?.paths ?? null });
      })
      .catch(console.error);
    return () => { cancelled = true; };
  }, [settings.repo, settings.ref, settings.source, settings.customBase, settings.locale]);

  // Index both official resource-pack textures (pack mode) and all rendered bedrock-data icons (url mode)
  const textureIndex = useMemo(() => {
    const pathToNs = new Map<string, string>();
    const packEntries: Array<{ ns: string; name: string; primaryPath: string; allPaths: string[] }> = [];
    const urlEntries: Array<{ ns: string; name: string }> = [];
    const textures = resolveMap?.textures as Record<string, string | Record<string, string>> | undefined;
    const iconList: string[] = Array.isArray(resolveMap?.icons) ? resolveMap.icons : [];
    const iconSet = new Set<string>(iconList);
    if (textures) {
      for (const ns of Object.keys(textures)) {
        const faces = getResourceTexturePaths(resolveMap, ns);
        if (!faces.length) continue;
        const allPaths = faces.map((f) => f.path);
        for (const p of allPaths) {
          if (!pathToNs.has(p)) pathToNs.set(p, ns);
        }
        packEntries.push({
          ns,
          name: catalogNames[ns] || ns,
          primaryPath: faces[0].path,
          allPaths,
        });
      }
    }
    for (const ns of iconList) {
      if (!iconSet.has(ns)) continue;
      urlEntries.push({
        ns,
        name: catalogNames[ns] || ns,
      });
    }
    return { pathToNs, packEntries, urlEntries };
  }, [resolveMap, catalogNames]);

  const pickerMatches = useMemo(() => {
    const q = iconQuery.trim().toLowerCase();
    if (!q) return QUICK_ICONS.map((ic) => ({ ns: ic.ns, label: ic.label, path: ic.path }));
    const hits: Array<{ ns: string; label: string; path: string }> = [];
    if (iconPickerMode === "url") {
      for (const entry of textureIndex.urlEntries) {
        if (entry.ns.includes(q) || entry.name.toLowerCase().includes(q)) {
          hits.push({ ns: entry.ns, label: entry.name, path: "" });
          if (hits.length >= 36) break;
        }
      }
      return hits;
    }
    for (const entry of textureIndex.packEntries) {
      if (
        entry.ns.includes(q) ||
        entry.name.toLowerCase().includes(q) ||
        entry.allPaths.some((p) => p.toLowerCase().includes(q))
      ) {
        hits.push({ ns: entry.ns, label: entry.name, path: entry.primaryPath });
        if (hits.length >= 36) break;
      }
    }
    return hits;
  }, [iconQuery, iconPickerMode, textureIndex]);

  // Reset live modal values when field defaults change
  const getLiveVal = (f: ModalFieldItem) => {
    if (f.id in liveValues) return liveValues[f.id];
    if (f.kind === "input") return f.defaultText ?? "";
    if (f.kind === "toggle") return Boolean(f.defaultBool);
    if (f.kind === "dropdown" || f.kind === "step_slider") return f.defaultIndex ?? 0;
    if (f.kind === "slider") return f.defaultNum ?? f.min ?? 0;
    return undefined;
  };

  const setLiveVal = (id: string, val: any) => {
    setLiveValues((prev) => ({ ...prev, [id]: val }));
  };

  const switchKind = (kind: FormKind) => {
    setSimResult(null);
    setOpenDropdownId(null);
    setForm((prev) => {
      if (kind === "action" && prev.actionItems.length === 0) {
        return { ...prev, kind, actionItems: clonePreset(FORM_PRESETS[0].state).actionItems, body: prev.body || FORM_PRESETS[0].state.body };
      }
      if (kind === "modal" && prev.modalFields.length === 0) {
        return { ...prev, kind, modalFields: clonePreset(FORM_PRESETS[1].state).modalFields, submitText: prev.submitText || "保存设置" };
      }
      if (kind === "message" && !prev.body.trim()) {
        return { ...prev, kind, body: FORM_PRESETS[2].state.body, button1: prev.button1 || "§c确认", button2: prev.button2 || "§8取消" };
      }
      return { ...prev, kind };
    });
  };

  const applyPreset = (preset: FormStudioState) => {
    setForm(clonePreset(preset));
    setLiveValues({});
    setSimResult(null);
    setOpenIconPickerId(null);
    setOpenDropdownId(null);
  };

  // Action items helpers
  const addActionItem = (kind: ActionButtonItem["kind"]) => {
    const item: ActionButtonItem =
      kind === "button"
        ? { id: uid(), kind: "button", text: "§f新按钮", iconPath: "", previewNs: "" }
        : kind === "header"
          ? { id: uid(), kind: "header", text: "§l§e分组标题", iconPath: "", previewNs: "" }
          : kind === "label"
            ? { id: uid(), kind: "label", text: "§7说明文字", iconPath: "", previewNs: "" }
            : { id: uid(), kind: "divider", text: "", iconPath: "", previewNs: "" };
    setForm((p) => ({ ...p, actionItems: [...p.actionItems, item] }));
  };

  const patchActionItem = (id: string, patch: Partial<ActionButtonItem>) => {
    setForm((p) => ({
      ...p,
      actionItems: p.actionItems.map((it) => (it.id === id ? { ...it, ...patch } : it)),
    }));
  };

  // Modal fields helpers
  const addModalField = (kind: ModalFieldKind) => {
    const base: ModalFieldItem = { id: uid(), kind, label: MODAL_FIELD_LABELS[kind] };
    if (kind === "label") base.label = "§7说明文字";
    else if (kind === "header") base.label = "§l§e分区标题";
    else if (kind === "divider") base.label = "";
    else if (kind === "input") {
      base.label = "输入框";
      base.placeholder = "请输入内容...";
      base.defaultText = "";
    } else if (kind === "toggle") {
      base.label = "启用选项";
      base.defaultBool = false;
    } else if (kind === "dropdown") {
      base.label = "选择项目";
      base.options = ["选项 A", "选项 B", "选项 C"];
      base.defaultIndex = 0;
    } else if (kind === "slider") {
      base.label = "数值滑块";
      base.min = 0;
      base.max = 100;
      base.step = 1;
      base.defaultNum = 50;
    } else if (kind === "step_slider") {
      base.label = "步骤滑块";
      base.options = ["低", "中", "高"];
      base.defaultIndex = 1;
    }
    setForm((p) => ({ ...p, modalFields: [...p.modalFields, base] }));
  };

  const patchModalField = (id: string, patch: Partial<ModalFieldItem>) => {
    setForm((p) => ({
      ...p,
      modalFields: p.modalFields.map((it) => (it.id === id ? { ...it, ...patch } : it)),
    }));
  };

  const simulateCancel = () => {
    setSimResult({
      scriptApi: `{ canceled: true, cancelationReason: "UserClosed" }`,
      lse: form.kind === "action" ? `id = null` : form.kind === "message" ? `res = null` : `data = null`,
    });
  };

  const simulateActionClick = (btnIndex: number, text: string) => {
    const clean = stripMcFormat(normalizeLines(text)).replace(/\s+/g, " ");
    setSimResult({
      scriptApi: `{ canceled: false, selection: ${btnIndex} } // ${clean}`,
      lse: `id = ${btnIndex} // ${clean}`,
    });
  };

  const simulateMessageClick = (idx: 0 | 1) => {
    setSimResult({
      scriptApi: `{ canceled: false, selection: ${idx} } // ${idx === 0 ? "button1" : "button2"}`,
      lse: `res = ${idx === 0 ? "true" : "false"} // ${idx === 0 ? "确认按钮" : "取消按钮"}`,
    });
  };

  const simulateModalSubmit = () => {
    const scriptVals = form.modalFields.map((f) =>
      f.kind === "label" || f.kind === "header" || f.kind === "divider" ? undefined : getLiveVal(f)
    );
    const lseVals = form.modalFields.map((f) =>
      f.kind === "label" || f.kind === "header" || f.kind === "divider" ? null : getLiveVal(f)
    );
    setSimResult({
      scriptApi: `{ canceled: false, formValues: [${scriptVals.map((v) => (v === undefined ? "undefined" : JSON.stringify(v))).join(", ")}] }`,
      lse: `data = ${JSON.stringify(lseVals)}`,
    });
  };

  const generatedCode = useMemo(() => {
    if (codeTab === "script-js") return generateScriptApiCode(form, false);
    if (codeTab === "script-ts") return generateScriptApiCode(form, true);
    if (codeTab === "lse") return generateLseCode(form);
    return generateRawFormJson(form);
  }, [form, codeTab]);

  const qs = buildPreservedQuery();

  // Compute action button index map (non-button elements do not increment selection id)
  let actionBtnCounter = 0;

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
          <a className="mc-btn" href={`./text.html${qs}`}>文本颜色代码</a>
          <a className="mc-btn active" href={`./form.html${qs}`}>表单工坊</a>
        </div>
        <span className="mc-box-sub">基岩版 3 类原版表单实时预览 · 同步生成 Script API (@minecraft/server-ui) 与 LSE 代码</span>
      </div>

      <div className="mc-form-studio-grid">
        {/* Left: Form Builder Editor */}
        <div className="mc-box" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div className="mc-box-header" style={{ marginBottom: 0 }}>
            <h1 className="mc-box-title">表单编辑器</h1>
            <span className="mc-box-sub">支持 § 颜色码与 \n 换行</span>
          </div>

          {/* Form kind selector */}
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {([
              ["action", "按钮表单"],
              ["message", "确认弹窗"],
              ["modal", "自定义表单"],
            ] as const).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                className={`mc-btn sm${form.kind === k ? " active" : ""}`}
                onClick={() => switchKind(k)}
              >
                {lbl}
              </button>
            ))}
          </div>

          {/* Presets */}
          <div style={{ display: "flex", gap: 5, flexWrap: "wrap", alignItems: "center" }}>
            <span className="mc-box-sub" style={{ fontWeight: 700 }}>模板：</span>
            {FORM_PRESETS.map((p) => (
              <button key={p.label} type="button" className="mc-btn sm" onClick={() => applyPreset(p.state)}>
                {p.label}
              </button>
            ))}
          </div>

          {/* Quick § color copy bar */}
          <div>
            <div className="mc-box-sub" style={{ marginBottom: 4 }}>快捷复制 § 代码（点选后粘贴到下方文本）：</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 3 }}>
              {QUICK_COLORS.map((c) => (
                <button
                  key={c.code}
                  type="button"
                  className="mc-code-chip"
                  style={{
                    width: 26,
                    height: 22,
                    fontSize: 11,
                    background: c.hex,
                    color: ["0", "4", "2", "3", "9", "8"].includes(c.code) ? "#FFFFFF" : "#000000",
                  }}
                  title={`点击复制 §${c.code}`}
                  onClick={() => copyText(`§${c.code}`, showToast)}
                >
                  {c.label || c.code}
                </button>
              ))}
            </div>
          </div>

          {/* Title */}
          <div>
            <div className="mc-sec-title" style={{ marginTop: 4 }}><span>表单标题（title）</span></div>
            <input
              type="text"
              className="mc-input"
              style={{ width: "100%", boxSizing: "border-box" }}
              value={form.title}
              onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
              placeholder="输入表单标题..."
            />
          </div>

          {/* Body for Action / Message */}
          {(form.kind === "action" || form.kind === "message") && (
            <div>
              <div className="mc-sec-title" style={{ marginTop: 2 }}><span>正文内容（body / content）</span></div>
              <textarea
                className="mc-textarea"
                style={{ minHeight: 68 }}
                value={form.body}
                onChange={(e) => setForm((p) => ({ ...p, body: e.target.value }))}
                placeholder="输入正文说明，支持 § 代码和换行..."
              />
            </div>
          )}

          {/* MessageForm two buttons */}
          {form.kind === "message" && (
            <div className="mc-form-field-row">
              <div>
                <div className="mc-sec-title" style={{ marginTop: 2 }}><span>上方按钮 1（确认 / true）</span></div>
                <input
                  type="text"
                  className="mc-input"
                  style={{ width: "100%", boxSizing: "border-box" }}
                  value={form.button1}
                  onChange={(e) => setForm((p) => ({ ...p, button1: e.target.value }))}
                />
              </div>
              <div>
                <div className="mc-sec-title" style={{ marginTop: 2 }}><span>下方按钮 2（取消 / false）</span></div>
                <input
                  type="text"
                  className="mc-input"
                  style={{ width: "100%", boxSizing: "border-box" }}
                  value={form.button2}
                  onChange={(e) => setForm((p) => ({ ...p, button2: e.target.value }))}
                />
              </div>
            </div>
          )}

          {/* ActionForm items editor */}
          {form.kind === "action" && (
            <div>
              <div className="mc-sec-title" style={{ marginTop: 2 }}>
                <span>按钮与布局元素（{form.actionItems.length}）</span>
                <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                  <button type="button" className="mc-btn sm primary" onClick={() => addActionItem("button")}>+ 按钮</button>
                  <button type="button" className="mc-btn sm" onClick={() => addActionItem("header")}>+ 标题</button>
                  <button type="button" className="mc-btn sm" onClick={() => addActionItem("label")}>+ 文本</button>
                  <button type="button" className="mc-btn sm" onClick={() => addActionItem("divider")}>+ 分割线</button>
                </div>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: 8, maxHeight: 460, overflowY: "auto", paddingRight: 2 }}>
                {form.actionItems.map((item, idx) => (
                  <div key={item.id} className="mc-form-item-card">
                    <div className="mc-form-item-head">
                      <span>
                        #{idx + 1}{" "}
                        {item.kind === "button" ? "按钮" : item.kind === "header" ? "分区标题" : item.kind === "label" ? "文本标签" : "分割线"}
                      </span>
                      <div style={{ display: "flex", gap: 4 }}>
                        <button type="button" className="mc-btn sm" disabled={idx === 0} onClick={() => setForm((p) => ({ ...p, actionItems: moveItem(p.actionItems, idx, -1) }))}>↑</button>
                        <button type="button" className="mc-btn sm" disabled={idx === form.actionItems.length - 1} onClick={() => setForm((p) => ({ ...p, actionItems: moveItem(p.actionItems, idx, 1) }))}>↓</button>
                        <button type="button" className="mc-btn sm" onClick={() => setForm((p) => ({ ...p, actionItems: p.actionItems.filter((x) => x.id !== item.id) }))}>删</button>
                      </div>
                    </div>

                    {item.kind !== "divider" && (
                      <input
                        type="text"
                        className="mc-input"
                        style={{ width: "100%", height: 32, fontSize: 12, boxSizing: "border-box" }}
                        value={item.text}
                        onChange={(e) => patchActionItem(item.id, { text: e.target.value })}
                        placeholder="文字（可用 \n 换行）"
                      />
                    )}

                    {item.kind === "button" && (
                      <>
                        <div style={{ display: "flex", gap: 5, alignItems: "center" }}>
                          <input
                            type="text"
                            className="mc-input"
                            style={{ flex: 1, height: 30, fontSize: 11, boxSizing: "border-box" }}
                            value={item.iconPath}
                            onChange={(e) => {
                              const v = e.target.value;
                              const isUrl = /^https?:\/\//i.test(v.trim());
                              patchActionItem(item.id, {
                                iconPath: v,
                                previewNs: isUrl ? "" : QUICK_ICON_BY_PATH.get(v)?.ns || textureIndex.pathToNs.get(v) || "",
                              });
                            }}
                            placeholder="材质包路径（textures/...）或网络路径（https://...）"
                          />
                          <button
                            type="button"
                            className={`mc-btn sm${openIconPickerId === item.id ? " active" : ""}`}
                            onClick={() => {
                              const opening = openIconPickerId !== item.id;
                              setIconQuery("");
                              if (opening) {
                                setIconPickerMode(/^https?:\/\//i.test(item.iconPath.trim()) ? "url" : "pack");
                              }
                              setOpenIconPickerId(opening ? item.id : null);
                            }}
                          >
                            选图标
                          </button>
                          {item.iconPath && (
                            <button
                              type="button"
                              className="mc-btn sm"
                              onClick={() => patchActionItem(item.id, { iconPath: "", previewNs: "" })}
                            >
                              无
                            </button>
                          )}
                        </div>

                        {!/^https?:\/\//i.test(item.iconPath.trim()) && (() => {
                          const faceNs = item.previewNs || textureIndex.pathToNs.get(item.iconPath.trim()) || "";
                          const faces = faceNs ? getResourceTexturePaths(resolveMap, faceNs) : [];
                          if (faces.length <= 1) return null;
                          return (
                            <div style={{ display: "flex", flexWrap: "wrap", gap: 4, alignItems: "center" }}>
                              <span style={{ fontSize: 10, color: "#444", fontWeight: 700 }}>贴图面：</span>
                              {faces.map((fc) => (
                                <button
                                  key={fc.key}
                                  type="button"
                                  className={`mc-btn sm${item.iconPath === fc.path ? " active" : ""}`}
                                  style={{ height: 24, padding: "0 6px", fontSize: 10, gap: 4 }}
                                  title={fc.path}
                                  onClick={() => patchActionItem(item.id, { iconPath: fc.path, previewNs: faceNs })}
                                >
                                  <FormTextureImg
                                    iconPath={fc.path}
                                    dataBase={settings.dataBase}
                                    dataPaths={dataPaths}
                                    source={settings.source}
                                    style={{ width: 14, height: 14, objectFit: "contain" }}
                                  />
                                  {fc.label}
                                </button>
                              ))}
                            </div>
                          );
                        })()}

                        {openIconPickerId === item.id && (
                          <div style={{ marginTop: 4 }}>
                            <div style={{ display: "flex", gap: 4, alignItems: "center", marginBottom: 4, flexWrap: "wrap" }}>
                              <button
                                type="button"
                                className={`mc-btn sm${iconPickerMode === "pack" ? " active" : ""}`}
                                style={{ height: 24, padding: "0 8px", fontSize: 11 }}
                                onClick={() => setIconPickerMode("pack")}
                              >
                                材质包路径（真实贴图）
                              </button>
                              <button
                                type="button"
                                className={`mc-btn sm${iconPickerMode === "url" ? " active" : ""}`}
                                style={{ height: 24, padding: "0 8px", fontSize: 11 }}
                                onClick={() => setIconPickerMode("url")}
                              >
                                网络路径（3D 渲染图标）
                              </button>
                            </div>
                            <input
                              type="search"
                              className="mc-input"
                              style={{ width: "100%", height: 28, fontSize: 11, boxSizing: "border-box" }}
                              value={iconQuery}
                              onChange={(e) => setIconQuery(e.target.value)}
                              placeholder={
                                iconPickerMode === "pack"
                                  ? "搜索原版材质包贴图（中文名、ID 或路径，如 工作台 / furnace）..."
                                  : "搜索渲染图标生成网络直链（支持 3D 方块、头颅、旗帜、药水等）..."
                              }
                            />
                            <div className="mc-icon-picker-grid">
                              {pickerMatches.map((ic) => {
                                const urlForItem = buildPublicIconUrl({ ...settings, meta: { paths: dataPaths } }, ic.ns, "128");
                                const isActive =
                                  iconPickerMode === "url"
                                    ? item.iconPath.trim() === urlForItem
                                    : item.iconPath.trim() === ic.path;
                                return (
                                  <button
                                    key={`${iconPickerMode}-${ic.ns}-${ic.path}`}
                                    type="button"
                                    className={`mc-icon-pick${isActive ? " active" : ""}`}
                                    title={iconPickerMode === "url" ? `${ic.label} (${urlForItem})` : `${ic.label} (${ic.path})`}
                                    onClick={() => {
                                      if (iconPickerMode === "url") {
                                        patchActionItem(item.id, { iconPath: urlForItem, previewNs: ic.ns });
                                        setOpenIconPickerId(null);
                                      } else {
                                        patchActionItem(item.id, { iconPath: ic.path, previewNs: ic.ns });
                                        const faces = getResourceTexturePaths(resolveMap, ic.ns);
                                        if (faces.length <= 1) setOpenIconPickerId(null);
                                      }
                                    }}
                                  >
                                    {iconPickerMode === "url" ? (
                                      settings.dataBase && (
                                        <img
                                          src={`${settings.dataBase}/${iconDirFor(dataPaths, "64")}/${ic.ns}.png`}
                                          alt={ic.label}
                                          style={{ imageRendering: "auto" }}
                                        />
                                      )
                                    ) : (
                                      <FormTextureImg
                                        iconPath={ic.path}
                                        dataBase={settings.dataBase}
                                        dataPaths={dataPaths}
                                        source={settings.source}
                                        alt={ic.label}
                                      />
                                    )}
                                  </button>
                                );
                              })}
                              {pickerMatches.length === 0 && (
                                <div style={{ gridColumn: "1 / -1", fontSize: 11, color: "#555", padding: "4px 2px" }}>
                                  {iconPickerMode === "url" ? "未找到匹配的渲染图标" : "未找到匹配的材质包贴图"}
                                </div>
                              )}
                            </div>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ModalForm fields editor */}
          {form.kind === "modal" && (
            <>
              <div>
                <div className="mc-sec-title" style={{ marginTop: 2 }}><span>底部提交按钮（submitButton，仅 Script API 自定义）</span></div>
                <input
                  type="text"
                  className="mc-input"
                  style={{ width: "100%", height: 32, boxSizing: "border-box" }}
                  value={form.submitText}
                  onChange={(e) => setForm((p) => ({ ...p, submitText: e.target.value }))}
                  placeholder="提交"
                />
              </div>

              <div>
                <div className="mc-sec-title" style={{ marginTop: 2 }}>
                  <span>表单控件（{form.modalFields.length}）</span>
                </div>
                <div style={{ display: "flex", gap: 4, flexWrap: "wrap", marginBottom: 8 }}>
                  {(["input", "toggle", "dropdown", "slider", "step_slider", "label", "header", "divider"] as ModalFieldKind[]).map((k) => (
                    <button key={k} type="button" className="mc-btn sm" onClick={() => addModalField(k)}>
                      + {MODAL_FIELD_LABELS[k]}
                    </button>
                  ))}
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: 8, maxHeight: 430, overflowY: "auto", paddingRight: 2 }}>
                  {form.modalFields.map((f, idx) => (
                    <div key={f.id} className="mc-form-item-card">
                      <div className="mc-form-item-head">
                        <span>[{idx}] {MODAL_FIELD_LABELS[f.kind]}</span>
                        <div style={{ display: "flex", gap: 4 }}>
                          <button type="button" className="mc-btn sm" disabled={idx === 0} onClick={() => setForm((p) => ({ ...p, modalFields: moveItem(p.modalFields, idx, -1) }))}>↑</button>
                          <button type="button" className="mc-btn sm" disabled={idx === form.modalFields.length - 1} onClick={() => setForm((p) => ({ ...p, modalFields: moveItem(p.modalFields, idx, 1) }))}>↓</button>
                          <button type="button" className="mc-btn sm" onClick={() => setForm((p) => ({ ...p, modalFields: p.modalFields.filter((x) => x.id !== f.id) }))}>删</button>
                        </div>
                      </div>

                      {f.kind !== "divider" && (
                        <input
                          type="text"
                          className="mc-input"
                          style={{ width: "100%", height: 30, fontSize: 12, boxSizing: "border-box" }}
                          value={f.label}
                          onChange={(e) => patchModalField(f.id, { label: e.target.value })}
                          placeholder="控件标题 / 文本"
                        />
                      )}

                      {f.kind === "input" && (
                        <div className="mc-form-field-row">
                          <input
                            type="text"
                            className="mc-input"
                            style={{ height: 28, fontSize: 11 }}
                            value={f.placeholder || ""}
                            onChange={(e) => patchModalField(f.id, { placeholder: e.target.value })}
                            placeholder="占位提示 placeholder"
                          />
                          <input
                            type="text"
                            className="mc-input"
                            style={{ height: 28, fontSize: 11 }}
                            value={f.defaultText || ""}
                            onChange={(e) => patchModalField(f.id, { defaultText: e.target.value })}
                            placeholder="默认值 default"
                          />
                        </div>
                      )}

                      {f.kind === "toggle" && (
                        <label className="mc-check-btn" style={{ padding: "3px 8px", fontSize: 11, alignSelf: "flex-start" }}>
                          <input
                            type="checkbox"
                            checked={Boolean(f.defaultBool)}
                            onChange={(e) => {
                              patchModalField(f.id, { defaultBool: e.target.checked });
                              setLiveVal(f.id, e.target.checked);
                            }}
                          /> 默认开启
                        </label>
                      )}

                      {(f.kind === "dropdown" || f.kind === "step_slider") && (
                        <>
                          <input
                            type="text"
                            className="mc-input"
                            style={{ width: "100%", height: 28, fontSize: 11, boxSizing: "border-box" }}
                            value={(f.options || []).join(", ")}
                            onChange={(e) => {
                              const opts = e.target.value.split(/[,，]/).map((s) => s.trim()).filter(Boolean);
                              patchModalField(f.id, { options: opts.length ? opts : ["选项 1"], defaultIndex: 0 });
                              setLiveVal(f.id, 0);
                            }}
                            placeholder="选项列表，用逗号分隔（如：主世界, 下界, 末地）"
                          />
                          <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11 }}>
                            <span>默认索引：</span>
                            <input
                              type="number"
                              className="mc-input"
                              style={{ width: 64, height: 26, fontSize: 11 }}
                              min={0}
                              max={Math.max(0, (f.options?.length || 1) - 1)}
                              value={f.defaultIndex || 0}
                              onChange={(e) => {
                                const v = Math.max(0, Math.min((f.options?.length || 1) - 1, Number(e.target.value) || 0));
                                patchModalField(f.id, { defaultIndex: v });
                                setLiveVal(f.id, v);
                              }}
                            />
                          </div>
                        </>
                      )}

                      {f.kind === "slider" && (
                        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 4 }}>
                          {([
                            ["min", "最小", f.min ?? 0],
                            ["max", "最大", f.max ?? 100],
                            ["step", "步长", f.step ?? 1],
                            ["defaultNum", "默认", f.defaultNum ?? 0],
                          ] as const).map(([key, lbl, val]) => (
                            <label key={key} style={{ display: "flex", flexDirection: "column", fontSize: 10 }}>
                              <span>{lbl}</span>
                              <input
                                type="number"
                                className="mc-input"
                                style={{ height: 26, fontSize: 11, padding: "0 5px" }}
                                value={val}
                                onChange={(e) => {
                                  const num = Number(e.target.value);
                                  patchModalField(f.id, { [key]: num });
                                  if (key === "defaultNum") setLiveVal(f.id, num);
                                }}
                              />
                            </label>
                          ))}
                        </div>
                      )}

                      {["input", "toggle", "dropdown", "slider"].includes(f.kind) && (
                        <input
                          type="text"
                          className="mc-input"
                          style={{ width: "100%", height: 26, fontSize: 11, boxSizing: "border-box" }}
                          value={f.tooltip || ""}
                          onChange={(e) => patchModalField(f.id, { tooltip: e.target.value })}
                          placeholder="可选 tooltip 悬停提示（Script API 2.0）"
                        />
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>

        {/* Right: Interactive Preview + Codegen */}
        <div style={{ display: "flex", flexDirection: "column", gap: 16, minWidth: 0 }}>
          {/* Live Bedrock Form Preview */}
          <section className="mc-box">
            <div className="mc-box-header">
              <h2 className="mc-box-title">实时基岩版表单预览（可交互）</h2>
              <span className="mc-box-sub">
                {form.kind === "action"
                  ? "ActionFormData / SimpleForm · 图标位于深色背景左侧并挤压按钮"
                  : form.kind === "message"
                    ? "MessageFormData / sendModalForm · 双按钮确认弹窗"
                    : "ModalFormData / CustomForm · 填写后点击底部提交测试返回值"}
              </span>
            </div>

            <div className="mc-form-stage">
              <div className="mc-form-panel wide">
                <div className="mc-form-titlebar">
                  <McFmt text={form.title || " "} />
                  <span
                    className="mc-form-close"
                    title="模拟关闭表单（canceled）"
                    style={{ cursor: "pointer" }}
                    onClick={simulateCancel}
                  />
                </div>

                {/* ActionForm body */}
                {form.kind === "action" && (
                  <div className="mc-form-body scroll">
                    {form.body.trim() && (
                      <div className="mc-form-content">
                        <McFmt text={form.body} />
                      </div>
                    )}
                    {form.actionItems.map((item) => {
                      if (item.kind === "header") {
                        return <div key={item.id} className="mc-cf-header"><McFmt text={item.text} /></div>;
                      }
                      if (item.kind === "label") {
                        return <div key={item.id} className="mc-cf-label"><McFmt text={item.text} /></div>;
                      }
                      if (item.kind === "divider") {
                        return <div key={item.id} className="mc-cf-divider" />;
                      }
                      const btnIdx = actionBtnCounter++;
                      const hasIcon = Boolean(item.iconPath.trim());
                      const btnEl = (
                        <div
                          className="mc-form-btn"
                          onClick={() => simulateActionClick(btnIdx, item.text)}
                        >
                          <McFmt text={item.text || " "} />
                        </div>
                      );
                      if (hasIcon) {
                        return (
                          <div key={item.id} className="mc-form-row">
                            <FormTextureImg
                              iconPath={item.iconPath}
                              dataBase={settings.dataBase}
                              dataPaths={dataPaths}
                              source={settings.source}
                              className="mc-form-row-icon"
                              showPlaceholder
                            />
                            {btnEl}
                          </div>
                        );
                      }
                      return <React.Fragment key={item.id}>{btnEl}</React.Fragment>;
                    })}
                  </div>
                )}

                {/* MessageForm body (main_panel_two_buttons: dark text well + 2 stacked full-width buttons) */}
                {form.kind === "message" && (
                  <>
                    <div className="mc-form-body scroll" style={{ minHeight: 196, maxHeight: 220 }}>
                      <div className="mc-form-content">
                        <McFmt text={form.body || " "} />
                      </div>
                    </div>
                    <div className="mc-form-modal-btns">
                      <div className="mc-form-btn" onClick={() => simulateMessageClick(0)}>
                        <McFmt text={form.button1 || "确认"} />
                      </div>
                      <div className="mc-form-btn" onClick={() => simulateMessageClick(1)}>
                        <McFmt text={form.button2 || "取消"} />
                      </div>
                    </div>
                  </>
                )}

                {/* ModalForm / CustomForm body */}
                {form.kind === "modal" && (
                  <div className="mc-form-body scroll">
                    {form.modalFields.map((f) => {
                      const tipEl = f.tooltip ? (
                        <span className="mc-cf-tooltip-dot" title={stripMcFormat(f.tooltip)}>!</span>
                      ) : null;

                      if (f.kind === "header") {
                        return <div key={f.id} className="mc-cf-header"><McFmt text={f.label} /></div>;
                      }
                      if (f.kind === "label") {
                        return <div key={f.id} className="mc-cf-label" style={{ padding: "3px 0" }}><McFmt text={f.label} /></div>;
                      }
                      if (f.kind === "divider") {
                        return <div key={f.id} className="mc-cf-divider" />;
                      }
                      if (f.kind === "input") {
                        return (
                          <div key={f.id} className="mc-cf-group">
                            <div className="mc-cf-label"><McFmt text={f.label} />{tipEl}</div>
                            <input
                              type="text"
                              className="mc-cf-input"
                              value={String(getLiveVal(f) ?? "")}
                              placeholder={stripMcFormat(f.placeholder || "")}
                              onChange={(e) => setLiveVal(f.id, e.target.value)}
                            />
                          </div>
                        );
                      }
                      if (f.kind === "toggle") {
                        const on = Boolean(getLiveVal(f));
                        return (
                          <div key={f.id} className="mc-cf-toggle-row">
                            <div className="mc-cf-label"><McFmt text={f.label} />{tipEl}</div>
                            <button
                              type="button"
                              className={`mc-cf-switch${on ? " on" : ""}`}
                              aria-pressed={on}
                              onClick={() => setLiveVal(f.id, !on)}
                            />
                          </div>
                        );
                      }
                      if (f.kind === "dropdown") {
                        const opts = f.options && f.options.length ? f.options : ["选项 1"];
                        const cur = Math.min(opts.length - 1, Math.max(0, Number(getLiveVal(f)) || 0));
                        const open = openDropdownId === f.id;
                        return (
                          <div key={f.id} className="mc-cf-group">
                            <div className="mc-cf-label"><McFmt text={f.label} />{tipEl}</div>
                            <div>
                              <button
                                type="button"
                                className="mc-cf-select-btn"
                                onClick={() => setOpenDropdownId(open ? null : f.id)}
                              >
                                <McFmt text={opts[cur]} />
                                <span>{open ? "▲" : "▼"}</span>
                              </button>
                              {open && (
                                <div className="mc-cf-dropdown-menu">
                                  {opts.map((opt, oi) => (
                                    <button
                                      key={oi}
                                      type="button"
                                      className={`mc-cf-dropdown-opt${oi === cur ? " active" : ""}`}
                                      onClick={() => {
                                        setLiveVal(f.id, oi);
                                        setOpenDropdownId(null);
                                      }}
                                    >
                                      <span>{oi === cur ? "●" : "○"}</span>
                                      <McFmt text={opt} />
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      }
                      if (f.kind === "slider") {
                        const min = f.min ?? 0;
                        const max = Math.max(min + 1, f.max ?? 100);
                        const step = Math.max(0.01, f.step ?? 1);
                        const val = Number(getLiveVal(f) ?? min);
                        return (
                          <div key={f.id} className="mc-cf-group mc-cf-slider-wrap">
                            <div className="mc-cf-slider-head">
                              <span className="mc-cf-label"><McFmt text={f.label} />{tipEl}</span>
                              <span className="mc-cf-label" style={{ color: "#FFFF55" }}>{val}</span>
                            </div>
                            <input
                              type="range"
                              className="mc-cf-slider"
                              min={min}
                              max={max}
                              step={step}
                              value={val}
                              onChange={(e) => setLiveVal(f.id, Number(e.target.value))}
                            />
                          </div>
                        );
                      }
                      // step_slider
                      const steps = f.options && f.options.length ? f.options : ["低", "中", "高"];
                      const idx = Math.min(steps.length - 1, Math.max(0, Number(getLiveVal(f)) || 0));
                      return (
                        <div key={f.id} className="mc-cf-group mc-cf-slider-wrap">
                          <div className="mc-cf-slider-head">
                            <span className="mc-cf-label"><McFmt text={f.label} /></span>
                            <span className="mc-cf-label" style={{ color: "#FFFF55" }}><McFmt text={steps[idx]} /></span>
                          </div>
                          <input
                            type="range"
                            className="mc-cf-slider"
                            min={0}
                            max={Math.max(0, steps.length - 1)}
                            step={1}
                            value={idx}
                            onChange={(e) => setLiveVal(f.id, Number(e.target.value))}
                          />
                        </div>
                      );
                    })}

                    <div style={{ marginTop: 8 }}>
                      <div className="mc-form-btn" onClick={simulateModalSubmit}>
                        <McFmt text={form.submitText || "提交"} />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Simulated callback output */}
              {simResult && (
                <div
                  className="mc-well"
                  style={{ marginTop: 12, width: 410, maxWidth: "100%", boxSizing: "border-box", fontSize: 11 }}
                >
                  <div style={{ fontWeight: 800, marginBottom: 4 }}>模拟回调返回值：</div>
                  <div style={{ fontFamily: "ui-monospace, Consolas, monospace", wordBreak: "break-all" }}>
                    <div><strong>Script API:</strong> {simResult.scriptApi}</div>
                    <div style={{ marginTop: 2 }}><strong>LSE:</strong> {simResult.lse}</div>
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* Code Output Panel */}
          <section className="mc-box">
            <div className="mc-box-header">
              <h2 className="mc-box-title">代码生成（Script API / LSE / 协议 JSON）</h2>
              <button type="button" className="mc-btn sm primary" onClick={() => copyText(generatedCode, showToast)}>
                复制代码
              </button>
            </div>

            <div className="mc-toolbar">
              {([
                ["script-js", "Script API (JS)"],
                ["script-ts", "Script API (TS)"],
                ["lse", "LSE (LegacyScriptEngine)"],
                ["json", "原生表单 JSON"],
              ] as const).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  className={`mc-btn sm${codeTab === k ? " active" : ""}`}
                  onClick={() => setCodeTab(k)}
                >
                  {lbl}
                </button>
              ))}
            </div>

            <div className="mc-box-sub" style={{ marginBottom: 8 }}>
              {codeTab === "script-js" || codeTab === "script-ts"
                ? "基于官方 @minecraft/server-ui 2.0.0（支持 options 对象、header / label / divider 与 submitButton）"
                : codeTab === "lse"
                  ? "适用于 LeviLamina LegacyScriptEngine (LLSE) 插件：mc.newSimpleForm / pl.sendModalForm / mc.newCustomForm"
                  : "基岩版底层 ModalFormRequestPacket JSON 负载，适用于 BDS / Nukkit / Geyser 等服务端"}
            </div>

            <pre
              className="mc-code mc-copy"
              title="点击复制完整代码"
              style={{ margin: 0, maxHeight: 460, overflow: "auto", whiteSpace: "pre" }}
              onClick={() => copyText(generatedCode, showToast)}
            >
              {generatedCode}
            </pre>
          </section>
        </div>
      </div>
    </ClassicShell>
  );
}
