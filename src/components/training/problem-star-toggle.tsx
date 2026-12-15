'use client';

import { useState } from 'react';
import { bffFetch, HydroError } from '@/lib/hydro';

/**
 * 题目收藏星标（`partials/training_detail.html` 的题目行 `data-star` 栏 1:1）。
 *
 * 接线：`POST /p/:pid`，`operation=star`，`{star: true|false}`
 * （`ProblemDetailHandler.postStar`，调 `problem.setStar`；与
 * `components/discussion/discussion-actions.tsx` 的讨论收藏同款 BFF 方式，
 * 一律发 `operation=star` + 布尔值，不要发 `unstar`）。
 * 看他人进度时（`readOnly`）只静态展示对方的收藏状态，不发请求——
 * 切换操作只改自己的收藏，原版 `psdoc.star` 在看他人时是对方的状态。
 */
export function ProblemStarToggle({
  pid,
  starred,
  readOnly = false,
}: {
  /** 题号字符串（`pdoc.pid`，如 `P1000`；Hydro 路由按 docId 解析，见取数注释）。 */
  pid: string;
  starred: boolean;
  readOnly?: boolean;
}) {
  const [star, setStar] = useState(starred);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function toggle() {
    if (readOnly || busy) return;
    setBusy(true);
    setError(null);
    try {
      await bffFetch<{ url?: string }>(`p/${encodeURIComponent(pid)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ operation: 'star', star: !star }),
      });
      setStar(!star);
    } catch (e) {
      setError(e instanceof HydroError ? e.message : '操作失败，请检查网络后重试。');
    } finally {
      setBusy(false);
    }
  }

  if (readOnly) {
    return (
      <span title={star ? '对方已收藏' : '对方未收藏'} aria-label={star ? '对方已收藏' : '对方未收藏'}>
        {star ? '★' : '☆'}
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1">
      <button
        type="button"
        disabled={busy}
        onClick={toggle}
        title={star ? '取消收藏' : '收藏'}
        aria-label={star ? '取消收藏' : '收藏'}
        aria-pressed={star}
        className="hover:text-yellow-500 disabled:opacity-50"
      >
        {star ? '★' : '☆'}
      </button>
      {error ? <span className="text-xs text-red-600">{error}</span> : null}
    </span>
  );
}
