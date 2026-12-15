'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { bffFetch, HydroError, type Tdoc } from '@/lib/hydro';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DangerousAction } from '@/components/manage/dangerous-action';

/** 原版默认罚分规则（`partials/homework_default_penalty_rules.yaml`）：键为逾期小时数、值为得分系数。 */
export const DEFAULT_PENALTY_RULES = '1: 0.9\n3: 0.8\n12: 0.75\n9999: 0.5';

/** 解析罚分规则 YAML（`小时: 系数` 每行一条，`#` 开头为注释）。 */
function parsePenaltyRules(text: string): Record<string, number> {
  const rules: Record<string, number> = {};
  for (const rawLine of text.split('\n')) {
    const line = rawLine.split('#')[0]?.trim();
    if (!line) continue;
    const [key, value] = line.split(':').map((s) => s.trim());
    const hours = Number(key);
    const coeff = Number(value);
    if (!Number.isFinite(hours) || !Number.isFinite(coeff)) {
      throw new Error(`罚分规则格式错误：${rawLine}`);
    }
    rules[String(hours)] = coeff;
  }
  return rules;
}

/**
 * 新建/编辑作业表单（`homework_edit.html` 1:1）。
 *
 * 接线：`POST /homework/create` 或 `POST /homework/:tid/edit`，
 * `operation=update`（`HomeworkEditHandler.postUpdate`）。
 * 字段：title / beginAtDate / beginAtTime / penaltySinceDate /
 * penaltySinceTime（截止时间）/ extensionDays（延期天数，
 * `endAt = penaltySince + extensionDays 天`）/ penaltyRules（YAML，
 * 键为逾期小时数、值为得分系数）/ pids（逗号分隔）/ content /
 * rated / maintainer / assign / langs。日期按账号时区解析。
 * 成功回 `{tid, url: "/homework/<tid>"}`；删除走 `DangerousAction`
 *（确认后不实交，待测试域验证后再启用）。
 */
