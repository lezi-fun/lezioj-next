import { notFound, redirect } from 'next/navigation';
import { getRequestContext, getSession } from '@/lib/auth';
import {
  HydroError,
  getHomeworkEdit,
  isHydroRedirect,
  type HomeworkEditResponse,
} from '@/lib/hydro';
import { LoadErrorCard } from '@/components/load-error';
import { PermissionDenied } from '@/components/manage/permission-denied';
import { HomeworkEditForm } from '@/components/homework/homework-edit-form';

// 带 sid 取数的动态页：Cache Components 下用 instant=false 允许阻塞式动态渲染。
export const instant = false;

export default async function HomeworkEditPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: tid } = await params;
  const session = await getSession();
  if (!session) redirect(`/login?redirect=${encodeURIComponent(`/homework/${tid}/edit`)}`);

  let raw: unknown = null;
  let loadError: unknown = null;
  try {
    raw = await getHomeworkEdit(tid, await getRequestContext());
  } catch (error) {
    loadError = error;
  }

  if (loadError) {
    if (loadError instanceof HydroError && loadError.status === 404) notFound();
    if (loadError instanceof HydroError && (loadError.status === 401 || loadError.status === 403)) {
      return (
        <PermissionDenied
          title="编辑作业"
          hydroPage="homework_edit（/homework/:tid/edit）"
          requirement="PERM_EDIT_HOMEWORK（bit 57），自有作业为 PERM_EDIT_HOMEWORK_SELF（bit 58）"
          backHref={`/homework/${tid}`}
          backLabel="返回作业详情"
        />
      );
    }
    const message =
      loadError instanceof HydroError ? loadError.message : '编辑页加载失败，请稍后重试。';
    return (
      <LoadErrorCard title="编辑作业" message={message} backHref={`/homework/${tid}`} backLabel="返回作业详情" />
    );
  }

  if (isHydroRedirect(raw)) redirect(raw.url);
  const data = raw as HomeworkEditResponse;
  const tdoc = data.tdoc;
  if (!tdoc) {
    return (
      <LoadErrorCard
        title="编辑作业"
        message="Hydro 未返回作业数据，请稍后重试。"
        backHref={`/homework/${tid}`}
        backLabel="返回作业详情"
      />
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="mb-6 text-2xl font-bold tracking-tight">编辑作业：{tdoc.title}</h1>
      <HomeworkEditForm
        mode="edit"
        tid={tdoc.docId}
        tdoc={tdoc}
        dateBeginText={data.dateBeginText}
        timeBeginText={data.timeBeginText}
        datePenaltyText={data.datePenaltyText}
        timePenaltyText={data.timePenaltyText}
        extensionDays={data.extensionDays}
        penaltyRules={data.penaltyRules}
        pids={data.pids}
      />
    </div>
  );
}
