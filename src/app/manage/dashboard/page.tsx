import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getRequestContext, getSession } from '@/lib/auth';
import {
  HydroError,
  PRIV_EDIT_SYSTEM,
  getDomainCurrent,
  getManageDashboard,
  hasPriv,
  isHydroRedirect,
} from '@/lib/hydro';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { DangerousAction } from '@/components/manage/dangerous-action';
import { ManageCheckLive } from '@/components/live/manage-check-live';
import { PermissionDenied } from '@/components/manage/permission-denied';

// 带 sid 取数的动态页：Cache Components 下用 instant=false 允许阻塞式动态渲染。
export const instant = false;

/**
 * 系统管理仪表盘：`GET /manage/dashboard`（`SystemDashboardHandler`）。
 * 原版模板（`manage_dashboard.html`）只有两节：
 * - Messages：由系统自检 WS（`/manage/check-conn`，`SystemCheckConnHandler`）
 *   推送的检查日志，第六批已接（`ManageCheckLive`）；
 * - Information：域头像 + 域名 + 重启按钮（`operation=restart`，`pm2 reload`）。
 * 权限：`SystemHandler.prepare` 要求 `PRIV_EDIT_SYSTEM`（仅 root）。
 * `/manage/dashboard` 的 JSON body 为空，域信息另调官方 API `domain.current` 取。
 */
export default async function ManageDashboardPage() {
  const session = await getSession();
  if (!session) redirect('/login?redirect=%2Fmanage%2Fdashboard');
  if (!hasPriv(session, PRIV_EDIT_SYSTEM)) {
    return (
      <PermissionDenied
        title="系统管理仪表盘"
        hydroPage="manage_dashboard（/manage/dashboard）"
        requirement="PRIV_EDIT_SYSTEM（仅 root）"
        backHref="/"
      />
    );
  }

  const context = await getRequestContext();
  let loadError: unknown = null;
  let domain: { _id?: string; name?: string; bulletin?: string; avatar?: string } | undefined;
  try {
    const raw = await getManageDashboard(context);
    if (isHydroRedirect(raw)) redirect(raw.url);
    domain = (await getDomainCurrent(context)).domain;
  } catch (error) {
    loadError = error;
  }

  if (loadError) {
    const message =
      loadError instanceof HydroError ? loadError.message : '仪表盘加载失败，请稍后重试。';
    return (
      <Card>
        <CardHeader>
          <CardTitle>系统管理仪表盘</CardTitle>
          <CardDescription>对应 Hydro 原版：manage_dashboard（/manage/dashboard）</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">{message}</p>
          <Button asChild variant="outline">
            <Link href="/">返回首页</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>系统管理仪表盘</CardTitle>
          <CardDescription>
            对应 Hydro 原版：manage_dashboard（/manage/dashboard）
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <dl className="space-y-2 text-sm">
            <div className="flex gap-2">
              <dt className="w-24 shrink-0 text-muted-foreground">域 ID</dt>
              <dd className="font-mono">{domain?._id ?? 'system'}</dd>
            </div>
            <div className="flex gap-2">
              <dt className="w-24 shrink-0 text-muted-foreground">域名</dt>
              <dd>{domain?.name ?? '—'}</dd>
            </div>
            <div className="flex gap-2">
              <dt className="w-24 shrink-0 text-muted-foreground">登录身份</dt>
              <dd>
                {session.uname}（UID {session._id}）
              </dd>
            </div>
          </dl>
          <p className="text-sm text-muted-foreground">
            系统自检（原版仪表盘的 Messages 一节）走 WebSocket
            <code className="font-mono"> /manage/check-conn</code>
            推送检查进度，下方实时展示。
          </p>
          <ManageCheckLive />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>重启服务</CardTitle>
          <CardDescription>
            原版行为：`pm2 reload` 整个 Hydro 进程（要求 pm2 启动，否则报错）。
          </CardDescription>
        </CardHeader>
        <CardContent>
          <DangerousAction
            label="重启 Hydro 服务"
            confirmTitle="确认重启 Hydro 服务？"
            confirmDescription="这会用 pm2 reload 整个 Hydro 进程，重启期间全站不可用。仅在 pm2 托管启动时有效。"
            hydroRef="restartSystem() · POST /manage/dashboard operation=restart"
          />
        </CardContent>
      </Card>
    </div>
  );
}
