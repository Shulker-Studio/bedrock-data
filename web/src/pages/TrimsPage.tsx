import React, { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import {
  BANNER_COLOR_HEX,
  DEFAULT_LEATHER_DYE,
  NON_TRIMMABLE_WEARABLES,
  TRIM_SLOTS as SLOTS,
  buildTrimsPayload,
  decodeBanner,
  decodeTrims,
  encodeBase64Url,
  encodeTrims,
} from "@shulker-studio/bedrock-codec";
import { ClassicShell } from "../components/ClassicShell";
import {
  buildPreservedQuery,
  copyText,
  dataPathUrl,
  fetchJsonStrict,
  getUrlParams,
  iconDirFor,
  loadTrims3dAssets,
  loadWithFallback,
  resolveDataPaths,
  resolveUiBaseUrl,
} from "../lib/cdn";
import { useSiteSettings, useToast } from "../lib/useSite";

type SlotKey = "helmet" | "chestplate" | "leggings" | "boots";
type EditSlot = "all" | SlotKey;
type BodyMode = "stand" | "steve" | "alex";
type OffhandKind = "none" | "shield" | "totem" | "banner_shield";

interface PoseAngles {
  head?: [number, number, number];
  rightArm?: [number, number, number];
  leftArm?: [number, number, number];
  rightLeg?: [number, number, number];
  leftLeg?: [number, number, number];
}

const POSES: Array<{ id: string; label: string; angles: PoseAngles }> = [
  { id: "default", label: "默认", angles: { rightArm: [0, 0, 8], leftArm: [0, 0, -8], rightLeg: [0, 0, 1], leftLeg: [0, 0, -1] } },
  { id: "no_pose", label: "立正", angles: {} },
  { id: "solemn", label: "庄严", angles: { head: [-14, 0, 0], rightArm: [58, -16, 4], leftArm: [28, 14, -4], rightLeg: [8, 0, 5], leftLeg: [-8, 0, -5] } },
  { id: "athena", label: "雅典娜", angles: { head: [-5, 6, 0], rightArm: [12, 0, 22], leftArm: [62, 12, -12], rightLeg: [10, 0, 4], leftLeg: [-10, 0, -4] } },
  { id: "brandish", label: "挥舞", angles: { head: [5, -10, 0], rightArm: [112, -10, 14], leftArm: [36, 16, -20], rightLeg: [14, 0, 6], leftLeg: [-14, 0, -6] } },
  { id: "honor", label: "荣誉", angles: { head: [-10, 0, 0], rightArm: [105, 42, 4], leftArm: [105, -42, -4], rightLeg: [4, 0, 3], leftLeg: [-4, 0, -3] } },
  { id: "entertain", label: "欢呼", angles: { head: [12, 0, 0], rightArm: [145, 0, 32], leftArm: [145, 0, -32], rightLeg: [12, 0, 10], leftLeg: [-12, 0, -10] } },
  { id: "salute", label: "敬礼", angles: { head: [0, 0, 0], rightArm: [115, 36, 10], leftArm: [6, 0, -10], rightLeg: [0, 0, 3], leftLeg: [0, 0, -3] } },
  { id: "riposte", label: "战斗", angles: { head: [8, -12, 0], rightArm: [85, -14, 14], leftArm: [104, 18, -32], rightLeg: [22, 0, 8], leftLeg: [-22, 0, -8] } },
  { id: "zombie", label: "僵尸", angles: { head: [-8, 0, 6], rightArm: [90, 0, 6], leftArm: [90, 0, -6], rightLeg: [15, 0, 4], leftLeg: [-15, 0, -4] } },
  { id: "cancan_a", label: "坎坎舞 A", angles: { head: [0, 15, -8], rightArm: [20, 0, 92], leftArm: [125, 0, -38], rightLeg: [80, 0, 10], leftLeg: [-14, 0, -8] } },
  { id: "cancan_b", label: "坎坎舞 B", angles: { head: [0, -15, 8], rightArm: [125, 0, 38], leftArm: [20, 0, -92], rightLeg: [-14, 0, 8], leftLeg: [80, 0, -10] } },
  { id: "hero", label: "英雄", angles: { head: [6, 18, -5], rightArm: [140, -10, 22], leftArm: [40, 15, -34], rightLeg: [20, 0, 8], leftLeg: [-24, 0, -10] } },
];
const POSE_BY_ID = Object.fromEntries(POSES.map((p) => [p.id, p]));

interface PieceState {
  armor: string;
  pattern: string;
  ore: string;
  dye: string;
}

const ARMOR_MATERIALS = [
  { id: "netherite", label: "下界合金", itemPrefix: "netherite" },
  { id: "diamond", label: "钻石", itemPrefix: "diamond" },
  { id: "iron", label: "铁", itemPrefix: "iron" },
  { id: "gold", label: "金", itemPrefix: "golden" },
  { id: "copper", label: "铜", itemPrefix: "copper" },
  { id: "chainmail", label: "锁链", itemPrefix: "chainmail" },
  { id: "leather", label: "皮革", itemPrefix: "leather" },
  { id: "turtle", label: "海龟壳(头)", itemPrefix: "turtle", helmetOnly: true },
  { id: "none", label: "不穿戴", itemPrefix: "" },
];

const SPECIAL_WEARABLES = [
  { id: "elytra", label: "鞘翅", slot: "chestplate" as SlotKey, itemId: "elytra" },
  { id: "carved_pumpkin", label: "雕刻南瓜", slot: "helmet" as SlotKey, itemId: "carved_pumpkin" },
  { id: "skeleton_skull", label: "骷髅头颅", slot: "helmet" as SlotKey, itemId: "skeleton_skull" },
  { id: "wither_skeleton_skull", label: "凋灵骷髅头", slot: "helmet" as SlotKey, itemId: "wither_skeleton_skull" },
  { id: "zombie_head", label: "僵尸的头", slot: "helmet" as SlotKey, itemId: "zombie_head" },
  { id: "creeper_head", label: "苦力怕的头", slot: "helmet" as SlotKey, itemId: "creeper_head" },
  { id: "player_head", label: "玩家的头", slot: "helmet" as SlotKey, itemId: "player_head" },
  { id: "piglin_head", label: "猪灵的头", slot: "helmet" as SlotKey, itemId: "piglin_head" },
  { id: "dragon_head", label: "龙首", slot: "helmet" as SlotKey, itemId: "dragon_head" },
];
const SPECIAL_BY_ID = Object.fromEntries(SPECIAL_WEARABLES.map((w) => [w.id, w]));

const PATTERN_ZH: Record<string, string> = {
  none: "无纹饰",
  bolt: "镶铆 Bolt", coast: "海岸 Coast", dune: "沙丘 Dune", eye: "眼眸 Eye",
  flow: "涡流 Flow", host: "雇主 Host", raiser: "牧民 Raiser", rib: "肋骨 Rib",
  sentry: "哨兵 Sentry", shaper: "塑造 Shaper", silence: "静谧 Silence", snout: "猪鼻 Snout",
  spire: "尖塔 Spire", tide: "潮汐 Tide", vex: "恼鬼 Vex", ward: "监守 Ward",
  wayfinder: "向导 Wayfinder", wild: "荒野 Wild",
};

const ORE_INFO: Record<string, { label: string; color: string; itemId: string }> = {
  quartz: { label: "石英", color: "#E3D4C4", itemId: "quartz" },
  iron: { label: "铁", color: "#CECACA", itemId: "iron_ingot" },
  netherite: { label: "下界合金", color: "#625859", itemId: "netherite_ingot" },
  redstone: { label: "红石", color: "#971607", itemId: "redstone" },
  copper: { label: "铜", color: "#B4684D", itemId: "copper_ingot" },
  gold: { label: "金", color: "#DEB12D", itemId: "gold_ingot" },
  emerald: { label: "绿宝石", color: "#11A036", itemId: "emerald" },
  diamond: { label: "钻石", color: "#2CBAA8", itemId: "diamond" },
  lapis: { label: "青金石", color: "#21497B", itemId: "lapis_lazuli" },
  amethyst: { label: "紫水晶", color: "#9A5CC6", itemId: "amethyst_shard" },
  resin: { label: "树脂", color: "#FC7812", itemId: "resin_brick" },
};

const LEATHER_DYES = [
  { name: "原色", hex: DEFAULT_LEATHER_DYE },
  { name: "白", hex: "#F9FFFE" }, { name: "橙", hex: "#F9801D" },
  { name: "品红", hex: "#C74EBD" }, { name: "淡蓝", hex: "#3AB3DA" },
  { name: "黄", hex: "#FED83D" }, { name: "黄绿", hex: "#80C71F" },
  { name: "粉", hex: "#F38BAA" }, { name: "灰", hex: "#474F52" },
  { name: "淡灰", hex: "#9D9D97" }, { name: "青", hex: "#169C9C" },
  { name: "紫", hex: "#8932B8" }, { name: "蓝", hex: "#3C44AA" },
  { name: "棕", hex: "#835432" }, { name: "绿", hex: "#5E7C16" },
  { name: "红", hex: "#B02E26" }, { name: "黑", hex: "#1D1D21" },
];

const PRESET_SETS = [
  { id: "netherite_gold", label: "黑金静谧", armor: "netherite", pattern: "silence", ore: "gold", offhand: "banner_shield" as OffhandKind },
  { id: "diamond_amethyst", label: "钻紫哨兵", armor: "diamond", pattern: "sentry", ore: "amethyst", offhand: "shield" as OffhandKind },
  { id: "copper_emerald", label: "铜绿潮汐", armor: "copper", pattern: "tide", ore: "emerald", offhand: "totem" as OffhandKind },
  { id: "iron_redstone", label: "铁红监守", armor: "iron", pattern: "ward", ore: "redstone", offhand: "shield" as OffhandKind },
  { id: "leather_ranger", label: "翠绿游侠", armor: "leather", pattern: "wild", ore: "gold", dye: "#5E7C16", offhand: "totem" as OffhandKind },
];

const DEFAULT_BANNER = {
  baseColor: "red",
  fabric: true,
  enchanted: false,
  layers: [
    { pattern: "gradient", color: "black" },
    { pattern: "creeper", color: "yellow" },
    { pattern: "border", color: "black" },
  ],
};

const SLOT_ZH: Record<SlotKey, string> = { helmet: "头盔", chestplate: "胸甲", leggings: "护腿", boots: "靴子" };

const imgCache = new Map<string, Promise<HTMLImageElement>>();
function loadImage(url: string): Promise<HTMLImageElement> {
  const hit = imgCache.get(url);
  if (hit) return hit;
  const p = new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Failed to load " + url));
    img.src = url;
  });
  imgCache.set(url, p);
  return p;
}

