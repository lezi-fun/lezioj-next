'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { LiveRecord, LiveSocket, buildWsUrl, parseRecordListPush } from '@/lib/live';
import { statusCategory, statusShort } from '@/lib/status';
import { langDisplay } from '@/lib/langs';
import { formatMemoryKB } from '@/lib/format';
import type { RecordDoc, RecordListResponse } from '@/lib/hydro';
import { problemPath, withListReturn } from '@/lib/navigation';
import { canRejudgeRecord, isPretestRecord } from '@/lib/hydro';
import { PostActionButton } from '@/components/contest/post-action-button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

/**
 * 记录列表实时推送（第六批）：订阅 `/record-conn?noTemplate=1`，
 * 收到 `{rdoc}` 推送时就地更新对应行，不再只提示手动刷新。
 *
 * 转译（见 `src/lib/live.ts`）：
 * - `{rdoc}` → 结构化记录，直接按字段更新行（状态/分数/时间/内存）。
 * - `{html}`（降级）：解析 `record_main_tr.html` 行的 `data-rid` 与
 *   状态文本/分数/时间/内存，只更新这些字段。
 * - `{error}`（如 PermissionError）→ 断开并显示原因，不自动重连
 *   之外的重试（`LiveSocket` 对 `code >= 4000` 不重连；权限错误
 *   帧本身也会触发页面提示）。
 *
 * 行更新规则与原版 `record_main` 页一致（ui-default 内置 chunk）：
 * - 已在页上的行：就地更新。
 * - 新行：第 1 页时插到表头、删掉末行（保持每页条数）；第 2 页及以后、
 *   或带了 `nopush` 时不插（原版：`page > 1 || nopush` 时直接忽略）。
 * - 语言与状态筛选不进入 WS 参数，客户端只展示符合筛选的记录。
 *
 * R1（第二阶段）：每行题目名前加“重判 / 取消分数”（原版
 * `record_main_tr.html:8-14`）。显隐由服务端会话的 `PERM_REJUDGE`
 *（`canRejudge` prop）与逐行的 `canRejudgeRecord`（非 hack、非
 * pretest）共同决定；按钮走既有 `PostActionButton` 经同源 BFF
 * `POST /record/<rid>`（`operation=rejudge/cancel`，Hydro 的
 * `RecordDetailHandler.postRejudge/postCancel`），成功按 Hydro 回的
 * `{url}` 跳记录详情、无 url 则整页刷新，失败回显 Hydro 的真实错误。
 * 按钮是行内 React 组件，随 `rows` 状态更新而重渲染，不受实时推送影响；
 * 推送合并（`{...prev, ...record}`）保留旧行的 `files`/`contest`，
 * 只有新插的行缺这两个字段（见 `canRejudgeRecord` 的注释）。
 */
