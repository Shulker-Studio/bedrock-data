import * as THREE from "three";
import type { Block3DModel, Entity3DModel } from "../schema/index.ts";
import { buildBlockGroup } from "./buildBlock.ts";
import { buildEntityGroup } from "./buildEntity.ts";
import { applyMinecraftShading, type ShadeableMeshEntry } from "./shading.ts";
import { TextureCache } from "./textureCache.ts";

export function createOffscreenRenderer(canvas: HTMLCanvasElement, size: number): THREE.WebGLRenderer {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    preserveDrawingBuffer: true,
  });
  renderer.setSize(size, size, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  return renderer;
}

/**
 * Renders a `Block3DModel` or `Entity3DModel` once at the primary canvas size, then
 * downscales directly from the live canvas in the same call for every requested size.
 */
export async function renderSceneToPngs(
  renderer: THREE.WebGLRenderer,
  textureCache: TextureCache,
  model: Block3DModel | Entity3DModel,
  sizes: number[]
): Promise<Record<number, string>> {
  const scene = new THREE.Scene();
  const primaryCanvas = renderer.domElement;
  const primarySize = primaryCanvas.width;

  let camera: THREE.OrthographicCamera;
  let disposeScene: () => void;

  if (model.type === "entity3d") {
    const built = await buildEntityGroup(model, textureCache);
    scene.add(built.root);
    applyMinecraftShading(built.shadeEntries, scene);

    const maxSpan = Math.max(built.boundingSize.x, built.boundingSize.y, 8);
    const frustum = maxSpan * 0.5 * 1.14;
    camera = new THREE.OrthographicCamera(-frustum, frustum, frustum, -frustum, 0.1, 1000);
    camera.position.set(0, 0, Math.max(200, built.boundingSize.z * 3 + 50));
    camera.lookAt(0, 0, 0);
    disposeScene = built.dispose;
  } else {
    const built = await buildBlockGroup(model, textureCache);
    scene.add(built.root);
    applyMinecraftShading(built.shadeEntries, scene);

    const frustum = 8.4;
    camera = new THREE.OrthographicCamera(-frustum, frustum, frustum, -frustum, 0.1, 200);
    camera.position.set(0, 0, 50);
    camera.lookAt(0, 0, 0);
    disposeScene = built.dispose;
  }

  renderer.setClearColor(0x000000, 0);
  renderer.clear();
  renderer.render(scene, camera);
  disposeScene();

  const out: Record<number, string> = {};
  const uniqueSizes = [...new Set(sizes)].sort((a, b) => b - a);
  const primaryBase64 = primaryCanvas.toDataURL("image/png").split(",")[1];

  for (const s of uniqueSizes) {
    if (s === primarySize) {
      out[s] = primaryBase64;
      continue;
    }
    const c = document.createElement("canvas");
    c.width = s;
    c.height = s;
    const ctx = c.getContext("2d")!;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(primaryCanvas, 0, 0, s, s);
    out[s] = c.toDataURL("image/png").split(",")[1];
  }

  return out;
}

export interface InteractiveViewerOptions {
  background?: number | null;
  initialSize?: number;
}

export interface InteractiveViewerHandle {
  setModel(model: Block3DModel | Entity3DModel): Promise<void>;
  setAutoRotate(enabled: boolean): void;
  snapshotPng(size?: number): string;
  resetView(): void;
  dispose(): void;
}

