import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getRequestContext, getSession } from '@/lib/auth';
import {
  HydroError,
  PRIV_EDIT_SYSTEM,
  getUserPrivs,
  hasPriv,
  isHydroRedirect,
  type UserPrivResponse,
} from '@/lib/hydro';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { UserPrivForm } from '@/components/manage/user-priv-form';
import { PermissionDenied } from '@/components/manage/permission-denied';

// 带 sid 取数的动态页：Cache Components 下用 instant=false 允许阻塞式动态渲染。
export const instant = false;

/**
 * 用户权限：`GET /manage/userpriv`（`SystemUserPrivHandler`，需 sudo）。
 * 列表分两类：priv 非默认且非 0 的用户 + priv 为 0（被禁）的用户，各最多 1000 条；
 * 另有 `defaultPriv`（默认权限）与 `Priv` 字典（已去掉 DEFAULT/NEVER/NONE/ALL）。
 * 保存走 `POST /manage/userpriv {uid, priv, system}`。
 */
export default async function ManageUserPrivPage() {
  const session = await getSession();
  if (!session) redirect('/login?redirect=%2Fmanage%2Fuserpriv');
  if (!hasPriv(session, PRIV_EDIT_SYSTEM)) {
    return (
      <PermissionDenied
        title="用户权限"
        hydroPage="manage_user_priv（/manage/userpriv）"
        requirement="PRIV_EDIT_SYSTEM（仅 root）"
        backHref="/manage/dashboard"
        backLabel="返回仪表盘"
      />
    );
  }

  let raw: unknown = null;
  let loadError: unknown = null;
  try {
    raw = await getUserPrivs(await getRequestContext());
  } catch (error) {
    loadError = error;
  }

  if (loadError) {
    const message =
      loadError instanceof HydroError ? loadError.message : '用户权限加载失败，请稍后重试。';
    const forbidden =
      loadError instanceof HydroError && (loadError.status === 403 || loadError.status === 401);
    if (forbidden) {
      return (
        <PermissionDenied
          title="用户权限"
          hydroPage="manage_user_priv（/manage/userpriv）"
          requirement="PRIV_EDIT_SYSTEM（仅 root）"
          backHref="/manage/dashboard"
          backLabel="返回仪表盘"
        />
      );
    }
    return (
      <Card>
        <CardHeader>
          <CardTitle>用户权限</CardTitle>
          <CardDescription>对应 Hydro 原版：manage_user_priv（/manage/userpriv）</CardDescription>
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
  const data = raw as UserPrivResponse;

  return (
    <Card>
      <CardHeader>
        <CardTitle>用户权限</CardTitle>
        <CardDescription>
          对应 Hydro 原版：manage_user_priv（/manage/userpriv）· 需 sudo ·
          超管（priv = -1）不可改
        </CardDescription>
      </CardHeader>
      <CardContent>
        <UserPrivForm
          udocs={data.udocs ?? []}
          defaultPriv={data.defaultPriv ?? 0}
          privDict={data.Priv ?? {}}
        />
      </CardContent>
    </Card>
  );
}
