import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { getRequestContext, getSession } from '@/lib/auth';
import {
  HydroError,
  PERM_EDIT_TRAINING,
  PERM_VIEW_USER_PRIVATE_INFO,
  getTrainingDetail,
  hasDomainPerm,
  isHydroRedirect,
  type TrainingDetailResponse,
} from '@/lib/hydro';
import { statusCategory, statusShort, statusText } from '@/lib/status';
import { estimateDifficulty } from '@/lib/difficulty';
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
import { LoadErrorCard } from '@/components/load-error';
import { PostActionButton } from '@/components/contest/post-action-button';
import { EnrolledUserList } from '@/components/training/enrolled-user-list';
import { ProblemStarToggle } from '@/components/training/problem-star-toggle';

// 带 sid 取数的动态页：Cache Components 下用 instant=false 允许阻塞式动态渲染。
export const instant = false;

export default async function TrainingDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ uid?: string }>;
}) {
  const { id: tid } = await params;
  const sp = await searchParams;
  const uid = sp.uid ? Number(sp.uid) : undefined;
  const session = await getSession();

  let raw: unknown = null;
  let loadError: unknown = null;
  try {
    raw = await getTrainingDetail(tid, uid, await getRequestContext());
  } catch (error) {
    loadError = error;
  }

  if (loadError) {
    const message =
      loadError instanceof HydroError ? loadError.message : '训练加载失败，请稍后重试。';
    if (loadError instanceof HydroError && loadError.status === 404) notFound();
    return <LoadErrorCard title="训练详情" message={message} backHref="/training" backLabel="返回训练列表" />;
  }

  // Hydro JSON 模式的重定向是 200 + {"url": ...}，不是 302（见 record 页同款处理）。
  if (isHydroRedirect(raw)) redirect(raw.url);
  const data = raw as TrainingDetailResponse;
  const tdoc = data.tdoc;
  if (!tdoc) {
    return (
      <LoadErrorCard
        title="训练详情"
        message="Hydro 未返回训练数据，请稍后重试。"
        backHref="/training"
        backLabel="返回训练列表"
      />
    );
  }

  const tsdoc = data.tsdoc ?? null;
  const pdict = data.pdict ?? {};
  const ndict = data.ndict ?? {};
  const nsdict = data.nsdict ?? {};
  const psdict = data.psdict ?? {};
  const selfPsdict = data.selfPsdict ?? {};
  const udict = data.udict ?? {};
  // U20：取数层已下发 `udict`（已报名用户）与 `groups`（分组，仅 `PERM_EDIT_DOMAIN`
  // 时有值）；`udict` 为空时不渲染左侧栏（原版 `Object.keys(udict).length` 判定）。
  const groups = data.groups ?? [];
  const hasUserList = Object.keys(udict).length > 0;
  const canViewPrivateInfo = hasDomainPerm(session, PERM_VIEW_USER_PRIVATE_INFO);
  // U22：`missing` 是缺失题号数组（`number[]`），原版顶部提示里列出全部题号，
  // 不要折叠成布尔值。
  const missingPids = data.missing ?? [];
  const viewingOther = uid !== undefined && session !== null && uid !== session._id;
  const isOwner = session !== null && tdoc.owner !== undefined && session._id === tdoc.owner;
  const canEdit = isOwner || hasDomainPerm(session, PERM_EDIT_TRAINING);
  // `enroll` 是数字（`TrainingStatusDoc.enroll?: number`，1 = 已加入），不是 boolean。
  const enrolled = tsdoc !== null && tsdoc.enroll === 1;
  // U22：看他人进度时多一列“我的状态”（原版 `should_compare`：
  // `query.uid` 与本人不同且本人已报名）。
  const shouldCompare = viewingOther && enrolled;
  const doneNids = tsdoc?.doneNids ?? [];
  const progress =
    tsdoc && tdoc.dag.length > 0 ? Math.floor((doneNids.length / tdoc.dag.length) * 100) : 0;

  // 状态链接着色（与作业页同款：按 `statusCategory` 分通过/失败/其他三档）。
  function statusLinkClassName(status: number): string {
    const category = statusCategory(status);
    if (category === 'pass') return 'font-medium text-green-600 hover:underline dark:text-green-400';
    if (category === 'fail') return 'font-medium text-red-600 hover:underline dark:text-red-400';
    return 'hover:underline';
  }

  // U22：前 5 个进行中/开放节点默认展开（原版 `expanded < 5 and (isProgress or isOpen)`）。
  const defaultOpenNids = new Set<number>();
  for (const node of tdoc.dag) {
    if (defaultOpenNids.size >= 5) break;
    const ns = nsdict[node._id];
    if (ns?.isProgress || ns?.isOpen) defaultOpenNids.add(node._id);
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold tracking-tight">{tdoc.title}</h1>
        <div className="flex gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href="/training">训练列表</Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href={`/discussion/node/training/${tdoc.docId}`}>训练讨论</Link>
          </Button>
          {canEdit ? (
            <Button asChild variant="outline" size="sm">
              <Link href={`/training/${tdoc.docId}/edit`}>编辑训练</Link>
            </Button>
          ) : null}
        </div>
      </div>

      <div className={hasUserList ? 'grid gap-6 lg:grid-cols-[220px_1fr_300px]' : 'grid gap-6 lg:grid-cols-[1fr_300px]'}>
        {hasUserList ? (
          <div className="hidden lg:block">
            <EnrolledUserList
              tid={tdoc.docId}
              users={Object.entries(udict).map(([uidStr, udoc]) => ({
                uid: Number(uidStr),
                uname: udoc.uname,
                displayName: udoc.displayName,
                avatar: udoc.avatar,
              }))}
              groups={groups}
              currentUid={uid}
              ownUid={session?._id ?? null}
              canViewPrivateInfo={canViewPrivateInfo}
            />
          </div>
        ) : null}
        <div className="space-y-6">
          {missingPids.length > 0 ? (
            <Card>
              <CardHeader>
                <CardTitle>题目缺失</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground">
                  该训练中的部分题目缺失或你无权查看。
                </p>
                <p className="mt-1 text-sm">{missingPids.join(', ')}</p>
              </CardContent>
            </Card>
          ) : null}

          {tdoc.description ? (
            <Card>
              <CardHeader>
                <CardTitle>训练简介</CardTitle>
              </CardHeader>
              <CardContent>
                <Markdown content={tdoc.description} />
              </CardContent>
            </Card>
          ) : null}

          <Card>
            <CardHeader>
              <CardTitle>训练节点</CardTitle>
              <CardDescription>
                按顺序解锁：完成一个节点后开放依赖它的后续节点。
                {viewingOther ? (
                  <>
                    {' '}正在查看{' '}
                    {udict[String(uid)]?.uname ?? `用户 ${uid}`}
                    {' '}的进度。
                  </>
                ) : null}
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              {tdoc.dag.length === 0 ? (
                <p className="px-6 py-8 text-center text-muted-foreground">该训练暂无节点。</p>
              ) : (
                <ol className="divide-y">
                  {tdoc.dag.map((node) => {
                    const nsdoc = nsdict[node._id];
                    const done = nsdoc?.isDone ?? false;
                    const inProgress = nsdoc?.isProgress ?? false;
                    const open = nsdoc?.isOpen ?? false;
                    const invalid = nsdoc?.isInvalid ?? false;
                    // U22：状态四档（原版 `partials/training_detail.html`）——
                    // Completed / In Progress / Open / Invalid，以 Hydro 下发的
                    // `nsdict` 为准，不自己算前置依赖。
                    const statusLabel = done ? '已完成' : inProgress ? '进行中' : open ? '开放' : '无效';
                    // 节点标题支持 `\n` 分两行（主标题 + 副标题）。
                    const [mainTitle, subTitle] = node.title.split('\n');
                    const pids = node.pids ?? [];
                    // 题目链接只在已报名且节点非无效时可点（原版 `render_problem_title`
                    // 的 `invalid=not tsdoc['enroll'] or nsdict[node]['isInvalid']`）。
                    const linkable = enrolled && !invalid;
                    return (
                      <li key={node._id} className="px-6 py-4">
                        <details open={defaultOpenNids.has(node._id)} className="group">
                          <summary className="cursor-pointer list-none [&::-webkit-details-marker]:hidden">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="font-medium">
                                第 {node._id} 节 · {mainTitle}
                              </h3>
                              <span className="text-sm text-muted-foreground">{statusLabel}</span>
                              <span className="text-xs text-muted-foreground group-open:hidden">展开</span>
                              <span className="hidden text-xs text-muted-foreground group-open:inline">收起</span>
                            </div>
                            {subTitle ? <h4 className="mt-1 text-sm text-muted-foreground">{subTitle}</h4> : null}
                          </summary>
                          <div className="mt-3 space-y-3">
                            {invalid ? (
                              <div className="rounded-md border p-3 text-sm">
                                <p>该节点目前无法挑战，请先完成以下节点：</p>
                                <ul className="mt-1 list-disc pl-5">
                                  {node.requireNids.map((nid) => (
                                    <li key={nid}>
                                      第 {nid} 节 · {(ndict[nid]?.title ?? '').split('\n')[0]}（已完成{' '}
                                      {nsdict[nid]?.progress ?? 0}%）
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            ) : null}
                            {node.content ? <Markdown content={node.content} /> : null}
                            <Table>
                              <TableHeader>
                                <TableRow>
                                  {session ? <TableHead>状态</TableHead> : null}
                                  {session && shouldCompare ? <TableHead>我的状态</TableHead> : null}
                                  <TableHead>题目</TableHead>
                                  <TableHead>提交</TableHead>
                                  <TableHead>通过</TableHead>
                                  <TableHead>难度</TableHead>
                                </TableRow>
                              </TableHeader>
                              <TableBody>
                                {pids.map((pid, index) => {
                                  // `pdict` 是 `pid -> ProblemDoc`（题号/标题）；
                                  // `psdict` 是 `pid -> {rid, score, status, star}`（所看用户的做题状态），
                                  // `selfPsdict` 是自己的（`?uid=` 看他人时对照用），三者不要混用。
                                  const pdoc = pdict[String(pid)];
                                  if (!pdoc) {
                                    // `pdict` 外的缺失题号以 `*` 行占位（原版同款）。
                                    return (
                                      <TableRow key={`${node._id}-${pid}-${index}`}>
                                        {session ? <TableCell /> : null}
                                        {session && shouldCompare ? <TableCell /> : null}
                                        <TableCell>
                                          <span className="font-medium">*</span>
                                        </TableCell>
                                        <TableCell>*</TableCell>
                                        <TableCell>*</TableCell>
                                        <TableCell>*</TableCell>
                                      </TableRow>
                                    );
                                  }
                                  const pidStr = pdoc.pid ?? String(pid);
                                  const ps = psdict[pid];
                                  const selfPs = selfPsdict[pid];
                                  // 难度：`pdoc.difficulty` 为空时按提交/通过数估算，
                                  // 再空显示“（无）”（原版 `or` 链）。
                                  const difficulty =
                                    pdoc.difficulty ||
                                    estimateDifficulty(pdoc.nSubmit ?? 0, pdoc.nAccept ?? 0);
                                  return (
                                    <TableRow key={`${node._id}-${pid}-${index}`}>
                                      {session ? (
                                        <TableCell>
                                          {ps?.rid ? (
                                            <Link
                                              href={`/record/${ps.rid}`}
                                              className={statusLinkClassName(ps.status ?? 0)}
                                            >
                                              {shouldCompare
                                                ? statusShort(ps.status ?? 0)
                                                : statusText(ps.status ?? 0)}
                                            </Link>
                                          ) : null}
                                        </TableCell>
                                      ) : null}
                                      {session && shouldCompare ? (
                                        <TableCell>
                                          {selfPs?.rid ? (
                                            <Link
                                              href={`/record/${selfPs.rid}`}
                                              className={statusLinkClassName(selfPs.status ?? 0)}
                                            >
                                              {statusShort(selfPs.status ?? 0)}
                                            </Link>
                                          ) : null}
                                        </TableCell>
                                      ) : null}
                                      <TableCell>
                                        {linkable ? (
                                          <Link href={`/p/${encodeURIComponent(pidStr)}`} className="hover:underline">
                                            <b>{pidStr}</b>&nbsp;&nbsp;{pdoc.title}
                                          </Link>
                                        ) : (
                                          <span>
                                            <b>{pidStr}</b>&nbsp;&nbsp;{pdoc.title}
                                          </span>
                                        )}
                                        {pdoc.hidden ? (
                                          <span className="text-orange-500">（隐藏）</span>
                                        ) : null}
                                        {session ? (
                                          <span className="ml-2">
                                            <ProblemStarToggle
                                              pid={pidStr}
                                              starred={ps?.star ?? false}
                                              readOnly={shouldCompare}
                                            />
                                          </span>
                                        ) : null}
                                      </TableCell>
                                      <TableCell>{pdoc.nSubmit ?? 0}</TableCell>
                                      <TableCell>{pdoc.nAccept ?? 0}</TableCell>
                                      <TableCell>{difficulty ?? '（无）'}</TableCell>
                                    </TableRow>
                                  );
                                })}
                              </TableBody>
                            </Table>
                          </div>
                        </details>
                      </li>
                    );
                  })}
                </ol>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>{enrolled ? '进度' : '加入训练'}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {enrolled ? (
                <>
                  <div
                    className="h-2 overflow-hidden rounded-full bg-muted"
                    role="progressbar"
                    aria-valuenow={progress}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label="训练进度"
                  >
                    <div className="h-full bg-green-600" style={{ width: `${progress}%` }} />
                  </div>
                  <p className="text-sm text-muted-foreground">
                    完成 {doneNids.length}/{tdoc.dag.length} 节点 · {progress}%
                    {tsdoc.done ? ' · 已全部完成' : ''}
                  </p>
                  {ndict && Object.keys(ndict).length > 0 ? (
                    <dl className="space-y-1 text-sm">
                      {Object.entries(ndict).map(([nid, node]) => {
                        const ns = nsdict[nid];
                        const label = ns?.isDone
                          ? '完成'
                          : ns?.isProgress
                            ? '进行中'
                            : ns?.isOpen
                              ? '开放'
                              : '无效';
                        return (
                          <div key={nid} className="flex justify-between gap-2">
                            <dt className="text-muted-foreground">{node.title.split('\n')[0]}</dt>
                            <dd>{label}</dd>
                          </div>
                        );
                      })}
                    </dl>
                  ) : null}
                </>
              ) : session === null ? (
                <Button asChild className="w-full">
                  <Link href={`/login?redirect=${encodeURIComponent(`/training/${tdoc.docId}`)}`}>
                    登录后加入训练
                  </Link>
                </Button>
              ) : (
                <PostActionButton
                  path={`training/${tdoc.docId}`}
                  body={{ operation: 'enroll' }}
                  label="加入训练"
                  variant="default"
                  className="w-full"
                />
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>训练信息</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="space-y-1 text-sm">
                <div className="flex justify-between gap-2">
                  <dt className="text-muted-foreground">节点</dt>
                  <dd>{tdoc.dag.length} 个</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-muted-foreground">题目</dt>
                  <dd>{tdoc.dag.reduce((sum, node) => sum + (node.pids?.length ?? 0), 0)} 道</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-muted-foreground">置顶</dt>
                  <dd>{tdoc.pin ? '是' : '否'}</dd>
                </div>
              </dl>
              {canEdit ? (
                <Button asChild variant="outline" className="mt-3 w-full">
                  <Link href={`/training/${tdoc.docId}/files`}>训练文件</Link>
                </Button>
              ) : null}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
