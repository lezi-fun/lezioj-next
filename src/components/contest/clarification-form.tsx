'use client';

import { useState } from 'react';
import { bffFetch, HydroError, type Tdoc } from '@/lib/hydro';
import { Button } from '@/components/ui/button';

/**
 * 发澄清表单（`contest_problemlist.html` 的澄清区 1:1）。
 *
 * 接线：`POST /contest/:tid/problems`，`operation=clarification`，
 * `{content, subject}`。subject：0 综合问题、-1 技术问题、其余为题号
 * docId（下拉里按字母编号 + 题目标题列出）。须已参赛且比赛进行中，
 * 每小时限 60 次；成功后 Hydro 会站内信通知题主/管理员。
 */
export function ClarificationForm({
  tid,
  tdoc,
  problemTitles,
}: {
  tid: string;
  tdoc: Tdoc;
  /** `docId -> 题目标题`（下拉里按字母编号 + 标题列出，与原版 `render_clarification_subject` 一致）。 */
  problemTitles?: Record<string, string>;
}) {
  const [subject, setSubject] = useState('0');
  const [content, setContent] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    setSent(false);
    try {
      const result = await bffFetch<{ url?: string }>(
        `contest/${encodeURIComponent(tid)}/problems`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ operation: 'clarification', content, subject: Number(subject) }),
        },
      );
      if (result.url) window.location.assign(result.url);
      else {
        setSent(true);
        setContent('');
      }
    } catch (e) {
      setError(e instanceof HydroError ? e.message : '发送失败，请检查网络后重试。');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <div className="space-y-1">
        <label htmlFor="clarification-subject" className="text-sm font-medium">
          主题
        </label>
        <select
          id="clarification-subject"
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
        <label htmlFor="clarification-content" className="text-sm font-medium">
          内容
        </label>
        <textarea
          id="clarification-content"
          value={content}
          onChange={(e) => setContent(e.target.value)}
          required
          rows={3}
          className="w-full rounded-md border bg-background px-3 py-2 text-sm"
          placeholder="向比赛管理员提问……"
        />
      </div>
      <Button type="submit" disabled={submitting || !content.trim()}>
        {submitting ? '发送中……' : '发送澄清'}
      </Button>
      {sent ? <p className="text-sm text-green-600 dark:text-green-400">已发送，管理员会回复。</p> : null}
      {error ? <p className="text-sm text-red-600 dark:text-red-400">{error}</p> : null}
    </form>
  );
}
