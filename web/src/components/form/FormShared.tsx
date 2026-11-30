import React, { useEffect, useMemo, useState } from "react";
import { formatMcText } from "@shulker-studio/bedrock-ui";
import {
  type CdnSourceKey,
  type DataPaths,
  buildResourceTextureUrls,
  iconDirFor,
} from "../../lib/cdn";
import { type ModalFieldKind, normalizeLines } from "../../lib/formCodegen";

export type CodeTab = "script-js" | "script-ts" | "lse" | "json";

export interface TextureIndex {
  pathToNs: Map<string, string>;
  packEntries: Array<{ ns: string; name: string; primaryPath: string; allPaths: string[] }>;
  urlEntries: Array<{ ns: string; name: string }>;
}

export const QUICK_COLORS = [
  { code: "0", hex: "#000000" }, { code: "4", hex: "#AA0000" }, { code: "c", hex: "#FF5555" },
  { code: "6", hex: "#FFAA00" }, { code: "e", hex: "#FFFF55" }, { code: "2", hex: "#00AA00" },
  { code: "a", hex: "#55FF55" }, { code: "b", hex: "#55FFFF" }, { code: "3", hex: "#00AAAA" },
  { code: "9", hex: "#5555FF" }, { code: "d", hex: "#FF55FF" }, { code: "f", hex: "#FFFFFF" },
  { code: "7", hex: "#AAAAAA" }, { code: "8", hex: "#555555" }, { code: "g", hex: "#DDD605" },
  { code: "l", hex: "#C6C6C6", label: "§l" }, { code: "o", hex: "#C6C6C6", label: "§o" }, { code: "r", hex: "#C6C6C6", label: "§r" },
];

export const MODAL_FIELD_LABELS: Record<ModalFieldKind, string> = {
  label: "文本标签",
  header: "分区标题",
  divider: "分割线",
  input: "输入框",
  toggle: "开关",
  dropdown: "下拉选择",
  slider: "数值滑块",
  step_slider: "步骤滑块",
};

export function McFmt({ text, className = "" }: { text: string; className?: string }) {
  return <span className={`mc-text ${className}`} dangerouslySetInnerHTML={{ __html: formatMcText(normalizeLines(text)) }} />;
}

export function FormTextureImg({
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

export function moveItem<T>(arr: T[], idx: number, dir: -1 | 1): T[] {
  const next = idx + dir;
  if (next < 0 || next >= arr.length) return arr;
  const copy = [...arr];
  const [it] = copy.splice(idx, 1);
  copy.splice(next, 0, it);
  return copy;
}
