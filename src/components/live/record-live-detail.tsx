'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  LiveSocket,
  buildWsUrl,
  parseRecordDetailPush,
  type LiveRecord,
} from '@/lib/live';
import { isFinalStatus, statusCategory, statusShort, statusText } from '@/lib/status';
import { langDisplay } from '@/lib/langs';
import { formatMemoryKB, formatJudgeText, formatJudgeTexts } from '@/lib/format';
import { problemPath } from '@/lib/navigation';
import { isPretestRecord, type RecordDoc } from '@/lib/hydro';
import { PostActionButton } from '@/components/contest/post-action-button';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

/**
 * 记录详情实时推送（第六批）：订阅
 * `/record-detail-conn?rid=<rid>&noTemplate=1`，收到 `{rdoc}` 推送时
 * 就地更新状态/分数/时间/内存/逐测点/编译与判题信息，不再只提示手动刷新。
 *
 * 转译（见 `src/lib/live.ts`）：
 * - `{rdoc}` → 结构化记录，全量更新本页展示的字段。
 * - `{status, status_html, summary_html}`（降级）：`status` 是数字码，
 *   直接更新状态；`summary_html` 只取纯文本展示，不从 HTML 反解析逐测点。
 * 判题结束后服务端 30 秒后主动 `close(4001, 'Ended')`（`record.ts`
 * 的 `RecordDetailConnectionHandler.onRecordChange`），本页据此把
 * 状态药丸切到“已结束”，不再重连。
 *
 * R8（第二阶段）：有权限时在判题结果上方显示“操作”卡片（原版
 * `record_detail.html:33-54` 的侧栏菜单；新版是单列布局，无侧栏，
 * 故改为同款两项的独立卡片）。显隐由服务端算好经 `canRejudge` 传入
 *（PERM_REJUDGE + 非 hack、非 pretest）；按钮走既有
 * `PostActionButton` 经同源 BFF `POST /record/<rid>`
 *（`operation=rejudge/cancel`），成功按 Hydro 回的 `{url}` 跳转、
 * 无 url 则整页刷新（已在详情页即原地刷新，实时推送随后也会推来新状态），
 * 失败回显 Hydro 的真实错误。`files`/`contest` 在判题中不会变，
 * 推送更新 `rdoc` 状态类字段时不影响按钮显隐。
 */
