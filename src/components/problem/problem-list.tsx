'use client';

import { useRef, useState, type MouseEvent as ReactMouseEvent } from 'react';
import Link from 'next/link';
import { bffFetch, HydroError, type ProblemDoc } from '@/lib/hydro';
import { problemPath, withListReturn } from '@/lib/navigation';
import { statusCategory, statusShort } from '@/lib/status';
import { Reveal } from '@/components/ui/reveal';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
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

export type ProblemStatusEntry = {
  rid?: string;
  score?: number;
  status?: number;
} | null;

/**
 * 题目列表（U28 + U29，Phase 2）：
 *
 * - U28：登录用户（PRIV_USER_PROFILE，服务端 `canSeeStatus`）每行有做题
 *   状态列，取数用 `ProblemListResponse.psdict`（`docId -> {rid, status}`，
 *   `ProblemMainHandler.get` 只给有该特权的用户填）；渲染复用站内已有
 *   的记录状态展示（`src/app/contest/[id]/problems/page.tsx` 的做法：
 *   有提交时链到 `/record/{rid}`、文案取 `statusShort`、颜色按
 *   `statusCategory`，无提交显示“未提交”），不自造状态文案。
 *   编辑模式下按原版（`partials/problem_list.html` 的 `edit-mode-hide`）
 *   隐藏状态列。
 * - U29：编辑模式与批量操作（原版 `problem_main.html:30-65`）：
 *   进入/退出编辑模式只对登录用户开放；编辑模式下每行出现复选框与
 *   ID（docId）列；批量隐藏 / 取消隐藏 / 下载 / 删除须
 *   `PERM_EDIT_PROBLEM`（服务端 `canManage`），复制对登录用户开放。
 *   批量隐藏/取消隐藏/删除/复制走 `POST /p`（`ProblemMainHandler` 的
 *   `postHide/postUnhide/postDelete/postCopy`，`operation` 分发），
 *   经 BFF 薄透传（与 `ProblemRowActions` 同一打法）；删除先弹确认框。
 *   下载走本站导出接口 `GET /api/p/export`（服务端组装 zip，原版
 *   `problem_main.html` 的下载是浏览器端拉 S3 预签名链接拼 zip，
 *   跨域取不到，改由服务端取数拼包；包内结构与原版一致）。
 *   勾选只覆盖当前页（与原版复选框一致；原版另有跨页选择器，本次不做）。
 */
