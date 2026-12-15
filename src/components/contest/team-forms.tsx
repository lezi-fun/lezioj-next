'use client';

import { useState } from 'react';
import { bffFetch, HydroError, type ContestTeam, type HydroUser } from '@/lib/hydro';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PostActionButton } from '@/components/contest/post-action-button';

/**
 * 队伍管理表单（`contest_team.html` 1:1）。
 *
 * 接线：`POST /contest/team`，`operation` 分发（`ContestTeamHandler`）：
 * create `{name}` / rename `{vuid, name}` / invite `{vuid, uid}` /
 * accept `{vuid}` / reject `{vuid}` / leave `{vuid, uid?}`。
 * 队伍用于组队参赛（`allowTeam` 的比赛报名时可选队伍，见报名表单）。
 * 成功回 `{url}` 整页跳转；失败回显 Hydro 的 `{error}`。
 */

function useTeamPost() {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function post(body: Record<string, unknown>) {
    setSubmitting(true);
    setError(null);
    try {
      const result = await bffFetch<{ url?: string }>('contest/team', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(body),
      });
      if (result.url) window.location.assign(result.url);
      else window.location.reload();
    } catch (e) {
      setError(e instanceof HydroError ? e.message : '操作失败，请检查网络后重试。');
    } finally {
      setSubmitting(false);
    }
  }

  return { submitting, error, post };
}

export function TeamCreateForm() {
  const [name, setName] = useState('');
  const { submitting, error, post } = useTeamPost();

  return (
    <form
      className="flex flex-wrap items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        void post({ operation: 'create', name });
      }}
    >
      <div className="space-y-1">
        <label htmlFor="team-name" className="text-sm font-medium">
          队伍名
        </label>
        <Input id="team-name" value={name} onChange={(e) => setName(e.target.value)} required />
      </div>
      <Button type="submit" disabled={submitting || !name.trim()}>
        {submitting ? '创建中……' : '创建队伍'}
      </Button>
      {error ? <p className="w-full text-sm text-red-600 dark:text-red-400">{error}</p> : null}
    </form>
  );
}

export function TeamCard({
  team,
  udict,
  sessionUid,
}: {
  team: ContestTeam;
  udict?: Record<string, HydroUser>;
  sessionUid?: number | null;
}) {
  const [rename, setRename] = useState(team.displayName ?? '');
  const [inviteUid, setInviteUid] = useState('');
  const { submitting, error, post } = useTeamPost();
  const isMember = sessionUid !== null && sessionUid !== undefined && team.members?.includes(sessionUid);

  return (
    <div className="space-y-3 rounded-md border p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-medium">
          {team.displayName ?? `队伍 ${team._id}`}（ID {team._id}）
        </h3>
        {isMember ? <span className="text-xs text-muted-foreground">我是队员</span> : null}
      </div>
      <p className="text-sm text-muted-foreground">
        队员：
        {team.members?.map((uid) => udict?.[String(uid)]?.uname ?? String(uid)).join('、') || '—'}
      </p>
      {team.invite && team.invite.length > 0 ? (
        <p className="text-sm text-muted-foreground">
          待接受邀请：
          {team.invite.map((uid) => udict?.[String(uid)]?.uname ?? String(uid)).join('、')}
        </p>
      ) : null}
      {isMember ? (
        <div className="flex flex-wrap items-end gap-2">
          <div className="space-y-1">
            <label htmlFor={`team-rename-${team._id}`} className="text-sm font-medium">
              改名
            </label>
            <Input
              id={`team-rename-${team._id}`}
              value={rename}
              onChange={(e) => setRename(e.target.value)}
              className="w-48"
            />
          </div>
          <Button
            variant="outline"
            disabled={submitting || !rename.trim()}
            onClick={() => void post({ operation: 'rename', vuid: team._id, name: rename.trim() })}
          >
            改名
          </Button>
          <div className="space-y-1">
            <label htmlFor={`team-invite-${team._id}`} className="text-sm font-medium">
              邀请用户 ID
            </label>
            <Input
              id={`team-invite-${team._id}`}
              value={inviteUid}
              onChange={(e) => setInviteUid(e.target.value)}
              inputMode="numeric"
              className="w-32"
            />
          </div>
          <Button
            variant="outline"
            disabled={submitting || !inviteUid.trim()}
            onClick={() => void post({ operation: 'invite', vuid: team._id, uid: Number(inviteUid) })}
          >
            邀请
          </Button>
          <PostActionButton
            path="contest/team"
            body={{ operation: 'leave', vuid: team._id }}
            label="离队"
            confirm={{
              title: '离开队伍？',
              description: '离开后须重新被邀请才能归队；组队参赛的报名状态不受影响。',
            }}
          />
        </div>
      ) : null}
      {error ? <p className="text-sm text-red-600 dark:text-red-400">{error}</p> : null}
    </div>
  );
}

export function TeamInviteActions({ team }: { team: ContestTeam }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-sm">
        {team.displayName ?? `队伍 ${team._id}`} 邀请你加入
      </span>
      <PostActionButton path="contest/team" body={{ operation: 'accept', vuid: team._id }} label="接受" />
      <PostActionButton
        path="contest/team"
        body={{ operation: 'reject', vuid: team._id }}
        label="拒绝"
        variant="outline"
      />
    </div>
  );
}
