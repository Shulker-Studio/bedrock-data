import React, { useEffect, useMemo, useState } from "react";
import type { DataValueDocument } from "@shulker-studio/bedrock-schema";
import {
  configureMcUi,
  startMcObfuscation,
  stripMcFormat,
} from "@shulker-studio/bedrock-ui";
import { ClassicShell } from "../components/ClassicShell";
import { FormActionEditor } from "../components/form/FormActionEditor";
import { FormLiveSimulator } from "../components/form/FormLiveSimulator";
import { FormModalEditor } from "../components/form/FormModalEditor";
import {
  type CodeTab,
  MODAL_FIELD_LABELS,
  QUICK_COLORS,
  type TextureIndex,
} from "../components/form/FormShared";
import { useBedrockData } from "../hooks/useBedrockData";
import {
  type ResolveMapDocument,
  buildPreservedQuery,
  copyText,
  dataPathUrl,
  fetchJsonOptional,
  getResourceTexturePaths,
} from "../lib/cdn";
import {
  type ActionButtonItem,
  FORM_PRESETS,
  type FormKind,
  type FormStudioState,
  type ModalFieldItem,
  type ModalFieldKind,
  generateLseCode,
  generateRawFormJson,
  generateScriptApiCode,
  normalizeLines,
  uid,
} from "../lib/formCodegen";
import { useSiteSettings, useToast } from "../lib/useSite";

function clonePreset(preset: FormStudioState): FormStudioState {
  return JSON.parse(JSON.stringify(preset));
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
  const [resolveMap, setResolveMap] = useState<ResolveMapDocument | null>(null);
  const [catalogNames, setCatalogNames] = useState<Record<string, string>>({});

  const [liveValues, setLiveValues] = useState<Record<string, string | number | boolean>>({});
  const [simResult, setSimResult] = useState<{ scriptApi: string; lse: string } | null>(null);

  useEffect(() => {
    startMcObfuscation();
  }, []);

  useBedrockData({
    settings,
    updateSettings,
    deps: [settings.locale],
    load: async ({ base, paths }) => {
      const [rmap, locDoc] = await Promise.all([
        fetchJsonOptional<ResolveMapDocument>(dataPathUrl(base, paths.resolveMap)),
        fetchJsonOptional<DataValueDocument>(dataPathUrl(base, paths.locales[settings.locale])),
      ]);
      return { rmap, locDoc };
    },
    onSuccess: (result, { base, uiBase, paths }) => {
      configureMcUi({ baseUrl: base, uiBaseUrl: uiBase, size: "64", imageDirs: paths.icons });
      setResolveMap(result.rmap);
      const names: Record<string, string> = {};
      if (result.locDoc) {
        for (const cat of ["item", "block"] as const) {
          for (const e of result.locDoc[cat] || []) {
            if (e?.namespace && e?.name && !names[e.namespace]) names[e.namespace] = e.name;
          }
        }
      }
      setCatalogNames(names);
    },
    onError: (err) => console.error(err),
  });

  const textureIndex = useMemo<TextureIndex>(() => {
    const pathToNs = new Map<string, string>();
    const packEntries: TextureIndex["packEntries"] = [];
    const urlEntries: TextureIndex["urlEntries"] = [];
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

  const getLiveVal = (f: ModalFieldItem) => {
    if (f.id in liveValues) return liveValues[f.id];
    if (f.kind === "input") return f.defaultText ?? "";
    if (f.kind === "toggle") return Boolean(f.defaultBool);
    if (f.kind === "dropdown" || f.kind === "step_slider") return f.defaultIndex ?? 0;
    if (f.kind === "slider") return f.defaultNum ?? f.min ?? 0;
    return undefined;
  };

  const setLiveVal = (id: string, val: string | number | boolean) => {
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
          <a className="mc-btn" href={`./pack.html${qs}`}>材质包工坊</a>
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

          <div style={{ display: "flex", gap: 5, flexWrap: "wrap", alignItems: "center" }}>
            <span className="mc-box-sub" style={{ fontWeight: 700 }}>模板：</span>
            {FORM_PRESETS.map((p) => (
              <button key={p.label} type="button" className="mc-btn sm" onClick={() => applyPreset(p.state)}>
                {p.label}
              </button>
            ))}
          </div>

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

          {form.kind === "action" && (
            <FormActionEditor
              actionItems={form.actionItems}
              openIconPickerId={openIconPickerId}
              iconPickerMode={iconPickerMode}
              iconQuery={iconQuery}
              textureIndex={textureIndex}
              resolveMap={resolveMap}
              settings={settings}
              dataPaths={dataPaths}
              onAddActionItem={addActionItem}
              onChangeActionItems={(next) => setForm((p) => ({ ...p, actionItems: next }))}
              onPatchActionItem={patchActionItem}
              onSetOpenIconPickerId={setOpenIconPickerId}
              onSetIconPickerMode={setIconPickerMode}
              onSetIconQuery={setIconQuery}
            />
          )}

          {form.kind === "modal" && (
            <FormModalEditor
              submitText={form.submitText}
              modalFields={form.modalFields}
              onChangeSubmitText={(text) => setForm((p) => ({ ...p, submitText: text }))}
              onAddModalField={addModalField}
              onChangeModalFields={(next) => setForm((p) => ({ ...p, modalFields: next }))}
              onPatchModalField={patchModalField}
              onChangeLiveVal={setLiveVal}
            />
          )}
        </div>

        {/* Right: Interactive Preview + Codegen */}
        <div style={{ display: "flex", flexDirection: "column", gap: 16, minWidth: 0 }}>
          <FormLiveSimulator
            form={form}
            dataBase={settings.dataBase}
            dataPaths={dataPaths}
            source={settings.source}
            openDropdownId={openDropdownId}
            simResult={simResult}
            getLiveVal={getLiveVal}
            onSetLiveVal={setLiveVal}
            onSetOpenDropdownId={setOpenDropdownId}
            onSimulateCancel={simulateCancel}
            onSimulateActionClick={simulateActionClick}
            onSimulateMessageClick={simulateMessageClick}
            onSimulateModalSubmit={simulateModalSubmit}
          />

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
