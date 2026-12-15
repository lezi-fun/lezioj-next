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
 * 注意：状态筛选（`status`）原版不进 WS 参数，推送的行即使不在当前
 * status 筛选内也会显示出来——与原版行为一致。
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
  const status = sp.status !== undefined && sp.status !== '' ? Number.parseInt(sp.status, 10) : undefined;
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
    raw = await getRecordList({ page, pid, uidOrName, lang, status, tid }, await getRequestContext());
  } catch (error) {
    loadError = error;
  }

  if (loadError) {
    const message = loadError instanceof HydroError ? loadError.message : '记录加载失败，请稍后重试。';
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
  const totalPages = data.rpcount ?? (rdocs.length > 0 ? page : 1);

  const query: Record<string, string> = {};
  if (pid) query.pid = pid;
  if (uidOrName) query.uidOrName = uidOrName;
  if (lang) query.lang = lang;
  if (status !== undefined) query.status = String(status);
  if (tid) query.tid = tid;

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">提交记录</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            判题状态实时推送（/record-conn，noTemplate=1 结构化记录）已接入：列表会自动更新对应行。
          </p>
        </div>
        <form action="/record" method="get" className="flex flex-wrap gap-2">
          <Input name="pid" defaultValue={pid} placeholder="题号，如 P1000" className="w-36" />
          <Input name="uidOrName" defaultValue={uidOrName} placeholder="用户 ID / 用户名" className="w-40" />
          <Input name="lang" defaultValue={lang} placeholder="语言，如 cc" className="w-28" />
          <select
            name="status"
            defaultValue={status === undefined ? '' : String(status)}
            className="rounded-md border bg-background px-2 py-2 text-sm"
            aria-label="状态筛选"
          >
            <option value="">全部状态</option>
            <option value="0">Waiting</option>
            <option value="1">Accepted</option>
            <option value="2">Wrong Answer</option>
            <option value="3">Time Exceeded</option>
            <option value="4">Memory Exceeded</option>
            <option value="6">Runtime Error</option>
            <option value="7">Compile Error</option>
            <option value="20">Running</option>
          </select>
          <Button type="submit">筛选</Button>
        </form>
      </div>

      <RecordLiveList initial={data} page={page} udict={udict} canRejudge={canRejudge} />

      <Pagination page={data.page} totalPages={totalPages} basePath="/record" query={query} className="mt-6" />
    </div>
  );
}
