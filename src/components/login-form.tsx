'use client';

import { loginReturnPath } from '@/lib/navigation';
import { useState } from 'react';
import Link from 'next/link';
import { bffFetch, HydroError, type LoginMethod } from '@/lib/hydro';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

/**
 * 登录表单（经 BFF `POST /login`）。
 *
 * 接线（hydrooj `handler/user.ts` UserLoginHandler）：
 * - 参数 `uname`（用户名或邮箱）+ `password` + `rememberme` + `redirect`，
 *   成功时 Hydro 在 JSON 模式下回 `{"url": ...}`（200，不是 302）；
 *   失败回 `{error:{message,params}}`，由 `HydroError` 原样显示。
 * - TFA：原版登录页在填完用户名后调 `GET /user/tfa?q=<uname>`，
 *   该账号开了 TFA 才显示 6 位验证码输入框（`tfa` 参数随登录一起发）；
 *   查无此人时接口回 `{tfa:false, authn:false}`，不报错。
 * - WebAuthn：原版另有 `authnChallenge` 流程（`GET /user/webauthn` 取
 *   challenge → 浏览器验签 → 登录时带回），本批只做入口与占位说明，
 *   未接线：有 WebAuthn 的账号请先用“密码 + TFA”登录。
 * - OAuth：`loginMethods` 由 Hydro 的 oauth providers 动态提供，
 *   本站实测为空数组；非空时渲染对应入口（跳 `/oauth/:id/login`）。
 * 登录成功后用整页跳转（`window.location.replace`），让浏览器按 Hydro
 * 回写的 `sid` Cookie 重新加载、header 刷新登录态。
 */
export function LoginForm({
  redirect,
  builtInLogin,
  loginMethods,
}: {
  redirect: string;
  builtInLogin: boolean;
  loginMethods: LoginMethod[];
}) {
  const [uname, setUname] = useState('');
  const [password, setPassword] = useState('');
  const [rememberme, setRememberme] = useState(false);
  const [tfa, setTfa] = useState('');
  const [needsTfa, setNeedsTfa] = useState(false);
  const [hasAuthn, setHasAuthn] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function probeTfa(value: string) {
    const q = value.trim();
    if (q.length < 2) {
      setNeedsTfa(false);
      setHasAuthn(false);
      return;
    }
    try {
      const res = await bffFetch<{ tfa?: boolean; authn?: boolean }>(
        `user/tfa?q=${encodeURIComponent(q)}`,
      );
      setNeedsTfa(res.tfa === true);
      setHasAuthn(res.authn === true);
    } catch {
      // 探针失败不挡登录（Hydro 不可达时提交阶段会再报错）。
      setNeedsTfa(false);
      setHasAuthn(false);
    }
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const result = await bffFetch<{ url?: string }>('login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          uname: uname.trim(),
          password,
          rememberme,
          redirect,
          ...(needsTfa && tfa ? { tfa } : {}),
        }),
      });
      window.location.replace(loginReturnPath(result.url || redirect));
    } catch (e) {
      setError(e instanceof HydroError ? e.message : '登录失败，请检查网络后重试。');
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-4">
      {loginMethods.length > 0 && (
        <div className="space-y-2">
          <p className="text-sm text-muted-foreground">第三方登录</p>
          <div className="flex flex-wrap gap-2">
            {loginMethods.map((m) => (
              <Button key={m.id} asChild variant="outline">
                <a href={`/oauth/${encodeURIComponent(m.id)}/login?redirect=${encodeURIComponent(redirect)}`}>
                  {m.text ?? m.name ?? m.id}
                </a>
              </Button>
            ))}
          </div>
        </div>
      )}
      {!builtInLogin ? (
        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          本站已关闭内置密码登录，请使用上方的第三方登录。
        </p>
      ) : (
        <form onSubmit={onSubmit} className="space-y-4">
          <div className="space-y-2">
            <label htmlFor="uname" className="text-sm font-medium">
              用户名或邮箱
            </label>
            <Input
              id="uname"
              value={uname}
              onChange={(e) => setUname(e.target.value)}
              onBlur={() => probeTfa(uname)}
              placeholder="用户名或邮箱"
              autoComplete="username"
              required
            />
          </div>
          <div className="space-y-2">
            <label htmlFor="password" className="text-sm font-medium">
              密码
            </label>
            <Input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="密码"
              autoComplete="current-password"
              required
            />
          </div>
          {needsTfa && (
            <div className="space-y-2">
              <label htmlFor="tfa" className="text-sm font-medium">
                两步验证码（TFA）
              </label>
              <Input
                id="tfa"
                value={tfa}
                onChange={(e) => setTfa(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="验证器应用里的 6 位验证码"
                autoComplete="one-time-code"
                inputMode="numeric"
                required
              />
              <p className="text-xs text-muted-foreground">
                该账号已开启两步验证，请填写验证器应用里的 6 位验证码。
              </p>
            </div>
          )}
          {hasAuthn && !needsTfa && (
            <p className="rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground">
              此页面暂不支持通行密钥，请使用其他可用的登录方式。
            </p>
          )}
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={rememberme}
              onChange={(e) => setRememberme(e.target.checked)}
              className="checkbox"
            />
            记住我
          </label>
          {error && (
            <p
              role="alert"
              className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive"
            >
              登录失败：{error}
            </p>
          )}
          <Button type="submit" className="w-full" disabled={submitting}>
            {submitting ? '正在登录…' : '登录'}
          </Button>
        </form>
      )}
      <p className="text-center text-sm text-muted-foreground">
        <Link href="/lostpass" className="text-primary hover:underline">
          忘记密码
        </Link>
        {' · '}
        还没有账号？
        <Link href="/register" className="text-primary hover:underline">
          注册
        </Link>
      </p>
    </div>
  );
}
