'use client';

import { useState } from 'react';
import { bffFetch, HydroError } from '@/lib/hydro';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ConfirmDialog } from '@/components/manage/confirm-dialog';

/**
 * 设置某题满分（`contest_manage.html` 的 per-problem score 区）。
 * 接线：`POST /contest/:tid/management`，`operation=set_score`，`{pid, score}`。
 * 保存后 Hydro 会重算全部选手状态。
 */
export function ContestSetScoreForm({
  tid,
  pids,
  titles,
  currentScores,
}: {
  tid: string;
  pids: number[];
  /** `docId -> 题目标题`。 */
  titles?: Record<string, string>;
  /** `docId -> 当前满分`（缺省 100）。 */
  currentScores?: Record<string, number>;
}) {
  const [pid, setPid] = useState(pids[0] ? String(pids[0]) : '');
  const [score, setScore] = useState('100');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    setSaved(false);
    try {
      await bffFetch<{ url?: string }>(`contest/${encodeURIComponent(tid)}/management`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ operation: 'set_score', pid: Number(pid), score: Number(score) }),
      });
      setSaved(true);
    } catch (e) {
      setError(e instanceof HydroError ? e.message : '保存失败，请检查网络后重试。');
    } finally {
      setSubmitting(false);
    }
  }

  if (pids.length === 0) return <p className="text-sm text-muted-foreground">本场比赛暂无题目。</p>;

  return (
    <form onSubmit={onSubmit} className="flex flex-wrap items-end gap-2">
      <div className="space-y-1">
        <label htmlFor="set-score-pid" className="text-sm font-medium">
          题目
        </label>
        <select
          id="set-score-pid"
          value={pid}
          onChange={(e) => {
            setPid(e.target.value);
            setScore(String(currentScores?.[e.target.value] ?? 100));
          }}
          className="rounded-md border bg-background px-2 py-2 text-sm"
        >
          {pids.map((p, index) => (
            <option key={p} value={p}>
              {String.fromCharCode(65 + (index % 26))}. {titles?.[String(p)] ?? `题目 ${p}`}
              {`（当前 ${currentScores?.[String(p)] ?? 100} 分）`}
            </option>
          ))}
        </select>
      </div>
      <div className="space-y-1">
        <label htmlFor="set-score-value" className="text-sm font-medium">
          满分
        </label>
        <Input
          id="set-score-value"
          type="number"
          min={0}
          value={score}
          onChange={(e) => setScore(e.target.value)}
          required
          className="w-24"
        />
      </div>
      <Button type="submit" disabled={submitting}>
        {submitting ? '保存中……' : '设置满分'}
      </Button>
      {saved ? <span className="text-sm text-green-600 dark:text-green-400">已保存并重算选手状态。</span> : null}
      {error ? <span className="text-sm text-red-600 dark:text-red-400">{error}</span> : null}
    </form>
  );
}

/**
 * 删除比赛附件按钮（`partials/files.html` 的删除操作）。
 * 接线：`POST /contest/:tid/management`，`operation=delete_files`，`{files: [name], type}`。
 * 先弹确认框再发请求；上传文件是 multipart，不在本批做。
 */
export function ContestDeleteFileButton({
  tid,
  filename,
  type,
}: {
  tid: string;
  filename: string;
  type: 'public' | 'private';
}) {
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run() {
    setDeleting(true);
    setError(null);
    try {
      await bffFetch<{ url?: string }>(`contest/${encodeURIComponent(tid)}/management`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ operation: 'delete_files', files: [filename], type }),
      });
      window.location.reload();
    } catch (e) {
      setError(e instanceof HydroError ? e.message : '删除失败，请检查网络后重试。');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <ConfirmDialog
        title="删除这个附件？"
        description={`删除后文件 ${filename}（${type === 'public' ? '公开' : '私有'}）无法恢复。`}
        trigger={
          <button type="button" disabled={deleting} className="text-sm text-red-600 hover:underline disabled:opacity-50 dark:text-red-400">
            删除
          </button>
        }
        onConfirm={run}
      />
      {error ? <span className="text-sm text-red-600 dark:text-red-400">{error}</span> : null}
    </span>
  );
}
