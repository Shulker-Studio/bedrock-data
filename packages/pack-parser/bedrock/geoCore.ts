import type {
  EntityBoneSpec,
  EntityCubeFaceUvSpec,
  EntityCubeSpec,
  FaceDir,
} from "../../schema/index.ts";

export interface BedrockCubeFaceUv {
  uv: [number, number];
  uv_size: [number, number];
  uv_rotation?: number;
}

export interface BedrockRawCube {
  origin?: [number, number, number];
  size?: [number, number, number];
  uv?: [number, number] | Partial<Record<FaceDir, BedrockCubeFaceUv>>;
  inflate?: number;
  mirror?: boolean;
  pivot?: [number, number, number];
  rotation?: [number, number, number];
}

export interface BedrockRawBone {
  name: string;
  parent?: string;
  pivot?: [number, number, number];
  rotation?: [number, number, number];
  bind_pose_rotation?: [number, number, number];
  inflate?: number;
  mirror?: boolean;
  neverRender?: boolean;
  reset?: boolean;
  cubes?: BedrockRawCube[];
}

export interface ParsedBedrockGeo {
  identifier: string;
  parentId?: string;
  textureWidth: number;
  textureHeight: number;
  /** False when legacy 1.8 JSON omitted texturewidth/textureheight (should match actual texture file dimensions) */
  explicitTextureSize: boolean;
  bones: BedrockRawBone[];
}

export interface BonePoseOverride {
  rotation?: [number, number, number];
  bindPoseRotation?: [number, number, number];
  positionOffset?: [number, number, number];
  scale?: [number, number, number];
}

/**
 * Pure cross-platform PNG / TGA pixel dimension reader (zero Node fs / Buffer dependency).
 */
export function readImageDimensionsFromBytes(
  bytes: Uint8Array,
  format: "png" | "tga"
): { width: number; height: number } | null {
  try {
    if (format === "png") {
      if (bytes.length < 24) return null;
      const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      const width = view.getUint32(16, false);
      const height = view.getUint32(20, false);
      return width > 0 && height > 0 ? { width, height } : null;
    }
    if (bytes.length < 18) return null;
    const width = bytes[12] | (bytes[13] << 8);
    const height = bytes[14] | (bytes[15] << 8);
    return width > 0 && height > 0 ? { width, height } : null;
  } catch {
    return null;
  }
}

/**
 * Computes Bedrock Box UV pixel coordinates `[u1, v1, u2, v2]` for all 6 faces of a cube.
 */
export function buildBoxFaces(
  size: [number, number, number],
  uvOrigin: [number, number],
  mirror: boolean
): Partial<Record<FaceDir, EntityCubeFaceUvSpec>> {
  const w = Math.floor(size[0]);
  const h = Math.floor(size[1]);
  const d = Math.floor(size[2]);
  const [u, v] = uvOrigin;

  let up: [number, number, number, number] = [u + d, v + d, u + d + w, v];
  let down: [number, number, number, number] = [u + d + w, v, u + d + w + w, v + d];
  let north: [number, number, number, number] = [u + d + w, v + d, u + d, v + d + h];
  let south: [number, number, number, number] = [u + d + w + d + w, v + d, u + d + w + d, v + d + h];
  let west: [number, number, number, number] = [u + d, v + d, u, v + d + h];
  let east: [number, number, number, number] = [u + d + w + d, v + d, u + d + w, v + d + h];

  if (mirror) {
    const flipU = (r: [number, number, number, number]): [number, number, number, number] => [
      r[2],
      r[1],
      r[0],
      r[3],
    ];
    up = flipU(up);
    down = flipU(down);
    north = flipU(north);
    south = flipU(south);
    const oldEast = east;
    east = flipU(west);
    west = flipU(oldEast);
  }

  const faces: Partial<Record<FaceDir, EntityCubeFaceUvSpec>> = {};
  if (w > 0 && d > 0) {
    faces.up = { uv: up };
    faces.down = { uv: down };
  }
  if (w > 0 && h > 0) {
    faces.north = { uv: north };
    faces.south = { uv: south };
  }
  if (d > 0 && h > 0) {
    faces.east = { uv: east };
    faces.west = { uv: west };
  }
  if (w === 0 && d > 0 && h > 0) {
    faces.east = { uv: [u, v + d, u + d, v + d + h] };
  }
  if (h === 0 && w > 0 && d > 0) {
    faces.up = { uv: [u + d + w, v + d, u + d, v] };
  }
  if (d === 0 && w > 0 && h > 0) {
    faces.north = { uv: [u, v, u + w, v + h] };
  }
  return faces;
}

