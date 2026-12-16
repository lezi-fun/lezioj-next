import { domainPath, loginHref } from '@/lib/navigation';
import { redirect } from 'next/navigation';
import { getRequestContext, getSession } from '@/lib/auth';
import {
  HydroError,
  PERM_EDIT_DOMAIN,
  getDomainGroups,
  hasDomainPerm,
  isHydroRedirect,
  type DomainGroupsResponse,
} from '@/lib/hydro';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { DomainGroupForm } from '@/components/manage/domain-group-form';
import { PermissionDenied } from '@/components/manage/permission-denied';

// 带 sid 取数的动态页：Cache Components 下用 instant=false 允许阻塞式动态渲染。
export const instant = false;

/**
 * 域用户组：`GET /domain/group`（`DomainUserGroupHandler`，需 `PERM_EDIT_DOMAIN`，
 * 不需 sudo）。回 `{domain, groups: [{name, uids}]}`。
 * 新建/更新 `operation=update`，删除 `operation=del`。
 */
export default async function DomainGroupPage({
  searchParams,
}: {
  searchParams: Promise<{ domainId?: string }>;
}) {
  const sp = await searchParams;
  const domainId = typeof sp.domainId === 'string' && sp.domainId ? sp.domainId : 'system';

  const session = domainId === 'system' ? await getSession() : await getSession(domainId);
  if (!session) redirect(loginHref(domainPath('group', domainId)));
  if (!hasDomainPerm(session, PERM_EDIT_DOMAIN)) {
    return (
      <PermissionDenied
        title="域用户组"
        hydroPage="domain_group（/domain/group）"
        requirement="PERM_EDIT_DOMAIN（域管理员）"
        backHref={domainPath('dashboard', domainId)}
        backLabel="返回域仪表盘"
      />
    );
  }

  let raw: unknown = null;
  let loadError: unknown = null;
  try {
    raw = await getDomainGroups(domainId, await getRequestContext());
  } catch (error) {
    loadError = error;
  }

  if (loadError) {
    const message =
      loadError instanceof HydroError ? loadError.message : '域用户组加载失败，请稍后重试。';
    const forbidden =
      loadError instanceof HydroError && (loadError.status === 403 || loadError.status === 401);
    if (forbidden) {
      return (
        <PermissionDenied
          title="域用户组"
          hydroPage="domain_group（/domain/group）"
          requirement="PERM_EDIT_DOMAIN（域管理员）"
          backHref={domainPath('dashboard', domainId)}
          backLabel="返回域仪表盘"
        />
      );
    }
    return (
      <Card>
        <CardHeader>
          <CardTitle>域用户组</CardTitle>
          <CardDescription>对应 Hydro 原版：domain_group（/domain/group）</CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">{message}</p>
        </CardContent>
      </Card>
    );
  }

  if (isHydroRedirect(raw)) redirect(raw.url);
  const data = raw as DomainGroupsResponse;

  return (
    <Card>
      <CardHeader>
        <CardTitle>域用户组</CardTitle>
        <CardDescription>对应 Hydro 原版：domain_group（/domain/group）</CardDescription>
      </CardHeader>
      <CardContent>
        <DomainGroupForm groups={data.groups ?? []} domainId={domainId} />
      </CardContent>
    </Card>
  );
}
