'use client';

import { useState } from 'react';
import Link from 'next/link';
import { bffFetch, HydroError } from '@/lib/hydro';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

/**
 * 找回密码第一步：填注册邮箱 → `POST /lostpass {mail}`。
 * Hydro 发含重置链接的邮件（回邮件已发送页）。注意：Hydro 要求
 * `smtp.user` 已配，否则直接报“Cannot send mail”；邮箱未注册报用户不存在。
 */
export function LostpassForm() {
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
      await bffFetch('lostpass', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ mail: mail.trim() }),
      });
      setMailSent(mail.trim());
    } catch (e) {
      setError(e instanceof HydroError ? e.message : '发送失败，请检查网络后重试。');
    } finally {
      setSubmitting(false);
    }
  }

  if (mailSent) {
    return (
      <p role="status" className="rounded-md bg-green-500/10 px-3 py-2 text-sm">
        重置密码的邮件已发送到 <strong>{mailSent}</strong>，请打开邮件里的链接继续操作。 （链接 1
        小时内有效。）
      </p>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="space-y-2">
        <label htmlFor="mail" className="text-sm font-medium">
          注册邮箱
        </label>
        <Input
          id="mail"
          type="email"
          value={mail}
          onChange={(e) => setMail(e.target.value)}
          placeholder="注册时用的邮箱"
          autoComplete="email"
          required
        />
      </div>
      {error && (
        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          发送失败：{error}
        </p>
      )}
      <Button type="submit" className="w-full" disabled={submitting}>
        {submitting ? '发送中……' : '发送重置邮件'}
      </Button>
      <p className="text-center text-sm text-muted-foreground">
        想起密码了？
        <Link href="/login" className="text-primary hover:underline">
          登录
        </Link>
      </p>
    </form>
  );
}
