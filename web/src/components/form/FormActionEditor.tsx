import React from "react";
import {
  type DataPaths,
  type ResolveMapDocument,
  getResourceTexturePaths,
} from "../../lib/cdn";
import {
  type ActionButtonItem,
  QUICK_ICON_BY_PATH,
} from "../../lib/formCodegen";
import type { SiteSettingsState } from "../ClassicShell";
import { FormIconPickerModal } from "./FormIconPickerModal";
import { FormTextureImg, type TextureIndex, moveItem } from "./FormShared";

interface FormActionEditorProps {
  actionItems: ActionButtonItem[];
  openIconPickerId: string | null;
  iconPickerMode: "pack" | "url";
  iconQuery: string;
  textureIndex: TextureIndex;
  resolveMap: ResolveMapDocument | null;
  settings: SiteSettingsState;
  dataPaths: DataPaths | null;
  onAddActionItem: (kind: ActionButtonItem["kind"]) => void;
  onChangeActionItems: (next: ActionButtonItem[]) => void;
  onPatchActionItem: (id: string, patch: Partial<ActionButtonItem>) => void;
  onSetOpenIconPickerId: (id: string | null) => void;
  onSetIconPickerMode: (mode: "pack" | "url") => void;
  onSetIconQuery: (q: string) => void;
}

export function FormActionEditor({
  actionItems,
  openIconPickerId,
  iconPickerMode,
  iconQuery,
  textureIndex,
  resolveMap,
  settings,
  dataPaths,
  onAddActionItem,
  onChangeActionItems,
  onPatchActionItem,
  onSetOpenIconPickerId,
  onSetIconPickerMode,
  onSetIconQuery,
}: FormActionEditorProps) {
  return (
    <div>
      <div className="mc-sec-title" style={{ marginTop: 2 }}>
        <span>按钮与布局元素（{actionItems.length}）</span>
        <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
          <button type="button" className="mc-btn sm primary" onClick={() => onAddActionItem("button")}>+ 按钮</button>
          <button type="button" className="mc-btn sm" onClick={() => onAddActionItem("header")}>+ 标题</button>
          <button type="button" className="mc-btn sm" onClick={() => onAddActionItem("label")}>+ 文本</button>
          <button type="button" className="mc-btn sm" onClick={() => onAddActionItem("divider")}>+ 分割线</button>
        </div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 8, maxHeight: 460, overflowY: "auto", paddingRight: 2 }}>
        {actionItems.map((item, idx) => (
          <div key={item.id} className="mc-form-item-card">
            <div className="mc-form-item-head">
              <span>
                #{idx + 1}{" "}
                {item.kind === "button" ? "按钮" : item.kind === "header" ? "分区标题" : item.kind === "label" ? "文本标签" : "分割线"}
              </span>
              <div style={{ display: "flex", gap: 4 }}>
                <button type="button" className="mc-btn sm" disabled={idx === 0} onClick={() => onChangeActionItems(moveItem(actionItems, idx, -1))}>↑</button>
                <button type="button" className="mc-btn sm" disabled={idx === actionItems.length - 1} onClick={() => onChangeActionItems(moveItem(actionItems, idx, 1))}>↓</button>
                <button type="button" className="mc-btn sm" onClick={() => onChangeActionItems(actionItems.filter((x) => x.id !== item.id))}>删</button>
              </div>
            </div>

            {item.kind !== "divider" && (
              <input
                type="text"
                className="mc-input"
                style={{ width: "100%", height: 32, fontSize: 12, boxSizing: "border-box" }}
                value={item.text}
                onChange={(e) => onPatchActionItem(item.id, { text: e.target.value })}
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
                      onPatchActionItem(item.id, {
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
                      onSetIconQuery("");
                      if (opening) {
                        onSetIconPickerMode(/^https?:\/\//i.test(item.iconPath.trim()) ? "url" : "pack");
                      }
                      onSetOpenIconPickerId(opening ? item.id : null);
                    }}
                  >
                    选图标
                  </button>
                  {item.iconPath && (
                    <button
                      type="button"
                      className="mc-btn sm"
                      onClick={() => onPatchActionItem(item.id, { iconPath: "", previewNs: "" })}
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
                          onClick={() => onPatchActionItem(item.id, { iconPath: fc.path, previewNs: faceNs })}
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
                  <FormIconPickerModal
                    currentIconPath={item.iconPath}
                    iconPickerMode={iconPickerMode}
                    iconQuery={iconQuery}
                    textureIndex={textureIndex}
                    resolveMap={resolveMap}
                    settings={settings}
                    dataPaths={dataPaths}
                    source={settings.source}
                    onChangeMode={onSetIconPickerMode}
                    onChangeQuery={onSetIconQuery}
                    onSelectIcon={(patch, shouldClose) => {
                      onPatchActionItem(item.id, patch);
                      if (shouldClose) onSetOpenIconPickerId(null);
                    }}
                  />
                )}
              </>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
