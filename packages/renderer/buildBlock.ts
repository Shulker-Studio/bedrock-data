import * as THREE from "three";
import type {
  Block3DModel,
  FaceDir,
  ModelDisplayTransform,
  RenderFaceSpec,
  RenderPartSpec,
  TextureSource,
} from "../schema/index.ts";
import {
  FACE_NORMALS,
  createFaceGeometry,
  defaultBlockFaceUv,
  getBoxFaceCorners,
} from "./geometry.ts";
import type { ShadeableMeshEntry } from "./shading.ts";
import type { TextureCache } from "./textureCache.ts";

export function normalizeDisplayGui(displayGui?: ModelDisplayTransform): {
  rotation: [number, number, number];
  translation: [number, number, number];
  scale: [number, number, number];
} {
  return {
    rotation: displayGui?.rotation ?? [30, 225, 0],
    translation: displayGui?.translation ?? [0, 0, 0],
    scale: displayGui?.scale ?? [0.625, 0.625, 0.625],
  };
}

export interface BuildBlockPartsOptions {
  tintColor?: number;
  translucentOpacity?: number;
  mode?: "block" | "entity";
  partRotationOrder?: "XYZ" | "YXZ";
}

export async function buildBlockPartsIntoGroup(
  parts: RenderPartSpec[],
  textures: Record<string, TextureSource>,
  textureCache: TextureCache,
  parentGroup: THREE.Group,
  shadeEntries: ShadeableMeshEntry[],
  options: BuildBlockPartsOptions = {}
): Promise<void> {
  const loadedTextures = new Map<string, THREE.Texture>();
  for (const [key, src] of Object.entries(textures)) {
    loadedTextures.set(key, await textureCache.getBlockTexture(key, src));
  }

  const tintColor = options.tintColor ?? 0xffffff;
  const mode = options.mode ?? "block";
  const partOrder = options.partRotationOrder ?? "XYZ";

  const buildFaceMesh = (
    dir: FaceDir,
    from: [number, number, number],
    to: [number, number, number],
    face: RenderFaceSpec,
    shade: boolean,
    shadeOverrideUp: boolean
  ): THREE.Mesh | null => {
    const tex = loadedTextures.get(face.texKey) ?? textureCache.get(face.texKey);
    if (!tex) return null;

    const corners = getBoxFaceCorners(dir, from, to);
    const rawUv = face.uv ?? defaultBlockFaceUv(dir, from, to);
    const geom = createFaceGeometry(corners, rawUv, 16, 16, face.rotation ?? 0, 0);

    const shouldTint = face.tintindex >= 0 && !face.preTinted;
    const tintHex = shouldTint ? tintColor : 0xffffff;

    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      color: 0xffffff,
      transparent: face.translucent,
      opacity: face.translucent && options.translucentOpacity !== undefined ? options.translucentOpacity : 1.0,
      alphaTest: face.translucent ? 0 : 0.1,
      depthWrite: !face.translucent,
      side: face.translucent || face.frontSideOnly ? THREE.FrontSide : THREE.DoubleSide,
    });

    const mesh = new THREE.Mesh(geom, mat);
    shadeEntries.push({
      mesh,
      localNormal: FACE_NORMALS[dir],
      shade,
      shadeOverrideUp,
      tintHex,
      mode,
    });
    return mesh;
  };

  for (const part of parts) {
    const partGroup = new THREE.Group();
    const inner = new THREE.Group();
    inner.position.set(-8, -8, -8);
    partGroup.add(inner);

    for (const el of part.elements) {
      const elGroup = new THREE.Group();
      for (const [dir, face] of Object.entries(el.faces)) {
        if (!face) continue;
        const m = buildFaceMesh(dir as FaceDir, el.from, el.to, face, el.shade, el.shadeOverrideUp);
        if (m) elGroup.add(m);
      }

      if (el.rotation && el.rotation.angle) {
        const [ox, oy, oz] = el.rotation.origin;
        const pivot = new THREE.Group();
        pivot.position.set(ox, oy, oz);
        elGroup.position.set(-ox, -oy, -oz);
        const rad = (el.rotation.angle * Math.PI) / 180;
        if (el.rotation.axis === "x") pivot.rotation.x = rad;
        if (el.rotation.axis === "y") pivot.rotation.y = rad;
        if (el.rotation.axis === "z") pivot.rotation.z = rad;
        if (el.rotation.rescale) {
          const sf = 1 / Math.cos(Math.abs(rad));
          if (el.rotation.axis === "x") pivot.scale.set(1, sf, sf);
          if (el.rotation.axis === "y") pivot.scale.set(sf, 1, sf);
          if (el.rotation.axis === "z") pivot.scale.set(sf, sf, 1);
        }
        pivot.add(elGroup);
        inner.add(pivot);
      } else {
        inner.add(elGroup);
      }
    }

    partGroup.rotation.order = partOrder;
    if (part.rotX) partGroup.rotation.x = -(part.rotX * Math.PI) / 180;
    if (part.rotY) partGroup.rotation.y = -(part.rotY * Math.PI) / 180;
    parentGroup.add(partGroup);
  }
}

