import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getRequestContext, getSession } from '@/lib/auth';
import {
  HydroError,
  getHomeworkScoreboard,
  isHydroRedirect,
  type ScoreboardResponse,
} from '@/lib/hydro';
import { Button } from '@/components/ui/button';
import { LoadErrorCard } from '@/components/load-error';
import { ScoreboardTable } from '@/components/contest/scoreboard-table';

// 带 sid 取数的动态页：Cache Components 下用 instant=false 允许阻塞式动态渲染。
export const instant = false;

export default async function HomeworkScoreboardPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: tid } = await params;
  const session = await getSession();

  let raw: unknown = null;
  let loadError: unknown = null;
  try {
    raw = await getHomeworkScoreboard(tid, await getRequestContext());
  } catch (error) {
    loadError = error;
  }

  if (loadError) {
    const message =
      loadError instanceof HydroError ? loadError.message : '榜单加载失败，请稍后重试。';
    return (
      <LoadErrorCard
        title="作业榜单"
        message={message}
        backHref={`/homework/${tid}`}
        backLabel="返回作业详情"
      />
    );
  }

  // Hydro JSON 模式的重定向是 200 + {"url": ...}，不是 302（见 record 页同款处理）。
  if (isHydroRedirect(raw)) redirect(raw.url);
  const data = raw as ScoreboardResponse;
  const tdoc = data.tdoc;
  if (!tdoc) {
    return (
      <LoadErrorCard
        title="作业榜单"
        message="Hydro 未返回作业数据，请稍后重试。"
        backHref={`/homework/${tid}`}
        backLabel="返回作业详情"
      />
    );
  }

  const isOwner = session !== null && tdoc.owner !== undefined && session._id === tdoc.owner;

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold tracking-tight">
          <Link href={`/homework/${tdoc.docId}`} className="hover:underline">
            {tdoc.title}
          </Link>{' '}
          — 榜单
        </h1>
        <Button asChild variant="outline" size="sm">
          <Link href={`/homework/${tdoc.docId}`}>作业详情</Link>
        </Button>
      </div>
      <ScoreboardTable
        tdoc={tdoc}
        rows={data.rows ?? []}
        udict={data.udict}
        pdict={data.pdict}
        sessionUid={session?._id ?? null}
        isOwner={isOwner}
        basePath={`/homework/${tdoc.docId}`}
        title="榜单"
      />
    </div>
  );
}
