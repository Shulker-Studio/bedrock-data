import * as THREE from "three";
// packages/renderer/geometry.ts
var FACE_NORMALS = {
	up: [
		0,
		1,
		0
	],
	down: [
		0,
		-1,
		0
	],
	north: [
		0,
		0,
		-1
	],
	south: [
		0,
		0,
		1
	],
	east: [
		1,
		0,
		0
	],
	west: [
		-1,
		0,
		0
	]
};
function defaultBlockFaceUv(dir, from, to) {
	const [x1, y1, z1] = from;
	const [x2, y2, z2] = to;
	switch (dir) {
		case "north": return [
			16 - x2,
			16 - y2,
			16 - x1,
			16 - y1
		];
		case "south": return [
			x1,
			16 - y2,
			x2,
			16 - y1
		];
		case "east": return [
			16 - z2,
			16 - y2,
			16 - z1,
			16 - y1
		];
		case "west": return [
			z1,
			16 - y2,
			z2,
			16 - y1
		];
		case "up": return [
			x1,
			z1,
			x2,
			z2
		];
		case "down": return [
			x1,
			16 - z2,
			x2,
			16 - z1
		];
	}
}
function getBoxFaceCorners(dir, from, to) {
	const [x1, y1, z1] = from;
	const [x2, y2, z2] = to;
	switch (dir) {
		case "up": return [
			[
				x1,
				y2,
				z1
			],
			[
				x2,
				y2,
				z1
			],
			[
				x1,
				y2,
				z2
			],
			[
				x2,
				y2,
				z2
			]
		];
		case "down": return [
			[
				x1,
				y1,
				z2
			],
			[
				x2,
				y1,
				z2
			],
			[
				x1,
				y1,
				z1
			],
			[
				x2,
				y1,
				z1
			]
		];
		case "south": return [
			[
				x1,
				y2,
				z2
			],
			[
				x2,
				y2,
				z2
			],
			[
				x1,
				y1,
				z2
			],
			[
				x2,
				y1,
				z2
			]
		];
		case "north": return [
			[
				x2,
				y2,
				z1
			],
			[
				x1,
				y2,
				z1
			],
			[
				x2,
				y1,
				z1
			],
			[
				x1,
				y1,
				z1
			]
		];
		case "east": return [
			[
				x2,
				y2,
				z2
			],
			[
				x2,
				y2,
				z1
			],
			[
				x2,
				y1,
				z2
			],
			[
				x2,
				y1,
				z1
			]
		];
		case "west": return [
			[
				x1,
				y2,
				z1
			],
			[
				x1,
				y2,
				z2
			],
			[
				x1,
				y1,
				z1
			],
			[
				x1,
				y1,
				z2
			]
		];
	}
}
function createFaceGeometry(corners, uvRect, texWidth, texHeight, uvRotation = 0, insetTexels = 0) {
	const epsU = insetTexels > 0 && Math.abs(uvRect[2] - uvRect[0]) >= .5 ? insetTexels / texWidth : 0;
	const epsV = insetTexels > 0 && Math.abs(uvRect[3] - uvRect[1]) >= .5 ? insetTexels / texHeight : 0;
	const u1 = uvRect[0] / texWidth + (uvRect[2] > uvRect[0] ? epsU : -epsU);
	const u2 = uvRect[2] / texWidth + (uvRect[2] > uvRect[0] ? -epsU : epsU);
	const v1 = 1 - uvRect[1] / texHeight + (uvRect[3] > uvRect[1] ? -epsV : epsV);
	const v2 = 1 - uvRect[3] / texHeight + (uvRect[3] > uvRect[1] ? epsV : -epsV);
	let uvs = [
		[u1, v1],
		[u2, v1],
		[u1, v2],
		[u2, v2]
	];
	const rotSteps = ((uvRotation || 0) / 90 % 4 + 4) % 4;
	for (let r = 0; r < rotSteps; r++) uvs = [
		uvs[2],
		uvs[0],
		uvs[3],
		uvs[1]
	];
	const geom = new THREE.BufferGeometry();
	geom.setAttribute("position", new THREE.BufferAttribute(new Float32Array([
		...corners[0],
		...corners[2],
		...corners[1],
		...corners[1],
		...corners[2],
		...corners[3]
	]), 3));
	geom.setAttribute("uv", new THREE.BufferAttribute(new Float32Array([
		...uvs[0],
		...uvs[2],
		...uvs[1],
		...uvs[1],
		...uvs[2],
		...uvs[3]
	]), 2));
	return geom;
}
// packages/renderer/textureCache.ts
function loadImage(src) {
	return new Promise((resolve, reject) => {
		const img = new Image();
		img.crossOrigin = "anonymous";
		img.onload = () => resolve(img);
		img.onerror = (err) => reject(err);
		img.src = src;
	});
}
async function loadTextureSource(source, options = {}) {
	const cropAnimatedStrip = options.cropAnimatedStrip ?? false;
	if (source.kind === "url" || source.kind === "png-data-url") {
		const img = await loadImage(source.kind === "url" ? source.url : source.dataUrl);
		if (cropAnimatedStrip && img.height > img.width && img.height % img.width === 0) {
			const c = document.createElement("canvas");
			c.width = img.width;
			c.height = img.width;
			c.getContext("2d")?.drawImage(img, 0, 0, img.width, img.width, 0, 0, img.width, img.width);
			return c;
		}
		return img;
	}
	const width = source.width ?? options.fallbackWidth ?? 16;
	const height = source.height ?? options.fallbackHeight ?? 16;
	const bin = atob(source.rgbaBase64 ?? "");
	const bytes = new Uint8ClampedArray(bin.length);
	for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
	const frameH = cropAnimatedStrip && height > width && height % width === 0 ? width : height;
	const c = document.createElement("canvas");
	c.width = width;
	c.height = frameH;
	const ctx = c.getContext("2d");
	if (ctx) ctx.putImageData(new ImageData(bytes, width, height), 0, 0, 0, 0, width, frameH);
	return c;
}
function makePixelTexture(canvasOrImg) {
	const tex = new THREE.Texture(canvasOrImg);
	tex.magFilter = THREE.NearestFilter;
	tex.minFilter = THREE.NearestFilter;
	tex.generateMipmaps = false;
	tex.colorSpace = THREE.SRGBColorSpace;
	tex.needsUpdate = true;
	return tex;
}
var TextureCache = class {
	cache = /* @__PURE__ */ new Map();
	get(key) {
		return this.cache.get(key);
	}
	async getBlockTexture(key, source) {
		const existing = this.cache.get(key);
		if (existing) return existing;
		const tex = makePixelTexture(await loadTextureSource(source, { cropAnimatedStrip: true }));
		this.cache.set(key, tex);
		return tex;
	}
	async getEntityTexture(key, base, overlay, baseTint, fallbackSize = [64, 64]) {
		const existing = this.cache.get(key);
		if (existing) return existing;
		let loaded = await loadTextureSource(base, {
			cropAnimatedStrip: false,
			fallbackWidth: fallbackSize[0],
			fallbackHeight: fallbackSize[1]
		});
		if (overlay || baseTint !== void 0) {
			const w0 = loaded.width || fallbackSize[0];
			const h0 = loaded.height || fallbackSize[1];
			const comp = document.createElement("canvas");
			comp.width = w0;
			comp.height = h0;
			const ctx = comp.getContext("2d");
			ctx.imageSmoothingEnabled = false;
			ctx.drawImage(loaded, 0, 0, w0, h0);
			if (baseTint !== void 0) {
				const tr = (baseTint >> 16 & 255) / 255;
				const tg = (baseTint >> 8 & 255) / 255;
				const tb = (baseTint & 255) / 255;
				const imgData = ctx.getImageData(0, 0, w0, h0);
				const d = imgData.data;
				for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 0) {
					d[i] = Math.round(d[i] * tr);
					d[i + 1] = Math.round(d[i + 1] * tg);
					d[i + 2] = Math.round(d[i + 2] * tb);
				}
				ctx.putImageData(imgData, 0, 0);
			}
			if (overlay) {
				const ovSrc = await loadTextureSource(overlay, {
					cropAnimatedStrip: false,
					fallbackWidth: w0,
					fallbackHeight: h0
				});
				ctx.drawImage(ovSrc, 0, 0, w0, h0);
			}
			loaded = comp;
		}
		const tex = makePixelTexture(loaded);
		this.cache.set(key, tex);
		return tex;
	}
	dispose() {
		for (const tex of this.cache.values()) tex.dispose();
		this.cache.clear();
	}
};
// packages/renderer/shading.ts
/**
* Applies classic Minecraft GUI directional shading based on each face's view-space normal.
* Can be called once for static renders or per-frame during interactive rotation.
*/
function applyMinecraftShading(entries, root) {
	root?.updateMatrixWorld(true);
	const normalMatrix = new THREE.Matrix3();
	const nVec = new THREE.Vector3();
	for (const entry of entries) {
		let mult = 1;
		if (entry.shade && !entry.shadeOverrideUp) {
			normalMatrix.getNormalMatrix(entry.mesh.matrixWorld);
			nVec.set(entry.localNormal[0], entry.localNormal[1], entry.localNormal[2]).applyMatrix3(normalMatrix).normalize();
			if (entry.mode === "entity") {
				const raw = .78 + .22 * nVec.y - .12 * nVec.x + .05 * Math.max(0, nVec.z);
				mult = Math.max(.55, Math.min(1, raw));
			} else {
				const raw = .78 + .24 * nVec.y - .12 * nVec.x + .04 * Math.max(0, nVec.z);
				mult = Math.max(.52, Math.min(1, raw));
			}
		}
		const sr = (entry.tintHex >> 16 & 255) / 255;
		const sg = (entry.tintHex >> 8 & 255) / 255;
		const sb = (entry.tintHex & 255) / 255;
		const mat = entry.mesh.material;
		if (mat instanceof THREE.MeshBasicMaterial) mat.color.setRGB(sr * mult, sg * mult, sb * mult, THREE.SRGBColorSpace);
	}
}
// packages/renderer/buildBlock.ts
function normalizeDisplayGui(displayGui) {
	return {
		rotation: displayGui?.rotation ?? [
			30,
			225,
			0
		],
		translation: displayGui?.translation ?? [
			0,
			0,
			0
		],
		scale: displayGui?.scale ?? [
			.625,
			.625,
			.625
		]
	};
}
async function buildBlockPartsIntoGroup(parts, textures, textureCache, parentGroup, shadeEntries, options = {}) {
	const loadedTextures = /* @__PURE__ */ new Map();
	for (const [key, src] of Object.entries(textures)) loadedTextures.set(key, await textureCache.getBlockTexture(key, src));
	const tintColor = options.tintColor ?? 0xffffff;
	const mode = options.mode ?? "block";
	const partOrder = options.partRotationOrder ?? "XYZ";
	const buildFaceMesh = (dir, from, to, face, shade, shadeOverrideUp) => {
		const tex = loadedTextures.get(face.texKey) ?? textureCache.get(face.texKey);
		if (!tex) return null;
		const geom = createFaceGeometry(getBoxFaceCorners(dir, from, to), face.uv ?? defaultBlockFaceUv(dir, from, to), 16, 16, face.rotation ?? 0, 0);
		const tintHex = face.tintindex >= 0 && !face.preTinted ? tintColor : 0xffffff;
		const mat = new THREE.MeshBasicMaterial({
			map: tex,
			color: 0xffffff,
			transparent: face.translucent,
			opacity: face.translucent && options.translucentOpacity !== void 0 ? options.translucentOpacity : 1,
			alphaTest: face.translucent ? 0 : .1,
			depthWrite: !face.translucent,
			side: face.translucent || face.frontSideOnly ? THREE.FrontSide : THREE.DoubleSide
		});
		const mesh = new THREE.Mesh(geom, mat);
		shadeEntries.push({
			mesh,
			localNormal: FACE_NORMALS[dir],
			shade,
			shadeOverrideUp,
			tintHex,
			mode
		});
		return mesh;
	};
	for (const part of parts) {
		const partGroup = new THREE.Group();
		const inner = new THREE.Group();
		inner.position.set(-8, -8, -8);
		partGroup.add(inner);
		for (const el of part.elements) {
			const elGroup = new THREE.Group();
			for (const [dir, face] of Object.entries(el.faces)) {
				if (!face) continue;
				const m = buildFaceMesh(dir, el.from, el.to, face, el.shade, el.shadeOverrideUp);
				if (m) elGroup.add(m);
			}
			if (el.rotation && el.rotation.angle) {
				const [ox, oy, oz] = el.rotation.origin;
				const pivot = new THREE.Group();
				pivot.position.set(ox, oy, oz);
				elGroup.position.set(-ox, -oy, -oz);
				const rad = el.rotation.angle * Math.PI / 180;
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
			} else inner.add(elGroup);
		}
		partGroup.rotation.order = partOrder;
		if (part.rotX) partGroup.rotation.x = -(part.rotX * Math.PI) / 180;
		if (part.rotY) partGroup.rotation.y = -(part.rotY * Math.PI) / 180;
		parentGroup.add(partGroup);
	}
}
async function buildBlockGroup(model, textureCache) {
	const root = new THREE.Group();
	const [rx, ry, rz] = model.displayGui.rotation;
	const [tx, ty, tz] = model.displayGui.translation;
	const [sx, sy, sz] = model.displayGui.scale;
	root.position.set(tx, ty, tz);
	root.rotation.order = "XYZ";
	root.rotation.set(rx * Math.PI / 180, ry * Math.PI / 180, rz * Math.PI / 180);
	root.scale.set(sx, sy, sz);
	const shadeEntries = [];
	await buildBlockPartsIntoGroup(model.parts, model.textures, textureCache, root, shadeEntries, {
		tintColor: model.tintColor,
		translucentOpacity: model.translucentOpacity,
		mode: "block"
	});
	return {
		root,
		shadeEntries,
		dispose() {
			for (const entry of shadeEntries) {
				entry.mesh.geometry.dispose();
				if (Array.isArray(entry.mesh.material)) for (const m of entry.mesh.material) m.dispose();
				else entry.mesh.material.dispose();
			}
		}
	};
}
/**
* Synthesizes a standard 16x16x16 `Block3DModel` directly from `resolve-map.json` texture URLs.
*/
function createStandardCubeModel(id, faceTextures, options = {}) {
	const textures = {};
	const register = (key, url) => {
		if (!url) return void 0;
		if (!textures[key]) textures[key] = {
			kind: "url",
			url
		};
		return key;
	};
	const fallback = faceTextures.default || faceTextures.block || faceTextures.side || faceTextures.front || faceTextures.up || faceTextures.up_down || faceTextures.north || Object.values(faceTextures).find(Boolean);
	const pickUrl = (...keys) => {
		for (const k of keys) if (faceTextures[k]) return faceTextures[k];
		return fallback;
	};
	const faceUrlMap = {
		up: pickUrl("up", "up_down", "top"),
		down: pickUrl("down", "up_down", "bottom"),
		north: pickUrl("north", "front", "side"),
		south: pickUrl("south", "back", "side"),
		east: pickUrl("east", "side"),
		west: pickUrl("west", "side")
	};
	const faces = {};
	const isTranslucent = options.translucentOpacity !== void 0 && options.translucentOpacity < 1;
	for (const dir of [
		"up",
		"down",
		"north",
		"south",
		"east",
		"west"
	]) {
		const url = faceUrlMap[dir];
		const texKey = register(url || "missing", url);
		if (!texKey) continue;
		faces[dir] = {
			texKey,
			uv: null,
			rotation: 0,
			tintindex: -1,
			preTinted: true,
			translucent: isTranslucent
		};
	}
	return {
		id,
		type: "block3d",
		source: "standard-cube-url",
		textureOriginSummary: "bedrock-tex",
		tintColor: options.tintColor ?? 0xffffff,
		translucentOpacity: options.translucentOpacity,
		displayGui: normalizeDisplayGui(),
		parts: [{
			rotX: 0,
			rotY: 0,
			elements: [{
				from: [
					0,
					0,
					0
				],
				to: [
					16,
					16,
					16
				],
				rotation: null,
				shade: true,
				shadeOverrideUp: false,
				faces
			}]
		}],
		textures
	};
}
// packages/renderer/buildEntity.ts
async function buildEntityGroup(model, textureCache) {
	const tw = model.textureWidth || 64;
	const th = model.textureHeight || 64;
	const tex = await textureCache.getEntityTexture(model.textureKey, model.textureAsset, model.overlayTextureAsset, model.baseTintColor, [tw, th]);
	const root = new THREE.Group();
	const modelRoot = new THREE.Group();
	const shadeEntries = [];
	const buildCubeFace = (dir, from, to, rawUv, uvRot, translucentOpacity) => {
		const geom = createFaceGeometry(getBoxFaceCorners(dir, from, to), rawUv, tw, th, uvRot, .04);
		const isFlatPlane = from[0] === to[0] || from[1] === to[1] || from[2] === to[2];
		const isTranslucent = translucentOpacity !== void 0 && translucentOpacity < 1;
		const mat = new THREE.MeshBasicMaterial({
			map: tex,
			color: 0xffffff,
			alphaTest: isTranslucent ? .01 : .1,
			transparent: isTranslucent,
			opacity: isTranslucent ? translucentOpacity : 1,
			depthWrite: !isTranslucent,
			side: (isTranslucent || model.cullBackfaces) && !isFlatPlane ? THREE.FrontSide : THREE.DoubleSide
		});
		const mesh = new THREE.Mesh(geom, mat);
		if (isTranslucent) mesh.renderOrder = 2;
		shadeEntries.push({
			mesh,
			localNormal: FACE_NORMALS[dir],
			shade: true,
			shadeOverrideUp: false,
			tintHex: 0xffffff,
			mode: "entity"
		});
		return mesh;
	};
	const boneNodes = /* @__PURE__ */ new Map();
	for (const b of model.bones) {
		const g = new THREE.Group();
		g.rotation.order = "ZYX";
		const [rx, ry, rz] = b.rotation;
		g.rotation.set(-rx * Math.PI / 180, -ry * Math.PI / 180, rz * Math.PI / 180);
		boneNodes.set(b.name, {
			group: g,
			pivot: b.pivot
		});
	}
	for (const b of model.bones) {
		const node = boneNodes.get(b.name);
		const parentNode = b.parent ? boneNodes.get(b.parent) : null;
		const [ox, oy, oz] = b.positionOffset ?? [
			0,
			0,
			0
		];
		if (parentNode) {
			node.group.position.set(b.pivot[0] - parentNode.pivot[0] + ox, b.pivot[1] - parentNode.pivot[1] + oy, b.pivot[2] - parentNode.pivot[2] + oz);
			parentNode.group.add(node.group);
		} else {
			node.group.position.set(b.pivot[0] + ox, b.pivot[1] + oy, b.pivot[2] + oz);
			modelRoot.add(node.group);
		}
		if (b.scale) node.group.scale.set(b.scale[0], b.scale[1], b.scale[2]);
		const cubeContainer = new THREE.Group();
		if (b.bindPoseRotation) {
			cubeContainer.rotation.order = "ZYX";
			cubeContainer.rotation.set(-b.bindPoseRotation[0] * Math.PI / 180, -b.bindPoseRotation[1] * Math.PI / 180, b.bindPoseRotation[2] * Math.PI / 180);
		}
		node.group.add(cubeContainer);
		for (const cube of b.cubes) {
			const cubeParent = new THREE.Group();
			const cubeCenter = [
				(cube.from[0] + cube.to[0]) * .5,
				(cube.from[1] + cube.to[1]) * .5,
				(cube.from[2] + cube.to[2]) * .5
			];
			const cp = cube.pivot ?? (cube.rotation ? cubeCenter : b.pivot);
			cubeParent.position.set(cp[0] - b.pivot[0], cp[1] - b.pivot[1], cp[2] - b.pivot[2]);
			if (cube.rotation) {
				cubeParent.rotation.order = "ZYX";
				cubeParent.rotation.set(-cube.rotation[0] * Math.PI / 180, -cube.rotation[1] * Math.PI / 180, cube.rotation[2] * Math.PI / 180);
			}
			const relFrom = [
				cube.from[0] - cp[0],
				cube.from[1] - cp[1],
				cube.from[2] - cp[2]
			];
			const relTo = [
				cube.to[0] - cp[0],
				cube.to[1] - cp[1],
				cube.to[2] - cp[2]
			];
			for (const [dir, fspec] of Object.entries(cube.faces)) {
				if (!fspec) continue;
				cubeParent.add(buildCubeFace(dir, relFrom, relTo, fspec.uv, fspec.rotation ?? 0, b.translucentOpacity));
			}
			cubeContainer.add(cubeParent);
		}
	}
	if (model.cargoBlock) {
		const cb = model.cargoBlock;
		const cargoHolder = new THREE.Group();
		if (model.cargoTransform) {
			const s = model.cargoTransform.scale;
			cargoHolder.scale.set(s, s, s);
			cargoHolder.position.set(model.cargoTransform.position[0], model.cargoTransform.position[1], model.cargoTransform.position[2]);
			if (model.cargoTransform.rotY) cargoHolder.rotation.y = model.cargoTransform.rotY * Math.PI / 180;
		} else {
			modelRoot.updateMatrixWorld(true);
			const cartBox = new THREE.Box3().setFromObject(modelRoot);
			const cartCenter = new THREE.Vector3();
			cartBox.getCenter(cartCenter);
			cargoHolder.scale.set(.72, .72, .72);
			cargoHolder.position.set(cartCenter.x, cartBox.min.y + 2.5, cartCenter.z);
			if (model.id === "chest_minecart") cargoHolder.rotation.y = Math.PI / 2;
		}
		const cargoInner = new THREE.Group();
		cargoInner.position.set(0, 8, 0);
		cargoHolder.add(cargoInner);
		await buildBlockPartsIntoGroup(cb.parts, cb.textures, textureCache, cargoInner, shadeEntries, {
			tintColor: cb.tintColor,
			translucentOpacity: cb.translucentOpacity,
			mode: "entity",
			partRotationOrder: "YXZ"
		});
		modelRoot.add(cargoHolder);
	}
	const [crx, cry, crz] = model.cameraRotation;
	root.rotation.order = "XYZ";
	root.rotation.set(crx * Math.PI / 180, cry * Math.PI / 180, crz * Math.PI / 180);
	root.add(modelRoot);
	root.updateMatrixWorld(true);
	const box = new THREE.Box3().setFromObject(root);
	const center = new THREE.Vector3();
	const boundingSize = new THREE.Vector3();
	box.getCenter(center);
	box.getSize(boundingSize);
	root.position.set(-center.x, -center.y, -center.z);
	return {
		root,
		modelRoot,
		shadeEntries,
		boundingSize,
		dispose() {
			for (const entry of shadeEntries) {
				entry.mesh.geometry.dispose();
				if (Array.isArray(entry.mesh.material)) for (const m of entry.mesh.material) m.dispose();
				else entry.mesh.material.dispose();
			}
		}
	};
}
// packages/renderer/viewport.ts
function createOffscreenRenderer(canvas, size) {
	const renderer = new THREE.WebGLRenderer({
		canvas,
		alpha: true,
		antialias: true,
		preserveDrawingBuffer: true
	});
	renderer.setSize(size, size, false);
	renderer.outputColorSpace = THREE.SRGBColorSpace;
	return renderer;
}
/**
* Renders a `Block3DModel` or `Entity3DModel` once at the primary canvas size, then
* downscales directly from the live canvas in the same call for every requested size.
*/
async function renderSceneToPngs(renderer, textureCache, model, sizes) {
	const scene = new THREE.Scene();
	const primaryCanvas = renderer.domElement;
	const primarySize = primaryCanvas.width;
	let camera;
	let disposeScene;
	if (model.type === "entity3d") {
		const built = await buildEntityGroup(model, textureCache);
		scene.add(built.root);
		applyMinecraftShading(built.shadeEntries, scene);
		const frustum = Math.max(built.boundingSize.x, built.boundingSize.y, 8) * .5 * 1.14;
		camera = new THREE.OrthographicCamera(-frustum, frustum, frustum, -frustum, .1, 1e3);
		camera.position.set(0, 0, Math.max(200, built.boundingSize.z * 3 + 50));
		camera.lookAt(0, 0, 0);
		disposeScene = built.dispose;
	} else {
		const built = await buildBlockGroup(model, textureCache);
		scene.add(built.root);
		applyMinecraftShading(built.shadeEntries, scene);
		const frustum = 8.4;
		camera = new THREE.OrthographicCamera(-8.4, frustum, frustum, -8.4, .1, 200);
		camera.position.set(0, 0, 50);
		camera.lookAt(0, 0, 0);
		disposeScene = built.dispose;
	}
	renderer.setClearColor(0, 0);
	renderer.clear();
	renderer.render(scene, camera);
	disposeScene();
	const out = {};
	const uniqueSizes = [...new Set(sizes)].sort((a, b) => b - a);
	const primaryBase64 = primaryCanvas.toDataURL("image/png").split(",")[1];
	for (const s of uniqueSizes) {
		if (s === primarySize) {
			out[s] = primaryBase64;
			continue;
		}
		const c = document.createElement("canvas");
		c.width = s;
		c.height = s;
		const ctx = c.getContext("2d");
		ctx.imageSmoothingEnabled = true;
		ctx.imageSmoothingQuality = "high";
		ctx.drawImage(primaryCanvas, 0, 0, s, s);
		out[s] = c.toDataURL("image/png").split(",")[1];
	}
	return out;
}
function mountInteractiveViewer(container, options = {}) {
	const initialSize = options.initialSize ?? Math.max(128, Math.min(container.clientWidth || 256, container.clientHeight || 256));
	const canvas = document.createElement("canvas");
	canvas.style.width = "100%";
	canvas.style.height = "100%";
	canvas.style.display = "block";
	canvas.style.cursor = "grab";
	container.appendChild(canvas);
	const renderer = new THREE.WebGLRenderer({
		canvas,
		alpha: options.background === void 0 || options.background === null,
		antialias: true
	});
	renderer.outputColorSpace = THREE.SRGBColorSpace;
	if (typeof options.background === "number") renderer.setClearColor(options.background, 1);
	else renderer.setClearColor(0, 0);
	const scene = new THREE.Scene();
	const orbitGroup = new THREE.Group();
	scene.add(orbitGroup);
	const textureCache = new TextureCache();
	let camera = new THREE.OrthographicCamera(-8.4, 8.4, 8.4, -8.4, .1, 1e3);
	camera.position.set(0, 0, 100);
	camera.lookAt(0, 0, 0);
	let currentDispose = null;
	let currentEntries = [];
	let zoom = 1;
	let baseFrustum = 8.4;
	let dragging = false;
	let lastX = 0;
	let lastY = 0;
	let disposed = false;
	let autoRotate = false;
	let rafId = null;
	let lastFrameTs = 0;
	const updateFrustum = () => {
		const w = Math.max(1, container.clientWidth || initialSize);
		const h = Math.max(1, container.clientHeight || initialSize);
		const aspect = w / h;
		const f = baseFrustum / zoom;
		camera.left = -f * aspect;
		camera.right = f * aspect;
		camera.top = f;
		camera.bottom = -f;
		camera.updateProjectionMatrix();
		renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
		renderer.setSize(w, h, false);
	};
	const renderFrame = () => {
		if (disposed) return;
		if (currentEntries.length > 0) applyMinecraftShading(currentEntries, scene);
		renderer.render(scene, camera);
	};
	const stopAutoRotateLoop = () => {
		if (rafId !== null) {
			cancelAnimationFrame(rafId);
			rafId = null;
		}
		lastFrameTs = 0;
	};
	const tickAutoRotate = (ts) => {
		if (disposed || !autoRotate) {
			stopAutoRotateLoop();
			return;
		}
		if (lastFrameTs > 0 && !dragging) {
			const dt = Math.min(.1, Math.max(0, (ts - lastFrameTs) / 1e3));
			orbitGroup.rotation.y += dt * .75;
			renderFrame();
		}
		lastFrameTs = ts;
		rafId = requestAnimationFrame(tickAutoRotate);
	};
	const onPointerDown = (e) => {
		dragging = true;
		lastX = e.clientX;
		lastY = e.clientY;
		canvas.style.cursor = "grabbing";
		canvas.setPointerCapture(e.pointerId);
	};
	const onPointerMove = (e) => {
		if (!dragging) return;
		const dx = e.clientX - lastX;
		const dy = e.clientY - lastY;
		lastX = e.clientX;
		lastY = e.clientY;
		orbitGroup.rotation.y += dx * .012;
		orbitGroup.rotation.x = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, orbitGroup.rotation.x + dy * .012));
		renderFrame();
	};
	const onPointerUp = (e) => {
		if (!dragging) return;
		dragging = false;
		canvas.style.cursor = "grab";
		if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
	};
	const onWheel = (e) => {
		e.preventDefault();
		const factor = e.deltaY > 0 ? .9 : 1.1;
		zoom = Math.max(.4, Math.min(3, zoom * factor));
		updateFrustum();
		renderFrame();
	};
	canvas.addEventListener("pointerdown", onPointerDown);
	canvas.addEventListener("pointermove", onPointerMove);
	canvas.addEventListener("pointerup", onPointerUp);
	canvas.addEventListener("pointercancel", onPointerUp);
	canvas.addEventListener("wheel", onWheel, { passive: false });
	const resizeObserver = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => {
		updateFrustum();
		renderFrame();
	}) : null;
	resizeObserver?.observe(container);
	updateFrustum();
	return {
		async setModel(model) {
			if (disposed) return;
			currentDispose?.();
			orbitGroup.clear();
			orbitGroup.rotation.set(0, 0, 0);
			zoom = 1;
			if (model.type === "entity3d") {
				const built = await buildEntityGroup(model, textureCache);
				if (disposed) {
					built.dispose();
					return;
				}
				orbitGroup.add(built.root);
				currentEntries = built.shadeEntries;
				currentDispose = built.dispose;
				baseFrustum = Math.max(built.boundingSize.x, built.boundingSize.y, 8) * .5 * 1.14;
				camera.position.set(0, 0, Math.max(200, built.boundingSize.z * 3 + 50));
			} else {
				const built = await buildBlockGroup(model, textureCache);
				if (disposed) {
					built.dispose();
					return;
				}
				orbitGroup.add(built.root);
				currentEntries = built.shadeEntries;
				currentDispose = built.dispose;
				baseFrustum = 8.4;
				camera.position.set(0, 0, 50);
			}
			updateFrustum();
			renderFrame();
		},
		setAutoRotate(enabled) {
			if (disposed) return;
			autoRotate = Boolean(enabled);
			if (autoRotate) {
				if (rafId === null) {
					lastFrameTs = 0;
					rafId = requestAnimationFrame(tickAutoRotate);
				}
			} else stopAutoRotateLoop();
		},
		snapshotPng(size = 256) {
			if (disposed) return "";
			const targetSize = Math.max(16, Math.min(2048, Math.round(size)));
			const f = baseFrustum / zoom;
			try {
				camera.left = -f;
				camera.right = f;
				camera.top = f;
				camera.bottom = -f;
				camera.updateProjectionMatrix();
				renderer.setPixelRatio(1);
				renderer.setSize(targetSize, targetSize, false);
				if (typeof options.background !== "number") renderer.setClearColor(0, 0);
				renderer.clear();
				renderFrame();
				return canvas.toDataURL("image/png");
			} finally {
				updateFrustum();
				renderFrame();
			}
		},
		resetView() {
			orbitGroup.rotation.set(0, 0, 0);
			zoom = 1;
			updateFrustum();
			renderFrame();
		},
		dispose() {
			if (disposed) return;
			disposed = true;
			autoRotate = false;
			stopAutoRotateLoop();
			resizeObserver?.disconnect();
			canvas.removeEventListener("pointerdown", onPointerDown);
			canvas.removeEventListener("pointermove", onPointerMove);
			canvas.removeEventListener("pointerup", onPointerUp);
			canvas.removeEventListener("pointercancel", onPointerUp);
			canvas.removeEventListener("wheel", onWheel);
			currentDispose?.();
			textureCache.dispose();
			renderer.dispose();
			canvas.remove();
		}
	};
}
export { FACE_NORMALS, TextureCache, applyMinecraftShading, buildBlockGroup, buildBlockPartsIntoGroup, buildEntityGroup, createFaceGeometry, createOffscreenRenderer, createStandardCubeModel, defaultBlockFaceUv, getBoxFaceCorners, loadTextureSource, mountInteractiveViewer, normalizeDisplayGui, renderSceneToPngs };
