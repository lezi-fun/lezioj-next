import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { getRequestContext, getSession } from '@/lib/auth';
import {
  HydroError,
  PERM_EDIT_CONTEST,
  getContestUsers,
  hasDomainPerm,
  isContestNotStarted,
  isHydroRedirect,
  type ContestUsersResponse,
} from '@/lib/hydro';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { LoadErrorCard } from '@/components/load-error';
import { PermissionDenied } from '@/components/manage/permission-denied';
import { PostActionButton } from '@/components/contest/post-action-button';
import { ContestAddUserForm } from '@/components/contest/contest-user-forms';

// 带 sid 取数的动态页：Cache Components 下用 instant=false 允许阻塞式动态渲染。
export const instant = false;

export default async function ContestUserPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: tid } = await params;
  const session = await getSession();

  let raw: unknown = null;
  let loadError: unknown = null;
  try {
    raw = await getContestUsers(tid, await getRequestContext());
  } catch (error) {
    loadError = error;
  }

  if (loadError) {
    if (loadError instanceof HydroError && loadError.status === 404) notFound();
    if (loadError instanceof HydroError && (loadError.status === 401 || loadError.status === 403)) {
      return (
        <PermissionDenied
          title="选手管理"
          hydroPage="contest_user（/contest/:tid/user）"
          requirement="题主或 PERM_EDIT_CONTEST（bit 50）"
          backHref={`/contest/${tid}`}
          backLabel="返回比赛详情"
        />
      );
    }
    const message = loadError instanceof HydroError ? loadError.message : '选手列表加载失败，请稍后重试。';
    return <LoadErrorCard title="选手管理" message={message} backHref={`/contest/${tid}`} backLabel="返回比赛详情" />;
  }

  if (isHydroRedirect(raw)) redirect(raw.url);
  const data = raw as ContestUsersResponse;
  const tdoc = data.tdoc;
  if (!tdoc) {
    return <LoadErrorCard title="选手管理" message="Hydro 未返回比赛数据，请稍后重试。" backHref={`/contest/${tid}`} backLabel="返回比赛详情" />;
  }

  const isOwner = session !== null && tdoc.owner !== undefined && session._id === tdoc.owner;
  if (!isOwner && !hasDomainPerm(session, PERM_EDIT_CONTEST)) {
    return (
      <PermissionDenied
        title="选手管理"
        hydroPage="contest_user（/contest/:tid/user）"
        requirement="题主或 PERM_EDIT_CONTEST（bit 50）"
        backHref={`/contest/${tid}`}
        backLabel="返回比赛详情"
      />
    );
  }

  const tsdocs = data.tsdocs ?? [];
  const udict = data.udict ?? {};
  const notStarted = isContestNotStarted(tdoc);

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight">选手管理：{tdoc.title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          共 {tsdocs.length} 名选手（原版 `contest_user.html`）。移除选手仅比赛未开始时可用；
          恢复选手仅限时赛未耗尽且场未结束时可用。
        </p>
      </div>

      <div className="mb-6 flex flex-wrap gap-2 text-sm">
        <Link href={`/contest/${tdoc.docId}/manage`} className="rounded-md border px-3 py-1.5 hover:bg-muted">
          比赛管理
        </Link>
        <Link href={`/contest/${tdoc.docId}`} className="rounded-md border px-3 py-1.5 hover:bg-muted">
          返回比赛详情
        </Link>
      </div>

      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>添加选手</CardTitle>
          </CardHeader>
          <CardContent>
            <ContestAddUserForm tid={tdoc.docId} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>选手列表</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            {tsdocs.length === 0 ? (
              <p className="px-6 py-8 text-center text-muted-foreground">暂无选手参赛。</p>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="px-6 py-3 font-medium">选手</th>
                    <th className="px-6 py-3 font-medium">开始时间</th>
                    <th className="px-6 py-3 font-medium">个人结束</th>
                    <th className="px-6 py-3 font-medium">排名</th>
                    <th className="px-6 py-3 font-medium">操作</th>
                  </tr>
                </thead>
                <tbody>
                  {tsdocs.map((tsdoc) => {
                    const user = udict[String(tsdoc.uid)];
                    const displayName =
                      tsdoc.displayName ?? user?.displayName ?? user?.uname ?? `用户 ${tsdoc.uid}`;
                    return (
                      <tr key={tsdoc.uid} className="border-b last:border-b-0">
                        <td className="px-6 py-3">
                          <Link href={`/user/${tsdoc.uid}`} className="hover:underline">
                            {displayName}
                          </Link>
                          {tsdoc.members?.length ? (
                            <span className="text-muted-foreground">（队伍，{tsdoc.members.length} 人）</span>
                          ) : null}
                        </td>
                        <td className="px-6 py-3">
                          {tsdoc.startAt ? new Date(tsdoc.startAt).toLocaleString('zh-CN') : '—'}
                        </td>
                        <td className="px-6 py-3">
                          {tsdoc.endAt ? new Date(tsdoc.endAt).toLocaleString('zh-CN') : '—'}
                        </td>
                        <td className="px-6 py-3">{tsdoc.unrank ? '不计入' : '计入'}</td>
                        <td className="px-6 py-3">
                          <span className="flex flex-wrap gap-2">
                            <PostActionButton
                              path={`contest/${tdoc.docId}/user`}
                              body={{ operation: 'rank', uid: tsdoc.uid }}
                              label={tsdoc.unrank ? '恢复排名' : '取消排名'}
                            />
                            <PostActionButton
                              path={`contest/${tdoc.docId}/user`}
                              body={{ operation: 'resume', uid: tsdoc.uid }}
                              label="恢复参赛"
                            />
                            {notStarted ? (
                              <PostActionButton
                                path={`contest/${tdoc.docId}/user`}
                                body={{ operation: 'remove_user', uid: tsdoc.uid }}
                                label="移除"
                                variant="destructive"
                                confirm={{
                                  title: '移除这名选手？',
                                  description: '仅比赛未开始时可移除；移除后该选手的报名状态会被取消。',
                                }}
                              />
                            ) : null}
                          </span>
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
