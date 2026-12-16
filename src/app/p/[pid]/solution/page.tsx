import { pageSegment } from '@/lib/navigation';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { getRequestContext, getSession } from '@/lib/auth';
import {
  HydroError,
  PERM_CREATE_PROBLEM_SOLUTION,
  PERM_DELETE_PROBLEM_SOLUTION,
  PERM_DELETE_PROBLEM_SOLUTION_REPLY,
  PERM_DELETE_PROBLEM_SOLUTION_REPLY_SELF,
  PERM_DELETE_PROBLEM_SOLUTION_SELF,
  PERM_EDIT_PROBLEM_SOLUTION_REPLY_SELF,
  PERM_EDIT_PROBLEM_SOLUTION_SELF,
  PERM_REPLY_PROBLEM_SOLUTION,
  PERM_VOTE_PROBLEM_SOLUTION,
  getProblemSolutions,
  hasDomainPerm,
  isHydroRedirect,
  type ProblemSolutionsResponse,
} from '@/lib/hydro';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Markdown } from '@/components/markdown';
import { Pagination } from '@/components/pagination';
import { LoadErrorCard } from '@/components/load-error';
import { PermissionDenied } from '@/components/manage/permission-denied';
import { SolutionItem } from '@/components/solution/solution-detail';
import { SolutionComposer } from '@/components/solution/solution-forms';

// 带 sid 取数的动态页：Cache Components 下用 instant=false 允许阻塞式动态渲染。
export const instant = false;

/**
 * 题解列表（`problem_solution.html` 1:1）。
 *
 * 原版规则（`handler/problem.ts` 的 `ProblemSolutionHandler.get`）：
 * 列表按票数倒序（`model/solution.ts` 固定 `.sort({vote: -1})`，无排序参数）；
 * 每页 20 条（`pagination.solution` 默认值）；比赛内（`?tid=`）不显示题解，
 * 直接抛 `PermissionError`。查看权限见 `src/lib/hydro.ts` 的题解权限注释。
 */
