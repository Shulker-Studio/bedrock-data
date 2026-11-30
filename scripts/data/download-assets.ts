import * as fs from "node:fs";
import * as path from "node:path";
import { execFileSync } from "node:child_process";

export interface PreparedAssetDirs {
    bedrockResourcePackDir: string;
    bedrockMetaDir: string;
    bedrockRecipesDir: string;
    javaAssetsDir: string;
    bedrockVersion: string;
    javaVersion: string;
}

export interface DownloadAssetsOptions {
    cacheDir: string;
    forceRefresh?: boolean;
}

const BEDROCK_SAMPLES_ZIP_URL = "https://github.com/Mojang/bedrock-samples/archive/refs/heads/main.zip";
const BEDROCK_VERSION_URL = "https://raw.githubusercontent.com/Mojang/bedrock-samples/main/version.json";
const MOJANG_MANIFEST_URL = "https://piston-meta.mojang.com/mc/game/version_manifest_v2.json";

async function fetchJson<T>(url: string): Promise<T> {
    const res = await fetch(url, {
        headers: { "user-agent": "bedrock-data/2.0" },
    });
    if (!res.ok) {
        throw new Error(`HTTP ${res.status} fetching ${url}`);
    }
    return (await res.json()) as T;
}

async function downloadFile(url: string, destPath: string): Promise<void> {
    fs.mkdirSync(path.dirname(destPath), { recursive: true });
    const res = await fetch(url, {
        headers: { "user-agent": "bedrock-data/2.0" },
    });
    if (!res.ok || !res.body) {
        throw new Error(`HTTP ${res.status} downloading ${url}`);
    }
    const buf = Buffer.from(await res.arrayBuffer());
    fs.writeFileSync(destPath, buf);
}

function extractZipFiltered(zipPath: string, outDir: string, prefixes: string[]): void {
    fs.mkdirSync(outDir, { recursive: true });
    if (process.platform === "win32") {
        const conds = prefixes.map((p) => `$e.FullName -like '${p}*'`).join(" -or ");
        const script = [
            "Add-Type -AssemblyName System.IO.Compression.FileSystem",
            `$z = [System.IO.Compression.ZipFile]::OpenRead('${zipPath.replace(/'/g, "''")}')`,
            "foreach ($e in $z.Entries) {",
            `  if ($e.Name -and (${conds})) {`,
            `    $dest = Join-Path '${outDir.replace(/'/g, "''")}' $e.FullName`,
            "    $dir = Split-Path -Parent $dest",
            "    if (!(Test-Path $dir)) { New-Item -ItemType Directory -Force -Path $dir | Out-Null }",
            "    [System.IO.Compression.ZipFileExtensions]::ExtractToFile($e, $dest, $true)",
            "  }",
            "}",
            "$z.Dispose()",
        ].join("; ");
        execFileSync("powershell", ["-NoProfile", "-Command", script], { stdio: "inherit" });
    } else {
        const patterns = prefixes.map((p) => `${p}*`);
        try {
            execFileSync("unzip", ["-oq", zipPath, ...patterns, "-d", outDir], { stdio: "inherit" });
        } catch (err: unknown) {
            // Info-ZIP exit code 11 means one or more optional patterns matched nothing,
            // while all matched entries were still extracted normally.
            if ((err as { status?: number })?.status !== 11) {
                throw err;
            }
        }
    }
}

/**
 * Ensures Mojang's official `bedrock-samples` and Java Edition `client.jar` (3D block geometry only)
 * are downloaded, extracted, and cached locally.
 */
