'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { HydroError, createProblem, type ProblemCreateResponse } from '@/lib/hydro';
import { statementLangDisplay, normalizeStatementLangs } from '@/lib/langs';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

/**
 * 新建题目表单（第六批）：`POST /problem/create`（通用 post，无 operation）。
 * 原版字段（`problem.ts` 的 `ProblemCreateHandler.post`，与题目编辑相同）：
 * - `title`（必填）、`content`（题面各语言条目 JSON 字符串）、
 * - `pid`（可选，留空由 Hydro 分配 `P<docId>`；填数字会被拼成 `P<数字>`）、
 * - `hidden`（bool）、`difficulty`（0–10 的整数）、
 * - `tag`（逗号分隔字符串，服务端 `parseCategory` 解析）。
 * 成功回 `{pid}` + `{url: '/p/:pid/files'}`，跳到题目文件页继续传测试数据。
 * 注意：5 秒内同一用户限 2 次，连续点提交会限流。
 */
export function ProblemCreateForm({ data }: { data: ProblemCreateResponse }) {
  const router = useRouter();
  const [title, setTitle] = useState('');
  const [pid, setPid] = useState('');
  const [hidden, setHidden] = useState(false);
  const [difficulty, setDifficulty] = useState(0);
  const [tag, setTag] = useState('');
  const [content, setContent] = useState(data.statementsJSON ?? '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const result = await createProblem({
        title,
        content,
        pid: pid.trim() || undefined,
        hidden,
        difficulty,
        tag,
      });
      if (result.url) window.location.assign(result.url);
      else if (typeof result.pid === 'string' || typeof result.pid === 'number') {
        router.push(`/p/${encodeURIComponent(String(result.pid))}/files`);
      } else router.push('/p');
    } catch (e) {
      setError(e instanceof HydroError ? e.message : '创建失败，请检查网络后重试。');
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
          <Input id="problem-title" value={title} onChange={(e) => setTitle(e.target.value)} required />
        </div>
        <div className="space-y-2">
          <label htmlFor="problem-pid" className="text-sm font-medium">
            题号（留空自动分配）
          </label>
          <Input
            id="problem-pid"
            value={pid}
            onChange={(e) => setPid(e.target.value)}
            placeholder="如 P1000，留空自动分配"
          />
          <p className="text-xs text-muted-foreground">
            填数字会被拼成 P + 数字；已存在的题号服务端会报错。
          </p>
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
          与题目编辑页相同的格式（各语言的题面条目数组）。题面语言：
          {(normalizeStatementLangs(data.statementLangs).map((l) => statementLangDisplay(l)).join('、') || '—')}。
          创建成功后会跳到题目文件页，请继续上传 config.yaml 与测试数据。
        </p>
      </div>
      {error && (
        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          创建失败：{error}
        </p>
      )}
      <Button type="submit" disabled={submitting}>
        {submitting ? '创建中……' : '创建题目'}
      </Button>
    </form>
  );
}
