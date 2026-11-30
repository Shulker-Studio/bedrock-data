import React, { useEffect, useMemo, useRef, useState } from "react";
import type { DataValueDocument, TextureSource } from "@shulker-studio/bedrock-schema";
import type { InteractiveViewerHandle } from "@shulker-studio/bedrock-renderer";
import { mountInteractiveViewer } from "@shulker-studio/bedrock-renderer";
import {
  type PackEntryKind,
  type PackEntryStatus,
  type PackPreviewEntry,
  type PackVariantOption,
  analyzeLayeredPacks,
} from "@shulker-studio/bedrock-pack-parser/browser";
import { ClassicShell } from "../components/ClassicShell";
import { CopyCode } from "../components/CopyCode";
import { useBedrockData } from "../hooks/useBedrockData";
import {
  type MetaLike,
  type ResolveIndex,
  type ResolveMapDocument,
  buildPreservedQuery,
  buildResourceTextureUrls,
  dataPathUrl,
  fetchJsonOptional,
  fetchJsonStrict,
  iconUrlFor,
} from "../lib/cdn";
import {
  type LoadedPackLayer,
  type PackRenderContext,
  buildIconsZipBlob,
  extractUploadedPack,
  renderEntriesBatchToPngs,
  renderSpriteToPngDataUrl,
  resolveEntrySceneModel,
  resolveVariantSceneModel,
} from "../lib/packStudio";
import { useSiteSettings, useToast } from "../lib/useSite";

type ExportSize = 48 | 64 | 128 | 256;
const EXPORT_SIZES: ExportSize[] = [48, 64, 128, 256];

const KIND_LABELS: Record<PackEntryKind, string> = {
  block: "方块",
  item: "物品",
  entity: "实体",
  texture: "状态/部件贴图",
};

const STATUS_LABELS: Record<PackEntryStatus, string> = {
  custom: "Add-On 新增",
  override: "原版覆盖",
  state: "状态/部件贴图",
};

function textureSourceToCssUrl(src: TextureSource | undefined): string {
  if (!src) return "";
  if (src.kind === "png-data-url") return src.dataUrl;
  if (src.kind === "url") return src.url;
  return "";
}

function TexturePreviewThumb({
  source,
  alt,
  size = 36,
}: {
  source?: TextureSource;
  alt: string;
  size?: number;
}) {
  const [dataUrl, setDataUrl] = useState<string>(() => textureSourceToCssUrl(source));

  useEffect(() => {
    if (!source) {
      setDataUrl("");
      return;
    }
    const direct = textureSourceToCssUrl(source);
    if (direct) {
      setDataUrl(direct);
      return;
    }
    let cancelled = false;
    renderSpriteToPngDataUrl(source, Math.max(32, size)).then((url) => {
      if (!cancelled) setDataUrl(url);
    });
    return () => {
      cancelled = true;
    };
  }, [source, size]);

  if (!dataUrl) {
    return (
      <span
        style={{
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          width: size,
          height: size,
          background: "#3a3a3a",
          border: "1px solid #1e1e1e",
          color: "#bbb",
          fontSize: 10,
          fontWeight: 700,
          flexShrink: 0,
        }}
      >
        3D
      </span>
    );
  }
  return (
    <img
      src={dataUrl}
      alt={alt}
      width={size}
      height={size}
      className="pixel"
      style={{ width: size, height: size, objectFit: "contain", flexShrink: 0 }}
    />
  );
}

