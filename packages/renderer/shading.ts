import * as THREE from "three";

export interface ShadeableMeshEntry {
  mesh: THREE.Mesh;
  localNormal: [number, number, number];
  shade: boolean;
  shadeOverrideUp: boolean;
  tintHex: number;
  mode: "block" | "entity";
}

/**
 * Applies classic Minecraft GUI directional shading based on each face's view-space normal.
 * Can be called once for static renders or per-frame during interactive rotation.
 */
export function applyMinecraftShading(entries: ShadeableMeshEntry[], root?: THREE.Object3D): void {
  root?.updateMatrixWorld(true);
  const normalMatrix = new THREE.Matrix3();
  const nVec = new THREE.Vector3();

  for (const entry of entries) {
    let mult = 1.0;
    if (entry.shade && !entry.shadeOverrideUp) {
      normalMatrix.getNormalMatrix(entry.mesh.matrixWorld);
      nVec
        .set(entry.localNormal[0], entry.localNormal[1], entry.localNormal[2])
        .applyMatrix3(normalMatrix)
        .normalize();

      if (entry.mode === "entity") {
        const raw = 0.78 + 0.22 * nVec.y - 0.12 * nVec.x + 0.05 * Math.max(0, nVec.z);
        mult = Math.max(0.55, Math.min(1.0, raw));
      } else {
        const raw = 0.78 + 0.24 * nVec.y - 0.12 * nVec.x + 0.04 * Math.max(0, nVec.z);
        mult = Math.max(0.52, Math.min(1.0, raw));
      }
    }

    const sr = ((entry.tintHex >> 16) & 0xff) / 255;
    const sg = ((entry.tintHex >> 8) & 0xff) / 255;
    const sb = (entry.tintHex & 0xff) / 255;
    const mat = entry.mesh.material;
    if (mat instanceof THREE.MeshBasicMaterial) {
      mat.color.setRGB(sr * mult, sg * mult, sb * mult, THREE.SRGBColorSpace);
    }
  }
}