export default async function ProblemSolutionListPage({
  params,
  searchParams,
}: {
  params: Promise<{ pid: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  const pid = pageSegment((await params).pid);
  const sp = await searchParams;
  const page = Math.max(1, Number.parseInt(sp.page ?? '1', 10) || 1);

  const session = await getSession();
  let raw: unknown = null;
  let loadError: unknown = null;
  try {
    raw = await getProblemSolutions(pid, { page }, await getRequestContext());
  } catch (error) {
    loadError = error;
  }

  if (loadError) {
    if (loadError instanceof HydroError && loadError.status === 404) notFound();
    if (loadError instanceof HydroError && (loadError.status === 401 || loadError.status === 403)) {
      return (
        <PermissionDenied
          title="题解"
          hydroPage="problem_solution（/p/:pid/solution）"
          requirement="PERM_VIEW_PROBLEM_SOLUTION（bit 15）或 PERM_VIEW_PROBLEM_SOLUTION_ACCEPT（bit 65）"
          note="本题尚未通过且当前账号没有查看题解的权限时，Hydro 原版同样拒绝访问；本站游客与注册用户默认都有查看权限。比赛内的题目不显示题解。"
          backHref={`/p/${encodeURIComponent(pid)}`}
          backLabel="返回题目"
        />
      );
    }
    const message = loadError instanceof HydroError ? loadError.message : '题解加载失败，请稍后重试。';
    return (
      <LoadErrorCard
        title="题解"
        message={message}
        backHref={`/p/${encodeURIComponent(pid)}`}
        backLabel="返回题目"
      />
    );
  }

  if (isHydroRedirect(raw)) redirect(raw.url);
  const data = raw as ProblemSolutionsResponse;
  const pdoc = data.pdoc;
  const problemId = pdoc.pid || String(pdoc.docId);
  const psdocs = data.psdocs ?? [];
  const udict = data.udict ?? {};
  const pssdict = data.pssdict ?? {};
  const uid = session?._id ?? null;

  const canCreate = hasDomainPerm(session, PERM_CREATE_PROBLEM_SOLUTION);
  const canVote = hasDomainPerm(session, PERM_VOTE_PROBLEM_SOLUTION);
  const canReply = hasDomainPerm(session, PERM_REPLY_PROBLEM_SOLUTION);
  const ownerUdoc = udict[String(pdoc.owner)];

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>{data.pscount ?? psdocs.length} 条题解</CardTitle>
            </CardHeader>
            <CardContent>
              {canCreate && session ? (
                <div className="mb-6">
                  <SolutionComposer pid={problemId} uname={session.uname} />
                </div>
              ) : session === null ? (
                <p className="mb-6 text-sm text-muted-foreground">
                  <Link
                    href={`/login?redirect=${encodeURIComponent(`/p/${encodeURIComponent(problemId)}/solution`)}`}
                    className="text-primary hover:underline"
                  >
                    登录后发表题解
                  </Link>
                </p>
              ) : (
                <p className="mb-6 text-sm text-muted-foreground">
                  当前账号没有发表题解的权限（须 PERM_CREATE_PROBLEM_SOLUTION）。
                </p>
              )}
              {psdocs.length === 0 ? (
                <p className="py-4 text-center text-sm text-muted-foreground">目前还没有题解...</p>
              ) : (
                <ul>
                  {psdocs.map((psdoc) => (
                    <SolutionItem
                      key={psdoc._id}
                      pid={problemId}
                      psdoc={psdoc}
                      udict={udict}
                      userVote={pssdict[psdoc._id]?.vote ?? 0}
                      uid={uid}
                      canVote={canVote}
                      canReply={canReply}
                      canEditSelf={hasDomainPerm(session, PERM_EDIT_PROBLEM_SOLUTION_SELF)}
                      canDeleteSelf={hasDomainPerm(session, PERM_DELETE_PROBLEM_SOLUTION_SELF)}
                      canDelete={hasDomainPerm(session, PERM_DELETE_PROBLEM_SOLUTION)}
                      canEditReplySelf={hasDomainPerm(session, PERM_EDIT_PROBLEM_SOLUTION_REPLY_SELF)}
                      canDeleteReplySelf={hasDomainPerm(session, PERM_DELETE_PROBLEM_SOLUTION_REPLY_SELF)}
                      canDeleteReply={hasDomainPerm(session, PERM_DELETE_PROBLEM_SOLUTION_REPLY)}
                      contentNode={<Markdown content={psdoc.content} />}
                      replyContentNodes={Object.fromEntries(
                        (psdoc.reply ?? []).map((reply) => [reply._id, <Markdown key={reply._id} content={reply.content} />]),
                      )}
                    />
                  ))}
                </ul>
              )}
              <Pagination
                page={data.page ?? page}
                totalPages={data.pcount ?? 1}
                basePath={`/p/${encodeURIComponent(problemId)}/solution`}
                className="mt-6"
              />
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>题目</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <p>
                <Link href={`/p/${encodeURIComponent(problemId)}`} className="font-medium hover:underline">
                  {problemId} · {pdoc.title}
                </Link>
              </p>
              <ul className="flex gap-4 text-muted-foreground">
                <li>提交 {pdoc.nSubmit ?? 0}</li>
                <li>通过 {pdoc.nAccept ?? 0}</li>
                {pdoc.difficulty !== null && pdoc.difficulty !== undefined ? <li>难度 {pdoc.difficulty}</li> : null}
              </ul>
              {ownerUdoc ? (
                <p className="text-muted-foreground">
                  出题人{' '}
                  <Link href={`/user/${ownerUdoc._id}`} className="hover:underline">
                    {ownerUdoc.uname}
                  </Link>
                </p>
              ) : null}
            </CardContent>
          </Card>
          <Button asChild variant="outline" className="w-full">
            <Link href={`/p/${encodeURIComponent(problemId)}`}>返回题目</Link>
          </Button>
          <Button asChild variant="outline" className="w-full">
            <Link href="/p">返回题目列表</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
