import React, { useEffect, useRef, useState } from "react";
import type { Block3DModel, Entity3DModel, TextureSource } from "@shulker-studio/bedrock-schema";
import type { InteractiveViewerHandle } from "@shulker-studio/bedrock-renderer";
import {
  type CdnSourceKey,
  type MetaLike,
  type ResolveIndex,
  buildResourceTextureUrls,
  dataPathUrl,
  fetchJsonOptional,
  getResourceTexturePaths,
  resolveDataPaths,
} from "../lib/cdn";

interface Mc3DViewerProps {
  cat: "item" | "block" | "entity";
  namespace: string;
  dataBase: string;
  meta: MetaLike | null;
  resolveIndex: ResolveIndex | null;
  source?: CdnSourceKey;
  onToast?: (msg: string) => void;
}

function resolveTextureSource(src: TextureSource, dataBase: string): TextureSource {
  if (src.kind !== "url") return src;
  const u = src.url.trim();
  if (/^(https?:|data:|\/)/i.test(u)) return src;
  return { kind: "url", url: dataPathUrl(dataBase, u) };
}

function rewriteBlockModelUrls(model: Block3DModel, dataBase: string): Block3DModel {
  const textures: Record<string, TextureSource> = {};
  for (const [k, src] of Object.entries(model.textures || {})) {
    textures[k] = resolveTextureSource(src, dataBase);
  }
  return { ...model, textures };
}

function rewriteEntityModelUrls(model: Entity3DModel, dataBase: string): Entity3DModel {
  return {
    ...model,
    textureAsset: resolveTextureSource(model.textureAsset, dataBase),
    overlayTextureAsset: model.overlayTextureAsset
      ? resolveTextureSource(model.overlayTextureAsset, dataBase)
      : undefined,
    cargoBlock: model.cargoBlock ? rewriteBlockModelUrls(model.cargoBlock, dataBase) : undefined,
  };
}

