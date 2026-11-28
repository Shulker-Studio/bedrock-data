import * as fs from "fs";
import { createRequire } from "module";
import * as os from "os";
import * as path from "path";
import puppeteer, { type Browser, type Page } from "puppeteer-core";
import type { FaceDir, ModelDisplayTransform, ModelElementRotation } from "../geometry/javaModelLoader.ts";
import type { EntityBoneSpec } from "../geometry/bedrockEntityLoader.ts";

const localRequire = createRequire(import.meta.url);

export interface EncodedTextureAsset {
    kind: "png-data-url" | "rgba-base64";
    dataUrl?: string;
    width?: number;
    height?: number;
    rgbaBase64?: string;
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

export interface Block3DRenderJob {
    id: string;
    type: "block3d";
    source: string;
    textureOriginSummary: "bedrock-tex" | "mixed-tex" | "java-tex";
    tintColor: number;
    /** Optional forced opacity for translucent fluid cubes whose PNG has alpha=255 (e.g. Bedrock water_still_grey.png) */
    translucentOpacity?: number;
    displayGui: {
        rotation: [number, number, number];
        translation: [number, number, number];
        scale: [number, number, number];
    };
    parts: RenderPartSpec[];
    textures: Record<string, EncodedTextureAsset>;
}

export interface Sprite2DRenderJob {
    id: string;
    type: "sprite2d";
    source: string;
    textureOriginSummary: "bedrock-tex" | "java-tex";
    asset: EncodedTextureAsset;
    tintColor?: number;
}

export interface Entity3DRenderJob {
    id: string;
    type: "entity3d";
    source: string;
    textureOriginSummary: "bedrock-tex" | "java-tex";
    textureKey: string;
    textureAsset: EncodedTextureAsset;
    overlayTextureAsset?: EncodedTextureAsset;
    textureWidth: number;
    textureHeight: number;
    bones: EntityBoneSpec[];
    cameraRotation: [number, number, number];
    baseTintColor?: number;
    cargoBlock?: Block3DRenderJob;
    cargoTransform?: { position: [number, number, number]; scale: number; rotY?: number };
    cullBackfaces?: boolean;
}

export type RenderJob = Block3DRenderJob | Sprite2DRenderJob | Entity3DRenderJob;

const CHROME_CANDIDATES = [
    process.env.CHROME_PATH,
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
].filter((p): p is string => Boolean(p));

export function resolveChromePath(): string {
    for (const cand of CHROME_CANDIDATES) {
        if (fs.existsSync(cand)) return cand;
    }
    throw new Error("No Chromium/Edge executable found. Set CHROME_PATH environment variable.");
}

export function normalizeDisplayGui(
    displayGui?: ModelDisplayTransform
): { rotation: [number, number, number]; translation: [number, number, number]; scale: [number, number, number] } {
    return {
        rotation: displayGui?.rotation ?? [30, 225, 0],
        translation: displayGui?.translation ?? [0, 0, 0],
        scale: displayGui?.scale ?? [0.625, 0.625, 0.625],
    };
}

export class ThreeBatchRenderer {
    private readonly size: number;
    private browser: Browser | null = null;
    private page: Page | null = null;
    private profileDir: string | null = null;

    constructor(size = 128) {
        this.size = size;
    }

