import { redirect } from 'next/navigation';
import { getRequestContext, getSession } from '@/lib/auth';
import {
  HydroError,
  PERM_CREATE_HOMEWORK,
  getHomeworkEdit,
  hasDomainPerm,
  isHydroRedirect,
  type HomeworkEditResponse,
} from '@/lib/hydro';
import { LoadErrorCard } from '@/components/load-error';
import { PermissionDenied } from '@/components/manage/permission-denied';
import { HomeworkEditForm } from '@/components/homework/homework-edit-form';

// 带 sid 取数的动态页：Cache Components 下用 instant=false 允许阻塞式动态渲染。
export const instant = false;

export default async function HomeworkCreatePage() {
  const session = await getSession();
  if (!session) redirect('/login?redirect=%2Fhomework%2Fcreate');
  if (!hasDomainPerm(session, PERM_CREATE_HOMEWORK)) {
    return (
      <PermissionDenied
        title="创建作业"
        hydroPage="homework_edit（/homework/create）"
        requirement="PERM_CREATE_HOMEWORK（bit 55）"
        backHref="/homework"
        backLabel="返回作业列表"
      />
    );
  }

  let raw: unknown = null;
  let loadError: unknown = null;
  try {
    raw = await getHomeworkEdit(undefined, await getRequestContext());
  } catch (error) {
    loadError = error;
  }

  if (loadError) {
    const message =
      loadError instanceof HydroError ? loadError.message : '创建页加载失败，请稍后重试。';
    return <LoadErrorCard title="创建作业" message={message} backHref="/homework" backLabel="返回作业列表" />;
  }

  if (isHydroRedirect(raw)) redirect(raw.url);
  const data = raw as HomeworkEditResponse;

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="mb-6 text-2xl font-bold tracking-tight">创建作业</h1>
      <HomeworkEditForm
        mode="create"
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
