import { ArrowLeft, Clock3, Cpu, Gauge } from 'lucide-react';
import { listReturnPath, loginHref, pageSegment, problemPath } from '@/lib/navigation';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { getRequestContext, getSession } from '@/lib/auth';
import {
  HydroError,
  PERM_EDIT_PROBLEM,
  PERM_EDIT_PROBLEM_SELF,
  PERM_REJUDGE_PROBLEM,
  PERM_VIEW_PROBLEM,
  getProblemDetail,
  hasDomainPerm,
  isContestOngoing,
  isHydroRedirect,
  type ProblemDetailResponse,
} from '@/lib/hydro';
import { statusShort } from '@/lib/status';
import { statementLangDisplay } from '@/lib/langs';
import { Markdown } from '@/components/markdown';
import { CopyMarkdownButton } from '@/components/problem/copy-markdown-button';
import { ProblemSubmitPanel } from '@/components/problem/problem-submit-panel';
import { ProblemRejudgeButton } from '@/components/problem/problem-rejudge-button';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

// 详情页带动态参数、按 sid 取数：Cache Components 下用 instant=false 允许阻塞式动态渲染。
export const instant = false;

/**
 * 选题面语言：Hydro 的 `activeLang` 默认是 `en`，但站内题面以中文为主，
 * 且 `statements` 里中英文是并列的两份。优先用中文（`zh`），没有中文时
 * 用 `activeLang`，再没有用第一份。1:1 校验时以该规则为准。
 */
function pickStatement(data: ProblemDetailResponse): { lang: string; content: string } | null {
  const statements = data.statements ?? [];
  if (statements.length === 0) return null;
  const zh = statements.find((s) => s.lang === 'zh');
  if (zh) return zh;
  const active = data.activeLang ? statements.find((s) => s.lang === data.activeLang) : undefined;
  return active ?? statements[0];
}

/**
 * 区间文案（原版 `problem-sidebar-information.html` 的时间/内存口径）：
 * min 与 max 相等时只显示一个值，否则显示 `min~max`；两者都没有时显示 `—`。
 */
function rangeText(min: number | undefined, max: number | undefined, unit: string): string {
  if (min === undefined && max === undefined) return '—';
  if (min !== undefined && max !== undefined && min !== max) return `${min}~${max} ${unit}`;
  return `${max ?? min} ${unit}`;
}

