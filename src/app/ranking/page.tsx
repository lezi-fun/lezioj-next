import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getRequestContext } from '@/lib/auth';
import { HydroError, getRanking, isHydroRedirect, type RankingResponse } from '@/lib/hydro';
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
import { Pagination } from '@/components/pagination';

// 带 sid 取数的动态页：Cache Components 下用 instant=false 允许阻塞式动态渲染。
export const instant = false;

/** 排名每页人数（Hydro `pagination.ranking` 的默认值 100）。 */
const RANKING_PER_PAGE = 100;

/**
 * 排名：`GET /ranking?page=`（Hydro `DomainRankHandler`，`domain.ts`）。
 * 只列 rp>0 且已入域的用户，按 rp 倒序；回 `{udocs, upcount, ucount, page}`。
 *
 * 字段以原版模板 `ranking.html` 为准：名次 / 用户 / RP / 通过数 / 简介，
 * 另有 `rpInfo` 细项列（原版按 `model.rp` 的键动态出列；这里按本页
 * `udocs` 里实际出现的键出列，没有的键不编造）。
 * 注意：实测生产 JSON 里 `udoc` 经常不带 `rp / nAccept`（域用户设置未
 * 合并进用户文档），按原版模板的 `|default(0)` 计 0，不编造数字。
 */
export default async function RankingPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const sp = await searchParams;
  const page = Math.max(1, Number.parseInt(sp.page ?? '1', 10) || 1);

  let raw: unknown = null;
  let loadError: unknown = null;
  try {
    raw = await getRanking(page, await getRequestContext());
  } catch (error) {
    loadError = error;
  }

  if (loadError) {
    const message =
      loadError instanceof HydroError ? loadError.message : '排名加载失败，请稍后重试。';
    return (
      <div className="mx-auto max-w-6xl px-4 py-10">
        <Card>
          <CardHeader>
            <CardTitle>排名加载失败</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">{message}</p>
            <Button asChild variant="outline">
              <Link href="/">返回首页</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (isHydroRedirect(raw)) redirect(raw.url);
  const data = raw as RankingResponse;
  const udocs = data.udocs ?? [];
  const totalPages = Math.max(1, Math.ceil((data.upcount ?? udocs.length) / RANKING_PER_PAGE));
  const rpInfoKeys = Array.from(new Set(udocs.flatMap((u) => Object.keys(u.rpInfo ?? {})))).sort();

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight">排名</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          按 RP 排序（仅 rp&gt;0 且已入域的用户上榜；排名不是实时更新的）。
          {data.ucount !== undefined ? ` 域内共 ${data.ucount} 名用户。` : ''}
        </p>
      </div>

      <Card>
        <CardContent className="p-0">
          {/* table-fixed + 显式列宽：数字列固定宽右对齐，简介列由内层 div
              做截断（td 上直接写 truncate 约束不住宽度）；窄屏由 Table 自带
              的 overflow-auto 横向滚动，列之间不再粘在一起。 */}
          <Table className="table-fixed">
            <TableHeader>
              <TableRow>
                <TableHead className="w-14">名次</TableHead>
                <TableHead>用户</TableHead>
                <TableHead className="w-20 text-right">RP</TableHead>
                {rpInfoKeys.map((key) => (
                  <TableHead key={key} className="w-20 text-right">
                    {key}
                  </TableHead>
                ))}
                <TableHead className="w-16 text-right">通过</TableHead>
                <TableHead className="w-64">简介</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {udocs.map((udoc, index) => (
                <TableRow key={udoc._id}>
                  <TableCell className="whitespace-nowrap">{(page - 1) * RANKING_PER_PAGE + index + 1}</TableCell>
                  <TableCell className="whitespace-nowrap">
                    <Link href={`/user/${udoc._id}`} className="hover:underline">
                      {udoc.uname}
                    </Link>
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-right">{Math.round(udoc.rp ?? 0)}</TableCell>
                  {rpInfoKeys.map((key) => (
                    <TableCell key={key} className="whitespace-nowrap text-right">
                      {udoc.rpInfo?.[key] !== undefined ? Math.round(udoc.rpInfo[key]) : '—'}
                    </TableCell>
                  ))}
                  <TableCell className="whitespace-nowrap text-right">{udoc.nAccept ?? 0}</TableCell>
                  <TableCell>
                    <div
                      className="max-w-64 truncate text-sm text-muted-foreground"
                      title={udoc.bio?.trim() ? udoc.bio : undefined}
                    >
                      {udoc.bio?.trim() ? udoc.bio : '—'}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
              {udocs.length === 0 && (
                <TableRow>
                  <TableCell
                    colSpan={5 + rpInfoKeys.length}
                    className="py-8 text-center text-muted-foreground"
                  >
                    暂无上榜用户。
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Pagination
        page={data.page ?? page}
        totalPages={totalPages}
        basePath="/ranking"
        className="mt-6"
      />
    </div>
  );
}
