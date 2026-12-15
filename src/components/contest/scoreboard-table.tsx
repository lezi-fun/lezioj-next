import Link from 'next/link';
import {
  getAlphabeticId,
  isContestDone,
  isContestLocked,
  scoreboardScoreColor,
  type ProblemDoc,
  type ScoreboardNode,
  type ScoreboardRow,
  type Tdoc,
} from '@/lib/hydro';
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
 * 榜单表（`partials/scoreboard.html` 1:1，比赛与作业共用）。
 *
 * 数据：`GET /contest/:tid/scoreboard`（或 `/homework/:tid/scoreboard`）
 * 的 `{rows, udict, pdict}`。`rows[0]` 是表头行，其余是选手行；列类型
 * 由每格的 `type` 决定（`interface.ts` 的 `ScoreboardNode`）：
 * - `rank`：值为 `0` 时显示 `*`（不排名）；
 * - `user`：`raw` 为 uid，组队时 `udict[uid].teamMembers` 列出队员；
 * - `problem`：`raw` 为题号 docId，表头显示字母编号 + 通过/提交数；
 * - `record` / `records`：`raw` 为记录 id，分数按得分着色；
 *   链接只在“自己这行 / 题主”时给出（原版 `canViewAll` 另含赛制
 *   `showRecord` 与隐藏榜单权限，前端无法完整复刻该判定——其余行只
 *   显示分数不给链接，Hydro 侧仍会按原规则拦，见页面说明）。
 * - 封榜（`isLocked`）：`lockAt` 已过且未解锁时顶部出提示；已结束时
 *   提示等主办方解封，未结束时提示最后 N 分钟的提交仍显示为待定。
 * - 单元格的 `style` 原始 CSS 字符串未直接套用（React 不接受原始
 *   style 字符串；分数着色已按 `score` 另行处理）。
 *
 * 榜单无 WS，靠刷新（原版同样如此）；导出（HTML/CSV/Ghost）直接走
 * BFF `/api/hydro/.../scoreboard/:view`，Route Handler 原样透传二进制。
 */