export function HomeworkEditForm({
  mode,
  tid,
  tdoc,
  dateBeginText,
  timeBeginText,
  datePenaltyText,
  timePenaltyText,
  extensionDays: initialExtensionDays,
  penaltyRules: initialPenaltyRules,
  pids: initialPids,
}: {
  mode: 'create' | 'edit';
  tid?: string;
  tdoc?: Tdoc | null;
  dateBeginText?: string;
  timeBeginText?: string;
  datePenaltyText?: string;
  timePenaltyText?: string;
  extensionDays?: number;
  penaltyRules?: string | null;
  pids?: string;
}) {
  const [title, setTitle] = useState(tdoc?.title ?? '');
  const [beginAtDate, setBeginAtDate] = useState(dateBeginText ?? '');
  const [beginAtTime, setBeginAtTime] = useState(timeBeginText ?? '');
  const [penaltySinceDate, setPenaltySinceDate] = useState(datePenaltyText ?? '');
  const [penaltySinceTime, setPenaltySinceTime] = useState(timePenaltyText ?? '');
  const [extensionDays, setExtensionDays] = useState(String(initialExtensionDays ?? 1));
  const [penaltyRules, setPenaltyRules] = useState(initialPenaltyRules ?? DEFAULT_PENALTY_RULES);
  const [pids, setPids] = useState(initialPids ?? '');
  const [content, setContent] = useState(tdoc?.content ?? '');
  const [rated, setRated] = useState(Boolean(tdoc?.rated));
  const [maintainer, setMaintainer] = useState(tdoc?.maintainer?.join(',') ?? '');
  const [assign, setAssign] = useState(tdoc?.assign?.join(',') ?? '');
  const [langs, setLangs] = useState(tdoc?.langs?.join(',') ?? '');
  const [submitting, setSubmitting] = useState(false);
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const rules = parsePenaltyRules(penaltyRules);
      const path = mode === 'create' ? 'homework/create' : `homework/${encodeURIComponent(tid ?? '')}/edit`;
      const result = await bffFetch<{ url?: string; tid?: string }>(path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          operation: 'update',
          beginAtDate,
          beginAtTime,
          penaltySinceDate,
          penaltySinceTime,
          extensionDays: Number(extensionDays),
          penaltyRules: rules,
          title,
          content,
          pids,
          rated,
          maintainer: maintainer
            .split(',')
            .map((s) => Number(s.trim()))
            .filter((n) => Number.isFinite(n)),
          assign,
          langs,
        }),
      });
      if (result.url) router.push(result.url);
      else if (result.tid) router.push(`/homework/${result.tid}`);
      else router.push('/homework');
    } catch (e) {
      setError(e instanceof HydroError ? e.message : e instanceof Error ? e.message : '保存失败，请检查网络后重试。');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1">
          <label htmlFor="homework-title" className="text-sm font-medium">
            标题
          </label>
          <Input id="homework-title" value={title} onChange={(e) => setTitle(e.target.value)} required />
        </div>
        <div className="space-y-1">
          <label htmlFor="homework-pids" className="text-sm font-medium">
            题目（逗号分隔的 docId 数字；不是题号，如 P1000 的 docId 是 1）
          </label>
          <Input id="homework-pids" value={pids} onChange={(e) => setPids(e.target.value)} placeholder="如 1,2,3" required />
        </div>
        <div className="space-y-1">
          <label htmlFor="homework-begin-date" className="text-sm font-medium">
            开放日期（YYYY-M-D）
          </label>
          <Input id="homework-begin-date" value={beginAtDate} onChange={(e) => setBeginAtDate(e.target.value)} required />
        </div>
        <div className="space-y-1">
          <label htmlFor="homework-begin-time" className="text-sm font-medium">
            开放时间（H:mm）
          </label>
          <Input id="homework-begin-time" value={beginAtTime} onChange={(e) => setBeginAtTime(e.target.value)} required />
        </div>
        <div className="space-y-1">
          <label htmlFor="homework-penalty-date" className="text-sm font-medium">
            截止日期（YYYY-M-D）
          </label>
          <Input id="homework-penalty-date" value={penaltySinceDate} onChange={(e) => setPenaltySinceDate(e.target.value)} required />
        </div>
        <div className="space-y-1">
          <label htmlFor="homework-penalty-time" className="text-sm font-medium">
            截止时间（H:mm）
          </label>
          <Input id="homework-penalty-time" value={penaltySinceTime} onChange={(e) => setPenaltySinceTime(e.target.value)} required />
        </div>
        <div className="space-y-1">
          <label htmlFor="homework-extension" className="text-sm font-medium">
            延期天数（硬截止 = 截止时间 + 延期天数）
          </label>
          <Input id="homework-extension" value={extensionDays} onChange={(e) => setExtensionDays(e.target.value)} inputMode="decimal" required />
        </div>
        <div className="space-y-1">
          <label htmlFor="homework-langs" className="text-sm font-medium">
            提交语言限制（逗号分隔，留空不限）
          </label>
          <Input id="homework-langs" value={langs} onChange={(e) => setLangs(e.target.value)} />
        </div>
      </div>
      <div className="space-y-1">
        <label htmlFor="homework-penalty-rules" className="text-sm font-medium">
          罚分规则（YAML：每行“逾期小时数: 得分系数”）
        </label>
        <textarea
          id="homework-penalty-rules"
          value={penaltyRules}
          onChange={(e) => setPenaltyRules(e.target.value)}
          rows={5}
          spellCheck={false}
          className="w-full rounded-md border bg-background px-3 py-2 font-mono text-sm"
        />
      </div>
      <div className="space-y-1">
        <label htmlFor="homework-content" className="text-sm font-medium">
          说明（Markdown）
        </label>
        <textarea
          id="homework-content"
          value={content}
          onChange={(e) => setContent(e.target.value)}
          rows={6}
          className="w-full rounded-md border bg-background px-3 py-2 text-sm"
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1">
          <label htmlFor="homework-maintainer" className="text-sm font-medium">
            管理员（逗号分隔的用户 ID）
          </label>
          <Input id="homework-maintainer" value={maintainer} onChange={(e) => setMaintainer(e.target.value)} />
        </div>
        <div className="space-y-1">
          <label htmlFor="homework-assign" className="text-sm font-medium">
            指定分组 / 用户（逗号分隔，留空为公开）
          </label>
          <Input id="homework-assign" value={assign} onChange={(e) => setAssign(e.target.value)} />
        </div>
      </div>
      <label htmlFor="homework-rated" className="flex items-center gap-2 text-sm">
        <input id="homework-rated" type="checkbox" checked={rated} onChange={(e) => setRated(e.target.checked)} />
        Rated（计入评级）
      </label>
      <p className="text-xs text-muted-foreground">日期/时间按账号时区解析；延期后仍可提交，但得分按罚分规则打折。</p>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={submitting}>
          {submitting ? '保存中……' : mode === 'create' ? '创建作业' : '保存修改'}
        </Button>
        {mode === 'edit' && tid ? (
          <DangerousAction
            label="删除作业"
            confirmTitle="删除作业？"
            confirmDescription={
              <>
                <p>将删除这份作业，并清空相关记录的作业字段、删除文件，此操作不可恢复。</p>
                <p className="mt-2 text-xs">接线：deleteHomework / POST /homework/{tid}/edit operation=delete。</p>
              </>
            }
            hydroRef="deleteHomework / POST /homework/:tid/edit operation=delete"
          />
        ) : null}
      </div>
      {error ? <p className="text-sm text-red-600 dark:text-red-400">{error}</p> : null}
    </form>
  );
}
