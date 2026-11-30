import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import type { Entity3DModel, VariantsManifest } from "../packages/schema/index.ts";

describe("variants manifest & baby entity 3D models", () => {
  it("exports block states, property schemas, and baby/adult entity forms cleanly when ./data-dist is present", () => {
    const variantsPath = path.resolve("data-dist/data/variants.json");
    if (!fs.existsSync(variantsPath)) return;

    const doc = JSON.parse(fs.readFileSync(variantsPath, "utf8")) as VariantsManifest;
    assert.ok(doc.propertyDefs.honey_level);
    assert.ok(doc.propertyDefs.open_bit);

    assert.ok(doc.blocks.bee_nest?.properties?.includes("honey_level"));
    assert.ok(doc.blocks.bee_nest?.visualStates?.some((s) => s.key === "front_honey" && s.label === "满蜜"));
    assert.ok(doc.blocks.barrel?.properties?.includes("open_bit"));
    assert.ok(doc.blocks.barrel?.visualStates?.some((s) => s.key === "top_open" && s.label === "打开"));
    assert.equal(doc.blocks.beetroot?.visualStates?.length, 3);

    const turtleBaby = doc.entities.turtle?.find((v) => v.isBaby);
    assert.ok(turtleBaby);
    assert.equal(turtleBaby.modelId, "turtle__baby");

    const babyModelPath = path.resolve("data-dist/models/entities/turtle__baby.json");
    assert.equal(fs.existsSync(babyModelPath), true);
    const babyModel = JSON.parse(fs.readFileSync(babyModelPath, "utf8")) as Entity3DModel;
    assert.equal(babyModel.type, "entity3d");
    assert.equal(babyModel.textureAsset.kind, "url");
    assert.ok(babyModel.bones.length > 0);

    const beeVariants = doc.entities.bee || [];
    assert.ok(beeVariants.some((v) => v.isBaby && v.modelId === "bee__baby"));
    assert.ok(beeVariants.some((v) => v.key === "angry"));
    assert.ok(beeVariants.some((v) => v.key === "nectar"));
  });
});
