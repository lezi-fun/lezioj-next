import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { getRequestContext, getSession } from '@/lib/auth';
import {
  HydroError,
  PERM_CREATE_PROBLEM,
  PRIV_EDIT_SYSTEM,
  getProblemImportHydro,
  hasDomainPerm,
  hasPriv,
  isHydroRedirect,
} from '@/lib/hydro';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { LoadErrorCard } from '@/components/load-error';
import { PermissionDenied } from '@/components/manage/permission-denied';
import { ProblemImportForm } from '@/components/problem/problem-import-form';

// 带 sid 取数的动态页：Cache Components 下用 instant=false 允许阻塞式动态渲染。
export const instant = false;

/**
 * 从 Hydro 导入题目：`GET /problem/import/hydro`
 *（`ProblemImportHydroHandler`）。权限：路由要求 `PERM_CREATE_PROBLEM`
 *（bit 4）；`keepUser`（保留原作者）另须 `PRIV_EDIT_SYSTEM`。
 * Hydro 侧校验，401/403 时按权限说明页展示；游客回重定向 JSON，跳登录页。
 * 导入本身是 multipart POST（文件 + keepUser / preferredPrefix / hidden），
 * 见 `ProblemImportForm`。
 */
export default async function ProblemImportHydroPage() {
  const session = await getSession();

  let raw: unknown = null;
  let loadError: unknown = null;
  try {
    raw = await getProblemImportHydro(await getRequestContext());
  } catch (error) {
    loadError = error;
  }

  if (loadError) {
    const forbidden =
      loadError instanceof HydroError && (loadError.status === 403 || loadError.status === 401);
    if (forbidden) {
      return (
        <PermissionDenied
          title="从 Hydro 导入题目"
          hydroPage="problem_import_hydro（/problem/import/hydro）"
          requirement="PERM_CREATE_PROBLEM（bit 4）"
          backHref="/p"
          backLabel="返回题目列表"
        />
      );
    }
    if (loadError instanceof HydroError && loadError.status === 404) notFound();
    const message =
      loadError instanceof HydroError ? loadError.message : '导入题目页加载失败，请稍后重试。';
    return <LoadErrorCard title="从 Hydro 导入题目" message={message} backHref="/p" backLabel="返回题目列表" />;
  }

  if (isHydroRedirect(raw)) redirect(raw.url);

  if (!hasDomainPerm(session, PERM_CREATE_PROBLEM)) {
    return (
      <PermissionDenied
        title="从 Hydro 导入题目"
        hydroPage="problem_import_hydro（/problem/import/hydro）"
        requirement="PERM_CREATE_PROBLEM（bit 4）"
        backHref="/p"
        backLabel="返回题目列表"
      />
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <Card>
        <CardHeader>
          <CardTitle>从 Hydro 导入题目</CardTitle>
          <CardDescription>
            对应 Hydro 原版：problem_import_hydro（/problem/import/hydro）·
            导入在后台继续跑，失败时 Hydro 会给操作者发站内信
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ProblemImportForm canKeepUser={hasPriv(session, PRIV_EDIT_SYSTEM)} />
          <div className="mt-4">
            <Button asChild variant="outline">
              <Link href="/p">返回题目列表</Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
