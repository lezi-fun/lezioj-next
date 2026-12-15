'use client';

import { useState } from 'react';
import { bffFetch, HydroError } from '@/lib/hydro';
import { Button } from '@/components/ui/button';

/**
 * 收藏 / 锁定按钮（`discussion_detail.html` 的页脚区 1:1）。
 *
 * 收藏接线：`POST /discuss/:did`，`operation=star`，`{star: true|false}`。
 * 注意不要发 `unstar`（原版模板里的 `unstar` 是死值，见 `hydro.ts` 的 `starDiscussion` 注释）。
 * 锁定接线：`POST /discuss/:did`，`operation=set_lock`，`{lock: true|false}`。
 */
export function DiscussionStarLockButtons({
  did,
  starred,
  locked,
  canStar,
  canLock,
}: {
  did: string;
  starred: boolean;
  locked?: boolean;
  canStar: boolean;
  canLock: boolean;
}) {
  const [star, setStar] = useState(starred);
  const [lock, setLock] = useState(Boolean(locked));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(body: Record<string, unknown>, onOk: () => void) {
    setBusy(true);
    setError(null);
    try {
      await bffFetch<{ url?: string }>(`discuss/${encodeURIComponent(did)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(body),
      });
      onOk();
    } catch (e) {
      setError(e instanceof HydroError ? e.message : '操作失败，请检查网络后重试。');
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      {canStar ? (
        <Button
          variant="outline"
          size="sm"
          disabled={busy}
          onClick={() => run({ operation: 'star', star: !star }, () => setStar(!star))}
        >
          {star ? '★ 已收藏' : '☆ 收藏主题'}
        </Button>
      ) : null}
      {canLock ? (
        <Button
          variant="outline"
          size="sm"
          disabled={busy}
          onClick={() => run({ operation: 'set_lock', lock: !lock }, () => setLock(!lock))}
        >
          {lock ? '解锁主题' : '锁定主题'}
        </Button>
      ) : null}
      {error ? <span className="text-sm text-red-600 dark:text-red-400">{error}</span> : null}
    </span>
  );
}

/** 常用表情（原版 reaction 弹窗是 Mantine 表情选择器；此处用固定常用表情 + 自定义输入代替，不引入新依赖）。 */
const COMMON_EMOJIS = ['👍', '❤️', '😂', '😮', '😢', '🎉', '👀', '🔥'];

/**
 * 点赞（reaction）区（`discussion_detail.html` 的 `.reactions` + `reaction.page.tsx` 1:1）。
 *
 * 接线：`POST /discuss/:did`，`operation=reaction`，
 * `{nodeType: 'did' | 'drid', id: <目标文档 _id>, emoji, reverse}`。
 * 点已有表情：已点过则 `reverse=true` 取消，否则 `reverse=false` 加上；
 * 点常用表情：按本人是否已点过该表情决定 `reverse`。
 * 成功回 `{doc, sdoc}`，用回的计数刷新本区（不整页刷新）。
 */
export function DiscussionReactions({
  did,
  nodeType,
  targetId,
  counts,
  mine,
  canReact,
}: {
  did: string;
  nodeType: 'did' | 'drid';
  /** 目标文档 `_id`（帖子或楼层的 ObjectId hex）。 */
  targetId: string;
  /** `emoji -> 计数`（原版按计数倒序展示）。 */
  counts: Record<string, number>;
  /** 我对该目标点过的表情（`emoji -> 0/1`）。 */
  mine: Record<string, number>;
  canReact: boolean;
}) {
  const [state, setState] = useState(counts);
  const [myState, setMyState] = useState(mine);
  const [custom, setCustom] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function react(emoji: string) {
    const reverse = Boolean(myState[emoji]);
    setBusy(true);
    setError(null);
    try {
      const result = await bffFetch<{ doc?: { react?: Record<string, number> }; sdoc?: { react?: Record<string, number> } }>(
        `discuss/${encodeURIComponent(did)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ operation: 'reaction', nodeType, id: targetId, emoji, reverse }),
        },
      );
      if (result.doc?.react) setState(result.doc.react);
      if (result.sdoc?.react) setMyState(result.sdoc.react);
    } catch (e) {
      setError(e instanceof HydroError ? e.message : '点赞失败，请检查网络后重试。');
    } finally {
      setBusy(false);
    }
  }

  const entries = Object.entries(state)
    .filter(([, count]) => count > 0)
    .sort((a, b) => b[1] - a[1]);

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1">
        {entries.map(([emoji, count]) => (
          <button
            key={emoji}
            type="button"
            disabled={!canReact || busy}
            onClick={() => react(emoji)}
            className={`rounded-full border px-2 py-0.5 text-sm ${
              myState[emoji] ? 'border-primary bg-primary/10' : ''
            } disabled:opacity-50`}
            title={canReact ? (myState[emoji] ? '点击取消' : '点击点赞') : '无点赞权限'}
          >
            {emoji} {count}
          </button>
        ))}
        {entries.length === 0 ? <span className="text-sm text-muted-foreground">暂无点赞</span> : null}
      </div>
      {canReact ? (
        <div className="flex flex-wrap items-center gap-1">
          {COMMON_EMOJIS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              disabled={busy}
              onClick={() => react(emoji)}
              className="rounded-md border px-1.5 py-0.5 text-base hover:bg-muted disabled:opacity-50"
              title={`点赞 ${emoji}`}
            >
              {emoji}
            </button>
          ))}
          <input
            value={custom}
            onChange={(e) => setCustom(e.target.value)}
            placeholder="自定义表情"
            maxLength={4}
            className="w-24 rounded-md border bg-background px-2 py-1 text-sm"
            aria-label="自定义表情"
          />
          <Button size="sm" variant="outline" disabled={busy || !custom.trim()} onClick={() => react(custom.trim())}>
            点赞
          </Button>
        </div>
      ) : null}
      {error ? <p className="text-sm text-red-600 dark:text-red-400">{error}</p> : null}
    </div>
  );
}
