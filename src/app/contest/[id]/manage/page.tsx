import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { getRequestContext, getSession } from '@/lib/auth';
import {
  HydroError,
  PERM_EDIT_CONTEST,
  contestCodeExportUrl,
  getContestManage,
  hasDomainPerm,
  isHydroRedirect,
  type ContestManageResponse,
} from '@/lib/hydro';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { LoadErrorCard } from '@/components/load-error';
import { PermissionDenied } from '@/components/manage/permission-denied';
import { ContestDeleteFileButton, ContestSetScoreForm } from '@/components/contest/contest-manage-forms';
import { UploadForm } from '@/components/upload/upload-form';

// 带 sid 取数的动态页：Cache Components 下用 instant=false 允许阻塞式动态渲染。
export const instant = false;

export default async function ContestManagePage({ params }: { params: Promise<{ id: string }> }) {
  const { id: tid } = await params;
  const session = await getSession();

  let raw: unknown = null;
  let loadError: unknown = null;
  try {
    raw = await getContestManage(tid, await getRequestContext());
  } catch (error) {
    loadError = error;
  }

  if (loadError) {
    if (loadError instanceof HydroError && loadError.status === 404) notFound();
    if (loadError instanceof HydroError && (loadError.status === 401 || loadError.status === 403)) {
      return (
        <PermissionDenied
          title="比赛管理"
          hydroPage="contest_manage（/contest/:tid/management）"
          requirement="题主或 PERM_EDIT_CONTEST（bit 50）"
          backHref={`/contest/${tid}`}
          backLabel="返回比赛详情"
        />
      );
    }
    const message = loadError instanceof HydroError ? loadError.message : '比赛管理页加载失败，请稍后重试。';
    return <LoadErrorCard title="比赛管理" message={message} backHref={`/contest/${tid}`} backLabel="返回比赛详情" />;
  }

  if (isHydroRedirect(raw)) redirect(raw.url);
  const data = raw as ContestManageResponse;
  const tdoc = data.tdoc;
  if (!tdoc) {
    return <LoadErrorCard title="比赛管理" message="Hydro 未返回比赛数据，请稍后重试。" backHref={`/contest/${tid}`} backLabel="返回比赛详情" />;
  }

  // 原版 `ContestManagementBaseHandler.prepare`：题主或 PERM_EDIT_CONTEST。
  const isOwner = session !== null && tdoc.owner !== undefined && session._id === tdoc.owner;
  if (!isOwner && !hasDomainPerm(session, PERM_EDIT_CONTEST)) {
    return (
      <PermissionDenied
        title="比赛管理"
        hydroPage="contest_manage（/contest/:tid/management）"
        requirement="题主或 PERM_EDIT_CONTEST（bit 50）"
        backHref={`/contest/${tid}`}
        backLabel="返回比赛详情"
      />
    );
  }

  const files = data.files ?? [];
  const privateFiles = data.privateFiles ?? [];
  const pdict = data.pdict ?? {};
  const titles: Record<string, string> = {};
  for (const [pid, pdoc] of Object.entries(pdict)) titles[pid] = pdoc.title;

  function fileList(list: typeof files, type: 'public' | 'private') {
    if (list.length === 0) return <p className="text-sm text-muted-foreground">暂无{type === 'public' ? '公开' : '私有'}附件。</p>;
    return (
      <ul className="space-y-2 text-sm">
        {list.map((file) => (
          <li key={file._id} className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <a
              className="hover:underline"
              href={`/api/hydro/contest/${tdoc.docId}/file/${type}/${encodeURIComponent(file.name)}`}
            >
              {file.name}
            </a>
            <span className="text-muted-foreground">（{(file.size / 1024).toFixed(1)} KB）</span>
            <ContestDeleteFileButton tid={tdoc.docId} filename={file.name} type={type} />
          </li>
        ))}
      </ul>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight">比赛管理：{tdoc.title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          附件与每题满分（原版 `contest_manage.html`）。选手、气球、澄清、打印在下方导航。
        </p>
      </div>

      <div className="mb-6 flex flex-wrap gap-2 text-sm">
        <Link href={`/contest/${tdoc.docId}/user`} className="rounded-md border px-3 py-1.5 hover:bg-muted">
          选手管理
        </Link>
        <Link href={`/contest/${tdoc.docId}/balloon`} className="rounded-md border px-3 py-1.5 hover:bg-muted">
          气球管理
        </Link>
        <Link href={`/contest/${tdoc.docId}/clarification`} className="rounded-md border px-3 py-1.5 hover:bg-muted">
          澄清管理
        </Link>
        <Link href={`/contest/${tdoc.docId}/print`} className="rounded-md border px-3 py-1.5 hover:bg-muted">
          打印任务
        </Link>
        <Link href={`/contest/${tdoc.docId}`} className="rounded-md border px-3 py-1.5 hover:bg-muted">
          返回比赛详情
        </Link>
      </div>

      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>公开附件</CardTitle>
          </CardHeader>
          <CardContent>
            {fileList(files, 'public')}
            <div className="mt-4 rounded-md border p-3">
              <p className="mb-2 text-sm font-medium">上传公开附件</p>
              <UploadForm path={`contest/${tdoc.docId}/management`} type="public" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>私有附件</CardTitle>
          </CardHeader>
          <CardContent>
            {fileList(privateFiles, 'private')}
            <p className="mt-3 text-xs text-muted-foreground">私有附件仅参赛且比赛进行中/已结束的选手可见；管理页全量展示。</p>
            <div className="mt-4 rounded-md border p-3">
              <p className="mb-2 text-sm font-medium">上传私有附件</p>
              <UploadForm path={`contest/${tdoc.docId}/management`} type="private" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>每题满分</CardTitle>
          </CardHeader>
          <CardContent>
            <ContestSetScoreForm tid={tdoc.docId} pids={tdoc.pids ?? []} titles={titles} currentScores={tdoc.score} />
            <p className="mt-3 text-xs text-muted-foreground">保存后 Hydro 会重算全部选手状态（`contest.recalcStatus`）。</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>代码导出</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <p className="text-muted-foreground">
              导出全部选手的最佳提交代码为 zip（原版 `ContestCodeHandler`；未结束的比赛只有题主能导出）。
            </p>
            <p>
              <a className="hover:underline" href={contestCodeExportUrl(tdoc.docId)}>
                导出最佳代码（zip）
              </a>
              {' · '}
              <a className="hover:underline" href={contestCodeExportUrl(tdoc.docId, true)}>
                导出全部提交代码（zip，含每次提交）
              </a>
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
