import { stripMcFormat } from "../../../packages/ui/index.js";

export type FormKind = "action" | "message" | "modal";

export interface ActionButtonItem {
  id: string;
  kind: "button" | "header" | "label" | "divider";
  text: string;
  iconPath: string; // e.g. "textures/items/compass_item" or "https://..."
  previewNs: string; // bedrock-data icons/64/<ns>.png for crisp preview
}

export type ModalFieldKind =
  | "label"
  | "header"
  | "divider"
  | "input"
  | "toggle"
  | "dropdown"
  | "slider"
  | "step_slider";

export interface ModalFieldItem {
  id: string;
  kind: ModalFieldKind;
  label: string;
  placeholder?: string;
  defaultText?: string;
  defaultBool?: boolean;
  options?: string[];
  defaultIndex?: number;
  min?: number;
  max?: number;
  step?: number;
  defaultNum?: number;
  tooltip?: string;
}

export interface FormStudioState {
  kind: FormKind;
  title: string;
  body: string;
  actionItems: ActionButtonItem[];
  button1: string;
  button2: string;
  modalFields: ModalFieldItem[];
  submitText: string;
}

export interface QuickIconDef {
  ns: string;
  label: string;
  path: string;
}

/** Curated vanilla Bedrock texture paths verified against bedrock-samples */
export const QUICK_ICONS: QuickIconDef[] = [
  { ns: "compass", label: "指南针", path: "textures/items/compass_item" },
  { ns: "ender_pearl", label: "末影珍珠", path: "textures/items/ender_pearl" },
  { ns: "emerald", label: "绿宝石", path: "textures/items/emerald" },
  { ns: "gold_ingot", label: "金锭", path: "textures/items/gold_ingot" },
  { ns: "diamond", label: "钻石", path: "textures/items/diamond" },
  { ns: "diamond_sword", label: "钻石剑", path: "textures/items/diamond_sword" },
  { ns: "iron_pickaxe", label: "铁镐", path: "textures/items/iron_pickaxe" },
  { ns: "enchanted_book", label: "附魔书", path: "textures/items/book_enchanted" },
  { ns: "clock", label: "时钟", path: "textures/items/clock_item" },
  { ns: "redstone", label: "红石粉", path: "textures/items/redstone_dust" },
  { ns: "nether_star", label: "下界之星", path: "textures/items/nether_star" },
  { ns: "potion_healing", label: "药水", path: "textures/items/potion_bottle_drinkable" },
  { ns: "filled_map", label: "地图", path: "textures/items/map_filled" },
  { ns: "paper", label: "纸", path: "textures/items/paper" },
  { ns: "name_tag", label: "命名牌", path: "textures/items/name_tag" },
  { ns: "golden_apple", label: "金苹果", path: "textures/items/apple_golden" },
  { ns: "totem_of_undying", label: "不死图腾", path: "textures/items/totem" },
  { ns: "red_bed", label: "床", path: "textures/items/bed_red" },
  { ns: "campfire", label: "营火", path: "textures/items/campfire" },
  { ns: "chest", label: "箱子", path: "textures/blocks/chest_front" },
  { ns: "ender_chest", label: "末影箱", path: "textures/blocks/ender_chest_front" },
  { ns: "crafting_table", label: "工作台", path: "textures/blocks/crafting_table_front" },
  { ns: "beacon", label: "信标", path: "textures/blocks/beacon" },
  { ns: "command_block", label: "命令方块", path: "textures/blocks/command_block_front_mipmap" },
  { ns: "barrier", label: "屏障", path: "textures/blocks/barrier" },
];

export const QUICK_ICON_BY_PATH = new Map(QUICK_ICONS.map((x) => [x.path, x]));

export function uid(): string {
  return Math.random().toString(36).slice(2, 9);
}

export function normalizeLines(s: string): string {
  return s.replace(/\\n/g, "\n");
}

function q(s: string): string {
  return JSON.stringify(normalizeLines(s));
}

function commentLabel(s: string, fallback: string): string {
  const clean = stripMcFormat(normalizeLines(s)).replace(/\s+/g, " ").trim();
  return clean || fallback;
}

