import { pageSegment } from '@/lib/navigation';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { getRequestContext, getSession } from '@/lib/auth';
import {
  HydroError,
  PERM_EDIT_PROBLEM,
  PERM_EDIT_PROBLEM_SELF,
  getProblemFiles,
  hasDomainPerm,
  isHydroRedirect,
  type ProblemFilesResponse,
} from '@/lib/hydro';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { LoadErrorCard } from '@/components/load-error';
import { PermissionDenied } from '@/components/manage/permission-denied';
import { ProblemFiles } from '@/components/problem/problem-files';

// 带 sid 取数的动态页：Cache Components 下用 instant=false 允许阻塞式动态渲染。
export const instant = false;

/**
 * 题目文件：`GET /p/:pid/files`（`ProblemFilesHandler`）。
 * 权限：路由要求 `PERM_VIEW_PROBLEM`；改动（上传/重命名/删除/生成）
 * 须题主（`PERM_EDIT_PROBLEM_SELF`）或 `PERM_EDIT_PROBLEM`
 *（`ProblemFilesHandler.post`）。Hydro 侧校验，401/403 时按权限说明页展示。
 * 比赛中的题目会抛 `ContestNotEndedError`；引用题目（`reference` 非空）
 * 只读展示，不可改文件。
 */
export default async function ProblemFilesPage({
  params,
}: {
  params: Promise<{ pid: string }>;
}) {
  const pid = pageSegment((await params).pid);
  const session = await getSession();

  let raw: unknown = null;
  let loadError: unknown = null;
  try {
    raw = await getProblemFiles(pid, await getRequestContext());
  } catch (error) {
    loadError = error;
  }

  if (loadError) {
    const forbidden =
      loadError instanceof HydroError && (loadError.status === 403 || loadError.status === 401);
    if (forbidden) {
      return (
        <PermissionDenied
          title={`题目文件 ${pid}`}
          hydroPage="problem_files（/p/:pid/files）"
          requirement="PERM_VIEW_PROBLEM（改动须 PERM_EDIT_PROBLEM 或题主的 PERM_EDIT_PROBLEM_SELF）"
          backHref={`/p/${encodeURIComponent(pid)}`}
          backLabel="返回题目详情"
        />
      );
    }
    if (loadError instanceof HydroError && loadError.status === 404) notFound();
    const message =
      loadError instanceof HydroError ? loadError.message : '题目文件加载失败，请稍后重试。';
    return (
      <LoadErrorCard
        title="题目文件"
        message={message}
        backHref={`/p/${encodeURIComponent(pid)}`}
        backLabel="返回题目详情"
      />
    );
  }

  if (isHydroRedirect(raw)) redirect(raw.url);
  const data = raw as ProblemFilesResponse;
  const pdoc = data.pdoc;
  const testdata = data.testdata ?? [];
  const additionalFile = data.additional_file ?? [];
  const reference = data.reference ?? null;

  const isOwner = session !== null && pdoc?.owner !== undefined && session._id === pdoc.owner;
  const canEdit =
    !reference &&
    (hasDomainPerm(session, PERM_EDIT_PROBLEM) ||
      (isOwner && hasDomainPerm(session, PERM_EDIT_PROBLEM_SELF)));

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <Card>
        <CardHeader>
          <CardTitle>
            题目文件 {pdoc?.pid ?? pid}
          </CardTitle>
          <CardDescription>
            对应 Hydro 原版：problem_files（/p/:pid/files）
            {pdoc?.title ? ` · ${pdoc.title}` : ''}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {reference && (
            <p className="rounded-md bg-yellow-500/10 px-3 py-2 text-sm text-yellow-700 dark:text-yellow-400">
              这是另一道题目（{reference.domainId}/{reference.pid}）的引用副本，文件只读，不可修改。
            </p>
          )}
          {!canEdit && !reference && (
            <p className="text-sm text-muted-foreground">
              当前账号无编辑权限，仅可查看与下载文件（测试数据下载另须 PERM_READ_PROBLEM_DATA，题主除外）。
            </p>
          )}
          <ProblemFiles
            pid={pid}
            testdata={testdata}
            additionalFile={additionalFile}
            canEdit={canEdit}
          />
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline">
              <Link href={`/p/${encodeURIComponent(pid)}/config`}>题目配置（config.yaml）</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href={`/p/${encodeURIComponent(pid)}/edit`}>编辑题目</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href={`/p/${encodeURIComponent(pid)}`}>返回题目详情</Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
