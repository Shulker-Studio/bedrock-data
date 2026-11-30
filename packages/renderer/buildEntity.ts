import * as THREE from "three";
import type { Entity3DModel, FaceDir } from "../schema/index.ts";
import { buildBlockPartsIntoGroup } from "./buildBlock.ts";
import { FACE_NORMALS, createFaceGeometry, getBoxFaceCorners } from "./geometry.ts";
import type { ShadeableMeshEntry } from "./shading.ts";
import type { TextureCache } from "./textureCache.ts";

export async function buildEntityGroup(
  model: Entity3DModel,
  textureCache: TextureCache
): Promise<{
  root: THREE.Group;
  modelRoot: THREE.Group;
  shadeEntries: ShadeableMeshEntry[];
  boundingSize: THREE.Vector3;
  dispose(): void;
}> {
  const tw = model.textureWidth || 64;
  const th = model.textureHeight || 64;

  const tex = await textureCache.getEntityTexture(
    model.textureKey,
    model.textureAsset,
    model.overlayTextureAsset,
    model.baseTintColor,
    [tw, th]
  );

  const root = new THREE.Group();
  const modelRoot = new THREE.Group();
  const shadeEntries: ShadeableMeshEntry[] = [];

  const buildCubeFace = (
    dir: FaceDir,
    from: [number, number, number],
    to: [number, number, number],
    rawUv: [number, number, number, number],
    uvRot: number,
    translucentOpacity?: number
  ): THREE.Mesh => {
    const corners = getBoxFaceCorners(dir, from, to);
    const geom = createFaceGeometry(corners, rawUv, tw, th, uvRot, 0.04);

    const isFlatPlane = from[0] === to[0] || from[1] === to[1] || from[2] === to[2];
    const isTranslucent = translucentOpacity !== undefined && translucentOpacity < 1;
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      color: 0xffffff,
      alphaTest: isTranslucent ? 0.01 : 0.1,
      transparent: isTranslucent,
      opacity: isTranslucent ? translucentOpacity : 1,
      depthWrite: !isTranslucent,
      side: (isTranslucent || model.cullBackfaces) && !isFlatPlane ? THREE.FrontSide : THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geom, mat);
    if (isTranslucent) mesh.renderOrder = 2;
    shadeEntries.push({
      mesh,
      localNormal: FACE_NORMALS[dir],
      shade: true,
      shadeOverrideUp: false,
      tintHex: 0xffffff,
      mode: "entity",
    });
    return mesh;
  };

  const boneNodes = new Map<string, { group: THREE.Group; pivot: [number, number, number] }>();
  for (const b of model.bones) {
    const g = new THREE.Group();
    g.rotation.order = "ZYX";
    const [rx, ry, rz] = b.rotation;
    g.rotation.set((-rx * Math.PI) / 180, (-ry * Math.PI) / 180, (rz * Math.PI) / 180);
    boneNodes.set(b.name, { group: g, pivot: b.pivot });
  }

  for (const b of model.bones) {
    const node = boneNodes.get(b.name)!;
    const parentNode = b.parent ? boneNodes.get(b.parent) : null;
    const [ox, oy, oz] = b.positionOffset ?? [0, 0, 0];
    if (parentNode) {
      node.group.position.set(
        b.pivot[0] - parentNode.pivot[0] + ox,
        b.pivot[1] - parentNode.pivot[1] + oy,
        b.pivot[2] - parentNode.pivot[2] + oz
      );
      parentNode.group.add(node.group);
    } else {
      node.group.position.set(b.pivot[0] + ox, b.pivot[1] + oy, b.pivot[2] + oz);
      modelRoot.add(node.group);
    }
    if (b.scale) {
      node.group.scale.set(b.scale[0], b.scale[1], b.scale[2]);
    }

    const cubeContainer = new THREE.Group();
    if (b.bindPoseRotation) {
      cubeContainer.rotation.order = "ZYX";
      cubeContainer.rotation.set(
        (-b.bindPoseRotation[0] * Math.PI) / 180,
        (-b.bindPoseRotation[1] * Math.PI) / 180,
        (b.bindPoseRotation[2] * Math.PI) / 180
      );
    }
    node.group.add(cubeContainer);

    for (const cube of b.cubes) {
      const cubeParent = new THREE.Group();
      const cubeCenter: [number, number, number] = [
        (cube.from[0] + cube.to[0]) * 0.5,
        (cube.from[1] + cube.to[1]) * 0.5,
        (cube.from[2] + cube.to[2]) * 0.5,
      ];
      const cp = cube.pivot ?? (cube.rotation ? cubeCenter : b.pivot);
      cubeParent.position.set(cp[0] - b.pivot[0], cp[1] - b.pivot[1], cp[2] - b.pivot[2]);
      if (cube.rotation) {
        cubeParent.rotation.order = "ZYX";
        cubeParent.rotation.set(
          (-cube.rotation[0] * Math.PI) / 180,
          (-cube.rotation[1] * Math.PI) / 180,
          (cube.rotation[2] * Math.PI) / 180
        );
      }
      const relFrom: [number, number, number] = [
        cube.from[0] - cp[0],
        cube.from[1] - cp[1],
        cube.from[2] - cp[2],
      ];
      const relTo: [number, number, number] = [
        cube.to[0] - cp[0],
        cube.to[1] - cp[1],
        cube.to[2] - cp[2],
      ];
      for (const [dir, fspec] of Object.entries(cube.faces)) {
        if (!fspec) continue;
        cubeParent.add(
          buildCubeFace(
            dir as FaceDir,
            relFrom,
            relTo,
            fspec.uv,
            fspec.rotation ?? 0,
            b.translucentOpacity
          )
        );
      }
      cubeContainer.add(cubeParent);
    }
  }

  if (model.cargoBlock) {
    const cb = model.cargoBlock;
    const cargoHolder = new THREE.Group();
    if (model.cargoTransform) {
      const s = model.cargoTransform.scale;
      cargoHolder.scale.set(s, s, s);
      cargoHolder.position.set(
        model.cargoTransform.position[0],
        model.cargoTransform.position[1],
        model.cargoTransform.position[2]
      );
      if (model.cargoTransform.rotY) {
        cargoHolder.rotation.y = (model.cargoTransform.rotY * Math.PI) / 180;
      }
    } else {
      modelRoot.updateMatrixWorld(true);
      const cartBox = new THREE.Box3().setFromObject(modelRoot);
      const cartCenter = new THREE.Vector3();
      cartBox.getCenter(cartCenter);
      cargoHolder.scale.set(0.72, 0.72, 0.72);
      cargoHolder.position.set(cartCenter.x, cartBox.min.y + 2.5, cartCenter.z);
      if (model.id === "chest_minecart") {
        cargoHolder.rotation.y = Math.PI / 2;
      }
    }

    const cargoInner = new THREE.Group();
    cargoInner.position.set(0, 8, 0);
    cargoHolder.add(cargoInner);

    await buildBlockPartsIntoGroup(cb.parts, cb.textures, textureCache, cargoInner, shadeEntries, {
      tintColor: cb.tintColor,
      translucentOpacity: cb.translucentOpacity,
      mode: "entity",
      partRotationOrder: "YXZ",
    });

    modelRoot.add(cargoHolder);
  }

  const [crx, cry, crz] = model.cameraRotation;
  root.rotation.order = "XYZ";
  root.rotation.set((crx * Math.PI) / 180, (cry * Math.PI) / 180, (crz * Math.PI) / 180);
  root.add(modelRoot);
  root.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(root);
  const center = new THREE.Vector3();
  const boundingSize = new THREE.Vector3();
  box.getCenter(center);
  box.getSize(boundingSize);
  root.position.set(-center.x, -center.y, -center.z);

  return {
    root,
    modelRoot,
    shadeEntries,
    boundingSize,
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