export function ScoreboardTable({
  tdoc,
  rows,
  udict,
  pdict,
  sessionUid,
  isOwner,
  basePath,
  title,
}: {
  tdoc: Tdoc;
  rows: ScoreboardRow[];
  udict?: Record<string, { _id: number; uname: string; displayName?: string; teamMembers?: number[] }>;
  pdict?: Record<string, ProblemDoc>;
  /** 当前登录用户 id（游客为 null）；用于决定记录格是否可点。 */
  sessionUid?: number | null;
  isOwner: boolean;
  /** 导出链接前缀，如 `/contest/<tid>`。 */
  basePath: string;
  title: string;
}) {
  const header = rows[0] ?? [];
  const bodyRows = rows.slice(1);
  const locked = isContestLocked(tdoc);
  // 结束判定先算成常量再进 JSX：`Date.now()` 不能直接写在 JSX 里（react-hooks/purity）。
  const ended = isContestDone(tdoc);
  const lockMinutes =
    tdoc.lockAt && tdoc.endAt
      ? Math.round((new Date(tdoc.endAt).getTime() - new Date(tdoc.lockAt).getTime()) / 60000)
      : null;

  function rowUserUid(row: ScoreboardRow): number | null {
    const cell = row.find((c) => c.type === 'user');
    if (!cell || typeof cell.raw !== 'number') return null;
    return cell.raw;
  }

  function renderRecordCell(cell: ScoreboardNode, rowUid: number | null, key: string) {
    const color = scoreboardScoreColor(cell.score);
    const canView = isOwner || (sessionUid !== null && sessionUid !== undefined && rowUid === sessionUid);
    const inner = (
      <span style={color ? { fontWeight: 'bold', color } : { fontWeight: 'bold' }} title={cell.hover}>
        {cell.value}
      </span>
    );
    if (canView && typeof cell.raw === 'string' && cell.raw) {
      return (
        <Link key={key} href={`/record/${cell.raw}`} className="hover:underline">
          {inner}
        </Link>
      );
    }
    return <span key={key}>{inner}</span>;
  }

  function renderCell(cell: ScoreboardNode, headerCell: ScoreboardNode | undefined, rowUid: number | null, key: string) {
    void headerCell;
    if (cell.type === 'rank') {
      return <span key={key}>{cell.value === '0' ? '*' : cell.value}</span>;
    }
    if (cell.type === 'user') {
      const uid = typeof cell.raw === 'number' ? cell.raw : null;
      const user = uid !== null ? udict?.[String(uid)] : undefined;
      const name = user?.displayName ?? user?.uname ?? (uid !== null ? String(uid) : cell.value);
      const members = user?.teamMembers ?? [];
      return (
        <span key={key}>
          <Link href={`/user/${uid ?? ''}`} className="hover:underline">
            {name}
          </Link>
          {members.length > 0 ? (
            <span className="block text-xs text-muted-foreground">
              {members.map((m) => udict?.[String(m)]?.uname ?? String(m)).join(', ')}
            </span>
          ) : null}
        </span>
      );
    }
    if (cell.type === 'record') {
      return renderRecordCell(cell, rowUid, key);
    }
    if (cell.type === 'records') {
      const records = Array.isArray(cell.raw) ? (cell.raw as ScoreboardNode[]) : [];
      if (records.length > 0) {
        return (
          <span key={key}>
            {records.map((record, i) => (
              <span key={i}>
                {i > 0 ? ' / ' : null}
                {renderRecordCell(record, rowUid, `r${i}`)}
              </span>
            ))}
          </span>
        );
      }
      return <span key={key}>{cell.value}</span>;
    }
    return (
      <span key={key} title={cell.hover}>
        {cell.value}
      </span>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <div className="flex flex-wrap gap-2 text-sm">
          <a className="hover:underline" href={`/api/hydro${basePath}/scoreboard/html`} target="_blank" rel="noreferrer">
            导出 HTML
          </a>
          <a className="hover:underline" href={`/api/hydro${basePath}/scoreboard/csv`} target="_blank" rel="noreferrer">
            导出 CSV
          </a>
          <a className="hover:underline" href={`/api/hydro${basePath}/scoreboard/ghost`} target="_blank" rel="noreferrer">
            导出 Ghost
          </a>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
            {locked ? (
          <p className="rounded-md bg-amber-500/10 px-3 py-2 text-sm text-amber-800 dark:text-amber-200">
            榜单已封榜
            {lockMinutes !== null ? `（最后 ${lockMinutes} 分钟的提交仍显示为待定）` : ''}。
            {ended ? '请等待主办方解封榜单。' : ''}
          </p>
        ) : null}
        {rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">暂无榜单数据。</p>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  {header.map((column, i) => (
                    <TableHead key={i}>
                      {column.type === 'problem' && typeof column.raw === 'number' ? (
                        <Link
                          href={`/p/${pdict?.[String(column.raw)]?.pid ?? column.raw}?tid=${tdoc.docId}`}
                          className="hover:underline"
                          title={pdict?.[String(column.raw)]?.title ?? ''}
                        >
                          {column.value}
                          <span className="block text-xs font-normal text-muted-foreground">
                            {pdict?.[String(column.raw)]?.nAccept ?? 0}/
                            {pdict?.[String(column.raw)]?.nSubmit ?? 0}
                          </span>
                        </Link>
                      ) : (
                        column.value
                      )}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {bodyRows.map((row, ri) => {
                  const rowUid = rowUserUid(row);
                  return (
                    <TableRow key={ri}>
                      {row.map((cell, ci) => (
                        <TableCell key={ci}>
                          {renderCell(cell, header[ci], rowUid, `${ri}-${ci}`)}
                        </TableCell>
                      ))}
                    </TableRow>
                  );
                })}
                {bodyRows.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={Math.max(header.length, 1)} className="py-8 text-center text-muted-foreground">
                      还没有参赛者上榜。
                    </TableCell>
                  </TableRow>
                ) : null}
              </TableBody>
            </Table>
          </div>
        )}
        <p className="text-xs text-muted-foreground">
          榜单无实时推送，请手动刷新。记录链接只在自己这行或题主查看时给出，
          其余行的记录可见性仍以 Hydro 原版赛制规则为准。
        </p>
      </CardContent>
    </Card>
  );
}

/** 榜单表头的问题列字母编号（与 `getAlphabeticId` 一致，供页面复用）。 */
export function scoreboardProblemLetter(index: number): string {
  return getAlphabeticId(index);
}
