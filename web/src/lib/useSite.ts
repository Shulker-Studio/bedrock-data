import { useCallback, useEffect, useRef, useState } from "react";
import {
  CDN_SOURCES,
  type CdnSourceKey,
  type IconSize,
  type LocaleKey,
  detectRepo,
  fetchRepoTags,
  getUrlParams,
} from "./cdn";
import type { SiteSettingsState } from "../components/ClassicShell";

export function useToast() {
  const [msg, setMsg] = useState("");
  const timerRef = useRef<number | null>(null);
  const showToast = useCallback((text: string) => {
    setMsg(text);
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setMsg(""), 1900);
  }, []);
  return { toastMsg: msg, showToast };
}

export function useSiteSettings() {
  const params = getUrlParams();
  const customBase = params.get("base") || "";
  const initSource = params.get("source") as CdnSourceKey | null;
  const initLocale = params.get("locale") as LocaleKey | null;
  const initSize = params.get("size") as IconSize | null;

  const [settings, setSettings] = useState<SiteSettingsState>({
    repo: detectRepo(params),
    ref: params.get("ref") || "data",
    source: initSource && CDN_SOURCES[initSource] ? initSource : "jsdmirror",
    locale: initLocale && ["zh_CN", "zh_TW", "en_US"].includes(initLocale) ? initLocale : "zh_CN",
    size: initSize && ["48", "64", "128", "256"].includes(initSize) ? initSize : "128",
    customBase,
    dataBase: "",
    uiBase: "",
    versionText: "加载中...",
    tags: ["data"],
    dataPaths: null,
    resolvedDataSha: "",
    refreshNonce: 0,
  });

  useEffect(() => {
    fetchRepoTags(settings.repo, settings.ref).then((tags) => {
      setSettings((prev) => ({ ...prev, tags }));
    });
  }, [settings.repo, settings.ref]);

  const updateSettings = useCallback(
    (patch: Partial<SiteSettingsState>) => {
      setSettings((prev) => {
        const next = { ...prev, ...patch };
        if (
          "ref" in patch ||
          "source" in patch ||
          "locale" in patch ||
          "size" in patch ||
          "customBase" in patch
        ) {
          try {
            const u = new URL(location.href);
            if (next.customBase) u.searchParams.set("base", next.customBase);
            else u.searchParams.delete("base");
            if (next.ref && next.ref !== "data") u.searchParams.set("ref", next.ref);
            else u.searchParams.delete("ref");
            if (next.source && next.source !== "jsdmirror") u.searchParams.set("source", next.source);
            else u.searchParams.delete("source");
            if (next.locale && next.locale !== "zh_CN") u.searchParams.set("locale", next.locale);
            else u.searchParams.delete("locale");
            if (next.size && next.size !== "128") u.searchParams.set("size", next.size);
            else u.searchParams.delete("size");
            history.replaceState(null, "", u.pathname + u.search + u.hash);
          } catch {
            // ignore URL update failures
          }
        }
        return next;
      });
    },
    []
  );

  return { settings, updateSettings };
}