export function RecordLiveDetail({
  initial,
  backHref,
  submitter,
  canRejudge,
}: {
  initial: RecordDoc;
  backHref: string;
  submitter: string;
  /** 服务端算好的重判可显条件（PERM_REJUDGE + 非 hack、非 pretest）。 */
  canRejudge: boolean;
}) {
  const [rdoc, setRdoc] = useState<RecordDoc>(initial);
  // 终态记录不建连接（见下 effect），初始即 closed，避免 effect 里 setState。
  const [conn, setConn] = useState<'connecting' | 'open' | 'closed' | 'error'>(
    isFinalStatus(initial.status) ? 'closed' : 'connecting',
  );
  const [note, setNote] = useState<string | null>(null);
  const [htmlSummary, setHtmlSummary] = useState<string | null>(null);
  const final = isFinalStatus(rdoc.status);
  const category = statusCategory(rdoc.status);
  // 判题信息：judgeTexts 条目可能是 `{message, params}` 对象（见 format.ts），
  // 须先展开成文本再渲染；直接 join 会把对象印成 "[object Object]"。
  const judgeText = formatJudgeTexts(rdoc.judgeTexts);

  useEffect(() => {
    if (isFinalStatus(initial.status)) {
      // 已是终态：原版模板只在 `typeof(rdoc['status']) === 'number' and not rev`
      // 时才设 socketUrl，终态记录仍会连（服务端 prepare 里会立即推一次
      // 当前 rdoc 再 30 秒后断开）；为少一次无意义连接，终态直接不连。
      return;
    }
    const socket = new LiveSocket(
      buildWsUrl('record-detail-conn', {
        domainId: 'system',
        rid: initial._id,
        noTemplate: '1',
      }),
      {
        onShorty: () => setNote('服务端开启了 Shorty 压缩（本页未请求），推送帧无法解析，已断开。'),
        onErrorMessage: (message) => setNote(`推送服务返回错误：${message}`),
      },
    );
    socket.onopen = () => setConn('open');
    socket.onmessage = (data) => {
      const push = parseRecordDetailPush(data);
      if (!push) return;
      if (push.kind === 'error') {
        setNote(`推送服务返回错误：${push.message}`);
        return;
      }
      if (push.kind === 'rdoc') {
        const record = push.record as unknown as RecordDoc;
        setRdoc((prev) => ({ ...prev, ...record }));
        return;
      }
      setRdoc((prev) => ({
        ...prev,
        status: push.status,
        ...(push.score !== undefined ? { score: push.score } : {}),
      }));
      if (push.summaryText) setHtmlSummary(push.summaryText);
    };
    socket.onclose = (code) => {
      setConn('closed');
      if (code === 4001) setNote('判题已结束，推送连接由服务端关闭（4001）。');
    };
    return () => socket.close();
    // 只在挂载时连一次（rid 不变）。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">记录 {rdoc._id.slice(0, 8)}…</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          题目{' '}
          <Link href={problemPath(rdoc.pid, isPretestRecord(rdoc) ? null : rdoc.contest)} className="font-mono hover:underline">
            {rdoc.pid}
          </Link>
          {' · '}语言 <span className="font-mono">{langDisplay(rdoc.lang)}</span>
          {' · '}提交者 {submitter}
          {rdoc.judgeAt ? ` · 判题时间 ${new Date(rdoc.judgeAt).toLocaleString('zh-CN')}` : ''}
        </p>
        <p className="mt-2 text-sm text-muted-foreground" role="status">
          {conn === 'open' && !final && '实时推送已连接：判题进度变化时本页自动更新。'}
          {conn === 'open' && final && '判题已结束。'}
          {conn === 'connecting' && '正在连接实时推送…'}
          {conn !== 'open' && conn !== 'connecting' && !final && '实时推送已断开：请手动刷新页面查看最新状态。'}
          {conn !== 'open' && conn !== 'connecting' && final && '判题已结束。'}
          {note ? ` ${note}` : ''}
        </p>
      </div>

      {canRejudge && (
        <Card>
          <CardHeader>
            <CardTitle>操作</CardTitle>
          </CardHeader>
          <CardContent>
            <ol className="space-y-1">
              <li>
                <PostActionButton
                  path={`record/${rdoc._id}`}
                  body={{ operation: 'rejudge' }}
                  label="重判"
                  variant="ghost"
                  className="w-full justify-start"
                />
              </li>
              <li>
                <PostActionButton
                  path={`record/${rdoc._id}`}
                  body={{ operation: 'cancel' }}
                  label="取消分数"
                  variant="ghost"
                  className="w-full justify-start"
                />
              </li>
            </ol>
            <p className="mt-2 text-xs text-muted-foreground">
              重判会清空当前判题结果并重新判题；取消分数会把状态置为已取消、分数清零（原版 record_detail.html 侧栏同款）。
            </p>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>判题结果</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
            <div>
              <dt className="text-muted-foreground">状态</dt>
              <dd
                className={
                  category === 'pass'
                    ? 'font-medium text-green-600 dark:text-green-400'
                    : category === 'fail'
                      ? 'font-medium text-red-600 dark:text-red-400'
                      : 'font-medium'
                }
              >
                {statusShort(rdoc.status)}（{statusText(rdoc.status)}）
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">分数</dt>
              <dd className="font-medium">{rdoc.score}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">时间</dt>
              <dd className="font-medium">{rdoc.time} ms</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">内存</dt>
              <dd className="font-medium">{formatMemoryKB(rdoc.memory)}</dd>
            </div>
          </dl>
          {htmlSummary && (
            <p className="mt-4 text-sm text-muted-foreground">
              推送摘要（HTML 降级解析）：{htmlSummary}
            </p>
          )}
        </CardContent>
      </Card>

      {rdoc.testCases && rdoc.testCases.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>逐测点</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>#</TableHead>
                  <TableHead>状态</TableHead>
                  <TableHead className="text-right">分数</TableHead>
                  <TableHead className="text-right">时间</TableHead>
                  <TableHead className="text-right">内存</TableHead>
                  <TableHead>信息</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rdoc.testCases.map((tc, index) => (
                  <TableRow key={tc.id ?? index}>
                    <TableCell>{tc.id ?? index + 1}</TableCell>
                    <TableCell>{tc.status !== undefined ? statusShort(tc.status) : '—'}</TableCell>
                    <TableCell className="text-right">{tc.score ?? '—'}</TableCell>
                    <TableCell className="text-right">{tc.time !== undefined ? `${tc.time} ms` : '—'}</TableCell>
                    <TableCell className="text-right">{tc.memory !== undefined ? formatMemoryKB(tc.memory) : '—'}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{formatJudgeText(tc.message) || '—'}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {(rdoc.compilerTexts?.length ?? 0) > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>编译信息</CardTitle>
          </CardHeader>
          <CardContent>
            <pre className="overflow-x-auto rounded-md bg-muted p-3 text-xs">{rdoc.compilerTexts?.join('\n')}</pre>
          </CardContent>
        </Card>
      )}

      {judgeText !== '' && (
        <Card>
          <CardHeader>
            <CardTitle>判题信息</CardTitle>
          </CardHeader>
          <CardContent>
            <pre className="overflow-x-auto rounded-md bg-muted p-3 text-xs">{judgeText}</pre>
          </CardContent>
        </Card>
      )}

      {rdoc.code !== undefined && (
        <Card>
          <CardHeader>
            <CardTitle>提交代码</CardTitle>
          </CardHeader>
          <CardContent>
            <pre className="overflow-x-auto rounded-md bg-muted p-3 text-xs">
              <code>{rdoc.code}</code>
            </pre>
          </CardContent>
        </Card>
      )}

      <div>
        <Button asChild variant="outline">
          <Link href={backHref}>返回记录列表</Link>
        </Button>
      </div>
    </div>
  );
}

export type { LiveRecord };
