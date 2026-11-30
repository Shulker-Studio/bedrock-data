export type CatalogTab = "item" | "potion" | "block" | "entity" | "effect" | "enchant" | "biome";

export type DetailModalTarget =
  | { kind: "entry"; cat: "item" | "block" | "entity" | "effect" | "enchant"; namespace: string }
  | { kind: "potion"; aux: number };

export const CATALOG_TABS: readonly CatalogTab[] = [
  "item",
  "potion",
  "block",
  "entity",
  "effect",
  "enchant",
  "biome",
];

const SHARE_PRESERVED_KEYS = ["base", "repo", "ref", "source", "locale", "size"] as const;

export function parseCatalogDeepLink(params: URLSearchParams): {
  tab: CatalogTab;
  target: DetailModalTarget | null;
  hasExplicitCat: boolean;
} {
  const rawCat = params.get("cat");
  const hasExplicitCat = Boolean(rawCat && CATALOG_TABS.includes(rawCat as CatalogTab));
  const parsedTab: CatalogTab = hasExplicitCat ? (rawCat as CatalogTab) : "item";

  const rawItem = (params.get("item") || "").trim().toLowerCase().replace(/^minecraft:/, "");
  const rawAux = (params.get("aux") || "").trim();

  if (/^\d+$/.test(rawAux) && (rawCat === "potion" || !rawItem)) {
    return {
      tab: "potion",
      target: { kind: "potion", aux: Number(rawAux) },
      hasExplicitCat,
    };
  }

  if (rawItem) {
    if (parsedTab === "block" || parsedTab === "entity" || parsedTab === "effect" || parsedTab === "enchant") {
      return {
        tab: parsedTab,
        target: { kind: "entry", cat: parsedTab, namespace: rawItem },
        hasExplicitCat,
      };
    }
    return {
      tab: "item",
      target: { kind: "entry", cat: "item", namespace: rawItem },
      hasExplicitCat,
    };
  }

  return {
    tab: parsedTab,
    target: null,
    hasExplicitCat,
  };
}

function applyCatalogParams(
  u: URL,
  state: { tab: CatalogTab; target: DetailModalTarget | null }
): void {
  if (state.target?.kind === "potion") {
    u.searchParams.set("cat", "potion");
    u.searchParams.set("aux", String(state.target.aux));
    u.searchParams.delete("item");
    return;
  }

  if (state.target?.kind === "entry") {
    if (state.target.cat === "item") u.searchParams.delete("cat");
    else u.searchParams.set("cat", state.target.cat);
    u.searchParams.set("item", state.target.namespace);
    u.searchParams.delete("aux");
    return;
  }

  if (state.tab === "item") u.searchParams.delete("cat");
  else u.searchParams.set("cat", state.tab);
  u.searchParams.delete("item");
  u.searchParams.delete("aux");
}

export function buildCatalogUrl(
  currentHref: string,
  state: { tab: CatalogTab; target: DetailModalTarget | null }
): string {
  const u = new URL(currentHref);
  applyCatalogParams(u, state);
  return u.pathname + u.search + u.hash;
}

export function buildCatalogShareUrl(currentHref: string, target: DetailModalTarget): string {
  const cur = new URL(currentHref);
  const out = new URL(cur.origin + cur.pathname);
  for (const key of SHARE_PRESERVED_KEYS) {
    const val = cur.searchParams.get(key);
    if (val !== null && val !== "") {
      out.searchParams.set(key, val);
    }
  }
  applyCatalogParams(out, {
    tab: target.kind === "potion" ? "potion" : target.cat,
    target,
  });
  return out.toString();
}
