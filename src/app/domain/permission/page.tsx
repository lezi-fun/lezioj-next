import { domainPath, loginHref } from '@/lib/navigation';
import { redirect } from 'next/navigation';
import { getRequestContext, getSession } from '@/lib/auth';
import {
  HydroError,
  PERM_EDIT_DOMAIN,
  getDomainPermissions,
  hasDomainPerm,
  isHydroRedirect,
  type DomainPermissionsResponse,
} from '@/lib/hydro';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { DomainPermissionForm } from '@/components/manage/domain-permission-form';
import { PermissionDenied } from '@/components/manage/permission-denied';

// 带 sid 取数的动态页：Cache Components 下用 instant=false 允许阻塞式动态渲染。
export const instant = false;

/**
 * 域权限矩阵：`GET /domain/permission`（`DomainPermissionHandler`，
 * 需 `PERM_EDIT_DOMAIN` + sudo）。
 * 回 `{roles, PERMS_BY_FAMILY, domain}`：PERMS_BY_FAMILY 按 family 分组的权限表
 * （`model/builtin.ts` 的 PERMS 清单），root 列不可改。
 * 保存走 `POST /domain/permission`（`{角色: [位序号, ...]}`，位序号 = `log2(perm.key)`）。
 */
export default async function DomainPermissionPage({
  searchParams,
}: {
  searchParams: Promise<{ domainId?: string }>;
}) {
  const sp = await searchParams;
  const domainId = typeof sp.domainId === 'string' && sp.domainId ? sp.domainId : 'system';

  const session = domainId === 'system' ? await getSession() : await getSession(domainId);
  if (!session) redirect(loginHref(domainPath('permission', domainId)));
  if (!hasDomainPerm(session, PERM_EDIT_DOMAIN)) {
    return (
      <PermissionDenied
        title="域权限矩阵"
        hydroPage="domain_permission（/domain/permission）"
        requirement="PERM_EDIT_DOMAIN（域管理员）"
        backHref={domainPath('dashboard', domainId)}
        backLabel="返回域仪表盘"
      />
    );
  }

  let raw: unknown = null;
  let loadError: unknown = null;
  try {
    raw = await getDomainPermissions(domainId, await getRequestContext());
  } catch (error) {
    loadError = error;
  }

  if (loadError) {
    const message =
      loadError instanceof HydroError ? loadError.message : '权限矩阵加载失败，请稍后重试。';
    const forbidden =
      loadError instanceof HydroError && (loadError.status === 403 || loadError.status === 401);
    if (forbidden) {
      return (
        <PermissionDenied
          title="域权限矩阵"
          hydroPage="domain_permission（/domain/permission）"
          requirement="PERM_EDIT_DOMAIN（域管理员）"
          backHref={domainPath('dashboard', domainId)}
          backLabel="返回域仪表盘"
        />
      );
    }
    return (
      <Card>
        <CardHeader>
          <CardTitle>域权限矩阵</CardTitle>
          <CardDescription>
            对应 Hydro 原版：domain_permission（/domain/permission）
          </CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">{message}</p>
        </CardContent>
      </Card>
    );
  }

  if (isHydroRedirect(raw)) redirect(raw.url);
  const data = raw as DomainPermissionsResponse;

  return (
    <Card>
      <CardHeader>
        <CardTitle>域权限矩阵</CardTitle>
        <CardDescription>
          对应 Hydro 原版：domain_permission（/domain/permission）· 需 sudo · root 列不可改
        </CardDescription>
      </CardHeader>
      <CardContent>
        <DomainPermissionForm
          roles={data.roles ?? []}
          permsByFamily={data.PERMS_BY_FAMILY ?? {}}
          domainId={domainId}
        />
      </CardContent>
    </Card>
  );
}
