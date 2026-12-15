import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getRequestContext, getSession } from '@/lib/auth';
import {
  HydroError,
  PRIV_EDIT_SYSTEM,
  getManageSettings,
  hasPriv,
  isHydroRedirect,
  normalizeSettings,
  type ManageSettingsResponse,
} from '@/lib/hydro';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ManageSettingsForm } from '@/components/manage/manage-settings-form';
import { PermissionDenied } from '@/components/manage/permission-denied';

// 带 sid 取数的动态页：Cache Components 下用 instant=false 允许阻塞式动态渲染。
export const instant = false;

/**
 * 系统设置：`GET /manage/setting`（`SystemSettingHandler`，需 sudo）。
 * Schema 驱动的动态表单（`SYSTEM_SETTINGS` + 当前值 `current`），
 * 保存走 `POST /manage/setting`（嵌套 body + `booleanKeys`，见表单组件注释）。
 */
export default async function ManageSettingPage() {
  const session = await getSession();
  if (!session) redirect('/login?redirect=%2Fmanage%2Fsetting');
  if (!hasPriv(session, PRIV_EDIT_SYSTEM)) {
    return (
      <PermissionDenied
        title="系统设置"
        hydroPage="manage_setting（/manage/setting）"
        requirement="PRIV_EDIT_SYSTEM（仅 root）"
        backHref="/manage/dashboard"
        backLabel="返回仪表盘"
      />
    );
  }

  let raw: unknown = null;
  let loadError: unknown = null;
  try {
    raw = await getManageSettings(await getRequestContext());
  } catch (error) {
    loadError = error;
  }

  if (loadError) {
    const message =
      loadError instanceof HydroError ? loadError.message : '系统设置加载失败，请稍后重试。';
    const forbidden =
      loadError instanceof HydroError && (loadError.status === 403 || loadError.status === 401);
    if (forbidden) {
      return (
        <PermissionDenied
          title="系统设置"
          hydroPage="manage_setting（/manage/setting）"
          requirement="PRIV_EDIT_SYSTEM（仅 root）"
          backHref="/manage/dashboard"
          backLabel="返回仪表盘"
        />
      );
    }
    return (
      <Card>
        <CardHeader>
          <CardTitle>系统设置</CardTitle>
          <CardDescription>对应 Hydro 原版：manage_setting（/manage/setting）</CardDescription>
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
  const data = raw as ManageSettingsResponse;
  const settings = normalizeSettings(data.settings).filter(
    (s) => !((s.flag ?? 0) & 1) && !((s.flag ?? 0) & 2) && s.family !== 'setting_storage',
  );
  const current = (data.current ?? {}) as Record<string, unknown>;

  return (
    <Card>
      <CardHeader>
        <CardTitle>系统设置</CardTitle>
        <CardDescription>
          对应 Hydro 原版：manage_setting（/manage/setting）· 需 sudo · 密钥项留空表示不改
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ManageSettingsForm settings={settings} current={current} />
      </CardContent>
    </Card>
  );
}
