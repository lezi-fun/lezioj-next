'use client';

import { useState } from 'react';
import { bffFetch, HydroError } from '@/lib/hydro';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

/**
 * 找回密码第二步：`POST /lostpass/:code {code, password, verifyPassword}`。
 * 成功后 Hydro 同时清掉该账号的 TFA 与 WebAuthn（`setById` 时 `tfa: false`、
 * `authenticators: []`），回 `{url: "/"}`。两次密码须一致（6–255 字符）。
 */
export function LostpassCodeForm({ code, uname }: { code: string; uname?: string }) {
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
      const result = await bffFetch<{ url?: string }>(`lostpass/${encodeURIComponent(code)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ code, password, verifyPassword }),
      });
      window.location.assign(result.url ?? '/');
    } catch (e) {
      setError(e instanceof HydroError ? e.message : '重置失败，请检查网络后重试。');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      {uname && (
        <p className="text-sm text-muted-foreground">
          重置账号：<strong>{uname}</strong>
        </p>
      )}
      <p className="rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground">
        注意：重置密码后，该账号的两步验证（TFA）与通行密钥（WebAuthn）会被一并清除，
        须在安全页重新开启。
      </p>
      <div className="space-y-2">
        <label htmlFor="password" className="text-sm font-medium">
          新密码
        </label>
        <Input
          id="password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="新密码（6–255 个字符）"
          autoComplete="new-password"
          required
        />
      </div>
      <div className="space-y-2">
        <label htmlFor="verifyPassword" className="text-sm font-medium">
          确认新密码
        </label>
        <Input
          id="verifyPassword"
          type="password"
          value={verifyPassword}
          onChange={(e) => setVerifyPassword(e.target.value)}
          placeholder="再输入一次新密码"
          autoComplete="new-password"
          required
        />
      </div>
      {error && (
        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          重置失败：{error}
        </p>
      )}
      <Button type="submit" className="w-full" disabled={submitting}>
        {submitting ? '重置中……' : '重置密码'}
      </Button>
    </form>
  );
}
