import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getRequestContext, getSession } from '@/lib/auth';
import {
  CONTEST_LIST_RULES,
  CONTEST_RULE_TEXT,
  HydroError,
  PERM_CREATE_CONTEST,
  contestDurationHours,
  getContestList,
  hasDomainPerm,
  isContestOngoing,
  isContestUpcoming,
  isHydroRedirect,
  type ContestListResponse,
  type Tdoc,
} from '@/lib/hydro';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Pagination } from '@/components/pagination';
import { LoadErrorCard } from '@/components/load-error';

// 带 sid 取数的动态页：Cache Components 下用 instant=false 允许阻塞式动态渲染。
export const instant = false;

/** 原版 `contest_main.html` 的进行中/即将开始高亮块（只取本页的比赛）。 */
function ImportantContest({
  view,
  title,
  tdoc,
  attended,
}: {
  view: 'live' | 'ready';
  title: string;
  tdoc: Tdoc;
  attended: boolean;
}) {
  return (
    <Card className={view === 'live' ? 'border-emerald-500/30' : ''}>
      <CardContent className="flex flex-wrap items-center justify-between gap-4 py-4">
        <div>
          <p
            className={
              view === 'live'
                ? 'mb-1 text-sm font-semibold text-emerald-700 dark:text-emerald-400'
                : 'mb-1 text-sm font-semibold text-primary'
            }
          >
            {title}
          </p>
          <h2 className="text-xl font-bold">
            <Link href={`/contest/${tdoc.docId}`} className="hover:underline">
              {tdoc.title}
            </Link>
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            赛制：{CONTEST_RULE_TEXT[tdoc.rule] ?? tdoc.rule} · 开始：
            {new Date(tdoc.beginAt).toLocaleString('zh-CN')} · 时长：
            {contestDurationHours(tdoc)} 小时 · 参赛：{tdoc.attend ?? 0} 人
          </p>
        </div>
        <div className="flex w-full items-center justify-between gap-3 sm:w-auto sm:flex-col">
          <Button asChild>
            <Link href={`/contest/${tdoc.docId}`}>查看详情</Link>
          </Button>
          <p className="text-sm text-muted-foreground">{attended ? '✓ 已报名' : '未报名'}</p>
        </div>
      </CardContent>
    </Card>
  );
}

