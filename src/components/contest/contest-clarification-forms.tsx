'use client';

import { useState } from 'react';
import { bffFetch, HydroError, type Tdoc } from '@/lib/hydro';
import { Button } from '@/components/ui/button';

/** 发澄清的 POST 目标（`ContestClarificationHandler.postClarification`，operation=clarification）。 */
function usePostClarification(tid: string) {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  async function post(body: Record<string, unknown>): Promise<boolean> {
    setSubmitting(true);
    setError(null);
    setSent(false);
    try {
      await bffFetch<{ url?: string }>(`contest/${encodeURIComponent(tid)}/clarification`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ operation: 'clarification', ...body }),
      });
      setSent(true);
      return true;
    } catch (e) {
      setError(e instanceof HydroError ? e.message : '发送失败，请检查网络后重试。');
      return false;
    } finally {
      setSubmitting(false);
    }
  }

  return { post, submitting, error, sent };
}

/**
 * 回复某条澄清（`contest_clarification.html` 的回复区）。
 * 接线：`POST /contest/:tid/clarification`，`operation=clarification`，`{did, content}`。
 * 回复后 Hydro 会站内信通知提问者。
 */
export function ClarificationReplyForm({ tid, did }: { tid: string; did: string }) {
  const [content, setContent] = useState('');
  const { post, submitting, error, sent } = usePostClarification(tid);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!content.trim()) return;
    const ok = await post({ did, content });
    if (ok) {
      setContent('');
      window.location.reload();
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-2">
      <textarea
        value={content}
        onChange={(e) => setContent(e.target.value)}
        required
        rows={2}
        className="w-full rounded-md border bg-background px-3 py-2 text-sm"
        placeholder="裁判回复……"
      />
      <Button type="submit" size="sm" disabled={submitting || !content.trim()}>
        {submitting ? '发送中……' : '回复澄清'}
      </Button>
      {sent ? <span className="text-sm text-green-600 dark:text-green-400">已回复。</span> : null}
      {error ? <p className="text-sm text-red-600 dark:text-red-400">{error}</p> : null}
    </form>
  );
}

/**
 * 广播澄清（`contest_clarification.html` 的广播区）。
 * 接线：`POST /contest/:tid/clarification`，`operation=clarification`，
 * `{content, subject}`（不带 `did` 即为广播）。subject：0 综合问题、-1 技术问题、其余为题号 docId。
 * 广播后 Hydro 会站内信通知全部已订阅选手（进行中为提醒，未开始为普通消息）。
 */
export function ClarificationBroadcastForm({ tid, tdoc, problemTitles }: { tid: string; tdoc: Tdoc; problemTitles?: Record<string, string> }) {
  const [subject, setSubject] = useState('0');
  const [content, setContent] = useState('');
  const { post, submitting, error, sent } = usePostClarification(tid);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!content.trim()) return;
    const ok = await post({ content, subject: Number(subject) });
    if (ok) {
      setContent('');
      window.location.reload();
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <div className="space-y-1">
        <label htmlFor="broadcast-subject" className="text-sm font-medium">
          主题
        </label>
        <select
          id="broadcast-subject"
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          className="w-full rounded-md border bg-background px-3 py-2 text-sm"
        >
          <option value="0">综合问题</option>
          <option value="-1">技术问题</option>
          {tdoc.pids.map((pid, index) => (
            <option key={pid} value={pid}>
              {String.fromCharCode(65 + (index % 26))}. {problemTitles?.[String(pid)] ?? `题目 ${pid}`}
            </option>
          ))}
        </select>
      </div>
      <div className="space-y-1">
        <label htmlFor="broadcast-content" className="text-sm font-medium">
          内容
        </label>
        <textarea
          id="broadcast-content"
          value={content}
          onChange={(e) => setContent(e.target.value)}
          required
          rows={3}
          className="w-full rounded-md border bg-background px-3 py-2 text-sm"
          placeholder="向全部已订阅选手广播……"
        />
      </div>
      <Button type="submit" disabled={submitting || !content.trim()}>
        {submitting ? '发送中……' : '发送广播'}
      </Button>
      {sent ? <span className="text-sm text-green-600 dark:text-green-400">已广播。</span> : null}
      {error ? <p className="text-sm text-red-600 dark:text-red-400">{error}</p> : null}
    </form>
  );
}
