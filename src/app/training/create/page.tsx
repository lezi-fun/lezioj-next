import { redirect } from 'next/navigation';
import { getRequestContext, getSession } from '@/lib/auth';
import {
  HydroError,
  PERM_CREATE_TRAINING,
  getTrainingEdit,
  hasDomainPerm,
  isHydroRedirect,
  type TrainingEditResponse,
} from '@/lib/hydro';
import { LoadErrorCard } from '@/components/load-error';
import { PermissionDenied } from '@/components/manage/permission-denied';
import { TrainingEditForm } from '@/components/training/training-edit-form';

// 带 sid 取数的动态页：Cache Components 下用 instant=false 允许阻塞式动态渲染。
export const instant = false;

export default async function TrainingCreatePage() {
  const session = await getSession();
  if (!session) redirect('/login?redirect=%2Ftraining%2Fcreate');
  if (!hasDomainPerm(session, PERM_CREATE_TRAINING)) {
    return (
      <PermissionDenied
        title="创建训练"
        hydroPage="training_edit（/training/create）"
        requirement="PERM_CREATE_TRAINING（bit 47）"
        backHref="/training"
        backLabel="返回训练列表"
      />
    );
  }

  let raw: unknown = null;
  let loadError: unknown = null;
  try {
    raw = await getTrainingEdit(undefined, await getRequestContext());
  } catch (error) {
    loadError = error;
  }

  if (loadError) {
    const message =
      loadError instanceof HydroError ? loadError.message : '创建页加载失败，请稍后重试。';
    return <LoadErrorCard title="创建训练" message={message} backHref="/training" backLabel="返回训练列表" />;
  }

  if (isHydroRedirect(raw)) redirect(raw.url);
  const data = raw as TrainingEditResponse;

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="mb-6 text-2xl font-bold tracking-tight">创建训练</h1>
      <TrainingEditForm mode="create" dag={data.dag} />
    </div>
  );
}