export default async function ContestListPage({
  searchParams,
}: {
  searchParams: Promise<{ rule?: string; group?: string; page?: string; q?: string }>;
}) {
  const sp = await searchParams;
  const page = Math.max(1, Number.parseInt(sp.page ?? '1', 10) || 1);
  const rule = sp.rule ?? '';
  const group = sp.group ?? '';
  const q = sp.q ?? '';

  const session = await getSession();
  let raw: unknown = null;
  let loadError: unknown = null;
  try {
    raw = await getContestList({ rule, group, page, q }, await getRequestContext());
  } catch (error) {
    loadError = error;
  }

  if (loadError) {
    const message =
      loadError instanceof HydroError ? loadError.message : '比赛列表加载失败，请稍后重试。';
    return <LoadErrorCard title="比赛列表" message={message} />;
  }

  // Hydro JSON 模式的重定向是 200 + {"url": ...}，不是 302（见 record 页同款处理）。
  if (isHydroRedirect(raw)) redirect(raw.url);
  const data = raw as ContestListResponse;
  const tdocs = data.tdocs ?? [];
  const tsdict = data.tsdict ?? {};
  const groups = data.groups ?? [];
  const canCreate = hasDomainPerm(session, PERM_CREATE_CONTEST);

  const live = tdocs.filter((tdoc) => isContestOngoing(tdoc, tsdict[tdoc.docId]));
  const ready = tdocs.filter(
    (tdoc) => !isContestOngoing(tdoc, tsdict[tdoc.docId]) && isContestUpcoming(tdoc),
  );

  const query: Record<string, string> = {};
  if (rule) query.rule = rule;
  if (group) query.group = group;
  if (q) query.q = q;

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            {rule ? `${CONTEST_RULE_TEXT[rule] ?? rule}比赛` : '全部比赛'}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            查看赛程和比赛规则，登录后可报名参赛。
          </p>
        </div>
        <form
          action="/contest"
          method="get"
          className="grid w-full grid-cols-[1fr_1fr_auto] gap-2 sm:flex sm:w-auto"
        >
          <Input
            name="q"
            defaultValue={q}
            aria-label="搜索比赛"
            placeholder="搜索比赛…"
            className="col-span-3 sm:w-44"
          />
          <select
            name="group"
            defaultValue={group}
            className="min-w-0 rounded-lg border bg-card px-2 py-2 text-sm"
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
          <select
            name="rule"
            defaultValue={rule}
            className="min-w-0 rounded-lg border bg-card px-2 py-2 text-sm"
            aria-label="赛制筛选"
          >
            <option value="">全部赛制</option>
            {CONTEST_LIST_RULES.map((r) => (
              <option key={r} value={r}>
                {CONTEST_RULE_TEXT[r]}
              </option>
            ))}
          </select>
          <Button type="submit">筛选</Button>
        </form>
      </div>

      {live.map((tdoc) => (
        <div key={tdoc.docId} className="mb-4">
          <ImportantContest
            view="live"
            title="进行中"
            tdoc={tdoc}
            attended={Boolean(tsdict[tdoc.docId]?.attend)}
          />
        </div>
      ))}
      {ready.map((tdoc) => (
        <div key={tdoc.docId} className="mb-4">
          <ImportantContest
            view="ready"
            title="即将开始"
            tdoc={tdoc}
            attended={Boolean(tsdict[tdoc.docId]?.attend)}
          />
        </div>
      ))}

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle>全部比赛</CardTitle>
            <div className="flex gap-2">
              {session ? (
                <Button asChild variant="outline" size="sm">
                  <Link href="/contest/team">我的队伍</Link>
                </Button>
              ) : null}
              {canCreate ? (
                <Button asChild size="sm">
                  <Link href="/contest/create">创建比赛</Link>
                </Button>
              ) : null}
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {tdocs.length === 0 ? (
            <p className="px-6 py-8 text-center text-muted-foreground">暂无比赛。</p>
          ) : (
            <ol className="divide-y">
              {tdocs.map((tdoc) => {
                const begin = new Date(tdoc.beginAt);
                return (
                  <li key={tdoc.docId} className="flex gap-4 px-6 py-4">
                    <div className="w-14 shrink-0 text-center">
                      <div className="text-2xl font-bold">{begin.getDate()}</div>
                      <div className="text-xs text-muted-foreground">
                        {begin.getFullYear()}-{begin.getMonth() + 1}
                      </div>
                    </div>
                    <div className="min-w-0">
                      <h2 className="font-medium">
                        <Link href={`/contest/${tdoc.docId}`} className="hover:underline">
                          {tdoc.title}
                        </Link>
                      </h2>
                      <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
                        <li>
                          <Link href={`/contest?rule=${tdoc.rule}`} className="hover:underline">
                            {CONTEST_RULE_TEXT[tdoc.rule] ?? tdoc.rule}
                          </Link>
                        </li>
                        {tdoc.rated ? <li>Rated</li> : null}
                        <li>时长 {contestDurationHours(tdoc)} 小时</li>
                        <li>参赛 {tdoc.attend ?? 0} 人</li>
                        {tsdict[tdoc.docId]?.attend ? (
                          <li className="text-green-600 dark:text-green-400">✓ 已报名</li>
                        ) : null}
                      </ul>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </CardContent>
      </Card>

      <Pagination
        page={data.page}
        totalPages={data.tpcount ?? 1}
        basePath="/contest"
        query={query}
        className="mt-6"
      />
    </div>
  );
}
