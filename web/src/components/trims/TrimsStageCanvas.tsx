import React, { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import * as THREE from "three";
import {
  BANNER_COLOR_HEX,
  type BannerState,
  DEFAULT_LEATHER_DYE,
  NON_TRIMMABLE_WEARABLES,
} from "@shulker-studio/bedrock-codec";
import {
  type DataPaths,
  type OverlayManifest,
  type Trims3dManifest,
  type Trims3dPalettes,
  iconDirFor,
} from "../../lib/cdn";
import {
  type BodyMode,
  type BoxSpec,
  type OffhandKind,
  POSES,
  POSE_BY_ID,
  type PieceState,
  SPECIAL_BY_ID,
  type SlotKey,
  loadImage,
  resolvePaletteName,
  tintBedrockLeather,
} from "./trimsConstants";

export interface TrimsStageCanvasHandle {
  exportPng: () => void;
  setViewAngle: (rotY: number, rotX: number) => void;
}

interface TrimsStageCanvasProps {
  isEmbed: boolean;
  trims3d: Trims3dManifest | null;
  trims3dBase: string;
  palettesData: Trims3dPalettes | null;
  overlays: OverlayManifest | null;
  uiBase: string;
  dataBase: string;
  dataPaths: DataPaths | null;
  bodyMode: BodyMode;
  pose: string;
  customSkinUrl: string | null;
  skinOverlay: boolean;
  enchanted: boolean;
  autoRotate: boolean;
  pieces: Record<SlotKey, PieceState>;
  offhand: OffhandKind;
  offhandBanner: BannerState;
  onExportSuccess?: () => void;
}

function sliceFaceToCanvas(
  source: CanvasImageSource,
  u: number,
  v: number,
  w: number,
  h: number,
  mirrorX = false
): HTMLCanvasElement | null {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  const ctx = c.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;
  ctx.save();
  if (mirrorX) {
    ctx.translate(c.width, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(source, u, v, w, h, 0, 0, c.width, c.height);
  ctx.restore();
  const data = ctx.getImageData(0, 0, c.width, c.height).data;
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] > 0) return c;
  }
  return null;
}

function disposeGroup(group: THREE.Group) {
  while (group.children.length > 0) {
    const child = group.children[0];
    group.remove(child);
    child.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      obj.geometry.dispose();
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if ("map" in m && m.map instanceof THREE.Texture) m.map.dispose();
        if (m instanceof THREE.ShaderMaterial && m.uniforms?.uMap?.value instanceof THREE.Texture) {
          m.uniforms.uMap.value.dispose();
        }
        m.dispose();
      }
    });
  }
}

