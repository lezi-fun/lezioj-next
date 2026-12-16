import { pageSegment } from '@/lib/navigation';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { getRequestContext, getSession } from '@/lib/auth';
import {
  HydroError,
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
import { LoadErrorCard } from '@/components/load-error';
import { PermissionDenied } from '@/components/manage/permission-denied';
import { SolutionItem } from '@/components/solution/solution-detail';

// 带 sid 取数的动态页：Cache Components 下用 instant=false 允许阻塞式动态渲染。
export const instant = false;

/**
 * 单条题解（`problem_solution.html` 的 `sid` 分支 1:1）。
 * 原版：只渲染这一条题解，不显示分页，下方给“查看全部 N 条题解”回列表的链接。
 */
export default async function ProblemSolutionDetailPage({
  params,
}: {
  params: Promise<{ pid: string; sid: string }>;
}) {
  const { pid: segment, sid } = await params;
  const pid = pageSegment(segment);

  const session = await getSession();
  let raw: unknown = null;
  let loadError: unknown = null;
  try {
    raw = await getProblemSolutions(pid, { sid }, await getRequestContext());
  } catch (error) {
    loadError = error;
  }

  if (loadError) {
    if (loadError instanceof HydroError && loadError.status === 404) notFound();
    if (loadError instanceof HydroError && (loadError.status === 401 || loadError.status === 403)) {
      return (
        <PermissionDenied
          title="题解"
          hydroPage="problem_solution_detail（/p/:pid/solution/:sid）"
          requirement="PERM_VIEW_PROBLEM_SOLUTION（bit 15）或 PERM_VIEW_PROBLEM_SOLUTION_ACCEPT（bit 65）"
          note="本题尚未通过且当前账号没有查看题解的权限时，Hydro 原版同样拒绝访问；本站游客与注册用户默认都有查看权限。"
          backHref={`/p/${encodeURIComponent(pid)}/solution`}
          backLabel="返回题解列表"
        />
      );
    }
    const message = loadError instanceof HydroError ? loadError.message : '题解加载失败，请稍后重试。';
    return (
      <LoadErrorCard
        title="题解"
        message={message}
        backHref={`/p/${encodeURIComponent(pid)}/solution`}
        backLabel="返回题解列表"
      />
    );
  }

  if (isHydroRedirect(raw)) redirect(raw.url);
  const data = raw as ProblemSolutionsResponse;
  const pdoc = data.pdoc;
  const problemId = pdoc.pid || String(pdoc.docId);
  const psdocs = data.psdocs ?? [];
  if (psdocs.length === 0) notFound();
  const udict = data.udict ?? {};
  const pssdict = data.pssdict ?? {};
  const uid = session?._id ?? null;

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
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6">
              <Link
                href={`/p/${encodeURIComponent(problemId)}/solution`}
                className="block w-full text-center text-sm hover:underline"
              >
                查看全部 {data.pscount ?? psdocs.length} 条题解
              </Link>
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
            <Link href={`/p/${encodeURIComponent(problemId)}/solution`}>返回题解列表</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
