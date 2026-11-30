/**
 * Shared data contracts and Scene IR definitions across pack-parser, renderer,
 * build scripts, SDK packages, and the web preview application.
 */

export type SupportedLocale = "zh_CN" | "zh_TW" | "en_US";
export type IconSize = 48 | 64 | 128 | 256;
export type IconSizeKey = "48" | "64" | "128" | "256";
export type FaceDir = "up" | "down" | "north" | "south" | "east" | "west";

export interface DataValueEntry {
  ID?: string;
  Hex?: string;
  namespace: string;
  name: string;
  maxLevel?: number;
}

export interface DataValueDocument {
  entity: DataValueEntry[];
  item: DataValueEntry[];
  block: DataValueEntry[];
  biome: DataValueEntry[];
  effect: DataValueEntry[];
  enchant: DataValueEntry[];
}

export interface OverlayManifest {
  glint: string | null;
  trims: {
    dir: string;
    slots: string[];
    palettes: string[];
  };
  banner: {
    dir: string;
    base: string | null;
    patterns: string[];
    shortCodes: Record<string, string>;
    colors: Record<string, string>;
    colorOrder: string[];
  };
  ui: {
    dir: string;
    effectsDir: string;
    assets: string[];
    effects: string[];
    effectAliases: Record<string, string>;
  };
}

export interface Trims3dManifest {
  palettesJson: string;
  patternsDir: string;
  armorDir: string;
  palettes: string[];
  patterns: string[];
  armorMaterials: string[];
  wearables: string[];
  offhands?: string[];
}

export interface PotionMetaEntry {
  aux: number;
  effect: string;
  item: string;
  splash: string;
  lingering: string;
  arrowAux: number | null;
  arrow: string | null;
  zh_CN: string;
  zh_TW: string;
  en_US: string;
}

export interface ResolveMapDocument {
  version: string;
  generatedAt: string;
  sizes: number[];
  imageDirs: Record<string, string>;
  icons: string[];
  blocks: string[];
  entities: string[];
  aliases: Record<string, string>;
  aux: Record<string, Record<string, string>>;
  potions: PotionMetaEntry[];
  overlays?: OverlayManifest;
  textures?: Record<string, string | Record<string, string>>;
}

export interface RecipeTagMeta {
  icon: string;
  zh_CN: string;
  zh_TW: string;
  en_US: string;
}

export interface CompactShapedRecipe {
  t: "shaped";
  s: string[];
  p: string[];
  k: Record<string, string>;
  out: number;
}

export interface CompactShapelessRecipe {
  t: "shapeless";
  s: string[];
  in: string[];
  out: number;
}

export interface CompactFurnaceRecipe {
  t: "furnace";
  s: string[];
  in: string;
  out: number;
}

export interface CompactSmithingRecipe {
  t: "smithing";
  s: string[];
  tpl: string;
  base: string;
  add: string;
  out: number;
}

export type CompactRecipe =
  | CompactShapedRecipe
  | CompactShapelessRecipe
  | CompactFurnaceRecipe
  | CompactSmithingRecipe;

export interface BedrockRecipesBundle {
  version: string;
  generatedAt: string;
  totalRecipes: number;
  outputCount: number;
  tags: Record<string, RecipeTagMeta>;
  byOutput: Record<string, CompactRecipe[]>;
}

export interface BlockPropertyDef {
  type: "bool" | "int" | "string";
  values: Array<string | number | boolean>;
}

export interface BlockStateVariantSpec {
  key: string;
  label: string;
  stateExpr?: string;
  faceTextures: Record<string, string>;
  replaceTexPath?: string;
}

export interface BlockStatesEntry {
  properties?: string[];
  visualStates?: BlockStateVariantSpec[];
}

export interface EntityFormVariantSpec {
  key: string;
  label: string;
  isBaby?: boolean;
  modelId?: string;
  texturePath: string;
  overlayTexturePath?: string;
}

export interface VariantsManifest {
  version: string;
  generatedAt: string;
  propertyDefs: Record<string, BlockPropertyDef>;
  blocks: Record<string, BlockStatesEntry>;
  entities: Record<string, EntityFormVariantSpec[]>;
}

