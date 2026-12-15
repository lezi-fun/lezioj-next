import { notFound, redirect } from 'next/navigation';
import { getRequestContext, getSession } from '@/lib/auth';
import {
  HydroError,
  getTrainingEdit,
  isHydroRedirect,
  type TrainingEditResponse,
} from '@/lib/hydro';
import { LoadErrorCard } from '@/components/load-error';
import { PermissionDenied } from '@/components/manage/permission-denied';
import { TrainingEditForm } from '@/components/training/training-edit-form';

// 带 sid 取数的动态页：Cache Components 下用 instant=false 允许阻塞式动态渲染。
export const instant = false;

export default async function TrainingEditPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: tid } = await params;
  const session = await getSession();
  if (!session) redirect(`/login?redirect=${encodeURIComponent(`/training/${tid}/edit`)}`);

  let raw: unknown = null;
  let loadError: unknown = null;
  try {
    raw = await getTrainingEdit(tid, await getRequestContext());
  } catch (error) {
    loadError = error;
  }

  if (loadError) {
    if (loadError instanceof HydroError && loadError.status === 404) notFound();
    if (loadError instanceof HydroError && (loadError.status === 401 || loadError.status === 403)) {
      return (
        <PermissionDenied
          title="编辑训练"
          hydroPage="training_edit（/training/:tid/edit）"
          requirement="PERM_EDIT_TRAINING（bit 48），自有训练为 PERM_EDIT_TRAINING_SELF（bit 49）"
          backHref={`/training/${tid}`}
          backLabel="返回训练详情"
        />
      );
    }
    const message =
      loadError instanceof HydroError ? loadError.message : '编辑页加载失败，请稍后重试。';
    return (
      <LoadErrorCard title="编辑训练" message={message} backHref={`/training/${tid}`} backLabel="返回训练详情" />
    );
  }

  if (isHydroRedirect(raw)) redirect(raw.url);
  const data = raw as TrainingEditResponse;
  const tdoc = data.tdoc;
  if (!tdoc) {
    return (
      <LoadErrorCard
        title="编辑训练"
        message="Hydro 未返回训练数据，请稍后重试。"
        backHref={`/training/${tid}`}
        backLabel="返回训练详情"
      />
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="mb-6 text-2xl font-bold tracking-tight">编辑训练：{tdoc.title}</h1>
      <TrainingEditForm mode="edit" tid={tdoc.docId} tdoc={tdoc} dag={data.dag} />
    </div>
  );
}
