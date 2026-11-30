import React from "react";
import type { ModalFieldItem, ModalFieldKind } from "../../lib/formCodegen";
import { MODAL_FIELD_LABELS, moveItem } from "./FormShared";

interface FormModalEditorProps {
  submitText: string;
  modalFields: ModalFieldItem[];
  onChangeSubmitText: (text: string) => void;
  onAddModalField: (kind: ModalFieldKind) => void;
  onChangeModalFields: (next: ModalFieldItem[]) => void;
  onPatchModalField: (id: string, patch: Partial<ModalFieldItem>) => void;
  onChangeLiveVal: (id: string, val: string | number | boolean) => void;
}

export function FormModalEditor({
  submitText,
  modalFields,
  onChangeSubmitText,
  onAddModalField,
  onChangeModalFields,
  onPatchModalField,
  onChangeLiveVal,
}: FormModalEditorProps) {
  return (
    <>
      <div>
        <div className="mc-sec-title" style={{ marginTop: 2 }}>
          <span>底部提交按钮（submitButton，仅 Script API 自定义）</span>
        </div>
        <input
          type="text"
          className="mc-input"
          style={{ width: "100%", height: 32, boxSizing: "border-box" }}
          value={submitText}
          onChange={(e) => onChangeSubmitText(e.target.value)}
          placeholder="提交"
        />
      </div>

      <div>
        <div className="mc-sec-title" style={{ marginTop: 2 }}>
          <span>表单控件（{modalFields.length}）</span>
        </div>
        <div style={{ display: "flex", gap: 4, flexWrap: "wrap", marginBottom: 8 }}>
          {(["input", "toggle", "dropdown", "slider", "step_slider", "label", "header", "divider"] as ModalFieldKind[]).map((k) => (
            <button key={k} type="button" className="mc-btn sm" onClick={() => onAddModalField(k)}>
              + {MODAL_FIELD_LABELS[k]}
            </button>
          ))}
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 8, maxHeight: 430, overflowY: "auto", paddingRight: 2 }}>
          {modalFields.map((f, idx) => (
            <div key={f.id} className="mc-form-item-card">
              <div className="mc-form-item-head">
                <span>[{idx}] {MODAL_FIELD_LABELS[f.kind]}</span>
                <div style={{ display: "flex", gap: 4 }}>
                  <button type="button" className="mc-btn sm" disabled={idx === 0} onClick={() => onChangeModalFields(moveItem(modalFields, idx, -1))}>↑</button>
                  <button type="button" className="mc-btn sm" disabled={idx === modalFields.length - 1} onClick={() => onChangeModalFields(moveItem(modalFields, idx, 1))}>↓</button>
                  <button type="button" className="mc-btn sm" onClick={() => onChangeModalFields(modalFields.filter((x) => x.id !== f.id))}>删</button>
                </div>
              </div>

              {f.kind !== "divider" && (
                <input
                  type="text"
                  className="mc-input"
                  style={{ width: "100%", height: 30, fontSize: 12, boxSizing: "border-box" }}
                  value={f.label}
                  onChange={(e) => onPatchModalField(f.id, { label: e.target.value })}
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
                    onChange={(e) => onPatchModalField(f.id, { placeholder: e.target.value })}
                    placeholder="占位提示 placeholder"
                  />
                  <input
                    type="text"
                    className="mc-input"
                    style={{ height: 28, fontSize: 11 }}
                    value={f.defaultText || ""}
                    onChange={(e) => onPatchModalField(f.id, { defaultText: e.target.value })}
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
                      onPatchModalField(f.id, { defaultBool: e.target.checked });
                      onChangeLiveVal(f.id, e.target.checked);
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
                      onPatchModalField(f.id, { options: opts.length ? opts : ["选项 1"], defaultIndex: 0 });
                      onChangeLiveVal(f.id, 0);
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
                        onPatchModalField(f.id, { defaultIndex: v });
                        onChangeLiveVal(f.id, v);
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
                          onPatchModalField(f.id, { [key]: num });
                          if (key === "defaultNum") onChangeLiveVal(f.id, num);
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
                  onChange={(e) => onPatchModalField(f.id, { tooltip: e.target.value })}
                  placeholder="可选 tooltip 悬停提示（Script API 2.0）"
                />
              )}
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
