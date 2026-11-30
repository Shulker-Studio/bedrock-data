import { useEffect, useRef, useState } from "react";
import type { SiteSettingsState } from "../components/ClassicShell";
import {
  type CdnSourceKey,
  type DataPaths,
  type MetaLike,
  fetchJsonOptional,
  fetchJsonStrict,
  loadWithFallback,
  resolveDataPaths,
  resolveUiBaseUrl,
} from "../lib/cdn";

export interface BedrockLoadContext {
  base: string;
  source: CdnSourceKey;
  meta: MetaLike | null;
  paths: DataPaths;
}

export interface UseBedrockDataOptions<T> {
  settings: SiteSettingsState;
  updateSettings: (patch: Partial<SiteSettingsState>) => void;
  /** 允许旧版/无 `meta.json` 源按默认布局回退。 */
  allowMissingMeta?: boolean;
  /** 当源站配置变化外，还需触发重新拉取的额外依赖（如 `settings.locale`）。 */
  deps?: ReadonlyArray<unknown>;
  load: (ctx: BedrockLoadContext) => Promise<T | null>;
  getVersionText?: (result: T, ctx: BedrockLoadContext) => string;
  errorVersionText?: string;
  onSuccess?: (result: T, ctx: BedrockLoadContext & { uiBase: string }) => void;
  onError?: (err: unknown) => void;
}

export interface UseBedrockDataState<T> {
  data: T | null;
  loading: boolean;
  error: string;
}

/**
 * 统一封装全站 CDN 多源回退加载、`meta.json` 路径清单解析与 `SiteSettingsState` 同步。
 */
export function useBedrockData<T>(options: UseBedrockDataOptions<T>): UseBedrockDataState<T> {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const optsRef = useRef(options);
  optsRef.current = options;

  const extraDeps = options.deps ?? [];

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");

    const { settings, updateSettings, allowMissingMeta } = optsRef.current;

    loadWithFallback<{ result: T; meta: MetaLike | null; paths: DataPaths }>({
      repo: settings.repo,
      ref: settings.ref,
      source: settings.source,
      customBase: settings.customBase,
      loader: async (base, source) => {
        const meta = allowMissingMeta
          ? await fetchJsonOptional<MetaLike>(`${base}/meta.json`)
          : await fetchJsonStrict<MetaLike>(`${base}/meta.json`);
        const paths = resolveDataPaths(meta);
        const result = await optsRef.current.load({ base, source, meta, paths });
        if (result === null || result === undefined) return null;
        return { result, meta, paths };
      },
    })
      .then(({ base, source, result: wrapped }) => {
        if (cancelled) return;
        const { result, meta, paths } = wrapped;
        const uiBase = resolveUiBaseUrl(settings.repo, source, settings.customBase);
        const versionText = optsRef.current.getVersionText
          ? optsRef.current.getVersionText(result, { base, source, meta, paths })
          : meta?.bedrockVersion && meta.bedrockVersion !== "local"
            ? `Bedrock ${meta.bedrockVersion}`
            : settings.ref;

        setData(result);
        updateSettings({
          dataBase: base,
          uiBase,
          source,
          versionText,
          dataPaths: paths,
        });
        optsRef.current.onSuccess?.(result, { base, source, meta, paths, uiBase });
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : String(err);
        setError(msg);
        if (optsRef.current.errorVersionText !== undefined) {
          updateSettings({ versionText: optsRef.current.errorVersionText });
        }
        optsRef.current.onError?.(err);
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [options.settings.repo, options.settings.ref, options.settings.source, options.settings.customBase, ...extraDeps]);

  return { data, loading, error };
}