export interface MetaPathsV1 {
  locales: Record<SupportedLocale, string>;
  resolveMap: string;
  recipes?: string;
  variants?: string;
  renderHashes?: string;
  icons: Record<string, string>;
  textures: string;
  overlays: string;
  trims3d: string;
  models?: {
    blocks: string;
    entities: string;
  };
  sdk: {
    resolver: string;
    durability: string;
    codec: string;
    ui: string;
    overlaysCss: string;
    /** 组件布局样式（.mc-slot / .mc-panel / Tooltip / HUD 等），需在 overlaysCss 之后加载 */
    uiComponentsCss?: string;
    renderer?: string;
  };
}

export interface MetaSummary {
  schemaVersion: number;
  bedrockVersion: string;
  dataRevision: number;
  rendererVersion: string;
  generatedAt: string;
  paths: MetaPathsV1;
  counts: {
    block: number;
    item: number;
    entity: number;
    biome: number;
    effect: number;
    enchant: number;
    potionAux: number;
    itemVariants: number;
    recipes: number;
  };
}

export type TextureSource =
  | { kind: "url"; url: string }
  | { kind: "png-data-url"; dataUrl: string }
  | { kind: "rgba-base64"; width: number; height: number; rgbaBase64: string };

export interface ModelDisplayTransform {
  rotation?: [number, number, number];
  translation?: [number, number, number];
  scale?: [number, number, number];
}

export interface ModelElementRotation {
  origin: [number, number, number];
  axis: "x" | "y" | "z";
  angle: number;
  rescale?: boolean;
}

export interface RenderFaceSpec {
  texKey: string;
  uv: [number, number, number, number] | null;
  rotation: number;
  tintindex: number;
  preTinted: boolean;
  translucent: boolean;
  frontSideOnly?: boolean;
}

export interface RenderElementSpec {
  from: [number, number, number];
  to: [number, number, number];
  rotation: ModelElementRotation | null;
  shade: boolean;
  shadeOverrideUp: boolean;
  faces: Partial<Record<FaceDir, RenderFaceSpec>>;
}

export interface RenderPartSpec {
  rotX: number;
  rotY: number;
  elements: RenderElementSpec[];
}

export interface EntityCubeFaceUvSpec {
  uv: [number, number, number, number];
  rotation?: number;
}

export interface EntityCubeSpec {
  from: [number, number, number];
  to: [number, number, number];
  pivot?: [number, number, number];
  rotation?: [number, number, number];
  faces: Partial<Record<FaceDir, EntityCubeFaceUvSpec>>;
}

export interface EntityBoneSpec {
  name: string;
  parent?: string;
  pivot: [number, number, number];
  rotation: [number, number, number];
  positionOffset?: [number, number, number];
  scale?: [number, number, number];
  bindPoseRotation?: [number, number, number];
  translucentOpacity?: number;
  neverRender: boolean;
  cubes: EntityCubeSpec[];
}

export interface Block3DModel {
  id: string;
  type: "block3d";
  source: string;
  textureOriginSummary: "bedrock-tex" | "mixed-tex" | "java-tex";
  tintColor: number;
  translucentOpacity?: number;
  displayGui: {
    rotation: [number, number, number];
    translation: [number, number, number];
    scale: [number, number, number];
  };
  parts: RenderPartSpec[];
  textures: Record<string, TextureSource>;
}

export interface Sprite2DModel {
  id: string;
  type: "sprite2d";
  source: string;
  textureOriginSummary: "bedrock-tex" | "java-tex";
  asset: TextureSource;
  tintColor?: number;
}

export interface Entity3DModel {
  id: string;
  type: "entity3d";
  source: string;
  textureOriginSummary: "bedrock-tex" | "java-tex";
  textureKey: string;
  textureAsset: TextureSource;
  overlayTextureAsset?: TextureSource;
  textureWidth: number;
  textureHeight: number;
  bones: EntityBoneSpec[];
  cameraRotation: [number, number, number];
  baseTintColor?: number;
  cargoBlock?: Block3DModel;
  cargoTransform?: { position: [number, number, number]; scale: number; rotY?: number };
  cullBackfaces?: boolean;
}

export type RenderSceneModel = Block3DModel | Sprite2DModel | Entity3DModel;
