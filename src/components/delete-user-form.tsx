'use client';

import { useState } from 'react';
import Link from 'next/link';
import { bffFetch, HydroError } from '@/lib/hydro';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

/**
 * 注销账号：`POST /user/delete {password}`（Hydro `UserDeleteHandler`）。
 *
 * 注意 Hydro 的行为：**不会立即删号**，而是排一个 7 天后执行的删除任务，
 * 回 `user_delete_pending` 页。本表单只接线，提交前页面上已写清 7 天延迟。
 */
export function DeleteUserForm({ uname }: { uname: string }) {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await bffFetch('user/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ password }),
      });
      setDone(true);
    } catch (e) {
      setError(e instanceof HydroError ? e.message : '注销失败，请检查网络后重试。');
    } finally {
      setSubmitting(false);
    }
  }

  if (done) {
    return (
      <p role="status" className="rounded-md bg-green-500/10 px-3 py-2 text-sm">
        注销已安排：账号 <strong>{uname}</strong> 将在 7 天后被删除。
        在此期间不要登录该账号（原版行为：删除任务按计划执行）。
      </p>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
        警告：注销后，你的账号、提交记录与题解等数据将在 7 天后被删除，且无法恢复。 Hydro
        不会立即删号，但 7 天期限一到即执行。
      </p>
      <div className="space-y-2">
        <label htmlFor="delete-password" className="text-sm font-medium">
          输入密码确认注销（{uname}）
        </label>
        <Input
          id="delete-password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="current-password"
          required
        />
      </div>
      <label className="flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          checked={confirm}
          onChange={(e) => setConfirm(e.target.checked)}
          className="checkbox mt-0.5"
        />
        我已了解：账号将在 7 天后被删除且无法恢复。
      </label>
      {error && (
        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          注销失败：{error}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="submit" variant="destructive" disabled={submitting || !confirm}>
          {submitting ? '提交中……' : '确认注销账号'}
        </Button>
        <Button asChild variant="outline">
          <Link href="/home/security">返回安全设置</Link>
        </Button>
      </div>
    </form>
  );
}
