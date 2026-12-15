'use client';

import { useState } from 'react';
import { bffFetch, HydroError, type DomainRole } from '@/lib/hydro';
import { tRoleName } from '@/lib/i18n-perms';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ConfirmDialog } from '@/components/manage/confirm-dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

/**
 * 域角色管理（`POST /domain/role`）。
 * - 新建：`operation=add`，`{role}`；角色名只允许数字/字母/下划线
 *   （`Types.Role`），新角色初始权限取 `default` 角色的；
 * - 删除：`operation=delete`，`{roles}`（需 sudo），内置角色
 *   `root/default/guest` 不可删（服务端抛 `ValidationError`），执行前二次确认。
 * 角色的权限位在权限矩阵页（/domain/permission）改，这里只列角色与人数。
 */
const BUILTIN_ROLES = new Set(['root', 'default', 'guest']);

export function DomainRoleForm({
  roles,
  domainId,
}: {
  roles: DomainRole[];
  domainId: string;
}) {
  const suffix = domainId && domainId !== 'system' ? `?domainId=${encodeURIComponent(domainId)}` : '';
  const [name, setName] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);

  async function post(operation: 'add' | 'delete', body: Record<string, unknown>) {
    setSubmitting(true);
    setError(null);
    setSaved(null);
    try {
      const result = await bffFetch<{ url?: string }>(`domain/role${suffix}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(body),
      });
      if (result.url) window.location.assign(result.url);
      else {
        setSaved(operation === 'add' ? `角色 ${name} 已创建。` : '角色已删除。');
        if (operation === 'add') setName('');
        if (operation === 'delete') setSelected(new Set());
      }
    } catch (e) {
      setError(e instanceof HydroError ? e.message : '操作失败，请检查网络后重试。');
    } finally {
      setSubmitting(false);
    }
  }

  const deletable = [...selected].filter((id) => !BUILTIN_ROLES.has(id));

  return (
    <div className="space-y-6">
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) post('add', { role: name.trim() });
        }}
      >
        <div className="space-y-1">
          <label htmlFor="new-role" className="text-sm font-medium">
            新建角色
          </label>
          <Input
            id="new-role"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="角色名（数字/字母/下划线）"
            className="w-64"
          />
        </div>
        <Button type="submit" disabled={submitting || !name.trim()}>
          创建角色
        </Button>
        <p className="w-full text-xs text-muted-foreground">
          新角色初始权限取 {tRoleName('default')} 角色的，之后在权限矩阵页调整。
        </p>
      </form>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-10">选</TableHead>
            <TableHead>角色</TableHead>
            <TableHead>权限位掩码</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {roles.map((role) => {
            const builtin = BUILTIN_ROLES.has(role._id);
            return (
              <TableRow key={role._id}>
                <TableCell>
                  <input
                    type="checkbox"
                    checked={selected.has(role._id)}
                    disabled={builtin}
                    onChange={() =>
                      setSelected((prev) => {
                        const next = new Set(prev);
                        if (next.has(role._id)) next.delete(role._id);
                        else next.add(role._id);
                        return next;
                      })
                    }
                    aria-label={`选择 ${tRoleName(role._id)}`}
                  />
                </TableCell>
                <TableCell>
                  {tRoleName(role._id)}
                  {builtin && (
                    <span className="ml-2 rounded bg-muted px-1.5 py-0.5 text-xs">内置</span>
                  )}
                </TableCell>
                <TableCell className="font-mono text-xs">{role.perm ?? '—'}</TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>

      {error && (
        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          操作失败：{error}
        </p>
      )}
      {saved && (
        <p role="status" className="rounded-md bg-green-500/10 px-3 py-2 text-sm">
          {saved}
        </p>
      )}
      <ConfirmDialog
        title={`确认删除角色 ${deletable.map((id) => tRoleName(id)).join('、')}？`}
        description={`删除角色后该角色的成员会失去对应权限。内置角色 ${tRoleName('root')}、${tRoleName('default')}、${tRoleName('guest')} 不可删。`}
        confirmLabel="确认删除"
        trigger={
          <Button variant="destructive" disabled={submitting || deletable.length === 0}>
            删除选中角色
          </Button>
        }
        onConfirm={() => post('delete', { roles: deletable })}
      />
    </div>
  );
}