export function buildPerFaceUvs(
  perFace: Partial<Record<FaceDir, BedrockCubeFaceUv>>,
  size: [number, number, number]
): Partial<Record<FaceDir, EntityCubeFaceUvSpec>> {
  const out: Partial<Record<FaceDir, EntityCubeFaceUvSpec>> = {};
  const [sx, sy, sz] = size;
  const dirs: FaceDir[] = ["up", "down", "north", "south", "east", "west"];
  for (const dir of dirs) {
    const spec = perFace[dir];
    if (!spec || !Array.isArray(spec.uv)) continue;
    const [u, v] = spec.uv;
    const defaultSize: [number, number] =
      dir === "east" || dir === "west" ? [sz, sy] : dir === "north" || dir === "south" ? [sx, sy] : [sx, sz];
    const [uw, vh] = Array.isArray(spec.uv_size) ? spec.uv_size : defaultSize;
    if (uw === 0 && vh === 0) continue;
    if (dir === "up") {
      out[dir] = { uv: [u + uw, v + vh, u, v], rotation: spec.uv_rotation ?? 0 };
    } else if (dir === "down") {
      out[dir] = { uv: [u + uw, v, u, v + vh], rotation: spec.uv_rotation ?? 0 };
    } else {
      out[dir] = { uv: [u, v, u + uw, v + vh], rotation: spec.uv_rotation ?? 0 };
    }
  }
  return out;
}

/**
 * Parses modern (1.12+/1.16+ `minecraft:geometry`) or legacy (1.8/1.10 `geometry.*`) Bedrock `.geo.json` objects.
 */
export function parseBedrockGeoJson(data: Record<string, unknown>): ParsedBedrockGeo[] {
  const results: ParsedBedrockGeo[] = [];

  const modernList = data["minecraft:geometry"];
  if (Array.isArray(modernList)) {
    for (const raw of modernList) {
      if (!raw || typeof raw !== "object") continue;
      const obj = raw as {
        description?: { identifier?: string; texture_width?: number; texture_height?: number };
        bones?: BedrockRawBone[];
      };
      const fullId = obj.description?.identifier;
      if (!fullId) continue;
      const [id, parentId] = fullId.split(":");
      results.push({
        identifier: id,
        parentId: parentId || undefined,
        textureWidth: obj.description?.texture_width ?? 64,
        textureHeight: obj.description?.texture_height ?? 64,
        explicitTextureSize:
          obj.description?.texture_width !== undefined && obj.description?.texture_height !== undefined,
        bones: Array.isArray(obj.bones) ? obj.bones : [],
      });
    }
    return results;
  }

  for (const [key, val] of Object.entries(data)) {
    if (!key.startsWith("geometry.") || !val || typeof val !== "object") continue;
    const obj = val as {
      texturewidth?: number;
      textureheight?: number;
      bones?: BedrockRawBone[];
    };
    const [id, parentId] = key.split(":");
    results.push({
      identifier: id,
      parentId: parentId || undefined,
      textureWidth: obj.texturewidth ?? 64,
      textureHeight: obj.textureheight ?? 32,
      explicitTextureSize: obj.texturewidth !== undefined && obj.textureheight !== undefined,
      bones: Array.isArray(obj.bones) ? obj.bones : [],
    });
  }
  return results;
}