    public async init(): Promise<void> {
        const chromePath = resolveChromePath();
        this.profileDir = fs.mkdtempSync(path.join(os.tmpdir(), "mcbe-3d-edge-"));

        this.browser = await puppeteer.launch({
            executablePath: chromePath,
            headless: true,
            userDataDir: this.profileDir,
            args: [
                "--no-sandbox",
                "--disable-setuid-sandbox",
                "--use-gl=angle",
                "--use-angle=swiftshader",
                "--enable-unsafe-swiftshader",
            ],
        });

        this.page = await this.browser.newPage();
        await this.page.setViewport({ width: this.size, height: this.size, deviceScaleFactor: 1 });
        await this.page.setContent(
            `<!DOCTYPE html><html><body style="margin:0;padding:0;background:transparent;overflow:hidden;"><canvas id="c" width="${this.size}" height="${this.size}"></canvas></body></html>`
        );

        const threeBuildDir = path.dirname(localRequire.resolve("three"));
        const threeCorePath = path.join(threeBuildDir, "three.core.js");
        const threeModulePath = path.join(threeBuildDir, "three.module.js");
        const threeCoreCode = fs.readFileSync(threeCorePath, "utf8");
        const threeModuleCode = fs.readFileSync(threeModulePath, "utf8");

        await this.page.evaluate(
            async (coreCode: string, modCode: string, size: number) => {
                const coreUrl = URL.createObjectURL(new Blob([coreCode], { type: "application/javascript" }));
                const patchedMod = modCode.replace(/['"]\.\/three\.core\.js['"]/g, JSON.stringify(coreUrl));
                const modUrl = URL.createObjectURL(new Blob([patchedMod], { type: "application/javascript" }));
                const dynamicImport = new Function("u", "return import(u)") as (u: string) => Promise<any>;
                const THREE = await dynamicImport(modUrl);
                URL.revokeObjectURL(modUrl);
                URL.revokeObjectURL(coreUrl);

                const w = window as unknown as Record<string, unknown>;
                w.THREE = THREE;

                const canvas = document.getElementById("c") as HTMLCanvasElement;
                const renderer = new THREE.WebGLRenderer({
                    canvas,
                    alpha: true,
                    antialias: true,
                    preserveDrawingBuffer: true,
                });
                renderer.setSize(size, size, false);
                renderer.outputColorSpace = THREE.SRGBColorSpace;
                w.__renderer = renderer;
                w.__texCache = new Map();
                w.__size = size;
            },
            threeCoreCode,
            threeModuleCode,
            this.size
        );
    }

    public async renderJob(job: RenderJob): Promise<Buffer> {
        if (!this.page) {
            throw new Error("ThreeBatchRenderer.init() must be called before renderJob()");
        }

        if (job.type === "sprite2d") {
            const base64 = await this.page.evaluate(async (j: Sprite2DRenderJob) => {
                const w = window as unknown as Record<string, unknown>;
                const size = (w.__size as number) ?? 128;

                let srcCanvas: HTMLCanvasElement | HTMLImageElement;
                let fw: number;
                let fh: number;

                if (j.asset.kind === "png-data-url" && j.asset.dataUrl) {
                    const img = new Image();
                    await new Promise<void>((res, rej) => {
                        img.onload = () => res();
                        img.onerror = (e) => rej(e);
                        img.src = j.asset.dataUrl!;
                    });
                    fw = img.width;
                    fh = img.height > img.width && img.height % img.width === 0 ? img.width : img.height;
                    srcCanvas = img;
                } else {
                    const width = j.asset.width ?? 16;
                    const height = j.asset.height ?? 16;
                    const bin = atob(j.asset.rgbaBase64 ?? "");
                    const bytes = new Uint8ClampedArray(bin.length);
                    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
                    const c = document.createElement("canvas");
                    c.width = width;
                    c.height = height;
                    const cctx = c.getContext("2d")!;
                    cctx.putImageData(new ImageData(bytes, width, height), 0, 0);
                    fw = width;
                    fh = height > width && height % width === 0 ? width : height;
                    srcCanvas = c;
                }

                const out = document.createElement("canvas");
                out.width = size;
                out.height = size;
                const ctx = out.getContext("2d")!;
                ctx.imageSmoothingEnabled = false;
                const pad = Math.max(4, Math.round(size * 0.0625));
                const avail = size - pad * 2;
                const aspect = fw / fh;
                let dw = avail;
                let dh = avail;
                if (aspect > 1) dh = Math.round(avail / aspect);
                else if (aspect < 1) dw = Math.round(avail * aspect);
                const dx = Math.round((size - dw) / 2);
                const dy = Math.round((size - dh) / 2);
                ctx.drawImage(srcCanvas, 0, 0, fw, fh, dx, dy, dw, dh);
                if (j.tintColor !== undefined) {
                    const tr = ((j.tintColor >> 16) & 0xff) / 255;
                    const tg = ((j.tintColor >> 8) & 0xff) / 255;
                    const tb = (j.tintColor & 0xff) / 255;
                    const imgData = ctx.getImageData(0, 0, size, size);
                    const d = imgData.data;
                    for (let i = 0; i < d.length; i += 4) {
                        if (d[i + 3] > 0) {
                            d[i] = Math.round(d[i] * tr);
                            d[i + 1] = Math.round(d[i + 1] * tg);
                            d[i + 2] = Math.round(d[i + 2] * tb);
                        }
                    }
                    ctx.putImageData(imgData, 0, 0);
                }
                return out.toDataURL("image/png").split(",")[1];
            }, job);
            return Buffer.from(base64, "base64");
        }

        if (job.type === "entity3d") {
            const base64 = await this.page.evaluate(async (j: Entity3DRenderJob) => {
                const w = window as unknown as Record<string, any>;
                const THREE = w.THREE;
                const renderer = w.__renderer;
                const texCache: Map<string, any> = w.__texCache;

                async function loadAssetToSource(asset: EncodedTextureAsset): Promise<HTMLCanvasElement | HTMLImageElement> {
                    if (asset.kind === "png-data-url" && asset.dataUrl) {
                        const img = new Image();
                        await new Promise<void>((res, rej) => {
                            img.onload = () => res();
                            img.onerror = (e) => rej(e);
                            img.src = asset.dataUrl!;
                        });
                        return img;
                    }
                    const width = asset.width ?? 64;
                    const height = asset.height ?? 64;
                    const bin = atob(asset.rgbaBase64 ?? "");
                    const bytes = new Uint8ClampedArray(bin.length);
                    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
                    const c = document.createElement("canvas");
                    c.width = width;
                    c.height = height;
                    c.getContext("2d")!.putImageData(new ImageData(bytes, width, height), 0, 0);
                    return c;
                }

                async function getTex(
                    key: string,
                    asset: EncodedTextureAsset,
                    overlay?: EncodedTextureAsset,
                    baseTint?: number
                ) {
                    if (texCache.has(key)) return texCache.get(key);
                    let source: HTMLCanvasElement | HTMLImageElement = await loadAssetToSource(asset);
                    if (overlay || baseTint !== undefined) {
                        const w0 = source.width || j.textureWidth || 64;
                        const h0 = source.height || j.textureHeight || 64;
                        const comp = document.createElement("canvas");
                        comp.width = w0;
                        comp.height = h0;
                        const ctx = comp.getContext("2d")!;
                        ctx.imageSmoothingEnabled = false;
                        ctx.drawImage(source, 0, 0, w0, h0);
                        if (baseTint !== undefined) {
                            const tr = ((baseTint >> 16) & 0xff) / 255;
                            const tg = ((baseTint >> 8) & 0xff) / 255;
                            const tb = (baseTint & 0xff) / 255;
                            const imgData = ctx.getImageData(0, 0, w0, h0);
                            const d = imgData.data;
                            for (let i = 0; i < d.length; i += 4) {
                                if (d[i + 3] > 0) {
                                    d[i] = Math.round(d[i] * tr);
                                    d[i + 1] = Math.round(d[i + 1] * tg);
                                    d[i + 2] = Math.round(d[i + 2] * tb);
                                }
                            }
                            ctx.putImageData(imgData, 0, 0);
                        }
                        if (overlay) {
                            const ovSrc = await loadAssetToSource(overlay);
                            ctx.drawImage(ovSrc, 0, 0, w0, h0);
                        }
                        source = comp;
                    }
                    const tex = new THREE.Texture(source);
                    tex.magFilter = THREE.NearestFilter;
                    tex.minFilter = THREE.NearestFilter;
                    tex.generateMipmaps = false;
                    tex.colorSpace = THREE.SRGBColorSpace;
                    tex.needsUpdate = true;
                    texCache.set(key, tex);
                    return tex;
                }

                const tex = await getTex(j.textureKey, j.textureAsset, j.overlayTextureAsset, j.baseTintColor);
                const tw = j.textureWidth || 64;
                const th = j.textureHeight || 64;

                const scene = new THREE.Scene();
                const root = new THREE.Group();
                scene.add(root);

                const FACE_NORMALS: Record<FaceDir, [number, number, number]> = {
                    up: [0, 1, 0],
                    down: [0, -1, 0],
                    north: [0, 0, -1],
                    south: [0, 0, 1],
                    east: [1, 0, 0],
                    west: [-1, 0, 0],
                };

                const meshesToShade: Array<{ mesh: any; localNormal: [number, number, number] }> = [];

                function buildCubeFace(
                    dir: FaceDir,
                    from: [number, number, number],
                    to: [number, number, number],
                    rawUv: [number, number, number, number],
                    uvRot: number,
                    translucentOpacity?: number
                ) {
                    const [x1, y1, z1] = from;
                    const [x2, y2, z2] = to;
                    let corners: number[][];
                    switch (dir) {
                        case "up": corners = [[x1, y2, z1], [x2, y2, z1], [x1, y2, z2], [x2, y2, z2]]; break;
                        case "down": corners = [[x1, y1, z2], [x2, y1, z2], [x1, y1, z1], [x2, y1, z1]]; break;
                        case "south": corners = [[x1, y2, z2], [x2, y2, z2], [x1, y1, z2], [x2, y1, z2]]; break;
                        case "north": corners = [[x2, y2, z1], [x1, y2, z1], [x2, y1, z1], [x1, y1, z1]]; break;
                        case "east": corners = [[x2, y2, z2], [x2, y2, z1], [x2, y1, z2], [x2, y1, z1]]; break;
                        case "west": corners = [[x1, y2, z1], [x1, y2, z2], [x1, y1, z1], [x1, y1, z2]]; break;
                    }
                    // Slight inward UV inset (0.04 texel) prevents NearestFilter edge-bleeding from adjacent UV islands
                    const epsU = Math.abs(rawUv[2] - rawUv[0]) >= 0.5 ? 0.04 / tw : 0;
                    const epsV = Math.abs(rawUv[3] - rawUv[1]) >= 0.5 ? 0.04 / th : 0;
                    const u1 = rawUv[0] / tw + (rawUv[2] > rawUv[0] ? epsU : -epsU);
                    const u2 = rawUv[2] / tw + (rawUv[2] > rawUv[0] ? -epsU : epsU);
                    const v1 = 1 - rawUv[1] / th + (rawUv[3] > rawUv[1] ? -epsV : epsV);
                    const v2 = 1 - rawUv[3] / th + (rawUv[3] > rawUv[1] ? epsV : -epsV);
                    let uvs: Array<[number, number]> = [
                        [u1, v1],
                        [u2, v1],
                        [u1, v2],
                        [u2, v2],
                    ];
                    const rotSteps = (((uvRot || 0) / 90) % 4 + 4) % 4;
                    for (let r = 0; r < rotSteps; r++) {
                        uvs = [uvs[2], uvs[0], uvs[3], uvs[1]];
                    }
                    const geom = new THREE.BufferGeometry();
                    geom.setAttribute(
                        "position",
                        new THREE.BufferAttribute(
                            new Float32Array([
                                ...corners[0], ...corners[2], ...corners[1],
                                ...corners[1], ...corners[2], ...corners[3],
                            ]),
                            3
                        )
                    );
                    geom.setAttribute(
                        "uv",
                        new THREE.BufferAttribute(
                            new Float32Array([
                                ...uvs[0], ...uvs[2], ...uvs[1],
                                ...uvs[1], ...uvs[2], ...uvs[3],
                            ]),
                            2
                        )
                    );
                    const isFlatPlane = x1 === x2 || y1 === y2 || z1 === z2;
                    const isTranslucent = translucentOpacity !== undefined && translucentOpacity < 1;
                    const mat = new THREE.MeshBasicMaterial({
                        map: tex,
                        color: 0xffffff,
                        alphaTest: isTranslucent ? 0.01 : 0.1,
                        transparent: isTranslucent,
                        opacity: isTranslucent ? translucentOpacity : 1,
                        depthWrite: !isTranslucent,
                        side: (isTranslucent || j.cullBackfaces) && !isFlatPlane ? THREE.FrontSide : THREE.DoubleSide,
                    });
                    const mesh = new THREE.Mesh(geom, mat);
                    if (isTranslucent) mesh.renderOrder = 2;
                    meshesToShade.push({ mesh, localNormal: FACE_NORMALS[dir] });
                    return mesh;
                }

                // Construct Bedrock bone hierarchy (positions in model-space relative to parent pivot)
                const boneNodes = new Map<string, { group: any; pivot: [number, number, number] }>();
                for (const b of j.bones) {
                    const g = new THREE.Group();
                    g.rotation.order = "ZYX";
                    const [rx, ry, rz] = b.rotation;
                    // Bedrock .geo.json Euler angles: +X tilts forward (right-hand -X), +Y turns CCW (right-hand -Y), +Z rolls CW (+Z)
                    g.rotation.set((-rx * Math.PI) / 180, (-ry * Math.PI) / 180, (rz * Math.PI) / 180);
                    boneNodes.set(b.name, { group: g, pivot: b.pivot });
                }

                const modelRoot = new THREE.Group();
                for (const b of j.bones) {
                    const node = boneNodes.get(b.name)!;
                    const parentNode = b.parent ? boneNodes.get(b.parent) : null;
                    const [ox, oy, oz] = b.positionOffset ?? [0, 0, 0];
                    if (parentNode) {
                        node.group.position.set(
                            b.pivot[0] - parentNode.pivot[0] + ox,
                            b.pivot[1] - parentNode.pivot[1] + oy,
                            b.pivot[2] - parentNode.pivot[2] + oz
                        );
                        parentNode.group.add(node.group);
                    } else {
                        node.group.position.set(b.pivot[0] + ox, b.pivot[1] + oy, b.pivot[2] + oz);
                        modelRoot.add(node.group);
                    }
                    if (b.scale) {
                        node.group.scale.set(b.scale[0], b.scale[1], b.scale[2]);
                    }

                    // Legacy `bind_pose_rotation` rotates ONLY this bone's own cubes, NOT its child bones!
                    const cubeContainer = new THREE.Group();
                    if (b.bindPoseRotation) {
                        cubeContainer.rotation.order = "ZYX";
                        cubeContainer.rotation.set(
                            (-b.bindPoseRotation[0] * Math.PI) / 180,
                            (-b.bindPoseRotation[1] * Math.PI) / 180,
                            (b.bindPoseRotation[2] * Math.PI) / 180
                        );
                    }
                    node.group.add(cubeContainer);

                    for (const cube of b.cubes) {
                        const cubeParent = new THREE.Group();
                        // Bedrock 1.12+ spec: a cube with `rotation` but no explicit `pivot` rotates around its OWN center!
                        const cubeCenter: [number, number, number] = [
                            (cube.from[0] + cube.to[0]) * 0.5,
                            (cube.from[1] + cube.to[1]) * 0.5,
                            (cube.from[2] + cube.to[2]) * 0.5,
                        ];
                        const cp = cube.pivot ?? (cube.rotation ? cubeCenter : b.pivot);
                        cubeParent.position.set(cp[0] - b.pivot[0], cp[1] - b.pivot[1], cp[2] - b.pivot[2]);
                        if (cube.rotation) {
                            cubeParent.rotation.order = "ZYX";
                            cubeParent.rotation.set(
                                (-cube.rotation[0] * Math.PI) / 180,
                                (-cube.rotation[1] * Math.PI) / 180,
                                (cube.rotation[2] * Math.PI) / 180
                            );
                        }
                        const relFrom: [number, number, number] = [
                            cube.from[0] - cp[0],
                            cube.from[1] - cp[1],
                            cube.from[2] - cp[2],
                        ];
                        const relTo: [number, number, number] = [
                            cube.to[0] - cp[0],
                            cube.to[1] - cp[1],
                            cube.to[2] - cp[2],
                        ];
                        for (const [dir, fspec] of Object.entries(cube.faces)) {
                            if (!fspec) continue;
                            cubeParent.add(
                                buildCubeFace(
                                    dir as FaceDir,
                                    relFrom,
                                    relTo,
                                    fspec.uv,
                                    fspec.rotation ?? 0,
                                    b.translucentOpacity
                                )
                            );
                        }
                        cubeContainer.add(cubeParent);
                    }
                }

                // Optional 3D cargo block mounted inside minecarts (chest, hopper, tnt, command_block)
                if (j.cargoBlock) {
                    const cb = j.cargoBlock;
                    const cargoTexMap = new Map<string, any>();
                    for (const [tKey, tAsset] of Object.entries(cb.textures)) {
                        let cSrc: HTMLCanvasElement | HTMLImageElement = await loadAssetToSource(tAsset);
                        if (cSrc.height > cSrc.width && cSrc.height % cSrc.width === 0) {
                            const crop = document.createElement("canvas");
                            crop.width = cSrc.width;
                            crop.height = cSrc.width;
                            crop.getContext("2d")!.drawImage(cSrc, 0, 0, cSrc.width, cSrc.width, 0, 0, cSrc.width, cSrc.width);
                            cSrc = crop;
                        }
                        const ct = new THREE.Texture(cSrc);
                        ct.magFilter = THREE.NearestFilter;
                        ct.minFilter = THREE.NearestFilter;
                        ct.generateMipmaps = false;
                        ct.colorSpace = THREE.SRGBColorSpace;
                        ct.needsUpdate = true;
                        cargoTexMap.set(tKey, ct);
                    }
                    const cargoHolder = new THREE.Group();
                    if (j.cargoTransform) {
                        const s = j.cargoTransform.scale;
                        cargoHolder.scale.set(s, s, s);
                        cargoHolder.position.set(
                            j.cargoTransform.position[0],
                            j.cargoTransform.position[1],
                            j.cargoTransform.position[2]
                        );
                        if (j.cargoTransform.rotY) {
                            cargoHolder.rotation.y = (j.cargoTransform.rotY * Math.PI) / 180;
                        }
                    } else {
                        modelRoot.updateMatrixWorld(true);
                        const cartBox = new THREE.Box3().setFromObject(modelRoot);
                        const cartCenter = new THREE.Vector3();
                        cartBox.getCenter(cartCenter);
                        cargoHolder.scale.set(0.72, 0.72, 0.72);
                        cargoHolder.position.set(cartCenter.x, cartBox.min.y + 2.5, cartCenter.z);
                        if (j.id === "chest_minecart") {
                            cargoHolder.rotation.y = Math.PI / 2;
                        }
                    }
                    const cargoInner = new THREE.Group();
                    cargoInner.position.set(-8, 0, -8);
                    cargoHolder.add(cargoInner);
                    for (const part of cb.parts) {
                        const pGroup = new THREE.Group();
                        if (part.rotX || part.rotY) {
                            pGroup.position.set(8, 8, 8);
                            const inner = new THREE.Group();
                            inner.position.set(-8, -8, -8);
                            pGroup.rotation.order = "YXZ";
                            pGroup.rotation.y = (-part.rotY * Math.PI) / 180;
                            pGroup.rotation.x = (-part.rotX * Math.PI) / 180;
                            pGroup.add(inner);
                            cargoInner.add(pGroup);
                            for (const el of part.elements) {
                                for (const [dir, face] of Object.entries(el.faces)) {
                                    if (!face) continue;
                                    const cTex = cargoTexMap.get(face.texKey);
                                    if (!cTex) continue;
                                    const [x1, y1, z1] = el.from;
                                    const [x2, y2, z2] = el.to;
                                    let corners: number[][];
                                    let uvArr: [number, number, number, number];
                                    switch (dir as FaceDir) {
                                        case "up": corners = [[x1,y2,z1],[x2,y2,z1],[x1,y2,z2],[x2,y2,z2]]; uvArr = face.uv ?? [x1,z1,x2,z2]; break;
                                        case "down": corners = [[x1,y1,z2],[x2,y1,z2],[x1,y1,z1],[x2,y1,z1]]; uvArr = face.uv ?? [x1,16-z2,x2,16-z1]; break;
                                        case "south": corners = [[x1,y2,z2],[x2,y2,z2],[x1,y1,z2],[x2,y1,z2]]; uvArr = face.uv ?? [x1,16-y2,x2,16-y1]; break;
                                        case "north": corners = [[x2,y2,z1],[x1,y2,z1],[x2,y1,z1],[x1,y1,z1]]; uvArr = face.uv ?? [16-x2,16-y2,16-x1,16-y1]; break;
                                        case "east": corners = [[x2,y2,z2],[x2,y2,z1],[x2,y1,z2],[x2,y1,z1]]; uvArr = face.uv ?? [16-z2,16-y2,16-z1,16-y1]; break;
                                        case "west": corners = [[x1,y2,z1],[x1,y2,z2],[x1,y1,z1],[x1,y1,z2]]; uvArr = face.uv ?? [z1,16-y2,z2,16-y1]; break;
                                    }
                                    const u1 = uvArr[0] / 16, v1 = 1 - uvArr[1] / 16, u2 = uvArr[2] / 16, v2 = 1 - uvArr[3] / 16;
                                    let uvs: Array<[number, number]> = [[u1,v1],[u2,v1],[u1,v2],[u2,v2]];
                                    const steps = (((face.rotation || 0) / 90) % 4 + 4) % 4;
                                    for (let r = 0; r < steps; r++) uvs = [uvs[2], uvs[0], uvs[3], uvs[1]];
                                    const g = new THREE.BufferGeometry();
                                    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array([...corners[0],...corners[2],...corners[1],...corners[1],...corners[2],...corners[3]]), 3));
                                    g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array([...uvs[0],...uvs[2],...uvs[1],...uvs[1],...uvs[2],...uvs[3]]), 2));
                                    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: cTex, color: 0xffffff, alphaTest: 0.1, side: THREE.DoubleSide }));
                                    inner.add(m);
                                    meshesToShade.push({ mesh: m, localNormal: FACE_NORMALS[dir as FaceDir] });
                                }
                            }
                        } else {
                            cargoInner.add(pGroup);
                            for (const el of part.elements) {
                                for (const [dir, face] of Object.entries(el.faces)) {
                                    if (!face) continue;
                                    const cTex = cargoTexMap.get(face.texKey);
                                    if (!cTex) continue;
                                    const [x1, y1, z1] = el.from;
                                    const [x2, y2, z2] = el.to;
                                    let corners: number[][];
                                    let uvArr: [number, number, number, number];
                                    switch (dir as FaceDir) {
                                        case "up": corners = [[x1,y2,z1],[x2,y2,z1],[x1,y2,z2],[x2,y2,z2]]; uvArr = face.uv ?? [x1,z1,x2,z2]; break;
                                        case "down": corners = [[x1,y1,z2],[x2,y1,z2],[x1,y1,z1],[x2,y1,z1]]; uvArr = face.uv ?? [x1,16-z2,x2,16-z1]; break;
                                        case "south": corners = [[x1,y2,z2],[x2,y2,z2],[x1,y1,z2],[x2,y1,z2]]; uvArr = face.uv ?? [x1,16-y2,x2,16-y1]; break;
                                        case "north": corners = [[x2,y2,z1],[x1,y2,z1],[x2,y1,z1],[x1,y1,z1]]; uvArr = face.uv ?? [16-x2,16-y2,16-x1,16-y1]; break;
                                        case "east": corners = [[x2,y2,z2],[x2,y2,z1],[x2,y1,z2],[x2,y1,z1]]; uvArr = face.uv ?? [16-z2,16-y2,16-z1,16-y1]; break;
                                        case "west": corners = [[x1,y2,z1],[x1,y2,z2],[x1,y1,z1],[x1,y1,z2]]; uvArr = face.uv ?? [z1,16-y2,z2,16-y1]; break;
                                    }
                                    const u1 = uvArr[0] / 16, v1 = 1 - uvArr[1] / 16, u2 = uvArr[2] / 16, v2 = 1 - uvArr[3] / 16;
                                    let uvs: Array<[number, number]> = [[u1,v1],[u2,v1],[u1,v2],[u2,v2]];
                                    const steps = (((face.rotation || 0) / 90) % 4 + 4) % 4;
                                    for (let r = 0; r < steps; r++) uvs = [uvs[2], uvs[0], uvs[3], uvs[1]];
                                    const g = new THREE.BufferGeometry();
                                    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array([...corners[0],...corners[2],...corners[1],...corners[1],...corners[2],...corners[3]]), 3));
                                    g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array([...uvs[0],...uvs[2],...uvs[1],...uvs[1],...uvs[2],...uvs[3]]), 2));
                                    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: cTex, color: 0xffffff, alphaTest: 0.1, side: THREE.DoubleSide }));
                                    pGroup.add(m);
                                    meshesToShade.push({ mesh: m, localNormal: FACE_NORMALS[dir as FaceDir] });
                                }
                            }
                        }
                    }
                    modelRoot.add(cargoHolder);
                }

                // Apply entity isometric display rotation, then compute exact projected 2D bounding box for auto-framing!
                const [crx, cry, crz] = j.cameraRotation;
                root.rotation.order = "XYZ";
                root.rotation.set((crx * Math.PI) / 180, (cry * Math.PI) / 180, (crz * Math.PI) / 180);
                root.add(modelRoot);
                scene.updateMatrixWorld(true);

                const box = new THREE.Box3().setFromObject(root);
                const center = new THREE.Vector3();
                const size = new THREE.Vector3();
                box.getCenter(center);
                box.getSize(size);
                // Shift root in screen XY so the entity is perfectly centered in the icon
                root.position.set(-center.x, -center.y, -center.z);
                scene.updateMatrixWorld(true);

                const normalMatrix = new THREE.Matrix3();
                const nVec = new THREE.Vector3();
                for (const entry of meshesToShade) {
                    normalMatrix.getNormalMatrix(entry.mesh.matrixWorld);
                    nVec.set(entry.localNormal[0], entry.localNormal[1], entry.localNormal[2])
                        .applyMatrix3(normalMatrix)
                        .normalize();
                    const raw = 0.78 + 0.22 * nVec.y - 0.12 * nVec.x + 0.05 * Math.max(0, nVec.z);
                    const mult = Math.max(0.55, Math.min(1.0, raw));
                    entry.mesh.material.color.setRGB(mult, mult, mult, THREE.SRGBColorSpace);
                }

                const maxSpan = Math.max(size.x, size.y, 8);
                const frustum = (maxSpan * 0.5) * 1.14;
                const camera = new THREE.OrthographicCamera(-frustum, frustum, frustum, -frustum, 0.1, 1000);
                camera.position.set(0, 0, Math.max(200, size.z * 3 + 50));
                camera.lookAt(0, 0, 0);

                renderer.setClearColor(0x000000, 0);
                renderer.clear();
                renderer.render(scene, camera);

                for (const entry of meshesToShade) {
                    entry.mesh.geometry.dispose();
                    entry.mesh.material.dispose();
                }

                const canvas = document.getElementById("c") as HTMLCanvasElement;
                return canvas.toDataURL("image/png").split(",")[1];
            }, job);
            return Buffer.from(base64, "base64");
        }

        const base64 = await this.page.evaluate(async (j: Block3DRenderJob) => {
            const w = window as unknown as Record<string, any>;
            const THREE = w.THREE;
            const renderer = w.__renderer;
            const texCache: Map<string, any> = w.__texCache;

            async function getTexture(key: string, asset: EncodedTextureAsset) {
                if (texCache.has(key)) return texCache.get(key);
                let source: HTMLCanvasElement | HTMLImageElement;

                if (asset.kind === "png-data-url" && asset.dataUrl) {
                    const img = new Image();
                    await new Promise<void>((res, rej) => {
                        img.onload = () => res();
                        img.onerror = (e) => rej(e);
                        img.src = asset.dataUrl!;
                    });
                    // Crop first frame of vertical animated strip (e.g. water_still_grey, lava_still, magma, prismarine)
                    if (img.height > img.width && img.height % img.width === 0) {
                        const c = document.createElement("canvas");
                        c.width = img.width;
                        c.height = img.width;
                        const ctx = c.getContext("2d")!;
                        ctx.drawImage(img, 0, 0, img.width, img.width, 0, 0, img.width, img.width);
                        source = c;
                    } else {
                        source = img;
                    }
                } else {
                    const width = asset.width ?? 16;
                    const height = asset.height ?? 16;
                    const bin = atob(asset.rgbaBase64 ?? "");
                    const bytes = new Uint8ClampedArray(bin.length);
                    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
                    const frameH = height > width && height % width === 0 ? width : height;
                    const c = document.createElement("canvas");
                    c.width = width;
                    c.height = frameH;
                    const ctx = c.getContext("2d")!;
                    const fullImgData = new ImageData(bytes, width, height);
                    ctx.putImageData(fullImgData, 0, 0, 0, 0, width, frameH);
                    source = c;
                }

                const tex = new THREE.Texture(source);
                tex.magFilter = THREE.NearestFilter;
                tex.minFilter = THREE.NearestFilter;
                tex.generateMipmaps = false;
                tex.colorSpace = THREE.SRGBColorSpace;
                tex.needsUpdate = true;
                texCache.set(key, tex);
                return tex;
            }

            for (const [k, asset] of Object.entries(j.textures)) {
                await getTexture(k, asset);
            }

            const scene = new THREE.Scene();
            const guiRoot = new THREE.Group();
            scene.add(guiRoot);

            // Apply exact Minecraft ItemTransform display.gui order:
            // Translation (in 16-unit block space), then Euler XYZ rotation, then Scale.
            const [rx, ry, rz] = j.displayGui.rotation;
            const [tx, ty, tz] = j.displayGui.translation;
            const [sx, sy, sz] = j.displayGui.scale;

            guiRoot.position.set(tx, ty, tz);
            guiRoot.rotation.order = "XYZ";
            guiRoot.rotation.set(
                (rx * Math.PI) / 180,
                (ry * Math.PI) / 180,
                (rz * Math.PI) / 180
            );
            guiRoot.scale.set(sx, sy, sz);

            const FACE_NORMALS: Record<FaceDir, [number, number, number]> = {
                up: [0, 1, 0],
                down: [0, -1, 0],
                north: [0, 0, -1],
                south: [0, 0, 1],
                east: [1, 0, 0],
                west: [-1, 0, 0],
            };

            function defaultUv(dir: FaceDir, from: [number, number, number], to: [number, number, number]): [number, number, number, number] {
                const [x1, y1, z1] = from;
                const [x2, y2, z2] = to;
                switch (dir) {
                    case "north": return [16 - x2, 16 - y2, 16 - x1, 16 - y1];
                    case "south": return [x1, 16 - y2, x2, 16 - y1];
                    case "east": return [16 - z2, 16 - y2, 16 - z1, 16 - y1];
                    case "west": return [z1, 16 - y2, z2, 16 - y1];
                    case "up": return [x1, z1, x2, z2];
                    case "down": return [x1, 16 - z2, x2, 16 - z1];
                }
            }

            const meshesToShade: Array<{
                mesh: any;
                localNormal: [number, number, number];
                shade: boolean;
                shadeOverrideUp: boolean;
                tintHex: number;
                translucent: boolean;
            }> = [];

            function buildFaceMesh(
                dir: FaceDir,
                from: [number, number, number],
                to: [number, number, number],
                face: RenderFaceSpec,
                shade: boolean,
                shadeOverrideUp: boolean
            ) {
                const [x1, y1, z1] = from;
                const [x2, y2, z2] = to;
                let corners: number[][];
                switch (dir) {
                    case "up": corners = [[x1, y2, z1], [x2, y2, z1], [x1, y2, z2], [x2, y2, z2]]; break;
                    case "down": corners = [[x1, y1, z2], [x2, y1, z2], [x1, y1, z1], [x2, y1, z1]]; break;
                    case "south": corners = [[x1, y2, z2], [x2, y2, z2], [x1, y1, z2], [x2, y1, z2]]; break;
                    case "north": corners = [[x2, y2, z1], [x1, y2, z1], [x2, y1, z1], [x1, y1, z1]]; break;
                    case "east": corners = [[x2, y2, z2], [x2, y2, z1], [x2, y1, z2], [x2, y1, z1]]; break;
                    case "west": corners = [[x1, y2, z1], [x1, y2, z2], [x1, y1, z1], [x1, y1, z2]]; break;
                }

                const rawUv = face.uv ?? defaultUv(dir, from, to);
                const u1 = rawUv[0] / 16;
                const v1 = 1 - rawUv[1] / 16;
                const u2 = rawUv[2] / 16;
                const v2 = 1 - rawUv[3] / 16;

                let uvs: Array<[number, number]> = [
                    [u1, v1],
                    [u2, v1],
                    [u1, v2],
                    [u2, v2],
                ];
                const rotSteps = (((face.rotation ?? 0) / 90) % 4 + 4) % 4;
                for (let r = 0; r < rotSteps; r++) {
                    uvs = [uvs[2], uvs[0], uvs[3], uvs[1]];
                }

                const geom = new THREE.BufferGeometry();
                const positions = new Float32Array([
                    ...corners[0], ...corners[2], ...corners[1],
                    ...corners[1], ...corners[2], ...corners[3],
                ]);
                const uvArr = new Float32Array([
                    ...uvs[0], ...uvs[2], ...uvs[1],
                    ...uvs[1], ...uvs[2], ...uvs[3],
                ]);
                geom.setAttribute("position", new THREE.BufferAttribute(positions, 3));
                geom.setAttribute("uv", new THREE.BufferAttribute(uvArr, 2));

                const tex = texCache.get(face.texKey);
                const shouldTint = face.tintindex >= 0 && !face.preTinted;
                const tintHex = shouldTint ? j.tintColor : 0xffffff;

                const mat = new THREE.MeshBasicMaterial({
                    map: tex,
                    color: 0xffffff,
                    transparent: face.translucent,
                    opacity: face.translucent && j.translucentOpacity !== undefined ? j.translucentOpacity : 1.0,
                    alphaTest: face.translucent ? 0 : 0.1,
                    depthWrite: !face.translucent,
                    side: face.translucent || face.frontSideOnly ? THREE.FrontSide : THREE.DoubleSide,
                });

                const mesh = new THREE.Mesh(geom, mat);
                meshesToShade.push({
                    mesh,
                    localNormal: FACE_NORMALS[dir],
                    shade,
                    shadeOverrideUp,
                    tintHex,
                    translucent: face.translucent,
                });
                return mesh;
            }

            for (const part of j.parts) {
                const partGroup = new THREE.Group();
                const inner = new THREE.Group();
                inner.position.set(-8, -8, -8);
                partGroup.add(inner);

                for (const el of part.elements) {
                    const elGroup = new THREE.Group();
                    for (const [dir, face] of Object.entries(el.faces)) {
                        if (!face) continue;
                        elGroup.add(buildFaceMesh(dir as FaceDir, el.from, el.to, face, el.shade, el.shadeOverrideUp));
                    }
                    if (el.rotation && el.rotation.angle) {
                        const [ox, oy, oz] = el.rotation.origin;
                        const pivot = new THREE.Group();
                        pivot.position.set(ox, oy, oz);
                        elGroup.position.set(-ox, -oy, -oz);
                        const rad = (el.rotation.angle * Math.PI) / 180;
                        if (el.rotation.axis === "x") pivot.rotation.x = rad;
                        if (el.rotation.axis === "y") pivot.rotation.y = rad;
                        if (el.rotation.axis === "z") pivot.rotation.z = rad;
                        if (el.rotation.rescale) {
                            const sf = 1 / Math.cos(Math.abs(rad));
                            if (el.rotation.axis === "x") pivot.scale.set(1, sf, sf);
                            if (el.rotation.axis === "y") pivot.scale.set(sf, 1, sf);
                            if (el.rotation.axis === "z") pivot.scale.set(sf, sf, 1);
                        }
                        pivot.add(elGroup);
                        inner.add(pivot);
                    } else {
                        inner.add(elGroup);
                    }
                }

                if (part.rotX) partGroup.rotation.x = -(part.rotX * Math.PI) / 180;
                if (part.rotY) partGroup.rotation.y = -(part.rotY * Math.PI) / 180;
                guiRoot.add(partGroup);
            }

            // Update world matrices so we can compute exact view-space face normals for Minecraft GUI shading!
            scene.updateMatrixWorld(true);
            const normalMatrix = new THREE.Matrix3();
            const nVec = new THREE.Vector3();

            for (const entry of meshesToShade) {
                let mult = 1.0;
                if (entry.shade && !entry.shadeOverrideUp) {
                    normalMatrix.getNormalMatrix(entry.mesh.matrixWorld);
                    nVec.set(entry.localNormal[0], entry.localNormal[1], entry.localNormal[2])
                        .applyMatrix3(normalMatrix)
                        .normalize();
                    // Classic Minecraft GUI lighting:
                    // Top (+Y) = 1.00, Left-front (-X,+Z) ≈ 0.82, Right-front (+X,+Z) ≈ 0.65, Bottom ≈ 0.52
                    const raw = 0.78 + 0.24 * nVec.y - 0.12 * nVec.x + 0.04 * Math.max(0, nVec.z);
                    mult = Math.max(0.52, Math.min(1.0, raw));
                }

                const sr = ((entry.tintHex >> 16) & 0xff) / 255;
                const sg = ((entry.tintHex >> 8) & 0xff) / 255;
                const sb = (entry.tintHex & 0xff) / 255;
                entry.mesh.material.color.setRGB(sr * mult, sg * mult, sb * mult, THREE.SRGBColorSpace);
            }

            // Orthographic camera on +Z looking toward origin (exact Minecraft GUI projection).
            // A 16x16x16 block scaled by 0.625 projects to ~14.14 wide x ~15.73 tall -> frustum 8.4 gives crisp framing!
            const frustum = 8.4;
            const camera = new THREE.OrthographicCamera(-frustum, frustum, frustum, -frustum, 0.1, 200);
            camera.position.set(0, 0, 50);
            camera.lookAt(0, 0, 0);

            renderer.setClearColor(0x000000, 0);
            renderer.clear();
            renderer.render(scene, camera);

            // Dispose per-job geometries and materials (keep cached textures!)
            for (const entry of meshesToShade) {
                entry.mesh.geometry.dispose();
                entry.mesh.material.dispose();
            }

            const canvas = document.getElementById("c") as HTMLCanvasElement;
            return canvas.toDataURL("image/png").split(",")[1];
        }, job);

        return Buffer.from(base64, "base64");
    }

    /**
     * Renders a job once at `this.size` (largest resolution tier) and efficiently produces
     * additional downscaled PNG tiers (e.g. 128, 64, 32) inside the same Chromium page.
     * Uses nearest-neighbor for 2D pixel-art sprites and high-quality smoothing for 3D renders.
     */
    public async renderJobMultiSize(job: RenderJob, sizes: number[]): Promise<Map<number, Buffer>> {
        const primaryBuf = await this.renderJob(job);
        const result = new Map<number, Buffer>();
        const uniqueSizes = [...new Set(sizes)].sort((a, b) => b - a);
        for (const s of uniqueSizes) {
            if (s === this.size) {
                result.set(s, primaryBuf);
            }
        }
        const smaller = uniqueSizes.filter((s) => s !== this.size);
        if (smaller.length === 0 || !this.page) {
            return result;
        }

        const primaryDataUrl = "data:image/png;base64," + primaryBuf.toString("base64");
        const pixelArt = job.type === "sprite2d";
        const scaled = await this.page.evaluate(
            async (srcUrl: string, targetSizes: number[], nearest: boolean) => {
                const img = new Image();
                await new Promise<void>((res, rej) => {
                    img.onload = () => res();
                    img.onerror = (e) => rej(e);
                    img.src = srcUrl;
                });
                const out: Record<number, string> = {};
                for (const s of targetSizes) {
                    const c = document.createElement("canvas");
                    c.width = s;
                    c.height = s;
                    const ctx = c.getContext("2d")!;
                    ctx.imageSmoothingEnabled = !nearest;
                    if (!nearest) {
                        ctx.imageSmoothingQuality = "high";
                    }
                    ctx.drawImage(img, 0, 0, s, s);
                    out[s] = c.toDataURL("image/png").split(",")[1];
                }
                return out;
            },
            primaryDataUrl,
            smaller,
            pixelArt
        );

        for (const s of smaller) {
            if (scaled[s]) {
                result.set(s, Buffer.from(scaled[s], "base64"));
            }
        }
        return result;
    }

    public async close(): Promise<void> {
        if (this.browser) {
            await this.browser.close();
            this.browser = null;
            this.page = null;
        }
        if (this.profileDir) {
            try {
                fs.rmSync(this.profileDir, { recursive: true, force: true });
            } catch {
                // Ignore temp cleanup errors on Windows
            }
            this.profileDir = null;
        }
    }
}
