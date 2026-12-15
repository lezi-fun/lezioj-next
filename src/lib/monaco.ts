/**
 * Monaco 自托管（`@monaco-editor/react` 默认从 jsdelivr CDN 拉编辑器）。
 *
 * 背景（2026-12-01 实测）：`@monaco-editor/loader` 默认 `paths.vs` 是
 * `https://cdn.jsdelivr.net/npm/monaco-editor@0.55.1/min/vs`，编辑器的
 * `loader.js` / `editor.main.js` / `editor.main.css` / 语言包 / worker
 * 全在运行时从该 CDN 动态注入；`/_next/static/*` 本身已是
 * `public, max-age=31536000, immutable`（Caddy 原样透传），瓶颈不在
 * Caddy，而是编辑器根本不走本站。jsdelivr 从国内访问慢且多一次
 * DNS+TLS，体感就是“每次打开编辑器都要重新拉”。
 *
 * 修法：构建时把 `node_modules/monaco-editor/min/vs` 拷进
 * `public/monaco/<版本>/vs`（见 `scripts/copy-monaco-vs.mjs`，`prebuild` /
 * `predev` 自动跑，不进 git），编辑器改走同源 `/monaco/<版本>/vs`，
 * `next.config.ts` 给该路径加长期 immutable 缓存。路径带版本号，
 * 升级 monaco-editor 后 URL 变化、旧缓存自然失效。
 *
 * 升级 monaco-editor 时同步改这里的版本号；`copy-monaco-vs.mjs` 会在
 * 两边不一致时直接报错，不会静默用错版本。
 */
export const MONACO_VERSION = '0.58.0';

export const MONACO_VS_PATH = `/monaco/${MONACO_VERSION}/vs`;
