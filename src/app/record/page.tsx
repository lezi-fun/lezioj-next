import { listPath } from '@/lib/navigation';
import { STATUS_TEXTS } from '@/lib/status';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getRequestContext, getSession } from '@/lib/auth';
import {
  HydroError,
  PERM_REJUDGE,
  getRecordList,
  hasDomainPerm,
  isHydroRedirect,
  type RecordListResponse,
} from '@/lib/hydro';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Pagination } from '@/components/pagination';
import { RecordLiveList } from '@/components/live/record-live-list';

// 带 sid 取数的动态页：Cache Components 下用 instant=false 允许阻塞式动态渲染。
export const instant = false;

/**
 * 注意：Hydro JSON 模式的重定向是 200 + {"url": ...}，不是 302。
 * `redirect()` 本身靠抛错实现，不能放在 try/catch 里（会被当成普通
 * 异常吞掉），所以这里先取数、再在 try 外判断重定向。
 *
 * 实时推送（第六批已接）：`RecordLiveList` 订阅
 * `/record-conn?noTemplate=1`，收到 `{rdoc}` 推送时就地更新对应行；
 * 新行在第 1 页时插到表头（原版 `record_main` 页同款规则）。
 * 服务端推送不按语言或状态过滤，客户端按当前筛选条件更新。
 */
export default async function RecordListPage({
  searchParams,
}: {
  searchParams: Promise<{
    page?: string;
    pid?: string;
    uidOrName?: string;
    lang?: string;
    status?: string;
    tid?: string;
  }>;
}) {
  const sp = await searchParams;
  const page = Math.max(1, Number.parseInt(sp.page ?? '1', 10) || 1);
  const pid = sp.pid ?? '';
  const uidOrName = sp.uidOrName ?? '';
  const lang = sp.lang ?? '';
  const status =
    sp.status && Object.hasOwn(STATUS_TEXTS, sp.status) ? Number(sp.status) : undefined;
  // 比赛/作业“全部提交”入口带 `tid`：Hydro 按 `contest: tid` 过滤（见 `getRecordList` 注释）。
  const tid = sp.tid ?? '';

  // R1：重判按钮的权限位由服务端会话（`getSession()` 的 `perm`）判定，
  // 无 PERM_REJUDGE 的用户绝不会看到按钮；记录侧的 hack/pretest 判定
  // 在 `RecordLiveList` 里按行做（`canRejudgeRecord`）。
  const session = await getSession();
  const canRejudge = hasDomainPerm(session, PERM_REJUDGE);

  let raw: unknown = null;
  let loadError: unknown = null;
  try {
    raw = await getRecordList(
      { page, pid, uidOrName, lang, status, tid },
      await getRequestContext(),
    );
  } catch (error) {
    loadError = error;
  }

  if (loadError) {
    const message =
      loadError instanceof HydroError ? loadError.message : '记录加载失败，请稍后重试。';
    return (
      <div className="mx-auto max-w-6xl px-4 py-10">
        <Card>
          <CardHeader>
            <CardTitle>记录加载失败</CardTitle>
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

  // 匿名访问 /record 时 Hydro 回 {"url": "/login?redirect=%2Frecord"}，按重定向处理。
  if (isHydroRedirect(raw)) redirect(raw.url);
  const data = raw as RecordListResponse;
  const rdocs = data.rdocs ?? [];
  const udict = data.udict ?? {};
  const totalPages = data.rpcount;

  const query: Record<string, string> = {};
  if (pid) query.pid = pid;
  if (uidOrName) query.uidOrName = uidOrName;
  if (lang) query.lang = lang;
  if (status !== undefined) query.status = String(status);
  if (tid) query.tid = tid;
  const listHref = listPath('/record', query, page);

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold tracking-tight">提交记录</h1>
        {tid && data.tdoc && (
          <Link
            href={data.tdoc.rule === 'homework' ? `/homework/${tid}` : `/contest/${tid}`}
            className="text-sm font-medium text-primary hover:underline"
          >
            {data.tdoc.title}
          </Link>
        )}
      </div>
      <form
        key={listHref}
        action="/record"
        method="get"
        className="mb-4 grid grid-cols-2 gap-2 rounded-xl border bg-card p-3 sm:grid-cols-3 lg:flex"
      >
        {tid && <input type="hidden" name="tid" value={tid} />}
        <Input name="pid" aria-label="题号" defaultValue={pid} placeholder="题号 / P1000" />
        <Input
          name="uidOrName"
          aria-label="用户 ID 或用户名"
          defaultValue={uidOrName}
          placeholder="用户 ID / 用户名"
        />
        <Input name="lang" aria-label="语言" defaultValue={lang} placeholder="语言，如 cc" />
        <select
          name="status"
          defaultValue={status ?? ''}
          className="min-w-0 rounded-md border bg-background px-2 text-sm lg:shrink-0"
          aria-label="状态筛选"
        >
          <option value="">全部状态</option>
          {Object.entries(STATUS_TEXTS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <Button type="submit">筛选</Button>
        <Button asChild variant="ghost">
          <Link href={listPath('/record', tid ? { tid } : {})}>重置</Link>
        </Button>
      </form>
      <RecordLiveList
        key={listHref}
        listHref={listHref}
        tid={tid}
        initial={data}
        page={page}
        udict={udict}
        canRejudge={canRejudge}
      />

      {totalPages !== undefined ? (
        <Pagination
          page={data.page ?? page}
          totalPages={totalPages}
          basePath="/record"
          query={query}
          className="mt-6"
        />
      ) : (
        // Hydro 5.1 的记录接口只给当前页，不推测站点配置的每页条数或总页数。
        <nav aria-label="分页" className="mt-6 flex items-center justify-center gap-3 text-sm">
          {page > 1 && (
            <Button asChild variant="outline">
              <Link href={listPath('/record', query, page - 1)}>上一页</Link>
            </Button>
          )}
          <span aria-current="page">第 {page} 页</span>
          {rdocs.length > 0 && (
            <Button asChild variant="outline">
              <Link href={listPath('/record', query, page + 1)}>下一页</Link>
            </Button>
          )}
        </nav>
      )}
    </div>
  );
}
