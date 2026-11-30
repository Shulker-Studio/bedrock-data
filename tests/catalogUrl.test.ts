import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildCatalogShareUrl,
  buildCatalogUrl,
  parseCatalogDeepLink,
} from "../web/src/lib/catalogUrl.ts";

describe("catalogUrl", () => {
  it("parses block, item, entity, and potion deep links", () => {
    const blockParsed = parseCatalogDeepLink(new URLSearchParams("cat=block&item=oak_stairs"));
    assert.deepEqual(blockParsed, {
      tab: "block",
      target: { kind: "entry", cat: "block", namespace: "oak_stairs" },
      hasExplicitCat: true,
    });

    const itemParsed = parseCatalogDeepLink(new URLSearchParams("item=minecraft:diamond"));
    assert.deepEqual(itemParsed, {
      tab: "item",
      target: { kind: "entry", cat: "item", namespace: "diamond" },
      hasExplicitCat: false,
    });

    const entityParsed = parseCatalogDeepLink(new URLSearchParams("cat=entity&item=creeper"));
    assert.deepEqual(entityParsed, {
      tab: "entity",
      target: { kind: "entry", cat: "entity", namespace: "creeper" },
      hasExplicitCat: true,
    });

    const effectParsed = parseCatalogDeepLink(new URLSearchParams("cat=effect&item=speed"));
    assert.deepEqual(effectParsed, {
      tab: "effect",
      target: { kind: "entry", cat: "effect", namespace: "speed" },
      hasExplicitCat: true,
    });

    const enchantParsed = parseCatalogDeepLink(new URLSearchParams("cat=enchant&item=sharpness"));
    assert.deepEqual(enchantParsed, {
      tab: "enchant",
      target: { kind: "entry", cat: "enchant", namespace: "sharpness" },
      hasExplicitCat: true,
    });

    const potionParsed = parseCatalogDeepLink(new URLSearchParams("cat=potion&aux=43"));
    assert.deepEqual(potionParsed, {
      tab: "potion",
      target: { kind: "potion", aux: 43 },
      hasExplicitCat: true,
    });

    const potionNoCat = parseCatalogDeepLink(new URLSearchParams("aux=12"));
    assert.deepEqual(potionNoCat, {
      tab: "potion",
      target: { kind: "potion", aux: 12 },
      hasExplicitCat: false,
    });
  });

  it("ignores invalid aux or empty deep link targets safely", () => {
    assert.deepEqual(parseCatalogDeepLink(new URLSearchParams("cat=potion&aux=abc")), {
      tab: "potion",
      target: null,
      hasExplicitCat: true,
    });

    assert.deepEqual(parseCatalogDeepLink(new URLSearchParams("cat=unknown")), {
      tab: "item",
      target: null,
      hasExplicitCat: false,
    });
  });

  it("preserves environment query params when updating and clearing modal URLs", () => {
    const baseHref = "https://example.com/bedrock-data/?base=http://localhost:5173/data&repo=Shulker-Studio/bedrock-data&ref=v1.26.60.5&source=raw&locale=en_US&size=64";

    const withBlock = buildCatalogUrl(baseHref, {
      tab: "block",
      target: { kind: "entry", cat: "block", namespace: "oak_stairs" },
    });
    assert.equal(
      withBlock,
      "/bedrock-data/?base=http%3A%2F%2Flocalhost%3A5173%2Fdata&repo=Shulker-Studio%2Fbedrock-data&ref=v1.26.60.5&source=raw&locale=en_US&size=64&cat=block&item=oak_stairs"
    );

    const withItem = buildCatalogUrl("https://example.com" + withBlock, {
      tab: "item",
      target: { kind: "entry", cat: "item", namespace: "diamond" },
    });
    assert.ok(!withItem.includes("cat="));
    assert.ok(withItem.includes("item=diamond"));
    assert.ok(withItem.includes("locale=en_US"));

    const withPotion = buildCatalogUrl("https://example.com" + withItem, {
      tab: "potion",
      target: { kind: "potion", aux: 43 },
    });
    assert.ok(withPotion.includes("cat=potion"));
    assert.ok(withPotion.includes("aux=43"));
    assert.ok(!withPotion.includes("item="));

    const closed = buildCatalogUrl("https://example.com" + withPotion, {
      tab: "potion",
      target: null,
    });
    assert.ok(closed.includes("cat=potion"));
    assert.ok(!closed.includes("aux="));
    assert.ok(!closed.includes("item="));
  });

  it("builds clean share URLs retaining only site config params", () => {
    const dirtyHref = "https://example.com/index.html?foo=bar&ref=v1.26.60.5&locale=zh_TW&item=stick";
    assert.equal(
      buildCatalogShareUrl(dirtyHref, { kind: "entry", cat: "block", namespace: "oak_stairs" }),
      "https://example.com/index.html?ref=v1.26.60.5&locale=zh_TW&cat=block&item=oak_stairs"
    );
    assert.equal(
      buildCatalogShareUrl(dirtyHref, { kind: "potion", aux: 43 }),
      "https://example.com/index.html?ref=v1.26.60.5&locale=zh_TW&cat=potion&aux=43"
    );
  });
});