export function resolveGeoInheritance(
  geometries: Map<string, ParsedBedrockGeo>,
  geoId: string,
  depth = 0
): ParsedBedrockGeo | null {
  if (depth > 10) return null;
  const geo = geometries.get(geoId);
  if (!geo) return null;
  if (!geo.parentId) return geo;

  const parent = resolveGeoInheritance(geometries, geo.parentId, depth + 1);
  if (!parent) return geo;

  const appendParentCubes = geo.identifier.startsWith("geometry.sheep") && Boolean(geo.parentId?.includes("sheared"));
  const boneMap = new Map<string, BedrockRawBone>();
  for (const b of parent.bones) {
    boneMap.set(b.name, { ...b });
  }
  for (const b of geo.bones) {
    const existing = boneMap.get(b.name);
    if (!existing || b.reset) {
      boneMap.set(b.name, { ...b });
    } else {
      const mergedCubes =
        appendParentCubes && existing.cubes && b.cubes
          ? [...existing.cubes, ...b.cubes]
          : b.cubes ?? existing.cubes;
      boneMap.set(b.name, {
        ...existing,
        ...b,
        cubes: mergedCubes,
      });
    }
  }
  return {
    identifier: geo.identifier,
    textureWidth: geo.explicitTextureSize ? geo.textureWidth : parent.textureWidth,
    textureHeight: geo.explicitTextureSize ? geo.textureHeight : parent.textureHeight,
    explicitTextureSize: geo.explicitTextureSize || parent.explicitTextureSize,
    bones: [...boneMap.values()],
  };
}

export function convertGeoBonesToEntitySpec(
  geo: ParsedBedrockGeo,
  options: {
    hiddenBones?: Set<string>;
    poseOverrides?: Record<string, BonePoseOverride>;
  } = {}
): EntityBoneSpec[] {
  const hiddenBones = options.hiddenBones;
  const poseOverrides = options.poseOverrides;

  return geo.bones.map((bone) => {
    const boneMirror = Boolean(bone.mirror);
    const boneInflate = bone.inflate ?? 0;
    const pose = poseOverrides?.[bone.name];
    const rot: [number, number, number] = pose?.rotation ?? bone.rotation ?? [0, 0, 0];
    const bindPoseRot: [number, number, number] | undefined =
      pose?.bindPoseRotation ?? bone.bind_pose_rotation;
    const pivot: [number, number, number] = bone.pivot ?? [0, 0, 0];
    const neverRender = Boolean(bone.neverRender) || Boolean(hiddenBones?.has(bone.name));

    const cubes: EntityCubeSpec[] = [];
    if (!neverRender && Array.isArray(bone.cubes)) {
      for (const c of bone.cubes) {
        if (!c.origin || !c.size) continue;
        const inf = c.inflate ?? boneInflate;
        const [ox, oy, oz] = c.origin;
        const [sx, sy, sz] = c.size;
        if (sx === 0 && sy === 0 && sz === 0) continue;

        const from: [number, number, number] = [ox - inf, oy - inf, oz - inf];
        const to: [number, number, number] = [ox + sx + inf, oy + sy + inf, oz + sz + inf];

        let faces: Partial<Record<FaceDir, EntityCubeFaceUvSpec>> = {};
        if (c.uv === undefined || Array.isArray(c.uv)) {
          const mirror = c.mirror !== undefined ? Boolean(c.mirror) : boneMirror;
          faces = buildBoxFaces([sx, sy, sz], c.uv ?? [0, 0], mirror);
        } else if (typeof c.uv === "object") {
          faces = buildPerFaceUvs(c.uv, [sx, sy, sz]);
        }
        if (Object.keys(faces).length === 0) continue;

        cubes.push({
          from,
          to,
          pivot: c.pivot,
          rotation: c.rotation,
          faces,
        });
      }
    }

    return {
      name: bone.name,
      parent: bone.parent,
      pivot,
      rotation: rot,
      positionOffset: pose?.positionOffset,
      scale: pose?.scale,
      bindPoseRotation: bindPoseRot,
      neverRender,
      cubes,
    };
  });
}
