'use client';

import { useState } from 'react';
import Link from 'next/link';
import { bffFetch, HydroError } from '@/lib/hydro';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/manage/confirm-dialog';

/**
 * 重判全部提交（P1）。
 *
 * 原版 `partials/problem_sidebar_normal.html:61-63`：有
 * `PERM_REJUDGE_PROBLEM` 时侧栏显示 “Rejudge all submissions”，
 * POST `operation=rejudge` 到题目详情（`handler/problem.ts` 的
 * `ProblemDetailHandler.postRejudge`：校验权限后把本题全部未取消、
 * 非 hack、非预测试的提交 reset 并重新判题，成功回 `back()`）。
 *
 * 本组件走既有 BFF 薄透传：`bffFetch` POST `/api/hydro/p/:pid`，
 * body `{operation: 'rejudge'}`（题解 POST 同款做法，见
 * `components/solution/solution-forms.tsx`）；BFF 已删 Referer /
 * accept-encoding、回包删 content-encoding。
 *
 * 确认弹窗用站内共用的 `ConfirmDialog`。与 `DangerousAction` 的占位
 * 不同：这里点确认后**真实发请求**。
 *
 * 成功只代表 Hydro 已接受重判、把提交 reset 进判题队列，判题本身是
 * 异步的，所以不跳页，只显示成功提示 + 到提交记录页查看进度的链接；
 * 失败显示 Hydro 返回的真实错误信息。
 */
export function ProblemRejudgeButton({ pid }: { pid: string }) {
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function onConfirm() {
    setError(null);
    try {
      await bffFetch(`p/${encodeURIComponent(pid)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ operation: 'rejudge' }),
      });
      setDone(true);
    } catch (e) {
      // 确认后真实发请求失败：显示 Hydro 返回的真实错误，不吞错。
      // 这里不 rethrow：ConfirmDialog 收到 resolve 后会关弹窗，
      // 错误文案显示在按钮下方（与题解表单同款 inline 报错）。
      setError(e instanceof HydroError ? e.message : '重判请求失败，请检查网络后重试。');
    }
  }

  return (
    <div className="space-y-2">
      <ConfirmDialog
        title="重判全部提交"
        description="将把本题全部提交（不含已取消、Hack 与预测试记录）重置并重新评测。提交量大时需要一段时间，期间分数与状态会陆续变化。此操作不可撤销。"
        confirmLabel="确认重判"
        trigger={
          <Button variant="destructive" className="w-full">
            重判全部提交
          </Button>
        }
        onConfirm={onConfirm}
      />
      {done && (
        <p
          role="status"
          className="rounded-md bg-green-500/10 px-3 py-2 text-sm text-green-700 dark:text-green-400"
        >
          已提交重判请求，全部提交正在重新评测。
          <Link href={`/record?pid=${encodeURIComponent(pid)}`} className="ml-1 underline">
            查看提交记录
          </Link>
        </p>
      )}
      {error && (
        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          重判失败：{error}
        </p>
      )}
    </div>
  );
}
