import Link from 'next/link';
import { connection } from 'next/server';
import { redirect } from 'next/navigation';
import { getRequestContext, getSession } from '@/lib/auth';
import {
  HydroError,
  PERM_CREATE_HOMEWORK,
  contestStatusText,
  getHomeworkList,
  hasDomainPerm,
  isHomeworkExtended,
  isContestDone,
  isHydroRedirect,
  type HomeworkListResponse,
} from '@/lib/hydro';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Pagination } from '@/components/pagination';
import { LoadErrorCard } from '@/components/load-error';

// 带 sid 取数的动态页：Cache Components 下用 instant=false 允许阻塞式动态渲染。
export const instant = false;

export default async function HomeworkListPage({
  searchParams,
}: {
  searchParams: Promise<{
    group?: string;
    page?: string;
    q?: string;
    view?: string;
    month?: string;
  }>;
}) {
  const sp = await searchParams;
  const page = Math.max(1, Number.parseInt(sp.page ?? '1', 10) || 1);
  const group = sp.group ?? '';
  const q = sp.q ?? '';
  const view = sp.view === 'calendar' ? 'calendar' : 'list';
  // 日历月份（YYYY-MM），默认当月；非法值回退到当月。
  // `new Date()` 是不稳定值，预渲染时会报错：先 `await connection()`
  // 明确本页按请求时动态渲染，再取当前时间。
  await connection();
  const now = new Date();
  const monthMatch = /^(\d{4})-(\d{2})$/.exec(sp.month ?? '');
  const calYear = monthMatch ? Number.parseInt(monthMatch[1], 10) : now.getFullYear();
  const calMonth = monthMatch ? Number.parseInt(monthMatch[2], 10) : now.getMonth() + 1;
  const calValid = calYear >= 1970 && calYear <= 2100 && calMonth >= 1 && calMonth <= 12;
  const year = calValid ? calYear : now.getFullYear();
  const month = calValid ? calMonth : now.getMonth() + 1;

  const session = await getSession();
  let raw: unknown = null;
  let loadError: unknown = null;
  try {
    raw = await getHomeworkList({ group, page, q }, await getRequestContext());
  } catch (error) {
    loadError = error;
  }

  if (loadError) {
    const message =
      loadError instanceof HydroError ? loadError.message : '作业列表加载失败，请稍后重试。';
    return <LoadErrorCard title="作业" message={message} />;
  }

  // Hydro JSON 模式的重定向是 200 + {"url": ...}，不是 302（见 record 页同款处理）。
  if (isHydroRedirect(raw)) redirect(raw.url);
  const data = raw as HomeworkListResponse;
  const tdocs = data.tdocs ?? [];
  const groups = data.groups ?? [];
  const canCreate = hasDomainPerm(session, PERM_CREATE_HOMEWORK);

  const query: Record<string, string> = {};
  if (group) query.group = group;
  if (q) query.q = q;
  if (view === 'calendar') query.view = 'calendar';

  // 日历视图数据：`calendar` 是本页作业的副本（带 `url`，`endAt` 为显示用的截止时间：
  // 延期/已结束时取硬截止，否则取罚分开始时间；见 `homework.ts` 的 `HomeworkMainHandler.get`）。
  // 注意：`calendar` 只含当前分页的作业（与原版 `UiContext.docs = calendar` 同口径），
  // 跨页作业的截止日期不在本月网格里，须翻页查看。
  const calendar = Array.isArray(data.calendar) ? data.calendar : [];
  const byDay = new Map<number, { title: string; url: string; endAt: string }[]>();
  for (const item of calendar) {
    const end = item.endAt ? new Date(item.endAt) : null;
    if (!end || Number.isNaN(end.getTime())) continue;
    if (end.getFullYear() !== year || end.getMonth() + 1 !== month) continue;
    const list = byDay.get(end.getDate()) ?? [];
    list.push({ title: item.title, url: item.url ?? `/homework/${item.docId}`, endAt: item.endAt });
    byDay.set(end.getDate(), list);
  }
  const daysInMonth = new Date(year, month, 0).getDate();
  const firstWeekday = new Date(year, month - 1, 1).getDay();
  const prevMonth =
    month === 1 ? `${year - 1}-12` : `${year}-${String(month - 1).padStart(2, '0')}`;
  const nextMonth =
    month === 12 ? `${year + 1}-01` : `${year}-${String(month + 1).padStart(2, '0')}`;
  const monthParam = `${year}-${String(month).padStart(2, '0')}`;
  if (view === 'calendar') query.month = monthParam;
  const monthAgenda = [...byDay.entries()]
    .sort(([dayA], [dayB]) => dayA - dayB)
    .flatMap(([day, items]) => items.map((item) => ({ ...item, day })));
  const viewQuery = (v: string, m?: string) => {
    const params = new URLSearchParams();
    if (group) params.set('group', group);
    if (q) params.set('q', q);
    if (v === 'calendar') params.set('view', 'calendar');
    if (m) params.set('month', m);
    if (page > 1) params.set('page', String(page));
    const s = params.toString();
    return s ? `/homework?${s}` : '/homework';
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">全部作业</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            领取作业后即可查看题目。日历按截止日期展示本页作业。
          </p>
        </div>
        <form action="/homework" method="get" className="flex flex-wrap gap-2">
          {view === 'calendar' && <>
            <input type="hidden" name="view" value="calendar" />
            <input type="hidden" name="month" value={monthParam} />
          </>}
          <Input name="q" defaultValue={q} placeholder="搜索作业…" className="w-44" />
          <select
            name="group"
            defaultValue={group}
            className="rounded-md border bg-background px-2 py-2 text-sm"
            aria-label="分组筛选"
          >
            <option value="">全部分组</option>
            {groups.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
            {groups.length === 0 ? <option disabled>无分组可选</option> : null}
          </select>
          <Button type="submit">筛选</Button>
        </form>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
        <span className="text-muted-foreground">视图：</span>
        <Link
          href={viewQuery('list')}
          className={`rounded-md border px-3 py-1.5 hover:bg-muted ${view === 'list' ? 'border-primary text-primary' : ''}`}
        >
          列表视图
        </Link>
        <Link
          href={viewQuery('calendar', monthParam)}
          className={`rounded-md border px-3 py-1.5 hover:bg-muted ${view === 'calendar' ? 'border-primary text-primary' : ''}`}
        >
          日历视图
        </Link>
      </div>

      {view === 'calendar' ? (
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle>
                {year} 年 {month} 月
              </CardTitle>
              <div className="flex gap-2">
                <Button asChild variant="outline" size="sm">
                  <Link href={viewQuery('calendar', prevMonth)}>上一月</Link>
                </Button>
                <Button asChild variant="outline" size="sm">
                  <Link href={viewQuery('calendar', nextMonth)}>下一月</Link>
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {tdocs.length === 0 ? (
              <p className="py-8 text-center text-muted-foreground">暂无作业。</p>
            ) : (
              <>
                <div className="hidden sm:block">
                  <div className="grid grid-cols-7 gap-px bg-border text-center text-sm font-medium">
                    {['日', '一', '二', '三', '四', '五', '六'].map((d) => (
                      <div key={d} className="bg-background px-1 py-2">
                        {d}
                      </div>
                    ))}
                  </div>
                  <div className="grid grid-cols-7 gap-px bg-border">
                    {Array.from({ length: firstWeekday }, (_, i) => (
                      <div key={`blank-${i}`} className="min-h-20 bg-background px-1 py-2" />
                    ))}
                    {Array.from({ length: daysInMonth }, (_, i) => {
                      const day = i + 1;
                      const items = byDay.get(day) ?? [];
                      const isToday =
                        day === now.getDate() &&
                        month === now.getMonth() + 1 &&
                        year === now.getFullYear();
                      return (
                        <div
                          key={day}
                          className={`min-h-20 bg-background px-1 py-2 ${isToday ? 'ring-1 ring-primary ring-inset' : ''}`}
                        >
                          <div
                            className={`text-sm ${isToday ? 'font-bold text-primary' : 'text-muted-foreground'}`}
                          >
                            {day}
                          </div>
                          <ul className="mt-1 space-y-1">
                            {items.map((item) => (
                              <li key={item.url} className="text-xs leading-tight">
                                <Link
                                  href={item.url}
                                  className="hover:underline"
                                  title={`截止 ${new Date(item.endAt).toLocaleString('zh-CN')}`}
                                >
                                  {item.title}
                                </Link>
                              </li>
                            ))}
                          </ul>
                        </div>
                      );
                    })}
                  </div>
                </div>
                <div className="space-y-2 sm:hidden">
                  {monthAgenda.length === 0 ? (
                    <p className="rounded-lg border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
                      本月没有到期作业。
                    </p>
                  ) : (
                    monthAgenda.map((item) => (
                      <Link
                        key={`${item.day}-${item.url}`}
                        href={item.url}
                        className="flex min-h-12 items-center justify-between gap-3 rounded-lg border px-3 py-2 transition-colors hover:bg-muted/50"
                      >
                        <span className="min-w-0 truncate text-sm font-medium">{item.title}</span>
                        <span className="shrink-0 text-xs text-muted-foreground">
                          {item.day} 日 ·{' '}
                          {new Date(item.endAt).toLocaleTimeString('zh-CN', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </Link>
                    ))
                  )}
                </div>
                <p className="mt-3 text-xs text-muted-foreground">
                  只显示本页作业的截止日期（`calendar` 随列表分页返回，跨页作业须翻页查看）；日期为
                  `endAt`（延期/已结束取硬截止，否则取罚分开始时间）。
                </p>
              </>
            )}
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle>全部作业</CardTitle>
              {canCreate ? (
                <Button asChild size="sm">
                  <Link href="/homework/create">创建作业</Link>
                </Button>
              ) : null}
            </div>
          </CardHeader>
          <CardContent className="p-0">
            {tdocs.length === 0 ? (
              <p className="px-6 py-8 text-center text-muted-foreground">暂无作业。</p>
            ) : (
              <ol className="divide-y">
                {tdocs.map((tdoc) => {
                  const penalty = tdoc.penaltySince ? new Date(tdoc.penaltySince) : null;
                  const extended = isHomeworkExtended(tdoc) || isContestDone(tdoc);
                  return (
                    <li key={tdoc.docId} className="flex gap-4 px-6 py-4">
                      <div className="w-14 shrink-0 text-center">
                        {penalty ? (
                          <>
                            <div className="text-2xl font-bold">{penalty.getDate()}</div>
                            <div className="text-xs text-muted-foreground">
                              {penalty.getFullYear()}-{penalty.getMonth() + 1}
                            </div>
                          </>
                        ) : null}
                      </div>
                      <div className="min-w-0">
                        <h2 className="font-medium">
                          <Link href={`/homework/${tdoc.docId}`} className="hover:underline">
                            {tdoc.title}
                          </Link>
                        </h2>
                        <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
                          <li>状态：{contestStatusText(tdoc)}</li>
                          <li>开放：{new Date(tdoc.beginAt).toLocaleString('zh-CN')}</li>
                          <li>
                            {extended ? '硬截止' : '截止'}：
                            {new Date(
                              extended ? tdoc.endAt : (tdoc.penaltySince ?? tdoc.endAt),
                            ).toLocaleString('zh-CN')}
                          </li>
                        </ul>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </CardContent>
        </Card>
      )}

      <Pagination
        page={data.page}
        totalPages={data.tpcount ?? 1}
        basePath="/homework"
        query={query}
        className="mt-6"
      />
    </div>
  );
}