export async function ensureOfficialAssets(opts: DownloadAssetsOptions): Promise<PreparedAssetDirs> {
    const cacheDir = path.resolve(opts.cacheDir);
    fs.mkdirSync(cacheDir, { recursive: true });

    // 1. Check latest Bedrock samples version
    let latestBedrockVersion = "unknown";
    try {
        const vJson = await fetchJson<{ latest?: { version?: string } }>(BEDROCK_VERSION_URL);
        latestBedrockVersion = vJson.latest?.version ?? "unknown";
    } catch (err) {
        console.warn("Could not query bedrock-samples version.json:", err);
    }

    const bedrockRoot = path.join(cacheDir, "bedrock-samples-main");
    const bedrockRpDir = path.join(bedrockRoot, "resource_pack");
    const bedrockMetaDir = path.join(bedrockRoot, "metadata", "vanilladata_modules");
    const bedrockRecipesDir = path.join(bedrockRoot, "behavior_pack", "recipes");
    const bedrockMarker = path.join(cacheDir, "bedrock-version.txt");

    const cachedBedrockVersion = fs.existsSync(bedrockMarker)
        ? fs.readFileSync(bedrockMarker, "utf8").trim()
        : "";

    const needsBedrock =
        opts.forceRefresh ||
        !fs.existsSync(path.join(bedrockRpDir, "blocks.json")) ||
        !fs.existsSync(path.join(bedrockMetaDir, "mojang-blocks.json")) ||
        !fs.existsSync(bedrockRecipesDir) ||
        (latestBedrockVersion !== "unknown" && cachedBedrockVersion !== latestBedrockVersion);

    if (needsBedrock) {
        console.log(`Downloading Mojang/bedrock-samples (${latestBedrockVersion})...`);
        const zipPath = path.join(cacheDir, "bedrock-samples.zip");
        await downloadFile(BEDROCK_SAMPLES_ZIP_URL, zipPath);
        console.log("Extracting bedrock-samples resource_pack, behavior_pack/recipes & vanilladata_modules...");
        extractZipFiltered(zipPath, cacheDir, [
            "bedrock-samples-main/version.json",
            "bedrock-samples-main/metadata/vanilladata_modules/",
            "bedrock-samples-main/behavior_pack/recipes/",
            "bedrock-samples-main/resource_pack/blocks.json",
            "bedrock-samples-main/resource_pack/textures/",
            "bedrock-samples-main/resource_pack/texts/",
            "bedrock-samples-main/resource_pack/entity/",
            "bedrock-samples-main/resource_pack/models/",
        ]);
        const localVJson = path.join(bedrockRoot, "version.json");
        if (fs.existsSync(localVJson)) {
            const parsed = JSON.parse(fs.readFileSync(localVJson, "utf8")) as { latest?: { version?: string } };
            latestBedrockVersion = parsed.latest?.version ?? latestBedrockVersion;
        }
        fs.writeFileSync(bedrockMarker, latestBedrockVersion, "utf8");
    } else {
        latestBedrockVersion = cachedBedrockVersion || latestBedrockVersion;
        console.log(`Using cached bedrock-samples (${latestBedrockVersion})`);
    }

    // 2. Check latest Java Edition release for 3D block geometry (`blockstates`, `models`, `items`)
    const manifest = await fetchJson<{
        latest: { release: string };
        versions: Array<{ id: string; url: string }>;
    }>(MOJANG_MANIFEST_URL);
    const latestJavaVersion = manifest.latest.release;

    const javaExtractRoot = path.join(cacheDir, "java-assets");
    const javaAssetsDir = path.join(javaExtractRoot, "assets", "minecraft");
    const javaMarker = path.join(cacheDir, "java-version.txt");
    const cachedJavaVersion = fs.existsSync(javaMarker) ? fs.readFileSync(javaMarker, "utf8").trim() : "";

    const needsJava =
        opts.forceRefresh ||
        !fs.existsSync(path.join(javaAssetsDir, "models", "block")) ||
        !fs.existsSync(path.join(javaAssetsDir, "blockstates")) ||
        !fs.existsSync(path.join(javaAssetsDir, "textures", "entity", "banner")) ||
        cachedJavaVersion !== latestJavaVersion;

    if (needsJava) {
        const versionEntry = manifest.versions.find((v) => v.id === latestJavaVersion);
        if (!versionEntry) {
            throw new Error(`Java release ${latestJavaVersion} not found in Mojang manifest`);
        }
        const versionMeta = await fetchJson<{ downloads: { client: { url: string } } }>(versionEntry.url);
        const jarPath = path.join(cacheDir, `java-${latestJavaVersion}-client.jar`);
        console.log(`Downloading Java ${latestJavaVersion} client.jar (for 3D block geometry & banner masks)...`);
        await downloadFile(versionMeta.downloads.client.url, jarPath);
        console.log("Extracting Java blockstates, models, items, and banner masks...");
        extractZipFiltered(jarPath, javaExtractRoot, [
            "assets/minecraft/blockstates/",
            "assets/minecraft/models/",
            "assets/minecraft/items/",
            "assets/minecraft/textures/entity/banner/",
        ]);
        fs.writeFileSync(javaMarker, latestJavaVersion, "utf8");
    } else {
        console.log(`Using cached Java ${latestJavaVersion} block geometry`);
    }

    return {
        bedrockResourcePackDir: bedrockRpDir,
        bedrockMetaDir,
        bedrockRecipesDir,
        javaAssetsDir,
        bedrockVersion: latestBedrockVersion,
        javaVersion: latestJavaVersion,
    };
}
