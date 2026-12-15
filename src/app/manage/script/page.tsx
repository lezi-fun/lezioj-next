import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getRequestContext, getSession } from '@/lib/auth';
import {
  HydroError,
  PRIV_EDIT_SYSTEM,
  getManageScripts,
  hasPriv,
  isHydroRedirect,
  type ManageScriptsResponse,
} from '@/lib/hydro';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ScriptForm } from '@/components/manage/script-form';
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
 * 管理脚本：`GET /manage/script`（`SystemScriptHandler`，需 sudo）。
 * 列表即 `global.Hydro.script`（`hydrooj/src/script/*.ts` 注册的脚本，
 * 如 rating / problemStat / storageUsage / checkUpdate / cleanUserEffect）。
 * 运行走 `POST /manage/script {id, args}`，结果进一条判题记录。
 */
export default async function ManageScriptPage() {
  const session = await getSession();
  if (!session) redirect('/login?redirect=%2Fmanage%2Fscript');
  if (!hasPriv(session, PRIV_EDIT_SYSTEM)) {
    return (
      <PermissionDenied
        title="管理脚本"
        hydroPage="manage_script（/manage/script）"
        requirement="PRIV_EDIT_SYSTEM（仅 root）"
        backHref="/manage/dashboard"
        backLabel="返回仪表盘"
      />
    );
  }

  let raw: unknown = null;
  let loadError: unknown = null;
  try {
    raw = await getManageScripts(await getRequestContext());
  } catch (error) {
    loadError = error;
  }

  if (loadError) {
    const message =
      loadError instanceof HydroError ? loadError.message : '脚本列表加载失败，请稍后重试。';
    const forbidden =
      loadError instanceof HydroError && (loadError.status === 403 || loadError.status === 401);
    if (forbidden) {
      return (
        <PermissionDenied
          title="管理脚本"
          hydroPage="manage_script（/manage/script）"
          requirement="PRIV_EDIT_SYSTEM（仅 root）"
          backHref="/manage/dashboard"
          backLabel="返回仪表盘"
        />
      );
    }
    return (
      <Card>
        <CardHeader>
          <CardTitle>管理脚本</CardTitle>
          <CardDescription>对应 Hydro 原版：manage_script（/manage/script）</CardDescription>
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

  if (isHydroRedirect(raw)) redirect(raw.url);
  const data = raw as ManageScriptsResponse;
  const scripts = data.scripts ?? {};

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>管理脚本</CardTitle>
          <CardDescription>
            对应 Hydro 原版：manage_script（/manage/script）· 需 sudo
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>ID</TableHead>
                <TableHead>说明</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {Object.entries(scripts)
                .filter(([, s]) => !s.hidden)
                .map(([id, s]) => (
                  <TableRow key={id}>
                    <TableCell className="font-mono">{id}</TableCell>
                    <TableCell>{s.description ?? '—'}</TableCell>
                  </TableRow>
                ))}
            </TableBody>
          </Table>
          {Object.keys(scripts).length === 0 && (
            <p className="mt-4 text-sm text-muted-foreground">没有可用的管理脚本。</p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>运行脚本</CardTitle>
          <CardDescription>
            脚本在 Hydro 侧以判题任务形式执行，结果写入一条新记录并跳转查看。
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ScriptForm scripts={scripts} />
        </CardContent>
      </Card>
    </div>
  );
}
