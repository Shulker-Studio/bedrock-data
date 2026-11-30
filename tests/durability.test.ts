import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  calcDurability,
  durabilityColorHex,
  expectedEffectiveDurability,
  getMaxDurability,
  isArmorItem,
  normalizeItemId,
} from "../packages/resolver/durability.ts";

describe("durability", () => {
  it("normalizes item identifiers and legacy aliases", () => {
    assert.equal(normalizeItemId("minecraft:gold_pickaxe"), "golden_pickaxe");
    assert.equal(normalizeItemId("wood_sword"), "wooden_sword");
    assert.equal(normalizeItemId("turtle_shell"), "turtle_helmet");
    assert.equal(normalizeItemId("broken_elytra"), "elytra");
    assert.equal(normalizeItemId(""), "");
  });

  it("identifies armor slots and canonical Bedrock max durability", () => {
    assert.equal(isArmorItem("diamond_chestplate"), true);
    assert.equal(isArmorItem("diamond_sword"), false);
    assert.equal(getMaxDurability("diamond_pickaxe"), 1561);
    assert.equal(getMaxDurability("fishing_rod"), 384);
    assert.equal(getMaxDurability("stone"), null);
  });

  it("computes exact Minecraft HSV durability colors", () => {
    assert.equal(durabilityColorHex(1), "#00FF00");
    assert.equal(durabilityColorHex(0.5), "#FFFF00");
    assert.equal(durabilityColorHex(0), "#FF0000");
  });

  it("estimates effective durability under Unbreaking III", () => {
    assert.equal(expectedEffectiveDurability(1561, 3, false), 6244);
    // Armor formula: round(528 / (0.6 + 0.4 / 4)) = round(528 / 0.7) = 754
    assert.equal(expectedEffectiveDurability(528, 3, true), 754);
  });

  it("calculates full durability state in damage and remaining modes", () => {
    const half = calcDurability("iron_pickaxe", 125);
    assert.ok(half);
    assert.equal(half.max, 250);
    assert.equal(half.damage, 125);
    assert.equal(half.remaining, 125);
    assert.equal(half.showBar, true);
    assert.equal(half.broken, false);
    assert.equal(half.colorHex, "#FFFF00");
    assert.equal(half.cssVars["--mc-durability-color"], "#FFFF00");

    const rem = calcDurability("elytra", 100, { mode: "remaining", unbreaking: 3 });
    assert.ok(rem);
    assert.equal(rem.remaining, 100);
    assert.equal(rem.damage, 332);
    assert.equal(rem.effectiveRemaining, 400);

    const clamped = calcDurability("diamond_sword", 99999);
    assert.ok(clamped);
    assert.equal(clamped.remaining, 0);
    assert.equal(clamped.broken, true);
    assert.equal(clamped.barPixels, 0);
  });
});