export const TrimsStageCanvas = forwardRef<TrimsStageCanvasHandle, TrimsStageCanvasProps>(
  function TrimsStageCanvas(
    {
      isEmbed,
      trims3d,
      trims3dBase,
      palettesData,
      overlays,
      uiBase,
      dataBase,
      dataPaths,
      bodyMode,
      pose,
      customSkinUrl,
      skinOverlay,
      enchanted,
      autoRotate,
      pieces,
      offhand,
      offhandBanner,
      onExportSuccess,
    },
    ref
  ) {
    const stageRef = useRef<HTMLDivElement | null>(null);
    const threeRef = useRef<{
      renderer: THREE.WebGLRenderer;
      scene: THREE.Scene;
      camera: THREE.PerspectiveCamera;
      modelRoot: THREE.Group;
      glintTex: THREE.Texture | null;
      glintTime: { value: number };
      rotY: number;
      rotX: number;
      zoom: number;
      autoRotate: boolean;
      dragging: boolean;
    } | null>(null);

    useImperativeHandle(
      ref,
      () => ({
        exportPng: () => {
          const ctx = threeRef.current;
          if (!ctx) return;
          const { renderer, scene, camera } = ctx;
          const oldAspect = camera.aspect;
          const oldPr = renderer.getPixelRatio();
          renderer.setPixelRatio(1);
          camera.aspect = 640 / 800;
          camera.updateProjectionMatrix();
          renderer.setSize(640, 800, false);
          renderer.render(scene, camera);
          const dataUrl = renderer.domElement.toDataURL("image/png");
          renderer.setPixelRatio(oldPr);
          camera.aspect = oldAspect;
          camera.updateProjectionMatrix();
          if (stageRef.current) {
            renderer.setSize(stageRef.current.clientWidth || 360, stageRef.current.clientHeight || 410, false);
          }
          const a = document.createElement("a");
          a.download = `bedrock-armor-${bodyMode}.png`;
          a.href = dataUrl;
          a.click();
          onExportSuccess?.();
        },
        setViewAngle: (rotY: number, rotX: number) => {
          if (threeRef.current) {
            threeRef.current.rotY = rotY;
            threeRef.current.rotX = rotX;
          }
        },
      }),
      [bodyMode, onExportSuccess]
    );

    useEffect(() => {
      if (threeRef.current) threeRef.current.autoRotate = autoRotate;
    }, [autoRotate]);

    // Mount Three.js renderer once
    useEffect(() => {
      const host = stageRef.current;
      if (!host) return;
      const renderer = new THREE.WebGLRenderer({ antialias: false, alpha: true, preserveDrawingBuffer: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setClearColor(0x000000, 0);
      renderer.outputColorSpace = THREE.SRGBColorSpace;

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(34, (host.clientWidth || 360) / (host.clientHeight || 410), 0.1, 200);
      camera.position.set(0, 0.5, 66);
      camera.lookAt(0, 0, 0);

      const amb = new THREE.AmbientLight(0xffffff, 1.45);
      const key = new THREE.DirectionalLight(0xffffff, 1.15);
      key.position.set(22, 34, 28);
      const rim = new THREE.DirectionalLight(0xdbeafe, 0.45);
      rim.position.set(-20, 10, -24);
      scene.add(amb, key, rim);

      const modelRoot = new THREE.Group();
      scene.add(modelRoot);

      host.innerHTML = "";
      host.appendChild(renderer.domElement);

      const ctx = {
        renderer,
        scene,
        camera,
        modelRoot,
        glintTex: null as THREE.Texture | null,
        glintTime: { value: 0 },
        rotY: -0.45,
        rotX: 0.14,
        zoom: 1,
        autoRotate,
        dragging: false,
      };
      threeRef.current = ctx;

      const resize = () => {
        const w = Math.max(80, host.clientWidth || 360);
        const h = Math.max(80, host.clientHeight || 410);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
      };
      resize();
      const ro = new ResizeObserver(resize);
      ro.observe(host);

      let lastX = 0;
      let lastY = 0;
      const onDown = (e: PointerEvent) => {
        ctx.dragging = true;
        lastX = e.clientX;
        lastY = e.clientY;
        host.setPointerCapture?.(e.pointerId);
      };
      const onMove = (e: PointerEvent) => {
        if (!ctx.dragging) return;
        ctx.rotY += (e.clientX - lastX) * 0.012;
        ctx.rotX = Math.max(-0.9, Math.min(0.85, ctx.rotX + (e.clientY - lastY) * 0.01));
        lastX = e.clientX;
        lastY = e.clientY;
      };
      const onUp = () => {
        ctx.dragging = false;
      };
      const onWheel = (e: WheelEvent) => {
        e.preventDefault();
        ctx.zoom = Math.max(0.65, Math.min(1.65, ctx.zoom - e.deltaY * 0.001));
      };
      host.addEventListener("pointerdown", onDown);
      host.addEventListener("pointermove", onMove);
      host.addEventListener("pointerup", onUp);
      host.addEventListener("pointercancel", onUp);
      host.addEventListener("wheel", onWheel, { passive: false });

      let rafId = 0;
      const startTs = performance.now();
      const tick = () => {
        if (ctx.autoRotate && !ctx.dragging) ctx.rotY += 0.007;
        modelRoot.rotation.y = ctx.rotY;
        modelRoot.rotation.x = ctx.rotX;
        modelRoot.scale.setScalar(ctx.zoom);
        ctx.glintTime.value = (performance.now() - startTs) * 0.001;
        renderer.render(scene, camera);
        rafId = requestAnimationFrame(tick);
      };
      rafId = requestAnimationFrame(tick);

      return () => {
        cancelAnimationFrame(rafId);
        ro.disconnect();
        host.removeEventListener("pointerdown", onDown);
        host.removeEventListener("pointermove", onMove);
        host.removeEventListener("pointerup", onUp);
        host.removeEventListener("pointercancel", onUp);
        host.removeEventListener("wheel", onWheel);
        disposeGroup(modelRoot);
        renderer.dispose();
      };
    }, []);

    // Rebuild 3D model when loadout changes
    useEffect(() => {
      const ctx = threeRef.current;
      if (!ctx || !trims3d || !palettesData || !overlays || !uiBase) return;
      let cancelled = false;

      const recolorTrim = (trimImg: HTMLImageElement, palName: string): HTMLCanvasElement => {
        const c = document.createElement("canvas");
        c.width = trimImg.width;
        c.height = trimImg.height;
        const g = c.getContext("2d")!;
        g.drawImage(trimImg, 0, 0);
        const imgData = g.getImageData(0, 0, c.width, c.height);
        const d = imgData.data;
        const key = palettesData.key;
        const target = palettesData.palettes[palName] || key;
        const count = Math.min(key.length, target.length);
        const exact = new Map<number, [number, number, number]>();
        for (let i = 0; i < count; i++) exact.set((key[i][0] << 16) | (key[i][1] << 8) | key[i][2], target[i]);
        for (let o = 0; o < d.length; o += 4) {
          if (d[o + 3] === 0) continue;
          const r = d[o], gr = d[o + 1], b = d[o + 2];
          let m = exact.get((r << 16) | (gr << 8) | b);
          if (!m && count > 0) {
            let best = 0;
            let bestDist = Infinity;
            for (let i = 0; i < count; i++) {
              const dr = r - key[i][0];
              const dg = gr - key[i][1];
              const db = b - key[i][2];
              const dist = dr * dr + dg * dg + db * db;
              if (dist < bestDist) {
                bestDist = dist;
                best = i;
              }
            }
            m = target[best];
          }
          if (m) {
            d[o] = m[0];
            d[o + 1] = m[1];
            d[o + 2] = m[2];
          }
        }
        g.putImageData(imgData, 0, 0);
        return c;
      };

      const makeFaceMat = (canvas: HTMLCanvasElement | null, ench: boolean) => {
        if (!canvas) return new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, visible: false });
        const tex = new THREE.CanvasTexture(canvas);
        tex.magFilter = THREE.NearestFilter;
        tex.minFilter = THREE.NearestFilter;
        tex.generateMipmaps = false;

        if (ench && ctx.glintTex) {
          tex.colorSpace = THREE.NoColorSpace;
          return new THREE.ShaderMaterial({
            side: THREE.DoubleSide,
            uniforms: {
              uMap: { value: tex },
              uGlint: { value: ctx.glintTex },
              uTime: ctx.glintTime,
            },
            vertexShader: `
              varying vec2 vUv;
              varying vec3 vNormalView;
              varying vec3 vObjPos;
              void main() {
                vUv = uv;
                vNormalView = normalize(normalMatrix * normal);
                vec4 worldPos = modelMatrix * vec4(position, 1.0);
                vObjPos = worldPos.xyz;
                gl_Position = projectionMatrix * viewMatrix * worldPos;
              }
            `,
            fragmentShader: `
              uniform sampler2D uMap;
              uniform sampler2D uGlint;
              uniform float uTime;
              varying vec2 vUv;
              varying vec3 vNormalView;
              varying vec3 vObjPos;
              void main() {
                vec4 texel = texture2D(uMap, vUv);
                if (texel.a < 0.5) discard;
                vec3 n = normalize(gl_FrontFacing ? vNormalView : -vNormalView);
                float diff1 = max(dot(n, normalize(vec3(0.45, 0.72, 0.58))), 0.0);
                float diff2 = max(dot(n, normalize(vec3(-0.55, 0.28, -0.65))), 0.0);
                float light = clamp(0.62 + diff1 * 0.42 + diff2 * 0.16, 0.45, 1.12);
                vec3 lit = clamp(texel.rgb * light, 0.0, 1.0);

                vec2 p = vec2(vObjPos.x + vObjPos.z * 0.65, vObjPos.y) * 0.045;
                vec2 uvA = vec2(p.x * 0.82 - p.y * 0.57 + uTime * 0.24, p.x * 0.57 + p.y * 0.82 + uTime * 0.14);
                vec2 uvB = vec2(p.x * 0.68 + p.y * 0.73 - uTime * 0.18, -p.x * 0.73 + p.y * 0.68 + uTime * 0.22);
                vec3 gA = texture2D(uGlint, uvA).rgb;
                vec3 gB = texture2D(uGlint, uvB).rgb;
                vec3 glint = gA * 0.62 + gB * 0.42;

                vec3 outColor = 1.0 - (1.0 - lit) * (1.0 - clamp(glint, 0.0, 1.0));
                gl_FragColor = vec4(outColor, 1.0);
              }
            `,
          });
        }

        tex.colorSpace = THREE.SRGBColorSpace;
        return new THREE.MeshLambertMaterial({ map: tex, alphaTest: 0.5, transparent: false, side: THREE.DoubleSide });
      };

      const createBox = (src: CanvasImageSource, s: BoxSpec) => {
        const uw = s.uw ?? s.w;
        const uh = s.uh ?? s.h;
        const ud = s.ud ?? s.d;
        const mx = Boolean(s.mirrorX);
        const rightUv = mx ? [s.u + ud + uw, s.v + ud, ud, uh] : [s.u, s.v + ud, ud, uh];
        const leftUv = mx ? [s.u, s.v + ud, ud, uh] : [s.u + ud + uw, s.v + ud, ud, uh];
        const faces = [
          leftUv,
          rightUv,
          [s.u + ud, s.v, uw, ud],
          [s.u + ud + uw, s.v, uw, ud],
          [s.u + ud, s.v + ud, uw, uh],
          [s.u + ud + uw + ud, s.v + ud, uw, uh],
        ];
        const mats = faces.map(([fu, fv, fw, fh]) =>
          makeFaceMat(sliceFaceToCanvas(src, fu, fv, fw, fh, mx), Boolean(s.enchanted))
        );
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(s.w, s.h, s.d), mats);
        mesh.position.set(s.x, -s.y, s.z);
        return mesh;
      };

      const createExtrudedItemMesh = (src: HTMLImageElement, size = 7.6, depth = 0.55) => {
        const grid = 16;
        const c = document.createElement("canvas");
        c.width = grid;
        c.height = grid;
        const g = c.getContext("2d")!;
        g.imageSmoothingEnabled = false;
        g.drawImage(src, 0, 0, grid, grid);
        const data = g.getImageData(0, 0, grid, grid).data;

        const isOpaque = (x: number, y: number) => {
          if (x < 0 || x >= grid || y < 0 || y >= grid) return false;
          return data[(y * grid + x) * 4 + 3] >= 128;
        };

        const positions: number[] = [];
        const normals: number[] = [];
        const colors: number[] = [];
        const col = new THREE.Color();
        const px = size / grid;
        const hz = depth / 2;

        const pushQuad = (
          v0: [number, number, number],
          v1: [number, number, number],
          v2: [number, number, number],
          v3: [number, number, number],
          n: [number, number, number],
          r: number,
          gr: number,
          b: number
        ) => {
          col.setRGB(r / 255, gr / 255, b / 255, THREE.SRGBColorSpace);
          for (const v of [v0, v1, v2, v0, v2, v3]) {
            positions.push(v[0], v[1], v[2]);
            normals.push(n[0], n[1], n[2]);
            colors.push(col.r, col.g, col.b);
          }
        };

        for (let iy = 0; iy < grid; iy++) {
          for (let ix = 0; ix < grid; ix++) {
            if (!isOpaque(ix, iy)) continue;
            const idx = (iy * grid + ix) * 4;
            const r = data[idx], gr = data[idx + 1], b = data[idx + 2];
            const x0 = (ix - grid / 2) * px;
            const x1 = x0 + px;
            const y1 = (grid / 2 - iy) * px + size * 0.22;
            const y0 = y1 - px;

            pushQuad([x0, y0, hz], [x1, y0, hz], [x1, y1, hz], [x0, y1, hz], [0, 0, 1], r, gr, b);
            pushQuad([x1, y0, -hz], [x0, y0, -hz], [x0, y1, -hz], [x1, y1, -hz], [0, 0, -1], r, gr, b);

            if (!isOpaque(ix - 1, iy)) {
              pushQuad([x0, y0, -hz], [x0, y0, hz], [x0, y1, hz], [x0, y1, -hz], [-1, 0, 0], r, gr, b);
            }
            if (!isOpaque(ix + 1, iy)) {
              pushQuad([x1, y0, hz], [x1, y0, -hz], [x1, y1, -hz], [x1, y1, hz], [1, 0, 0], r, gr, b);
            }
            if (!isOpaque(ix, iy - 1)) {
              pushQuad([x0, y1, hz], [x1, y1, hz], [x1, y1, -hz], [x0, y1, -hz], [0, 1, 0], r, gr, b);
            }
            if (!isOpaque(ix, iy + 1)) {
              pushQuad([x0, y0, -hz], [x1, y0, -hz], [x1, y0, hz], [x0, y0, hz], [0, -1, 0], r, gr, b);
            }
          }
        }

        const geo = new THREE.BufferGeometry();
        geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
        geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
        geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
        const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
        return new THREE.Mesh(geo, mat);
      };

      const pivot = (px: number, py: number, pz: number, rx = 0, ry = 0, rz = 0) => {
        const g = new THREE.Group();
        g.position.set(px, -py, pz);
        g.rotation.set(THREE.MathUtils.degToRad(-rx), THREE.MathUtils.degToRad(ry), THREE.MathUtils.degToRad(-rz));
        return g;
      };

      const buildSheet = async (pc: PieceState, layer: 1 | 2) => {
        if (!pc.armor || pc.armor === "none" || NON_TRIMMABLE_WEARABLES.has(pc.armor)) return null;
        if (pc.armor === "turtle" && layer === 2) return null;
        const baseImg = await loadImage(`${trims3dBase}/${trims3d.armorDir}/${pc.armor}_${layer}.png`);
        const c = document.createElement("canvas");
        c.width = baseImg.width;
        c.height = baseImg.height;
        const g = c.getContext("2d")!;
        g.drawImage(pc.armor === "leather" ? tintBedrockLeather(baseImg, pc.dye || DEFAULT_LEATHER_DYE) : baseImg, 0, 0);
        if (pc.pattern && pc.pattern !== "none" && pc.ore) {
          const suffix = layer === 2 ? "_leggings.png" : ".png";
          try {
            const trimImg = await loadImage(`${trims3dBase}/${trims3d.patternsDir}/${pc.pattern}${suffix}`);
            g.drawImage(recolorTrim(trimImg, resolvePaletteName(palettesData, pc.armor, pc.ore)), 0, 0, c.width, c.height);
          } catch {}
        }
        return c;
      };

      const buildBannerShield = async (banner: BannerState | null | undefined) => {
        const shieldImg = await loadImage(`${trims3dBase}/${trims3d.armorDir}/shield.png`);
        const c = document.createElement("canvas");
        c.width = 128;
        c.height = 128;
        const g = c.getContext("2d")!;
        g.imageSmoothingEnabled = false;
        g.drawImage(shieldImg, 0, 0, 128, 128);
        if (banner) {
          const dir = `${uiBase}/overlays/banner`;
          const bw = 20;
          const bh = 40;
          const bc = document.createElement("canvas");
          bc.width = bw;
          bc.height = bh;
          const bctx = bc.getContext("2d")!;
          bctx.imageSmoothingEnabled = false;
          bctx.fillStyle = (BANNER_COLOR_HEX as Record<string, string>)[banner.baseColor] || "#B02E26";
          bctx.fillRect(0, 0, bw, bh);
          const tmp = document.createElement("canvas");
          tmp.width = bw;
          tmp.height = bh;
          const tctx = tmp.getContext("2d")!;
          tctx.imageSmoothingEnabled = false;
          for (const ly of banner.layers || []) {
            try {
              const maskImg = await loadImage(`${dir}/${ly.pattern}.png`);
              tctx.clearRect(0, 0, bw, bh);
              tctx.globalCompositeOperation = "source-over";
              tctx.drawImage(maskImg, 0, 0, bw, bh);
              tctx.globalCompositeOperation = "source-in";
              tctx.fillStyle = (BANNER_COLOR_HEX as Record<string, string>)[ly.color] || "#1D1D21";
              tctx.fillRect(0, 0, bw, bh);
              bctx.drawImage(tmp, 0, 0);
            } catch {}
          }
          try {
            const fabricImg = await loadImage(`${dir}/base.png`);
            bctx.globalCompositeOperation = "multiply";
            bctx.drawImage(fabricImg, 0, 0, bw, bh);
          } catch {}
          g.drawImage(bc, 4, 4, 20, 40);
        }
        return c;
      };

      (async () => {
        if (!ctx.glintTex && overlays.glint) {
          try {
            const gImg = await loadImage(`${uiBase}/${overlays.glint}`);
            const tex = new THREE.Texture(gImg);
            tex.needsUpdate = true;
            tex.wrapS = THREE.RepeatWrapping;
            tex.wrapT = THREE.RepeatWrapping;
            tex.magFilter = THREE.LinearFilter;
            tex.minFilter = THREE.LinearFilter;
            tex.colorSpace = THREE.NoColorSpace;
            ctx.glintTex = tex;
          } catch {}
        }

        const grp = new THREE.Group();
        const isPlayer = bodyMode === "steve" || bodyMode === "alex";
        const isSlim = bodyMode === "alex";
        const armW = isSlim ? 3 : 4;
        const armX = isSlim ? 5.5 : 6;

        const poseDef = (POSE_BY_ID[pose] || POSES[0]).angles;
        const headRot = poseDef.head || [0, 0, 0];
        const rightArmRot = poseDef.rightArm || [0, 0, 0];
        let leftArmRot: [number, number, number] = poseDef.leftArm ? [...poseDef.leftArm] : [0, 0, 0];
        const rightLegRot = poseDef.rightLeg || [0, 0, 0];
        const leftLegRot = poseDef.leftLeg || [0, 0, 0];

        if ((pose === "default" || pose === "no_pose") && offhand !== "none") {
          leftArmRot = [
            offhand === "totem" ? 22 : 16,
            leftArmRot[1],
            offhand === "totem" ? -4 : -3,
          ];
        }

        const headPivot = pivot(0, -8, 0, headRot[0], headRot[1], headRot[2]);
        const rightArmPivot = pivot(-armX, -6, 0, rightArmRot[0], rightArmRot[1], rightArmRot[2]);
        const leftArmPivot = pivot(armX, -6, 0, leftArmRot[0], leftArmRot[1], leftArmRot[2]);
        const rightLegPivot = pivot(-2, 4, 0, rightLegRot[0], rightLegRot[1], rightLegRot[2]);
        const leftLegPivot = pivot(2, 4, 0, leftLegRot[0], leftLegRot[1], leftLegRot[2]);
        grp.add(headPivot, rightArmPivot, leftArmPivot, rightLegPivot, leftLegPivot);

        if (isPlayer) {
          const defaultSkinPath = `${trims3dBase}/${trims3d.armorDir}/${isSlim ? "alex.png" : "steve.png"}`;
          const skinImg = await loadImage(customSkinUrl || defaultSkinPath);
          const isModern64 = skinImg.height >= skinImg.width;
          const scale = skinImg.width / 64;
          const sc = (n: number) => n * scale;

          headPivot.add(createBox(skinImg, { x: 0, y: -4, z: 0, w: 8, h: 8, d: 8, u: 0, v: 0, uw: sc(8), uh: sc(8), ud: sc(8) }));
          grp.add(createBox(skinImg, { x: 0, y: -2, z: 0, w: 8, h: 12, d: 4, u: sc(16), v: sc(16), uw: sc(8), uh: sc(12), ud: sc(4) }));
          rightArmPivot.add(createBox(skinImg, { x: 0, y: 4, z: 0, w: armW, h: 12, d: 4, u: sc(40), v: sc(16), uw: sc(armW), uh: sc(12), ud: sc(4) }));
          leftArmPivot.add(
            isModern64
              ? createBox(skinImg, { x: 0, y: 4, z: 0, w: armW, h: 12, d: 4, u: sc(32), v: sc(48), uw: sc(armW), uh: sc(12), ud: sc(4) })
              : createBox(skinImg, { x: 0, y: 4, z: 0, w: armW, h: 12, d: 4, u: sc(40), v: sc(16), uw: sc(armW), uh: sc(12), ud: sc(4), mirrorX: true })
          );
          rightLegPivot.add(createBox(skinImg, { x: 0, y: 6, z: 0, w: 4, h: 12, d: 4, u: 0, v: sc(16), uw: sc(4), uh: sc(12), ud: sc(4) }));
          leftLegPivot.add(
            isModern64
              ? createBox(skinImg, { x: 0, y: 6, z: 0, w: 4, h: 12, d: 4, u: sc(16), v: sc(48), uw: sc(4), uh: sc(12), ud: sc(4) })
              : createBox(skinImg, { x: 0, y: 6, z: 0, w: 4, h: 12, d: 4, u: 0, v: sc(16), uw: sc(4), uh: sc(12), ud: sc(4), mirrorX: true })
          );

          if (skinOverlay) {
            headPivot.add(createBox(skinImg, { x: 0, y: -4, z: 0, w: 8.55, h: 8.55, d: 8.55, u: sc(32), v: 0, uw: sc(8), uh: sc(8), ud: sc(8) }));
            if (isModern64) {
              grp.add(createBox(skinImg, { x: 0, y: -2, z: 0, w: 8.45, h: 12.45, d: 4.45, u: sc(16), v: sc(32), uw: sc(8), uh: sc(12), ud: sc(4) }));
              rightArmPivot.add(createBox(skinImg, { x: 0, y: 4, z: 0, w: armW + 0.45, h: 12.45, d: 4.45, u: sc(40), v: sc(32), uw: sc(armW), uh: sc(12), ud: sc(4) }));
              leftArmPivot.add(createBox(skinImg, { x: 0, y: 4, z: 0, w: armW + 0.45, h: 12.45, d: 4.45, u: sc(48), v: sc(48), uw: sc(armW), uh: sc(12), ud: sc(4) }));
              rightLegPivot.add(createBox(skinImg, { x: 0, y: 6, z: 0, w: 4.38, h: 12.4, d: 4.38, u: 0, v: sc(32), uw: sc(4), uh: sc(12), ud: sc(4) }));
              leftLegPivot.add(createBox(skinImg, { x: 0, y: 6, z: 0, w: 4.38, h: 12.4, d: 4.38, u: 0, v: sc(48), uw: sc(4), uh: sc(12), ud: sc(4) }));
            }
          }
        } else {
          const standImg = await loadImage(`${trims3dBase}/${trims3d.armorDir}/armor_stand.png`);
          for (const p of [
            { x: 0, y: 16.5, z: 0, w: 12, h: 1, d: 12, u: 0, v: 32 },
            { x: 0, y: -6.5, z: 0, w: 12, h: 3, d: 3, u: 0, v: 26 },
            { x: -2, y: -1.5, z: 0, w: 2, h: 7, d: 2, u: 16, v: 0 },
            { x: 2, y: -1.5, z: 0, w: 2, h: 7, d: 2, u: 48, v: 16 },
            { x: 0, y: 3, z: 0, w: 8, h: 2, d: 2, u: 0, v: 48 },
          ]) grp.add(createBox(standImg, p));
          headPivot.add(createBox(standImg, { x: 0, y: -3.5, z: 0, w: 2, h: 7, d: 2, u: 0, v: 0 }));
          rightArmPivot.add(createBox(standImg, { x: 0, y: 4, z: 0, w: 2, h: 12, d: 2, u: 24, v: 0 }));
          leftArmPivot.add(createBox(standImg, { x: 0, y: 4, z: 0, w: 2, h: 12, d: 2, u: 32, v: 16 }));
          rightLegPivot.add(createBox(standImg, { x: 0, y: 6, z: 0, w: 2, h: 11, d: 2, u: 8, v: 0 }));
          leftLegPivot.add(createBox(standImg, { x: 0, y: 6, z: 0, w: 2, h: 11, d: 2, u: 40, v: 16 }));
        }

        const [helmSheet, chestSheet, legSheet, bootSheet] = await Promise.all([
          buildSheet(pieces.helmet, 1),
          buildSheet(pieces.chestplate, 1),
          buildSheet(pieces.leggings, 2),
          buildSheet(pieces.boots, 1),
        ]);
        if (cancelled) return;

        if (helmSheet) {
          headPivot.add(createBox(helmSheet, { x: 0, y: -4, z: 0, w: 9.2, h: 9.2, d: 9.2, u: 0, v: 0, uw: 8, uh: 8, ud: 8, enchanted }));
        } else if (SPECIAL_BY_ID[pieces.helmet.armor]?.slot === "helmet") {
          const hid = pieces.helmet.armor;
          const img = await loadImage(`${trims3dBase}/${trims3d.armorDir}/${hid === "player_head" ? "steve.png" : `${hid}.png`}`);
          const cy = -4.2;
          const k = 9.5 / 8;
          if (hid === "carved_pumpkin") {
            headPivot.add(createBox(img, { x: 0, y: cy, z: 0, w: 9.6, h: 9.6, d: 9.6, u: 0, v: 0, uw: 16, uh: 16, ud: 16, enchanted }));
          } else if (hid === "piglin_head") {
            headPivot.add(createBox(img, { x: 0, y: cy, z: 0, w: 10 * k, h: 8 * k, d: 8 * k, u: 0, v: 0, uw: 10, uh: 8, ud: 8, enchanted }));
            headPivot.add(createBox(img, { x: 0, y: cy + 2 * k, z: 4.5 * k, w: 4 * k, h: 4 * k, d: 1 * k, u: 31, v: 1, uw: 4, uh: 4, ud: 1, enchanted }));
            const re = pivot(-5 * k, cy - 2 * k, 0, 0, 0, 25);
            re.add(createBox(img, { x: -0.5 * k, y: 2.5 * k, z: 0, w: 1 * k, h: 5 * k, d: 4 * k, u: 39, v: 6, uw: 1, uh: 5, ud: 4, enchanted }));
            const le = pivot(5 * k, cy - 2 * k, 0, 0, 0, -25);
            le.add(createBox(img, { x: 0.5 * k, y: 2.5 * k, z: 0, w: 1 * k, h: 5 * k, d: 4 * k, u: 51, v: 6, uw: 1, uh: 5, ud: 4, enchanted }));
            headPivot.add(re, le);
          } else if (hid === "dragon_head") {
            headPivot.add(createBox(img, { x: 0, y: cy, z: 0, w: 8 * k, h: 8 * k, d: 8 * k, u: 112, v: 30, uw: 16, uh: 16, ud: 16, enchanted }));
            headPivot.add(createBox(img, { x: 0, y: cy + 0.5 * k, z: 8 * k, w: 6 * k, h: 2.2 * k, d: 8 * k, u: 176, v: 44, uw: 12, uh: 4, ud: 16, enchanted }));
            const jaw = pivot(0, cy + 2.2 * k, 4 * k, -10, 0, 0);
            jaw.add(createBox(img, { x: 0, y: 0.9 * k, z: 4 * k, w: 6 * k, h: 2 * k, d: 8 * k, u: 176, v: 65, uw: 12, uh: 4, ud: 16, enchanted }));
            headPivot.add(jaw);
          } else {
            headPivot.add(createBox(img, { x: 0, y: cy, z: 0, w: 9.5, h: 9.5, d: 9.5, u: 0, v: 0, uw: 8, uh: 8, ud: 8, enchanted }));
            if (hid === "player_head") {
              headPivot.add(createBox(img, { x: 0, y: cy, z: 0, w: 10, h: 10, d: 10, u: 32, v: 0, uw: 8, uh: 8, ud: 8, enchanted }));
            }
          }
        }

        if (chestSheet) {
          const sleeveOffset = isSlim ? 0.45 : 0.15;
          grp.add(createBox(chestSheet, { x: 0, y: -2, z: 0, w: 9.1, h: 12.9, d: 5.16, u: 16, v: 16, uw: 8, uh: 12, ud: 4, enchanted }));
          rightArmPivot.add(createBox(chestSheet, { x: -sleeveOffset, y: 4, z: 0, w: 5.05, h: 13.06, d: 5.32, u: 40, v: 16, uw: 4, uh: 12, ud: 4, enchanted }));
          leftArmPivot.add(createBox(chestSheet, { x: sleeveOffset, y: 4, z: 0, w: 5.05, h: 13.06, d: 5.34, u: 40, v: 16, uw: 4, uh: 12, ud: 4, mirrorX: true, enchanted }));
        } else if (pieces.chestplate.armor === "elytra") {
          const img = await loadImage(`${trims3dBase}/${trims3d.armorDir}/elytra.png`);
          const rw = pivot(-0.1, -7.8, -2.3, -13, -5, 11);
          rw.add(createBox(img, { x: -4.6, y: 10, z: -1, w: 10, h: 20, d: 2, u: 22, v: 0, uw: 10, uh: 20, ud: 2, enchanted }));
          const lw = pivot(0.1, -7.8, -2.3, -13, 5, -11);
          lw.add(createBox(img, { x: 4.6, y: 10, z: -1, w: 10, h: 20, d: 2, u: 22, v: 0, uw: 10, uh: 20, ud: 2, mirrorX: true, enchanted }));
          grp.add(rw, lw);
        }

        if (legSheet) {
          grp.add(createBox(legSheet, { x: 0, y: -2, z: 0, w: 8.6, h: 12.4, d: 4.74, u: 16, v: 16, uw: 8, uh: 12, ud: 4, enchanted }));
          rightLegPivot.add(createBox(legSheet, { x: 0, y: 6, z: 0, w: 4.56, h: 12.4, d: 4.6, u: 0, v: 16, uw: 4, uh: 12, ud: 4, enchanted }));
          leftLegPivot.add(createBox(legSheet, { x: 0, y: 6, z: 0, w: 4.56, h: 12.42, d: 4.58, u: 0, v: 16, uw: 4, uh: 12, ud: 4, mirrorX: true, enchanted }));
        }

        if (bootSheet) {
          rightLegPivot.add(createBox(bootSheet, { x: 0, y: 6.1, z: 0, w: 5.05, h: 12.6, d: 5.1, u: 0, v: 16, uw: 4, uh: 12, ud: 4, enchanted }));
          leftLegPivot.add(createBox(bootSheet, { x: 0, y: 6.1, z: 0, w: 5.05, h: 12.62, d: 5.14, u: 0, v: 16, uw: 4, uh: 12, ud: 4, mirrorX: true, enchanted }));
        }

        if (offhand === "shield" || offhand === "banner_shield") {
          try {
            const sheet = await buildBannerShield(offhand === "banner_shield" ? offhandBanner : null);
            const sg = pivot(1.4, 8.2, isPlayer ? 3.0 : 2.2, -12, 22, 4);
            sg.add(createBox(sheet, { x: 0, y: 0, z: 0, w: 10.2, h: 18.7, d: 0.9, u: 0, v: 0, uw: 24, uh: 44, ud: 2, enchanted }));
            sg.add(createBox(sheet, { x: 0, y: 0, z: -2.8, w: 1.7, h: 5.1, d: 5.1, u: 52, v: 0, uw: 4, uh: 12, ud: 12, enchanted }));
            leftArmPivot.add(sg);
          } catch {}
        } else if (offhand === "totem" && dataBase) {
          try {
            const img = await loadImage(`${dataBase}/${iconDirFor(dataPaths, "128")}/totem_of_undying.png`);
            const tg = pivot(0, 9.4, isPlayer ? 2.4 : 1.6, -34, 8, 0);
            tg.add(createExtrudedItemMesh(img, 7.6, 0.55));
            leftArmPivot.add(tg);
          } catch {}
        }

        if (cancelled) return;
        disposeGroup(ctx.modelRoot);
        ctx.modelRoot.add(grp);
      })();

      return () => {
        cancelled = true;
      };
    }, [
      trims3d,
      trims3dBase,
      palettesData,
      overlays,
      uiBase,
      dataBase,
      dataPaths,
      bodyMode,
      pose,
      customSkinUrl,
      skinOverlay,
      enchanted,
      pieces,
      offhand,
      offhandBanner,
    ]);

    if (isEmbed) {
      return <div ref={stageRef} style={{ width: "100vw", height: "100vh", cursor: "grab", touchAction: "none" }} />;
    }

    return (
      <div className="mc-stage-3d" ref={stageRef}>
        <div className="mc-stage-hint">左键拖拽 360° 旋转 · 滚轮缩放</div>
      </div>
    );
  }
);
