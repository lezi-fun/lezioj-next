import { notFound, redirect } from 'next/navigation';
import { getRequestContext, getSession } from '@/lib/auth';
import {
  HydroError,
  PERM_DELETE_DISCUSSION,
  PERM_DELETE_DISCUSSION_SELF,
  PERM_EDIT_DISCUSSION,
  PERM_EDIT_DISCUSSION_SELF,
  PERM_HIGHLIGHT_DISCUSSION,
  PERM_PIN_DISCUSSION,
  getDiscussionEdit,
  hasDomainPerm,
  isHydroRedirect,
  type DiscussionEditResponse,
} from '@/lib/hydro';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { LoadErrorCard } from '@/components/load-error';
import { PermissionDenied } from '@/components/manage/permission-denied';
import { DiscussionEditForm } from '@/components/discussion/discussion-forms';

// 带 sid 取数的动态页：Cache Components 下用 instant=false 允许阻塞式动态渲染。
export const instant = false;

export default async function DiscussionEditPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: did } = await params;
  const session = await getSession();

  let raw: unknown = null;
  let loadError: unknown = null;
  try {
    raw = await getDiscussionEdit(did, await getRequestContext());
  } catch (error) {
    loadError = error;
  }

  if (loadError) {
    if (loadError instanceof HydroError && loadError.status === 404) notFound();
    if (loadError instanceof HydroError && (loadError.status === 401 || loadError.status === 403)) {
      return (
        <PermissionDenied
          title="编辑讨论"
          hydroPage="discussion_edit（/discuss/:did/edit）"
          requirement="PERM_EDIT_DISCUSSION（bit 30）或本人 + PERM_EDIT_DISCUSSION_SELF（bit 31）"
          backHref={`/discussion/${did}`}
          backLabel="返回讨论"
        />
      );
    }
    const message = loadError instanceof HydroError ? loadError.message : '编辑页加载失败，请稍后重试。';
    return <LoadErrorCard title="编辑讨论" message={message} backHref={`/discussion/${did}`} backLabel="返回讨论" />;
  }

  if (isHydroRedirect(raw)) redirect(raw.url);
  const data = raw as DiscussionEditResponse;
  const ddoc = data.ddoc;
  if (!ddoc) {
    return <LoadErrorCard title="编辑讨论" message="Hydro 未返回讨论数据，请稍后重试。" backHref={`/discussion/${did}`} backLabel="返回讨论" />;
  }

  // 原版 `postUpdate` 的权限：非本人须 PERM_EDIT_DISCUSSION，本人须 PERM_EDIT_DISCUSSION_SELF。
  const isOwner = session !== null && session._id === ddoc.owner;
  const canEdit =
    hasDomainPerm(session, PERM_EDIT_DISCUSSION) ||
    (isOwner && hasDomainPerm(session, PERM_EDIT_DISCUSSION_SELF));
  if (!canEdit) {
    return (
      <PermissionDenied
        title="编辑讨论"
        hydroPage="discussion_edit（/discuss/:did/edit）"
        requirement="PERM_EDIT_DISCUSSION（bit 30）或本人 + PERM_EDIT_DISCUSSION_SELF（bit 31）"
        backHref={`/discussion/${did}`}
        backLabel="返回讨论"
      />
    );
  }

  // 删除按钮显隐（原版 `discussion_edit.html`）：本人或有 PERM_DELETE_DISCUSSION。
  // 删除走 `DiscussionEditForm` 里的确认框 + `operation=delete` 实交（见 D1）。
  const canDelete =
    isOwner || hasDomainPerm(session, PERM_DELETE_DISCUSSION) || (isOwner && hasDomainPerm(session, PERM_DELETE_DISCUSSION_SELF));

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <Card>
        <CardHeader>
          <CardTitle>编辑讨论</CardTitle>
        </CardHeader>
        <CardContent>
          <DiscussionEditForm
            did={ddoc._id}
            initialTitle={ddoc.title}
            initialContent={ddoc.content}
            initialHighlight={Boolean(ddoc.highlight)}
            initialPin={Boolean(ddoc.pin)}
            canHighlight={hasDomainPerm(session, PERM_HIGHLIGHT_DISCUSSION)}
            canPin={hasDomainPerm(session, PERM_PIN_DISCUSSION)}
            canDelete={canDelete}
          />
        </CardContent>
      </Card>
    </div>
  );
}
