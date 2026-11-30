import React, { useEffect, useState } from "react";
import {
  CDN_SOURCES,
  type CdnSourceKey,
  type IconSize,
  type LocaleKey,
  type DataPaths,
  buildGithubIssueUrl,
  buildPreservedQuery,
  clearDataBranchShaCache,
  iconDirFor,
} from "../lib/cdn";

const FEEDBACK_KINDS = [
  { id: "icon", label: "图标渲染有误", labelTag: "bug", prefix: "[图标问题]" },
  { id: "i18n", label: "翻译有误 / 缺失", labelTag: "bug", prefix: "[翻译问题]" },
  { id: "data", label: "ID / 配方 / 数据有误", labelTag: "bug", prefix: "[数据问题]" },
  { id: "feat", label: "功能建议 / 体验优化", labelTag: "enhancement", prefix: "[功能建议]" },
] as const;

function GithubIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" style={{ flexShrink: 0 }}>
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0 0 16 8c0-4.42-3.58-8-8-8Z" />
    </svg>
  );
}

export type TopPillar = "catalog" | "studio" | "dev";

export interface SiteSettingsState {
  repo: string;
  ref: string;
  source: CdnSourceKey;
  locale: LocaleKey;
  size: IconSize;
  customBase: string;
  dataBase: string;
  uiBase: string;
  versionText: string;
  tags: string[];
  /** 当前数据分支的路径真相源（由 `meta.json` 归一而来，未加载完成时为空） */
  dataPaths: DataPaths | null;
  /** `ref === "data"` 时自动解析出的 7 位短提交 hash（仅用于界面加载与状态展示） */
  resolvedDataSha: string;
  /** 手动刷新最新提交计数器 */
  refreshNonce: number;
}

interface ClassicShellProps {
  activePillar: TopPillar;
  settings: SiteSettingsState;
  onChangeSettings: (
    patch: Partial<Pick<SiteSettingsState, "ref" | "source" | "locale" | "size" | "customBase" | "refreshNonce">>
  ) => void;
  toastMsg: string;
  children: React.ReactNode;
}

