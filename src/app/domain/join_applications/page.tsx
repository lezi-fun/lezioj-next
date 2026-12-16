import { domainPath, loginHref } from '@/lib/navigation';
import { redirect } from 'next/navigation';
import { getRequestContext, getSession } from '@/lib/auth';
import {
  HydroError,
  PERM_EDIT_DOMAIN,
  getJoinApplications,
  hasDomainPerm,
  isHydroRedirect,
  type JoinSettingsResponse,
} from '@/lib/hydro';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { JoinSettingsForm } from '@/components/manage/join-settings-form';
import { PermissionDenied } from '@/components/manage/permission-denied';

// 带 sid 取数的动态页：Cache Components 下用 instant=false 允许阻塞式动态渲染。
export const instant = false;

/**
 * 域加入申请设置：`GET /domain/join_applications`
 *（`DomainJoinApplicationsHandler`，需 `PERM_EDIT_DOMAIN`，不需 sudo）。
 * 回 `{rolesWithText, joinSettings, expirations, url_prefix}`。
 * 保存走 `POST /domain/join_applications`（需 sudo）。
 */
export default async function DomainJoinApplicationsPage({
  searchParams,
}: {
  searchParams: Promise<{ domainId?: string }>;
}) {
  const sp = await searchParams;
  const domainId = typeof sp.domainId === 'string' && sp.domainId ? sp.domainId : 'system';

  const session = domainId === 'system' ? await getSession() : await getSession(domainId);
  if (!session) redirect(loginHref(domainPath('join_applications', domainId)));
  if (!hasDomainPerm(session, PERM_EDIT_DOMAIN)) {
    return (
      <PermissionDenied
        title="域加入申请"
        hydroPage="domain_join_applications（/domain/join_applications）"
        requirement="PERM_EDIT_DOMAIN（域管理员）"
        backHref={domainPath('dashboard', domainId)}
        backLabel="返回域仪表盘"
      />
    );
  }

  let raw: unknown = null;
  let loadError: unknown = null;
  try {
    raw = await getJoinApplications(domainId, await getRequestContext());
  } catch (error) {
    loadError = error;
  }

  if (loadError) {
    const message =
      loadError instanceof HydroError ? loadError.message : '加入申请设置加载失败，请稍后重试。';
    const forbidden =
      loadError instanceof HydroError && (loadError.status === 403 || loadError.status === 401);
    if (forbidden) {
      return (
        <PermissionDenied
          title="域加入申请"
          hydroPage="domain_join_applications（/domain/join_applications）"
          requirement="PERM_EDIT_DOMAIN（域管理员）"
          backHref={domainPath('dashboard', domainId)}
          backLabel="返回域仪表盘"
        />
      );
    }
    return (
      <Card>
        <CardHeader>
          <CardTitle>域加入申请</CardTitle>
          <CardDescription>
            对应 Hydro 原版：domain_join_applications（/domain/join_applications）
          </CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">{message}</p>
        </CardContent>
      </Card>
    );
  }

  if (isHydroRedirect(raw)) redirect(raw.url);
  const data = raw as JoinSettingsResponse;

  return (
    <Card>
      <CardHeader>
        <CardTitle>域加入申请</CardTitle>
        <CardDescription>
          对应 Hydro 原版：domain_join_applications（/domain/join_applications）
        </CardDescription>
      </CardHeader>
      <CardContent>
        <JoinSettingsForm data={data} domainId={domainId} />
      </CardContent>
    </Card>
  );
}
