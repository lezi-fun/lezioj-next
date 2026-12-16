import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // standalone 输出：OJ 机上用 `node .next/standalone/server.js` 跑，
  // PM2 托管时不需要整个 node_modules（见 README 部署一节）。
  output: "standalone",
  // Next 16.4 的 Cache Components 模型：新工程默认开启；迁移到
  // Next 17 时它会变成默认，届时这里可删。动态页（带 sid 会话的）
  // 仍按需用 `cache: 'no-store'`（见 src/lib/hydro.ts）。
  cacheComponents: true,
  partialPrefetching: true,
  // 自托管的 Monaco（public/monaco/<版本>/vs，构建时从 node_modules 拷入，
  // 见 scripts/copy-monaco-vs.mjs）：路径带版本号，内容不变，给长期
  // immutable 缓存；升级 monaco-editor 后 URL 变化、旧缓存自然失效。
  // 注意：`/_next/static/*` 已是 Next 内置的 immutable，不用另配。
  async headers() {
    return [
      {
        source: '/monaco/:path*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
      },
    ];
  },
  // 旧版 Hydro 讨论区路由是 /discuss*，本前端用 /discussion*：
  // 收藏/外链里的旧地址 308 永久重定向到新地址，保证旧链接不断。
  // 注意顺序：两段式先判 `:did/edit`，再判 `:type/:name`，
  // 否则 `/discuss/123/edit` 会被当成节点链接吃掉。
  async redirects() {
    return [
      // 只改页面入口。保留查询和锚点，API、下载与 OAuth 仍由 Hydro 处理。
      { source: '/d/system/:path*', destination: '/:path*', permanent: false },
      {
        source: '/d/:domainId/domain/:page(dashboard|edit|user|permission|role|group|join_applications)',
        destination: '/domain/:page?domainId=:domainId',
        permanent: false,
      },
      { source: '/d/:domainId/user/sudo', destination: '/user/sudo', permanent: false },
      { source: '/d/:domainId/login', destination: '/login', permanent: false },
      { source: '/home', destination: '/home/settings/preference', permanent: false },
      { source: '/home/settings', destination: '/home/settings/preference', permanent: false },
      { source: '/home/domain/create', destination: '/home/domain#create-domain', permanent: false },
      { source: '/problem', destination: '/p', permanent: false },
      { source: '/p/:pid/submit', destination: '/p/:pid?submit=1', permanent: false },
      { source: '/contest/:tid/management', destination: '/contest/:tid/manage', permanent: false },
      { source: '/homework/:tid/file', destination: '/homework/:tid/files', permanent: false },
      { source: '/training/:tid/file', destination: '/training/:tid/files', permanent: false },
      { source: '/discuss', destination: '/discussion', permanent: true },
      { source: '/discuss/:did', destination: '/discussion/:did', permanent: true },
      { source: '/discuss/:did/edit', destination: '/discussion/:did/edit', permanent: true },
      { source: '/discuss/:did/raw', destination: '/discussion/:did', permanent: true },
      { source: '/discuss/:type/:name', destination: '/discussion/node/:type/:name', permanent: true },
      {
        source: '/discuss/:type/:name/create',
        destination: '/discussion/node/:type/:name/create',
        permanent: true,
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
