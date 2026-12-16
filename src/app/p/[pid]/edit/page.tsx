import { pageSegment } from '@/lib/navigation';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { notFound } from 'next/navigation';
import { getRequestContext } from '@/lib/auth';
import {
  HydroError,
  getProblemEdit,
  isHydroRedirect,
  type ProblemEditResponse,
} from '@/lib/hydro';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ProblemEditForm } from '@/components/manage/problem-edit-form';
import { PermissionDenied } from '@/components/manage/permission-denied';

// 带 sid 取数的动态页：Cache Components 下用 instant=false 允许阻塞式动态渲染。
export const instant = false;

/**
 * 题目编辑：`GET /p/:pid/edit`（`ProblemEditHandler`）。
 * 权限：题主有 `PERM_EDIT_PROBLEM_SELF` 即可，否则需 `PERM_EDIT_PROBLEM`
 *（`ProblemManageHandler.prepare`）。Hydro 侧校验，401/403 时按权限说明页展示。
 * 保存走 `POST /p/:pid/edit`（标题 / 题面 JSON / 新题号 / 隐藏 / 标签 / 难度）。
 * 测试数据与附加文件在题目文件页（/p/:pid/files，第六批已落地）。
 */
export default async function ProblemEditPage({
  params,
}: {
  params: Promise<{ pid: string }>;
}) {
  const pid = pageSegment((await params).pid);

  let raw: unknown = null;
  let loadError: unknown = null;
  try {
    raw = await getProblemEdit(pid, await getRequestContext());
  } catch (error) {
    loadError = error;
  }

  if (loadError) {
    const forbidden =
      loadError instanceof HydroError && (loadError.status === 403 || loadError.status === 401);
    if (forbidden) {
      return (
        <PermissionDenied
          title={`编辑题目 ${pid}`}
          hydroPage="problem_edit（/p/:pid/edit）"
          requirement="PERM_EDIT_PROBLEM（或题主的 PERM_EDIT_PROBLEM_SELF）"
          backHref={`/p/${encodeURIComponent(pid)}`}
          backLabel="返回题目详情"
        />
      );
    }
    if (loadError instanceof HydroError && loadError.status === 404) notFound();
    const message =
      loadError instanceof HydroError ? loadError.message : '题目加载失败，请稍后重试。';
    return (
      <div className="mx-auto max-w-3xl px-4 py-10">
        <Card>
          <CardHeader>
            <CardTitle>题目加载失败</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">{message}</p>
            <Button asChild variant="outline">
              <Link href={`/p/${encodeURIComponent(pid)}`}>返回题目详情</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (isHydroRedirect(raw)) redirect(raw.url);
  const data = raw as ProblemEditResponse;

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <Card>
        <CardHeader>
          <CardTitle>编辑题目 {data.pdoc.pid || pid}</CardTitle>
          <CardDescription>
            对应 Hydro 原版：problem_edit（/p/:pid/edit）· {data.pdoc.title}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ProblemEditForm data={data} />
          <div className="mt-4">
            <Button asChild variant="outline">
              <Link href={`/p/${encodeURIComponent(data.pdoc.pid || pid)}`}>返回题目详情</Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