export const FORM_PRESETS: Array<{ label: string; state: FormStudioState }> = [
  {
    label: "服务器主菜单",
    state: {
      kind: "action",
      title: "§l§d服务器菜单",
      body: "菜单如下，请选择要使用的功能：",
      actionItems: [
        { id: "a1", kind: "button", text: "§b传送系统\\n§8点击管理传送点", iconPath: "textures/items/compass_item", previewNs: "compass" },
        { id: "a2", kind: "button", text: "§e前往商店", iconPath: "textures/items/emerald", previewNs: "emerald" },
        { id: "a3", kind: "button", text: "§d领地系统", iconPath: "textures/items/ender_pearl", previewNs: "ender_pearl" },
        { id: "a4", kind: "button", text: "§9统计信息", iconPath: "textures/items/potion_bottle_drinkable", previewNs: "potion_healing" },
        { id: "a5", kind: "button", text: "§6辅助功能", iconPath: "textures/items/clock_item", previewNs: "clock" },
        { id: "a6", kind: "button", text: "§c关闭菜单", iconPath: "", previewNs: "" },
      ],
      button1: "§2确认",
      button2: "§c取消",
      modalFields: [],
      submitText: "提交",
    },
  },
  {
    label: "自定义设置表单",
    state: {
      kind: "modal",
      title: "§l§6领地与传送设置",
      body: "",
      actionItems: [],
      button1: "确认",
      button2: "取消",
      modalFields: [
        { id: "m1", kind: "label", label: "§7修改以下选项后点击底部按钮保存生效。" },
        { id: "m2", kind: "input", label: "§f领地名称", placeholder: "输入自定义领地名...", defaultText: "我的家园", tooltip: "支持使用 § 颜色代码" },
        { id: "m3", kind: "toggle", label: "§a允许访客使用箱子", defaultBool: false },
        { id: "m4", kind: "dropdown", label: "§b默认传送维度", options: ["主世界", "下界", "末地"], defaultIndex: 0 },
        { id: "m5", kind: "slider", label: "§e传送冷却时间（秒）", min: 0, max: 60, step: 5, defaultNum: 10 },
        { id: "m6", kind: "step_slider", label: "§d权限等级", options: ["访客", "成员", "管理员"], defaultIndex: 1 },
      ],
      submitText: "保存设置",
    },
  },
  {
    label: "二次确认弹窗",
    state: {
      kind: "message",
      title: "§l§c删除传送点确认",
      body: "确定要删除传送点 §e[主城广场]§r 吗？\n\n§7此操作无法撤销，删除后需重新设置。",
      actionItems: [],
      button1: "§c确认删除",
      button2: "§8取消返回",
      modalFields: [],
      submitText: "提交",
    },
  },
];

/**
 * Generates `@minecraft/server-ui` (v2.0.0+) JavaScript or TypeScript code.
 */
