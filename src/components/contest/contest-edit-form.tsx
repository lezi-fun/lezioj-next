'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { bffFetch, HydroError, type Tdoc } from '@/lib/hydro';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DangerousAction } from '@/components/manage/dangerous-action';

/**
 * 新建/编辑比赛表单（`contest_edit.html` 1:1）。
 *
 * 接线：`POST /contest/create` 或 `POST /contest/:tid/edit`，
 * `operation=update`（`ContestEditHandler.postUpdate`）。
 * 字段与原版表单一一对应：rule / title / beginAtDate / beginAtTime /
 * duration（小时）/ pids（逗号分隔）/ content / maintainer / assign /
 * code（邀请码）/ rated / autoHide / allowViewCode / allowPrint /
 * allowTeam / keepScoreboardHidden / lock（封榜分钟数）/
 * contestDuration（限时参赛小时数）/ langs。
 * 日期按账号时区解析（Hydro 用 `user.timeZone`）；表单的日期/时间
 * 按浏览器本地时间预填，提交时只发日期与时间字符串。
 * 成功回 `{tid, url: "/contest/<tid>"}`；删除走 `DangerousAction`
 *（确认后不实交，待测试域验证后再启用）。
 */
export function ContestEditForm({
  mode,
  tid,
  rules,
  tdoc,
  duration: initialDuration,
  pids: initialPids,
  beginAt,
}: {
  mode: 'create' | 'edit';
  tid?: string;
  rules: Record<string, string>;
  tdoc?: Tdoc;
  /** 新建默认 2；编辑时为负的时长（`-beginAt.diff(endAt, 'hour', true)`），取绝对值显示。 */
  duration?: number;
  pids?: string;
  beginAt?: string;
}) {
  const [rule, setRule] = useState(tdoc?.rule ?? 'acm');
  const [title, setTitle] = useState(tdoc?.title ?? '');
  const beginDate = beginAt ? new Date(beginAt) : null;
  const [beginAtDate, setBeginAtDate] = useState(
    beginDate
      ? `${beginDate.getFullYear()}-${String(beginDate.getMonth() + 1).padStart(2, '0')}-${String(beginDate.getDate()).padStart(2, '0')}`
      : '',
  );
  const [beginAtTime, setBeginAtTime] = useState(
    beginDate
      ? `${String(beginDate.getHours()).padStart(2, '0')}:${String(beginDate.getMinutes()).padStart(2, '0')}`
      : '',
  );
  const [duration, setDuration] = useState(
    String(initialDuration !== undefined ? Math.abs(initialDuration) : 2),
  );
  const [pids, setPids] = useState(initialPids ?? '');
  const [content, setContent] = useState(tdoc?.content ?? '');
  const [maintainer, setMaintainer] = useState(tdoc?.maintainer?.join(',') ?? '');
  const [assign, setAssign] = useState(tdoc?.assign?.join(',') ?? '');
  const [code, setCode] = useState('');
  const [rated, setRated] = useState(Boolean(tdoc?.rated));
  const [autoHide, setAutoHide] = useState(Boolean(tdoc?.autoHide));
  const [allowViewCode, setAllowViewCode] = useState(Boolean(tdoc?.allowViewCode));
  const [allowPrint, setAllowPrint] = useState(Boolean(tdoc?.allowPrint));
  const [allowTeam, setAllowTeam] = useState(Boolean(tdoc?.allowTeam));
  const [keepScoreboardHidden, setKeepScoreboardHidden] = useState(Boolean(tdoc?.keepScoreboardHidden));
  const [lock, setLock] = useState('');
  const [contestDuration, setContestDuration] = useState(
    tdoc?.duration ? String(tdoc.duration) : '',
  );
  const [langs, setLangs] = useState(tdoc?.langs?.join(',') ?? '');
  const [submitting, setSubmitting] = useState(false);
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const path = mode === 'create' ? 'contest/create' : `contest/${encodeURIComponent(tid ?? '')}/edit`;
      const result = await bffFetch<{ url?: string; tid?: string }>(path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          operation: 'update',
          beginAtDate,
          beginAtTime,
          duration: Number(duration),
          title,
          content,
          rule,
          pids,
          rated,
          code,
          autoHide,
          assign,
          lock: lock.trim() ? Number(lock) : null,
          contestDuration: contestDuration.trim() ? Number(contestDuration) : null,
          maintainer: maintainer
            .split(',')
            .map((s) => Number(s.trim()))
            .filter((n) => Number.isFinite(n)),
          allowViewCode,
          allowPrint,
          keepScoreboardHidden,
          allowTeam,
          langs,
        }),
      });
      if (result.url) router.push(result.url);
      else if (result.tid) router.push(`/contest/${result.tid}`);
      else router.push('/contest');
    } catch (e) {
      setError(e instanceof HydroError ? e.message : '保存失败，请检查网络后重试。');
    } finally {
      setSubmitting(false);
    }
  }

  const checkbox = (
    id: string,
    label: string,
    value: boolean,
    onChange: (v: boolean) => void,
  ) => (
    <label htmlFor={id} className="flex items-center gap-2 text-sm">
      <input id={id} type="checkbox" checked={value} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1">
          <label htmlFor="contest-rule" className="text-sm font-medium">
            赛制
          </label>
          <select
            id="contest-rule"
            value={rule}
            onChange={(e) => setRule(e.target.value)}
            className="w-full rounded-md border bg-background px-3 py-2 text-sm"
          >
            {Object.entries(rules).map(([key, text]) => (
              <option key={key} value={key}>
                {text}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1">
          <label htmlFor="contest-title" className="text-sm font-medium">
            标题
          </label>
          <Input id="contest-title" value={title} onChange={(e) => setTitle(e.target.value)} required />
        </div>
        <div className="space-y-1">
          <label htmlFor="contest-begin-date" className="text-sm font-medium">
            开始日期（YYYY-M-D）
          </label>
          <Input
            id="contest-begin-date"
            value={beginAtDate}
            onChange={(e) => setBeginAtDate(e.target.value)}
            placeholder="YYYY-M-D"
            required
          />
        </div>
        <div className="space-y-1">
          <label htmlFor="contest-begin-time" className="text-sm font-medium">
            开始时间（H:mm）
          </label>
          <Input
            id="contest-begin-time"
            value={beginAtTime}
            onChange={(e) => setBeginAtTime(e.target.value)}
            placeholder="H:mm"
            required
          />
        </div>
        <div className="space-y-1">
          <label htmlFor="contest-duration" className="text-sm font-medium">
            时长（小时）
          </label>
          <Input
            id="contest-duration"
            value={duration}
            onChange={(e) => setDuration(e.target.value)}
            inputMode="decimal"
            required
          />
        </div>
        <div className="space-y-1">
          <label htmlFor="contest-pids" className="text-sm font-medium">
            题目（逗号分隔的 docId 数字）
          </label>
          <Input
            id="contest-pids"
            value={pids}
            onChange={(e) => setPids(e.target.value)}
            placeholder="如 1,2,3"
            required
          />
        </div>
      </div>
      <div className="space-y-1">
        <label htmlFor="contest-content" className="text-sm font-medium">
          说明（Markdown）
        </label>
        <textarea
          id="contest-content"
          value={content}
          onChange={(e) => setContent(e.target.value)}
          rows={6}
          className="w-full rounded-md border bg-background px-3 py-2 text-sm"
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1">
          <label htmlFor="contest-maintainer" className="text-sm font-medium">
            管理员（逗号分隔的用户 ID）
          </label>
          <Input id="contest-maintainer" value={maintainer} onChange={(e) => setMaintainer(e.target.value)} />
        </div>
        <div className="space-y-1">
          <label htmlFor="contest-assign" className="text-sm font-medium">
            指定分组 / 用户（逗号分隔，留空为公开）
          </label>
          <Input id="contest-assign" value={assign} onChange={(e) => setAssign(e.target.value)} />
        </div>
        <div className="space-y-1">
          <label htmlFor="contest-code" className="text-sm font-medium">
            邀请码（留空为公开）
          </label>
          <Input id="contest-code" value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off" />
        </div>
        <div className="space-y-1">
          <label htmlFor="contest-langs" className="text-sm font-medium">
            提交语言限制（逗号分隔，留空不限）
          </label>
          <Input id="contest-langs" value={langs} onChange={(e) => setLangs(e.target.value)} />
        </div>
        <div className="space-y-1">
          <label htmlFor="contest-lock" className="text-sm font-medium">
            封榜（结束前多少分钟，留空不封榜；与限时参赛互斥）
          </label>
          <Input id="contest-lock" value={lock} onChange={(e) => setLock(e.target.value)} inputMode="numeric" />
        </div>
        <div className="space-y-1">
          <label htmlFor="contest-flex-duration" className="text-sm font-medium">
            限时参赛（小时，报名后须在此时长内完成；留空为整场）
          </label>
          <Input
            id="contest-flex-duration"
            value={contestDuration}
            onChange={(e) => setContestDuration(e.target.value)}
            inputMode="decimal"
          />
        </div>
      </div>
      <div className="flex flex-wrap gap-4">
        {checkbox('contest-rated', 'Rated（计入评级）', rated, setRated)}
        {checkbox('contest-autohide', '结束时自动取消题目隐藏（须题目编辑权限）', autoHide, setAutoHide)}
        {checkbox('contest-allow-view-code', '允许查看他人代码', allowViewCode, setAllowViewCode)}
        {checkbox('contest-allow-print', '允许打印', allowPrint, setAllowPrint)}
        {checkbox('contest-allow-team', '允许组队参赛', allowTeam, setAllowTeam)}
        {checkbox('contest-keep-hidden', '始终隐藏榜单', keepScoreboardHidden, setKeepScoreboardHidden)}
      </div>
      <p className="text-xs text-muted-foreground">
        开始日期/时间按账号时区解析；上方按浏览器本地时间预填，跨时区时请自行换算。
        题目栏填题目 docId 数字（不是题号：如 P1000 的 docId 是 1、J0001 的 docId 是 320）。
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={submitting}>
          {submitting ? '保存中……' : mode === 'create' ? '创建比赛' : '保存修改'}
        </Button>
        {mode === 'edit' && tid ? (
          <DangerousAction
            label="删除比赛"
            confirmTitle="删除比赛？"
            confirmDescription={
              <>
                <p>将删除这场比赛及其关联讨论，并清空相关记录的比赛字段、删除文件与定时任务，此操作不可恢复。</p>
                <p className="mt-2 text-xs">接线：deleteContest / POST /contest/{tid}/edit operation=delete。</p>
              </>
            }
            hydroRef="deleteContest / POST /contest/:tid/edit operation=delete"
          />
        ) : null}
      </div>
      {error ? <p className="text-sm text-red-600 dark:text-red-400">{error}</p> : null}
    </form>
  );
}