export function ProblemList({
  listHref,
  pdocs,
  psdict,
  canSeeStatus,
  canManage,
}: {
  listHref: string;
  pdocs: ProblemDoc[];
  psdict: Record<string, ProblemStatusEntry>;
  canSeeStatus: boolean;
  canManage: boolean;
}) {
  const href = (problem: ProblemDoc) => withListReturn(problemPath(problem.pid || problem.docId), listHref);
  const [editMode, setEditMode] = useState(false);
  const [selected, setSelected] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copyOpen, setCopyOpen] = useState(false);
  const [copyTarget, setCopyTarget] = useState('system');
  const [copyHidden, setCopyHidden] = useState(false);
  const selectAllRef = useRef<HTMLInputElement>(null);
  const setSelectAllRef = (el: HTMLInputElement | null) => {
    selectAllRef.current = el;
    if (el) {
      el.indeterminate = selected.length > 0 && selected.length < pdocs.length;
    }
  };

  const showStatus = canSeeStatus && !editMode;
  // 桌面表列数（空态 colSpan 用）：复选框 + ID（仅编辑模式）+ 题号 +
  // 状态（登录且非编辑模式）+ 标题 + 标签 + 难度 + 提交 + 通过 + 通过率。
  const columnCount = (editMode ? 2 : 0) + 1 + (showStatus ? 1 : 0) + 6;

  const allSelected = pdocs.length > 0 && selected.length === pdocs.length;

  function toggleOne(docId: number, checked: boolean) {
    setSelected((prev) =>
      checked ? [...prev, docId] : prev.filter((id) => id !== docId),
    );
  }

  function toggleAll(checked: boolean) {
    setSelected(checked ? pdocs.map((p) => p.docId) : []);
  }

  function leaveEditMode() {
    setEditMode(false);
    setSelected([]);
    setError(null);
  }

  function describeError(e: unknown): string {
    return e instanceof HydroError ? e.message : '操作失败，请检查网络后重试。';
  }

  // bffFetch 的 operation 随 body 的 operation 字段发给 Hydro（见
  // ProblemRowActions 的同款打法）。
  async function actWithOperation(operation: 'hide' | 'unhide' | 'delete') {
    if (selected.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      await bffFetch('p', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ pids: selected, operation }),
      });
      window.location.reload();
    } catch (e) {
      setError(describeError(e));
    } finally {
      setBusy(false);
    }
  }

  async function actCopy() {
    if (selected.length === 0) return;
    const target = copyTarget.trim();
    if (!target) {
      setError('请填写目标域。');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await bffFetch('p', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          pids: selected,
          operation: 'copy',
          target,
          hidden: copyHidden,
        }),
      });
      setCopyOpen(false);
      window.location.reload();
    } catch (e) {
      setError(describeError(e));
    } finally {
      setBusy(false);
    }
  }

  async function actDownload(event: ReactMouseEvent<HTMLButtonElement>) {
    if (selected.length === 0) return;
    // 原版：Shift+点下载先问文件名，默认 Export；普通点击直接下载。
    let filename = 'Export';
    if (event.shiftKey) {
      const answer = window.prompt('文件名', filename);
      if (answer === null) return;
      filename = answer.trim() || filename;
    }
    setBusy(true);
    setError(null);
    try {
      const url = `/api/p/export?docIds=${selected.join(',')}&filename=${encodeURIComponent(filename)}`;
      const res = await fetch(url, { credentials: 'include' });
      if (!res.ok) {
        let message = '下载失败，请检查网络后重试。';
        try {
          const data = (await res.json()) as { error?: string; message?: string };
          message = data.error ?? data.message ?? message;
        } catch {
          // 非 JSON 报错时用默认文案。
        }
        throw new Error(message);
      }
      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objectUrl;
      a.download = `${filename}.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(objectUrl);
    } catch (e) {
      setError(e instanceof Error ? e.message : '下载失败，请检查网络后重试。');
    } finally {
      setBusy(false);
    }
  }

  function statusCell(psdoc: ProblemStatusEntry, mobile = false) {
    if (!psdoc?.rid) {
      return mobile ? '未提交' : <span className="text-muted-foreground">未提交</span>;
    }
    const category = statusCategory(psdoc.status ?? 0);
    const label = statusShort(psdoc.status ?? 0);
    if (mobile) return label;
    return (
      <Link
        href={`/record/${psdoc.rid}`}
        className={
          category === 'pass'
            ? 'font-medium text-green-600 hover:underline dark:text-green-400'
            : category === 'fail'
              ? 'font-medium text-red-600 hover:underline dark:text-red-400'
              : 'hover:underline'
        }
      >
        {label}
      </Link>
    );
  }

  return (
    <div>
      {canSeeStatus && (
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            aria-expanded={editMode}
            onClick={editMode ? leaveEditMode : () => setEditMode(true)}
          >
            {editMode ? '退出编辑模式' : '进入编辑模式'}
          </Button>
          {editMode && (
            <span className="text-sm text-muted-foreground">
              已选 {selected.length} 道<span className="hidden sm:inline">（仅当前页可勾选）</span>
            </span>
          )}
        </div>
      )}

      <Reveal open={editMode}>
        <div className="mb-4 flex flex-wrap items-center gap-2">
          {canManage && (
            <>
              <Button
                variant="outline"
                disabled={busy || selected.length === 0}
                onClick={() => actWithOperation('hide')}
              >
                隐藏所选
              </Button>
              <Button
                variant="outline"
                disabled={busy || selected.length === 0}
                onClick={() => actWithOperation('unhide')}
              >
                取消隐藏所选
              </Button>
              <Button
                variant="outline"
                disabled={busy || selected.length === 0}
                onClick={actDownload}
                title="Shift+点击可改文件名"
              >
                下载所选
              </Button>
              <ConfirmDialog
                title={`确认删除所选的 ${selected.length} 道题目？`}
                description="删除题目会同时删除它的测试数据、题解与提交记录，不可恢复。"
                confirmLabel="确认删除"
                trigger={
                  <Button variant="destructive" disabled={busy || selected.length === 0}>
                    删除所选
                  </Button>
                }
                onConfirm={() => actWithOperation('delete')}
              />
            </>
          )}
          <Button
            variant="outline"
            disabled={busy || selected.length === 0}
            onClick={() => {
              setCopyTarget('system');
              setCopyHidden(false);
              setCopyOpen(true);
            }}
          >
            复制所选
          </Button>
          {error && <span className="text-sm text-destructive">{error}</span>}
        </div>
      </Reveal>

      {/* 桌面端（md 以上）表格。 */}
      <Card className="hidden overflow-hidden md:block">
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                {editMode && (
                  <TableHead className="w-10">
                    <input
                      ref={setSelectAllRef}
                      type="checkbox"
                      aria-label="全选当前页"
                      checked={allSelected}
                      onChange={(e) => toggleAll(e.target.checked)}
                    />
                  </TableHead>
                )}
                {editMode && <TableHead className="w-16">ID</TableHead>}
                <TableHead className="w-24">题号</TableHead>
                {showStatus && <TableHead className="w-20">状态</TableHead>}
                <TableHead>标题</TableHead>
                <TableHead>标签</TableHead>
                <TableHead className="w-16">难度</TableHead>
                <TableHead className="w-20 text-right">提交</TableHead>
                <TableHead className="w-20 text-right">通过</TableHead>
                <TableHead className="w-20 text-right">通过率</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pdocs.map((pdoc) => {
                const psdoc = psdict[String(pdoc.docId)];
                const checked = selected.includes(pdoc.docId);
                return (
                  <TableRow key={pdoc._id}>
                    {editMode && (
                      <TableCell>
                        <input
                          type="checkbox"
                          aria-label={`选择题目 ${pdoc.pid || pdoc.docId}`}
                          checked={checked}
                          onChange={(e) => toggleOne(pdoc.docId, e.target.checked)}
                        />
                      </TableCell>
                    )}
                    {editMode && <TableCell className="font-mono">{pdoc.docId}</TableCell>}
                    <TableCell className="font-mono">
                      <Link href={href(pdoc)} className="font-medium text-primary hover:underline">
                        {pdoc.pid || pdoc.docId}
                      </Link>
                    </TableCell>
                    {showStatus && <TableCell>{statusCell(psdoc)}</TableCell>}
                    <TableCell>
                      <Link href={href(pdoc)} className="font-semibold hover:text-primary">
                        {pdoc.title}
                      </Link>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      <div className="flex max-w-64 flex-wrap gap-1.5">
                        {pdoc.tag?.map((tag) => (
                          <Link key={tag} href={`/p?q=${encodeURIComponent('category:' + tag)}`} className="rounded-md bg-muted px-2 py-1 text-xs hover:bg-accent hover:text-primary">{tag}</Link>
                        ))}
                      </div>
                    </TableCell>
                    <TableCell>{difficultyLabel(pdoc.difficulty)}</TableCell>
                    <TableCell className="text-right">{pdoc.nSubmit ?? 0}</TableCell>
                    <TableCell className="text-right">{pdoc.nAccept ?? 0}</TableCell>
                    <TableCell className="text-right font-medium tabular-nums">{acceptance(pdoc)}</TableCell>
                  </TableRow>
                );
              })}
              {pdocs.length === 0 && (
                <TableRow>
                  <TableCell colSpan={columnCount} className="py-8 text-center text-muted-foreground">
                    没有找到符合条件的题目。
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* 手机端（md 以下）：卡片行式布局。编辑模式下行首出现复选框，
          复选框区域不触发跳转，其余部分仍可点进题目。 */}
      <Card className="md:hidden">
        <CardContent className="p-0">
          {pdocs.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">没有找到符合条件的题目。</p>
          ) : (
            <div className="divide-y">
              {pdocs.map((pdoc) => {
                const psdoc = psdict[String(pdoc.docId)];
                const checked = selected.includes(pdoc.docId);
                const statusText = canSeeStatus
                  ? ` · 状态 ${statusCell(psdoc, true)}`
                  : '';
                const meta = (
                  <span className="mt-1 block text-xs text-muted-foreground">
                    {pdoc.pid || pdoc.docId} · 难度 {difficultyLabel(pdoc.difficulty)} · 通过率{' '}
                    {acceptance(pdoc)}
                    {statusText}
                  </span>
                );
                if (!editMode) {
                  return (
                    <Link
                      key={pdoc._id}
                      href={href(pdoc)}
                      className="block px-4 py-3.5 hover:bg-accent"
                    >
                      <span className="block truncate font-medium leading-6">{pdoc.title}</span>
                      {meta}
                    </Link>
                  );
                }
                return (
                  <div key={pdoc._id} className="flex items-start gap-3 px-4 py-3.5 hover:bg-accent">
                    <input
                      type="checkbox"
                      aria-label={`选择题目 ${pdoc.pid || pdoc.docId}`}
                      checked={checked}
                      onChange={(e) => toggleOne(pdoc.docId, e.target.checked)}
                      className="mt-1 h-4 w-4 shrink-0"
                    />
                    <Link href={href(pdoc)} className="min-w-0 flex-1">
                      <span className="block truncate font-medium leading-6">{pdoc.title}</span>
                      {meta}
                    </Link>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* 复制目标域对话框（原版 copy 时弹框问 target + hidden）。 */}
      <Dialog open={copyOpen} onOpenChange={setCopyOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>复制所选题目</DialogTitle>
            <DialogDescription>
              将所选的 {selected.length} 道题目复制到目标域。目标域须允许本站复制
              （且你在目标域须有新建题目权限），否则 Hydro 会拒绝。
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <label htmlFor="copy-target" className="text-sm font-medium">
                目标域
              </label>
              <Input
                id="copy-target"
                value={copyTarget}
                onChange={(e) => setCopyTarget(e.target.value)}
                placeholder="system"
              />
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={copyHidden}
                onChange={(e) => setCopyHidden(e.target.checked)}
              />
              复制为隐藏题目
            </label>
            {error && <p className="text-sm text-destructive">{error}</p>}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCopyOpen(false)} disabled={busy}>
              取消
            </Button>
            <Button onClick={actCopy} disabled={busy}>
              {busy ? '复制中……' : '确认复制'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function acceptance(pdoc: ProblemDoc): string {
  const submit = pdoc.nSubmit ?? 0;
  const accept = pdoc.nAccept ?? 0;
  if (!submit) return '—';
  return `${Math.round((accept / submit) * 100)}%`;
}

function difficultyLabel(difficulty: number | null | undefined): string {
  if (difficulty === null || difficulty === undefined) return '—';
  return String(difficulty);
}