export function mountInteractiveViewer(
  container: HTMLElement,
  options: InteractiveViewerOptions = {}
): InteractiveViewerHandle {
  const initialSize = options.initialSize ?? Math.max(128, Math.min(container.clientWidth || 256, container.clientHeight || 256));
  const canvas = document.createElement("canvas");
  canvas.style.width = "100%";
  canvas.style.height = "100%";
  canvas.style.display = "block";
  canvas.style.cursor = "grab";
  container.appendChild(canvas);

  const renderer = new THREE.WebGLRenderer({
    canvas,
    alpha: options.background === undefined || options.background === null,
    antialias: true,
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  if (typeof options.background === "number") {
    renderer.setClearColor(options.background, 1);
  } else {
    renderer.setClearColor(0x000000, 0);
  }

  const scene = new THREE.Scene();
  const orbitGroup = new THREE.Group();
  scene.add(orbitGroup);

  const textureCache = new TextureCache();
  let camera = new THREE.OrthographicCamera(-8.4, 8.4, 8.4, -8.4, 0.1, 1000);
  camera.position.set(0, 0, 100);
  camera.lookAt(0, 0, 0);

  let currentDispose: (() => void) | null = null;
  let currentEntries: ShadeableMeshEntry[] = [];
  let zoom = 1;
  let baseFrustum = 8.4;
  let dragging = false;
  let lastX = 0;
  let lastY = 0;
  let disposed = false;
  let autoRotate = false;
  let rafId: number | null = null;
  let lastFrameTs = 0;

  const updateFrustum = () => {
    const w = Math.max(1, container.clientWidth || initialSize);
    const h = Math.max(1, container.clientHeight || initialSize);
    const aspect = w / h;
    const f = baseFrustum / zoom;
    camera.left = -f * aspect;
    camera.right = f * aspect;
    camera.top = f;
    camera.bottom = -f;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
  };

  const renderFrame = () => {
    if (disposed) return;
    if (currentEntries.length > 0) {
      applyMinecraftShading(currentEntries, scene);
    }
    renderer.render(scene, camera);
  };

  const stopAutoRotateLoop = () => {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    lastFrameTs = 0;
  };

  const tickAutoRotate = (ts: number) => {
    if (disposed || !autoRotate) {
      stopAutoRotateLoop();
      return;
    }
    if (lastFrameTs > 0 && !dragging) {
      const dt = Math.min(0.1, Math.max(0, (ts - lastFrameTs) / 1000));
      orbitGroup.rotation.y += dt * 0.75;
      renderFrame();
    }
    lastFrameTs = ts;
    rafId = requestAnimationFrame(tickAutoRotate);
  };

  const onPointerDown = (e: PointerEvent) => {
    dragging = true;
    lastX = e.clientX;
    lastY = e.clientY;
    canvas.style.cursor = "grabbing";
    canvas.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: PointerEvent) => {
    if (!dragging) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
    orbitGroup.rotation.y += dx * 0.012;
    orbitGroup.rotation.x = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, orbitGroup.rotation.x + dy * 0.012));
    renderFrame();
  };

  const onPointerUp = (e: PointerEvent) => {
    if (!dragging) return;
    dragging = false;
    canvas.style.cursor = "grab";
    if (canvas.hasPointerCapture(e.pointerId)) {
      canvas.releasePointerCapture(e.pointerId);
    }
  };

  const onWheel = (e: WheelEvent) => {
    e.preventDefault();
    const factor = e.deltaY > 0 ? 0.9 : 1.1;
    zoom = Math.max(0.4, Math.min(3.0, zoom * factor));
    updateFrustum();
    renderFrame();
  };

  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerUp);
  canvas.addEventListener("pointercancel", onPointerUp);
  canvas.addEventListener("wheel", onWheel, { passive: false });

  const resizeObserver = typeof ResizeObserver !== "undefined"
    ? new ResizeObserver(() => {
        updateFrustum();
        renderFrame();
      })
    : null;
  resizeObserver?.observe(container);
  updateFrustum();

  return {
    async setModel(model: Block3DModel | Entity3DModel) {
      if (disposed) return;
      currentDispose?.();
      orbitGroup.clear();
      orbitGroup.rotation.set(0, 0, 0);
      zoom = 1;

      if (model.type === "entity3d") {
        const built = await buildEntityGroup(model, textureCache);
        if (disposed) {
          built.dispose();
          return;
        }
        orbitGroup.add(built.root);
        currentEntries = built.shadeEntries;
        currentDispose = built.dispose;
        baseFrustum = Math.max(built.boundingSize.x, built.boundingSize.y, 8) * 0.5 * 1.14;
        camera.position.set(0, 0, Math.max(200, built.boundingSize.z * 3 + 50));
      } else {
        const built = await buildBlockGroup(model, textureCache);
        if (disposed) {
          built.dispose();
          return;
        }
        orbitGroup.add(built.root);
        currentEntries = built.shadeEntries;
        currentDispose = built.dispose;
        baseFrustum = 8.4;
        camera.position.set(0, 0, 50);
      }

      updateFrustum();
      renderFrame();
    },
    setAutoRotate(enabled: boolean) {
      if (disposed) return;
      autoRotate = Boolean(enabled);
      if (autoRotate) {
        if (rafId === null) {
          lastFrameTs = 0;
          rafId = requestAnimationFrame(tickAutoRotate);
        }
      } else {
        stopAutoRotateLoop();
      }
    },
    snapshotPng(size = 256): string {
      if (disposed) return "";
      const targetSize = Math.max(16, Math.min(2048, Math.round(size)));
      const f = baseFrustum / zoom;
      try {
        camera.left = -f;
        camera.right = f;
        camera.top = f;
        camera.bottom = -f;
        camera.updateProjectionMatrix();
        renderer.setPixelRatio(1);
        renderer.setSize(targetSize, targetSize, false);
        if (typeof options.background !== "number") {
          renderer.setClearColor(0x000000, 0);
        }
        renderer.clear();
        renderFrame();
        return canvas.toDataURL("image/png");
      } finally {
        updateFrustum();
        renderFrame();
      }
    },
    resetView() {
      orbitGroup.rotation.set(0, 0, 0);
      zoom = 1;
      updateFrustum();
      renderFrame();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      autoRotate = false;
      stopAutoRotateLoop();
      resizeObserver?.disconnect();
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointercancel", onPointerUp);
      canvas.removeEventListener("wheel", onWheel);
      currentDispose?.();
      textureCache.dispose();
      renderer.dispose();
      canvas.remove();
    },
  };
}
