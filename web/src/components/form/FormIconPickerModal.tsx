import React, { useMemo } from "react";
import {
  type CdnSourceKey,
  type DataPaths,
  type ResolveMapDocument,
  buildPublicIconUrl,
  getResourceTexturePaths,
  iconDirFor,
} from "../../lib/cdn";
import { QUICK_ICONS } from "../../lib/formCodegen";
import type { SiteSettingsState } from "../ClassicShell";
import { FormTextureImg, type TextureIndex } from "./FormShared";

interface FormIconPickerModalProps {
  currentIconPath: string;
  iconPickerMode: "pack" | "url";
  iconQuery: string;
  textureIndex: TextureIndex;
  resolveMap: ResolveMapDocument | null;
  settings: SiteSettingsState;
  dataPaths: DataPaths | null;
  source: CdnSourceKey;
  onChangeMode: (mode: "pack" | "url") => void;
  onChangeQuery: (query: string) => void;
  onSelectIcon: (patch: { iconPath: string; previewNs: string }, shouldClose: boolean) => void;
}

export function FormIconPickerModal({
  currentIconPath,
  iconPickerMode,
  iconQuery,
  textureIndex,
  resolveMap,
  settings,
  dataPaths,
  source,
  onChangeMode,
  onChangeQuery,
  onSelectIcon,
}: FormIconPickerModalProps) {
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

  return (
    <div style={{ marginTop: 4 }}>
      <div style={{ display: "flex", gap: 4, alignItems: "center", marginBottom: 4, flexWrap: "wrap" }}>
        <button
          type="button"
          className={`mc-btn sm${iconPickerMode === "pack" ? " active" : ""}`}
          style={{ height: 24, padding: "0 8px", fontSize: 11 }}
          onClick={() => onChangeMode("pack")}
        >
          材质包路径（真实贴图）
        </button>
        <button
          type="button"
          className={`mc-btn sm${iconPickerMode === "url" ? " active" : ""}`}
          style={{ height: 24, padding: "0 8px", fontSize: 11 }}
          onClick={() => onChangeMode("url")}
        >
          网络路径（3D 渲染图标）
        </button>
      </div>
      <input
        type="search"
        className="mc-input"
        style={{ width: "100%", height: 28, fontSize: 11, boxSizing: "border-box" }}
        value={iconQuery}
        onChange={(e) => onChangeQuery(e.target.value)}
        placeholder={
          iconPickerMode === "pack"
            ? "搜索原版材质包贴图（中文名、ID 或路径，如 工作台 / furnace）..."
            : "搜索渲染图标生成网络直链（支持 3D 方块、头颅、旗帜、药水等）..."
        }
      />
      <div className="mc-icon-picker-grid">
        {pickerMatches.map((ic) => {
          const urlForItem = buildPublicIconUrl({ ...settings, meta: dataPaths }, ic.ns, "128");
          const isActive =
            iconPickerMode === "url"
              ? currentIconPath.trim() === urlForItem
              : currentIconPath.trim() === ic.path;
          return (
            <button
              key={`${iconPickerMode}-${ic.ns}-${ic.path}`}
              type="button"
              className={`mc-icon-pick${isActive ? " active" : ""}`}
              title={iconPickerMode === "url" ? `${ic.label} (${urlForItem})` : `${ic.label} (${ic.path})`}
              onClick={() => {
                if (iconPickerMode === "url") {
                  onSelectIcon({ iconPath: urlForItem, previewNs: ic.ns }, true);
                } else {
                  const faces = getResourceTexturePaths(resolveMap, ic.ns);
                  onSelectIcon({ iconPath: ic.path, previewNs: ic.ns }, faces.length <= 1);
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
                  source={source}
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
  );
}