export function generateScriptApiCode(state: FormStudioState, ts = false): string {
  const playerParam = ts ? "player: Player" : "player";
  const serverImport = ts ? `import type { Player } from "@minecraft/server";\n` : "";

  if (state.kind === "action") {
    const lines: string[] = [
      `${serverImport}import { ActionFormData } from "@minecraft/server-ui";`,
      ``,
      `export async function showActionForm(${playerParam}) {`,
      `  const form = new ActionFormData()`,
      `    .title(${q(state.title)})`,
    ];
    if (state.body.trim()) {
      lines.push(`    .body(${q(state.body)})`);
    }
    const buttons: ActionButtonItem[] = [];
    for (const item of state.actionItems) {
      if (item.kind === "button") {
        buttons.push(item);
        if (item.iconPath.trim()) {
          lines.push(`    .button(${q(item.text)}, ${JSON.stringify(item.iconPath.trim())})`);
        } else {
          lines.push(`    .button(${q(item.text)})`);
        }
      } else if (item.kind === "header") {
        lines.push(`    .header(${q(item.text)})`);
      } else if (item.kind === "label") {
        lines.push(`    .label(${q(item.text)})`);
      } else if (item.kind === "divider") {
        lines.push(`    .divider()`);
      }
    }
    lines[lines.length - 1] += ";";
    lines.push(``);
    lines.push(`  const res = await form.show(player);`);
    lines.push(`  if (res.canceled || res.selection === undefined) return;`);
    lines.push(``);
    lines.push(`  switch (res.selection) {`);
    buttons.forEach((b, idx) => {
      lines.push(`    case ${idx}: // ${commentLabel(b.text, `按钮 ${idx + 1}`)}`);
      lines.push(`      break;`);
    });
    lines.push(`  }`);
    lines.push(`}`);
    return lines.join("\n");
  }

  if (state.kind === "message") {
    return [
      `${serverImport}import { MessageFormData } from "@minecraft/server-ui";`,
      ``,
      `export async function showMessageForm(${playerParam}) {`,
      `  const form = new MessageFormData()`,
      `    .title(${q(state.title)})`,
      `    .body(${q(state.body)})`,
      `    .button1(${q(state.button1)})`,
      `    .button2(${q(state.button2)});`,
      ``,
      `  const res = await form.show(player);`,
      `  if (res.canceled) return;`,
      ``,
      `  if (res.selection === 0) {`,
      `    // ${commentLabel(state.button1, "按钮 1")}`,
      `  } else if (res.selection === 1) {`,
      `    // ${commentLabel(state.button2, "按钮 2")}`,
      `  }`,
      `}`,
    ].join("\n");
  }

  // ModalFormData (@minecraft/server-ui 2.0.0)
  const lines: string[] = [
    `${serverImport}import { ModalFormData } from "@minecraft/server-ui";`,
    ``,
    `export async function showModalForm(${playerParam}) {`,
    `  const form = new ModalFormData()`,
    `    .title(${q(state.title)})`,
  ];
  const valueComments: string[] = [];

  state.modalFields.forEach((f, idx) => {
    const lbl = commentLabel(f.label, `字段 ${idx + 1}`);
    if (f.kind === "label") {
      lines.push(`    .label(${q(f.label)})`);
      valueComments.push(`  // formValues[${idx}]: undefined (label)`);
    } else if (f.kind === "header") {
      lines.push(`    .header(${q(f.label)})`);
      valueComments.push(`  // formValues[${idx}]: undefined (header)`);
    } else if (f.kind === "divider") {
      lines.push(`    .divider()`);
      valueComments.push(`  // formValues[${idx}]: undefined (divider)`);
    } else if (f.kind === "input") {
      const opts: string[] = [];
      if (f.defaultText) opts.push(`defaultValue: ${q(f.defaultText)}`);
      if (f.tooltip) opts.push(`tooltip: ${q(f.tooltip)}`);
      const optStr = opts.length ? `, { ${opts.join(", ")} }` : "";
      lines.push(`    .textField(${q(f.label)}, ${q(f.placeholder || "")}${optStr})`);
      valueComments.push(`  const field${idx} = res.formValues[${idx}]; // string - ${lbl}`);
    } else if (f.kind === "toggle") {
      const opts: string[] = [];
      if (f.defaultBool) opts.push(`defaultValue: true`);
      if (f.tooltip) opts.push(`tooltip: ${q(f.tooltip)}`);
      const optStr = opts.length ? `, { ${opts.join(", ")} }` : "";
      lines.push(`    .toggle(${q(f.label)}${optStr})`);
      valueComments.push(`  const field${idx} = res.formValues[${idx}]; // boolean - ${lbl}`);
    } else if (f.kind === "dropdown" || f.kind === "step_slider") {
      const items = (f.options && f.options.length ? f.options : ["选项 1"]).map((o) => normalizeLines(o));
      const opts: string[] = [];
      if ((f.defaultIndex || 0) > 0) opts.push(`defaultValueIndex: ${f.defaultIndex}`);
      if (f.tooltip) opts.push(`tooltip: ${q(f.tooltip)}`);
      const optStr = opts.length ? `, { ${opts.join(", ")} }` : "";
      const note = f.kind === "step_slider" ? " // Script API 无独立 stepSlider，改用 dropdown" : "";
      lines.push(`    .dropdown(${q(f.label)}, ${JSON.stringify(items)}${optStr})${note}`);
      valueComments.push(`  const field${idx} = res.formValues[${idx}]; // number (索引) - ${lbl}`);
    } else if (f.kind === "slider") {
      const min = f.min ?? 0;
      const max = f.max ?? 100;
      const step = f.step ?? 1;
      const def = f.defaultNum ?? min;
      const opts: string[] = [];
      if (step !== 1) opts.push(`valueStep: ${step}`);
      if (def !== min) opts.push(`defaultValue: ${def}`);
      if (f.tooltip) opts.push(`tooltip: ${q(f.tooltip)}`);
      const optStr = opts.length ? `, { ${opts.join(", ")} }` : "";
      lines.push(`    .slider(${q(f.label)}, ${min}, ${max}${optStr})`);
      valueComments.push(`  const field${idx} = res.formValues[${idx}]; // number - ${lbl}`);
    }
  });

  if (state.submitText.trim() && state.submitText.trim() !== "提交") {
    lines.push(`    .submitButton(${q(state.submitText)})`);
  }
  lines[lines.length - 1] += ";";

  lines.push(``);
  lines.push(`  const res = await form.show(player);`);
  lines.push(`  if (res.canceled || !res.formValues) return;`);
  lines.push(``);
  lines.push(...valueComments);
  lines.push(`}`);
  return lines.join("\n");
}

/**
 * Generates LegacyScriptEngine (LSE / LLSE on LeviLamina) JavaScript code.
 */