export function ClassicShell({
  activePillar,
  settings,
  onChangeSettings,
  toastMsg,
  children,
}: ClassicShellProps) {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [customBaseDraft, setCustomBaseDraft] = useState(settings.customBase || "");
  const [customRefDraft, setCustomRefDraft] = useState("");
  const [fbKind, setFbKind] = useState<(typeof FEEDBACK_KINDS)[number]["id"]>("icon");
  const [fbTarget, setFbTarget] = useState("");
  const [fbDetail, setFbDetail] = useState("");

  useEffect(() => {
    setCustomBaseDraft(settings.customBase || "");
  }, [settings.customBase]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSettingsOpen(false);
        setFeedbackOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const repoUrl = `https://github.com/${settings.repo}`;
  const issuesUrl = `${repoUrl}/issues`;
  const activeFb = FEEDBACK_KINDS.find((k) => k.id === fbKind) || FEEDBACK_KINDS[0];
  const feedbackIssueUrl = buildGithubIssueUrl(settings.repo, {
    title: `${activeFb.prefix} ${fbTarget.trim() || "问题反馈"}`,
    labels: [activeFb.labelTag],
    body: [
      `### 问题类型`,
      `${activeFb.label}`,
      ``,
      `### 相关条目 / ID`,
      `${fbTarget.trim() || "（请补充物品 / 方块 / 实体 / 药水 ID 或页面模块）"}`,
      ``,
      `### 问题描述与期望修正`,
      `${fbDetail.trim() || "（请描述看到的问题，以及正确的图片效果或中文翻译）"}`,
      ``,
      `---`,
      `- 数据版本：\`${settings.versionText}\`（ref: \`${settings.ref}\`）`,
      `- 当前语言：\`${settings.locale}\``,
      `- 来源页面：${typeof location !== "undefined" ? location.pathname + location.search : ""}`,
    ].join("\n"),
  });

  const qs = buildPreservedQuery({
    ref: settings.ref === "data" ? null : settings.ref,
    source: settings.source === "jsdmirror" ? null : settings.source,
    locale: settings.locale === "zh_CN" ? null : settings.locale,
    size: settings.size === "128" ? null : settings.size,
  });

  const logoSrc = settings.dataBase
    ? `${settings.dataBase.replace(/\/+$/, "")}/${iconDirFor(settings.dataPaths, "64")}/grass_block.png`
    : "";

  return (
    <>
      <header className="mc-topbar">
        <div className="mc-topbar-inner">
          <a className="mc-brand" href={`./index.html${qs}`}>
            {logoSrc && <img className="mc-brand-icon" src={logoSrc} alt="Bedrock Data" />}
            <span className="mc-brand-title">Bedrock Data</span>
            <span className="mc-ver-badge">{settings.versionText}</span>
          </a>

          <nav className="mc-nav" aria-label="主导航">
            <a className={`mc-btn ${activePillar === "catalog" ? "active" : "dark"}`} href={`./index.html${qs}`}>
              数据图鉴
            </a>
            <a className={`mc-btn ${activePillar === "studio" ? "active" : "dark"}`} href={`./trims.html${qs}`}>
              工坊
            </a>
            <a className={`mc-btn ${activePillar === "dev" ? "active" : "dark"}`} href={`./dev.html${qs}`}>
              开发者
            </a>
          </nav>

          <div className="mc-topbar-actions">
            <button
              type="button"
              className="mc-btn dark"
              onClick={() => setFeedbackOpen(true)}
              title="反馈图标、翻译或数据问题"
            >
              反馈
            </button>
            <a
              className="mc-btn dark"
              href={repoUrl}
              target="_blank"
              rel="noopener noreferrer"
              title={`GitHub 仓库：${settings.repo}`}
              aria-label={`GitHub 仓库：${settings.repo}`}
            >
              <GithubIcon />
              <span>GitHub</span>
            </a>
            <button
              type="button"
              className="mc-btn dark"
              onClick={() => setSettingsOpen(true)}
              title="切换版本 Tag / CDN 线路 / 语言"
            >
              ⚙ 设置
            </button>
          </div>
        </div>
      </header>

      <main className="mc-page">{children}</main>

      {settingsOpen && (
        <div className="mc-modal-backdrop" onClick={(e) => e.target === e.currentTarget && setSettingsOpen(false)}>
          <div className="mc-modal">
            <div className="mc-modal-head">
              <span>⚙ 数据源与显示设置</span>
              <button type="button" className="mc-btn sm" onClick={() => setSettingsOpen(false)}>
                ×
              </button>
            </div>
            <div className="mc-modal-body">
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <label style={{ display: "flex", flexDirection: "column", gap: 5, fontSize: 12, fontWeight: 700 }}>
                  材质 / 数据版本（data / Tag）
                  <select
                    className="mc-select"
                    value={settings.ref}
                    onChange={(e) => onChangeSettings({ ref: e.target.value, customBase: "" })}
                  >
                    {settings.tags.map((t) => (
                      <option key={t} value={t}>
                        {t === "data"
                          ? `最新 (data · ${settings.versionText}${settings.resolvedDataSha ? ` @ ${settings.resolvedDataSha}` : ""})`
                          : `版本 Tag: ${t}`}
                      </option>
                    ))}
                  </select>
                </label>

                <label style={{ display: "flex", flexDirection: "column", gap: 5, fontSize: 12, fontWeight: 700 }}>
                  CDN 加速源
                  <select
                    className="mc-select"
                    value={settings.customBase ? "__custom__" : settings.source}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === "__custom__") return;
                      onChangeSettings({ source: val as CdnSourceKey, customBase: "" });
                    }}
                  >
                    {settings.customBase && (
                      <option value="__custom__">自定义 / 本地源 ({settings.customBase})</option>
                    )}
                    {(Object.keys(CDN_SOURCES) as CdnSourceKey[]).map((k) => (
                      <option key={k} value={k}>
                        {CDN_SOURCES[k].label}
                      </option>
                    ))}
                  </select>
                </label>

                <label style={{ display: "flex", flexDirection: "column", gap: 5, fontSize: 12, fontWeight: 700 }}>
                  语言
                  <select
                    className="mc-select"
                    value={settings.locale}
                    onChange={(e) => onChangeSettings({ locale: e.target.value as LocaleKey })}
                  >
                    <option value="zh_CN">简体中文 (zh_CN)</option>
                    <option value="zh_TW">繁體中文 (zh_TW)</option>
                    <option value="en_US">English (en_US)</option>
                  </select>
                </label>

                <label style={{ display: "flex", flexDirection: "column", gap: 5, fontSize: 12, fontWeight: 700 }}>
                  默认图标分辨率
                  <select
                    className="mc-select"
                    value={settings.size}
                    onChange={(e) => onChangeSettings({ size: e.target.value as IconSize })}
                  >
                    <option value="256">256px (icons/256/)</option>
                    <option value="128">128px (icons/128/)</option>
                    <option value="64">64px (icons/64/)</option>
                    <option value="48">48px (icons/48/)</option>
                  </select>
                </label>
              </div>

              <div className="mc-well" style={{ marginTop: 12, fontSize: 12, display: "flex", flexDirection: "column", gap: 8 }}>
                <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                  <span style={{ fontWeight: 700, whiteSpace: "nowrap" }}>指定版本 Tag：</span>
                  <input
                    type="text"
                    className="mc-input"
                    style={{ flex: 1, minWidth: 140, height: 28, fontSize: 12 }}
                    value={customRefDraft}
                    onChange={(e) => setCustomRefDraft(e.target.value)}
                    placeholder="如 v1.26.60、data 或提交短 hash"
                  />
                  <button
                    type="button"
                    className="mc-btn sm"
                    onClick={() => {
                      const trimmed = customRefDraft.trim();
                      if (!trimmed) return;
                      onChangeSettings({ ref: trimmed, customBase: "" });
                      setCustomRefDraft("");
                    }}
                  >
                    切换版本
                  </button>
                </div>

                <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                  <span style={{ fontWeight: 700, whiteSpace: "nowrap" }}>自定义镜像源：</span>
                  <input
                    type="text"
                    className="mc-input"
                    style={{ flex: 1, minWidth: 160, height: 28, fontSize: 12 }}
                    value={customBaseDraft}
                    onChange={(e) => setCustomBaseDraft(e.target.value)}
                    placeholder="留空则使用上方 CDN 加速源（如 /data 或自建地址）"
                  />
                  <button
                    type="button"
                    className="mc-btn sm"
                    onClick={() => onChangeSettings({ customBase: customBaseDraft.trim().replace(/\/+$/, "") })}
                  >
                    应用
                  </button>
                  {settings.customBase && (
                    <button
                      type="button"
                      className="mc-btn sm"
                      onClick={() => {
                        setCustomBaseDraft("");
                        onChangeSettings({ customBase: "" });
                      }}
                    >
                      切回在线 CDN
                    </button>
                  )}
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <span>
                    当前数据根地址：<code>{settings.dataBase || "..."}/</code>
                  </span>
                  {!settings.customBase && settings.ref === "data" && (
                    <button
                      type="button"
                      className="mc-btn sm"
                      title="清除短 hash 缓存并重新检查 data 分支最新提交"
                      onClick={() => {
                        clearDataBranchShaCache(settings.repo);
                        onChangeSettings({ refreshNonce: settings.refreshNonce + 1 });
                      }}
                    >
                      刷新最新提交
                    </button>
                  )}
                </div>
                <div>
                  需要下载 JSON / <code>sdk/ui.js</code> / 查看 CDN 接入代码？请前往「
                  <a href={`./dev.html${qs}#cdn`} style={{ color: "#1d4ed8", fontWeight: 700 }}>
                    开发者 → CDN 与文件下载
                  </a>
                  」。
                </div>
              </div>

              <div style={{ marginTop: 14, display: "flex", justifyContent: "flex-end" }}>
                <button type="button" className="mc-btn primary" onClick={() => setSettingsOpen(false)}>
                  完成
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {feedbackOpen && (
        <div className="mc-modal-backdrop" onClick={(e) => e.target === e.currentTarget && setFeedbackOpen(false)}>
          <div className="mc-modal">
            <div className="mc-modal-head">
              <span>问题反馈与数据纠错</span>
              <button type="button" className="mc-btn sm" onClick={() => setFeedbackOpen(false)}>
                ×
              </button>
            </div>
            <div className="mc-modal-body">
              <div style={{ fontSize: 12, color: "#333333", marginBottom: 10 }}>
                发现物品/方块图标有误、中文翻译不准、配方缺失或有功能建议？选择类型后将自动填充版本与上下文并跳转到 GitHub Issues：
              </div>

              <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 12 }}>
                {FEEDBACK_KINDS.map((k) => (
                  <button
                    key={k.id}
                    type="button"
                    className={`mc-btn sm${fbKind === k.id ? " active" : ""}`}
                    onClick={() => setFbKind(k.id)}
                  >
                    {k.label}
                  </button>
                ))}
              </div>

              <label style={{ display: "flex", flexDirection: "column", gap: 5, fontSize: 12, fontWeight: 700, marginBottom: 10 }}>
                相关条目 ID / 名称（选填）
                <input
                  type="text"
                  className="mc-input"
                  value={fbTarget}
                  onChange={(e) => setFbTarget(e.target.value)}
                  placeholder="例如：minecraft:black_dye / 黑色染料 / 3D 盔甲试衣间"
                />
              </label>

              <label style={{ display: "flex", flexDirection: "column", gap: 5, fontSize: 12, fontWeight: 700, marginBottom: 12 }}>
                问题描述 / 正确内容（选填）
                <textarea
                  className="mc-input"
                  rows={3}
                  style={{ height: "auto", padding: "8px 10px", resize: "vertical" }}
                  value={fbDetail}
                  onChange={(e) => setFbDetail(e.target.value)}
                  placeholder="简要说明哪张图或哪个翻译不对，以及你期望修改为什么..."
                />
              </label>

              <div className="mc-well" style={{ fontSize: 11, marginBottom: 12 }}>
                <div>
                  开源仓库：
                  <a href={repoUrl} target="_blank" rel="noopener noreferrer" style={{ color: "#1d4ed8", fontWeight: 700 }}>
                    {repoUrl}
                  </a>
                </div>
                <div style={{ marginTop: 4 }}>
                  小提示：在数据图鉴中打开任意物品 / 方块 / 药水的详情弹窗，也可点击底部的「反馈此条目」一键带入该条目的完整 ID 与贴图直链。
                </div>
              </div>

              <div style={{ display: "flex", flexWrap: "wrap", gap: 8, justifyContent: "flex-end" }}>
                <a className="mc-btn" href={issuesUrl} target="_blank" rel="noopener noreferrer">
                  查看已有 Issues
                </a>
                <a
                  className="mc-btn primary"
                  href={feedbackIssueUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setFeedbackOpen(false)}
                >
                  <GithubIcon />
                  <span>前往 GitHub 提交 Issue</span>
                </a>
              </div>
            </div>
          </div>
        </div>
      )}

      {toastMsg && <div className="mc-toast">{toastMsg}</div>}
    </>
  );
}
