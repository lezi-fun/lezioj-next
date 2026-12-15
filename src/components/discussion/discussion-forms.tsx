'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { bffFetch, HydroError } from '@/lib/hydro';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ConfirmDialog } from '@/components/manage/confirm-dialog';

/**
 * 新建讨论帖表单（`discussion_create.html` + `partials/discussion_edit_form.html` 1:1）。
 *
 * 接线：`POST /discuss/:type/:name/create`，无 operation（`DiscussionCreateHandler.post`），
 * `{title, content, highlight, pin}`。highlight/pin 无权限时禁用（原版同款，Hydro
 * 服务端也会校验）。成功回 `{did, url}`，跳详情页。
 * 生产实交验证留待测试域。
 */
export function DiscussionCreateForm({
  type,
  name,
  nodeTitle,
  canHighlight,
  canPin,
}: {
  type: string;
  name: string;
  nodeTitle: string;
  canHighlight: boolean;
  canPin: boolean;
}) {
  const router = useRouter();
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [highlight, setHighlight] = useState(false);
  const [pin, setPin] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const result = await bffFetch<{ url?: string; did?: string }>(
        `discuss/${encodeURIComponent(type)}/${encodeURIComponent(name)}/create`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ title, content, highlight, pin }),
        },
      );
      if (result.url) router.push(result.url);
      else if (result.did) router.push(`/discussion/${result.did}`);
      else router.push(`/discussion/node/${type}/${encodeURIComponent(name)}`);
    } catch (e) {
      setError(e instanceof HydroError ? e.message : '创建失败，请检查网络后重试。');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <p className="text-sm text-muted-foreground">在「{nodeTitle}」下新建讨论（支持 Markdown，Ctrl+Enter 提交）。</p>
      <div className="space-y-1">
        <label htmlFor="discussion-title" className="text-sm font-medium">
          标题
        </label>
        <Input
          id="discussion-title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          required
          maxLength={100}
          placeholder="标题"
          autoFocus
        />
      </div>
      <div className="flex flex-wrap gap-4 text-sm">
        <label className="flex items-center gap-1">
          <input type="checkbox" checked={highlight} disabled={!canHighlight} onChange={(e) => setHighlight(e.target.checked)} />
          高亮{!canHighlight ? '（无权限）' : ''}
        </label>
        <label className="flex items-center gap-1">
          <input type="checkbox" checked={pin} disabled={!canPin} onChange={(e) => setPin(e.target.checked)} />
          置顶{!canPin ? '（无权限）' : ''}
        </label>
      </div>
      <div className="space-y-1">
        <label htmlFor="discussion-content" className="text-sm font-medium">
          内容
        </label>
        <textarea
          id="discussion-content"
          value={content}
          onChange={(e) => setContent(e.target.value)}
          required
          rows={12}
          className="w-full rounded-md border bg-background px-3 py-2 text-sm"
          placeholder="支持 Markdown……"
        />
      </div>
      <div className="flex gap-2">
        <Button type="submit" disabled={submitting || !title.trim() || !content.trim()}>
          {submitting ? '创建中……' : '创建'}
        </Button>
        <Button type="button" variant="outline" onClick={() => router.back()}>
          取消
        </Button>
      </div>
      {error ? <p className="text-sm text-red-600 dark:text-red-400">{error}</p> : null}
    </form>
  );
}

/**
 * 编辑讨论帖表单（`discussion_edit.html` 1:1）。
 *
 * 接线：`POST /discuss/:did/edit`，`operation=update`，`{title, content, highlight, pin}`。
 * 删除帖子：同接口 `operation=delete`（`hydro.ts` 的 `deleteDiscussion`），
 * 先弹确认框再发 BFF POST；成功后 Hydro 在 JSON 里回 `url`（所属节点页，
 * 原版 `postDelete` 的重定向），跳过去；没回 `url` 时回讨论列表。
 * 真实删除验证留给用户在 ojdev 上做（勿删真实讨论做测试）。
 */
export function DiscussionEditForm({
  did,
  initialTitle,
  initialContent,
  initialHighlight,
  initialPin,
  canHighlight,
  canPin,
  canDelete,
}: {
  did: string;
  initialTitle: string;
  initialContent: string;
  initialHighlight: boolean;
  initialPin: boolean;
  canHighlight: boolean;
  canPin: boolean;
  canDelete: boolean;
}) {
  const router = useRouter();
  const [title, setTitle] = useState(initialTitle);
  const [content, setContent] = useState(initialContent);
  const [highlight, setHighlight] = useState(initialHighlight);
  const [pin, setPin] = useState(initialPin);
  const [submitting, setSubmitting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const result = await bffFetch<{ url?: string }>(`discuss/${encodeURIComponent(did)}/edit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ operation: 'update', title, content, highlight, pin }),
      });
      if (result.url) router.push(result.url);
      else router.push(`/discussion/${did}`);
    } catch (e) {
      setError(e instanceof HydroError ? e.message : '保存失败，请检查网络后重试。');
    } finally {
      setSubmitting(false);
    }
  }

  // 删除讨论（原版 `discussion_edit.html` 的 Delete 按钮，`operation=delete`）：
  // 确认后发 BFF POST，成功后跳 Hydro 回的节点页（`url`），没回则回讨论列表，
  // 避免留在已删帖子的编辑页。失败时留在本页显示错误。
  async function handleDelete() {
    setDeleting(true);
    setError(null);
    try {
      const result = await bffFetch<{ url?: string }>(`discuss/${encodeURIComponent(did)}/edit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ operation: 'delete' }),
      });
      window.location.assign(result.url ?? '/discussion');
    } catch (e) {
      setError(e instanceof HydroError ? e.message : '删除失败，请检查网络后重试。');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="space-y-1">
        <label htmlFor="discussion-edit-title" className="text-sm font-medium">
          标题
        </label>
        <Input
          id="discussion-edit-title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          required
          maxLength={100}
          autoFocus
        />
      </div>
      <div className="flex flex-wrap gap-4 text-sm">
        <label className="flex items-center gap-1">
          <input type="checkbox" checked={highlight} disabled={!canHighlight} onChange={(e) => setHighlight(e.target.checked)} />
          高亮{!canHighlight ? '（无权限，沿用原值）' : ''}
        </label>
        <label className="flex items-center gap-1">
          <input type="checkbox" checked={pin} disabled={!canPin} onChange={(e) => setPin(e.target.checked)} />
          置顶{!canPin ? '（无权限，沿用原值）' : ''}
        </label>
      </div>
      <div className="space-y-1">
        <label htmlFor="discussion-edit-content" className="text-sm font-medium">
          内容
        </label>
        <textarea
          id="discussion-edit-content"
          value={content}
          onChange={(e) => setContent(e.target.value)}
          required
          rows={12}
          className="w-full rounded-md border bg-background px-3 py-2 text-sm"
        />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={submitting || !title.trim() || !content.trim()}>
          {submitting ? '保存中……' : '更新'}
        </Button>
        <Button type="button" variant="outline" onClick={() => router.back()}>
          取消
        </Button>
        {canDelete ? (
          <ConfirmDialog
            title="删除这篇讨论？"
            description="删除后帖子与全部回复、编辑历史都会被清除，无法恢复（Hydro 原版行为）。"
            confirmLabel="确认删除"
            trigger={
              <Button type="button" variant="destructive" disabled={submitting || deleting}>
                {deleting ? '删除中……' : '删除讨论'}
              </Button>
            }
            onConfirm={() => handleDelete()}
          />
        ) : null}
      </div>
      {error ? <p className="text-sm text-red-600 dark:text-red-400">{error}</p> : null}
    </form>
  );
}