export async function buildBlockGroup(
  model: Block3DModel,
  textureCache: TextureCache
): Promise<{ root: THREE.Group; shadeEntries: ShadeableMeshEntry[]; dispose(): void }> {
  const root = new THREE.Group();
  const [rx, ry, rz] = model.displayGui.rotation;
  const [tx, ty, tz] = model.displayGui.translation;
  const [sx, sy, sz] = model.displayGui.scale;

  root.position.set(tx, ty, tz);
  root.rotation.order = "XYZ";
  root.rotation.set((rx * Math.PI) / 180, (ry * Math.PI) / 180, (rz * Math.PI) / 180);
  root.scale.set(sx, sy, sz);

  const shadeEntries: ShadeableMeshEntry[] = [];
  await buildBlockPartsIntoGroup(model.parts, model.textures, textureCache, root, shadeEntries, {
    tintColor: model.tintColor,
    translucentOpacity: model.translucentOpacity,
    mode: "block",
  });

  return {
    root,
    shadeEntries,
    dispose() {
      for (const entry of shadeEntries) {
        entry.mesh.geometry.dispose();
        if (Array.isArray(entry.mesh.material)) {
          for (const m of entry.mesh.material) m.dispose();
        } else {
          entry.mesh.material.dispose();
        }
      }
    },
  };
}

/**
 * Synthesizes a standard 16x16x16 `Block3DModel` directly from `resolve-map.json` texture URLs.
 */
export function createStandardCubeModel(
  id: string,
  faceTextures: Partial<Record<string, string>>,
  options: { tintColor?: number; translucentOpacity?: number } = {}
): Block3DModel {
  const textures: Record<string, TextureSource> = {};
  const register = (key: string, url?: string): string | undefined => {
    if (!url) return undefined;
    if (!textures[key]) {
      textures[key] = { kind: "url", url };
    }
    return key;
  };

  const fallback =
    faceTextures.default ||
    faceTextures.block ||
    faceTextures.side ||
    faceTextures.front ||
    faceTextures.up ||
    faceTextures.up_down ||
    faceTextures.north ||
    Object.values(faceTextures).find(Boolean);

  const pickUrl = (...keys: string[]): string | undefined => {
    for (const k of keys) {
      if (faceTextures[k]) return faceTextures[k];
    }
    return fallback;
  };

  const faceUrlMap: Record<FaceDir, string | undefined> = {
    up: pickUrl("up", "up_down", "top"),
    down: pickUrl("down", "up_down", "bottom"),
    north: pickUrl("north", "front", "side"),
    south: pickUrl("south", "back", "side"),
    east: pickUrl("east", "side"),
    west: pickUrl("west", "side"),
  };

  const faces: RenderPartSpec["elements"][number]["faces"] = {};
  const isTranslucent = options.translucentOpacity !== undefined && options.translucentOpacity < 1;

  for (const dir of ["up", "down", "north", "south", "east", "west"] as const) {
    const url = faceUrlMap[dir];
    const texKey = register(url || "missing", url);
    if (!texKey) continue;
    faces[dir] = {
      texKey,
      uv: null,
      rotation: 0,
      tintindex: -1,
      preTinted: true,
      translucent: isTranslucent,
    };
  }

  return {
    id,
    type: "block3d",
    source: "standard-cube-url",
    textureOriginSummary: "bedrock-tex",
    tintColor: options.tintColor ?? 0xffffff,
    translucentOpacity: options.translucentOpacity,
    displayGui: normalizeDisplayGui(),
    parts: [
      {
        rotX: 0,
        rotY: 0,
        elements: [
          {
            from: [0, 0, 0],
            to: [16, 16, 16],
            rotation: null,
            shade: true,
            shadeOverrideUp: false,
            faces,
          },
        ],
      },
    ],
    textures,
  };
}
