import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  BANNER_COLOR_HEX,
  DEFAULT_LEATHER_DYE,
  buildBannerPayload,
  buildTrimsPayload,
  decodeBanner,
  decodeBase64Url,
  decodeTrims,
  encodeBanner,
  encodeBase64Url,
  encodeTrims,
  resolveBannerColor,
  resolveBannerPattern,
} from "../packages/codec/index.ts";

describe("codec", () => {
  it("roundtrips arbitrary JSON via Base64URL", () => {
    const payload = { hello: "世界", nums: [0, 1, 15], nested: { ok: true } };
    const encoded = encodeBase64Url(payload);
    assert.ok(!encoded.includes("+") && !encoded.includes("/") && !encoded.includes("="));
    assert.deepEqual(decodeBase64Url(encoded), payload);
  });

  it("resolves banner colors by index, name, and legacy silver alias", () => {
    assert.equal(resolveBannerColor(0), "black");
    assert.equal(resolveBannerColor("1"), "red");
    assert.equal(resolveBannerColor("SILVER"), "light_gray");
    assert.equal(resolveBannerColor("unknown_color", "red"), "red");
    assert.equal(BANNER_COLOR_HEX.red, "#B02E26");
  });

  it("resolves banner patterns by index, short code, and canonical name", () => {
    assert.equal(resolveBannerPattern(3), "creeper");
    assert.equal(resolveBannerPattern("cre"), "creeper");
    assert.equal(resolveBannerPattern("bo"), "border");
    assert.equal(resolveBannerPattern("stripe_top"), "stripe_top");
    assert.equal(resolveBannerPattern("nonexistent"), null);
  });

  it("roundtrips default compact array banner and flagged object banner", () => {
    const compact = {
      baseColor: "red",
      layers: [
        { pattern: "gradient", color: "black" },
        { pattern: "cre", color: "yellow" },
      ],
      fabric: true,
      enchanted: false,
    };
    const compactPayload = buildBannerPayload(compact);
    assert.ok(Array.isArray(compactPayload));
    assert.deepEqual(decodeBanner(encodeBanner(compact)), {
      baseColor: "red",
      layers: [
        { pattern: "gradient", color: "black" },
        { pattern: "creeper", color: "yellow" },
      ],
      fabric: true,
      enchanted: false,
    });

    const flagged = {
      baseColor: "blue",
      layers: [{ pattern: "bo", color: "white" }],
      fabric: false,
      enchanted: true,
    };
    const flaggedPayload = buildBannerPayload(flagged);
    assert.ok(!Array.isArray(flaggedPayload));
    assert.deepEqual(decodeBanner(encodeBanner(flagged)), {
      baseColor: "blue",
      layers: [{ pattern: "border", color: "white" }],
      fabric: false,
      enchanted: true,
    });
  });

  it("roundtrips trims loadout with leather dye, non-trimmables, bodyMode, pose, and banner shield", () => {
    const config = {
      bodyMode: "steve" as const,
      pose: "hero",
      enchanted: true,
      offhand: "banner_shield",
      offhandBanner: {
        baseColor: "cyan",
        layers: [{ pattern: "skull", color: "black" }],
        fabric: true,
        enchanted: false,
      },
      pieces: {
        helmet: { armor: "dragon_head", pattern: "silence", ore: "gold", dye: DEFAULT_LEATHER_DYE },
        chestplate: { armor: "elytra", pattern: "bolt", ore: "diamond", dye: DEFAULT_LEATHER_DYE },
        leggings: { armor: "leather", pattern: "coast", ore: "emerald", dye: "#12ab34" },
        boots: { armor: "none", pattern: "none", ore: "gold", dye: DEFAULT_LEATHER_DYE },
      },
    };

    const payload = buildTrimsPayload(config);
    assert.ok(!Array.isArray(payload));

    const decoded = decodeTrims(encodeTrims(config));
    assert.equal(decoded.bodyMode, "steve");
    assert.equal(decoded.pose, "hero");
    assert.equal(decoded.enchanted, true);
    assert.equal(decoded.offhand, "banner_shield");
    assert.deepEqual(decoded.offhandBanner, config.offhandBanner);
    assert.equal(decoded.pieces.helmet.armor, "dragon_head");
    assert.equal(decoded.pieces.helmet.pattern, "none");
    assert.equal(decoded.pieces.chestplate.armor, "elytra");
    assert.equal(decoded.pieces.chestplate.pattern, "none");
    assert.deepEqual(decoded.pieces.leggings, {
      armor: "leather",
      pattern: "coast",
      ore: "emerald",
      dye: "#12AB34",
    });
    assert.equal(decoded.pieces.boots.armor, "none");
  });
});
