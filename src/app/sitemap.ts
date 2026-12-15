import type { MetadataRoute } from 'next';
import { headers } from 'next/headers';
import { unstable_cache } from 'next/cache';
import { getProblemList, type ProblemDoc } from '@/lib/hydro';

/**
 * sitemap.xml（约定路由，见 Next.js MetadataRoute.Sitemap）。
 *
 * 内容全部取自真实数据，不造假：
 * - 静态页：本前端真实存在的公开路由（首页、题目列表、排名、
 *   讨论区、比赛、作业、训练、Wiki）。讨论区在本前端是 /discussion
 *  （/discuss 由 next.config.ts 永久重定向到 /discussion，
 *   sitemap 只写规范地址）。比赛/作业/训练/讨论目前站内是空的，
 *   只列列表页本身，空列表里不编条目。
 * - 题目页：站内全部题目（/p/<pid>），经 Hydro 题目列表匿名拉取、
 *   翻页取全量。匿名拉取天然排除了隐藏题目（Hydro 对无权限用户
 *   不返回 hidden 题目）。不含 /record、/home、/manage 这类登录后页面。
 * - lastmod：Hydro 题目列表的投影（PROJECTION_LIST）里没有
 *   updateAt 字段，实测回包也没有，故题目条目省略 lastmod，
 *   不编时间；静态页同样没有真实的更新时间来源，一并省略。
 *
 * 缓存设计：题目数据用 unstable_cache 缓 1 小时（revalidate 3600），
 * 别每次请求都全量拉 Hydro；但**只缓存数据，不缓存拼好的 XML**——
 * 绝对地址要按请求 Host 拼（ojdev 与生产各指各的域），整页缓存
 * 会把一个域的地址串到另一个域。所以本文件按请求动态生成，
 * `headers()` 是请求时 API，用上它路由就自动按请求渲染，不需要、
 * 也不能再写旧的 `dynamic = 'force-dynamic'`（本项目开了
 * `cacheComponents`，构建会直接报错）；每次只做一次读缓存 +
 * 字符串拼接。
 */

/** 取不到 Host 时的兜底生产域名。 */
const PROD_HOST = 'oj.lezi.chat';

/** 站内真实存在的公开静态路由。 */
const STATIC_PATHS: { path: string; priority: number; changeFrequency: 'daily' | 'weekly' }[] = [
  { path: '/', priority: 1.0, changeFrequency: 'daily' },
  { path: '/p', priority: 0.9, changeFrequency: 'daily' },
  { path: '/ranking', priority: 0.7, changeFrequency: 'weekly' },
  { path: '/discussion', priority: 0.7, changeFrequency: 'weekly' },
  { path: '/contest', priority: 0.7, changeFrequency: 'weekly' },
  { path: '/homework', priority: 0.7, changeFrequency: 'weekly' },
  { path: '/training', priority: 0.7, changeFrequency: 'weekly' },
  { path: '/wiki', priority: 0.7, changeFrequency: 'weekly' },
];

/**
 * 全量题目列表（匿名拉取，每页 100 道，翻页取完）。
 * 只缓存这一份数据，1 小时过期；调用方按请求 Host 再拼 URL。
 */
const getAllProblems = unstable_cache(
  async (): Promise<ProblemDoc[]> => {
    const first = await getProblemList({ page: 1 });
    const totalPages = first.ppcount && first.ppcount > 1 ? first.ppcount : 1;
    const all = [...first.pdocs];
    for (let page = 2; page <= totalPages; page++) {
      const res = await getProblemList({ page });
      all.push(...res.pdocs);
    }
    return all;
  },
  ['sitemap-problems'],
  { revalidate: 3600 },
);

async function getRequestHost(): Promise<string> {
  const host = (await headers()).get('host') ?? '';
  return host.split(':')[0].trim().toLowerCase() || PROD_HOST;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = `https://${await getRequestHost()}`;

  // Hydro 不可达时只出静态页，别让 sitemap 整个 500。
  let problems: ProblemDoc[] = [];
  try {
    problems = await getAllProblems();
  } catch {
    problems = [];
  }

  const entries: MetadataRoute.Sitemap = STATIC_PATHS.map(({ path, priority, changeFrequency }) => ({
    url: `${base}${path}`,
    changeFrequency,
    priority,
  }));

  // 题目去重（防 Hydro 列表翻页重叠），按 pid 拼真实 URL。
  const seen = new Set<string>();
  for (const pdoc of problems) {
    const pid = pdoc.pid?.trim();
    if (!pid || seen.has(pid)) continue;
    seen.add(pid);
    entries.push({
      url: `${base}/p/${encodeURIComponent(pid)}`,
      changeFrequency: 'weekly',
      priority: 0.6,
    });
  }

  return entries;
}
