'use client';

import { useState } from 'react';
import { bffFetch, HydroError } from '@/lib/hydro';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

/**
 * 报名参赛表单（`contest_sidebar.html` 的报名区 1:1）。
 *
 * 接线：`POST /contest/:tid`，`operation=attend`，`{code?, vuid?}`。
 * - 邀请码框一律以“可选”形式出现：`tdoc._code` 以 `_` 开头，JSON 序列化
 *   时已被删掉，前端无法判断比赛是否设了邀请码；空码发给无码比赛同样
 *   通过（原版只在 `_code` 非空时校验），发给有码比赛会报 `InvalidTokenError`。
 * - 组队：`allowTeam` 时可选队伍（`team_vdocs`，须是该队成员）；不选为个人参赛。
 * 成功回 `{url}` 整页跳转；失败回显 Hydro 的 `{error}`。
 */
export function ContestAttendForm({
  tid,
  allowTeam,
  teams,
}: {
  tid: string;
  allowTeam?: boolean;
  teams?: { _id: number; displayName?: string; members?: number[] }[];
}) {
  const [code, setCode] = useState('');
  const [vuid, setVuid] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const body: Record<string, unknown> = { operation: 'attend' };
      if (code.trim()) body.code = code.trim();
      if (vuid) body.vuid = Number(vuid);
      const result = await bffFetch<{ url?: string }>(`contest/${encodeURIComponent(tid)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(body),
      });
      if (result.url) window.location.assign(result.url);
      else window.location.reload();
    } catch (e) {
      setError(e instanceof HydroError ? e.message : '报名失败，请检查网络后重试。');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3">
      {allowTeam && teams && teams.length > 0 ? (
        <div className="space-y-1">
          <label htmlFor="attend-team" className="text-sm font-medium">
            参赛方式
          </label>
          <select
            id="attend-team"
            value={vuid}
            onChange={(e) => setVuid(e.target.value)}
            className="w-full rounded-md border bg-background px-3 py-2 text-sm"
          >
            <option value="">个人参赛</option>
            {teams.map((team) => (
              <option key={team._id} value={team._id}>
                {team.displayName ?? `队伍 ${team._id}`}（ID {team._id}）
              </option>
            ))}
          </select>
        </div>
      ) : null}
      <div className="space-y-1">
        <label htmlFor="attend-code" className="text-sm font-medium">
          邀请码（如有）
        </label>
        <Input
          id="attend-code"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="公开比赛留空即可"
          autoComplete="off"
        />
      </div>
      <Button type="submit" disabled={submitting} className="w-full">
        {submitting ? '报名中……' : '报名参赛'}
      </Button>
      {error ? <p className="text-sm text-red-600 dark:text-red-400">{error}</p> : null}
    </form>
  );
}
