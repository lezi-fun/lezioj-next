'use client';

import { useState } from 'react';
import { bffFetch, HydroError, type DomainRole, type DomainUserEntry } from '@/lib/hydro';
import { tRoleName } from '@/lib/i18n-perms';
import { Button } from '@/components/ui/button';
import { DangerousAction } from '@/components/manage/dangerous-action';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

/**
 * 域成员管理（`POST /domain/user`，需 sudo）。
 * - 设角色：`operation=setUsers`，`{uids, role, join}`；`join=true` 时把用户
 *   拉进域（未开 `server.allowInvite` 时还需 `PRIV_MANAGE_ALL_DOMAIN`）；
 *   uids 含域主时服务端抛 `ForbiddenError`，自己的行不可选（原版同款禁用）。
 * - 踢出域：`operation=kick`，**危险操作**（删用户），本批只做确认弹窗 +
 *   权限校验，不在无测试域的情况下实交。
 */
export function DomainUserForm({
  roles,
  rudocs,
  domainId,
  selfUid,
  ownerUid,
}: {
  roles: DomainRole[];
  rudocs: Record<string, DomainUserEntry[]>;
  domainId: string;
  selfUid?: number;
  ownerUid?: number;
}) {
  const roleIds = roles.map((r) => r._id).filter((id) => id !== 'guest');
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [role, setRole] = useState('default');
  const [join, setJoin] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const suffix = domainId && domainId !== 'system' ? `?domainId=${encodeURIComponent(domainId)}` : '';
  const allUsers = Object.entries(rudocs).flatMap(([roleId, users]) =>
    users.map((u) => ({ ...u, roleId })),
  );

  function toggle(uid: number) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(uid)) next.delete(uid);
      else next.add(uid);
      return next;
    });
    setSaved(false);
  }

  async function setRoles() {
    setSubmitting(true);
    setError(null);
    setSaved(false);
    try {
      const result = await bffFetch<{ url?: string }>(`domain/user${suffix}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ uids: [...selected], role, join }),
      });
      // Hydro 成功时 back()，JSON 模式回 {url}，整页刷新。
      if (result.url) window.location.assign(result.url);
      else setSaved(true);
    } catch (e) {
      setError(e instanceof HydroError ? e.message : '保存失败，请检查网络后重试。');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-4">
      {Object.entries(rudocs).map(([roleId, users]) => (
        <section key={roleId} className="space-y-2">
          <h2 className="text-base font-semibold">
            {tRoleName(roleId)}
            <span className="ml-2 text-sm font-normal text-muted-foreground">
              {users.length} 人
            </span>
          </h2>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-10">选</TableHead>
                <TableHead>UID</TableHead>
                <TableHead>用户</TableHead>
                <TableHead>显示名</TableHead>
                <TableHead>已加入</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {users.map((u) => {
                const disabled = u._id === selfUid;
                return (
                  <TableRow key={u._id}>
                    <TableCell>
                      <input
                        type="checkbox"
                        checked={selected.has(u._id)}
                        disabled={disabled}
                        onChange={() => toggle(u._id)}
                        aria-label={`选择 ${u.uname}`}
                      />
                    </TableCell>
                    <TableCell className="font-mono">{u._id}</TableCell>
                    <TableCell>
                      <a href={`/user/${u._id}`} className="hover:underline">
                        {u.uname}
                      </a>
                      {u._id === ownerUid && (
                        <span className="ml-2 rounded bg-muted px-1.5 py-0.5 text-xs">域主</span>
                      )}
                    </TableCell>
                    <TableCell>{u.displayName ?? '—'}</TableCell>
                    <TableCell>{u.join ? '是' : '否'}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </section>
      ))}
      {allUsers.length === 0 && (
        <p className="text-sm text-muted-foreground">该域下没有已入域的成员。</p>
      )}

      <div className="flex flex-wrap items-end gap-3 rounded-xl border p-4">
        <div className="space-y-1">
          <label htmlFor="set-role" className="text-sm font-medium">
            设为角色
          </label>
          <select
            id="set-role"
            value={role}
            onChange={(e) => setRole(e.target.value)}
            className="block rounded-md border bg-background px-3 py-2 text-sm"
          >
            {roleIds.map((id) => (
              <option key={id} value={id}>
                {tRoleName(id)}
              </option>
            ))}
          </select>
        </div>
        <label className="flex items-center gap-2 pb-2 text-sm">
          <input type="checkbox" checked={join} onChange={(e) => setJoin(e.target.checked)} />
          同时拉进域（join）
        </label>
        <Button disabled={submitting || selected.size === 0} onClick={setRoles}>
          {submitting ? '保存中……' : `为选中的 ${selected.size} 人设角色`}
        </Button>
        <DangerousAction
          label="踢出域"
          confirmTitle={`确认把选中的 ${selected.size} 人踢出域？`}
          confirmDescription="被踢者角色变 guest、join 变 false，并收到站内信通知。域主不能被踢出。"
          hydroRef="kickDomainUsers() · POST /domain/user operation=kick {uids}"
          triggerVariant="outline"
        />
      </div>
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
    </div>
  );
}
