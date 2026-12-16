import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getRequestContext, getSession } from '@/lib/auth';
import {
  HydroError,
  getContestScoreboard,
  isContestDone,
  isHydroRedirect,
  type ScoreboardResponse,
} from '@/lib/hydro';
import { Button } from '@/components/ui/button';
import { LoadErrorCard } from '@/components/load-error';
import { ScoreboardTable } from '@/components/contest/scoreboard-table';

// 带 sid 取数的动态页：Cache Components 下用 instant=false 允许阻塞式动态渲染。
export const instant = false;

export default async function ContestScoreboardPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: tid } = await params;
  const session = await getSession();

  let raw: unknown = null;
  let loadError: unknown = null;
  try {
    raw = await getContestScoreboard(tid, 'default', await getRequestContext());
  } catch (error) {
    loadError = error;
  }

  if (loadError) {
    const message =
      loadError instanceof HydroError ? loadError.message : '榜单加载失败，请稍后重试。';
    return (
      <LoadErrorCard
        title="比赛榜单"
        message={message}
        backHref={`/contest/${tid}`}
        backLabel="返回比赛详情"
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
        title="比赛榜单"
        message="Hydro 未返回比赛数据，请稍后重试。"
        backHref={`/contest/${tid}`}
        backLabel="返回比赛详情"
      />
    );
  }

  const isOwner = session !== null && tdoc.owner !== undefined && session._id === tdoc.owner;
  // 结束判定先算成常量再进 JSX：`Date.now()` 不能直接写在 JSX 里（react-hooks/purity）。
  const ended = isContestDone(tdoc);

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold tracking-tight">
          <Link href={`/contest/${tdoc.docId}`} className="hover:underline">
            {tdoc.title}
          </Link>{' '}
          — 榜单
        </h1>
        <div className="flex gap-2">
          <Button asChild variant="outline" size="sm">
            <Link prefetch={false} href={`/contest/${tdoc.docId}/problems`}>题目列表</Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href={`/contest/${tdoc.docId}`}>比赛详情</Link>
          </Button>
        </div>
      </div>
      <ScoreboardTable
        tdoc={tdoc}
        rows={data.rows ?? []}
        udict={data.udict}
        pdict={data.pdict}
        sessionUid={session?._id ?? null}
        isOwner={isOwner}
        basePath={`/contest/${tdoc.docId}`}
        title="榜单"
      />
      {tdoc.lockAt && !tdoc.unlocked && isOwner && ended ? (
        <p className="mt-4 text-sm text-muted-foreground">
          榜单已封榜且比赛已结束，题主可在管理端解封（解封按钮待管理页迁移后接线，
          接线：unlockScoreboard / POST /contest/:tid/scoreboard operation=unlock）。
        </p>
      ) : null}
    </div>
  );
}
