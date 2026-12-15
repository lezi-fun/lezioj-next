'use client';

import { useState } from 'react';
import Link from 'next/link';
import { bffFetch, HydroError } from '@/lib/hydro';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

/**
 * 注册第一步：填邮箱 → `POST /register {mail}`（`UserRegisterHandler.post`）。
 *
 * Hydro 的流程（分两步，见源码）：
 * 1. 本步只发验证码：Hydro 生成注册 token；站内开了 SMTP 校验时发邮件
 *    （回 `{mail}`，进“邮件已发送”状态）；没开时直接回
 *    `{url: "/register/<code>"}`，整页跳过去。
 * 2. 第二步在 `/register/[code]` 设用户名和密码（见 `register-code-form.tsx`）。
 * 限流：同一邮箱 60 秒 1 次、全站 1 小时 30 次，频繁提交会报 Hydro 错误。
 */
export function RegisterForm() {
  const [mail, setMail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mailSent, setMailSent] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    setMailSent(null);
    try {
      const result = await bffFetch<{ url?: string; mail?: string }>('register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ mail: mail.trim() }),
      });
      if (result.url) {
        window.location.assign(result.url);
      } else {
        setMailSent(result.mail ?? mail.trim());
      }
    } catch (e) {
      setError(e instanceof HydroError ? e.message : '发送失败，请检查网络后重试。');
    } finally {
      setSubmitting(false);
    }
  }

  if (mailSent) {
    return (
      <div className="space-y-4">
        <p role="status" className="rounded-md bg-green-500/10 px-3 py-2 text-sm">
          验证邮件已发送到 <strong>{mailSent}</strong>，请打开邮件里的链接继续注册。 （邮件 1
          小时内有效；同一邮箱 60 秒内只能发一次。）
        </p>
        <p className="text-center text-sm text-muted-foreground">
          已有账号？
          <Link href="/login" className="text-primary hover:underline">
            登录
          </Link>
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <form onSubmit={onSubmit} className="space-y-4">
        <div className="space-y-2">
          <label htmlFor="mail" className="text-sm font-medium">
            邮箱
          </label>
          <Input
            id="mail"
            type="email"
            value={mail}
            onChange={(e) => setMail(e.target.value)}
            placeholder="邮箱（用于接收注册验证链接）"
            autoComplete="email"
            required
          />
          <p className="text-xs text-muted-foreground">
            先验证邮箱，再设用户名和密码（用户名 3–31 个字符，或 2 个汉字；密码 6–255 个字符）。
          </p>
        </div>
        {error && (
          <p
            role="alert"
            className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive"
          >
            发送失败：{error}
          </p>
        )}
        <Button type="submit" className="w-full" disabled={submitting}>
          {submitting ? '发送中……' : '发送验证邮件'}
        </Button>
      </form>
      <p className="text-center text-sm text-muted-foreground">
        已有账号？
        <Link href="/login" className="text-primary hover:underline">
          登录
        </Link>
      </p>
    </div>
  );
}
