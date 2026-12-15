import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getRequestContext, getSession } from '@/lib/auth';
import {
  HydroError,
  getHomeSecurity,
  isHydroRedirect,
  type HomeSecurityResponse,
} from '@/lib/hydro';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  ChangeMailForm,
  ChangePasswordForm,
  DeleteAllTokensButton,
  DeleteSessionButton,
  TfaSection,
  WebauthnPlaceholder,
} from '@/components/security-forms';

// 带 sid 取数的动态页：Cache Components 下用 instant=false 允许阻塞式动态渲染。
export const instant = false;

function formatDate(value?: string): string {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? value : d.toLocaleString('zh-CN');
}

/**
 * 安全页：`GET /home/security`（Hydro `HomeSecurityHandler`）。
 *
 * **需要 sudo**：敏感操作前 1 小时内须验证过，否则 Hydro 回重定向 JSON
 * （`{url: "/user/sudo?...}`），这里直接跳 sudo 页。
 * 内容以原版模板 `home_security.html` 为准：
 * - 会话列表（当前会话标出，含 IP/UA/地理/最后活动，可逐个删、可全部删）；
 * - 改密码（成功后全部会话失效，跳登录页）、换邮箱（发验证邮件）；
 * - TFA 开关、WebAuthn（本批只做占位说明，未接线）；
 * - 已绑定的第三方账号（`relations`）与可绑定的登录方式（`loginMethods`，
 *   本站实测为空；绑定/解绑的 POST 本批未接，只读展示）。
 */
export default async function HomeSecurityPage() {
  const [session, context] = [await getSession(), await getRequestContext()];

  let raw: unknown = null;
  let loadError: unknown = null;
  try {
    raw = await getHomeSecurity(context);
  } catch (error) {
    loadError = error;
  }

  if (loadError) {
    const message =
      loadError instanceof HydroError ? loadError.message : '安全页加载失败，请稍后重试。';
    return (
      <div className="mx-auto max-w-3xl px-4 py-10">
        <Card>
          <CardHeader>
            <CardTitle>安全页加载失败</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">{message}</p>
            <Button asChild variant="outline">
              <Link href="/login?redirect=%2Fhome%2Fsecurity">去登录</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (isHydroRedirect(raw)) redirect(raw.url);
  const data = raw as HomeSecurityResponse;
  const sessions = data.sessions ?? [];
  const authenticators = data.authenticators ?? [];
  const relations = (data.relations ?? []).filter((r) => r.platform !== 'mail');
  const loginMethods = data.loginMethods ?? [];
  const tfaEnabled = session?.tfa === true;
  const authnEnabled = session?.authn === true || authenticators.length > 0;

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <div className="mb-6 flex flex-wrap items-center gap-2">
        <Button asChild variant="outline" size="sm">
          <Link href="/home/settings/preference">偏好设置</Link>
        </Button>
        <Button asChild variant="outline" size="sm">
          <Link href="/home/settings/account">个人资料</Link>
        </Button>
        <Button asChild variant="default" size="sm">
          <Link href="/home/security">安全设置</Link>
        </Button>
        <Button asChild variant="ghost" size="sm">
          <Link href="/user/delete">注销账号</Link>
        </Button>
        <Button asChild variant="ghost" size="sm">
          <Link href="/home/messages">站内消息</Link>
        </Button>
      </div>

      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>修改密码</CardTitle>
            <CardDescription>对应 Hydro 原版：home_security（/home/security）</CardDescription>
          </CardHeader>
          <CardContent>
            <ChangePasswordForm />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>更换邮箱</CardTitle>
          </CardHeader>
          <CardContent>
            <ChangeMailForm />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>两步验证（TFA）</CardTitle>
          </CardHeader>
          <CardContent>
            <TfaSection enabled={tfaEnabled} uname={session?.uname ?? ''} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>通行密钥（WebAuthn）</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <WebauthnPlaceholder enabled={authnEnabled} />
            {authenticators.length > 0 && (
              <ul className="space-y-1 text-sm text-muted-foreground">
                {authenticators.map((a, i) => (
                  <li key={a.credentialID ?? i}>
                    {a.name ?? '未命名验证器'}
                    {a.credentialType ? `（${a.credentialType}）` : ''}
                    {a.regat ? ` · 注册于 ${formatDate(new Date(a.regat).toISOString())}` : ''}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>登录会话（{sessions.length}）</CardTitle>
            <CardDescription>
              当前会话标出；删除会话会立即让对应设备下线。全部删除后须重新登录。
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {sessions.length === 0 && (
              <p className="text-sm text-muted-foreground">没有可显示的会话。</p>
            )}
            {sessions.map((s, i) => (
              <div
                key={s._id ?? i}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2"
              >
                <div className="text-sm">
                  <p className="font-medium">
                    {s.isCurrent ? '当前会话' : '会话'}
                    {s.updateGeoip && typeof s.updateGeoip === 'object'
                      ? ` · ${[s.updateGeoip.country, s.updateGeoip.city].filter(Boolean).join(' ')}`
                      : ''}
                  </p>
                  <p className="text-muted-foreground">
                    {s.updateIp ?? s.createIp ?? ''}
                    {s.updateUa ? ` · ${s.updateUa}` : ''}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    最后活动 {formatDate(s.updateAt ?? s.createAt)}
                  </p>
                </div>
                {!s.isCurrent && s._id ? (
                  <DeleteSessionButton tokenDigest={s._id} />
                ) : (
                  <span className="text-xs text-muted-foreground">当前会话不可在此删除</span>
                )}
              </div>
            ))}
            {sessions.length > 0 && (
              <div className="pt-2">
                <DeleteAllTokensButton />
              </div>
            )}
          </CardContent>
        </Card>

        {(relations.length > 0 || loginMethods.length > 0) && (
          <Card>
            <CardHeader>
              <CardTitle>第三方账号</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              {relations.map((r, i) => (
                <p key={r.platform ?? i} className="text-muted-foreground">
                  已绑定：{r.platform}
                </p>
              ))}
              {loginMethods
                .filter((m) => !relations.some((r) => r.platform === m.id))
                .map((m) => (
                  <p key={m.id} className="text-muted-foreground">
                    可绑定：{m.text ?? m.name ?? m.id}（绑定入口本批未接）
                  </p>
                ))}
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
