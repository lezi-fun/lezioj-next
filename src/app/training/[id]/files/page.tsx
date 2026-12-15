import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { getRequestContext, getSession } from '@/lib/auth';
import {
  HydroError,
  PERM_EDIT_TRAINING,
  PERM_EDIT_TRAINING_SELF,
  getTrainingFiles,
  hasDomainPerm,
  isHydroRedirect,
  type ContestFilesResponse,
} from '@/lib/hydro';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { LoadErrorCard } from '@/components/load-error';
import { PermissionDenied } from '@/components/manage/permission-denied';
import { ContestFilesList } from '@/components/contest/contest-files-list';
import { UploadForm } from '@/components/upload/upload-form';

// 带 sid 取数的动态页：Cache Components 下用 instant=false 允许阻塞式动态渲染。
export const instant = false;

export default async function TrainingFilesPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: tid } = await params;
  const session = await getSession();

  let raw: unknown = null;
  let loadError: unknown = null;
  try {
    raw = await getTrainingFiles(tid, await getRequestContext());
  } catch (error) {
    loadError = error;
  }

  if (loadError) {
    if (loadError instanceof HydroError && loadError.status === 404) notFound();
    if (loadError instanceof HydroError && (loadError.status === 401 || loadError.status === 403)) {
      return (
        <PermissionDenied
          title="训练文件"
          hydroPage="training_files（/training/:tid/file）"
          requirement="题主或 PERM_EDIT_TRAINING（bit 48），本人为 PERM_EDIT_TRAINING_SELF（bit 49）"
          backHref={`/training/${tid}`}
          backLabel="返回训练详情"
        />
      );
    }
    const message = loadError instanceof HydroError ? loadError.message : '训练文件加载失败，请稍后重试。';
    return <LoadErrorCard title="训练文件" message={message} backHref={`/training/${tid}`} backLabel="返回训练详情" />;
  }

  if (isHydroRedirect(raw)) redirect(raw.url);
  const data = raw as ContestFilesResponse;
  const tdoc = data.tdoc;
  if (!tdoc) {
    return <LoadErrorCard title="训练文件" message="Hydro 未返回训练数据，请稍后重试。" backHref={`/training/${tid}`} backLabel="返回训练详情" />;
  }

  // 原版 `TrainingFilesHandler.prepare`：题主或 PERM_EDIT_TRAINING，本人为 PERM_EDIT_TRAINING_SELF。
  const isOwner = session !== null && tdoc.owner !== undefined && session._id === tdoc.owner;
  const canManage =
    hasDomainPerm(session, PERM_EDIT_TRAINING) ||
    (isOwner && hasDomainPerm(session, PERM_EDIT_TRAINING_SELF));
  if (!canManage) {
    return (
      <PermissionDenied
        title="训练文件"
        hydroPage="training_files（/training/:tid/file）"
        requirement="题主或 PERM_EDIT_TRAINING（bit 48），本人为 PERM_EDIT_TRAINING_SELF（bit 49）"
        backHref={`/training/${tid}`}
        backLabel="返回训练详情"
      />
    );
  }

  const files = data.files ?? [];
  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight">训练文件：{tdoc.title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          训练附件（原版 `training_files.html`）。上传文件是 multipart（第六批已接线），删除附件已接线（先确认再发请求）。
        </p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>附件（{files.length} 个）</CardTitle>
        </CardHeader>
        <CardContent>
          <ContestFilesList
            basePath={`training/${tdoc.docId}`}
            files={files}
            downloadPath={`/api/hydro/training/${tdoc.docId}/file`}
          />
          <div className="mt-4 rounded-md border p-3">
            <p className="mb-2 text-sm font-medium">上传附件</p>
            <UploadForm path={`training/${tdoc.docId}/file`} />
          </div>
        </CardContent>
      </Card>
      <p className="mt-4">
        <Link href={`/training/${tdoc.docId}`} className="text-sm hover:underline">
          返回训练详情
        </Link>
      </p>
    </div>
  );
}
