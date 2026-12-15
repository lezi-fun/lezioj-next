'use client';

import { useState } from 'react';
import Link from 'next/link';
import { bffFetch, HydroError } from '@/lib/hydro';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

/**
 * 注册第二步：凭邮件里的 code 设用户名和密码
 * （`POST /register/:code {uname, password, verifyPassword, code}`）。
 *
 * 校验按 Hydro 原版（`Types.Username / Types.Password`）：
 * 用户名 3–31 个字符（或 2 个汉字），密码 6–255 个字符，两次密码须一致。
 * `lockUsername` 时用户名由 OAuth 提供方锁定、不可改（此时只设密码）。
 * 成功回 `{url}`（跳个人设置页），整页跳转以刷新登录态。
 */
export function RegisterCodeForm({
  code,
  mail,
  lockUsername,
  lockedUname,
}: {
  code: string;
  mail?: string;
  lockUsername?: boolean;
  lockedUname?: string;
}) {
  const [uname, setUname] = useState(lockedUname ?? '');
  const [password, setPassword] = useState('');
  const [verifyPassword, setVerifyPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (password !== verifyPassword) {
      setError('两次输入的密码不一致。');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const result = await bffFetch<{ url?: string }>(`register/${encodeURIComponent(code)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ uname: uname.trim(), password, verifyPassword, code }),
      });
      window.location.assign(result.url ?? '/home/settings/preference');
    } catch (e) {
      setError(e instanceof HydroError ? e.message : '注册失败，请检查网络后重试。');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      {mail && (
        <p className="text-sm text-muted-foreground">
          注册邮箱：<strong>{mail}</strong>
        </p>
      )}
      <div className="space-y-2">
        <label htmlFor="uname" className="text-sm font-medium">
          用户名
        </label>
        <Input
          id="uname"
          value={uname}
          onChange={(e) => setUname(e.target.value)}
          placeholder="用户名（3–31 个字符，或 2 个汉字）"
          autoComplete="username"
          disabled={lockUsername}
          required
        />
        {lockUsername && (
          <p className="text-xs text-muted-foreground">用户名由登录提供方锁定，不可修改。</p>
        )}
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
          placeholder="密码（6–255 个字符）"
          autoComplete="new-password"
          required
        />
      </div>
      <div className="space-y-2">
        <label htmlFor="verifyPassword" className="text-sm font-medium">
          确认密码
        </label>
        <Input
          id="verifyPassword"
          type="password"
          value={verifyPassword}
          onChange={(e) => setVerifyPassword(e.target.value)}
          placeholder="再输入一次密码"
          autoComplete="new-password"
          required
        />
      </div>
      {error && (
        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          注册失败：{error}
        </p>
      )}
      <Button type="submit" className="w-full" disabled={submitting}>
        {submitting ? '注册中……' : '完成注册'}
      </Button>
      <p className="text-center text-sm text-muted-foreground">
        已有账号？
        <Link href="/login" className="text-primary hover:underline">
          登录
        </Link>
      </p>
    </form>
  );
}