export default async function ProblemDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ pid: string }>;
  searchParams: Promise<{ tid?: string; from?: string }>;
}) {
  const pid = pageSegment((await params).pid);
  const sp = await searchParams;
  const tid = typeof sp.tid === 'string' ? sp.tid : undefined;
  const listPath = listReturnPath(sp.from, '/p');

  // 注意：`redirect()` 靠抛错实现，不能放在 try/catch 里（会被当成普通
  // 异常吞掉），所以先取数、再在 try 外判断重定向。
  let raw: unknown = null;
  let loadError: unknown = null;
  try {
    raw = await getProblemDetail(pid, await getRequestContext(), tid);
  } catch (error) {
    loadError = error;
  }
  if (loadError) {
    if (loadError instanceof HydroError && loadError.status === 404) notFound();
    const message =
      loadError instanceof HydroError ? loadError.message : '题目加载失败，请稍后重试。';
    return (
      <div className="mx-auto max-w-6xl px-4 py-10">
        <Card>
          <CardHeader>
            <CardTitle>题目加载失败</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">{message}</p>
            <Button asChild variant="outline">
              <Link href={listPath}>返回题目列表</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }
  // Hydro JSON 模式的重定向是 200 + {"url": ...}，按重定向处理。
  if (isHydroRedirect(raw)) redirect(raw.url);
  const data = raw as ProblemDetailResponse;

  const pdoc = data.pdoc;
  if (!pdoc) notFound();
  const problemId = pdoc.pid || String(pdoc.docId);
  const config = typeof pdoc.config === 'object' && pdoc.config !== null ? pdoc.config : null;
  const langs = config?.langs ?? [];
  const statement = pickStatement(data);
  const psdoc = data.psdoc ?? null;

  // 侧边栏权限分档（P1/P2）：以服务端会话权限为准，不在前端硬编。
  // 位检查只用于导航显隐，不代替 Hydro 侧校验（见 hydro.ts 的说明）；
  // 无权限用户看不到管理员操作入口。
  const session = await getSession();
  const isOwner = session !== null && pdoc.owner !== undefined && session._id === pdoc.owner;
  const canEdit =
    hasDomainPerm(session, PERM_EDIT_PROBLEM) ||
    (isOwner && hasDomainPerm(session, PERM_EDIT_PROBLEM_SELF));
  const canRejudge = hasDomainPerm(session, PERM_REJUDGE_PROBLEM);
  const canViewFiles = hasDomainPerm(session, PERM_VIEW_PROBLEM);
  // 引用题目（reference 非空）不可改判题配置（原版侧栏同款判断；
  // 配置页本身也会拦）。ProblemDoc 类型里没有 reference 字段，
  // 按 config 页的做法宽松读取。
  const reference = (pdoc as unknown as { reference?: unknown }).reference;
  const isReference = reference !== null && reference !== undefined;

  const homework = data.tdoc?.rule === 'homework';
  const backHref = tid
    ? homework
      ? `/homework/${encodeURIComponent(tid)}`
      : `/contest/${encodeURIComponent(tid)}/problems`
    : listPath;
  const backLabel = tid ? (homework ? '返回作业' : '返回比赛题目') : '返回题目列表';
  const records = new URLSearchParams({ pid: problemId });
  if (tid) {
    records.set('tid', tid);
    if (session) records.set('uidOrName', String(session._id));
  }
  const active =
    (!data.mode || data.mode === 'contest') &&
    (!data.tdoc || isContestOngoing(data.tdoc, data.tsdoc));
  const canSubmit = config && langs.length && (!tid || active);
  const tabs = [
    ...(!tid
      ? [
          {
            label: '题解',
            href: `/p/${encodeURIComponent(problemId)}/solution`,
            count: data.solutionCount,
          },
        ]
      : []),
    { label: tid ? '我的提交' : '提交记录', href: `/record?${records}`, count: undefined },
    ...(!tid
      ? [
          {
            label: '讨论',
            href: `/discussion/node/problem/${pdoc.docId}`,
            count: data.discussionCount,
          },
        ]
      : []),
  ];

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:py-8">
      <Link
        href={backHref}
        className="mb-5 inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-primary"
      >
        <ArrowLeft size={16} aria-hidden /> {backLabel}
      </Link>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_270px]">
        <div className="min-w-0 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0 flex-1 basis-64 space-y-3">
              {tid && (
                <p className="text-sm font-medium text-primary">
                  {data.tdoc?.title || '比赛或作业'}
                </p>
              )}
              <h1 className="text-2xl font-bold tracking-tight [overflow-wrap:anywhere] sm:text-3xl">
                <span className="mr-3 font-mono text-primary">{problemId}</span>
                {pdoc.title}
              </h1>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted-foreground [&>span]:inline-flex [&>span]:items-center [&>span]:gap-1.5">
                {config && (
                  <>
                    <span>
                      <Clock3 size={15} aria-hidden />
                      {rangeText(config.timeMin, config.timeMax, 'ms')}
                    </span>
                    <span>
                      <Cpu size={15} aria-hidden />
                      {rangeText(config.memoryMin, config.memoryMax, 'MB')}
                    </span>
                  </>
                )}
                {pdoc.difficulty != null && (
                  <span>
                    <Gauge size={15} aria-hidden />
                    难度 {pdoc.difficulty}
                  </span>
                )}
                {psdoc?.rid && (
                  <Link
                    className="font-medium text-primary hover:underline"
                    href={`/record/${psdoc.rid}`}
                  >
                    {statusShort(psdoc.status ?? 0)} · {psdoc.score ?? 0} 分
                  </Link>
                )}
              </div>
            </div>
            {tid && data.mode === 'correction' ? (
              <Button asChild variant="outline">
                <Link href={problemPath(problemId)}>前往题库练习</Link>
              </Button>
            ) : !canSubmit ? (
              <span className="text-sm text-muted-foreground">
                {tid && config && langs.length ? '当前阶段不可提交' : '本题暂不可提交'}
              </span>
            ) : !session ? (
              <Button asChild className="min-h-11">
                <Link href={loginHref(problemPath(problemId, tid, true))}>登录后提交</Link>
              </Button>
            ) : (
              <ProblemSubmitPanel
                key={`${problemId}:${tid ?? ''}`}
                pid={problemId}
                langs={langs}
                defaultLang={
                  langs.includes('cc') ? 'cc' : langs.includes('py.py3') ? 'py.py3' : langs[0]
                }
                tid={tid}
              />
            )}
          </div>

          <nav
            aria-label="题目页签"
            className="flex gap-1 overflow-x-auto border-b text-sm whitespace-nowrap"
          >
            <span
              aria-current="page"
              className="border-b-2 border-primary px-3 py-2.5 font-semibold text-primary"
            >
              题目描述
            </span>
            {tabs.map(({ label, href, count }) => (
              <Link
                key={label}
                href={href}
                className="px-3 py-2.5 text-muted-foreground hover:text-primary"
              >
                {label}
                {count !== undefined && (
                  <span className="ml-1.5 rounded-full bg-muted px-1.5 py-0.5 text-xs">
                    {count}
                  </span>
                )}
              </Link>
            ))}
          </nav>

          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <CardTitle>
                  题目描述{statement ? `（${statementLangDisplay(statement.lang)}）` : ''}
                </CardTitle>
                {statement && <CopyMarkdownButton content={statement.content} />}
              </div>
            </CardHeader>
            <CardContent>
              {statement ? (
                <Markdown content={statement.content} samplePairing />
              ) : (
                <p className="text-sm text-muted-foreground">该题目暂无题面。</p>
              )}
            </CardContent>
          </Card>

          {config === null ? (
            <Card>
              <CardHeader>
                <CardTitle>无法提交</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground">判题配置有误，请联系管理员。</p>
              </CardContent>
            </Card>
          ) : null}

          <div>
            <Button asChild variant="outline">
              <Link href={backHref}>{backLabel}</Link>
            </Button>
          </div>
        </div>

        {/* 题目侧边栏（P1/P2）：信息栏在上、操作区在下。
            原版 `partials/problem_sidebar_normal.html`：信息栏字段见
            `partials/problem-sidebar-information.html`；操作区里文件入口
            按 PERM_VIEW_PROBLEM 权限显隐，编辑/判题配置只给
            题主（+PERM_EDIT_PROBLEM_SELF）或 PERM_EDIT_PROBLEM，
            判题配置另要求非引用题；重判全部提交只给 PERM_REJUDGE_PROBLEM。
            （原版在详情页不渲染信息栏，这里按任务要求放侧边栏顶部。） */}
        <aside className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>题目信息</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="space-y-2 text-sm">
                <div className="flex justify-between gap-4">
                  <dt className="text-muted-foreground">ID</dt>
                  <dd>{pdoc.docId}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-muted-foreground">时间限制</dt>
                  <dd>{rangeText(config?.timeMin, config?.timeMax, 'ms')}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-muted-foreground">内存限制</dt>
                  <dd>{rangeText(config?.memoryMin, config?.memoryMax, 'MB')}</dd>
                </div>
                {config?.count != null && (
                  <div className="flex justify-between gap-4">
                    <dt className="text-muted-foreground">测试点</dt>
                    <dd>{config.count}</dd>
                  </div>
                )}
                {!tid && (
                  <>
                    <div className="flex justify-between gap-4">
                      <dt className="text-muted-foreground">难度</dt>
                      <dd>{pdoc.difficulty ?? '—'}</dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="text-muted-foreground">标签</dt>
                      <dd className="text-right">
                        {(pdoc.tag ?? []).length > 0 ? (pdoc.tag ?? []).join(', ') : '—'}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="text-muted-foreground">提交数</dt>
                      <dd>
                        <Link
                          href={`/record?${records}`}
                          className="text-primary underline-offset-4 hover:underline"
                        >
                          {pdoc.nSubmit ?? 0}
                        </Link>
                      </dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="text-muted-foreground">通过数</dt>
                      <dd>{pdoc.nAccept ?? 0}</dd>
                    </div>
                  </>
                )}
                {data.udoc && (
                  <div className="flex justify-between gap-4">
                    <dt className="text-muted-foreground">出题人</dt>
                    <dd>
                      {data.udoc._id ? (
                        <Link
                          href={`/user/${data.udoc._id}`}
                          className="text-primary underline-offset-4 hover:underline"
                        >
                          {data.udoc.uname}
                        </Link>
                      ) : (
                        data.udoc.uname
                      )}
                    </dd>
                  </div>
                )}
              </dl>
            </CardContent>
          </Card>

          {!tid && (canViewFiles || canEdit || canRejudge) ? (
            <Card>
              <CardHeader>
                <CardTitle>操作</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {canViewFiles ? (
                  <Button asChild variant="outline" className="w-full justify-start">
                    <Link href={`/p/${encodeURIComponent(problemId)}/files`}>题目文件</Link>
                  </Button>
                ) : null}
                {canEdit && (
                  <div className="space-y-2 border-t pt-2">
                    <Button asChild variant="outline" className="w-full justify-start">
                      <Link href={`/p/${encodeURIComponent(problemId)}/edit`}>编辑题目</Link>
                    </Button>
                    {!isReference && (
                      <Button asChild variant="outline" className="w-full justify-start">
                        <Link href={`/p/${encodeURIComponent(problemId)}/config`}>判题配置</Link>
                      </Button>
                    )}
                  </div>
                )}
                {canRejudge && (
                  <div className="border-t pt-2">
                    <ProblemRejudgeButton pid={problemId} />
                  </div>
                )}
              </CardContent>
            </Card>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
