import * as THREE from "three";
import type { FaceDir } from "../schema/index.ts";

export const FACE_NORMALS: Record<FaceDir, [number, number, number]> = {
  up: [0, 1, 0],
  down: [0, -1, 0],
  north: [0, 0, -1],
  south: [0, 0, 1],
  east: [1, 0, 0],
  west: [-1, 0, 0],
};

export function defaultBlockFaceUv(
  dir: FaceDir,
  from: [number, number, number],
  to: [number, number, number]
): [number, number, number, number] {
  const [x1, y1, z1] = from;
  const [x2, y2, z2] = to;
  switch (dir) {
    case "north":
      return [16 - x2, 16 - y2, 16 - x1, 16 - y1];
    case "south":
      return [x1, 16 - y2, x2, 16 - y1];
    case "east":
      return [16 - z2, 16 - y2, 16 - z1, 16 - y1];
    case "west":
      return [z1, 16 - y2, z2, 16 - y1];
    case "up":
      return [x1, z1, x2, z2];
    case "down":
      return [x1, 16 - z2, x2, 16 - z1];
  }
}

export function getBoxFaceCorners(
  dir: FaceDir,
  from: [number, number, number],
  to: [number, number, number]
): [number, number, number][] {
  const [x1, y1, z1] = from;
  const [x2, y2, z2] = to;
  switch (dir) {
    case "up":
      return [
        [x1, y2, z1],
        [x2, y2, z1],
        [x1, y2, z2],
        [x2, y2, z2],
      ];
    case "down":
      return [
        [x1, y1, z2],
        [x2, y1, z2],
        [x1, y1, z1],
        [x2, y1, z1],
      ];
    case "south":
      return [
        [x1, y2, z2],
        [x2, y2, z2],
        [x1, y1, z2],
        [x2, y1, z2],
      ];
    case "north":
      return [
        [x2, y2, z1],
        [x1, y2, z1],
        [x2, y1, z1],
        [x1, y1, z1],
      ];
    case "east":
      return [
        [x2, y2, z2],
        [x2, y2, z1],
        [x2, y1, z2],
        [x2, y1, z1],
      ];
    case "west":
      return [
        [x1, y2, z1],
        [x1, y2, z2],
        [x1, y1, z1],
        [x1, y1, z2],
      ];
  }
}

export function createFaceGeometry(
  corners: [number, number, number][],
  uvRect: [number, number, number, number],
  texWidth: number,
  texHeight: number,
  uvRotation = 0,
  insetTexels = 0
): THREE.BufferGeometry {
  const epsU = insetTexels > 0 && Math.abs(uvRect[2] - uvRect[0]) >= 0.5 ? insetTexels / texWidth : 0;
  const epsV = insetTexels > 0 && Math.abs(uvRect[3] - uvRect[1]) >= 0.5 ? insetTexels / texHeight : 0;

  const u1 = uvRect[0] / texWidth + (uvRect[2] > uvRect[0] ? epsU : -epsU);
  const u2 = uvRect[2] / texWidth + (uvRect[2] > uvRect[0] ? -epsU : epsU);
  const v1 = 1 - uvRect[1] / texHeight + (uvRect[3] > uvRect[1] ? -epsV : epsV);
  const v2 = 1 - uvRect[3] / texHeight + (uvRect[3] > uvRect[1] ? epsV : -epsV);

  let uvs: Array<[number, number]> = [
    [u1, v1],
    [u2, v1],
    [u1, v2],
    [u2, v2],
  ];
  const rotSteps = (((uvRotation || 0) / 90) % 4 + 4) % 4;
  for (let r = 0; r < rotSteps; r++) {
    uvs = [uvs[2], uvs[0], uvs[3], uvs[1]];
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute(
    "position",
    new THREE.BufferAttribute(
      new Float32Array([
        ...corners[0],
        ...corners[2],
        ...corners[1],
        ...corners[1],
        ...corners[2],
        ...corners[3],
      ]),
      3
    )
  );
  geom.setAttribute(
    "uv",
    new THREE.BufferAttribute(
      new Float32Array([
        ...uvs[0],
        ...uvs[2],
        ...uvs[1],
        ...uvs[1],
        ...uvs[2],
        ...uvs[3],
      ]),
      2
    )
  );
  return geom;
}
