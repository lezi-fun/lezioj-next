import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getRequestContext, getSession } from '@/lib/auth';
import {
  HydroError,
  PERM_CREATE_PROBLEM,
  PERM_EDIT_PROBLEM,
  getProblemList,
  isHydroRedirect,
  hasDomainPerm,
  type ProblemDoc,
} from '@/lib/hydro';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Pagination } from '@/components/pagination';
import { ProblemRowActions } from '@/components/manage/problem-row-actions';
import { PermissionDenied } from '@/components/manage/permission-denied';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

// 带 sid 取数的动态页：Cache Components 下用 instant=false 允许阻塞式动态渲染。
export const instant = false;

/**
 * 题目管理列表：复用题目列表接口 `GET /p`（Hydro 没有单独的题目管理列表页，
 * 管理操作挂在列表页 `ProblemMainHandler` 上：`POST /p`，`operation=hide|unhide|delete`）。
 * 入口权限：`PERM_EDIT_PROBLEM` 或 `PERM_CREATE_PROBLEM`（题主另有
 * `PERM_EDIT_PROBLEM_SELF`，本页只放全站管理入口；单题编辑页另行校验）。
 * 隐藏题只有 `PERM_VIEW_PROBLEM_HIDDEN` 权限或题主可见，列表内容以 Hydro 回的为准。
 */
export default async function ManageProblemsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; q?: string; sort?: string }>;
}) {
  const session = await getSession();
  if (!session) redirect('/login?redirect=%2Fmanage%2Fproblems');
  if (
    !hasDomainPerm(session, PERM_EDIT_PROBLEM) &&
    !hasDomainPerm(session, PERM_CREATE_PROBLEM)
  ) {
    return (
      <PermissionDenied
        title="题目管理"
        hydroPage="problem_main（/p）+ ProblemMainHandler 批量操作"
        requirement="PERM_EDIT_PROBLEM 或 PERM_CREATE_PROBLEM"
        backHref="/manage/dashboard"
        backLabel="返回仪表盘"
      />
    );
  }

  const sp = await searchParams;
  const page = Math.max(1, Number.parseInt(sp.page ?? '1', 10) || 1);
  const q = sp.q ?? '';
  const sort = sp.sort === 'recent' ? 'recent' : 'default';

  let data;
  try {
    data = await getProblemList({ page, q, sort }, await getRequestContext());
  } catch (error) {
    const message = error instanceof HydroError ? error.message : '题目列表加载失败，请稍后重试。';
    return (
      <Card>
        <CardHeader>
          <CardTitle>题目管理列表加载失败</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">{message}</p>
          <Button asChild variant="outline">
            <Link href="/manage/dashboard">返回仪表盘</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }
  if (isHydroRedirect(data)) redirect(data.url);

  const query: Record<string, string> = {};
  if (q) query.q = q;
  if (sort !== 'default') query.sort = sort;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">题目管理</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            共 {data.pcount} 道题目，每页 100 道。隐藏 / 删除走列表页批量操作（`POST /p`）。
          </p>
        </div>
        <form action="/manage/problems" method="get" className="flex gap-2">
          <Input name="q" defaultValue={q} placeholder="搜索：题号 / 标题 / 标签" className="w-64" />
          <Button type="submit">搜索</Button>
        </form>
      </div>

      <Card>
        <CardContent className="pt-6">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>题号</TableHead>
                <TableHead>标题</TableHead>
                <TableHead>难度</TableHead>
                <TableHead>提交 / 通过</TableHead>
                <TableHead>状态</TableHead>
                <TableHead>管理</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.pdocs.map((pdoc: ProblemDoc) => (
                <TableRow key={pdoc.docId}>
                  <TableCell className="font-mono">
                    <Link href={`/p/${pdoc.pid}`} className="hover:underline">
                      {pdoc.pid}
                    </Link>
                  </TableCell>
                  <TableCell>
                    <Link href={`/p/${pdoc.pid}`} className="hover:underline">
                      {pdoc.title}
                    </Link>
                  </TableCell>
                  <TableCell>{pdoc.difficulty ?? '—'}</TableCell>
                  <TableCell>
                    {pdoc.nSubmit ?? 0} / {pdoc.nAccept ?? 0}
                  </TableCell>
                  <TableCell>{pdoc.hidden ? '已隐藏' : '公开'}</TableCell>
                  <TableCell>
                    <span className="inline-flex items-center gap-2">
                      <Button asChild size="sm" variant="outline">
                        <Link href={`/p/${pdoc.pid}/edit`}>编辑</Link>
                      </Button>
                      <ProblemRowActions
                        docId={pdoc.docId}
                        pid={pdoc.pid}
                        hidden={pdoc.hidden}
                      />
                    </span>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {data.pdocs.length === 0 && (
            <p className="mt-4 text-sm text-muted-foreground">没有符合条件的题目。</p>
          )}
          <div className="mt-4">
            <Pagination page={page} totalPages={data.ppcount} basePath="/manage/problems" query={query} />
          </div>
        </CardContent>
      </Card>
      <p className="text-xs text-muted-foreground">
        题目配置（config.yaml）与测试数据文件在题目文件页（/p/:pid/config、/p/:pid/files），第六批已落地。
      </p>
    </div>
  );
}
