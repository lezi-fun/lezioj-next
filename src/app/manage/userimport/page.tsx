import { redirect } from 'next/navigation';
import { getRequestContext, getSession } from '@/lib/auth';
import {
  HydroError,
  PRIV_EDIT_SYSTEM,
  getUserImport,
  hasPriv,
  isHydroRedirect,
} from '@/lib/hydro';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { UserImportForm } from '@/components/manage/user-import-form';
import { PermissionDenied } from '@/components/manage/permission-denied';

// 带 sid 取数的动态页：Cache Components 下用 instant=false 允许阻塞式动态渲染。
export const instant = false;

/**
 * 用户批量导入：`GET /manage/userimport`（`SystemUserImportHandler`，
 * 只需 `PRIV_EDIT_SYSTEM`，不需 sudo；body 只有 `users: []`）。
 * 提交走 `POST /manage/userimport {users, draft}`，`draft=true` 预览不建号。
 */
export default async function ManageUserImportPage() {
  const session = await getSession();
  if (!session) redirect('/login?redirect=%2Fmanage%2Fuserimport');
  if (!hasPriv(session, PRIV_EDIT_SYSTEM)) {
    return (
      <PermissionDenied
        title="批量导入用户"
        hydroPage="manage_user_import（/manage/userimport）"
        requirement="PRIV_EDIT_SYSTEM（仅 root）"
        backHref="/manage/dashboard"
        backLabel="返回仪表盘"
      />
    );
  }

  let loadError: unknown = null;
  try {
    const raw = await getUserImport(await getRequestContext());
    if (isHydroRedirect(raw)) redirect(raw.url);
  } catch (error) {
    loadError = error;
  }

  if (loadError) {
    const message =
      loadError instanceof HydroError ? loadError.message : '批量导入页加载失败，请稍后重试。';
    const forbidden =
      loadError instanceof HydroError && (loadError.status === 403 || loadError.status === 401);
    if (forbidden) {
      return (
        <PermissionDenied
          title="批量导入用户"
          hydroPage="manage_user_import（/manage/userimport）"
          requirement="PRIV_EDIT_SYSTEM（仅 root）"
          backHref="/manage/dashboard"
          backLabel="返回仪表盘"
        />
      );
    }
    return (
      <Card>
        <CardHeader>
          <CardTitle>批量导入用户</CardTitle>
          <CardDescription>
            对应 Hydro 原版：manage_user_import（/manage/userimport）
          </CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">{message}</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>批量导入用户</CardTitle>
        <CardDescription>
          对应 Hydro 原版：manage_user_import（/manage/userimport）·
          先预览校验，再确认建号
        </CardDescription>
      </CardHeader>
      <CardContent>
        <UserImportForm />
      </CardContent>
    </Card>
  );
}
