import { listPath, listReturnPath, problemPath } from '@/lib/navigation';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { getRequestContext, getSession } from '@/lib/auth';
import {
  HydroError,
  PERM_REJUDGE,
  canRejudgeRecord,
  getRecordDetail,
  hasDomainPerm,
  isHydroRedirect,
  isPretestRecord,
  type RecordDetailResponse,
} from '@/lib/hydro';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { RecordLiveDetail } from '@/components/live/record-live-detail';

// 详情页带动态参数、按 sid 取数：Cache Components 下用 instant=false 允许阻塞式动态渲染。
export const instant = false;

/**
 * 记录详情（只读展示 + 实时推送）。
 *
 * 实时推送（第六批已接）：`RecordLiveDetail` 订阅
 * `/record-detail-conn?rid=<rid>&noTemplate=1`，收到 `{rdoc}` 推送时
 * 就地更新状态/分数/时间/内存/逐测点/编译与判题信息。判题结束后服务端
 * 30 秒后主动 `close(4001, 'Ended')`，页面据此显示“已结束”。
 * 终态记录不建连接（服务端 prepare 会立即推一次当前记录再断开，
 * 无意义，直接展示快照）。
 */
export default async function RecordDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ from?: string }>;
}) {
  const { id } = await params;
  const backHref = listReturnPath((await searchParams).from, '/record');

  // 注意：`redirect()` 靠抛错实现，不能放在 try/catch 里，先取数、再在 try 外判断。
  let raw: unknown = null;
  let loadError: unknown = null;
  try {
    raw = await getRecordDetail(id, await getRequestContext());
  } catch (error) {
    loadError = error;
  }
  if (loadError) {
    if (loadError instanceof HydroError && loadError.status === 404) notFound();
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
              <Link href={backHref}>返回记录列表</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }
  // Hydro JSON 模式的重定向是 200 + {"url": ...}，按重定向处理。
  if (isHydroRedirect(raw)) redirect(raw.url);
  const data = raw as RecordDetailResponse;
  const rdoc = data.rdoc;
  if (!rdoc) notFound();

  // 比赛隐藏成绩时，Hydro 只返回记录 ID、语言及可见代码，不能拼出 /p/undefined。
  const tid = isPretestRecord(rdoc) ? undefined : data.tdoc?.docId || rdoc.contest;
  if (typeof rdoc.status !== 'number') {
    const problem = data.pdoc?.pid || data.pdoc?.docId;
    return (
      <div className="mx-auto max-w-4xl px-4 py-10">
        <Card>
          <CardHeader>
            <CardTitle>提交记录</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">根据比赛规则，当前无法查看判题结果。</p>
            {rdoc.code && (
              <pre className="overflow-auto rounded-lg bg-muted p-4 text-xs">
                <code>{rdoc.code}</code>
              </pre>
            )}
            <div className="flex flex-wrap gap-3">
              {problem && tid && (
                <Button asChild>
                  <Link href={problemPath(problem, tid)}>返回题目</Link>
                </Button>
              )}
              <Button asChild variant="outline">
                <Link href={backHref}>返回记录列表</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  // R8：重判按钮的显隐——权限位取服务端会话（无 PERM_REJUDGE 绝不显示），
  // 记录侧须非 hack、非 pretest（`canRejudgeRecord`）；`files`/`contest`
  // 在判题中不会变，一次判定即可，实时推送只更新状态类字段。
  const session = await getSession();
  const canRejudge = hasDomainPerm(session, PERM_REJUDGE) && canRejudgeRecord(rdoc);
  const fallback = tid ? listPath('/record', { tid, uidOrName: String(rdoc.uid) }) : '/record';

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-10">
      <RecordLiveDetail
        key={id}
        backHref={backHref === '/record' ? fallback : backHref}
        initial={rdoc}
        submitter={data.udoc?.uname ?? String(rdoc.uid)}
        canRejudge={canRejudge}
      />
    </div>
  );
}