export function Mc3DViewer({
  cat,
  namespace,
  dataBase,
  meta,
  resolveIndex,
  source = "jsdmirror",
  onToast,
}: Mc3DViewerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const handleRef = useRef<InteractiveViewerHandle | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "unavailable">("loading");
  const [autoRotate, setAutoRotate] = useState(false);

  const isDistinctPlacedBlock = cat !== "entity" && Boolean(resolveIndex?.blocks.has(namespace));

  useEffect(() => {
    setAutoRotate(false);
  }, [cat, namespace]);

  useEffect(() => {
    if (status === "ready") {
      handleRef.current?.setAutoRotate(autoRotate);
    }
  }, [status, autoRotate]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !dataBase) {
      setStatus("unavailable");
      return;
    }

    let cancelled = false;
    let mountedHandle: InteractiveViewerHandle | null = null;
    setStatus("loading");

    (async () => {
      // 动态加载 @shulker-studio/bedrock-renderer，保证 Three.js 仅在用户主动打开 3D 预览时分包加载
      const rendererMod = await import("@shulker-studio/bedrock-renderer");
      if (cancelled) return;

      const paths = resolveDataPaths(meta);
      let model: Block3DModel | Entity3DModel | null = null;

      if (cat === "entity") {
        const entityUrl = dataPathUrl(
          dataBase,
          `${paths.models.entities}/${encodeURIComponent(namespace)}.json`
        );
        const rawEntity = await fetchJsonOptional<Entity3DModel>(entityUrl);
        if (rawEntity && rawEntity.type === "entity3d") {
          model = rewriteEntityModelUrls(rawEntity, dataBase);
        }
      } else {
        const blockUrl = dataPathUrl(
          dataBase,
          `${paths.models.blocks}/${encodeURIComponent(namespace)}.json`
        );
        const rawBlock = await fetchJsonOptional<Block3DModel>(blockUrl);
        if (rawBlock && rawBlock.type === "block3d") {
          model = rewriteBlockModelUrls(rawBlock, dataBase);
        } else {
          const faces = getResourceTexturePaths(resolveIndex, namespace);
          const hasBlockTex = cat === "block" || faces.some((f) => f.path.startsWith("textures/blocks/"));
          if (hasBlockTex && faces.length > 0) {
            const faceTextures: Record<string, string> = {};
            for (const f of faces) {
              const urls = buildResourceTextureUrls(f.path, dataBase, source);
              if (urls.primary) faceTextures[f.key] = urls.primary;
            }
            if (Object.keys(faceTextures).length > 0) {
              model = rendererMod.createStandardCubeModel(namespace, faceTextures);
            }
          }
        }
      }

      if (cancelled) return;
      if (!model) {
        setStatus("unavailable");
        return;
      }

      mountedHandle = rendererMod.mountInteractiveViewer(el, { initialSize: 220 });
      handleRef.current = mountedHandle;
      await mountedHandle.setModel(model);
      if (cancelled) {
        mountedHandle.dispose();
        handleRef.current = null;
        return;
      }
      setStatus("ready");
    })().catch((err) => {
      if (cancelled) return;
      console.error("[Mc3DViewer] 3D 预览加载失败:", err);
      setStatus("unavailable");
    });

    return () => {
      cancelled = true;
      handleRef.current = null;
      mountedHandle?.dispose();
    };
  }, [cat, namespace, dataBase, meta, resolveIndex, source]);

  return (
    <div
      style={{
        position: "relative",
        width: "100%",
        height: 220,
        background: "#1b1d20",
        border: "2px solid #373737",
        boxShadow: "inset 0 0 18px rgba(0, 0, 0, 0.55)",
        overflow: "hidden",
      }}
    >
      <div ref={containerRef} style={{ width: "100%", height: "100%", touchAction: "none" }} />

      {status === "loading" && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: "#d4d4d4",
            fontSize: 12,
            fontWeight: 700,
            pointerEvents: "none",
          }}
        >
          正在加载 3D 模型...
        </div>
      )}

      {status === "unavailable" && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: "#aaa",
            fontSize: 12,
            pointerEvents: "none",
          }}
        >
          当前条目暂无可用 3D 模型，请参考上方预渲染图标
        </div>
      )}

      {status === "ready" && (
        <>
          {isDistinctPlacedBlock && (
            <div
              title="该方块放置态 3D 外观与物品栏图标不同，当前预览的是放置态模型"
              style={{
                position: "absolute",
                top: 6,
                left: 8,
                padding: "2px 6px",
                fontSize: 11,
                fontWeight: 700,
                color: "#fff2a8",
                background: "rgba(24, 24, 24, 0.78)",
                border: "1px solid #4f4f4f",
                pointerEvents: "none",
              }}
            >
              放置态 3D 模型
            </div>
          )}
          <div
            style={{
              position: "absolute",
              left: 8,
              bottom: 6,
              fontSize: 11,
              color: "rgba(255, 255, 255, 0.72)",
              textShadow: "1px 1px 0 #000",
              pointerEvents: "none",
            }}
          >
            拖拽旋转 · 滚轮缩放
          </div>
          <div
            style={{
              position: "absolute",
              top: 6,
              right: 6,
              display: "inline-flex",
              gap: 4,
              flexWrap: "wrap",
              justifyContent: "flex-end",
            }}
          >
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
              onClick={() => {
                const dataUrl = handleRef.current?.snapshotPng(256);
                if (!dataUrl) return;
                const a = document.createElement("a");
                a.href = dataUrl;
                a.download = `${namespace}-3d.png`;
                a.click();
                onToast?.(`已导出 ${namespace}-3d.png (256×256)`);
              }}
            >
              导出 PNG
            </button>
            <button
              type="button"
              className="mc-btn sm"
              onClick={() => handleRef.current?.resetView()}
            >
              重置视角
            </button>
          </div>
        </>
      )}
    </div>
  );
}
