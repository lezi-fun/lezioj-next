'use client';

import { useState } from 'react';
import { bffFetch, HydroError, type JoinSettingsResponse } from '@/lib/hydro';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

/**
 * 域加入申请设置（`POST /domain/join_applications`，通用 post，需 sudo）。
 * 原版字段（`domain.ts` 的 `DomainJoinApplicationsHandler.post`）：
 * - `method`：0 不允许加入 / 1 任意加入 / 2 凭邀请码加入；
 * - `role`：加入时授予的角色；`group`：加入时自动进的用户组；
 * - `expire`：0 保持当前有效期、-1 永不过期、其余为小时数（3/24/72/168/720）；
 * - `invitationCode`：`method=2` 时必填，邀请链接形如
 *   `{url_prefix}d/{domainId}/domain/join?code=...`。
 * 无现有设置（`joinSettings` 为 null）时 `expire=0` 会被服务端拒绝，
 * 此时须选一个具体有效期。
 */
export function JoinSettingsForm({
  data,
  domainId,
}: {
  data: JoinSettingsResponse;
  domainId: string;
}) {
  const suffix = domainId && domainId !== 'system' ? `?domainId=${encodeURIComponent(domainId)}` : '';
  const current = data.joinSettings ?? null;
  const [method, setMethod] = useState<number>(current?.method ?? 0);
  const [role, setRole] = useState(current?.role ?? 'default');
  const [group, setGroup] = useState(current?.group ?? '');
  const [expire, setExpire] = useState<number>(current ? 0 : 24);
  const [invitationCode, setInvitationCode] = useState(current?.code ?? '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const expirations = data.expirations ?? {};
  const expireOptions = Object.entries(expirations)
    .map(([k, v]) => [Number(k), v] as [number, string])
    .sort((a, b) => a[0] - b[0]);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    setSaved(false);
    try {
      const result = await bffFetch<{ url?: string }>(`domain/join_applications${suffix}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ method, role, group, expire, invitationCode }),
      });
      if (result.url) window.location.assign(result.url);
      else setSaved(true);
    } catch (e) {
      setError(e instanceof HydroError ? e.message : '保存失败，请检查网络后重试。');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      {current && method === 2 && data.url_prefix && (
        <p className="rounded-md bg-muted px-3 py-2 font-mono text-xs break-all">
          邀请链接：{data.url_prefix}d/{domainId}/domain/join?code=
          {encodeURIComponent(current.code ?? '')}
        </p>
      )}
      {current?.expire && (
        <p className="text-sm text-muted-foreground">
          当前邀请有效期至：{new Date(current.expire).toLocaleString()}
        </p>
      )}
      <div className="space-y-2">
        <label htmlFor="join-method" className="text-sm font-medium">
          加入方式
        </label>
        <select
          id="join-method"
          value={method}
          onChange={(e) => setMethod(Number(e.target.value))}
          className="w-full rounded-md border bg-background px-3 py-2 text-sm"
        >
          <option value={0}>不允许加入</option>
          <option value={1}>任意用户均可加入</option>
          <option value={2}>凭邀请码加入</option>
        </select>
      </div>
      {method !== 0 && (
        <>
          <div className="space-y-2">
            <label htmlFor="join-role" className="text-sm font-medium">
              加入时授予的角色
            </label>
            <select
              id="join-role"
              value={role}
              onChange={(e) => setRole(e.target.value)}
              className="w-full rounded-md border bg-background px-3 py-2 text-sm"
            >
              {(data.rolesWithText ?? [['default', 'default']]).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <label htmlFor="join-group" className="text-sm font-medium">
              加入时自动进的用户组（可选）
            </label>
            <Input
              id="join-group"
              value={group}
              onChange={(e) => setGroup(e.target.value)}
              placeholder="组名，留空不分组"
            />
          </div>
          <div className="space-y-2">
            <label htmlFor="join-expire" className="text-sm font-medium">
              邀请有效期
            </label>
            <select
              id="join-expire"
              value={expire}
              onChange={(e) => setExpire(Number(e.target.value))}
              className="w-full rounded-md border bg-background px-3 py-2 text-sm"
            >
              {expireOptions.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          {method === 2 && (
            <div className="space-y-2">
              <label htmlFor="join-code" className="text-sm font-medium">
                邀请码
              </label>
              <Input
                id="join-code"
                value={invitationCode}
                onChange={(e) => setInvitationCode(e.target.value)}
                placeholder="邀请码"
              />
            </div>
          )}
        </>
      )}
      {error && (
        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          保存失败：{error}
        </p>
      )}
      {saved && (
        <p role="status" className="rounded-md bg-green-500/10 px-3 py-2 text-sm">
          已保存。
        </p>
      )}
      <Button type="submit" disabled={submitting}>
        {submitting ? '保存中……' : '保存加入设置'}
      </Button>
    </form>
  );
}
