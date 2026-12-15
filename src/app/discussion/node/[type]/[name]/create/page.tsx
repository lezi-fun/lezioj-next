import { notFound, redirect } from 'next/navigation';
import { getRequestContext, getSession } from '@/lib/auth';
import {
  HydroError,
  PERM_CREATE_DISCUSSION,
  PERM_HIGHLIGHT_DISCUSSION,
  PERM_PIN_DISCUSSION,
  getDiscussionCreate,
  hasDomainPerm,
  isHydroRedirect,
  type DiscussionCreateResponse,
} from '@/lib/hydro';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { LoadErrorCard } from '@/components/load-error';
import { PermissionDenied } from '@/components/manage/permission-denied';
import { DiscussionCreateForm } from '@/components/discussion/discussion-forms';

// 带 sid 取数的动态页：Cache Components 下用 instant=false 允许阻塞式动态渲染。
export const instant = false;

const TYPE_LABEL: Record<string, string> = {
  problem: '题目',
  contest: '比赛',
  node: '节点',
  training: '训练',
};

export default async function DiscussionCreatePage({
  params,
}: {
  params: Promise<{ type: string; name: string }>;
}) {
  const { type, name } = await params;
  const decodedName = decodeURIComponent(name);
  const session = await getSession();

  // 原版路由要求 PRIV_USER_PROFILE + PERM_CREATE_DISCUSSION；未登录先跳登录页。
  if (session === null) {
    redirect(`/login?redirect=${encodeURIComponent(`/discussion/node/${type}/${encodeURIComponent(decodedName)}/create`)}`);
  }
  if (!hasDomainPerm(session, PERM_CREATE_DISCUSSION)) {
    return (
      <PermissionDenied
        title="新建讨论"
        hydroPage="discussion_create（/discuss/:type/:name/create）"
        requirement="PERM_CREATE_DISCUSSION（bit 28）"
        note="Hydro 原版同样要求该权限才能发帖。"
        backHref={`/discussion/node/${type}/${encodeURIComponent(decodedName)}`}
        backLabel="返回节点"
      />
    );
  }

  let raw: unknown = null;
  let loadError: unknown = null;
  try {
    raw = await getDiscussionCreate(type, decodedName, await getRequestContext());
  } catch (error) {
    loadError = error;
  }

  if (loadError) {
    if (loadError instanceof HydroError && loadError.status === 404) notFound();
    if (loadError instanceof HydroError && (loadError.status === 401 || loadError.status === 403)) {
      return (
        <PermissionDenied
          title="新建讨论"
          hydroPage="discussion_create（/discuss/:type/:name/create）"
          requirement="PERM_CREATE_DISCUSSION（bit 28）"
          backHref={`/discussion/node/${type}/${encodeURIComponent(decodedName)}`}
          backLabel="返回节点"
        />
      );
    }
    const message = loadError instanceof HydroError ? loadError.message : '新建讨论页加载失败，请稍后重试。';
    return (
      <LoadErrorCard
        title="新建讨论"
        message={message}
        backHref={`/discussion/node/${type}/${encodeURIComponent(decodedName)}`}
        backLabel="返回节点"
      />
    );
  }

  if (isHydroRedirect(raw)) redirect(raw.url);
  const data = raw as DiscussionCreateResponse;
  const vnode = data.vnode;
  if (!vnode) {
    return (
      <LoadErrorCard
        title="新建讨论"
        message="Hydro 未返回节点数据，请稍后重试。"
        backHref={`/discussion/node/${type}/${encodeURIComponent(decodedName)}`}
        backLabel="返回节点"
      />
    );
  }

  const nodeTitle = vnode.title ? String(vnode.title) : decodedName;
  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <Card>
        <CardHeader>
          <CardTitle>
            在「{TYPE_LABEL[type] ?? '节点'}：{nodeTitle}」新建讨论
          </CardTitle>
        </CardHeader>
        <CardContent>
          <DiscussionCreateForm
            type={type}
            name={decodedName}
            nodeTitle={nodeTitle}
            canHighlight={hasDomainPerm(session, PERM_HIGHLIGHT_DISCUSSION)}
            canPin={hasDomainPerm(session, PERM_PIN_DISCUSSION)}
          />
        </CardContent>
      </Card>
    </div>
  );
}
