'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { bffFetch, HydroError, type ProblemEditResponse } from '@/lib/hydro';
import { statementLangDisplay, normalizeStatementLangs } from '@/lib/langs';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

/**
 * 题目编辑表单（`POST /p/:pid/edit`，通用 post）。
 * 原版字段（`problem.ts` 的 `ProblemEditHandler.post`）：
 * - `title`（必填）、`content`（题面各语言条目 JSON 字符串，
 *   原版编辑器的 `content` 文本框就填这个，见 `problem_edit.html`）、
 * - `pid`（新题号，留空不改；改题号时若已存在服务端抛错）、
 * - `hidden`（bool）、`tag`（逗号分隔字符串，服务端 `parseCategory` 解析）、
 * - `difficulty`（0–10 的整数）。
 * 成功跳题目详情页。测试数据与附加文件在题目文件页（/p/:pid/files，第六批已落地）。
 */
export function ProblemEditForm({ data }: { data: ProblemEditResponse }) {
  const router = useRouter();
  const pdoc = data.pdoc;
  const [title, setTitle] = useState(pdoc.title ?? '');
  const [newPid, setNewPid] = useState('');
  const [hidden, setHidden] = useState(pdoc.hidden ?? false);
  const [difficulty, setDifficulty] = useState(pdoc.difficulty ?? 0);
  const [tag, setTag] = useState((pdoc.tag ?? []).join(', '));
  const [content, setContent] = useState(data.statementsJSON ?? '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const result = await bffFetch<{ url?: string }>(`p/${encodeURIComponent(pdoc.pid)}/edit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          title,
          content,
          pid: newPid.trim() || undefined,
          hidden,
          tag,
          difficulty,
        }),
      });
      if (result.url) window.location.assign(result.url);
      else router.push(`/p/${encodeURIComponent(pdoc.pid)}`);
    } catch (e) {
      setError(e instanceof HydroError ? e.message : '保存失败，请检查网络后重试。');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-2">
          <label htmlFor="problem-title" className="text-sm font-medium">
            标题
          </label>
          <Input
            id="problem-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
          />
        </div>
        <div className="space-y-2">
          <label htmlFor="problem-new-pid" className="text-sm font-medium">
            新题号（留空不改）
          </label>
          <Input
            id="problem-new-pid"
            value={newPid}
            onChange={(e) => setNewPid(e.target.value)}
            placeholder={pdoc.pid}
          />
          <p className="text-xs text-muted-foreground">当前题号：{pdoc.pid}</p>
        </div>
        <div className="space-y-2">
          <label htmlFor="problem-difficulty" className="text-sm font-medium">
            难度（0–10）
          </label>
          <Input
            id="problem-difficulty"
            type="number"
            min={0}
            max={10}
            value={difficulty}
            onChange={(e) => setDifficulty(Number(e.target.value))}
          />
        </div>
        <div className="space-y-2">
          <label htmlFor="problem-tag" className="text-sm font-medium">
            标签（逗号分隔）
          </label>
          <Input id="problem-tag" value={tag} onChange={(e) => setTag(e.target.value)} />
        </div>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={hidden} onChange={(e) => setHidden(e.target.checked)} />
        隐藏题目（仅有 PERM_VIEW_PROBLEM_HIDDEN 权限或题主可见）
      </label>
      <div className="space-y-2">
        <label htmlFor="problem-content" className="text-sm font-medium">
          题面（各语言条目 JSON）
        </label>
        <textarea
          id="problem-content"
          value={content}
          onChange={(e) => setContent(e.target.value)}
          rows={16}
          spellCheck={false}
          className="w-full rounded-md border bg-background px-3 py-2 font-mono text-xs leading-relaxed"
        />
        <p className="text-xs text-muted-foreground">
          原版编辑器提交的就是这份 JSON（各语言的题面条目数组）。题面语言：
          {(normalizeStatementLangs(data.statementLangs).map((l) => statementLangDisplay(l)).join('、') || '—')}。
          {data.additional_file && data.additional_file.length > 0 && (
            <>
              附加文件 {data.additional_file.length} 个：
              {data.additional_file.map((f) => f.name).join('、')}。
            </>
          )}
        </p>
      </div>
      {error && (
        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          保存失败：{error}
        </p>
      )}
      <Button type="submit" disabled={submitting}>
        {submitting ? '保存中……' : '保存题目'}
      </Button>
    </form>
  );
}
