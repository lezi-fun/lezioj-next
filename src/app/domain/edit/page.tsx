import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getRequestContext } from '@/lib/auth';
import {
  HydroError,
  getDomainEdit,
  isHydroRedirect,
  normalizeSettings,
  type DomainEditResponse,
} from '@/lib/hydro';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Markdown } from '@/components/markdown';
import { SettingsForm } from '@/components/settings-form';

// 带 sid 取数的动态页：Cache Components 下用 instant=false 允许阻塞式动态渲染。
export const instant = false;

/**
 * 域设置：`GET /domain/edit`（Hydro `DomainEditHandler`，
 * 同样要求 `PERM_EDIT_DOMAIN`）。
 *
 * 第三批已接写接口：保存走 `POST /domain/edit`（通用 post，
 * 只认 `DOMAIN_SETTINGS_BY_KEY` 里的键，boolean 项发 `'on'` + `booleanKeys`，
 * 与个人设置表单同款打法，见 `SettingsForm` 的 `postPath`）。
 * 域的删除（`operation` 在 dashboard 页）与讨论节点初始化不在本页。
 */
export default async function DomainEditPage({
  searchParams,
}: {
  searchParams: Promise<{ domainId?: string }>;
}) {
  const sp = await searchParams;
  const domainId = sp.domainId ?? 'system';

  let raw: unknown = null;
  let loadError: unknown = null;
  try {
    raw = await getDomainEdit(domainId, await getRequestContext());
  } catch (error) {
    loadError = error;
  }

  if (loadError) {
    const message =
      loadError instanceof HydroError ? loadError.message : '域设置加载失败，请稍后重试。';
    const forbidden =
      loadError instanceof HydroError && (loadError.status === 403 || loadError.status === 401);
    return (
      <div className="mx-auto max-w-3xl px-4 py-10">
        <Card>
          <CardHeader>
            <CardTitle>域设置</CardTitle>
            <CardDescription>对应 Hydro 原版：domain_edit（/domain/edit）</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {forbidden ? (
              <p className="text-sm text-muted-foreground">
                需要域管理权限（`PERM_EDIT_DOMAIN`）才能查看域设置。 当前账号没有该权限（Hydro
                原版同样会拒绝访问）。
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
  const data = raw as DomainEditResponse;
  const current = (data.current ?? {}) as Record<string, unknown>;
  const settings = normalizeSettings(data.settings).filter(
    (s) => !((s.flag ?? 0) & 1) && !((s.flag ?? 0) & 2) && s.family !== 'setting_storage',
  );
  const postPath =
    domainId && domainId !== 'system'
      ? `domain/edit?domainId=${encodeURIComponent(domainId)}`
      : 'domain/edit';

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <Card>
        <CardHeader>
          <CardTitle>域设置</CardTitle>
          <CardDescription>
            对应 Hydro 原版：domain_edit（/domain/edit）· 保存走 POST /domain/edit
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <dl className="space-y-2 text-sm">
            <div className="flex gap-2">
              <dt className="w-24 shrink-0 text-muted-foreground">域 ID</dt>
              <dd className="font-mono">{String(current._id ?? domainId)}</dd>
            </div>
            <div className="flex gap-2">
              <dt className="w-24 shrink-0 text-muted-foreground">域名</dt>
              <dd>{String(current.name ?? '—')}</dd>
            </div>
            <div className="flex gap-2">
              <dt className="w-24 shrink-0 text-muted-foreground">自定义域名</dt>
              <dd className="font-mono">
                {Array.isArray(current.host)
                  ? current.host.join(', ')
                  : String(current.host ?? '—')}
              </dd>
            </div>
          </dl>
          {typeof current.bulletin === 'string' && current.bulletin ? (
            <div>
              <h2 className="mb-2 text-sm font-medium">域公告</h2>
              <Markdown content={current.bulletin} />
            </div>
          ) : null}
          {settings.length > 0 && (
            <div>
              <h2 className="mb-2 text-sm font-medium">设置项（Hydro Schema）</h2>
              <SettingsForm
                category="domain"
                settings={settings}
                current={current}
                postPath={postPath}
              />
            </div>
          )}
          <p className="text-xs text-muted-foreground">
            域成员、角色、权限矩阵、用户组、加入申请见左侧域管理导航。
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