function parseHexRgb(hex: string): [number, number, number] {
  const clean = String(hex || DEFAULT_LEATHER_DYE).replace(/^#/, "");
  const n = parseInt(/^[0-9a-fA-F]{6}$/.test(clean) ? clean : "A06540", 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function tintBedrockLeather(img: HTMLImageElement, hexColor: string): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = img.width;
  c.height = img.height;
  const ctx = c.getContext("2d")!;
  ctx.drawImage(img, 0, 0);
  const imgData = ctx.getImageData(0, 0, c.width, c.height);
  const d = imgData.data;
  const [dr, dg, db] = parseHexRgb(hexColor);
  for (let o = 0; o < d.length; o += 4) {
    const a = d[o + 3];
    if (a === 0) continue;
    if (a >= 250) {
      d[o] = Math.round((d[o] * dr) / 255);
      d[o + 1] = Math.round((d[o + 1] * dg) / 255);
      d[o + 2] = Math.round((d[o + 2] * db) / 255);
      d[o + 3] = 255;
    } else {
      d[o + 3] = 255;
    }
  }
  ctx.putImageData(imgData, 0, 0);
  return c;
}

function getArmorItemId(armorMat: string, slot: SlotKey): string | null {
  const sp = SPECIAL_BY_ID[armorMat];
  if (sp) return sp.slot === slot ? sp.itemId : null;
  const def = ARMOR_MATERIALS.find((m) => m.id === armorMat);
  if (!def || !def.itemPrefix) return null;
  if (armorMat === "turtle") return slot === "helmet" ? "turtle_helmet" : null;
  return `${def.itemPrefix}_${slot}`;
}

function sliceFaceToCanvas(source: CanvasImageSource, u: number, v: number, w: number, h: number, mirrorX = false): HTMLCanvasElement | null {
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
    child.traverse((obj: any) => {
      if (obj.geometry) obj.geometry.dispose();
      const mats = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : [];
      for (const m of mats) {
        if (m.map) m.map.dispose();
        if (m.uniforms?.uMap?.value) m.uniforms.uMap.value.dispose();
        m.dispose();
      }
    });
  }
}

export function TrimsPage() {
  const params = getUrlParams();
  const isEmbed = params.get("embed") === "1";
  const { settings, updateSettings } = useSiteSettings();
  const { toastMsg, showToast } = useToast();

  const [trims3d, setTrims3d] = useState<any>(null);
  const [palettesData, setPalettesData] = useState<any>(null);
  /** `overlays/trims3d` 的绝对 URL（与数据分支同一 CDN 源） */
  const [trims3dBase, setTrims3dBase] = useState<string>("");
  const [overlays, setOverlays] = useState<any>(null);
  const [editSlot, setEditSlot] = useState<EditSlot>("all");
  const [bodyMode, setBodyMode] = useState<BodyMode>("stand");
  const [pose, setPose] = useState<string>("default");
  const [customSkinUrl, setCustomSkinUrl] = useState<string | null>(null);
  const [customSkinName, setCustomSkinName] = useState<string>("");
  const [skinOverlay, setSkinOverlay] = useState(true);
  const [enchanted, setEnchanted] = useState(false);
  const [autoRotate, setAutoRotate] = useState(true);
  const [offhand, setOffhand] = useState<OffhandKind>("banner_shield");
  const [offhandBanner, setOffhandBanner] = useState<any>(DEFAULT_BANNER);
  const [codeModalOpen, setCodeModalOpen] = useState(false);
  const [importInput, setImportInput] = useState("");
  const [importError, setImportError] = useState("");
  const [leatherIcons, setLeatherIcons] = useState<Record<string, string>>({});
  const skinInputRef = useRef<HTMLInputElement | null>(null);
  const [pieces, setPieces] = useState<Record<SlotKey, PieceState>>({
    helmet: { armor: "netherite", pattern: "silence", ore: "gold", dye: DEFAULT_LEATHER_DYE },
    chestplate: { armor: "netherite", pattern: "silence", ore: "gold", dye: DEFAULT_LEATHER_DYE },
    leggings: { armor: "netherite", pattern: "silence", ore: "gold", dye: DEFAULT_LEATHER_DYE },
    boots: { armor: "netherite", pattern: "silence", ore: "gold", dye: DEFAULT_LEATHER_DYE },
  });

  // Persistent Three.js refs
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

  useEffect(() => {
    if (isEmbed) document.body.classList.add("embed");
    const raw = params.get("t") || params.get("data");
    if (raw) {
      try {
        const dec = decodeTrims(raw);
        setBodyMode((dec.bodyMode as BodyMode) || "stand");
        if (dec.pose && POSE_BY_ID[dec.pose]) setPose(dec.pose);
        setEnchanted(dec.enchanted);
        setPieces(dec.pieces as Record<SlotKey, PieceState>);
        if (dec.offhand) setOffhand(dec.offhand as OffhandKind);
        if (dec.offhandBanner) setOffhandBanner(dec.offhandBanner);
      } catch {}
    }
  }, []);

  useEffect(() => {
    if (threeRef.current) threeRef.current.autoRotate = autoRotate;
  }, [autoRotate]);

  // 从数据分支加载 trims3d 素材与 resolve-map（同一次 loadWithFallback，保证同源）
  useEffect(() => {
    let cancelled = false;
    loadWithFallback({
      repo: settings.repo,
      ref: settings.ref,
      source: settings.source,
      customBase: settings.customBase,
      loader: async (base) => {
        const meta = await fetchJsonStrict<any>(`${base}/meta.json`).catch(() => null);
        const paths = resolveDataPaths(meta);
        const res = await fetch(dataPathUrl(base, paths.resolveMap));
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const map = await res.json();
        if (!map?.overlays?.trims) return null;
        const t3d = await loadTrims3dAssets(base, paths);
        return { map, paths, t3d };
      },
    })
      .then((loaded) => {
        if (cancelled) return;
        const uiBase = resolveUiBaseUrl(settings.repo, loaded.source, settings.customBase);
        setTrims3d(loaded.result.t3d.manifest);
        setPalettesData(loaded.result.t3d.palettes);
        setTrims3dBase(loaded.result.t3d.baseUrl);
        setOverlays(loaded.result.map.overlays);
        updateSettings({
          dataBase: loaded.base,
          uiBase,
          source: loaded.source,
          versionText: loaded.result.map.version ? `Bedrock ${loaded.result.map.version}` : settings.ref,
          dataPaths: loaded.result.paths,
        });
      })
      .catch((err) => {
        console.error("[trims3d] 加载数据分支素材失败", err);
      });
    return () => {
      cancelled = true;
    };
  }, [settings.repo, settings.ref, settings.source, settings.customBase]);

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

    let lastX = 0, lastY = 0;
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
    const onUp = () => { ctx.dragging = false; };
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

  const resolvePaletteName = (armorMat: string, ore: string): string => {
    const pals = palettesData?.palettes || {};
    if (armorMat === ore && pals[`${ore}_darker`]) return `${ore}_darker`;
    return pals[ore] ? ore : "gold";
  };

  // Rebuild 3D model when loadout changes
  useEffect(() => {
    const ctx = threeRef.current;
    if (!ctx || !trims3d || !palettesData || !overlays || !settings.uiBase) return;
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
          let best = 0, bestDist = Infinity;
          for (let i = 0; i < count; i++) {
            const dr = r - key[i][0], dg = gr - key[i][1], db = b - key[i][2];
            const dist = dr * dr + dg * dg + db * db;
            if (dist < bestDist) { bestDist = dist; best = i; }
          }
          m = target[best];
        }
        if (m) { d[o] = m[0]; d[o + 1] = m[1]; d[o + 2] = m[2]; }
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
              // Continuous coordinates across all armor boxes in character space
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

              // Official two-pass counter-scrolling diagonal enchantment sheen
              vec2 p = vec2(vObjPos.x + vObjPos.z * 0.65, vObjPos.y) * 0.045;
              vec2 uvA = vec2(p.x * 0.82 - p.y * 0.57 + uTime * 0.24, p.x * 0.57 + p.y * 0.82 + uTime * 0.14);
              vec2 uvB = vec2(p.x * 0.68 + p.y * 0.73 - uTime * 0.18, -p.x * 0.73 + p.y * 0.68 + uTime * 0.22);
              vec3 gA = texture2D(uGlint, uvA).rgb;
              vec3 gB = texture2D(uGlint, uvB).rgb;
              vec3 glint = gA * 0.62 + gB * 0.42;

              // Screen blend keeps metallic trim crisp while lighting up dark armor authentically
              vec3 outColor = 1.0 - (1.0 - lit) * (1.0 - clamp(glint, 0.0, 1.0));
              gl_FragColor = vec4(outColor, 1.0);
            }
          `,
        });
      }

      tex.colorSpace = THREE.SRGBColorSpace;
      return new THREE.MeshLambertMaterial({ map: tex, alphaTest: 0.5, transparent: false, side: THREE.DoubleSide });
    };

    const createBox = (src: CanvasImageSource, s: any) => {
      const uw = s.uw ?? s.w, uh = s.uh ?? s.h, ud = s.ud ?? s.d;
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
      const mats = faces.map(([fu, fv, fw, fh]) => makeFaceMat(sliceFaceToCanvas(src, fu, fv, fw, fh, mx), Boolean(s.enchanted)));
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
          // Shift grip point down to lower third of the item so the fist holds its base
          const y1 = (grid / 2 - iy) * px + size * 0.22;
          const y0 = y1 - px;

          // Front (+Z) & Back (-Z)
          pushQuad([x0, y0, hz], [x1, y0, hz], [x1, y1, hz], [x0, y1, hz], [0, 0, 1], r, gr, b);
          pushQuad([x1, y0, -hz], [x0, y0, -hz], [x0, y1, -hz], [x1, y1, -hz], [0, 0, -1], r, gr, b);

          // Extruded side edges only where neighbor is transparent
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
          g.drawImage(recolorTrim(trimImg, resolvePaletteName(pc.armor, pc.ore)), 0, 0, c.width, c.height);
        } catch {}
      }
      return c;
    };

    const buildBannerShield = async (banner: any) => {
      const shieldImg = await loadImage(`${trims3dBase}/${trims3d.armorDir}/shield.png`);
      const c = document.createElement("canvas");
      c.width = 128;
      c.height = 128;
      const g = c.getContext("2d")!;
      g.imageSmoothingEnabled = false;
      g.drawImage(shieldImg, 0, 0, 128, 128);
      if (banner) {
        const dir = `${settings.uiBase}/overlays/banner`;
        const bw = 20, bh = 40;
        const bc = document.createElement("canvas");
        bc.width = bw; bc.height = bh;
        const bctx = bc.getContext("2d")!;
        bctx.imageSmoothingEnabled = false;
        bctx.fillStyle = (BANNER_COLOR_HEX as Record<string, string>)[banner.baseColor] || "#B02E26";
        bctx.fillRect(0, 0, bw, bh);
        const tmp = document.createElement("canvas");
        tmp.width = bw; tmp.height = bh;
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
          const gImg = await loadImage(`${settings.uiBase}/${overlays.glint}`);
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

      // Resolve hierarchical limb pose angles (all 13 official Bedrock Armor Stand poses)
      const poseDef = (POSE_BY_ID[pose] || POSES[0]).angles;
      const headRot = poseDef.head || [0, 0, 0];
      const rightArmRot = poseDef.rightArm || [0, 0, 0];
      let leftArmRot: [number, number, number] = poseDef.leftArm ? [...poseDef.leftArm] : [0, 0, 0];
      const rightLegRot = poseDef.rightLeg || [0, 0, 0];
      const leftLegRot = poseDef.leftLeg || [0, 0, 0];

      // In neutral poses, naturally angle left arm slightly forward when holding an offhand item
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

        // Base body parts (supports both 64x64 modern skins & legacy 64x32 skins, Classic 4px & Slim 3px)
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

        // Optional 2nd outer skin layer (hat / jacket / sleeves / pants)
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
        // Static base plate & torso frame
        for (const p of [
          { x: 0, y: 16.5, z: 0, w: 12, h: 1, d: 12, u: 0, v: 32 },
          { x: 0, y: -6.5, z: 0, w: 12, h: 3, d: 3, u: 0, v: 26 },
          { x: -2, y: -1.5, z: 0, w: 2, h: 7, d: 2, u: 16, v: 0 },
          { x: 2, y: -1.5, z: 0, w: 2, h: 7, d: 2, u: 48, v: 16 },
          { x: 0, y: 3, z: 0, w: 8, h: 2, d: 2, u: 0, v: 48 },
        ]) grp.add(createBox(standImg, p));
        // Articulated wooden head, arms & legs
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
        const cy = -4.2, k = 9.5 / 8;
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
          if (hid === "player_head") headPivot.add(createBox(img, { x: 0, y: cy, z: 0, w: 10, h: 10, d: 10, u: 32, v: 0, uw: 8, uh: 8, ud: 8, enchanted }));
        }
      }

      // Chestplate: sleeves are strictly proud of torso (+0.08 in Z and Y) to completely eliminate Z-fighting flicker!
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

      // Leggings: waistband strictly proud of leg sleeves; centered on legs with slight Z/H offset to prevent Z-fighting
      if (legSheet) {
        grp.add(createBox(legSheet, { x: 0, y: -2, z: 0, w: 8.6, h: 12.4, d: 4.74, u: 16, v: 16, uw: 8, uh: 12, ud: 4, enchanted }));
        rightLegPivot.add(createBox(legSheet, { x: 0, y: 6, z: 0, w: 4.56, h: 12.4, d: 4.60, u: 0, v: 16, uw: 4, uh: 12, ud: 4, enchanted }));
        leftLegPivot.add(createBox(legSheet, { x: 0, y: 6, z: 0, w: 4.56, h: 12.42, d: 4.58, u: 0, v: 16, uw: 4, uh: 12, ud: 4, mirrorX: true, enchanted }));
      }

      // Boots: strictly proud of leggings, centered on legs with slight Z/H offset to prevent Z-fighting
      if (bootSheet) {
        rightLegPivot.add(createBox(bootSheet, { x: 0, y: 6.1, z: 0, w: 5.05, h: 12.6, d: 5.10, u: 0, v: 16, uw: 4, uh: 12, ud: 4, enchanted }));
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
      } else if (offhand === "totem" && settings.dataBase) {
        try {
          const img = await loadImage(`${settings.dataBase}/${iconDirFor(settings.dataPaths, "128")}/totem_of_undying.png`);
          const tg = pivot(0, 9.4, isPlayer ? 2.4 : 1.6, -34, 8, 0);
          tg.add(createExtrudedItemMesh(img, 7.6, 0.55));
          leftArmPivot.add(tg);
        } catch {}
      }

      if (cancelled) return;
      disposeGroup(ctx.modelRoot);
      ctx.modelRoot.add(grp);
    })();

    return () => { cancelled = true; };
  }, [trims3d, trims3dBase, palettesData, overlays, settings.uiBase, settings.dataBase, bodyMode, pose, customSkinUrl, skinOverlay, enchanted, pieces, offhand, offhandBanner]);

  // Dyed 2D leather icon cache
  useEffect(() => {
    if (!trims3d) return;
    SLOTS.forEach(async (slot) => {
      const p = pieces[slot as SlotKey];
      if (p.armor !== "leather") return;
      const key = `${slot}:${p.dye.toUpperCase()}`;
      if (leatherIcons[key]) return;
      try {
        const img = await loadImage(`${trims3dBase}/${trims3d.armorDir}/leather_item_${slot}.png`);
        const url = tintBedrockLeather(img, p.dye || DEFAULT_LEATHER_DYE).toDataURL("image/png");
        setLeatherIcons((prev) => ({ ...prev, [key]: url }));
      } catch {}
    });
  }, [trims3d, trims3dBase, pieces]);

  // Sync `?t=` URL
  useEffect(() => {
    if (!overlays || isEmbed) return;
    const b64 = encodeTrims({ bodyMode, pose, enchanted, offhand, offhandBanner, pieces });
    const u = new URL(location.href);
    u.searchParams.set("t", b64);
    history.replaceState(null, "", u.pathname + u.search);
  }, [overlays, isEmbed, bodyMode, pose, enchanted, offhand, offhandBanner, pieces]);

  const handleSkinUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setCustomSkinUrl(reader.result);
        setCustomSkinName(file.name);
        if (bodyMode === "stand") setBodyMode("steve");
        showToast(`已载入自定义皮肤：${file.name}`);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const applyToTargets = (fn: (p: PieceState, slot: SlotKey) => PieceState) => {
    const targets: SlotKey[] = editSlot === "all" ? (SLOTS as SlotKey[]) : [editSlot];
    setPieces((prev) => {
      const next = { ...prev };
      for (const s of targets) next[s] = fn({ ...prev[s] }, s);
      return next;
    });
  };

  const refPiece = useMemo(() => {
    if (editSlot !== "all") return pieces[editSlot];
    return (SLOTS as SlotKey[]).map((s) => pieces[s]).find((p) => !NON_TRIMMABLE_WEARABLES.has(p.armor) && p.armor !== "none") || pieces.chestplate;
  }, [editSlot, pieces]);

  const exportPng = () => {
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
    if (stageRef.current) renderer.setSize(stageRef.current.clientWidth || 360, stageRef.current.clientHeight || 410, false);
    const a = document.createElement("a");
    a.download = `bedrock-armor-${bodyMode}.png`;
    a.href = dataUrl;
    a.click();
    showToast("已导出 640×800 透明背景 PNG");
  };

  const handleImportCode = () => {
    const raw = importInput.trim();
    if (!raw) {
      setImportError("请先粘贴 Base64URL、JSON 或包含 ?t= 的分享链接");
      return;
    }
    try {
      let parsedInput: any = raw;
      if (raw.startsWith("{") || raw.startsWith("[")) {
        parsedInput = JSON.parse(raw);
      } else if (raw.includes("t=")) {
        const u = new URL(raw, location.href);
        parsedInput = u.searchParams.get("t") || u.searchParams.get("data") || raw;
      }
      // Basic sanity check before decoding so arbitrary invalid JSON doesn't silently reset to all-empty
      if (typeof parsedInput === "object" && parsedInput !== null) {
        const validObj = Array.isArray(parsedInput)
          ? parsedInput.length > 0 && parsedInput.length <= 4
          : Array.isArray(parsedInput.p) || (parsedInput.pieces && typeof parsedInput.pieces === "object");
        if (!validObj) throw new Error("JSON 结构不是有效的盔甲纹饰配置");
      }
      const dec = decodeTrims(parsedInput);
      setBodyMode((dec.bodyMode as BodyMode) || "stand");
      setPose(dec.pose && POSE_BY_ID[dec.pose] ? dec.pose : "default");
      setEnchanted(Boolean(dec.enchanted));
      setPieces(dec.pieces as Record<SlotKey, PieceState>);
      setOffhand((dec.offhand as OffhandKind) || "none");
      if (dec.offhandBanner) setOffhandBanner(dec.offhandBanner);
      setImportError("");
      setImportInput("");
      setCodeModalOpen(false);
      showToast("已导入盔甲纹饰配置");
    } catch (err: any) {
      setImportError(`无法解析：${err?.message || "格式不正确"}`);
    }
  };

  const handlePasteBanner = () => {
    const input = prompt("粘贴旗帜工坊的 ?b= 参数或完整分享链接：");
    if (!input) return;
    try {
      let code = input.trim();
      if (code.includes("b=")) code = new URL(code, location.href).searchParams.get("b") || code;
      setOffhandBanner(decodeBanner(code));
      setOffhand("banner_shield");
      showToast("已应用自定义旗帜到 3D 旗帜盾");
    } catch {
      showToast("无法解析旗帜 Base64 参数");
    }
  };

  const handleRandom = () => {
    const mats = ["netherite", "diamond", "iron", "gold", "copper", "chainmail", "leather"];
    const pats: string[] = trims3d?.patterns || ["silence", "coast", "flow", "bolt"];
    const ores = Object.keys(ORE_INFO);
    const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];
    const sameMat = pick(mats);
    const dye = pick(LEATHER_DYES).hex;
    setPieces({
      helmet: { armor: sameMat, pattern: pick(pats), ore: pick(ores), dye },
      chestplate: { armor: sameMat, pattern: pick(pats), ore: pick(ores), dye },
      leggings: { armor: sameMat, pattern: pick(pats), ore: pick(ores), dye },
      boots: { armor: sameMat, pattern: pick(pats), ore: pick(ores), dye },
    });
    setOffhand(pick(["shield", "banner_shield", "totem", "none"] as OffhandKind[]));
  };

  if (isEmbed) {
    return <div ref={stageRef} style={{ width: "100vw", height: "100vh", cursor: "grab", touchAction: "none" }} />;
  }

  const qs = buildPreservedQuery();
  const sampleSlot: SlotKey = editSlot === "all" ? "chestplate" : editSlot;
  const showDye = editSlot === "all" ? (SLOTS as SlotKey[]).some((s) => pieces[s].armor === "leather") : refPiece.armor === "leather";
  const curDye = (refPiece.dye || DEFAULT_LEATHER_DYE).toUpperCase();
  const patterns: string[] = ["none", ...(trims3d?.patterns || [])];
  const ores = Object.keys(ORE_INFO).filter((o) => (trims3d?.palettes || []).includes(o));
  const payload = buildTrimsPayload({ bodyMode, pose, enchanted, offhand, offhandBanner, pieces });
  const b64 = encodeBase64Url(payload);

  const bodyLabel =
    bodyMode === "stand"
      ? "盔甲架"
      : customSkinUrl
        ? `自定义皮肤 (${bodyMode === "alex" ? "细臂 3px" : "粗臂 4px"})`
        : bodyMode === "alex"
          ? "玩家 Alex (细臂)"
          : "玩家 Steve (粗臂)";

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
          <a className="mc-btn active" href={`./trims.html${qs}`}>盔甲纹饰 3D 试衣间</a>
          <a className="mc-btn" href={`./banner.html${qs}`}>旗帜工坊</a>
          <a className="mc-btn" href={`./text.html${qs}`}>文本颜色代码</a>
          <a className="mc-btn" href={`./form.html${qs}`}>表单工坊</a>
        </div>
        <span className="mc-box-sub">Three.js WebGL 实时渲染 · 支持 18 种纹饰 / 3D 旗帜盾 / 透明 PNG 导出</span>
      </div>

      <div className="mc-studio-grid">
        {/* Left Sticky 3D Preview Column */}
        <div className="mc-sticky-col mc-box">
          <div className="mc-box-header">
            <h1 className="mc-box-title">3D 穿戴预览</h1>
            <span className="mc-box-sub">{bodyLabel} · {(POSE_BY_ID[pose] || POSES[0]).label}</span>
          </div>

          <div className="mc-stage-3d" ref={stageRef}>
            <div className="mc-stage-hint">左键拖拽 360° 旋转 · 滚轮缩放</div>
          </div>

          {/* 5-Slot Classic Equipment Strip */}
          <div className="mc-equip-strip">
            {(SLOTS as SlotKey[]).map((slot) => {
              const p = pieces[slot];
              const itemId = getArmorItemId(p.armor, slot);
              const special = SPECIAL_BY_ID[p.armor];
              const dyeKey = `${slot}:${p.dye.toUpperCase()}`;
              const iconSrc = itemId
                ? p.armor === "leather" && leatherIcons[dyeKey]
                  ? leatherIcons[dyeKey]
                  : settings.dataBase
                    ? `${settings.dataBase}/${iconDirFor(settings.dataPaths, "128")}/${itemId}.png`
                    : ""
                : "";
              const hasTrim = !special && itemId && p.pattern !== "none" && p.ore && settings.uiBase;
              const trimSrc = hasTrim ? `${settings.uiBase}/overlays/trims/${slot}_${resolvePaletteName(p.armor, p.ore)}.png` : "";
              return (
                <button
                  key={slot}
                  type="button"
                  className={`mc-equip-cell${editSlot === slot ? " active" : ""}`}
                  onClick={() => setEditSlot(slot)}
                >
                  <span
                    className={`mc-icon${enchanted && iconSrc ? " enchanted" : ""}`}
                    style={{
                      ["--mc-size" as any]: "38px",
                      ["--mc-icon" as any]: iconSrc ? `url('${iconSrc}')` : undefined,
                      ["--mc-glint-url" as any]: settings.uiBase ? `url('${settings.uiBase}/overlays/glint.png')` : undefined,
                    }}
                  >
                    {iconSrc ? <img src={iconSrc} alt={slot} /> : <span style={{ fontSize: 11, color: "#444" }}>空</span>}
                    {trimSrc && <img className="mc-trim" src={trimSrc} alt="" />}
                  </span>
                  <span>{SLOT_ZH[slot]}</span>
                </button>
              );
            })}
            <button
              type="button"
              className="mc-equip-cell"
              onClick={() => {
                const order: OffhandKind[] = ["none", "shield", "banner_shield", "totem"];
                setOffhand(order[(order.indexOf(offhand) + 1) % order.length]);
              }}
              title="点击切换副手"
            >
              <span className="mc-icon" style={{ ["--mc-size" as any]: "38px", display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
                {offhand === "none" ? (
                  <span style={{ fontSize: 11, color: "#444" }}>无</span>
                ) : offhand === "banner_shield" && settings.uiBase ? (
                  <span
                    className="mc-banner"
                    style={{
                      ["--mc-banner-width" as any]: "16px",
                      ["--mc-banner-base" as any]: (BANNER_COLOR_HEX as Record<string, string>)[offhandBanner.baseColor] || "#B02E26",
                      ["--mc-banner-fabric" as any]: `url('${settings.uiBase}/overlays/banner/base.png')`,
                    }}
                  >
                    {(offhandBanner.layers || []).map((ly: any, i: number) => (
                      <i
                        key={i}
                        style={{
                          ["--mc-layer-color" as any]: (BANNER_COLOR_HEX as Record<string, string>)[ly.color] || "#FED83D",
                          ["--mc-layer-mask" as any]: `url('${settings.uiBase}/overlays/banner/${ly.pattern}.png')`,
                        }}
                      />
                    ))}
                  </span>
                ) : settings.dataBase ? (
                  <img src={`${settings.dataBase}/${iconDirFor(settings.dataPaths, "128")}/${offhand === "totem" ? "totem_of_undying" : "shield"}.png`} alt={offhand} />
                ) : null}
              </span>
              <span>副手</span>
            </button>
          </div>

          {/* Body Model & Custom Skin Controls */}
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 10 }}>
            <button type="button" className={`mc-btn sm${bodyMode === "stand" ? " active" : ""}`} onClick={() => setBodyMode("stand")}>盔甲架</button>
            <button type="button" className={`mc-btn sm${bodyMode === "steve" ? " active" : ""}`} onClick={() => setBodyMode("steve")}>Steve (粗臂)</button>
            <button type="button" className={`mc-btn sm${bodyMode === "alex" ? " active" : ""}`} onClick={() => setBodyMode("alex")}>Alex (细臂)</button>
            <input ref={skinInputRef} type="file" accept="image/png" style={{ display: "none" }} onChange={handleSkinUpload} />
            <button
              type="button"
              className={`mc-btn sm${customSkinUrl ? " blue" : ""}`}
              onClick={() => skinInputRef.current?.click()}
              title="支持标准 64×64 或经典 64×32 Minecraft 皮肤 PNG（纯本地渲染，不上传服务器）"
            >
              {customSkinUrl ? "换皮肤 PNG" : "上传皮肤 PNG"}
            </button>
            {customSkinUrl && (
              <button
                type="button"
                className="mc-btn sm danger"
                onClick={() => {
                  setCustomSkinUrl(null);
                  setCustomSkinName("");
                  showToast("已恢复原版默认皮肤");
                }}
                title={`当前：${customSkinName}`}
              >
                清除皮肤
              </button>
            )}
          </div>

          {/* Pose & Render Toggles */}
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 8, alignItems: "center" }}>
            <select
              className="mc-select"
              style={{ height: 28, fontSize: 11, padding: "0 8px" }}
              value={pose}
              onChange={(e) => setPose(e.target.value)}
              title="切换盔甲架 / 玩家动作姿态（基岩版 13 种官方姿态）"
            >
              {POSES.map((p, idx) => (
                <option key={p.id} value={p.id}>
                  姿态 {idx + 1}：{p.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="mc-btn sm"
              onClick={() => {
                const idx = POSES.findIndex((p) => p.id === pose);
                setPose(POSES[(idx + 1) % POSES.length].id);
              }}
              title="按基岩版盔甲架顺序切换下一个姿态"
            >
              下个动作
            </button>
            <label className="mc-check-btn" style={{ padding: "3px 8px", fontSize: 11 }}>
              <input type="checkbox" checked={autoRotate} onChange={(e) => setAutoRotate(e.target.checked)} /> 自动旋转
            </label>
            <label className="mc-check-btn" style={{ padding: "3px 8px", fontSize: 11 }}>
              <input type="checkbox" checked={enchanted} onChange={(e) => setEnchanted(e.target.checked)} /> 附魔流光
            </label>
            {bodyMode !== "stand" && (
              <label className="mc-check-btn" style={{ padding: "3px 8px", fontSize: 11 }}>
                <input type="checkbox" checked={skinOverlay} onChange={(e) => setSkinOverlay(e.target.checked)} /> 皮肤外层
              </label>
            )}
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 8 }}>
            <button type="button" className="mc-btn sm" onClick={() => { setAutoRotate(false); if (threeRef.current) { threeRef.current.rotY = -0.3; threeRef.current.rotX = 0.14; } }}>正面</button>
            <button type="button" className="mc-btn sm" onClick={() => { setAutoRotate(false); if (threeRef.current) { threeRef.current.rotY = Math.PI - 0.3; threeRef.current.rotX = 0.14; } }}>背面</button>
            <button type="button" className="mc-btn sm" onClick={handleRandom}>随机混搭</button>
            <button type="button" className="mc-btn sm" onClick={() => applyToTargets((p) => ({ ...p, pattern: "none" }))}>清除纹饰</button>
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 10 }}>
            <button type="button" className="mc-btn primary" onClick={exportPng}>导出高清透明 PNG</button>
            <button type="button" className="mc-btn" onClick={() => copyText(location.href, showToast)}>复制分享链接</button>
            <button type="button" className="mc-btn" onClick={() => { setImportError(""); setCodeModalOpen(true); }}>导入 / 导出</button>
          </div>
        </div>

        {/* Right Spacious Configuration Column */}
        <div className="mc-box">
          <div className="mc-box-header">
            <h2 className="mc-box-title">搭配面板</h2>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
              {([["all", "整套统一"], ["helmet", "头盔"], ["chestplate", "胸甲"], ["leggings", "护腿"], ["boots", "靴子"]] as const).map(([k, lbl]) => (
                <button key={k} type="button" className={`mc-btn sm${editSlot === k ? " active" : ""}`} onClick={() => setEditSlot(k)}>
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          <div className="mc-sec-title">
            <span>1. 盔甲材质</span>
            <div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>
              {PRESET_SETS.map((pr) => (
                <button
                  key={pr.id}
                  type="button"
                  className="mc-btn sm"
                  onClick={() => {
                    const pc = { armor: pr.armor, pattern: pr.pattern, ore: pr.ore, dye: pr.dye || DEFAULT_LEATHER_DYE };
                    setPieces({ helmet: { ...pc }, chestplate: { ...pc }, leggings: { ...pc }, boots: { ...pc } });
                    setOffhand(pr.offhand);
                    showToast(`已应用套装：${pr.label}`);
                  }}
                >
                  {pr.label}
                </button>
              ))}
            </div>
          </div>
          <div className="mc-chip-grid">
            {ARMOR_MATERIALS.filter((m) => !(m.helmetOnly && editSlot !== "helmet" && editSlot !== "all")).map((m) => {
              const itemId = getArmorItemId(m.id, m.helmetOnly ? "helmet" : sampleSlot);
              return (
                <button
                  key={m.id}
                  type="button"
                  className={`mc-btn mc-chip${refPiece.armor === m.id ? " active" : ""}`}
                  onClick={() =>
                    applyToTargets((p, slot) => (m.id === "turtle" && slot !== "helmet" ? p : { ...p, armor: m.id }))
                  }
                >
                  {itemId && settings.dataBase && <img src={`${settings.dataBase}/${iconDirFor(settings.dataPaths, "64")}/${itemId}.png`} alt="" />}
                  <span>{m.label}</span>
                </button>
              );
            })}
          </div>

          {showDye && (
            <div className="mc-well" style={{ marginTop: 10 }}>
              <div className="mc-sec-title" style={{ marginTop: 0 }}>
                <span>皮革染色（16 原版染料 + 任意 RGB）</span>
                <button
                  type="button"
                  className="mc-btn sm"
                  onClick={() => applyToTargets((p) => (p.armor === "leather" ? { ...p, dye: DEFAULT_LEATHER_DYE } : p))}
                >
                  恢复原色
                </button>
              </div>
              <div className="mc-dye-row">
                {LEATHER_DYES.map((d) => (
                  <button
                    key={d.hex}
                    type="button"
                    className={`mc-dye-swatch${curDye === d.hex.toUpperCase() ? " active" : ""}`}
                    style={{ background: d.hex }}
                    title={`${d.name} (${d.hex})`}
                    onClick={() => applyToTargets((p) => (p.armor === "leather" ? { ...p, dye: d.hex.toUpperCase() } : p))}
                  />
                ))}
                <input
                  type="color"
                  value={curDye}
                  onChange={(e) => {
                    const hex = e.target.value.toUpperCase();
                    applyToTargets((p) => (p.armor === "leather" ? { ...p, dye: hex } : p));
                  }}
                  style={{ width: 32, height: 28, border: "2px solid #000", padding: 0, cursor: "pointer" }}
                  title="自定义 RGB"
                />
                <code>{curDye}</code>
              </div>
            </div>
          )}

          <div className="mc-sec-title">
            <span>2. 副手装备（3D 盾牌 / 旗帜盾 / 图腾）</span>
            {offhand === "banner_shield" && (
              <button type="button" className="mc-btn sm primary" onClick={handlePasteBanner}>
                粘贴旗帜工坊 ?b= 码
              </button>
            )}
          </div>
          <div className="mc-chip-grid">
            {[
              { id: "none" as OffhandKind, label: "不装备副手", icon: "" },
              { id: "shield" as OffhandKind, label: "原版 3D 盾牌", icon: "shield" },
              { id: "banner_shield" as OffhandKind, label: "3D 旗帜盾", icon: "shield" },
              { id: "totem" as OffhandKind, label: "不死图腾", icon: "totem_of_undying" },
            ].map((o) => (
              <button key={o.id} type="button" className={`mc-btn mc-chip${offhand === o.id ? " active" : ""}`} onClick={() => setOffhand(o.id)}>
                {o.icon && settings.dataBase && <img src={`${settings.dataBase}/${iconDirFor(settings.dataPaths, "64")}/${o.icon}.png`} alt="" />}
                <span>{o.label}</span>
              </button>
            ))}
          </div>

          <div className="mc-sec-title"><span>3. 特殊穿戴（鞘翅 / 南瓜头 / 7 种怪物头颅）</span></div>
          <div className="mc-chip-grid">
            {SPECIAL_WEARABLES.filter((w) => editSlot === "all" || w.slot === editSlot).map((w) => (
              <button
                key={w.id}
                type="button"
                className={`mc-btn mc-chip${pieces[w.slot].armor === w.id ? " active" : ""}`}
                onClick={() => setPieces((prev) => ({ ...prev, [w.slot]: { ...prev[w.slot], armor: w.id, pattern: "none" } }))}
              >
                {settings.dataBase && <img src={`${settings.dataBase}/${iconDirFor(settings.dataPaths, "64")}/${w.itemId}.png`} alt="" />}
                <span>{w.label}</span>
              </button>
            ))}
          </div>

          <div className="mc-sec-title"><span>4. 纹饰图案（全部 18 种官方 3D 纹饰）</span></div>
          <div className="mc-chip-grid">
            {patterns.map((pat) => {
              const tpl = pat === "none" ? "" : `${pat}_armor_trim_smithing_template`;
              return (
                <button
                  key={pat}
                  type="button"
                  className={`mc-btn mc-chip${refPiece.pattern === pat ? " active" : ""}`}
                  onClick={() => applyToTargets((p) => (NON_TRIMMABLE_WEARABLES.has(p.armor) ? p : { ...p, pattern: pat }))}
                >
                  {tpl && settings.dataBase && <img src={`${settings.dataBase}/${iconDirFor(settings.dataPaths, "64")}/${tpl}.png`} alt="" />}
                  <span>{PATTERN_ZH[pat] || pat}</span>
                </button>
              );
            })}
          </div>

          <div className="mc-sec-title"><span>5. 纹饰矿石颜色（同材质自动采用深色色板）</span></div>
          <div className="mc-chip-grid">
            {ores.map((ore) => {
              const info = ORE_INFO[ore];
              return (
                <button
                  key={ore}
                  type="button"
                  className={`mc-btn mc-chip${refPiece.ore === ore ? " active" : ""}`}
                  onClick={() =>
                    applyToTargets((p) =>
                      NON_TRIMMABLE_WEARABLES.has(p.armor)
                        ? p
                        : { ...p, ore, pattern: p.pattern === "none" ? "silence" : p.pattern }
                    )
                  }
                >
                  <span className="mc-ore-dot" style={{ background: info.color }} />
                  {settings.dataBase && <img src={`${settings.dataBase}/${iconDirFor(settings.dataPaths, "64")}/${info.itemId}.png`} alt="" />}
                  <span>{info.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {codeModalOpen && (
        <div className="mc-modal-backdrop" onClick={(e) => e.target === e.currentTarget && setCodeModalOpen(false)}>
          <div className="mc-modal">
            <div className="mc-modal-head">
              <span>导入 / 导出盔甲纹饰参数（Base64 / JSON）</span>
              <button type="button" className="mc-btn sm" onClick={() => setCodeModalOpen(false)}>×</button>
            </div>
            <div className="mc-modal-body">
              <div style={{ fontSize: 12, fontWeight: 700 }}>导出 · Base64URL (<code>?t=</code>，点击代码块直接复制)</div>
              <pre className="mc-code mc-copy" title="点击复制 Base64URL" onClick={() => copyText(b64, showToast)}>{b64}</pre>
              <div style={{ fontSize: 12, fontWeight: 700 }}>导出 · Compact JSON</div>
              <pre className="mc-code mc-copy" title="点击复制 JSON" onClick={() => copyText(JSON.stringify(payload), showToast)}>{JSON.stringify(payload)}</pre>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 14 }}>
                <button type="button" className="mc-btn primary" onClick={() => copyText(location.href, showToast)}>复制分享链接</button>
                <button type="button" className="mc-btn" onClick={() => copyText(b64, showToast)}>复制 Base64</button>
                <button type="button" className="mc-btn" onClick={() => copyText(JSON.stringify(payload), showToast)}>复制 JSON</button>
              </div>

              <div className="mc-well">
                <div style={{ fontSize: 12, fontWeight: 800, marginBottom: 6 }}>
                  导入配置（支持 Base64URL、Compact/完整 JSON 或含 <code>?t=</code> 的分享链接）
                </div>
                <textarea
                  className="mc-input"
                  rows={3}
                  style={{ width: "100%", height: "auto", padding: "7px 9px", fontFamily: "ui-monospace, Consolas, monospace", fontSize: 11, resize: "vertical" }}
                  value={importInput}
                  onChange={(e) => {
                    setImportInput(e.target.value);
                    if (importError) setImportError("");
                  }}
                  placeholder='例如粘贴 eyJwIjpbWzYsMTEsNV0uLi5dfQ 或 {"p":[[6,11,5],[6,11,5],[6,11,5],[6,11,5]],"m":2,"a":12}'
                />
                {importError && (
                  <div style={{ color: "#7f1d1d", background: "#fecaca", border: "1px solid #7f1d1d", padding: "4px 8px", fontSize: 11, fontWeight: 700, marginTop: 6 }}>
                    {importError}
                  </div>
                )}
                <div style={{ display: "flex", gap: 6, marginTop: 8, flexWrap: "wrap" }}>
                  <button type="button" className="mc-btn primary sm" onClick={handleImportCode}>
                    导入并应用
                  </button>
                  <button
                    type="button"
                    className="mc-btn sm"
                    onClick={() => {
                      setImportInput(JSON.stringify(payload));
                      setImportError("");
                    }}
                  >
                    填入当前 JSON 编辑
                  </button>
                  {importInput && (
                    <button type="button" className="mc-btn sm" onClick={() => { setImportInput(""); setImportError(""); }}>
                      清空
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </ClassicShell>
  );
}
