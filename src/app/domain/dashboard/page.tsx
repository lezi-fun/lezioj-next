import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getRequestContext } from '@/lib/auth';
import {
  HydroError,
  getDomainDashboard,
  isHydroRedirect,
  type DomainDashboardResponse,
} from '@/lib/hydro';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Markdown } from '@/components/markdown';

// 带 sid 取数的动态页：Cache Components 下用 instant=false 允许阻塞式动态渲染。
export const instant = false;

/**
 * 域仪表盘（只读）：`GET /domain/dashboard`（Hydro `DomainEditHandler` 的
 * 上级 `ManageHandler.prepare` 要求 `PERM_EDIT_DOMAIN`）。
 *
 * 权限判断在服务端做：没有域管理权限时 Hydro 抛错，这里按权限说明页展示，
 * 不伪造数据、不尝试绕过；有权限时展示域信息（只读）。
 * 域管理里的用户/权限/角色/加入申请等页见左侧域管理导航（第三批已接）。
 */
export default async function DomainDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ domainId?: string }>;
}) {
  const sp = await searchParams;
  const domainId = typeof sp.domainId === 'string' && sp.domainId ? sp.domainId : 'system';

  let raw: unknown = null;
  let loadError: unknown = null;
  try {
    raw = await getDomainDashboard(domainId, await getRequestContext());
  } catch (error) {
    loadError = error;
  }

  if (loadError) {
    const message =
      loadError instanceof HydroError ? loadError.message : '域仪表盘加载失败，请稍后重试。';
    const forbidden =
      loadError instanceof HydroError && (loadError.status === 403 || loadError.status === 401);
    return (
      <div className="mx-auto max-w-3xl px-4 py-10">
        <Card>
          <CardHeader>
            <CardTitle>域仪表盘</CardTitle>
            <CardDescription>
              对应 Hydro 原版：domain_dashboard（/domain/dashboard）
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {forbidden ? (
              <p className="text-sm text-muted-foreground">
                需要域管理权限（`PERM_EDIT_DOMAIN`）才能查看域仪表盘。 当前账号没有该权限（Hydro
                原版同样会拒绝访问）。 域管理里的用户、权限、角色、加入申请等操作本批未接写接口。
              </p>
            ) : (
              <p className="text-sm text-muted-foreground">{message}</p>
            )}
            <Button asChild variant="outline">
              <Link href="/home/domain">返回我的域</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (isHydroRedirect(raw)) redirect(raw.url);
  const data = raw as DomainDashboardResponse;
  const domain = data.domain;

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <Card>
        <CardHeader>
          <CardTitle>域仪表盘</CardTitle>
          <CardDescription>
            对应 Hydro 原版：domain_dashboard（/domain/dashboard）· 只读
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <dl className="space-y-2 text-sm">
            <div className="flex gap-2">
              <dt className="w-24 shrink-0 text-muted-foreground">域 ID</dt>
              <dd className="font-mono">{domain?._id ?? domainId}</dd>
            </div>
            <div className="flex gap-2">
              <dt className="w-24 shrink-0 text-muted-foreground">域名</dt>
              <dd>{domain?.name ?? '—'}</dd>
            </div>
            <div className="flex gap-2">
              <dt className="w-24 shrink-0 text-muted-foreground">域主</dt>
              <dd>
                {data.owner ? (
                  <Link href={`/user/${data.owner._id}`} className="hover:underline">
                    {data.owner.uname}
                  </Link>
                ) : (
                  (domain?.owner ?? '—')
                )}
              </dd>
            </div>
          </dl>
          {domain?.bulletin ? (
            <div>
              <h2 className="mb-2 text-sm font-medium">域公告</h2>
              <Markdown content={domain.bulletin} />
            </div>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline">
              <Link href={`/domain/edit?domainId=${encodeURIComponent(domainId)}`}>查看域设置</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href={`/domain/user?domainId=${encodeURIComponent(domainId)}`}>成员管理</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/home/domain">返回我的域</Link>
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            域成员、角色、权限矩阵、用户组、加入申请见左侧域管理导航。
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
