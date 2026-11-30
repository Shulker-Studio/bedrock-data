import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  FORM_PRESETS,
  generateLseCode,
  generateRawFormJson,
  generateScriptApiCode,
  normalizeLines,
} from "../web/src/lib/formCodegen.ts";

describe("formCodegen", () => {
  it("normalizes escaped newlines", () => {
    assert.equal(normalizeLines("line1\\nline2"), "line1\nline2");
  });

  it("generates Script API JS & TS code for all form kinds", () => {
    for (const preset of FORM_PRESETS) {
      const js = generateScriptApiCode(preset.state, false);
      const ts = generateScriptApiCode(preset.state, true);
      assert.ok(js.includes("@minecraft/server-ui"));
      assert.ok(ts.includes("player: Player"));
      if (preset.state.kind === "action") assert.ok(js.includes("ActionFormData"));
      if (preset.state.kind === "modal") assert.ok(js.includes("ModalFormData"));
      if (preset.state.kind === "message") assert.ok(js.includes("MessageFormData"));
    }
  });

  it("generates LSE code for all form kinds", () => {
    for (const preset of FORM_PRESETS) {
      const lse = generateLseCode(preset.state);
      assert.ok(lse.includes("mc.newSimpleForm") || lse.includes("mc.newCustomForm") || lse.includes("sendModalForm"));
    }
  });

  it("generates valid Bedrock raw JSON for all form kinds", () => {
    for (const preset of FORM_PRESETS) {
      const parsed = JSON.parse(generateRawFormJson(preset.state)) as { type?: string };
      if (preset.state.kind === "action") assert.equal(parsed.type, "form");
      if (preset.state.kind === "modal") assert.equal(parsed.type, "custom_form");
      if (preset.state.kind === "message") assert.equal(parsed.type, "modal");
    }
  });
});
