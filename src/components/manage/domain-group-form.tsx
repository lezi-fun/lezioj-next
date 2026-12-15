'use client';

import { useState } from 'react';
import { bffFetch, HydroError, type DomainGroup } from '@/lib/hydro';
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
 * 域用户组管理（`POST /domain/group`）。
 * - 新建/更新：`operation=update`，`{name, uids}`（uids 为数字数组；
 *   原版 `domain_group.html` 里每组一行，uids 以逗号分隔的文本框编辑，
 *   “保存全部”逐组提交）；
 * - 删除：`operation=del`，`{name}`，执行前二次确认。
 * 用户组主要用于批量指定比赛/作业的参与者与域加入时的自动分组。
 */
export function DomainGroupForm({
  groups,
  domainId,
}: {
  groups: DomainGroup[];
  domainId: string;
}) {
  const suffix = domainId && domainId !== 'system' ? `?domainId=${encodeURIComponent(domainId)}` : '';
  const [edits, setEdits] = useState<Record<string, string>>(() =>
    Object.fromEntries(groups.map((g) => [g.name, g.uids.join(',')])),
  );
  const [newName, setNewName] = useState('');
  const [newUids, setNewUids] = useState('');
  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);

  function parseUids(text: string): number[] {
    return text
      .split(',')
      .map((s) => Number.parseInt(s.trim(), 10))
      .filter((n) => Number.isSafeInteger(n));
  }

  async function post(
    operation: 'update' | 'del',
    body: Record<string, unknown>,
    key: string,
  ) {
    setSaving(key);
    setError(null);
    setSaved(null);
    try {
      const result = await bffFetch<{ url?: string }>(`domain/group${suffix}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(body),
      });
      if (result.url) window.location.assign(result.url);
      else setSaved(operation === 'del' ? `用户组 ${body.name} 已删除。` : `用户组 ${body.name} 已保存。`);
    } catch (e) {
      setError(e instanceof HydroError ? e.message : '操作失败，请检查网络后重试。');
    } finally {
      setSaving(null);
    }
  }

  return (
    <div className="space-y-6">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>组名</TableHead>
            <TableHead>成员 UID（逗号分隔）</TableHead>
            <TableHead>操作</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {groups.map((group) => (
            <TableRow key={group.name}>
              <TableCell className="font-mono">{group.name}</TableCell>
              <TableCell>
                <Input
                  value={edits[group.name] ?? ''}
                  onChange={(e) =>
                    setEdits((prev) => ({ ...prev, [group.name]: e.target.value }))
                  }
                  aria-label={`${group.name} 的成员 UID`}
                />
                <span className="text-xs text-muted-foreground">
                  {group.uids.length} 名成员
                </span>
              </TableCell>
              <TableCell>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={saving === group.name}
                    onClick={() =>
                      post('update', { name: group.name, uids: parseUids(edits[group.name] ?? '') }, group.name)
                    }
                  >
                    {saving === group.name ? '保存中……' : '保存'}
                  </Button>
                  <ConfirmDialog
                    title={`确认删除用户组 ${group.name}？`}
                    description="删除用户组不会删除组内用户，只解除分组关系。"
                    confirmLabel="确认删除"
                    trigger={
                      <Button size="sm" variant="destructive" disabled={saving === group.name}>
                        删除
                      </Button>
                    }
                    onConfirm={() => post('del', { name: group.name }, group.name)}
                  />
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {groups.length === 0 && (
        <p className="text-sm text-muted-foreground">该域下还没有用户组。</p>
      )}

      <form
        className="flex flex-wrap items-end gap-2 rounded-xl border p-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (newName.trim()) {
            post('update', { name: newName.trim(), uids: parseUids(newUids) }, `new:${newName}`);
          }
        }}
      >
        <div className="space-y-1">
          <label htmlFor="new-group-name" className="text-sm font-medium">
            新建用户组
          </label>
          <Input
            id="new-group-name"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="组名"
            className="w-48"
          />
        </div>
        <div className="space-y-1">
          <label htmlFor="new-group-uids" className="text-sm font-medium">
            成员 UID（逗号分隔）
          </label>
          <Input
            id="new-group-uids"
            value={newUids}
            onChange={(e) => setNewUids(e.target.value)}
            placeholder="2,3,4"
            className="w-64"
          />
        </div>
        <Button type="submit" disabled={saving !== null || !newName.trim()}>
          创建用户组
        </Button>
      </form>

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
    </div>
  );
}
