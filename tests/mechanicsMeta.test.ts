import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import type { DataValueDocument, PotionMetaEntry, ResolveMapDocument } from "../packages/schema/index.ts";
import {
  EFFECT_META,
  ENCHANT_EQUIP_GROUPS,
  ENCHANT_META,
  findPotionsForEffect,
  getEnchantCategoryBuckets,
} from "../web/src/lib/mechanicsMeta.ts";

describe("mechanicsMeta (effects & enchantments)", () => {
  it("covers all 38 Bedrock status effects and maps potion links accurately", () => {
    assert.equal(Object.keys(EFFECT_META).length, 38);

    const mockPotions: PotionMetaEntry[] = [
      {
        aux: 14,
        effect: "swiftness",
        item: "potion_swiftness",
        splash: "splash_potion_swiftness",
        lingering: "lingering_potion_swiftness",
        arrowAux: 15,
        arrow: "arrow_swiftness",
        zh_CN: "迅捷药水",
        zh_TW: "迅捷藥水",
        en_US: "Potion of Swiftness",
      },
      {
        aux: 37,
        effect: "turtle_master",
        item: "potion_turtle_master",
        splash: "splash_potion_turtle_master",
        lingering: "lingering_potion_turtle_master",
        arrowAux: 38,
        arrow: "arrow_turtle_master",
        zh_CN: "神龟药水",
        zh_TW: "神龜藥水",
        en_US: "Potion of the Turtle Master",
      },
    ];

    assert.equal(findPotionsForEffect("speed", mockPotions).length, 1);
    assert.equal(findPotionsForEffect("resistance", mockPotions)[0]?.aux, 37);
    assert.equal(findPotionsForEffect("slowness", mockPotions)[0]?.aux, 37);
    assert.equal(findPotionsForEffect("haste", mockPotions).length, 0);

    const locPath = path.resolve("data-dist/data/locales/zh_CN.json");
    if (fs.existsSync(locPath)) {
      const doc = JSON.parse(fs.readFileSync(locPath, "utf8")) as DataValueDocument;
      for (const ef of doc.effect) {
        assert.ok(EFFECT_META[ef.namespace], `missing EFFECT_META entry for ${ef.namespace}`);
      }
    }
  });

  it("covers all 42 Bedrock enchantments with strictly symmetric conflicts and valid equipment groups", () => {
    assert.equal(Object.keys(ENCHANT_META).length, 42);

    for (const [id, meta] of Object.entries(ENCHANT_META)) {
      assert.ok(meta.summary.length > 0, `empty summary for ${id}`);
      assert.ok(
        meta.primaryTargets.length + (meta.anvilTargets?.length ?? 0) > 0,
        `missing targets for ${id}`
      );
      for (const conflictId of meta.conflicts) {
        const peer = ENCHANT_META[conflictId];
        assert.ok(peer, `unknown conflict target ${conflictId} referenced by ${id}`);
        assert.ok(
          peer.conflicts.includes(id),
          `asymmetric conflict: ${id} lists ${conflictId} but ${conflictId} does not list ${id}`
        );
      }
      assert.ok(getEnchantCategoryBuckets(meta).length > 0, `empty category bucket for ${id}`);
    }

    assert.ok(getEnchantCategoryBuckets(ENCHANT_META.unbreaking).includes("universal"));
    assert.ok(getEnchantCategoryBuckets(ENCHANT_META.protection).includes("armor"));

    const locPath = path.resolve("data-dist/data/locales/zh_CN.json");
    const rmapPath = path.resolve("data-dist/data/resolve-map.json");
    if (fs.existsSync(locPath) && fs.existsSync(rmapPath)) {
      const doc = JSON.parse(fs.readFileSync(locPath, "utf8")) as DataValueDocument;
      const rmap = JSON.parse(fs.readFileSync(rmapPath, "utf8")) as ResolveMapDocument;
      const iconSet = new Set(rmap.icons);
      for (const ench of doc.enchant) {
        assert.ok(ENCHANT_META[ench.namespace], `missing ENCHANT_META entry for ${ench.namespace}`);
      }
      for (const [gid, def] of Object.entries(ENCHANT_EQUIP_GROUPS)) {
        assert.ok(
          iconSet.has(def.iconItem),
          `ENCHANT_EQUIP_GROUPS[${gid}].iconItem (${def.iconItem}) missing from resolve-map icons`
        );
      }
    }
  });
});
