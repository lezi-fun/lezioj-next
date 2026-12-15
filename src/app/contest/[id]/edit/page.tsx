import { notFound, redirect } from 'next/navigation';
import { getRequestContext, getSession } from '@/lib/auth';
import {
  HydroError,
  getContestEdit,
  isHydroRedirect,
  type ContestEditResponse,
} from '@/lib/hydro';
import { LoadErrorCard } from '@/components/load-error';
import { PermissionDenied } from '@/components/manage/permission-denied';
import { ContestEditForm } from '@/components/contest/contest-edit-form';

// 带 sid 取数的动态页：Cache Components 下用 instant=false 允许阻塞式动态渲染。
export const instant = false;

export default async function ContestEditPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: tid } = await params;
  const session = await getSession();
  if (!session) redirect(`/login?redirect=${encodeURIComponent(`/contest/${tid}/edit`)}`);

  let raw: unknown = null;
  let loadError: unknown = null;
  try {
    raw = await getContestEdit(tid, await getRequestContext());
  } catch (error) {
    loadError = error;
  }

  if (loadError) {
    if (loadError instanceof HydroError && loadError.status === 404) notFound();
    if (loadError instanceof HydroError && (loadError.status === 401 || loadError.status === 403)) {
      return (
        <PermissionDenied
          title="编辑比赛"
          hydroPage="contest_edit（/contest/:tid/edit）"
          requirement="PERM_EDIT_CONTEST（bit 50），自有比赛为 PERM_EDIT_CONTEST_SELF（bit 51）"
          backHref={`/contest/${tid}`}
          backLabel="返回比赛详情"
        />
      );
    }
    const message =
      loadError instanceof HydroError ? loadError.message : '编辑页加载失败，请稍后重试。';
    return (
      <LoadErrorCard title="编辑比赛" message={message} backHref={`/contest/${tid}`} backLabel="返回比赛详情" />
    );
  }

  if (isHydroRedirect(raw)) redirect(raw.url);
  const data = raw as ContestEditResponse;
  const tdoc = data.tdoc;
  if (!tdoc) {
    return (
      <LoadErrorCard
        title="编辑比赛"
        message="Hydro 未返回比赛数据，请稍后重试。"
        backHref={`/contest/${tid}`}
        backLabel="返回比赛详情"
      />
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="mb-6 text-2xl font-bold tracking-tight">编辑比赛：{tdoc.title}</h1>
      <ContestEditForm
        mode="edit"
        tid={tdoc.docId}
        rules={data.rules ?? {}}
        tdoc={tdoc}
        duration={data.duration}
        pids={data.pids}
        beginAt={data.beginAt}
      />
    </div>
  );
}
