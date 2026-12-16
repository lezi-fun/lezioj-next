import { pageSegment } from '@/lib/navigation';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { getRequestContext, getSession } from '@/lib/auth';
import {
  HydroError,
  PERM_EDIT_PROBLEM,
  PERM_EDIT_PROBLEM_SELF,
  getProblemConfig,
  hasDomainPerm,
  isHydroRedirect,
  type ProblemConfigResponse,
} from '@/lib/hydro';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { LoadErrorCard } from '@/components/load-error';
import { PermissionDenied } from '@/components/manage/permission-denied';
import { ProblemConfigForm } from '@/components/problem/problem-config-form';

// 带 sid 取数的动态页：Cache Components 下用 instant=false 允许阻塞式动态渲染。
export const instant = false;

/**
 * 题目配置：`GET /p/:pid/config`（`ProblemConfigHandler`）。
 * 权限：题主有 `PERM_EDIT_PROBLEM_SELF` 即可，否则需 `PERM_EDIT_PROBLEM`
 *（`ProblemManageHandler.prepare`）。Hydro 侧校验，401/403 时按权限说明页展示。
 *
 * 注意：**这条路由没有 POST**。配置本身就是测试数据里的 `config.yaml`
 * 文件内容；保存 = 把改好的 YAML 当作 `config.yaml` 用
 * `operation=upload_file` 上传到 `/p/:pid/files`（原版 `ProblemConfig`
 * 编辑器的 `onSave` 同款做法）。引用题目（`reference` 非空）时
 * Hydro 抛 `ProblemIsReferencedError`，不可改配置。
 */
export default async function ProblemConfigPage({
  params,
}: {
  params: Promise<{ pid: string }>;
}) {
  const pid = pageSegment((await params).pid);
  const session = await getSession();

  let raw: unknown = null;
  let loadError: unknown = null;
  try {
    raw = await getProblemConfig(pid, await getRequestContext());
  } catch (error) {
    loadError = error;
  }

  if (loadError) {
    const forbidden =
      loadError instanceof HydroError && (loadError.status === 403 || loadError.status === 401);
    if (forbidden) {
      return (
        <PermissionDenied
          title={`题目配置 ${pid}`}
          hydroPage="problem_config（/p/:pid/config）"
          requirement="PERM_EDIT_PROBLEM（或题主的 PERM_EDIT_PROBLEM_SELF）"
          backHref={`/p/${encodeURIComponent(pid)}`}
          backLabel="返回题目详情"
        />
      );
    }
    if (loadError instanceof HydroError && loadError.status === 404) notFound();
    const message =
      loadError instanceof HydroError ? loadError.message : '题目配置加载失败，请稍后重试。';
    return (
      <LoadErrorCard
        title="题目配置"
        message={message}
        backHref={`/p/${encodeURIComponent(pid)}`}
        backLabel="返回题目详情"
      />
    );
  }

  if (isHydroRedirect(raw)) redirect(raw.url);
  const data = raw as ProblemConfigResponse;
  const pdoc = data.pdoc;
  const testdata = data.testdata ?? [];

  // 引用题目不可改配置（Hydro 在 get 里抛错；这里是防御性展示，pdoc 带 reference 时同样拦）。
  const reference = (pdoc as { reference?: unknown } | undefined)?.reference;
  const isOwner = session !== null && pdoc?.owner !== undefined && session._id === pdoc.owner;
  const canEdit =
    hasDomainPerm(session, PERM_EDIT_PROBLEM) ||
    (isOwner && hasDomainPerm(session, PERM_EDIT_PROBLEM_SELF));
  if (!canEdit) {
    return (
      <PermissionDenied
        title={`题目配置 ${pid}`}
        hydroPage="problem_config（/p/:pid/config）"
        requirement="PERM_EDIT_PROBLEM（或题主的 PERM_EDIT_PROBLEM_SELF）"
        backHref={`/p/${encodeURIComponent(pid)}`}
        backLabel="返回题目详情"
      />
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <Card>
        <CardHeader>
          <CardTitle>
            题目配置 {pdoc?.pid ?? pid}
          </CardTitle>
          <CardDescription>
            对应 Hydro 原版：problem_config（/p/:pid/config）
            {pdoc?.title ? ` · ${pdoc.title}` : ''} · 评测配置即测试数据里的 config.yaml
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {reference ? (
            <p role="alert" className="rounded-md bg-yellow-500/10 px-3 py-2 text-sm text-yellow-700 dark:text-yellow-400">
              这是另一道题目的引用副本，不可修改配置。请去原题修改。
            </p>
          ) : (
            <ProblemConfigForm
              pid={pid}
              initialYaml={data.config ?? ''}
              testdataNames={testdata.map((f) => f.name)}
            />
          )}
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline">
              <Link href={`/p/${encodeURIComponent(pid)}/files`}>题目文件（测试数据）</Link>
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
