import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getRequestContext } from '@/lib/auth';
import { HydroError, getHomeDomain, isHydroRedirect, type HomeDomainResponse } from '@/lib/hydro';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { CreateDomainForm } from '@/components/create-domain-form';

// 带 sid 取数的动态页：Cache Components 下用 instant=false 允许阻塞式动态渲染。
export const instant = false;

/**
 * 我的域：`GET /home/domain`（Hydro `HomeDomainHandler`），回
 * `{ddocs, canManage, role}`。未登录回重定向 JSON，跳登录页。
 * 收藏/退出域的 POST（`postStar/postLeave`）本批未接，只读展示。
 */
export default async function HomeDomainPage() {
  let raw: unknown = null;
  let loadError: unknown = null;
  try {
    raw = await getHomeDomain(await getRequestContext());
  } catch (error) {
    loadError = error;
  }

  if (loadError) {
    const message =
      loadError instanceof HydroError ? loadError.message : '域列表加载失败，请稍后重试。';
    return (
      <div className="min-w-0">
        <Card>
          <CardHeader>
            <CardTitle>域列表加载失败</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">{message}</p>
            <Button asChild variant="outline">
              <Link href="/login?redirect=%2Fhome%2Fdomain">去登录</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (isHydroRedirect(raw)) redirect(raw.url);
  const data = raw as HomeDomainResponse;
  const ddocs = data.ddocs ?? [];
  const canManage = data.canManage ?? {};
  const role = data.role ?? {};

  return (
    <div className="min-w-0">
      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>我的域</CardTitle>
            <CardDescription>查看已加入的域和你在各域的角色。</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {ddocs.length === 0 && (
              <p className="text-sm text-muted-foreground">你尚未加入任何域。</p>
            )}
            {ddocs.map((ddoc) => (
              <div
                key={ddoc._id ?? ''}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2"
              >
                <div>
                  <p className="font-medium">{ddoc.name ?? ddoc._id}</p>
                  <p className="text-sm text-muted-foreground">
                    域 ID：{ddoc._id}
                    {role[ddoc._id ?? ''] ? ` · 我的角色：${role[ddoc._id ?? '']}` : ''}
                  </p>
                </div>
                {canManage[ddoc._id ?? ''] && (
                  <Button asChild variant="outline" size="sm">
                    <Link href={`/domain/dashboard?domainId=${encodeURIComponent(ddoc._id ?? '')}`}>
                      管理
                    </Link>
                  </Button>
                )}
              </div>
            ))}
            <p className="text-xs text-muted-foreground">
              有管理权限的域会显示管理入口。
            </p>
          </CardContent>
        </Card>

        <Card id="create-domain">
          <CardHeader>
            <CardTitle>新建域</CardTitle>
            <CardDescription>
              为课程或团队创建独立的练习空间。
            </CardDescription>
          </CardHeader>
          <CardContent>
            <CreateDomainForm />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
