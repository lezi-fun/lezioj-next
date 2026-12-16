import { problemPath } from '@/lib/navigation';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getRequestContext, getSession } from '@/lib/auth';
import {
  HydroError,
  PERM_ATTEND_HOMEWORK,
  PERM_EDIT_HOMEWORK,
  PERM_READ_RECORD_CODE,
  PRIV_READ_RECORD_CODE,
  contestStatusText,
  getHomeworkDetail,
  hasDomainPerm,
  hasPriv,
  homeworkCodeExportUrl,
  isContestDone,
  isContestNotStarted,
  isHomeworkExtended,
  isHydroRedirect,
  type HomeworkDetailResponse,
} from '@/lib/hydro';
import { statusShort, statusCategory } from '@/lib/status';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Markdown } from '@/components/markdown';
import { Pagination } from '@/components/pagination';
import { LoadErrorCard } from '@/components/load-error';
import { PostActionButton } from '@/components/contest/post-action-button';

// 带 sid 取数的动态页：Cache Components 下用 instant=false 允许阻塞式动态渲染。
export const instant = false;

export default async function HomeworkDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  const { id: tid } = await params;
  const sp = await searchParams;
  const page = Math.max(1, Number.parseInt(sp.page ?? '1', 10) || 1);
  const session = await getSession();

  let raw: unknown = null;
  let loadError: unknown = null;
  try {
    raw = await getHomeworkDetail(tid, page, await getRequestContext());
  } catch (error) {
    loadError = error;
  }

  if (loadError) {
    const message =
      loadError instanceof HydroError ? loadError.message : '作业加载失败，请稍后重试。';
    return <LoadErrorCard title="作业详情" message={message} backHref="/homework" backLabel="返回作业列表" />;
  }

  // Hydro JSON 模式的重定向是 200 + {"url": ...}，不是 302（见 record 页同款处理）。
  if (isHydroRedirect(raw)) redirect(raw.url);
  const data = raw as HomeworkDetailResponse;
  const tdoc = data.tdoc;
  if (!tdoc) {
    return (
      <LoadErrorCard
        title="作业详情"
        message="Hydro 未返回作业数据，请稍后重试。"
        backHref="/homework"
        backLabel="返回作业列表"
      />
    );
  }

  const tsdoc = data.tsdoc ?? null;
  const udict = data.udict ?? {};
  const pdict = data.pdict;
  const psdict = data.psdict ?? {};
  const rdict = data.rdict ?? {};
  const ddocs = data.ddocs ?? [];
  const done = isContestDone(tdoc, tsdoc);
  const notStarted = isContestNotStarted(tdoc);
  const extended = isHomeworkExtended(tdoc) || done;
  const isOwner = session !== null && tdoc.owner !== undefined && session._id === tdoc.owner;
  const canEdit = isOwner || hasDomainPerm(session, PERM_EDIT_HOMEWORK);
  const canAttend = hasDomainPerm(session, PERM_ATTEND_HOMEWORK);
  // U17：题主或有读码权限（`PRIV_READ_RECORD_CODE` / `PERM_READ_RECORD_CODE`）
  // 时显示“导出全部代码”与“全部提交”（`partials/homework_sidebar.html:66-76`）；
  // 仅报名者只显示“我的提交”。导出本身走 BFF 二进制透传（见 `homeworkCodeExportUrl`）。
  const canExportCode =
    isOwner || hasPriv(session, PRIV_READ_RECORD_CODE) || hasDomainPerm(session, PERM_READ_RECORD_CODE);
  const showScoreboard = isOwner || !notStarted;
  const extensionHours =
    tdoc.penaltySince && tdoc.endAt
      ? Math.round(((new Date(tdoc.endAt).getTime() - new Date(tdoc.penaltySince).getTime()) / 3600000) * 10) / 10
      : 0;

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>{tdoc.title}</CardTitle>
              <CardDescription>
                状态：{contestStatusText(tdoc)} · 开放：
                {new Date(tdoc.beginAt).toLocaleString('zh-CN')} · 截止：
                {new Date(tdoc.penaltySince ?? tdoc.endAt).toLocaleString('zh-CN')}
                {extended ? ` · 硬截止：${new Date(tdoc.endAt).toLocaleString('zh-CN')}` : ''}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Markdown content={tdoc.content} />
              {tdoc.penaltyRules && Object.keys(tdoc.penaltyRules).length > 0 ? (
                <div className="mt-4">
                  <h3 className="text-sm font-medium">罚分规则</h3>
                  <ul className="mt-1 space-y-1 text-sm text-muted-foreground">
                    {Object.entries(tdoc.penaltyRules).map(([hours, coeff]) => (
                      <li key={hours}>
                        逾期 {hours} 小时后得分系数 {coeff}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>题目</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {!pdict ? (
                <p className="px-6 py-8 text-center text-muted-foreground">
                  {tsdoc?.attend
                    ? '这份作业尚未开放，无法查看题目。'
                    : '请先领取作业以查看题目。'}
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      {session ? <TableHead>状态</TableHead> : null}
                      <TableHead className="hidden sm:table-cell">上次提交</TableHead>
                      <TableHead>题目</TableHead>
                      <TableHead className="text-right">操作</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {tdoc.pids.map((pid) => {
                      const pdoc = pdict[String(pid)];
                      const psdoc = psdict[String(pid)];
                      const rdoc = psdoc?.rid ? rdict[psdoc.rid] : undefined;
                      const pidStr = pdoc?.pid || String(pid);
                      return (
                        <TableRow key={pid}>
                          {session ? (
                            <TableCell>
                              {psdoc?.rid && rdoc ? (
                                <Link
                                  href={`/record/${psdoc.rid}`}
                                  className={
                                    statusCategory(psdoc.status ?? 0) === 'pass'
                                      ? 'font-medium text-green-600 hover:underline dark:text-green-400'
                                      : statusCategory(psdoc.status ?? 0) === 'fail'
                                        ? 'font-medium text-red-600 hover:underline dark:text-red-400'
                                        : 'hover:underline'
                                  }
                                >
                                  {statusShort(psdoc.status ?? 0)}
                                </Link>
                              ) : psdoc?.rid ? (
                                <Link href={`/record/${psdoc.rid}`} className="hover:underline">
                                  已提交
                                </Link>
                              ) : (
                                '未提交'
                              )}
                            </TableCell>
                          ) : null}
                          <TableCell className="hidden text-sm text-muted-foreground sm:table-cell">
                            {rdoc?.judgeAt ? new Date(rdoc.judgeAt).toLocaleString('zh-CN') : '—'}
                          </TableCell>
                          <TableCell>
                            <Link href={problemPath(pidStr, tdoc.docId)} className="hover:underline">
                              {pdoc?.title ?? `题目 ${pid}`}
                            </Link>
                          </TableCell>
                          <TableCell className="text-right">
                            <Button asChild variant="outline" size="sm">
                              {!done && !notStarted ? (
                                <Link href={problemPath(pidStr, tdoc.docId, true)}>提交</Link>
                              ) : (
                                <Link href={problemPath(pidStr, tdoc.docId)}>查看</Link>
                              )}
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>讨论</CardTitle>
              <CardDescription>作业下的讨论（共 {data.dcount ?? ddocs.length} 条）。</CardDescription>
            </CardHeader>
            <CardContent>
              {ddocs.length === 0 ? (
                <p className="text-sm text-muted-foreground">暂无讨论。</p>
              ) : (
                <ul className="space-y-2 text-sm">
                  {ddocs.map((ddoc) => (
                    <li key={ddoc._id}>
                      <Link href={`/discussion/${ddoc._id}`} className="hover:underline">
                        {ddoc.title ?? '(无标题)'}
                      </Link>
                      <span className="text-muted-foreground">
                        {' '}
                        · {ddoc.owner !== undefined ? (udict[String(ddoc.owner)]?.uname ?? String(ddoc.owner)) : ''}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              <Pagination
                page={data.page ?? page}
                totalPages={data.dpcount ?? 1}
                basePath={`/homework/${tdoc.docId}`}
                className="mt-4"
              />
              <p className="mt-2 text-xs text-muted-foreground">
                <Link href={`/discussion/node/contest/${tdoc.docId}`} className="text-sm font-medium text-primary hover:underline">查看作业讨论与发帖 →</Link>
              </p>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>领取</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {tsdoc?.attend ? (
                <p className="text-sm text-green-600 dark:text-green-400">✓ 已领取</p>
              ) : !done ? (
                session === null ? (
                  <Button asChild className="w-full">
                    <Link href={`/login?redirect=${encodeURIComponent(`/homework/${tdoc.docId}`)}`}>
                      登录后领取作业
                    </Link>
                  </Button>
                ) : !canAttend ? (
                  <p className="text-sm text-muted-foreground">
                    当前账号没有领取权限（须 PERM_ATTEND_HOMEWORK），Hydro 原版同样会拒绝领取。
                  </p>
                ) : (
                  <PostActionButton
                    path={`homework/${tdoc.docId}`}
                    body={{ operation: 'attend' }}
                    label="领取作业"
                    variant="default"
                    className="w-full"
                  />
                )
              ) : (
                <p className="text-sm text-muted-foreground">作业已结束，无法领取。</p>
              )}
              {showScoreboard ? (
                <Button asChild variant="outline" className="w-full">
                  <Link href={`/homework/${tdoc.docId}/scoreboard`}>榜单</Link>
                </Button>
              ) : null}
              {canExportCode ? (
                <>
                  <Button asChild variant="outline" className="w-full">
                    <a href={homeworkCodeExportUrl(tdoc.docId)}>导出全部代码</a>
                  </Button>
                  <Button asChild variant="outline" className="w-full">
                    <Link href={`/record?tid=${tdoc.docId}`}>全部提交</Link>
                  </Button>
                </>
              ) : tsdoc?.attend ? (
                <Button asChild variant="outline" className="w-full">
                  <Link href={`/record?tid=${tdoc.docId}&uidOrName=${session?._id ?? ''}`}>我的提交</Link>
                </Button>
              ) : null}
              {canEdit ? (
                <>
                  <Button asChild variant="outline" className="w-full">
                    <Link href={`/homework/${tdoc.docId}/edit`}>编辑作业</Link>
                  </Button>
                  <Button asChild variant="outline" className="w-full">
                    <Link href={`/homework/${tdoc.docId}/files`}>作业文件</Link>
                  </Button>
                </>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>作业信息</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="space-y-1 text-sm">
                <div className="flex justify-between gap-2">
                  <dt className="text-muted-foreground">状态</dt>
                  <dd>{contestStatusText(tdoc)}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-muted-foreground">题目</dt>
                  <dd>{tdoc.pids.length} 道</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-muted-foreground">开放</dt>
                  <dd>{new Date(tdoc.beginAt).toLocaleString('zh-CN')}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-muted-foreground">截止</dt>
                  <dd>{new Date(tdoc.penaltySince ?? tdoc.endAt).toLocaleString('zh-CN')}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-muted-foreground">可延期</dt>
                  <dd>{extensionHours} 小时</dd>
                </div>
              </dl>
            </CardContent>
          </Card>

          <Button asChild variant="outline">
            <Link href="/homework">返回作业列表</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
