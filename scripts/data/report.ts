import type { TextureMappingStats } from "../../packages/pack-parser/geometry/textureMapper.ts";

export interface EntryAuditRecord {
  id: string;
  kind: "block" | "item" | "entity";
  rawId?: number;
  zh_CN: string | null;
  zh_TW: string | null;
  en_US: string | null;
  renderType: "block3d" | "entity3d" | "sprite2d" | "missing";
  source: string;
  textureOrigin: "bedrock-tex" | "mixed-tex" | "java-tex" | "none";
  /** True when a block icon is byte-identical to `item/<id>.png` and shares that file */
  sharedWithItem?: boolean;
}

export function buildCoverageReport(params: {
  dryRun: boolean;
  size: number;
  auditRecords: EntryAuditRecord[];
  stats: TextureMappingStats;
}) {
  const { dryRun, size, auditRecords, stats } = params;

  const summarize = (kind: "block" | "item" | "entity") => {
    const subset = auditRecords.filter((r) => r.kind === kind);
    const total = subset.length;
    const resolved = subset.filter((r) => r.renderType !== "missing").length;
    const bedrockPure = subset.filter((r) => r.textureOrigin === "bedrock-tex").length;
    const mixed = subset.filter((r) => r.textureOrigin === "mixed-tex").length;
    const javaOnly = subset.filter((r) => r.textureOrigin === "java-tex").length;
    const zhCN = subset.filter((r) => Boolean(r.zh_CN)).length;
    const zhTW = subset.filter((r) => Boolean(r.zh_TW)).length;
    const enUS = subset.filter((r) => Boolean(r.en_US)).length;
    const missingIds = subset.filter((r) => r.renderType === "missing").map((r) => r.id);
    return {
      total,
      resolved,
      resolvedRate: total ? `${((resolved / total) * 100).toFixed(2)}%` : "0%",
      bedrockPure,
      bedrockOrMixed: bedrockPure + mixed,
      bedrockHitRateAmongResolved: resolved ? `${(((bedrockPure + mixed) / resolved) * 100).toFixed(2)}%` : "0%",
      bedrockPureRateAmongResolved: resolved ? `${((bedrockPure / resolved) * 100).toFixed(2)}%` : "0%",
      mixed,
      javaOnly,
      localization: {
        zh_CN: zhCN,
        zh_CN_rate: total ? `${((zhCN / total) * 100).toFixed(2)}%` : "0%",
        zh_TW: zhTW,
        zh_TW_rate: total ? `${((zhTW / total) * 100).toFixed(2)}%` : "0%",
        en_US: enUS,
        en_US_rate: total ? `${((enUS / total) * 100).toFixed(2)}%` : "0%",
      },
      missingCount: missingIds.length,
      missingSample: missingIds.slice(0, 30),
    };
  };

  const totalFaces = stats.bedrockHits + stats.javaFallbacks;
  const topFallbacks = [...stats.fallbackSamples.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 20);

  return {
    generatedAt: new Date().toISOString(),
    dryRun,
    size,
    faceTextureStats: {
      bedrockHits: stats.bedrockHits,
      javaFallbacks: stats.javaFallbacks,
      missingFaces: stats.missing,
      bedrockFaceHitRate: totalFaces ? `${((stats.bedrockHits / totalFaces) * 100).toFixed(2)}%` : "0%",
      topJavaFallbacks: topFallbacks,
    },
    blocks: summarize("block"),
    items: summarize("item"),
    entities: summarize("entity"),
  };
}
