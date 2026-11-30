import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  FACE_NORMALS,
  createStandardCubeModel,
  defaultBlockFaceUv,
  getBoxFaceCorners,
  normalizeDisplayGui,
} from "../packages/renderer/index.ts";

describe("renderer", () => {
  it("provides standard Minecraft GUI display transform defaults", () => {
    assert.deepEqual(normalizeDisplayGui(), {
      rotation: [30, 225, 0],
      translation: [0, 0, 0],
      scale: [0.625, 0.625, 0.625],
    });
  });

  it("computes face normals, default block UVs, and box face corners", () => {
    assert.deepEqual(FACE_NORMALS.up, [0, 1, 0]);
    assert.deepEqual(FACE_NORMALS.north, [0, 0, -1]);
    assert.deepEqual(defaultBlockFaceUv("south", [0, 0, 0], [16, 16, 16]), [0, 0, 16, 16]);
    assert.equal(getBoxFaceCorners("up", [0, 0, 0], [16, 16, 16]).length, 4);
  });

  it("synthesizes a standard 6-face Block3DModel from texture URLs", () => {
    const model = createStandardCubeModel(
      "furnace",
      {
        front: "https://cdn.example.com/textures/blocks/furnace_front_off.png",
        up_down: "https://cdn.example.com/textures/blocks/furnace_top.png",
        side: "https://cdn.example.com/textures/blocks/furnace_side.png",
      },
      { tintColor: 0x79c05a }
    );

    assert.equal(model.id, "furnace");
    assert.equal(model.type, "block3d");
    assert.equal(model.tintColor, 0x79c05a);
    assert.equal(model.parts.length, 1);
    const faces = model.parts[0].elements[0].faces;
    assert.equal(Object.keys(faces).length, 6);
    assert.equal(
      model.textures[faces.north!.texKey].kind,
      "url"
    );
    assert.equal(faces.up!.texKey, faces.down!.texKey);
  });
});
