import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { getRequestContext, getSession } from '@/lib/auth';
import {
  HydroError,
  PERM_CREATE_PROBLEM,
  getProblemCreate,
  hasDomainPerm,
  isHydroRedirect,
  type ProblemCreateResponse,
} from '@/lib/hydro';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { LoadErrorCard } from '@/components/load-error';
import { PermissionDenied } from '@/components/manage/permission-denied';
import { ProblemCreateForm } from '@/components/problem/problem-create-form';

// 带 sid 取数的动态页：Cache Components 下用 instant=false 允许阻塞式动态渲染。
export const instant = false;

/**
 * 新建题目：`GET /problem/create`（`ProblemCreateHandler`）。
 * 权限：路由要求 `PERM_CREATE_PROBLEM`（bit 4）。Hydro 侧校验，
 * 401/403 时按权限说明页展示；游客回重定向 JSON，跳登录页。
 * 保存走 `POST /problem/create`（标题 / 题面 JSON / 题号 / 隐藏 /
 * 标签 / 难度），成功跳题目文件页继续传测试数据。
 */
export default async function ProblemCreatePage() {
  const session = await getSession();

  let raw: unknown = null;
  let loadError: unknown = null;
  try {
    raw = await getProblemCreate(await getRequestContext());
  } catch (error) {
    loadError = error;
  }

  if (loadError) {
    const forbidden =
      loadError instanceof HydroError && (loadError.status === 403 || loadError.status === 401);
    if (forbidden) {
      return (
        <PermissionDenied
          title="新建题目"
          hydroPage="problem_create（/problem/create）"
          requirement="PERM_CREATE_PROBLEM（bit 4）"
          backHref="/p"
          backLabel="返回题目列表"
        />
      );
    }
    if (loadError instanceof HydroError && loadError.status === 404) notFound();
    const message =
      loadError instanceof HydroError ? loadError.message : '新建题目页加载失败，请稍后重试。';
    return <LoadErrorCard title="新建题目" message={message} backHref="/p" backLabel="返回题目列表" />;
  }

  if (isHydroRedirect(raw)) redirect(raw.url);
  const data = raw as ProblemCreateResponse;

  if (!hasDomainPerm(session, PERM_CREATE_PROBLEM)) {
    return (
      <PermissionDenied
        title="新建题目"
        hydroPage="problem_create（/problem/create）"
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
          <CardTitle>新建题目</CardTitle>
          <CardDescription>
            对应 Hydro 原版：problem_create（/problem/create）· 创建成功后请到题目文件页上传 config.yaml 与测试数据
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ProblemCreateForm data={data} />
          <div className="mt-4 flex flex-wrap gap-2">
            <Button asChild variant="outline">
              <Link href="/problem/import/hydro">从 Hydro 导入题目</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/p">返回题目列表</Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
