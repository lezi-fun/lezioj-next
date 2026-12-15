import { redirect } from 'next/navigation';
import { getRequestContext, getSession } from '@/lib/auth';
import {
  HydroError,
  PERM_CREATE_CONTEST,
  getContestEdit,
  hasDomainPerm,
  isHydroRedirect,
  type ContestEditResponse,
} from '@/lib/hydro';
import { LoadErrorCard } from '@/components/load-error';
import { PermissionDenied } from '@/components/manage/permission-denied';
import { ContestEditForm } from '@/components/contest/contest-edit-form';

// 带 sid 取数的动态页：Cache Components 下用 instant=false 允许阻塞式动态渲染。
export const instant = false;

export default async function ContestCreatePage() {
  const session = await getSession();
  if (!session) redirect('/login?redirect=%2Fcontest%2Fcreate');
  if (!hasDomainPerm(session, PERM_CREATE_CONTEST)) {
    return (
      <PermissionDenied
        title="创建比赛"
        hydroPage="contest_edit（/contest/create）"
        requirement="PERM_CREATE_CONTEST（bit 44）"
        backHref="/contest"
        backLabel="返回比赛列表"
      />
    );
  }

  let raw: unknown = null;
  let loadError: unknown = null;
  try {
    raw = await getContestEdit(undefined, await getRequestContext());
  } catch (error) {
    loadError = error;
  }

  if (loadError) {
    const message =
      loadError instanceof HydroError ? loadError.message : '创建页加载失败，请稍后重试。';
    return <LoadErrorCard title="创建比赛" message={message} backHref="/contest" backLabel="返回比赛列表" />;
  }

  if (isHydroRedirect(raw)) redirect(raw.url);
  const data = raw as ContestEditResponse;

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="mb-6 text-2xl font-bold tracking-tight">创建比赛</h1>
      <ContestEditForm
        mode="create"
        rules={data.rules ?? {}}
        duration={data.duration}
        pids={data.pids}
        beginAt={data.beginAt}
      />
    </div>
  );
}
