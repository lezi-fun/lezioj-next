import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getRequestContext, getSession } from '@/lib/auth';
import {
  HydroError,
  getDiscussionList,
  hasDomainPerm,
  isHydroRedirect,
  type DiscussionListResponse,
} from '@/lib/hydro';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { LoadErrorCard } from '@/components/load-error';
import { PermissionDenied } from '@/components/manage/permission-denied';
import { DiscussionList, DiscussionNodesWidget } from '@/components/discussion/discussion-list';

// 带 sid 取数的动态页：Cache Components 下用 instant=false 允许阻塞式动态渲染。
export const instant = false;

export default async function DiscussionListPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; all?: string; q?: string }>;
}) {
  const sp = await searchParams;
  const page = Math.max(1, Number.parseInt(sp.page ?? '1', 10) || 1);
  const all = sp.all === '1';
  const q = sp.q ?? '';

  const session = await getSession();
  // `all`（含隐藏帖）须 PERM_MOD_BADGE（bit 2），原版 `DiscussionMainHandler.get` 同款判断。
  const canViewAll = hasDomainPerm(session, BigInt(4));

  let raw: unknown = null;
  let loadError: unknown = null;
  try {
    raw = await getDiscussionList({ page, all: all && canViewAll }, await getRequestContext());
  } catch (error) {
    loadError = error;
  }

  if (loadError) {
    if (loadError instanceof HydroError && (loadError.status === 401 || loadError.status === 403)) {
      return (
        <PermissionDenied
          title="讨论区"
          hydroPage="discussion_main（/discuss）"
          requirement="PERM_VIEW_DISCUSSION（bit 27）"
          note="Hydro 原版同样要求该权限才能浏览讨论区。"
          backHref="/"
          backLabel="返回首页"
        />
      );
    }
    const message = loadError instanceof HydroError ? loadError.message : '讨论列表加载失败，请稍后重试。';
    return <LoadErrorCard title="讨论区" message={message} backHref="/" backLabel="返回首页" />;
  }

  if (isHydroRedirect(raw)) redirect(raw.url);
  const data = raw as DiscussionListResponse;
  // Hydro 讨论列表没有服务端搜索参数：`q` 只对当前页已取到的帖子做标题子串筛选（见 hydro.ts）。
  const filtered = q
    ? { ...data, ddocs: (data.ddocs ?? []).filter((ddoc) => ddoc.title.includes(q)) }
    : data;
  const query: Record<string, string> = {};
  if (all) query.all = '1';
  if (q) query.q = q;

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">讨论区</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            全部讨论（置顶/高亮标记、回复数、浏览数与所属节点与原版一致）。
            标题搜索只筛选当前页（Hydro 讨论列表没有服务端搜索参数）。
          </p>
        </div>
        <form action="/discussion" method="get" className="flex flex-wrap gap-2">
          <Input name="q" defaultValue={q} placeholder="按标题筛选本页…" className="w-44" />
          {canViewAll ? (
            <label className="flex items-center gap-1 text-sm">
              <input type="checkbox" name="all" value="1" defaultChecked={all} />
              含隐藏帖
            </label>
          ) : null}
          <Button type="submit">筛选</Button>
        </form>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
        <div>
          <DiscussionList data={filtered} basePath="/discussion" query={query} q={q} />
        </div>
        <div className="space-y-6">
          <DiscussionNodesWidget vnodes={data.vnodes ?? []} />
          <Card>
            <CardHeader>
              <CardTitle>关于讨论区</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm text-muted-foreground">
              <p>浏览须 PERM_VIEW_DISCUSSION；发帖须登录且有 PERM_CREATE_DISCUSSION。</p>
              <p>题目、比赛、训练下的讨论挂在对应节点里，从题目/比赛/训练详情页进节点查看。</p>
              <p>发帖/回帖每小时限 60 次（Hydro 原版限流）。</p>
              <p>
                <Link href="/wiki" className="hover:underline">
                  查看帮助
                </Link>
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