export function generateLseCode(state: FormStudioState): string {
  if (state.kind === "action") {
    const lines: string[] = [
      `// LegacyScriptEngine (LSE / LLSE) SimpleForm`,
      `function showSimpleForm(pl) {`,
      `  const fm = mc.newSimpleForm()`,
      `    .setTitle(${q(state.title)})`,
    ];
    if (state.body.trim()) {
      lines.push(`    .setContent(${q(state.body)})`);
    }
    const buttons: ActionButtonItem[] = [];
    for (const item of state.actionItems) {
      if (item.kind === "button") {
        buttons.push(item);
        if (item.iconPath.trim()) {
          lines.push(`    .addButton(${q(item.text)}, ${JSON.stringify(item.iconPath.trim())})`);
        } else {
          lines.push(`    .addButton(${q(item.text)})`);
        }
      } else if (item.kind === "header") {
        lines.push(`    .addHeader(${q(item.text)}) // 需新版 LSE 支持`);
      } else if (item.kind === "label") {
        lines.push(`    .addLabel(${q(item.text)}) // 需新版 LSE 支持`);
      } else if (item.kind === "divider") {
        lines.push(`    .addDivider() // 需新版 LSE 支持`);
      }
    }
    lines[lines.length - 1] += ";";
    lines.push(``);
    lines.push(`  pl.sendForm(fm, (pl, id) => {`);
    lines.push(`    if (id == null) return;`);
    lines.push(`    switch (id) {`);
    buttons.forEach((b, idx) => {
      lines.push(`      case ${idx}: // ${commentLabel(b.text, `按钮 ${idx + 1}`)}`);
      lines.push(`        break;`);
    });
    lines.push(`    }`);
    lines.push(`  });`);
    lines.push(`}`);
    return lines.join("\n");
  }

  if (state.kind === "message") {
    return [
      `// LegacyScriptEngine (LSE / LLSE) ModalForm`,
      `function showModalConfirm(pl) {`,
      `  pl.sendModalForm(`,
      `    ${q(state.title)},`,
      `    ${q(state.body)},`,
      `    ${q(state.button1)},`,
      `    ${q(state.button2)},`,
      `    (pl, res) => {`,
      `      if (res == null) return;`,
      `      if (res) {`,
      `        // 点击了确认按钮：${commentLabel(state.button1, "按钮 1")}`,
      `      } else {`,
      `        // 点击了取消按钮：${commentLabel(state.button2, "按钮 2")}`,
      `      }`,
      `    }`,
      `  );`,
      `}`,
    ].join("\n");
  }

  // CustomForm
  const lines: string[] = [
    `// LegacyScriptEngine (LSE / LLSE) CustomForm`,
    `function showCustomForm(pl) {`,
    `  const fm = mc.newCustomForm()`,
    `    .setTitle(${q(state.title)})`,
  ];
  const dataLines: string[] = [];

  state.modalFields.forEach((f, idx) => {
    const lbl = commentLabel(f.label, `字段 ${idx + 1}`);
    if (f.kind === "label") {
      lines.push(`    .addLabel(${q(f.label)})`);
      dataLines.push(`    // data[${idx}]: null (Label 占位)`);
    } else if (f.kind === "header") {
      lines.push(`    .addHeader(${q(f.label)}) // 若旧版 LSE 不支持可改为 .addLabel(...)`);
      dataLines.push(`    // data[${idx}]: null (Header 占位)`);
    } else if (f.kind === "divider") {
      lines.push(`    .addDivider() // 若旧版 LSE 不支持可改为 .addLabel("────────")`);
      dataLines.push(`    // data[${idx}]: null (Divider 占位)`);
    } else if (f.kind === "input") {
      const ph = f.placeholder || "";
      const def = f.defaultText || "";
      if (def) lines.push(`    .addInput(${q(f.label)}, ${q(ph)}, ${q(def)})`);
      else if (ph) lines.push(`    .addInput(${q(f.label)}, ${q(ph)})`);
      else lines.push(`    .addInput(${q(f.label)})`);
      dataLines.push(`    const field${idx} = data[${idx}]; // string - ${lbl}`);
    } else if (f.kind === "toggle") {
      lines.push(`    .addSwitch(${q(f.label)}, ${f.defaultBool ? "true" : "false"})`);
      dataLines.push(`    const field${idx} = data[${idx}]; // boolean - ${lbl}`);
    } else if (f.kind === "dropdown") {
      const items = (f.options && f.options.length ? f.options : ["选项 1"]).map((o) => normalizeLines(o));
      lines.push(`    .addDropdown(${q(f.label)}, ${JSON.stringify(items)}, ${f.defaultIndex || 0})`);
      dataLines.push(`    const field${idx} = data[${idx}]; // number (索引) - ${lbl}`);
    } else if (f.kind === "slider") {
      const min = f.min ?? 0;
      const max = f.max ?? 100;
      const step = f.step ?? 1;
      const def = f.defaultNum ?? min;
      lines.push(`    .addSlider(${q(f.label)}, ${min}, ${max}, ${step}, ${def})`);
      dataLines.push(`    const field${idx} = data[${idx}]; // number - ${lbl}`);
    } else if (f.kind === "step_slider") {
      const items = (f.options && f.options.length ? f.options : ["低", "中", "高"]).map((o) => normalizeLines(o));
      lines.push(`    .addStepSlider(${q(f.label)}, ${JSON.stringify(items)}, ${f.defaultIndex || 0})`);
      dataLines.push(`    const field${idx} = data[${idx}]; // number (索引) - ${lbl}`);
    }
  });
  lines[lines.length - 1] += ";";

  lines.push(``);
  lines.push(`  pl.sendForm(fm, (pl, data) => {`);
  lines.push(`    if (data == null) return;`);
  lines.push(...dataLines);
  lines.push(`  });`);
  lines.push(`}`);
  return lines.join("\n");
}

