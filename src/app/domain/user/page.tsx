import { domainPath, loginHref } from '@/lib/navigation';
import { redirect } from 'next/navigation';
import { getRequestContext, getSession } from '@/lib/auth';
import {
  HydroError,
  PERM_EDIT_DOMAIN,
  getDomainUsers,
  hasDomainPerm,
  isHydroRedirect,
  type DomainUsersResponse,
} from '@/lib/hydro';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { DomainUserForm } from '@/components/manage/domain-user-form';
import { PermissionDenied } from '@/components/manage/permission-denied';

// 带 sid 取数的动态页：Cache Components 下用 instant=false 允许阻塞式动态渲染。
export const instant = false;

/**
 * 域成员：`GET /domain/user`（`DomainUserHandler`，需 `PERM_EDIT_DOMAIN` + sudo）。
 * 回 `{roles, rudocs, domain}`：rudocs 按角色分组的用户表
 * （`{_id, uname, avatar, role, join, displayName?}`）。
 * 写操作：设角色 `operation=setUsers`；踢出域 `operation=kick`（危险操作，
 * 本批只做确认弹窗 + 权限校验，不实交）。
 */
export default async function DomainUserPage({
  searchParams,
}: {
  searchParams: Promise<{ domainId?: string }>;
}) {
  const sp = await searchParams;
  const domainId = typeof sp.domainId === 'string' && sp.domainId ? sp.domainId : 'system';

  const session = domainId === 'system' ? await getSession() : await getSession(domainId);
  if (!session) redirect(loginHref(domainPath('user', domainId)));
  if (!hasDomainPerm(session, PERM_EDIT_DOMAIN)) {
    return (
      <PermissionDenied
        title="域成员"
        hydroPage="domain_user（/domain/user）"
        requirement="PERM_EDIT_DOMAIN（域管理员）"
        backHref={domainPath('dashboard', domainId)}
        backLabel="返回域仪表盘"
      />
    );
  }

  let raw: unknown = null;
  let loadError: unknown = null;
  try {
    raw = await getDomainUsers(domainId, await getRequestContext());
  } catch (error) {
    loadError = error;
  }

  if (loadError) {
    const message =
      loadError instanceof HydroError ? loadError.message : '域成员加载失败，请稍后重试。';
    const forbidden =
      loadError instanceof HydroError && (loadError.status === 403 || loadError.status === 401);
    if (forbidden) {
      return (
        <PermissionDenied
          title="域成员"
          hydroPage="domain_user（/domain/user）"
          requirement="PERM_EDIT_DOMAIN（域管理员）"
          backHref={domainPath('dashboard', domainId)}
          backLabel="返回域仪表盘"
        />
      );
    }
    return (
      <Card>
        <CardHeader>
          <CardTitle>域成员</CardTitle>
          <CardDescription>对应 Hydro 原版：domain_user（/domain/user）</CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">{message}</p>
        </CardContent>
      </Card>
    );
  }

  if (isHydroRedirect(raw)) redirect(raw.url);
  const data = raw as DomainUsersResponse;

  return (
    <Card>
      <CardHeader>
        <CardTitle>域成员</CardTitle>
        <CardDescription>
          对应 Hydro 原版：domain_user（/domain/user）· 需 sudo · 自己的行不可选
        </CardDescription>
      </CardHeader>
      <CardContent>
        <DomainUserForm
          roles={data.roles ?? []}
          rudocs={data.rudocs ?? {}}
          domainId={domainId}
          selfUid={session._id}
          ownerUid={data.domain?.owner}
        />
      </CardContent>
    </Card>
  );
}
