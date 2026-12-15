'use client';

import { useState } from 'react';
import { bffFetch, HydroError } from '@/lib/hydro';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/manage/confirm-dialog';

/**
 * 题目管理列表的行操作（`POST /p`，`operation=hide|unhide|delete`，
 * 挂在 `ProblemMainHandler` 上，`pids` 是 docId 数字数组）。
 * 删除是危险操作，执行前二次确认；成功后刷新列表。
 */
export function ProblemRowActions({
  docId,
  pid,
  hidden,
}: {
  docId: number;
  pid: string;
  hidden?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // bffFetch 的 operation 随 body 的 operation 字段发给 Hydro（见 hydroFetch 的 operation 参数）。
  async function actWithOperation(operation: 'hide' | 'unhide' | 'delete') {
    setBusy(true);
    setError(null);
    try {
      await bffFetch('p', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ pids: [docId], operation }),
      });
      window.location.reload();
    } catch (e) {
      setError(e instanceof HydroError ? e.message : '操作失败，请检查网络后重试。');
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className="inline-flex items-center gap-1">
      <Button
        size="sm"
        variant="outline"
        disabled={busy}
        onClick={() => actWithOperation(hidden ? 'unhide' : 'hide')}
      >
        {hidden ? '取消隐藏' : '隐藏'}
      </Button>
      <ConfirmDialog
        title={`确认删除题目 ${pid}？`}
        description="删除题目会同时删除它的测试数据、题解与提交记录，不可恢复。"
        confirmLabel="确认删除"
        trigger={
          <Button size="sm" variant="destructive" disabled={busy}>
            删除
          </Button>
        }
        onConfirm={() => actWithOperation('delete')}
      />
      {error && <span className="text-xs text-destructive">{error}</span>}
    </span>
  );
}
