import { domainPath, loginHref } from '@/lib/navigation';
import { redirect } from 'next/navigation';
import { getRequestContext, getSession } from '@/lib/auth';
import {
  HydroError,
  PERM_EDIT_DOMAIN,
  getDomainRoles,
  hasDomainPerm,
  isHydroRedirect,
  type DomainRolesResponse,
} from '@/lib/hydro';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { DomainRoleForm } from '@/components/manage/domain-role-form';
import { PermissionDenied } from '@/components/manage/permission-denied';

// 带 sid 取数的动态页：Cache Components 下用 instant=false 允许阻塞式动态渲染。
export const instant = false;

/**
 * 域角色：`GET /domain/role`（`DomainRoleHandler`，需 `PERM_EDIT_DOMAIN` + sudo）。
 * 新建角色 `operation=add`（初始权限取 default 角色）；删除 `operation=delete`
 *（内置角色 root/default/guest 不可删）。角色的权限位在权限矩阵页改。
 */
export default async function DomainRolePage({
  searchParams,
}: {
  searchParams: Promise<{ domainId?: string }>;
}) {
  const sp = await searchParams;
  const domainId = typeof sp.domainId === 'string' && sp.domainId ? sp.domainId : 'system';

  const session = domainId === 'system' ? await getSession() : await getSession(domainId);
  if (!session) redirect(loginHref(domainPath('role', domainId)));
  if (!hasDomainPerm(session, PERM_EDIT_DOMAIN)) {
    return (
      <PermissionDenied
        title="域角色"
        hydroPage="domain_role（/domain/role）"
        requirement="PERM_EDIT_DOMAIN（域管理员）"
        backHref={domainPath('dashboard', domainId)}
        backLabel="返回域仪表盘"
      />
    );
  }

  let raw: unknown = null;
  let loadError: unknown = null;
  try {
    raw = await getDomainRoles(domainId, await getRequestContext());
  } catch (error) {
    loadError = error;
  }

  if (loadError) {
    const message =
      loadError instanceof HydroError ? loadError.message : '域角色加载失败，请稍后重试。';
    const forbidden =
      loadError instanceof HydroError && (loadError.status === 403 || loadError.status === 401);
    if (forbidden) {
      return (
        <PermissionDenied
          title="域角色"
          hydroPage="domain_role（/domain/role）"
          requirement="PERM_EDIT_DOMAIN（域管理员）"
          backHref={domainPath('dashboard', domainId)}
          backLabel="返回域仪表盘"
        />
      );
    }
    return (
      <Card>
        <CardHeader>
          <CardTitle>域角色</CardTitle>
          <CardDescription>对应 Hydro 原版：domain_role（/domain/role）</CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">{message}</p>
        </CardContent>
      </Card>
    );
  }

  if (isHydroRedirect(raw)) redirect(raw.url);
  const data = raw as DomainRolesResponse;

  return (
    <Card>
      <CardHeader>
        <CardTitle>域角色</CardTitle>
        <CardDescription>
          对应 Hydro 原版：domain_role（/domain/role）· 需 sudo · 权限位在权限矩阵页改
        </CardDescription>
      </CardHeader>
      <CardContent>
        <DomainRoleForm roles={data.roles ?? []} domainId={domainId} />
      </CardContent>
    </Card>
  );
}
