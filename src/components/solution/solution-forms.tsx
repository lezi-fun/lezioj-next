'use client';

import { useState } from 'react';
import { bffFetch, HydroError } from '@/lib/hydro';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/manage/confirm-dialog';

/**
 * 题解 POST 接线（`components/comments_solution.html` 的表单 1:1）。
 *
 * 操作名与 `handler/problem.ts` 的 `ProblemSolutionHandler` 对应：
 * `submit` 发表题解 / `edit_solution` / `delete_solution` /
 * `reply` 回复 / `edit_reply` / `delete_reply` / `upvote` / `downvote`。
 * 注意：这里的 `operation` 是必须的——与题目提交（`ProblemSubmitHandler`
 * 只有通用 `post()`，发 operation 会 405）不同，题解 handler 的各个
 * `post*` 就是靠 operation 分发的。
 *
 * 成功后刷新页面（Hydro 的 `back()` 在 JSON 模式下回 `{url}`，无 url 时刷新即可）。
 */
function usePostToSolution(pid: string) {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function post(body: Record<string, unknown>): Promise<boolean> {
    setSubmitting(true);
    setError(null);
    try {
      const result = await bffFetch<{ url?: string }>(`p/${encodeURIComponent(pid)}/solution`, {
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
 * 顶部发表题解表单（`comments_solution.html` 的首个 `dczcomments__item` 1:1）。
 * 原版：当前用户信息 + Markdown 文本框 + `分享 (Ctrl+Enter)` 提交。
 */
export function SolutionComposer({ pid, uname }: { pid: string; uname: string }) {
  const [content, setContent] = useState('');
  const { post, submitting, error } = usePostToSolution(pid);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!content.trim()) return;
    const ok = await post({ operation: 'submit', content });
    if (ok) setContent('');
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    // 原版 `data-hotkey="ctrl+enter:submit"`。
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault();
      if (content.trim() && !submitting) {
        void post({ operation: 'submit', content });
      }
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-2">
      <p className="text-sm text-muted-foreground">当前用户：{uname}</p>
      <textarea
        value={content}
        onChange={(e) => setContent(e.target.value)}
        onKeyDown={onKeyDown}
        required
        rows={6}
        className="w-full rounded-md border bg-background px-3 py-2 text-sm"
        placeholder="发表您的题解（支持 Markdown，Ctrl+Enter 提交）"
      />
      <Button type="submit" disabled={submitting || !content.trim()}>
        {submitting ? '分享中……' : '分享 (Ctrl+Enter)'}
      </Button>
      {error ? <p className="text-sm text-red-600 dark:text-red-400">{error}</p> : null}
    </form>
  );
}

/** 编辑自己题解的内联表单（`edit_solution`，内容为 Markdown 原文）。 */
export function SolutionEditForm({
  pid,
  psid,
  initialContent,
  onDone,
}: {
  pid: string;
  psid: string;
  initialContent: string;
  onDone?: () => void;
}) {
  const [content, setContent] = useState(initialContent);
  const { post, submitting, error } = usePostToSolution(pid);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!content.trim()) return;
    const ok = await post({ operation: 'edit_solution', psid, content });
    if (ok) onDone?.();
  }

  return (
    <form onSubmit={onSubmit} className="space-y-2">
      <textarea
        value={content}
        onChange={(e) => setContent(e.target.value)}
        required
        rows={6}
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

/** 题解下的回复表单（`reply`；点“回复”后在对应题解下展开）。 */
export function SolutionReplyForm({
  pid,
  psid,
  onDone,
  autoFocus,
}: {
  pid: string;
  psid: string;
  onDone?: () => void;
  autoFocus?: boolean;
}) {
  const [content, setContent] = useState('');
  const { post, submitting, error } = usePostToSolution(pid);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!content.trim()) return;
    const ok = await post({ operation: 'reply', psid, content });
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
        placeholder="回复这篇题解……（支持 Markdown）"
      />
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={submitting || !content.trim()}>
          {submitting ? '发送中……' : '回复'}
        </Button>
        <Button type="button" size="sm" variant="outline" onClick={onDone}>
          取消
        </Button>
      </div>
      {error ? <p className="text-sm text-red-600 dark:text-red-400">{error}</p> : null}
    </form>
  );
}

/** 编辑自己回复的内联表单（`edit_reply`）。 */
export function SolutionReplyEditForm({
  pid,
  psid,
  psrid,
  initialContent,
  onDone,
}: {
  pid: string;
  psid: string;
  psrid: string;
  initialContent: string;
  onDone?: () => void;
}) {
  const [content, setContent] = useState(initialContent);
  const { post, submitting, error } = usePostToSolution(pid);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!content.trim()) return;
    const ok = await post({ operation: 'edit_reply', psid, psrid, content });
    if (ok) onDone?.();
  }

  return (
    <form onSubmit={onSubmit} className="space-y-2">
      <textarea
        value={content}
        onChange={(e) => setContent(e.target.value)}
        required
        rows={3}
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

/** 删除题解按钮（先弹确认框再发请求；权限由调用方按原版规则判断后决定是否渲染）。 */
export function SolutionDeleteButton({
  pid,
  psid,
  label,
}: {
  pid: string;
  psid: string;
  label?: string;
}) {
  const { post, submitting, error } = usePostToSolution(pid);

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <ConfirmDialog
        title="删除这篇题解？"
        description="删除后该题解及其中全部回复都会被清除，无法恢复。"
        trigger={
          <button type="button" disabled={submitting} className="hover:underline disabled:opacity-50">
            {label ?? '删除'}
          </button>
        }
        onConfirm={() => {
          void post({ operation: 'delete_solution', psid });
        }}
      />
      {error ? <span className="text-sm text-red-600 dark:text-red-400">{error}</span> : null}
    </span>
  );
}

