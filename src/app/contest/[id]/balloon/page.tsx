import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { getRequestContext, getSession } from '@/lib/auth';
import {
  HydroError,
  PERM_EDIT_CONTEST,
  getAlphabeticId,
  getContestBalloon,
  hasDomainPerm,
  isHydroRedirect,
  type ContestBalloonResponse,
} from '@/lib/hydro';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { LoadErrorCard } from '@/components/load-error';
import { PermissionDenied } from '@/components/manage/permission-denied';
import { PostActionButton } from '@/components/contest/post-action-button';
import { ContestBalloonColorForm } from '@/components/contest/contest-balloon-forms';

// 带 sid 取数的动态页：Cache Components 下用 instant=false 允许阻塞式动态渲染。
export const instant = false;

export default async function ContestBalloonPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ todo?: string }>;
}) {
  const { id: tid } = await params;
  const sp = await searchParams;
  const todo = sp.todo === '1';
  const session = await getSession();

  let raw: unknown = null;
  let loadError: unknown = null;
  try {
    raw = await getContestBalloon(tid, { todo }, await getRequestContext());
  } catch (error) {
    loadError = error;
  }

  if (loadError) {
    if (loadError instanceof HydroError && loadError.status === 404) notFound();
    if (loadError instanceof HydroError && (loadError.status === 401 || loadError.status === 403)) {
      return (
        <PermissionDenied
          title="气球管理"
          hydroPage="contest_balloon（/contest/:tid/balloon）"
          requirement="题主或 PERM_EDIT_CONTEST（bit 50）"
          backHref={`/contest/${tid}`}
          backLabel="返回比赛详情"
        />
      );
    }
    const message = loadError instanceof HydroError ? loadError.message : '气球列表加载失败，请稍后重试。';
    return <LoadErrorCard title="气球管理" message={message} backHref={`/contest/${tid}`} backLabel="返回比赛详情" />;
  }

  if (isHydroRedirect(raw)) redirect(raw.url);
  const data = raw as ContestBalloonResponse;
  const tdoc = data.tdoc;
  if (!tdoc) {
    return <LoadErrorCard title="气球管理" message="Hydro 未返回比赛数据，请稍后重试。" backHref={`/contest/${tid}`} backLabel="返回比赛详情" />;
  }

  const isOwner = session !== null && tdoc.owner !== undefined && session._id === tdoc.owner;
  if (!isOwner && !hasDomainPerm(session, PERM_EDIT_CONTEST)) {
    return (
      <PermissionDenied
        title="气球管理"
        hydroPage="contest_balloon（/contest/:tid/balloon）"
        requirement="题主或 PERM_EDIT_CONTEST（bit 50）"
        backHref={`/contest/${tid}`}
        backLabel="返回比赛详情"
      />
    );
  }

  const bdocs = data.bdocs ?? [];
  const pdict = data.pdict ?? {};
  const udict = data.udict ?? {};
  const balloonConfig = tdoc.balloon ?? {};
  const initialColor = Object.entries(balloonConfig)
    .map(([pid, value]) => {
      if (typeof value === 'string') return `${pid}: ${JSON.stringify(value)}`;
      const v = value as { color?: string; name?: string };
      return `${pid}: {color: ${JSON.stringify(v.color ?? '')}, name: ${JSON.stringify(v.name ?? '')}}`;
    })
    .join('\n');

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight">气球管理：{tdoc.title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          选手首次通过某题时产生一个气球任务（原版 `contest_balloon.html`）。
          封榜后非榜单可见权限者只能看到封榜前的气球。
        </p>
      </div>

      <div className="mb-6 flex flex-wrap gap-2 text-sm">
        <Link href={`/contest/${tdoc.docId}/manage`} className="rounded-md border px-3 py-1.5 hover:bg-muted">
          比赛管理
        </Link>
        <Button asChild variant={todo ? 'default' : 'outline'} size="sm">
          <Link href={`/contest/${tdoc.docId}/balloon?todo=1`}>只看待送出</Link>
        </Button>
        <Button asChild variant={todo ? 'outline' : 'default'} size="sm">
          <Link href={`/contest/${tdoc.docId}/balloon`}>全部气球</Link>
        </Button>
        <Link href={`/contest/${tdoc.docId}`} className="rounded-md border px-3 py-1.5 hover:bg-muted">
          返回比赛详情
        </Link>
      </div>

      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>气球颜色配置</CardTitle>
          </CardHeader>
          <CardContent>
            <ContestBalloonColorForm tid={tdoc.docId} initialColor={initialColor} pids={tdoc.pids ?? []} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>气球任务（{bdocs.length} 个）</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            {bdocs.length === 0 ? (
              <p className="px-6 py-8 text-center text-muted-foreground">暂无气球任务。</p>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="px-6 py-3 font-medium">选手</th>
                    <th className="px-6 py-3 font-medium">题目</th>
                    <th className="px-6 py-3 font-medium">状态</th>
                    <th className="px-6 py-3 font-medium">操作</th>
                  </tr>
                </thead>
                <tbody>
                  {bdocs.map((bdoc) => {
                    const user = udict[String(bdoc.uid)];
                    const sender = bdoc.sent !== undefined ? udict[String(bdoc.sent)] : undefined;
                    const pidIndex = (tdoc.pids ?? []).indexOf(bdoc.pid);
                    return (
                      <tr key={bdoc._id} className="border-b last:border-b-0">
                        <td className="px-6 py-3">
                          <Link href={`/user/${bdoc.uid}`} className="hover:underline">
                            {user?.uname ?? `用户 ${bdoc.uid}`}
                          </Link>
                        </td>
                        <td className="px-6 py-3">
                          {pidIndex >= 0 ? `${getAlphabeticId(pidIndex)}. ` : ''}
                          {pdict[String(bdoc.pid)]?.title ?? `题目 ${bdoc.pid}`}
                        </td>
                        <td className="px-6 py-3">
                          {bdoc.sent !== undefined ? (
                            <>
                              已送出（{sender?.uname ?? `用户 ${bdoc.sent}`}
                              {bdoc.sentAt ? `，${new Date(bdoc.sentAt).toLocaleString('zh-CN')}` : ''}）
                            </>
                          ) : (
                            '待送出'
                          )}
                        </td>
                        <td className="px-6 py-3">
                          {bdoc.sent === undefined ? (
                            <PostActionButton
                              path={`contest/${tdoc.docId}/balloon`}
                              body={{ operation: 'done', balloon: bdoc._id }}
                              label="标记已送出"
                            />
                          ) : null}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
