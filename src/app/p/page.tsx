import { listPath } from '@/lib/navigation';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { getRequestContext, getSession } from '@/lib/auth';
import {
  HydroError,
  PRIV_USER_PROFILE,
  PERM_EDIT_PROBLEM,
  getProblemList,
  isHydroRedirect,
  hasDomainPerm,
  hasPriv,
} from '@/lib/hydro';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ProblemSearch } from '@/components/problem-search';
import { ProblemList } from '@/components/problem/problem-list';
import { Pagination } from '@/components/pagination';

// 带 sid 取数的动态页：Cache Components 下用 instant=false 允许阻塞式动态渲染。
export const instant = false;

export default async function ProblemListPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; q?: string; sort?: string }>;
}) {
  const sp = await searchParams;
  const page = Math.max(1, Number.parseInt(sp.page ?? '1', 10) || 1);
  const q = sp.q ?? '';
  const sort = sp.sort === 'recent' ? 'recent' : 'default';

  let data;
  try {
    data = await getProblemList({ page, q, sort }, await getRequestContext());
  } catch (error) {
    const message = error instanceof HydroError ? error.message : '题目列表加载失败，请稍后重试。';
    return (
      <div className="mx-auto max-w-6xl px-4 py-10">
        <Card>
          <CardHeader>
            <CardTitle>题目列表加载失败</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">{message}</p>
            <Button asChild variant="outline">
              <Link href="/">返回首页</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }
  if (isHydroRedirect(data)) redirect(data.url);

  // 权限分档（以服务端下发的数据为准，前端不硬编）：
  // - 状态列与编辑模式入口：原版 `partials/problem_list.html` /
  //   `problem_main.html` 要求 PRIV_USER_PROFILE；
  // - 批量隐藏 / 取消隐藏 / 下载 / 删除：原版要求 PERM_EDIT_PROBLEM；
  // - 复制：原版只要求登录（在 PRIV_USER_PROFILE 的侧栏区内，无额外权限）。
  // getSession 同请求内有 React cache 去重（顶栏也在用），不另发请求。
  const session = await getSession();
  const canSeeStatus = hasPriv(session, PRIV_USER_PROFILE);
  const canManage = hasDomainPerm(session, PERM_EDIT_PROBLEM);

  const query: Record<string, string> = {};
  if (q) query.q = q;
  if (sort !== 'default') query.sort = sort;
  const listHref = listPath('/p', query, page);

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">题库</h1>
          <p className="mt-1 text-sm text-muted-foreground">{q ? '搜索结果' : '全部题目'} · 共 {data.pcount} 道</p>
        </div>
        {/* 搜索语法与 Hydro 原版一致：q 由服务端解析，支持分类/标签/文本组合。
            输入即搜（ProblemSearch 客户端组件，防抖 300ms 后 router.replace
            更新 q 并回第 1 页），不是只过滤当前页。 */}
        <ProblemSearch q={q} sort={sort} />
      </div>

      {/* 桌面表与手机卡片（含 U28 状态列、U29 编辑模式与批量操作）见
          src/components/problem/problem-list.tsx。 */}
      <ProblemList
        key={listHref}
        listHref={listHref}
        pdocs={data.pdocs ?? []}
        psdict={data.psdict ?? {}}
        canSeeStatus={canSeeStatus}
        canManage={canManage}
      />

      <Pagination page={data.page ?? page} totalPages={data.ppcount} basePath="/p" query={query} className="mt-6" />
    </div>
  );
}
