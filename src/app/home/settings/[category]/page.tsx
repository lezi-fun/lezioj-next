import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { getRequestContext } from '@/lib/auth';
import {
  HydroError,
  getHomeSettings,
  isHydroRedirect,
  normalizeSettings,
  type HomeSettingsResponse,
} from '@/lib/hydro';
import { avatarUrl } from '@/lib/avatar';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { SettingsForm } from '@/components/settings-form';
import { AvatarUploadForm } from '@/components/settings/avatar-upload-form';

// 带 sid 取数的动态页：Cache Components 下用 instant=false 允许阻塞式动态渲染。
export const instant = false;

const CATEGORIES = [
  { id: 'preference', label: '偏好设置', desc: '界面语言、时区、默认代码语言与模板' },
  { id: 'account', label: '个人资料', desc: '头像、性别、简介、学校、学号、主页背景图' },
  { id: 'domain', label: '域内资料', desc: '本域内显示的姓名' },
] as const;

type CategoryId = (typeof CATEGORIES)[number]['id'];

/**
 * 个人设置：`GET /home/settings/:category`（Hydro `HomeSettingsHandler`）。
 * 设置项按 Hydro 回的 Schema 动态渲染（preference/account/domain 三类），
 * 保存走 BFF `POST /home/settings/:category`（见 `SettingsForm`）。
 * 未登录时 Hydro 回重定向 JSON，跳登录页。
 * 注意：`FLAG_DISABLED(2) / FLAG_HIDDEN(1)` 的项（如 phone、unreadMsg 等
 * 系统保留项）不渲染；`setting_storage` 家族的统计字段同理。
 */
export default async function HomeSettingsPage({
  params,
}: {
  params: Promise<{ category: string }>;
}) {
  const { category } = await params;
  const meta = CATEGORIES.find((c) => c.id === category);
  if (!meta) notFound();

  let raw: unknown = null;
  let loadError: unknown = null;
  try {
    raw = await getHomeSettings(category, await getRequestContext());
  } catch (error) {
    loadError = error;
  }

  if (loadError) {
    const message =
      loadError instanceof HydroError ? loadError.message : '设置加载失败，请稍后重试。';
    return (
      <div className="mx-auto max-w-3xl px-4 py-10">
        <Card>
          <CardHeader>
            <CardTitle>设置加载失败</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">{message}</p>
            <Button asChild variant="outline">
              <Link href="/login?redirect=%2Fhome%2Fsettings%2Fpreference">去登录</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (isHydroRedirect(raw)) redirect(raw.url);
  const data = raw as HomeSettingsResponse;
  const settings = normalizeSettings(data.settings).filter(
    (s) => !((s.flag ?? 0) & 1) && !((s.flag ?? 0) & 2) && s.family !== 'setting_storage',
  );
  const current = (data.current ?? {}) as Record<string, unknown>;

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <div className="mb-6 flex flex-wrap items-center gap-2">
        {CATEGORIES.map((c) => (
          <Button key={c.id} asChild variant={c.id === category ? 'default' : 'outline'} size="sm">
            <Link href={`/home/settings/${c.id}`}>{c.label}</Link>
          </Button>
        ))}
        <Button asChild variant="ghost" size="sm">
          <Link href="/home/security">安全设置</Link>
        </Button>
        <Button asChild variant="ghost" size="sm">
          <Link href="/home/domain">我的域</Link>
        </Button>
        <Button asChild variant="ghost" size="sm">
          <Link href="/home/messages">站内消息</Link>
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{meta.label}</CardTitle>
          <CardDescription>
            对应 Hydro 原版：home_settings（/home/settings/{category}）· {meta.desc}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {category === 'account' && typeof current.uname === 'string' && current.uname !== '' && (
            <div className="mb-6 flex items-center gap-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={avatarUrl(
                  typeof current.avatar === 'string' ? current.avatar : undefined,
                  128,
                )}
                width={64}
                height={64}
                alt={String(current.uname)}
                className="rounded-full"
              />
              <div>
                <p className="font-medium">{String(current.uname)}</p>
                <p className="text-sm text-muted-foreground">
                  {typeof current.mail === 'string' ? current.mail : ''}
                </p>
              </div>
            </div>
          )}
          <SettingsForm category={category as CategoryId} settings={settings} current={current} />
        </CardContent>
      </Card>

      {category === 'account' && (
        <Card className="mt-6">
          <CardHeader>
            <CardTitle>上传头像</CardTitle>
            <CardDescription>
              对应 Hydro 原版：home_avatar（POST /home/avatar，multipart）·
              只接受 .jpg / .jpeg / .png，≤ 8 MB；也可以直接在上方「头像」字段里填 gravatar:/qq:/github:/url: 地址
            </CardDescription>
          </CardHeader>
          <CardContent>
            <AvatarUploadForm />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