export function RecordLiveList({
  initial,
  listHref,
  tid,
  page,
  udict,
  canRejudge,
}: {
  initial: RecordListResponse;
  listHref: string;
  tid: string;
  page: number;
  udict: Record<string, { uname?: string }>;
  /** 当前用户是否有 PERM_REJUDGE（服务端会话判定，无权限时绝不渲染按钮）。 */
  canRejudge: boolean;
}) {
  const [rows, setRows] = useState<RecordDoc[]>(initial.rdocs ?? []);
  const [conn, setConn] = useState<'connecting' | 'open' | 'closed' | 'error'>('connecting');
  const [note, setNote] = useState<string | null>(null);
  const initialRidsRef = useRef((initial.rdocs ?? []).map((r) => r._id));

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const filters = new URLSearchParams(listHref.split('?')[1]);
    const matches = (row: RecordDoc) =>
      (!filters.has('status') || String(row.status) === filters.get('status')) &&
      (!filters.has('lang') || row.lang === filters.get('lang'));
    const query: Record<string, string | undefined> = {
      domainId: 'system',
      noTemplate: '1',
      tid: params.get('tid') ?? undefined,
      pid: params.get('pid') ?? undefined,
      uidOrName: params.get('uidOrName') ?? undefined,
      all: params.get('all') ?? undefined,
    };
    const socket = new LiveSocket(buildWsUrl('record-conn', query), {
      onShorty: () => setNote('服务端开启了 Shorty 压缩（本页未请求），推送帧无法解析，已断开。'),
      onErrorMessage: (message) => setNote(`推送服务返回错误：${message}`),
    });
    socket.onopen = (s) => {
      setConn('open');
      s.send(JSON.stringify({ rids: initialRidsRef.current }));
    };
    socket.onmessage = (data) => {
      const push = parseRecordListPush(data);
      if (!push) return;
      if (push.kind === 'error') {
        setNote(`推送服务返回错误：${push.message}`);
        return;
      }
      if (push.kind === 'rdoc') {
        const record = push.record as unknown as RecordDoc;
        applyRow(record._id, (prev) => ({ ...prev, ...record }));
        return;
      }
      // html 降级：只更新状态/分数/时间/内存。
      applyRow(push.rid, (prev) => ({ ...prev, ...push.patch }));
    };
    socket.onclose = (code) => {
      setConn('closed');
      if (code === 4001) setNote('推送连接已由服务端关闭（4001）。');
    };
    function applyRow(rid: string, patch: (prev: RecordDoc) => RecordDoc) {
      setRows((prevRows) => {
        const index = prevRows.findIndex((r) => r._id === rid);
        if (index >= 0) {
          const next = [...prevRows];
          const updated = patch(next[index]);
          if (!matches(updated)) next.splice(index, 1);
          else next[index] = updated;
          return next;
        }
        // 新行：只有第 1 页且无 nopush 时才插到表头（原版同款）。
        const search = new URLSearchParams(window.location.search);
        if (page > 1 || search.get('nopush')) return prevRows;
        const fresh = patch({
          _id: rid,
          status: 0,
          score: 0,
          time: 0,
          memory: 0,
        } as unknown as RecordDoc);
        if (!matches(fresh) || !fresh.pid || !fresh.uid) return prevRows;
        return [fresh, ...prevRows].slice(0, Math.max(initialRidsRef.current.length, 1));
      });
    }
    return () => socket.close();
    // 父组件以完整列表地址为 key，翻页和筛选均会重建订阅。
  }, [listHref, page]);

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground" role="status">
        {conn === 'open' && '已连接，判题状态会自动更新。'}
        {conn === 'connecting' && '正在连接实时推送…'}
        {conn !== 'open' && conn !== 'connecting' && '实时推送已断开：请手动刷新页面查看最新状态。'}
        {note ? ` ${note}` : ''}
      </p>
      <Card>
        <CardContent className="p-0">
          <Table className="whitespace-nowrap max-md:block">
            <TableHeader className="max-md:sr-only">
              <TableRow>
                <TableHead>题目</TableHead>
                <TableHead>提交者</TableHead>
                <TableHead>语言</TableHead>
                <TableHead>状态</TableHead>
                <TableHead className="text-right">分数</TableHead>
                <TableHead className="text-right">时间</TableHead>
                <TableHead className="text-right">内存</TableHead>
                <TableHead className="text-right">判题时间</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="max-md:block">
              {rows.map((rdoc) => {
                const uname = udict[String(rdoc.uid)]?.uname ?? String(rdoc.uid ?? '—');
                const category = statusCategory(rdoc.status);
                return (
                  <TableRow
                    key={rdoc._id}
                    data-rid={rdoc._id}
                    className="max-md:grid max-md:grid-cols-[minmax(0,1fr)_auto_auto] max-md:items-center max-md:gap-x-4 max-md:gap-y-2 max-md:p-4 max-md:[&>td]:p-0"
                  >
                    <TableCell className="font-mono max-md:contents">
                      {canRejudge && canRejudgeRecord(rdoc) && (
                        <span className="mr-1 inline-flex flex-wrap items-center gap-x-2 max-md:col-span-full max-md:row-start-4 max-md:border-t max-md:pt-2">
                          <PostActionButton
                            path={`record/${rdoc._id}`}
                            body={{ operation: 'rejudge' }}
                            label="重判"
                            variant="link"
                            className="h-auto px-0 py-0 font-mono text-sm"
                          />
                          <PostActionButton
                            path={`record/${rdoc._id}`}
                            body={{ operation: 'cancel' }}
                            label="取消分数"
                            variant="link"
                            className="h-auto px-0 py-0 font-mono text-sm"
                          />
                          <span className="hidden text-muted-foreground md:inline">|</span>
                        </span>
                      )}
                      {rdoc.pid != null && (
                        <Link
                          href={problemPath(
                            rdoc.pid,
                            isPretestRecord(rdoc) ? null : rdoc.contest || tid,
                          )}
                          className="hover:underline max-md:col-start-1 max-md:row-start-1 max-md:truncate max-md:font-bold max-md:text-primary"
                        >
                          <span className="md:hidden">题目 </span>
                          {rdoc.pid}
                        </Link>
                      )}
                    </TableCell>
                    <TableCell className="max-md:col-start-1 max-md:row-start-2 max-md:truncate">
                      {rdoc.uid ? (
                        <Link href={`/user/${rdoc.uid}`} className="hover:text-primary">
                          {uname}
                        </Link>
                      ) : (
                        uname
                      )}
                    </TableCell>
                    <TableCell className="font-mono text-sm max-md:col-start-1 max-md:row-start-3 max-md:truncate max-md:text-xs max-md:text-muted-foreground">
                      {langDisplay(rdoc.lang)}
                    </TableCell>
                    <TableCell className="max-md:col-start-2 max-md:row-start-1 max-md:text-right">
                      <Link
                        href={withListReturn(`/record/${rdoc._id}`, listHref)}
                        className={
                          category === 'pass'
                            ? 'font-medium text-green-600 hover:underline dark:text-green-400'
                            : category === 'fail'
                              ? 'font-medium text-red-600 hover:underline dark:text-red-400'
                              : 'hover:underline'
                        }
                      >
                        {typeof rdoc.status === 'number' ? statusShort(rdoc.status) : '查看'}
                      </Link>
                    </TableCell>
                    <TableCell className="text-right max-md:col-start-3 max-md:row-start-1 max-md:font-semibold">
                      {rdoc.score ?? '—'}
                      {rdoc.score != null && <span className="md:hidden"> 分</span>}
                    </TableCell>
                    <TableCell className="text-right max-md:col-start-2 max-md:row-start-3 max-md:text-xs max-md:text-muted-foreground">
                      {rdoc.time != null ? rdoc.time + ' ms' : '—'}
                    </TableCell>
                    <TableCell className="text-right max-md:col-start-3 max-md:row-start-3 max-md:text-xs max-md:text-muted-foreground">
                      {formatMemoryKB(rdoc.memory)}
                    </TableCell>
                    <TableCell className="text-right text-sm text-muted-foreground max-md:col-span-2 max-md:col-start-2 max-md:row-start-2 max-md:text-xs">
                      {rdoc.judgeAt ? new Date(rdoc.judgeAt).toLocaleString('zh-CN') : '—'}
                    </TableCell>
                  </TableRow>
                );
              })}
              {rows.length === 0 && (
                <TableRow className="max-md:block">
                  <TableCell
                    colSpan={8}
                    className="py-8 text-center text-muted-foreground max-md:block"
                  >
                    没有符合条件的记录。
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

export type { LiveRecord };
