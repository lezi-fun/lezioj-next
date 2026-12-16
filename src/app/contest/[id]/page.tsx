import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { getRequestContext, getSession } from '@/lib/auth';
import {
  CONTEST_RULE_TEXT,
  HydroError,
  PERM_ATTEND_CONTEST,
  PERM_EDIT_CONTEST,
  contestDurationHours,
  contestStatusText,
  getContestDetail,
  hasDomainPerm,
  isContestDone,
  isContestNotStarted,
  isContestOngoing,
  isHydroRedirect,
  type ContestDetailResponse,
} from '@/lib/hydro';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Markdown } from '@/components/markdown';
import { LoadErrorCard } from '@/components/load-error';
import { ContestAttendForm } from '@/components/contest/contest-attend-form';
import { PostActionButton } from '@/components/contest/post-action-button';

// 带 sid 取数的动态页：Cache Components 下用 instant=false 允许阻塞式动态渲染。
export const instant = false;

export default async function ContestDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: tid } = await params;
  const session = await getSession();

  let raw: unknown = null;
  let loadError: unknown = null;
  try {
    raw = await getContestDetail(tid, await getRequestContext());
  } catch (error) {
    loadError = error;
  }

  if (loadError) {
    if (loadError instanceof HydroError && loadError.status === 404) notFound();
    const message =
      loadError instanceof HydroError ? loadError.message : '比赛加载失败，请稍后重试。';
    return <LoadErrorCard title="比赛详情" message={message} backHref="/contest" backLabel="返回比赛列表" />;
  }

  // Hydro JSON 模式的重定向是 200 + {"url": ...}，不是 302（见 record 页同款处理）。
  if (isHydroRedirect(raw)) redirect(raw.url);
  const data = raw as ContestDetailResponse;
  const tdoc = data.tdoc;
  if (!tdoc) {
    return (
      <LoadErrorCard
        title="比赛详情"
        message="Hydro 未返回比赛数据，请稍后重试。"
        backHref="/contest"
        backLabel="返回比赛列表"
      />
    );
  }

  const tsdoc = data.tsdoc ?? null;
  const udict = data.udict ?? {};
  const files = data.files ?? [];
  const state = contestStatusText(tdoc, tsdoc);
  const ongoing = isContestOngoing(tdoc, tsdoc);
  const done = isContestDone(tdoc, tsdoc);
  const notStarted = isContestNotStarted(tdoc);
  const isOwner = session !== null && tdoc.owner !== undefined && session._id === tdoc.owner;
  // 原版侧栏：题主或有 PERM_EDIT_CONTEST 时显示编辑入口。
  const canEdit = isOwner || hasDomainPerm(session, PERM_EDIT_CONTEST);
  const canAttend = hasDomainPerm(session, PERM_ATTEND_CONTEST);
  const showScoreboard = isOwner || !notStarted;
  const hostName = tdoc.owner !== undefined ? (udict[String(tdoc.owner)]?.uname ?? String(tdoc.owner)) : '—';

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>{tdoc.title}</CardTitle>
              <CardDescription>
                {state} · {CONTEST_RULE_TEXT[tdoc.rule] ?? tdoc.rule}
                {tdoc.rated ? ' · Rated' : ''}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <ul className="flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground">
                <li>开始：{new Date(tsdoc?.startAt ?? tdoc.beginAt).toLocaleString('zh-CN')}</li>
                <li>结束：{new Date(tsdoc?.endAt ?? tdoc.endAt).toLocaleString('zh-CN')}</li>
                <li>时长：{contestDurationHours(tdoc)} 小时</li>
                <li>主办：{hostName}</li>
                <li>参赛：{tdoc.attend ?? 0} 人</li>
                {tsdoc?.attend ? <li className="text-green-600 dark:text-green-400">✓ 已报名</li> : null}
              </ul>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="pt-6">
              <Markdown content={tdoc.content} />
              {ongoing ? (
                <blockquote className="mt-4 rounded-md border-l-4 border-amber-500 bg-amber-500/10 px-4 py-2 text-sm">
                  比赛结束后会检查代码相似度。
                </blockquote>
              ) : null}
              {tdoc.duration ? (
                <blockquote className="mt-4 rounded-md border-l-4 border-blue-500 bg-blue-500/10 px-4 py-2 text-sm">
                  首次打开题目列表后开始计时，请在 {tdoc.duration} 小时内完成比赛。
                </blockquote>
              ) : null}
            </CardContent>
          </Card>

          {files.length > 0 ? (
            <Card>
              <CardHeader>
                <CardTitle>附件</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="space-y-1 text-sm">
                  {files.map((file) => (
                    <li key={file._id}>
                      <a
                        className="hover:underline"
                        href={`/api/hydro/contest/${tdoc.docId}/file/private/${encodeURIComponent(file.name)}`}
                      >
                        {file.name}
                      </a>
                      <span className="text-muted-foreground">（{(file.size / 1024).toFixed(1)} KB）</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          ) : null}
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>参赛</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {!tsdoc?.attend && !done ? (
                session === null ? (
                  <Button asChild className="w-full">
                    <Link href={`/login?redirect=${encodeURIComponent(`/contest/${tdoc.docId}`)}`}>
                      登录后报名参赛
                    </Link>
                  </Button>
                ) : !canAttend ? (
                  <p className="text-sm text-muted-foreground">
                    当前账号没有参赛权限，请联系比赛组织者。
                  </p>
                ) : (
                  <ContestAttendForm
                    tid={tdoc.docId}
                    allowTeam={tdoc.allowTeam}
                    teams={data.team_vdocs}
                  />
                )
              ) : null}
              <Button asChild variant="outline" className="w-full">
                <Link href={`/discussion/node/contest/${tdoc.docId}`}>比赛讨论</Link>
              </Button>
              {tsdoc?.attend ? (
                <div className="space-y-2">
                  {notStarted ? <Button disabled className="w-full">比赛开始后开放题目</Button> : (
                    <Button asChild className="w-full">
                      <Link prefetch={false} href={`/contest/${tdoc.docId}/problems`}>题目列表</Link>
                    </Button>
                  )}
                  {showScoreboard ? (
                    <Button asChild variant="outline" className="w-full">
                      <Link href={`/contest/${tdoc.docId}/scoreboard`}>榜单</Link>
                    </Button>
                  ) : null}
                  <Button asChild variant="outline" className="w-full">
                    <Link href={`/record?tid=${tdoc.docId}&uidOrName=${session?._id ?? ''}`}>我的提交</Link>
                  </Button>
                  <PostActionButton
                    path={`contest/${tdoc.docId}`}
                    body={{ operation: 'subscribe', subscribe: tsdoc.subscribe ? 0 : 1 }}
                    label={tsdoc.subscribe ? '取消订阅通知' : '订阅比赛通知'}
                    className="w-full"
                  />
                  {ongoing && tdoc.rule !== 'homework' ? (
                    <PostActionButton
                      path={`contest/${tdoc.docId}`}
                      body={{ operation: 'early_end' }}
                      label="提前结束比赛"
                      variant="destructive"
                      className="w-full"
                      confirm={{
                        title: '提前结束比赛？',
                        description: '提前结束后你将无法再提交，个人结束时间会写成现在。',
                      }}
                    />
                  ) : null}
                </div>
              ) : (
                <div className="space-y-2">
                  {showScoreboard ? (
                    <Button asChild variant="outline" className="w-full">
                      <Link href={`/contest/${tdoc.docId}/scoreboard`}>榜单</Link>
                    </Button>
                  ) : null}
                  <Button asChild variant="outline" className="w-full">
                    <Link href={`/record?tid=${tdoc.docId}`}>全部提交</Link>
                  </Button>
                </div>
              )}
              {canEdit ? (
                <>
                  <Button asChild variant="outline" className="w-full">
                    <Link href={`/contest/${tdoc.docId}/edit`}>编辑比赛</Link>
                  </Button>
                  <Button asChild variant="outline" className="w-full">
                    <Link href={`/contest/${tdoc.docId}/manage`}>比赛管理（附件/满分/代码导出）</Link>
                  </Button>
                  <Button asChild variant="outline" className="w-full">
                    <Link href={`/contest/${tdoc.docId}/user`}>选手管理</Link>
                  </Button>
                  <Button asChild variant="outline" className="w-full">
                    <Link href={`/contest/${tdoc.docId}/balloon`}>气球管理</Link>
                  </Button>
                  <Button asChild variant="outline" className="w-full">
                    <Link href={`/contest/${tdoc.docId}/clarification`}>澄清管理</Link>
                  </Button>
                  {tdoc.allowPrint ? (
                    <Button asChild variant="outline" className="w-full">
                      <Link href={`/contest/${tdoc.docId}/print`}>打印任务</Link>
                    </Button>
                  ) : null}
                </>
              ) : tsdoc?.attend && tdoc.allowPrint ? (
                <Button asChild variant="outline" className="w-full">
                  <Link href={`/contest/${tdoc.docId}/print`}>打印任务</Link>
                </Button>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>比赛信息</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="space-y-1 text-sm">
                <div className="flex justify-between gap-2">
                  <dt className="text-muted-foreground">状态</dt>
                  <dd>
                    {state}
                    {tsdoc?.attend ? '（已报名）' : ''}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-muted-foreground">赛制</dt>
                  <dd>{CONTEST_RULE_TEXT[tdoc.rule] ?? tdoc.rule}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-muted-foreground">题目</dt>
                  <dd>{tdoc.pids.length} 道</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-muted-foreground">开始</dt>
                  <dd>{new Date(tsdoc?.startAt ?? tdoc.beginAt).toLocaleString('zh-CN')}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-muted-foreground">结束</dt>
                  <dd>{new Date(tsdoc?.endAt ?? tdoc.endAt).toLocaleString('zh-CN')}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-muted-foreground">时长</dt>
                  <dd>{contestDurationHours(tdoc)} 小时</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-muted-foreground">主办</dt>
                  <dd>{hostName}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-muted-foreground">参赛</dt>
                  <dd>{tdoc.attend ?? 0} 人</dd>
                </div>
                {tdoc.lockAt ? (
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted-foreground">封榜时间</dt>
                    <dd>
                      {new Date(tdoc.lockAt).toLocaleString('zh-CN')}
                      {tdoc.unlocked ? '（已解封）' : ''}
                    </dd>
                  </div>
                ) : null}
              </dl>
            </CardContent>
          </Card>

          <Button asChild variant="outline">
            <Link href="/contest">返回比赛列表</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
