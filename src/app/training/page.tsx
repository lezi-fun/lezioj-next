import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getRequestContext, getSession } from '@/lib/auth';
import {
  HydroError,
  PERM_CREATE_TRAINING,
  getTrainingList,
  hasDomainPerm,
  isHydroRedirect,
  type TrainingListResponse,
} from '@/lib/hydro';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Pagination } from '@/components/pagination';
import { LoadErrorCard } from '@/components/load-error';

// 带 sid 取数的动态页：Cache Components 下用 instant=false 允许阻塞式动态渲染。
export const instant = false;

export default async function TrainingListPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; q?: string }>;
}) {
  const sp = await searchParams;
  const page = Math.max(1, Number.parseInt(sp.page ?? '1', 10) || 1);
  const q = sp.q ?? '';

  const session = await getSession();
  let raw: unknown = null;
  let loadError: unknown = null;
  try {
    raw = await getTrainingList({ page, q }, await getRequestContext());
  } catch (error) {
    loadError = error;
  }

  if (loadError) {
    const message =
      loadError instanceof HydroError ? loadError.message : '训练列表加载失败，请稍后重试。';
    return <LoadErrorCard title="训练" message={message} />;
  }

  // Hydro JSON 模式的重定向是 200 + {"url": ...}，不是 302（见 record 页同款处理）。
  if (isHydroRedirect(raw)) redirect(raw.url);
  const data = raw as TrainingListResponse;
  const tdocs = data.tdocs ?? [];
  const tsdict = data.tsdict ?? {};
  const tdict = data.tdict ?? {};
  const canCreate = hasDomainPerm(session, PERM_CREATE_TRAINING);

  const query: Record<string, string> = {};
  if (q) query.q = q;

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">全部训练</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            训练是按节点逐步解锁的题单：按顺序做题，完成前置节点后开放后续节点。
          </p>
        </div>
        <form action="/training" method="get" className="flex gap-2">
          <Input name="q" defaultValue={q} placeholder="搜索训练…" className="w-44" />
          <Button type="submit">筛选</Button>
        </form>
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle>全部训练</CardTitle>
            {canCreate ? (
              <Button asChild size="sm">
                <Link href="/training/create">创建训练</Link>
              </Button>
            ) : null}
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {tdocs.length === 0 ? (
            <p className="px-6 py-8 text-center text-muted-foreground">暂无训练。</p>
          ) : (
            <ol className="divide-y">
              {tdocs.map((tdoc) => {
                const tsdoc = tsdict[String(tdoc.docId)];
                const progress =
                  tsdoc && tdoc.dag && tdoc.dag.length > 0
                    ? Math.floor(((tsdoc.doneNids ?? []).length / tdoc.dag.length) * 100)
                    : 0;
                return (
                  <li key={tdoc.docId} className="flex flex-wrap gap-4 px-6 py-4">
                    <div className="min-w-0 flex-1">
                      <h2 className="font-medium">
                        <Link href={`/training/${tdoc.docId}`} className="hover:underline">
                          {tdoc.title}
                        </Link>
                      </h2>
                      <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
                        <li>{tdoc.dag.length} 个节点</li>
                        {tsdoc ? (
                          <li>
                            已加入{tsdoc.done ? ' · 已完成' : ''} · 完成 {(tsdoc.doneNids ?? []).length}/
                            {tdoc.dag.length} 节点
                          </li>
                        ) : (
                          <li>尚未加入</li>
                        )}
                        <li>{tdict[String(tdoc.docId)]?.title ?? ''}</li>
                      </ul>
                    </div>
                    {tsdoc ? (
                      <div className="w-40 shrink-0 self-center">
                        <div
                          className="h-2 overflow-hidden rounded-full bg-muted"
                          role="progressbar"
                          aria-valuenow={progress}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-label={`${tdoc.title} 进度`}
                        >
                          <div className="h-full bg-green-600" style={{ width: `${progress}%` }} />
                        </div>
                        <div className="mt-1 text-right text-xs text-muted-foreground">{progress}%</div>
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ol>
          )}
        </CardContent>
      </Card>

      <Pagination page={data.page} totalPages={data.tpcount ?? 1} basePath="/training" query={query} className="mt-6" />
    </div>
  );
}
