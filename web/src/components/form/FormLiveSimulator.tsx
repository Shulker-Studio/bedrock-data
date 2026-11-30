import React from "react";
import { stripMcFormat } from "@shulker-studio/bedrock-ui";
import type { CdnSourceKey, DataPaths } from "../../lib/cdn";
import type { FormStudioState, ModalFieldItem } from "../../lib/formCodegen";
import { FormTextureImg, McFmt } from "./FormShared";

interface FormLiveSimulatorProps {
  form: FormStudioState;
  dataBase: string;
  dataPaths: DataPaths | null;
  source: CdnSourceKey;
  openDropdownId: string | null;
  simResult: { scriptApi: string; lse: string } | null;
  getLiveVal: (f: ModalFieldItem) => string | number | boolean | undefined;
  onSetLiveVal: (id: string, val: string | number | boolean) => void;
  onSetOpenDropdownId: (id: string | null) => void;
  onSimulateCancel: () => void;
  onSimulateActionClick: (btnIndex: number, text: string) => void;
  onSimulateMessageClick: (idx: 0 | 1) => void;
  onSimulateModalSubmit: () => void;
}

export function FormLiveSimulator({
  form,
  dataBase,
  dataPaths,
  source,
  openDropdownId,
  simResult,
  getLiveVal,
  onSetLiveVal,
  onSetOpenDropdownId,
  onSimulateCancel,
  onSimulateActionClick,
  onSimulateMessageClick,
  onSimulateModalSubmit,
}: FormLiveSimulatorProps) {
  let actionBtnCounter = 0;

  return (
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
              onClick={onSimulateCancel}
            />
          </div>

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
                    onClick={() => onSimulateActionClick(btnIdx, item.text)}
                  >
                    <McFmt text={item.text || " "} />
                  </div>
                );
                if (hasIcon) {
                  return (
                    <div key={item.id} className="mc-form-row">
                      <FormTextureImg
                        iconPath={item.iconPath}
                        dataBase={dataBase}
                        dataPaths={dataPaths}
                        source={source}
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

          {form.kind === "message" && (
            <>
              <div className="mc-form-body scroll" style={{ minHeight: 196, maxHeight: 220 }}>
                <div className="mc-form-content">
                  <McFmt text={form.body || " "} />
                </div>
              </div>
              <div className="mc-form-modal-btns">
                <div className="mc-form-btn" onClick={() => onSimulateMessageClick(0)}>
                  <McFmt text={form.button1 || "确认"} />
                </div>
                <div className="mc-form-btn" onClick={() => onSimulateMessageClick(1)}>
                  <McFmt text={form.button2 || "取消"} />
                </div>
              </div>
            </>
          )}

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
                        onChange={(e) => onSetLiveVal(f.id, e.target.value)}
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
                        onClick={() => onSetLiveVal(f.id, !on)}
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
                          onClick={() => onSetOpenDropdownId(open ? null : f.id)}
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
                                  onSetLiveVal(f.id, oi);
                                  onSetOpenDropdownId(null);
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
                        onChange={(e) => onSetLiveVal(f.id, Number(e.target.value))}
                      />
                    </div>
                  );
                }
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
                      onChange={(e) => onSetLiveVal(f.id, Number(e.target.value))}
                    />
                  </div>
                );
              })}

              <div style={{ marginTop: 8 }}>
                <div className="mc-form-btn" onClick={onSimulateModalSubmit}>
                  <McFmt text={form.submitText || "提交"} />
                </div>
              </div>
            </div>
          )}
        </div>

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
  );
}
