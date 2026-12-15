'use client';

import { useState } from 'react';
import { bffFetch, HydroError } from '@/lib/hydro';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/manage/confirm-dialog';

/** 发帖成功后刷新页面（Hydro 的 `back()` 在 JSON 模式下回 `{url}`，无 url 时刷新即可）。 */
function usePostToDiscussion(did: string) {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function post(body: Record<string, unknown>): Promise<boolean> {
    setSubmitting(true);
    setError(null);
    try {
      const result = await bffFetch<{ url?: string }>(`discuss/${encodeURIComponent(did)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(body),
      });
      if (result.url) window.location.assign(result.url);
      else window.location.reload();
      return true;
    } catch (e) {
      setError(e instanceof HydroError ? e.message : '操作失败，请检查网络后重试。');
      return false;
    } finally {
      setSubmitting(false);
    }
  }

  return { post, submitting, error, setError };
}

/**
 * 回帖表单（`components/comments_discussion.html` 的楼层发帖区 1:1）。
 * 接线：`POST /discuss/:did`，`operation=reply`，`{content}`。
 * 帖子被锁时 Hydro 拒收，表单只读提示（原版同款）。
 */
export function DiscussionReplyForm({ did, locked }: { did: string; locked?: boolean }) {
  const [content, setContent] = useState('');
  const { post, submitting, error } = usePostToDiscussion(did);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!content.trim()) return;
    const ok = await post({ operation: 'reply', content });
    if (ok) setContent('');
  }

  return (
    <form onSubmit={onSubmit} className="space-y-2">
      <textarea
        value={content}
        onChange={(e) => setContent(e.target.value)}
        required
        readOnly={locked}
        rows={4}
        className="w-full rounded-md border bg-background px-3 py-2 text-sm"
        placeholder={locked ? '讨论已锁定，无法再回复。' : '写下你的回复……（支持 Markdown，@ 用户请用 @[](/user/<uid>) 格式）'}
      />
      <Button type="submit" disabled={submitting || locked || !content.trim()}>
        {submitting ? '发送中……' : '发表回复'}
      </Button>
      {error ? <p className="text-sm text-red-600 dark:text-red-400">{error}</p> : null}
    </form>
  );
}

/** 楼中楼回复/编辑的内联小表单（点“回复/编辑”后在对应楼层下展开）。 */
export function DiscussionTailReplyForm({
  did,
  drid,
  drrid,
  initialContent,
  onDone,
  autoFocus,
}: {
  did: string;
  drid: string;
  /** 有值时为编辑楼中楼（`edit_tail_reply`），无值时为新增楼中楼（`tail_reply`）。 */
  drrid?: string;
  initialContent?: string;
  onDone?: () => void;
  autoFocus?: boolean;
}) {
  const [content, setContent] = useState(initialContent ?? '');
  const { post, submitting, error } = usePostToDiscussion(did);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!content.trim()) return;
    const ok = drrid
      ? await post({ operation: 'edit_tail_reply', drid, drrid, content })
      : await post({ operation: 'tail_reply', drid, content });
    if (ok) {
      setContent('');
      onDone?.();
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-2">
      <textarea
        value={content}
        onChange={(e) => setContent(e.target.value)}
        required
        rows={3}
        autoFocus={autoFocus}
        className="w-full rounded-md border bg-background px-3 py-2 text-sm"
        placeholder={drrid ? '编辑回复……' : '回复这条楼层……'}
      />
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={submitting || !content.trim()}>
          {submitting ? '发送中……' : drrid ? '更新' : '回复'}
        </Button>
        <Button type="button" size="sm" variant="outline" onClick={onDone}>
          取消
        </Button>
      </div>
      {error ? <p className="text-sm text-red-600 dark:text-red-400">{error}</p> : null}
    </form>
  );
}

/** 编辑自己楼层的内联表单（`edit_reply`）。 */
export function DiscussionEditReplyForm({
  did,
  drid,
  initialContent,
  onDone,
}: {
  did: string;
  drid: string;
  initialContent: string;
  onDone?: () => void;
}) {
  const [content, setContent] = useState(initialContent);
  const { post, submitting, error } = usePostToDiscussion(did);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!content.trim()) return;
    const ok = await post({ operation: 'edit_reply', drid, content });
    if (ok) onDone?.();
  }

  return (
    <form onSubmit={onSubmit} className="space-y-2">
      <textarea
        value={content}
        onChange={(e) => setContent(e.target.value)}
        required
        rows={4}
        autoFocus
        className="w-full rounded-md border bg-background px-3 py-2 text-sm"
      />
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={submitting || !content.trim()}>
          {submitting ? '保存中……' : '更新'}
        </Button>
        <Button type="button" size="sm" variant="outline" onClick={onDone}>
          取消
        </Button>
      </div>
      {error ? <p className="text-sm text-red-600 dark:text-red-400">{error}</p> : null}
    </form>
  );
}

/** 删除楼层 / 楼中楼按钮（先弹确认框再发请求；权限由调用方按原版规则判断后决定是否渲染）。 */
export function DiscussionDeleteButton({
  did,
  drid,
  drrid,
  label,
}: {
  did: string;
  drid: string;
  drrid?: string;
  label?: string;
}) {
  const { post, submitting, error } = usePostToDiscussion(did);
  const operation = drrid ? 'delete_tail_reply' : 'delete_reply';
  const body: Record<string, unknown> = drrid ? { operation, drid, drrid } : { operation, drid };

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <ConfirmDialog
        title="删除这条回复？"
        description={
          drrid
            ? '删除后该楼中楼回复无法恢复。'
            : '删除后该楼层及其中全部楼中楼回复都会被清除，无法恢复。'
        }
        trigger={
          <button type="button" disabled={submitting} className="text-sm text-red-600 hover:underline disabled:opacity-50 dark:text-red-400">
            {label ?? '删除'}
          </button>
        }
        onConfirm={() => {
          void post(body);
        }}
      />
      {error ? <span className="text-sm text-red-600 dark:text-red-400">{error}</span> : null}
    </span>
  );
}
