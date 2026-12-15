import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { getRequestContext, getSession } from '@/lib/auth';
import {
  HydroError,
  PERM_EDIT_CONTEST,
  getContestPrint,
  getContestPrintTasks,
  hasDomainPerm,
  isContestOngoing,
  isHydroRedirect,
  type ContestPrintResponse,
} from '@/lib/hydro';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { LoadErrorCard } from '@/components/load-error';
import { PermissionDenied } from '@/components/manage/permission-denied';
import { ContestPrintPanel } from '@/components/contest/contest-print-panel';

// 带 sid 取数的动态页：Cache Components 下用 instant=false 允许阻塞式动态渲染。
export const instant = false;

export default async function ContestPrintPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: tid } = await params;
  const session = await getSession();

  let raw: unknown = null;
  let loadError: unknown = null;
  try {
    raw = await getContestPrint(tid, await getRequestContext());
  } catch (error) {
    loadError = error;
  }

  if (loadError) {
    // 未开打印（`allowPrint` 为假）时 Hydro 直接 404；未参赛时抛 `ContestNotAttendedError`。
    if (loadError instanceof HydroError && loadError.status === 404) notFound();
    if (loadError instanceof HydroError && (loadError.status === 401 || loadError.status === 403)) {
      return (
        <PermissionDenied
          title="打印"
          hydroPage="contest_print（/contest/:tid/print）"
          requirement="比赛开启打印（allowPrint），且为题主、有 PERM_EDIT_CONTEST 或已参赛选手"
          backHref={`/contest/${tid}`}
          backLabel="返回比赛详情"
        />
      );
    }
    const message = loadError instanceof HydroError ? loadError.message : '打印页加载失败，请稍后重试。';
    return <LoadErrorCard title="打印" message={message} backHref={`/contest/${tid}`} backLabel="返回比赛详情" />;
  }

  if (isHydroRedirect(raw)) redirect(raw.url);
  const data = raw as ContestPrintResponse;
  const tdoc = data.tdoc;
  if (!tdoc) {
    return <LoadErrorCard title="打印" message="Hydro 未返回比赛数据，请稍后重试。" backHref={`/contest/${tid}`} backLabel="返回比赛详情" />;
  }

  // 任务列表首屏由服务端取（`POST get_print_task`，失败时面板显示空列表 + 刷新按钮，不阻塞整页）。
  let initialTasks: { _id: string; title: string; owner: number; status: number }[] = [];
  let initialUdict: Record<string, { _id: number; uname: string; [key: string]: unknown }> = {};
  try {
    const tasksData = await getContestPrintTasks(tid, await getRequestContext());
    initialTasks = tasksData.tasks ?? [];
    initialUdict = tasksData.udict ?? {};
  } catch {
    initialTasks = [];
    initialUdict = {};
  }

  // 原版 `ContestPrintHandler.prepare`：须 allowPrint，且题主 / 有 PERM_EDIT_CONTEST / 已参赛。
  // GET 本身已在 Hydro 侧校验过一次；此处再按详情接口的公开信息做一次显隐判断，供面板传参。
  const isOwner = session !== null && tdoc.owner !== undefined && session._id === tdoc.owner;
  const isAdmin = isOwner || hasDomainPerm(session, PERM_EDIT_CONTEST);
  // `tsdoc` 不在打印页 GET 返回体里：是否已参赛无法从本页数据判断，提交按钮的可用性
  // 以 Hydro 在 POST 时的校验为准（未参赛提交会报 ContestNotAttendedError），面板上已注明。
  const ongoing = isContestOngoing(tdoc);

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight">打印：{tdoc.title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          向裁判提交打印任务（原版 `contest_print.html`）。只有已参赛且比赛进行中的选手才能提交；
          {isAdmin ? '你是管理员，可看全部任务并分配/改状态。' : '你只能看到自己的任务。'}
          {!ongoing ? '当前比赛不在进行中，提交会被 Hydro 拒绝。' : ''}
        </p>
      </div>

      <div className="mb-6 flex flex-wrap gap-2 text-sm">
        {isAdmin ? (
          <Link href={`/contest/${tdoc.docId}/manage`} className="rounded-md border px-3 py-1.5 hover:bg-muted">
            比赛管理
          </Link>
        ) : null}
        <Link href={`/contest/${tdoc.docId}`} className="rounded-md border px-3 py-1.5 hover:bg-muted">
          返回比赛详情
        </Link>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>打印任务</CardTitle>
        </CardHeader>
        <CardContent>
          <ContestPrintPanel tid={tdoc.docId} isAdmin={isAdmin} canSubmit={ongoing} initialTasks={initialTasks} initialUdict={initialUdict} />
        </CardContent>
      </Card>
    </div>
  );
}
