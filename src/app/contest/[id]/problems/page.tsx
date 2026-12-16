import { problemPath } from '@/lib/navigation';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getRequestContext, getSession } from '@/lib/auth';
import {
  HydroError,
  getAlphabeticId,
  getContestProblems,
  isContestOngoing,
  isHydroRedirect,
  type ContestProblemListResponse,
} from '@/lib/hydro';
import { statusShort, statusCategory } from '@/lib/status';
import { langDisplay } from '@/lib/langs';
import { formatMemoryKB } from '@/lib/format';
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
import { LoadErrorCard } from '@/components/load-error';
import { ClarificationForm } from '@/components/contest/clarification-form';

// 带 sid 取数的动态页：Cache Components 下用 instant=false 允许阻塞式动态渲染。
export const instant = false;

export default async function ContestProblemsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: tid } = await params;
  const session = await getSession();

  let raw: unknown = null;
  let loadError: unknown = null;
  try {
    raw = await getContestProblems(tid, await getRequestContext());
  } catch (error) {
    loadError = error;
  }

  if (loadError) {
    const message =
      loadError instanceof HydroError ? loadError.message : '题目列表加载失败，请稍后重试。';
    return (
      <LoadErrorCard
        title="比赛题目"
        message={message}
        backHref={`/contest/${tid}`}
        backLabel="返回比赛详情"
      />
    );
  }

  // Hydro JSON 模式的重定向是 200 + {"url": ...}，不是 302（见 record 页同款处理）。
  if (isHydroRedirect(raw)) redirect(raw.url);
  const data = raw as ContestProblemListResponse;
  const tdoc = data.tdoc;
  if (!tdoc) {
    return (
      <LoadErrorCard
        title="比赛题目"
        message="Hydro 未返回比赛数据，请稍后重试。"
        backHref={`/contest/${tid}`}
        backLabel="返回比赛详情"
      />
    );
  }

  const tsdoc = data.tsdoc ?? null;
  const pdict = data.pdict ?? {};
  const psdict = data.psdict ?? {};
  const rdict = data.rdict ?? {};
  const udict = data.udict ?? {};
  const rdocs = data.rdocs ?? [];
  const tcdocs = data.tcdocs ?? [];
  const showScore = Boolean(data.showScore);
  const correction = data.correction ?? {};
  const hasCorrection = Object.keys(correction).length > 0;
  const canViewRecord = data.canViewRecord !== false;
  const ongoing = isContestOngoing(tdoc, tsdoc);
  const problemTitles: Record<string, string> = {};
  for (const [pid, pdoc] of Object.entries(pdict)) problemTitles[pid] = pdoc.title;

  function timeLimit(pdoc: (typeof pdict)[string] | undefined): string {
    if (!pdoc || typeof pdoc.config !== 'object' || !pdoc.config) return '—';
    const { timeMin, timeMax } = pdoc.config;
    if (timeMin === undefined || timeMax === undefined) return '—';
    return timeMin === timeMax ? `${timeMax}ms` : `${timeMin}~${timeMax}ms`;
  }

  function memoryLimit(pdoc: (typeof pdict)[string] | undefined): string {
    if (!pdoc || typeof pdoc.config !== 'object' || !pdoc.config) return '—';
    const { memoryMin, memoryMax } = pdoc.config;
    if (memoryMin === undefined || memoryMax === undefined) return '—';
    return memoryMin === memoryMax ? `${memoryMax}MiB` : `${memoryMin}~${memoryMax}MiB`;
  }

  function subjectText(subject: number | undefined): string {
    if (subject === 0) return '综合问题';
    if (subject === -1) return '技术问题';
    if (subject !== undefined) {
      const index = tdoc.pids.indexOf(subject);
      const title = pdict[String(subject)]?.title ?? '';
      return index >= 0 ? `${getAlphabeticId(index)}. ${title}` : `题目 ${subject}`;
    }
    return '综合问题';
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight">
          <Link href={`/contest/${tdoc.docId}`} className="hover:underline">
            {tdoc.title}
          </Link>{' '}
          — 题目列表
        </h1>
        {tdoc.duration ? (
          <p className="mt-1 text-sm text-muted-foreground">
            限时参赛的比赛：个人计时从首次打开本页开始，须在 {tdoc.duration} 小时内完成。
          </p>
        ) : null}
      </div>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                {session ? <TableHead>状态</TableHead> : null}
                {hasCorrection ? <TableHead>修正</TableHead> : <TableHead className="hidden sm:table-cell">上次提交</TableHead>}
                {showScore ? <TableHead className="text-right">满分</TableHead> : null}
                <TableHead>题目</TableHead>
                <TableHead className="text-right">操作</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {tdoc.pids.map((pid, index) => {
                const pdoc = pdict[String(pid)];
                const psdoc = psdict[String(pid)];
                const rdoc = psdoc?.rid ? rdict[psdoc.rid] : undefined;
                const letter = getAlphabeticId(index);
                const pidStr = pdoc?.pid || String(pid);
                const corr = correction[String(pid)];
                const corrRdoc = corr?.rid ? rdict[corr.rid] : undefined;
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
                    {hasCorrection ? (
                      <TableCell>
                        {corrRdoc ? (
                          <Link href={`/record/${corr.rid}`} className="hover:underline">
                            {statusShort(corrRdoc.status)}
                          </Link>
                        ) : (
                          '—'
                        )}
                      </TableCell>
                    ) : (
                      <TableCell className="hidden text-sm text-muted-foreground sm:table-cell">
                        {rdoc?.judgeAt ? new Date(rdoc.judgeAt).toLocaleString('zh-CN') : '—'}
                      </TableCell>
                    )}
                    {showScore ? <TableCell className="text-right">{tdoc.score?.[String(pid)] ?? 100}</TableCell> : null}
                    <TableCell>
                      <span className="font-medium">{letter}.</span>{' '}
                      <Link href={problemPath(pidStr, tdoc.docId)} className="hover:underline">
                        {pdoc?.title ?? `题目 ${pid}`}
                      </Link>
                      {pdoc ? (
                        <span className="ml-2 text-xs text-muted-foreground">
                          {timeLimit(pdoc)} · {memoryLimit(pdoc)}
                        </span>
                      ) : null}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button asChild variant="outline" size="sm">
                        {ongoing ? (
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
        </CardContent>
      </Card>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>提交记录</CardTitle>
          <CardDescription>
            {!canViewRecord
              ? '按比赛规则，当前无法查看提交详情。'
              : '比赛内的提交（未结束时他人记录按原版投影脱敏）。'}
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {!canViewRecord ? (
            <p className="px-6 py-8 text-center text-muted-foreground">当前无法查看提交详情。</p>
          ) : rdocs.length === 0 ? (
            <p className="px-6 py-8 text-center text-muted-foreground">暂无提交。</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>状态</TableHead>
                  <TableHead>题目</TableHead>
                  <TableHead>提交者</TableHead>
                  <TableHead>语言</TableHead>
                  <TableHead className="text-right">时间</TableHead>
                  <TableHead className="text-right">内存</TableHead>
                  <TableHead className="text-right">提交时间</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rdocs.map((rdoc) => (
                  <TableRow key={rdoc._id}>
                    <TableCell>
                      <Link
                        href={`/record/${rdoc._id}`}
                        className={
                          statusCategory(rdoc.status) === 'pass'
                            ? 'font-medium text-green-600 hover:underline dark:text-green-400'
                            : statusCategory(rdoc.status) === 'fail'
                              ? 'font-medium text-red-600 hover:underline dark:text-red-400'
                              : 'hover:underline'
                        }
                      >
                        {statusShort(rdoc.status)}
                      </Link>
                    </TableCell>
                    <TableCell className="font-mono">
                      <Link href={problemPath(rdoc.pid, tdoc.docId)} className="hover:underline">
                        {rdoc.pid}
                      </Link>
                    </TableCell>
                    <TableCell>{udict[String(rdoc.uid)]?.uname ?? String(rdoc.uid)}</TableCell>
                    <TableCell className="font-mono text-sm">{langDisplay(rdoc.lang)}</TableCell>
                    <TableCell className="text-right">{rdoc.time} ms</TableCell>
                    <TableCell className="text-right">{formatMemoryKB(rdoc.memory)}</TableCell>
                    <TableCell className="text-right text-sm text-muted-foreground">
                      {rdoc.judgeAt ? new Date(rdoc.judgeAt).toLocaleString('zh-CN') : '—'}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>澄清</CardTitle>
            <CardDescription>向比赛管理员提问（回复由管理员在管理页操作，见 README“还剩什么”）。</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {tcdocs.length === 0 ? (
              <p className="text-sm text-muted-foreground">暂无澄清。</p>
            ) : (
              <ul className="space-y-3">
                {tcdocs.map((tcdoc) => (
                  <li key={tcdoc._id ?? `${tcdoc.subject}-${tcdoc.owner}`} className="text-sm">
                    <p className="font-medium">{subjectText(tcdoc.subject)}</p>
                    <p className="text-muted-foreground">{tcdoc.content}</p>
                    <p className="text-xs text-muted-foreground">
                      {tcdoc.owner !== undefined ? (udict[String(tcdoc.owner)]?.uname ?? String(tcdoc.owner)) : ''}
                    </p>
                  </li>
                ))}
              </ul>
            )}
            {tsdoc?.attend && ongoing ? (
              <ClarificationForm tid={tdoc.docId} tdoc={tdoc} problemTitles={problemTitles} />
            ) : null}
          </CardContent>
        </Card>
        <div className="space-y-4">
          <Button asChild variant="outline">
            <Link href={`/contest/${tdoc.docId}`}>返回比赛详情</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href={`/contest/${tdoc.docId}/scoreboard`}>查看榜单</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
