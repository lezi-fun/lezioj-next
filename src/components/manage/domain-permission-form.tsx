'use client';

import { useState } from 'react';
import {
  bffFetch,
  HydroError,
  permBitIndex,
  type DomainRole,
  type PermEntry,
} from '@/lib/hydro';
import { Button } from '@/components/ui/button';
import { tPermDesc, tPermFamily, tRoleName } from '@/lib/i18n-perms';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

/**
 * 域权限矩阵（`POST /domain/permission`，通用 post，需 sudo）。
 * 原版 `domain_permission.html` 的打法：每行一个权限、每列一个角色，
 * 复选框的 value 是 `log2(perm.key)`（位序号）；提交时 body 为
 * `{角色: [位序号, ...]}`，服务端再 `1n << BigInt(r)` 还原位掩码。
 * root 列不可改（原版 disabled + 服务端跳过）；1000 是占位行，本实现不发送。
 * 角色的当前权限位从 `role.perm`（`"BigInt::..."` 字符串）解析。
 */
export function DomainPermissionForm({
  roles,
  permsByFamily,
  domainId,
}: {
  roles: DomainRole[];
  permsByFamily: Record<string, PermEntry[]>;
  domainId: string;
}) {
  const suffix = domainId && domainId !== 'system' ? `?domainId=${encodeURIComponent(domainId)}` : '';

  function roleBits(role: DomainRole): Set<number> {
    const bits = new Set<number>();
    if (!role.perm) return bits;
    const raw = role.perm.startsWith('BigInt::') ? role.perm.slice(8) : role.perm;
    try {
      const value = BigInt(raw);
      if (value === BigInt(-1)) {
        // root：全部权限位都算有（原版 root 列全选且禁用）。
        for (const perms of Object.values(permsByFamily)) {
          for (const p of perms) {
            const idx = permBitIndex(p.key);
            if (idx !== null) bits.add(idx);
          }
        }
        return bits;
      }
      for (const perms of Object.values(permsByFamily)) {
        for (const p of perms) {
          const idx = permBitIndex(p.key);
          if (idx !== null && (value & (BigInt(1) << BigInt(idx))) !== BigInt(0)) bits.add(idx);
        }
      }
    } catch {
      // perm 解析失败时按无权限处理，不编造。
    }
    return bits;
  }

  const [checked, setChecked] = useState<Record<string, Set<number>>>(() => {
    const initial: Record<string, Set<number>> = {};
    for (const role of roles) initial[role._id] = roleBits(role);
    return initial;
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  function toggle(roleId: string, bit: number) {
    setChecked((prev) => {
      const next = { ...prev };
      const set = new Set(next[roleId] ?? []);
      if (set.has(bit)) set.delete(bit);
      else set.add(bit);
      next[roleId] = set;
      return next;
    });
    setSaved(false);
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    setSaved(false);
    try {
      const body: Record<string, (string | number)[]> = {};
      for (const role of roles) {
        if (role._id === 'root') continue; // 服务端跳过 root，不发送。
        body[role._id] = [...(checked[role._id] ?? [])].sort((a, b) => a - b);
      }
      const result = await bffFetch<{ url?: string }>(`domain/permission${suffix}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(body),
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
    <form onSubmit={onSubmit} className="space-y-4">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>权限</TableHead>
            {roles.map((role) => (
              <TableHead key={role._id} className="text-center">
                {tRoleName(role._id)}
                {role._id === 'root' && (
                  <span className="ml-1 text-xs text-muted-foreground">（不可改）</span>
                )}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {Object.entries(permsByFamily).flatMap(([family, perms]) => [
            <TableRow key={`family:${family}`}>
              <TableCell colSpan={roles.length + 1} className="bg-muted/50 font-semibold">
                {tPermFamily(family)}
              </TableCell>
            </TableRow>,
            ...perms.map((perm) => {
              const bit = permBitIndex(perm.key);
              return (
                <TableRow key={`${family}:${perm.key}`}>
                  <TableCell>
                    {tPermDesc(perm.desc)}
                    <span className="ml-2 font-mono text-xs text-muted-foreground">
                      {bit !== null ? `bit ${bit}` : ''}
                    </span>
                  </TableCell>
                  {roles.map((role) => (
                    <TableCell key={role._id} className="text-center">
                      <input
                        type="checkbox"
                        checked={bit !== null && (checked[role._id]?.has(bit) ?? false)}
                        disabled={role._id === 'root' || bit === null}
                        onChange={() => bit !== null && toggle(role._id, bit)}
                        aria-label={`${tPermDesc(perm.desc)} / ${tRoleName(role._id)}`}
                      />
                    </TableCell>
                  ))}
                </TableRow>
              );
            }),
          ])}
        </TableBody>
      </Table>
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
        {submitting ? '保存中……' : '保存权限矩阵'}
      </Button>
    </form>
  );
}
