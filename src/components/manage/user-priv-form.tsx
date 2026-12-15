'use client';

import { useState } from 'react';
import { bffFetch, HydroError, type ManageUserPrivEntry } from '@/lib/hydro';
import { Button } from '@/components/ui/button';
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
 * 用户权限编辑（`POST /manage/userpriv {uid, priv, system}`，通用 post，需 sudo）。
 * - 单个用户：勾选 PRIV 复选框后保存，`priv` 是位或后的整数；改超管
 *   （priv 为 -1 或 allPriv）服务端会抛 `CannotEditSuperAdminError`；
 * - 默认权限：`system=true` 时批量把所有默认 priv 用户改成该值，并改
 *   `default.priv`（影响全站默认用户），须二次确认。
 * PRIV 字典由服务端回（`Priv`，已去掉 DEFAULT/NEVER/NONE/ALL）。
 * priv 为 -1 的用户（root）显示为“超管”，不可编辑。
 */
export function UserPrivForm({
  udocs,
  defaultPriv,
  privDict,
}: {
  udocs: ManageUserPrivEntry[];
  defaultPriv: number;
  privDict: Record<string, number>;
}) {
  const privNames = Object.keys(privDict);
  const [edits, setEdits] = useState<Record<number, number>>({});
  const [defaultEdit, setDefaultEdit] = useState<number>(defaultPriv);
  const [savingUid, setSavingUid] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);

  function privOf(udoc: ManageUserPrivEntry): number {
    return edits[udoc._id] ?? udoc.priv;
  }

  function toggle(uid: number, current: number, bit: number) {
    setEdits((prev) => ({ ...prev, [uid]: current ^ bit }));
    setSaved(null);
  }

  async function save(uid: number, priv: number, system: boolean) {
    setSavingUid(uid);
    setError(null);
    setSaved(null);
    try {
      await bffFetch('manage/userpriv', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ uid, priv, system }),
      });
      setSaved(system ? `默认权限已改为 ${priv}。` : `用户 ${uid} 的权限已改为 ${priv}。`);
      if (!system) {
        setEdits((prev) => {
          const next = { ...prev };
          delete next[uid];
          return next;
        });
      }
    } catch (e) {
      setError(e instanceof HydroError ? e.message : '保存失败，请检查网络后重试。');
    } finally {
      setSavingUid(null);
    }
  }

  return (
    <div className="space-y-6">
      <section className="space-y-3 rounded-xl border p-4">
        <h2 className="text-base font-semibold">默认权限</h2>
        <p className="text-sm text-muted-foreground">
          新注册 / 默认用户的 priv（当前为 <code className="font-mono">{defaultPriv}</code>）。
          修改会批量改掉所有默认 priv 用户并更新 <code className="font-mono">default.priv</code>。
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {privNames.map((name) => {
            const bit = privDict[name];
            const checked = (defaultEdit & bit) !== 0;
            return (
              <label key={name} className="flex items-center gap-1.5 rounded-md border px-2 py-1 text-sm">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => setDefaultEdit(defaultEdit ^ bit)}
                />
                <span className="font-mono text-xs">{name}</span>
              </label>
            );
          })}
        </div>
        <ConfirmDialog
          title="确认修改全站默认权限？"
          description="这会批量把所有默认 priv 用户改成该值，并更新 default.priv，影响全站新注册与默认用户。"
          confirmLabel="确认修改"
          trigger={<Button disabled={savingUid !== null}>保存默认权限</Button>}
          onConfirm={() => save(0, defaultEdit, true)}
        />
      </section>

      {error && (
        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          保存失败：{error}
        </p>
      )}
      {saved && (
        <p role="status" className="rounded-md bg-green-500/10 px-3 py-2 text-sm">
          {saved}
        </p>
      )}

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>UID</TableHead>
            <TableHead>用户</TableHead>
            <TableHead>权限</TableHead>
            <TableHead>操作</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {udocs.map((udoc) => {
            const isSuperAdmin = udoc.priv === -1;
            const priv = privOf(udoc);
            const changed = edits[udoc._id] !== undefined;
            return (
              <TableRow key={udoc._id}>
                <TableCell className="font-mono">{udoc._id}</TableCell>
                <TableCell>
                  <a href={`/user/${udoc._id}`} className="hover:underline">
                    {udoc.uname}
                  </a>
                  {isSuperAdmin && (
                    <span className="ml-2 rounded bg-muted px-1.5 py-0.5 text-xs">超管</span>
                  )}
                  {udoc.priv === 0 && (
                    <span className="ml-2 rounded bg-muted px-1.5 py-0.5 text-xs">已禁</span>
                  )}
                </TableCell>
                <TableCell>
                  {isSuperAdmin ? (
                    <span className="text-sm text-muted-foreground">
                      全部权限（priv = -1，不可改）
                    </span>
                  ) : (
                    <div className="flex max-w-xl flex-wrap gap-1.5">
                      {privNames.map((name) => {
                        const bit = privDict[name];
                        const checked = (priv & bit) !== 0;
                        return (
                          <label
                            key={name}
                            className="flex items-center gap-1 rounded border px-1.5 py-0.5 text-xs"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggle(udoc._id, priv, bit)}
                            />
                            <span className="font-mono">{name}</span>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </TableCell>
                <TableCell>
                  {!isSuperAdmin && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={!changed || savingUid === udoc._id}
                      onClick={() => save(udoc._id, priv, false)}
                    >
                      {savingUid === udoc._id ? '保存中……' : '保存'}
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      {udocs.length === 0 && (
        <p className="text-sm text-muted-foreground">
          没有 priv 非默认且非 0 的用户（列表只含这两类，各最多 1000 条）。
        </p>
      )}
    </div>
  );
}
