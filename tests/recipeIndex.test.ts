import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import type { BedrockRecipesBundle } from "../packages/schema/index.ts";
import {
  buildRecipeUsageIndex,
  extractRecipeIngredients,
  getCraftingTagsForItem,
  lookupIngredientUsages,
  lookupStationUsages,
} from "../web/src/lib/recipeIndex.ts";

describe("recipeIndex", () => {
  it("extracts deduplicated ingredients across all 4 recipe types", () => {
    assert.deepEqual(
      extractRecipeIngredients({
        t: "shaped",
        s: ["crafting_table"],
        p: ["DD", " S"],
        k: { D: "diamond", S: "stick" },
        out: 1,
      }),
      ["diamond", "stick"]
    );
    assert.deepEqual(
      extractRecipeIngredients({
        t: "shapeless",
        s: ["crafting_table"],
        in: ["iron_ingot", "iron_ingot", "flint"],
        out: 1,
      }),
      ["iron_ingot", "flint"]
    );
    assert.deepEqual(
      extractRecipeIngredients({
        t: "furnace",
        s: ["furnace", "blast_furnace"],
        in: "raw_iron",
        out: 1,
      }),
      ["raw_iron"]
    );
    assert.deepEqual(
      extractRecipeIngredients({
        t: "smithing",
        s: ["smithing_table"],
        tpl: "netherite_upgrade_smithing_template",
        base: "diamond_sword",
        add: "netherite_ingot",
        out: 1,
      }),
      ["netherite_upgrade_smithing_template", "diamond_sword", "netherite_ingot"]
    );
  });

  it("maps vanilla items safely to crafting tags", () => {
    assert.deepEqual(getCraftingTagsForItem("oak_planks"), ["#planks"]);
    assert.deepEqual(getCraftingTagsForItem("minecraft:oak_log"), ["#logs", "#logs_that_burn"]);
    assert.deepEqual(getCraftingTagsForItem("crimson_stem"), ["#logs"]);
    assert.deepEqual(getCraftingTagsForItem("red_wool"), ["#wool"]);
    assert.deepEqual(getCraftingTagsForItem("charcoal"), ["#coals"]);
    assert.deepEqual(getCraftingTagsForItem("cobblestone"), [
      "#stone_tool_materials",
      "#stone_crafting_materials",
    ]);
    assert.deepEqual(getCraftingTagsForItem("soul_soil"), ["#soul_fire_base_blocks"]);
    assert.deepEqual(getCraftingTagsForItem("copper_nugget"), ["#metal_nuggets"]);
    assert.deepEqual(getCraftingTagsForItem("red_mushroom"), ["#mushrooms_for_stew"]);
    assert.deepEqual(getCraftingTagsForItem("blue_egg"), ["#egg"]);
    assert.deepEqual(getCraftingTagsForItem("birch_slab"), ["#wooden_slabs"]);
    assert.deepEqual(getCraftingTagsForItem("diamond"), []);
  });

  it("builds reverse ingredient & station index with exact-first deduplication", () => {
    const bundle: BedrockRecipesBundle = {
      version: "1.26.60.5",
      generatedAt: "2026-01-01T00:00:00.000Z",
      totalRecipes: 5,
      outputCount: 4,
      tags: {},
      byOutput: {
        oak_stairs: [
          { t: "shaped", s: ["crafting_table"], p: ["P  ", "PP ", "PPP"], k: { P: "oak_planks" }, out: 4 },
        ],
        chest: [
          { t: "shaped", s: ["crafting_table"], p: ["PPP", "P P", "PPP"], k: { P: "#planks" }, out: 1 },
        ],
        stick: [
          { t: "shaped", s: ["crafting_table"], p: ["P", "P"], k: { P: "oak_planks" }, out: 4 },
          { t: "shaped", s: ["crafting_table"], p: ["P", "P"], k: { P: "#planks" }, out: 4 },
        ],
        netherite_sword: [
          {
            t: "smithing",
            s: ["smithing_table"],
            tpl: "netherite_upgrade_smithing_template",
            base: "diamond_sword",
            add: "netherite_ingot",
            out: 1,
          },
        ],
        stone_bricks: [
          { t: "shapeless", s: ["stonecutter"], in: ["stone"], out: 1 },
        ],
      },
    };

    const index = buildRecipeUsageIndex(bundle);

    const oakUses = lookupIngredientUsages(index, "oak_planks");
    assert.deepEqual(
      oakUses.map((u) => `${u.outputId}:${u.recipeIndex}:${u.viaTag}`),
      ["chest:0:true", "oak_stairs:0:false", "stick:0:false", "stick:1:true"]
    );

    const smithingUses = lookupStationUsages(index, "smithing_table");
    assert.equal(smithingUses.length, 1);
    assert.equal(smithingUses[0].outputId, "netherite_sword");

    const stonecutterUses = lookupStationUsages(index, "stonecutter_block");
    assert.equal(stonecutterUses.length, 1);
    assert.equal(stonecutterUses[0].outputId, "stone_bricks");
  });

  it("resolves diamond, iron_ingot, and smithing_table against local recipes.json when available", () => {
    const recipesFile = path.resolve("data-dist/data/recipes.json");
    if (!fs.existsSync(recipesFile)) return;

    const bundle = JSON.parse(fs.readFileSync(recipesFile, "utf8")) as BedrockRecipesBundle;
    const index = buildRecipeUsageIndex(bundle);

    assert.ok(lookupIngredientUsages(index, "diamond").length > 0);
    assert.ok(lookupIngredientUsages(index, "iron_ingot").length > 0);
    assert.ok(lookupStationUsages(index, "smithing_table").length > 0);
  });
});
