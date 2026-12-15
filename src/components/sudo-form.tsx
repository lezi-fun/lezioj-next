'use client';

import { useState } from 'react';
import { bffFetch, HydroError } from '@/lib/hydro';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

/**
 * sudo 验证表单：`POST /user/sudo {password, tfa?}`。
 *
 * Hydro 的 sudo（`UserSudoHandler`）：敏感操作（安全页等）要求 1 小时内
 * 验证过，否则先跳本页；验证通过后 Hydro 把 `session.sudo` 置为现在，
 * 再回原操作（`{url}`）或 sudo 重定向页数据。没有待验证的操作时直接
 * 打开本页、提交会报 403（Hydro 侧 `session.sudoArgs` 为空），属正常。
 */
export function SudoForm({ needsTfa }: { needsTfa: boolean }) {
  const [password, setPassword] = useState('');
  const [tfa, setTfa] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!password && !tfa) {
      setError('请填写密码或两步验证码。');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      // Hydro sudo 的判定：有 tfa 参数且账号开了 TFA 时验 TFA，否则验密码。
      // 两项都填时优先验 TFA；只填密码时验密码（与原版一致）。
      const body: Record<string, string> = {};
      if (password) body.password = password;
      if (tfa) body.tfa = tfa;
      const result = await bffFetch<{ url?: string }>('user/sudo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(body),
      });
      window.location.assign(result.url ?? '/home/security');
    } catch (e) {
      setError(e instanceof HydroError ? e.message : '验证失败，请检查网络后重试。');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <p className="text-sm text-muted-foreground">
        该操作需要再次验证身份（sudo，1 小时内有效）。验证通过后会自动回到刚才的操作。
      </p>
      <div className="space-y-2">
        <label htmlFor="sudo-password" className="text-sm font-medium">
          密码
        </label>
        <Input
          id="sudo-password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="current-password"
          required={!tfa}
        />
      </div>
      {needsTfa && (
        <div className="space-y-2">
          <label htmlFor="sudo-tfa" className="text-sm font-medium">
            两步验证码（TFA）
          </label>
          <Input
            id="sudo-tfa"
            value={tfa}
            onChange={(e) => setTfa(e.target.value.replace(/\D/g, '').slice(0, 6))}
            placeholder="验证器应用里的 6 位验证码"
            autoComplete="one-time-code"
            inputMode="numeric"
          />
          <p className="text-xs text-muted-foreground">
            该账号已开启 TFA：填验证码或密码均可通过验证（Hydro 原版行为）。
          </p>
        </div>
      )}
      {error && (
        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          验证失败：{error}
        </p>
      )}
      <Button type="submit" className="w-full" disabled={submitting}>
        {submitting ? '验证中……' : '验证身份'}
      </Button>
    </form>
  );
}