/** 删除题解下的一条回复（先弹确认框再发请求）。 */
export function SolutionReplyDeleteButton({
  pid,
  psid,
  psrid,
}: {
  pid: string;
  psid: string;
  psrid: string;
}) {
  const { post, submitting, error } = usePostToSolution(pid);

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <ConfirmDialog
        title="删除这条回复？"
        description="删除后该回复无法恢复。"
        trigger={
          <button type="button" disabled={submitting} className="hover:underline disabled:opacity-50">
            删除
          </button>
        }
        onConfirm={() => {
          void post({ operation: 'delete_reply', psid, psrid });
        }}
      />
      {error ? <span className="text-sm text-red-600 dark:text-red-400">{error}</span> : null}
    </span>
  );
}

/**
 * 好评 / 差评按钮（`comments_solution.html` 的投票列 1:1）。
 * 有投票权限时显示票数 + 两个按钮，当前投票方向高亮；无权限时只显示票数。
 * Hydro 的 `vote` 不是开关：重复投同一方向票数不变（`model/solution.ts` 的
 * `vote` 会减掉已有的票再加），所以这里不做本地取反，只按服务端结果刷新。
 */
export function SolutionVoteButtons({
  pid,
  psid,
  vote,
  userVote,
  canVote,
}: {
  pid: string;
  psid: string;
  vote: number;
  /** 当前用户对这篇题解的投票：1 好评、-1 差评、0/缺失 未投票。 */
  userVote: number;
  canVote: boolean;
}) {
  const { post, submitting } = usePostToSolution(pid);

  if (!canVote) {
    return <div className="text-center text-lg font-bold">{vote}</div>;
  }
  return (
    <div className="flex flex-col items-center gap-1">
      <div className="text-lg font-bold">{vote}</div>
      <button
        type="button"
        disabled={submitting}
        aria-label="好评"
        title="好评"
        onClick={() => void post({ operation: 'upvote', psid })}
        className={`rounded px-2 py-0.5 text-lg leading-none hover:bg-muted disabled:opacity-50 ${
          userVote === 1 ? 'bg-primary/15 text-primary' : ''
        }`}
      >
        ▲
      </button>
      <button
        type="button"
        disabled={submitting}
        aria-label="差评"
        title="差评"
        onClick={() => void post({ operation: 'downvote', psid })}
        className={`rounded px-2 py-0.5 text-lg leading-none hover:bg-muted disabled:opacity-50 ${
          userVote === -1 ? 'bg-primary/15 text-primary' : ''
        }`}
      >
        ▼
      </button>
    </div>
  );
}

/** 复制题解详情链接（原版 `data-copylink` 的同款行为）。 */
export function SolutionCopyLink({ pid, sid }: { pid: string; sid: string }) {
  const [copied, setCopied] = useState(false);

  async function onCopy() {
    const url = `${window.location.origin}/p/${encodeURIComponent(pid)}/solution/${encodeURIComponent(sid)}`;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // 剪贴板不可用时退回传统方式。
      const input = document.createElement('input');
      input.value = url;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  }

  return (
    <button type="button" className="hover:underline" onClick={onCopy} title="复制链接">
      {copied ? '已复制' : '复制链接'}
    </button>
  );
}