export function PackStudioPage() {
  const { settings, updateSettings } = useSiteSettings();
  const { toastMsg, showToast } = useToast();

  const [meta, setMeta] = useState<MetaLike | null>(null);
  const [resolveMap, setResolveMap] = useState<ResolveMapDocument | null>(null);
  const [resolveIndex, setResolveIndex] = useState<ResolveIndex | null>(null);
  const [vanillaNames, setVanillaNames] = useState<Record<string, string>>({});

  // Ordered from lowest priority (index 0) to highest priority (last)
  const [layers, setLayers] = useState<LoadedPackLayer[]>([]);
  const [kindFilter, setKindFilter] = useState<"all" | PackEntryKind>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | PackEntryStatus>("all");
  const [query, setQuery] = useState("");
  const [selectedKey, setSelectedKey] = useState<string>("");
  const [checkedKeys, setCheckedKeys] = useState<Set<string>>(() => new Set());
  const [exportSize, setExportSize] = useState<ExportSize>(128);
  const [autoRotate, setAutoRotate] = useState(false);
  const [draggingOver, setDraggingOver] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [exporting, setExporting] = useState<{ done: number; total: number } | null>(null);
  const [viewerStatus, setViewerStatus] = useState<"idle" | "loading" | "ready" | "unavailable">("idle");
  const [spritePreviewUrl, setSpritePreviewUrl] = useState<string>("");
  const [textureViewMode, setTextureViewMode] = useState<"3d" | "2d">("3d");
  const [textureHas3D, setTextureHas3D] = useState<boolean>(false);
  const [selectedVariantKey, setSelectedVariantKey] = useState<string>("default");

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const viewerContainerRef = useRef<HTMLDivElement | null>(null);
  const viewerHandleRef = useRef<InteractiveViewerHandle | null>(null);

  const { loading: dataLoading } = useBedrockData({
    settings,
    updateSettings,
    deps: [settings.locale],
    errorVersionText: "仅离线包模式",
    load: async ({ base, paths }) => {
      const [localeDoc, rmap] = await Promise.all([
        fetchJsonStrict<DataValueDocument>(dataPathUrl(base, paths.locales[settings.locale])),
        fetchJsonOptional<ResolveMapDocument>(dataPathUrl(base, paths.resolveMap)),
      ]);
      return { localeDoc, rmap };
    },
    onSuccess: (result, { meta: loadedMeta }) => {
      const names: Record<string, string> = {};
      for (const list of [result.localeDoc.block, result.localeDoc.item, result.localeDoc.entity]) {
        for (const item of list || []) {
          if (item.namespace && item.name) names[item.namespace] = item.name;
        }
      }
      const rIdx: ResolveIndex | null = result.rmap
        ? {
            map: result.rmap,
            icons: new Set(result.rmap.icons || []),
            blocks: new Set(result.rmap.blocks || []),
            entities: new Set(result.rmap.entities || []),
          }
        : null;
      setMeta(loadedMeta);
      setResolveMap(result.rmap);
      setResolveIndex(rIdx);
      setVanillaNames(names);
    },
  });

  const qs = buildPreservedQuery({
    ref: settings.ref === "data" ? null : settings.ref,
    source: settings.source === "jsdmirror" ? null : settings.source,
    locale: settings.locale === "zh_CN" ? null : settings.locale,
    size: settings.size === "128" ? null : settings.size,
  });

  const analysis = useMemo(() => {
    return analyzeLayeredPacks(
      layers.map((l) => ({
        id: l.id,
        name: l.name,
        vfs: l.build.vfs,
        manifest: l.manifest,
      })),
      {
        resolveMap,
        names: vanillaNames,
        resolveVanillaTextureUrl: (relPath) =>
          buildResourceTextureUrls(relPath, settings.dataBase, settings.source).primary,
      }
    );
  }, [layers, resolveMap, vanillaNames, settings.dataBase, settings.source]);

  const normalTotalCount = analysis.counts.block + analysis.counts.item + analysis.counts.entity;

  const filteredEntries = useMemo(() => {
    const q = query.trim().toLowerCase().replace(/^minecraft:/, "");
    return analysis.entries.filter((entry) => {
      if (kindFilter === "all" && entry.kind === "texture") return false;
      if (kindFilter !== "all" && entry.kind !== kindFilter) return false;
      if (statusFilter !== "all" && entry.status !== statusFilter) return false;
      if (!q) return true;
      return (
        entry.id.toLowerCase().includes(q) ||
        entry.displayName.toLowerCase().includes(q) ||
        entry.sourcePackName.toLowerCase().includes(q) ||
        (entry.parentVanillaId || "").toLowerCase().includes(q) ||
        (entry.parentDisplayName || "").toLowerCase().includes(q) ||
        entry.texturePaths.some((tp) => tp.toLowerCase().includes(q)) ||
        Boolean(
          entry.variants?.some(
            (v) =>
              v.id.toLowerCase().includes(q) ||
              v.label.toLowerCase().includes(q) ||
              v.texturePath.toLowerCase().includes(q)
          )
        )
      );
    });
  }, [analysis.entries, kindFilter, statusFilter, query]);

  const activeEntry = useMemo<PackPreviewEntry | null>(() => {
    if (analysis.entries.length === 0) return null;
    const hit = analysis.entries.find((e) => e.key === selectedKey);
    if (hit) return hit;
    return filteredEntries[0] || analysis.entries[0] || null;
  }, [analysis.entries, filteredEntries, selectedKey]);

  useEffect(() => {
    setSelectedVariantKey("default");
    setTextureViewMode("3d");
  }, [activeEntry?.key]);

  const activeVariant: PackVariantOption | null = useMemo(() => {
    if (!activeEntry?.variants || selectedVariantKey === "default") return null;
    return activeEntry.variants.find((v) => v.key === selectedVariantKey) || null;
  }, [activeEntry, selectedVariantKey]);

  const renderCtx = useMemo<PackRenderContext>(
    () => ({
      dataBase: settings.dataBase,
      meta,
      source: settings.source,
      layeredVfs: analysis.layeredVfs,
    }),
    [settings.dataBase, meta, settings.source, analysis.layeredVfs]
  );

  // Sync interactive 3D viewer or 2D sprite preview for active entry (or active variant/state)
  useEffect(() => {
    const el = viewerContainerRef.current;
    viewerHandleRef.current?.dispose();
    viewerHandleRef.current = null;
    setSpritePreviewUrl("");
    setTextureHas3D(false);

    if (!activeEntry) {
      setViewerStatus("idle");
      return;
    }

    if (activeVariant) {
      const canVariant3D =
        activeEntry.kind === "entity" ||
        (activeEntry.kind === "block" && (Boolean(activeVariant.blockFaces) || Boolean(activeVariant.stateTargetTexPath)));

      if (!canVariant3D || textureViewMode === "2d") {
        let cancelled = false;
        setTextureHas3D(canVariant3D);
        setViewerStatus("loading");
        renderSpriteToPngDataUrl(activeVariant.spriteSource, 256)
          .then((url) => {
            if (cancelled) return;
            setSpritePreviewUrl(url);
            setViewerStatus("ready");
          })
          .catch(() => {
            if (!cancelled) setViewerStatus("unavailable");
          });
        return () => {
          cancelled = true;
        };
      }

      if (!el) return;
      let cancelled = false;
      let handle: InteractiveViewerHandle | null = null;
      setViewerStatus("loading");

      (async () => {
        const model = await resolveVariantSceneModel(activeEntry, activeVariant, renderCtx);
        if (cancelled) return;
        if (!model) {
          const url = await renderSpriteToPngDataUrl(activeVariant.spriteSource, 256);
          if (cancelled) return;
          setSpritePreviewUrl(url);
          setViewerStatus("ready");
          return;
        }
        setTextureHas3D(true);
        handle = mountInteractiveViewer(el, { initialSize: 280 });
        viewerHandleRef.current = handle;
        await handle.setModel(model);
        if (cancelled) {
          handle.dispose();
          viewerHandleRef.current = null;
          return;
        }
        handle.setAutoRotate(autoRotate);
        setViewerStatus("ready");
      })().catch((err) => {
        if (cancelled) return;
        console.error("[PackStudioPage] 变体预览渲染失败:", err);
        setViewerStatus("unavailable");
      });

      return () => {
        cancelled = true;
        viewerHandleRef.current = null;
        handle?.dispose();
      };
    }

    if (activeEntry.kind === "item" && activeEntry.spriteSource) {
      let cancelled = false;
      setViewerStatus("loading");
      renderSpriteToPngDataUrl(activeEntry.spriteSource, 256)
        .then((url) => {
          if (cancelled) return;
          setSpritePreviewUrl(url);
          setViewerStatus("ready");
        })
        .catch(() => {
          if (!cancelled) setViewerStatus("unavailable");
        });
      return () => {
        cancelled = true;
      };
    }

    const canTryTexture3D =
      activeEntry.kind === "texture" &&
      activeEntry.textureGroup === "blocks" &&
      Boolean(activeEntry.blockFaces || activeEntry.parentVanillaId);

    if (activeEntry.kind === "texture" && activeEntry.spriteSource && (!canTryTexture3D || textureViewMode === "2d")) {
      let cancelled = false;
      setTextureHas3D(canTryTexture3D);
      setViewerStatus("loading");
      renderSpriteToPngDataUrl(activeEntry.spriteSource, 256)
        .then((url) => {
          if (cancelled) return;
          setSpritePreviewUrl(url);
          setViewerStatus("ready");
        })
        .catch(() => {
          if (!cancelled) setViewerStatus("unavailable");
        });
      return () => {
        cancelled = true;
      };
    }

    if (!el) return;
    let cancelled = false;
    let handle: InteractiveViewerHandle | null = null;
    setViewerStatus("loading");

    (async () => {
      const model = await resolveEntrySceneModel(activeEntry, renderCtx);
      if (cancelled) return;
      if (!model) {
        const fallbackSrc = activeEntry.overrideTextureAsset || activeEntry.spriteSource;
        if (fallbackSrc) {
          const url = await renderSpriteToPngDataUrl(fallbackSrc, 256);
          if (cancelled) return;
          setSpritePreviewUrl(url);
          setViewerStatus("ready");
          return;
        }
        setViewerStatus("unavailable");
        return;
      }

      if (activeEntry.kind === "texture") {
        setTextureHas3D(true);
      }

      handle = mountInteractiveViewer(el, { initialSize: 280 });
      viewerHandleRef.current = handle;
      await handle.setModel(model);
      if (cancelled) {
        handle.dispose();
        viewerHandleRef.current = null;
        return;
      }
      handle.setAutoRotate(autoRotate);
      setViewerStatus("ready");
    })().catch((err) => {
      if (cancelled) return;
      console.error("[PackStudioPage] 预览渲染失败:", err);
      setViewerStatus("unavailable");
    });

    return () => {
      cancelled = true;
      viewerHandleRef.current = null;
      handle?.dispose();
    };
  }, [activeEntry, activeVariant, renderCtx, textureViewMode]);

  useEffect(() => {
    if (viewerStatus === "ready") {
      viewerHandleRef.current?.setAutoRotate(autoRotate);
    }
  }, [autoRotate, viewerStatus]);

  const handleFiles = async (fileList: FileList | File[]) => {
    const arr = Array.from(fileList);
    if (arr.length === 0) return;
    setParsing(true);
    try {
      const added: LoadedPackLayer[] = [];
      for (const file of arr) {
        const extracted = await extractUploadedPack(file);
        added.push(...extracted);
      }
      if (added.length > 0) {
        setLayers((prev) => [...prev, ...added]);
        showToast(`已导入 ${added.length} 个材质包层（纯浏览器本地内存解析）`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      showToast(`解析压缩包失败: ${msg}`);
    } finally {
      setParsing(false);
    }
  };

  const moveLayer = (index: number, delta: -1 | 1) => {
    setLayers((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  };

  const removeLayer = (id: string) => {
    setLayers((prev) => prev.filter((l) => l.id !== id));
    setCheckedKeys(new Set());
  };

  const handleExportSingle = async () => {
    if (!activeEntry) return;
    const safeId = activeEntry.id.replace(/[:/\\]+/g, "_");
    const suffix = activeVariant ? `-${activeVariant.key}` : "";
    let dataUrl = "";

    if (viewerHandleRef.current) {
      dataUrl = viewerHandleRef.current.snapshotPng(exportSize);
    } else if (activeVariant?.spriteSource) {
      dataUrl = await renderSpriteToPngDataUrl(activeVariant.spriteSource, exportSize);
    } else if (activeEntry.spriteSource) {
      dataUrl = await renderSpriteToPngDataUrl(activeEntry.spriteSource, exportSize);
    } else if (activeEntry.overrideTextureAsset) {
      dataUrl = await renderSpriteToPngDataUrl(activeEntry.overrideTextureAsset, exportSize);
    }

    if (!dataUrl) {
      showToast("当前条目暂无可导出的图像");
      return;
    }
    const a = document.createElement("a");
    a.href = dataUrl;
    a.download = `${safeId}${suffix}-${exportSize}px.png`;
    a.click();
    showToast(`已导出 ${safeId}${suffix}-${exportSize}px.png (${exportSize}×${exportSize})`);
  };

  const handleBatchExportZip = async () => {
    const targets =
      checkedKeys.size > 0
        ? analysis.entries.filter((e) => checkedKeys.has(e.key))
        : filteredEntries;
    if (targets.length === 0) {
      showToast("没有可导出的条目");
      return;
    }

    setExporting({ done: 0, total: targets.length });
    try {
      const rendered = await renderEntriesBatchToPngs(targets, exportSize, renderCtx, (done, total) => {
        setExporting({ done, total });
      });
      if (rendered.length === 0) {
        showToast("没有成功生成任何 PNG 图标");
        return;
      }
      const blob = buildIconsZipBlob(rendered);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `pack-icons-${exportSize}px.zip`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      showToast(`已打包导出 ${rendered.length} 张 ${exportSize}px 透明图标`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      showToast(`批量导出失败: ${msg}`);
    } finally {
      setExporting(null);
    }
  };

  const toggleCheck = (key: string) => {
    setCheckedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const vanillaCompareUrl = useMemo(() => {
    if (!activeEntry || !settings.dataBase) return "";
    if (activeEntry.kind === "texture") {
      if (!activeEntry.parentVanillaId) return "";
      const pKind =
        activeEntry.textureGroup === "entity"
          ? "entity"
          : activeEntry.textureGroup === "items"
            ? "item"
            : "block";
      return iconUrlFor(settings.dataBase, meta, resolveIndex, pKind, activeEntry.parentVanillaId, "128");
    }
    if (activeEntry.status !== "override") return "";
    return iconUrlFor(settings.dataBase, meta, resolveIndex, activeEntry.kind, activeEntry.id, "128");
  }, [activeEntry, settings.dataBase, meta, resolveIndex]);

  const batchTargetCount = checkedKeys.size > 0 ? checkedKeys.size : filteredEntries.length;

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
          <a className="mc-btn" href={`./banner.html${qs}`}>旗帜工坊</a>
          <a className="mc-btn" href={`./text.html${qs}`}>文本颜色代码</a>
          <a className="mc-btn" href={`./form.html${qs}`}>表单工坊</a>
          <a className="mc-btn active" href={`./pack.html${qs}`}>材质包工坊</a>
        </div>
        <span className="mc-box-sub">
          浏览器本地解压 .mcpack / .zip / .mcaddon · 多包叠加 3D 预览 · 批量导出透明 PNG
        </span>
      </div>

      {/* Drop Zone & Layer Stack Manager */}
      <section className="mc-box" style={{ marginBottom: 16 }}>
        <div className="mc-box-header">
          <h1 className="mc-box-title">自定义材质包 / Add-On 载入与叠放顺序</h1>
          <span className="mc-box-sub">
            {dataLoading ? "正在同步原版基准索引..." : "纯浏览器内存处理，不上传服务器 · 支持同时叠加多个材质包"}
          </span>
        </div>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDraggingOver(true);
          }}
          onDragLeave={() => setDraggingOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDraggingOver(false);
            if (e.dataTransfer.files?.length) {
              void handleFiles(e.dataTransfer.files);
            }
          }}
          style={{
            border: draggingOver ? "2px dashed #6cc349" : "2px dashed #555555",
            background: draggingOver ? "rgba(60, 133, 39, 0.16)" : "#a8a8a8",
            padding: "16px 14px",
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
          }}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
            <strong style={{ fontSize: 13 }}>
              {parsing ? "正在解压并索引材质包..." : "拖拽 .mcpack / .zip / .mcaddon 文件到此处，或点击右侧按钮选择文件"}
            </strong>
            <span style={{ fontSize: 12, color: "#3d3d3d" }}>
              自动识别顶层目录包装、blocks.json、terrain_texture / item_texture、.geo.json（1.8 / 1.12 / 1.16+）与 TGA/PNG 贴图
            </span>
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            <input
              ref={fileInputRef}
              type="file"
              accept=".mcpack,.zip,.mcaddon"
              multiple
              style={{ display: "none" }}
              onChange={(e) => {
                if (e.target.files?.length) {
                  void handleFiles(e.target.files);
                  e.target.value = "";
                }
              }}
            />
            <button
              type="button"
              className="mc-btn primary"
              disabled={parsing}
              onClick={() => fileInputRef.current?.click()}
            >
              选择材质包 (.mcpack / .zip)
            </button>
            {layers.length > 0 && (
              <button
                type="button"
                className="mc-btn danger"
                onClick={() => {
                  setLayers([]);
                  setSelectedKey("");
                  setCheckedKeys(new Set());
                }}
              >
                清空全部 ({layers.length})
              </button>
            )}
          </div>
        </div>

        {layers.length > 0 && (
          <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 6 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: "#333" }}>
              当前生效优先级（越靠前优先级越高，高优先级覆盖低优先级）：
            </div>
            {[...layers].reverse().map((layer, revIdx) => {
              const actualIdx = layers.length - 1 - revIdx;
              const isTop = actualIdx === layers.length - 1;
              const isBottom = actualIdx === 0;
              return (
                <div
                  key={layer.id}
                  className="mc-well"
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 10,
                    flexWrap: "wrap",
                    padding: "7px 10px",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                    <span
                      style={{
                        fontSize: 11,
                        fontWeight: 800,
                        padding: "2px 6px",
                        background: "#3c8527",
                        color: "#fff",
                        border: "1px solid #1b3e12",
                      }}
                    >
                      #{revIdx + 1}
                    </span>
                    <TexturePreviewThumb source={layer.build.packIconSource} alt={layer.name} size={32} />
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 800 }}>
                        {layer.name}{" "}
                        {layer.manifest?.version && (
                          <span style={{ fontWeight: 600, fontSize: 11, color: "#3b3b3b" }}>
                            v{layer.manifest.version}
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: 11, color: "#3d3d3d" }}>
                        {layer.fileName} · {layer.build.fileCount} 个文件
                        {layer.build.rootPrefix ? ` · 已剥离目录 ${layer.build.rootPrefix}/` : ""}
                      </div>
                    </div>
                  </div>

                  <div style={{ display: "inline-flex", gap: 4 }}>
                    <button
                      type="button"
                      className="mc-btn sm"
                      disabled={isTop}
                      onClick={() => moveLayer(actualIdx, 1)}
                      title="提高优先级"
                    >
                      ↑ 上移
                    </button>
                    <button
                      type="button"
                      className="mc-btn sm"
                      disabled={isBottom}
                      onClick={() => moveLayer(actualIdx, -1)}
                      title="降低优先级"
                    >
                      ↓ 下移
                    </button>
                    <button
                      type="button"
                      className="mc-btn sm danger"
                      onClick={() => removeLayer(layer.id)}
                    >
                      移除
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Main Two-Column Studio */}
      {layers.length === 0 ? (
        <div className="mc-box" style={{ textAlign: "center", padding: "36px 18px" }}>
          <div style={{ fontSize: 15, fontWeight: 800, marginBottom: 8 }}>
            尚未加载任何材质包或 Add-On
          </div>
          <div style={{ fontSize: 13, color: "#444", marginBottom: 14 }}>
            上传本地 `.mcpack` / `.zip` / `.mcaddon` 后，即可在此实时 3D 预览自定义模型与原版替换贴图，并一键导出 48–256px 透明 PNG 图标（支持批量 ZIP，直接用于服务器菜单与表单图标）。
          </div>
          <button type="button" className="mc-btn primary" disabled={parsing} onClick={() => fileInputRef.current?.click()}>
            选择本地材质包 (.mcpack / .zip / .mcaddon)
          </button>
        </div>
      ) : (
        <div className="mc-studio-grid" style={{ gridTemplateColumns: "minmax(340px, 460px) minmax(0, 1fr)" }}>
          {/* Left: Entry List & Filters */}
          <section className="mc-box">
            <div className="mc-box-header">
              <h2 className="mc-box-title">识别条目清单</h2>
              <span className="mc-box-sub">
                共 {normalTotalCount} 项（Add-On {analysis.counts.custom} · 原版替换 {analysis.counts.override}
                {analysis.counts.variantCount > 0 ? ` · 含 ${analysis.counts.variantCount} 个可切换状态/形态` : ""}）
              </span>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 10 }}>
              <input
                type="search"
                className="mc-input"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="搜索 ID / 名称 / 状态 / 来源包 / 贴图路径..."
              />

              <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                {(
                  [
                    ["all", `全部 (${normalTotalCount})`],
                    ["block", `方块 (${analysis.counts.block})`],
                    ["item", `物品 (${analysis.counts.item})`],
                    ["entity", `实体 (${analysis.counts.entity})`],
                    ...(analysis.counts.texture > 0
                      ? ([["texture", `其他贴图 (${analysis.counts.texture})`]] as const)
                      : []),
                  ] as const
                ).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    className={`mc-btn sm${kindFilter === k ? " active" : ""}`}
                    onClick={() => setKindFilter(k)}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 6, alignItems: "center" }}>
                <div style={{ display: "inline-flex", gap: 4, flexWrap: "wrap" }}>
                  {(
                    [
                      ["all", "全部来源"],
                      ["custom", "Add-On 新增"],
                      ["override", "原版覆盖"],
                      ["state", "状态/部件贴图"],
                    ] as const
                  ).map(([s, label]) => (
                    <button
                      key={s}
                      type="button"
                      className={`mc-btn sm${statusFilter === s ? " active" : ""}`}
                      onClick={() => setStatusFilter(s)}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div style={{ display: "inline-flex", gap: 4 }}>
                  <button
                    type="button"
                    className="mc-btn sm"
                    onClick={() => setCheckedKeys(new Set(filteredEntries.map((e) => e.key)))}
                  >
                    全选当前 ({filteredEntries.length})
                  </button>
                  {checkedKeys.size > 0 && (
                    <button
                      type="button"
                      className="mc-btn sm"
                      onClick={() => setCheckedKeys(new Set())}
                    >
                      清空勾选
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div
              className="mc-well"
              style={{
                maxHeight: 560,
                overflowY: "auto",
                display: "flex",
                flexDirection: "column",
                gap: 5,
                padding: 8,
              }}
            >
              {filteredEntries.length === 0 ? (
                <div style={{ textAlign: "center", padding: 24, fontSize: 12, color: "#333" }}>
                  当前筛选条件下暂无匹配条目
                </div>
              ) : (
                filteredEntries.map((entry) => {
                  const isActive = activeEntry?.key === entry.key;
                  const isChecked = checkedKeys.has(entry.key);
                  const thumbSource: TextureSource | undefined =
                    entry.spriteSource ||
                    entry.overrideTextureAsset ||
                    entry.entityModel?.textureAsset ||
                    (entry.blockFaces ? Object.values(entry.blockFaces)[0] : undefined);
                  const vanillaThumb =
                    settings.dataBase && entry.kind !== "texture" && entry.status === "override"
                      ? iconUrlFor(settings.dataBase, meta, resolveIndex, entry.kind, entry.id, "48")
                      : settings.dataBase && entry.kind === "texture" && entry.parentVanillaId
                        ? iconUrlFor(
                            settings.dataBase,
                            meta,
                            resolveIndex,
                            entry.textureGroup === "entity"
                              ? "entity"
                              : entry.textureGroup === "items"
                                ? "item"
                                : "block",
                            entry.parentVanillaId,
                            "48"
                          )
                        : "";
                  const badgeBg =
                    entry.status === "custom"
                      ? "#3b6ea5"
                      : entry.status === "override"
                        ? "#3c8527"
                        : "#7a6024";
                  const badgeText =
                    entry.status === "custom"
                      ? "Add-On"
                      : entry.status === "override"
                        ? "原版替换"
                        : "状态贴图";

                  return (
                    <div
                      key={entry.key}
                      onClick={() => setSelectedKey(entry.key)}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                        padding: "6px 8px",
                        background: isActive ? "#d9efd1" : "#c6c6c6",
                        border: isActive ? "2px solid #2a641c" : "2px solid #1f1f1f",
                        boxShadow: "inset 2px 2px 0 #f2f2f2, inset -2px -2px 0 #6b6b6b",
                        cursor: "pointer",
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onClick={(e) => e.stopPropagation()}
                        onChange={() => toggleCheck(entry.key)}
                        title="勾选加入批量导出列表"
                        style={{ flexShrink: 0, cursor: "pointer" }}
                      />
                      <TexturePreviewThumb
                        source={thumbSource || (vanillaThumb ? { kind: "url", url: vanillaThumb } : undefined)}
                        alt={entry.id}
                        size={34}
                      />
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                          <strong style={{ fontSize: 12 }}>{entry.displayName}</strong>
                          <span
                            style={{
                              fontSize: 10,
                              fontWeight: 700,
                              padding: "1px 5px",
                              background: badgeBg,
                              color: "#fff",
                            }}
                          >
                            {badgeText}
                          </span>
                          <span style={{ fontSize: 10, color: "#444", fontWeight: 700 }}>
                            {KIND_LABELS[entry.kind]}
                          </span>
                          {entry.variants && entry.variants.length > 0 && (
                            <span
                              style={{
                                fontSize: 10,
                                fontWeight: 700,
                                padding: "1px 5px",
                                background: "#4a4a4a",
                                color: "#ffd966",
                                border: "1px solid #222",
                              }}
                            >
                              +{entry.variants.length} {entry.kind === "entity" ? "形态" : "状态"}
                            </span>
                          )}
                        </div>
                        <div
                          style={{
                            fontSize: 11,
                            color: "#444",
                            whiteSpace: "nowrap",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                          }}
                        >
                          {entry.parentVanillaId
                            ? `所属：${entry.parentDisplayName || entry.parentVanillaId} (${entry.parentVanillaId}) · ${entry.sourcePackName}`
                            : `${entry.id} · ${entry.sourcePackName}`}
                        </div>
                      </div>
                      {vanillaThumb && (
                        <img
                          src={vanillaThumb}
                          alt="原版"
                          width={24}
                          height={24}
                          className="pixel"
                          title={entry.parentVanillaId ? `所属原版：${entry.parentVanillaId}` : "原版图标对照"}
                          style={{ opacity: 0.78, border: "1px solid #555", background: "#5a5a5a", flexShrink: 0 }}
                        />
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </section>

          {/* Right: Sticky 3D/2D Viewport & Export Workbench */}
          <section className="mc-sticky-col mc-box">
            <div className="mc-box-header">
              <h2 className="mc-box-title">
                {activeEntry ? `${activeEntry.displayName} (${KIND_LABELS[activeEntry.kind]})` : "3D / 图标预览台"}
              </h2>
              {activeEntry && (
                <CopyCode value={activeEntry.id} onToast={showToast} style={{ fontSize: 11 }} />
              )}
            </div>

            {activeEntry && (
              <>
                <div
                  style={{
                    position: "relative",
                    width: "100%",
                    height: 300,
                    background: "#1b1d20",
                    border: "2px solid #373737",
                    boxShadow: "inset 0 0 22px rgba(0, 0, 0, 0.6)",
                    overflow: "hidden",
                    marginBottom: 12,
                  }}
                >
                  <div
                    ref={viewerContainerRef}
                    style={{
                      width: "100%",
                      height: "100%",
                      touchAction: "none",
                      display: spritePreviewUrl ? "none" : "block",
                    }}
                  />

                  {spritePreviewUrl && (
                    <div
                      style={{
                        position: "absolute",
                        inset: 0,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <img
                        src={spritePreviewUrl}
                        alt={activeEntry.id}
                        width={160}
                        height={160}
                        className="pixel"
                        style={{ width: 160, height: 160, objectFit: "contain" }}
                      />
                    </div>
                  )}

                  {viewerStatus === "loading" && (
                    <div
                      style={{
                        position: "absolute",
                        inset: 0,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        color: "#d4d4d4",
                        fontSize: 13,
                        fontWeight: 700,
                        pointerEvents: "none",
                      }}
                    >
                      正在构建实时预览...
                    </div>
                  )}

                  {viewerStatus === "unavailable" && (
                    <div
                      style={{
                        position: "absolute",
                        inset: 0,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        color: "#bbb",
                        fontSize: 12,
                        padding: 16,
                        textAlign: "center",
                      }}
                    >
                      当前条目缺少可渲染几何或贴图数据（可尝试先连接原版 data 分支或补充对应 .geo.json）
                    </div>
                  )}

                  {viewerStatus === "ready" && spritePreviewUrl && textureHas3D && (
                    <div style={{ position: "absolute", top: 6, right: 6, display: "inline-flex", gap: 4 }}>
                      <button
                        type="button"
                        className="mc-btn sm primary"
                        onClick={() => setTextureViewMode("3d")}
                      >
                        切到 3D 预览
                      </button>
                    </div>
                  )}

                  {viewerStatus === "ready" && !spritePreviewUrl && (
                    <>
                      <div
                        style={{
                          position: "absolute",
                          left: 8,
                          bottom: 6,
                          fontSize: 11,
                          color: "rgba(255, 255, 255, 0.75)",
                          textShadow: "1px 1px 0 #000",
                          pointerEvents: "none",
                        }}
                      >
                        拖拽旋转 · 滚轮缩放
                      </div>
                      <div style={{ position: "absolute", top: 6, right: 6, display: "inline-flex", gap: 4 }}>
                        {textureHas3D && (
                          <button
                            type="button"
                            className="mc-btn sm"
                            onClick={() => setTextureViewMode("2d")}
                          >
                            切到 2D 贴图
                          </button>
                        )}
                        <button
                          type="button"
                          className={`mc-btn sm${autoRotate ? " active" : ""}`}
                          onClick={() => setAutoRotate((v) => !v)}
                        >
                          {autoRotate ? "停止旋转" : "自动旋转"}
                        </button>
                        <button
                          type="button"
                          className="mc-btn sm"
                          onClick={() => viewerHandleRef.current?.resetView()}
                        >
                          重置视角
                        </button>
                      </div>
                    </>
                  )}
                </div>

                {/* Variant / State / Baby Form Switcher */}
                {activeEntry.variants && activeEntry.variants.length > 0 && (
                  <div className="mc-well" style={{ marginBottom: 12 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap", fontSize: 12 }}>
                      <strong style={{ marginRight: 2 }}>
                        {activeEntry.kind === "entity" ? "形态 / 变体切换：" : "状态 / 部件切换："}
                      </strong>
                      <button
                        type="button"
                        className={`mc-btn sm${selectedVariantKey === "default" ? " active" : ""}`}
                        onClick={() => setSelectedVariantKey("default")}
                      >
                        {activeEntry.kind === "entity" && activeEntry.variants.some((v) => v.isBaby)
                          ? "成年 (默认)"
                          : "默认"}
                      </button>
                      {activeEntry.variants.map((v) => (
                        <button
                          key={v.key}
                          type="button"
                          className={`mc-btn sm${selectedVariantKey === v.key ? " active" : ""}`}
                          title={v.texturePath}
                          onClick={() => {
                            setSelectedVariantKey(v.key);
                            setTextureViewMode("3d");
                          }}
                        >
                          {v.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Vanilla vs Pack Comparison Banner */}
                {(vanillaCompareUrl || activeEntry.kind === "texture") && (
                  <div
                    className="mc-well"
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 12,
                      marginBottom: 12,
                      flexWrap: "wrap",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      {vanillaCompareUrl && (
                        <img
                          src={vanillaCompareUrl}
                          alt="原版外观"
                          width={48}
                          height={48}
                          className="pixel"
                          style={{ background: "#4b4b4b", border: "2px solid #222" }}
                        />
                      )}
                      <div style={{ fontSize: 12 }}>
                        {activeEntry.kind === "texture" ? (
                          <>
                            <strong>
                              {activeEntry.parentVanillaId
                                ? `所属原版条目：${activeEntry.parentDisplayName || activeEntry.parentVanillaId} (${activeEntry.parentVanillaId})`
                                : "状态 / 部件 / 帧动画贴图"}
                            </strong>
                            <div style={{ color: "#3d3d3d", fontSize: 11 }}>
                              {textureHas3D
                                ? "已按所属原版方块合成 3D 状态预览，也可随时切回 2D 原始贴图查看与导出"
                                : "该文件属于局部构件、破坏进度或动画序列帧贴图，按原版 2D 贴图预览"}
                            </div>
                          </>
                        ) : (
                          <>
                            <strong>原版参考图标（{activeEntry.id}）</strong>
                            <div style={{ color: "#3d3d3d", fontSize: 11 }}>
                              左侧为官方基岩版基准渲染，上方视口为材质包覆盖后的实时效果
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* Export Controls */}
                <div className="mc-well" style={{ marginBottom: 12 }}>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
                    <div style={{ display: "inline-flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                      <strong style={{ fontSize: 12 }}>导出分辨率：</strong>
                      {EXPORT_SIZES.map((sz) => (
                        <button
                          key={sz}
                          type="button"
                          className={`mc-btn sm${exportSize === sz ? " active" : ""}`}
                          onClick={() => setExportSize(sz)}
                        >
                          {sz}×{sz}
                        </button>
                      ))}
                    </div>

                    <div style={{ display: "inline-flex", gap: 6, flexWrap: "wrap" }}>
                      <button
                        type="button"
                        className="mc-btn primary"
                        disabled={viewerStatus !== "ready" || Boolean(exporting)}
                        onClick={() => void handleExportSingle()}
                      >
                        导出当前 PNG ({exportSize}px)
                      </button>
                      <button
                        type="button"
                        className="mc-btn"
                        disabled={batchTargetCount === 0 || Boolean(exporting)}
                        onClick={() => void handleBatchExportZip()}
                      >
                        {exporting
                          ? `正在导出 ${exporting.done}/${exporting.total}...`
                          : `批量导出 ZIP (${batchTargetCount} 项)`}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Metadata Table */}
                <div className="mc-table-wrap">
                  <table className="mc-table" style={{ fontSize: 12 }}>
                    <tbody>
                      <tr>
                        <td style={{ width: 96, fontWeight: 700 }}>条目标识</td>
                        <td><CopyCode value={activeEntry.id} onToast={showToast} /></td>
                      </tr>
                      <tr>
                        <td style={{ fontWeight: 700 }}>类型 / 状态</td>
                        <td>
                          {KIND_LABELS[activeEntry.kind]} · {STATUS_LABELS[activeEntry.status]}
                        </td>
                      </tr>
                      {activeEntry.parentVanillaId && (
                        <tr>
                          <td style={{ fontWeight: 700 }}>所属原版条目</td>
                          <td>
                            <CopyCode value={activeEntry.parentVanillaId} onToast={showToast} />
                            {activeEntry.parentDisplayName && (
                              <span style={{ marginLeft: 8, color: "#444" }}>{activeEntry.parentDisplayName}</span>
                            )}
                          </td>
                        </tr>
                      )}
                      <tr>
                        <td style={{ fontWeight: 700 }}>生效来源包</td>
                        <td>{activeEntry.sourcePackName}</td>
                      </tr>
                      {activeEntry.geoId && (
                        <tr>
                          <td style={{ fontWeight: 700 }}>几何模型 ID</td>
                          <td><CopyCode value={activeEntry.geoId} onToast={showToast} /></td>
                        </tr>
                      )}
                      {(activeVariant || activeEntry.texturePaths.length > 0) && (
                        <tr>
                          <td style={{ fontWeight: 700, verticalAlign: "top" }}>命中贴图路径</td>
                          <td>
                            <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                              {activeVariant ? (
                                <CopyCode value={activeVariant.texturePath} onToast={showToast} />
                              ) : (
                                activeEntry.texturePaths.map((tp) => (
                                  <CopyCode key={tp} value={tp} onToast={showToast} />
                                ))
                              )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>
        </div>
      )}
    </ClassicShell>
  );
}
