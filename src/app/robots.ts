import type { MetadataRoute } from 'next';
import { headers } from 'next/headers';

/**
 * robots.txt（约定路由，见 Next.js MetadataRoute.Robots）。
 *
 * 域名区分设计——同一份代码要同时服务两个域：
 * - ojdev.lezi.chat 是开发域，与生产站共用同一份 Hydro 数据：
 *   整站 Disallow，禁止搜索引擎收录，避免与生产站重复内容；
 *   也不写 sitemap（免得爬虫顺着去抓开发域的题目页）。
 * - oj.lezi.chat（生产域）：允许收录公开内容，只屏蔽登录后 /
 *   管理类路径；sitemap 指到同域的 /sitemap.xml。
 *
 * Host 取自当前请求头。取不到 Host 时按生产规则兜底（宁可放行
 * 公开内容，也不因 Host 缺失把生产站误判成开发域而整站屏蔽）。
 *
 * 注意：本文件按请求动态生成，不能走静态缓存——robots 内容随 Host
 * 变化，静态缓存会把一个域的规则串到另一个域。`headers()` 本身是
 * 请求时 API（Request-time API），用上它路由就自动按请求渲染，
 * 不需要、也不能再写旧的 `dynamic = 'force-dynamic'`（本项目开了
 * `cacheComponents`，构建会直接报错）。生成本身是纯字符串拼接，
 * 不拉 Hydro，没有性能问题。
 */

/** 开发域名：整站禁止收录。 */
const DEV_HOST = 'ojdev.lezi.chat';

/** 取不到 Host 时的兜底生产域名。 */
const PROD_HOST = 'oj.lezi.chat';

/** 生产域不让爬虫进的路径（登录后 / 管理类 / 接口）。 */
const PROD_DISALLOW = [
  '/login',
  '/register',
  '/logout',
  '/lostpass',
  '/home/',
  '/manage/',
  '/domain/',
  '/record',
  '/user/delete',
  '/api/',
];

async function getRequestHost(): Promise<string> {
  const host = (await headers()).get('host') ?? '';
  return host.split(':')[0].trim().toLowerCase();
}

export default async function robots(): Promise<MetadataRoute.Robots> {
  const host = await getRequestHost();

  // 开发域：整站 Disallow，不写 sitemap。
  if (host === DEV_HOST) {
    return {
      rules: [{ userAgent: '*', disallow: '/' }],
    };
  }

  // 生产域（Host 取不到时也走这里）：公开内容可收录，屏蔽登录后/管理类路径。
  const base = `https://${host || PROD_HOST}`;
  return {
    rules: [{ userAgent: '*', allow: '/', disallow: PROD_DISALLOW }],
    sitemap: `${base}/sitemap.xml`,
  };
}
