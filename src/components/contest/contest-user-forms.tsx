'use client';

import { useState } from 'react';
import { bffFetch, HydroError } from '@/lib/hydro';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

/**
 * 直接拉人参赛（`contest_user.html` 的添加区）。
 * 接线：`POST /contest/:tid/user`，`operation=add_user`，`{uids: number[], unrank}`。
 * 成功后 Hydro 回 `{url}`，此处直接刷新列表。
 */
export function ContestAddUserForm({ tid }: { tid: string }) {
  const [uids, setUids] = useState('');
  const [unrank, setUnrank] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [added, setAdded] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const list = uids
      .split(/[,，\s]+/)
      .map((s) => Number.parseInt(s, 10))
      .filter((n) => Number.isSafeInteger(n) && n > 0);
    if (list.length === 0) {
      setError('请填写至少一个有效的用户 uid（逗号分隔）。');
      return;
    }
    setSubmitting(true);
    setError(null);
    setAdded(false);
    try {
      await bffFetch<{ url?: string }>(`contest/${encodeURIComponent(tid)}/user`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ operation: 'add_user', uids: list, unrank }),
      });
      setAdded(true);
      setUids('');
      window.location.reload();
    } catch (e) {
      setError(e instanceof HydroError ? e.message : '添加失败，请检查网络后重试。');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-2">
      <div className="flex flex-wrap items-end gap-2">
        <div className="space-y-1">
          <label htmlFor="add-user-uids" className="text-sm font-medium">
            用户 uid（逗号分隔）
          </label>
          <Input
            id="add-user-uids"
            value={uids}
            onChange={(e) => setUids(e.target.value)}
            placeholder="如 5, 6, 7"
            className="w-56"
          />
        </div>
        <label className="flex items-center gap-1 pb-2 text-sm">
          <input type="checkbox" checked={unrank} onChange={(e) => setUnrank(e.target.checked)} />
          不计入排名
        </label>
        <Button type="submit" disabled={submitting || !uids.trim()}>
          {submitting ? '添加中……' : '直接拉人参赛'}
        </Button>
      </div>
      {added ? <p className="text-sm text-green-600 dark:text-green-400">已添加。</p> : null}
      {error ? <p className="text-sm text-red-600 dark:text-red-400">{error}</p> : null}
    </form>
  );
}