/**
 * Generates raw Bedrock ModalFormRequestPacket JSON payload (protocol-level).
 */
export function generateRawFormJson(state: FormStudioState): string {
  if (state.kind === "action") {
    const buttons = state.actionItems
      .filter((x) => x.kind === "button")
      .map((b) => {
        const entry: Record<string, any> = { text: normalizeLines(b.text) };
        if (b.iconPath.trim()) {
          const p = b.iconPath.trim();
          entry.image = {
            type: /^https?:\/\//i.test(p) ? "url" : "path",
            data: p,
          };
        }
        return entry;
      });
    return JSON.stringify(
      {
        type: "form",
        title: normalizeLines(state.title),
        content: normalizeLines(state.body),
        buttons,
      },
      null,
      2
    );
  }

  if (state.kind === "message") {
    return JSON.stringify(
      {
        type: "modal",
        title: normalizeLines(state.title),
        content: normalizeLines(state.body),
        button1: normalizeLines(state.button1),
        button2: normalizeLines(state.button2),
      },
      null,
      2
    );
  }

  const content = state.modalFields.map((f) => {
    if (f.kind === "label") return { type: "label", text: normalizeLines(f.label) };
    if (f.kind === "header") return { type: "header", text: normalizeLines(f.label) };
    if (f.kind === "divider") return { type: "divider", text: "" };
    if (f.kind === "input") {
      return {
        type: "input",
        text: normalizeLines(f.label),
        placeholder: normalizeLines(f.placeholder || ""),
        default: normalizeLines(f.defaultText || ""),
        ...(f.tooltip ? { tooltip: normalizeLines(f.tooltip) } : {}),
      };
    }
    if (f.kind === "toggle") {
      return {
        type: "toggle",
        text: normalizeLines(f.label),
        default: Boolean(f.defaultBool),
        ...(f.tooltip ? { tooltip: normalizeLines(f.tooltip) } : {}),
      };
    }
    if (f.kind === "dropdown") {
      return {
        type: "dropdown",
        text: normalizeLines(f.label),
        options: (f.options && f.options.length ? f.options : ["选项 1"]).map(normalizeLines),
        default: f.defaultIndex || 0,
        ...(f.tooltip ? { tooltip: normalizeLines(f.tooltip) } : {}),
      };
    }
    if (f.kind === "slider") {
      return {
        type: "slider",
        text: normalizeLines(f.label),
        min: f.min ?? 0,
        max: f.max ?? 100,
        step: f.step ?? 1,
        default: f.defaultNum ?? f.min ?? 0,
        ...(f.tooltip ? { tooltip: normalizeLines(f.tooltip) } : {}),
      };
    }
    return {
      type: "step_slider",
      text: normalizeLines(f.label),
      steps: (f.options && f.options.length ? f.options : ["低", "中", "高"]).map(normalizeLines),
      default: f.defaultIndex || 0,
      ...(f.tooltip ? { tooltip: normalizeLines(f.tooltip) } : {}),
    };
  });

  return JSON.stringify(
    {
      type: "custom_form",
      title: normalizeLines(state.title),
      content,
      ...(state.submitText.trim() ? { submit: normalizeLines(state.submitText) } : {}),
    },
    null,
    2
  );
}
