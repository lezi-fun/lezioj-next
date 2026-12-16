import { pageSegment } from '@/lib/navigation';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { getRequestContext, getSession } from '@/lib/auth';
import {
  HydroError,
  PERM_CREATE_DISCUSSION,
  getDiscussionNode,
  hasDomainPerm,
  isHydroRedirect,
  type DiscussionNodeResponse,
} from '@/lib/hydro';
import { LoadErrorCard } from '@/components/load-error';
import { PermissionDenied } from '@/components/manage/permission-denied';
import { DiscussionList, DiscussionNodesWidget } from '@/components/discussion/discussion-list';

// 带 sid 取数的动态页：Cache Components 下用 instant=false 允许阻塞式动态渲染。
export const instant = false;

const TYPE_LABEL: Record<string, string> = {
  problem: '题目',
  contest: '比赛',
  homework: '作业',
  node: '节点',
  training: '训练',
};

export default async function DiscussionNodePage({
  params,
  searchParams,
}: {
  params: Promise<{ type: string; name: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  const { type, name: segment } = await params;
  const name = pageSegment(segment);
  const sp = await searchParams;
  const page = Math.max(1, Number.parseInt(sp.page ?? '1', 10) || 1);

  const session = await getSession();
  let raw: unknown = null;
  let loadError: unknown = null;
  try {
    raw = await getDiscussionNode(type, name, { page }, await getRequestContext());
  } catch (error) {
    loadError = error;
  }

  if (loadError) {
    if (loadError instanceof HydroError && loadError.status === 404) notFound();
    if (loadError instanceof HydroError && (loadError.status === 401 || loadError.status === 403)) {
      return (
        <PermissionDenied
          title="讨论节点"
          hydroPage="discussion_node（/discuss/:type/:name）"
          requirement="PERM_VIEW_DISCUSSION（bit 27）"
          note="节点不存在、不可见或当前账号无权查看时 Hydro 原版同样拒绝访问。"
          backHref="/discussion"
          backLabel="返回讨论区"
        />
      );
    }
    const message = loadError instanceof HydroError ? loadError.message : '讨论节点加载失败，请稍后重试。';
    return <LoadErrorCard title="讨论节点" message={message} backHref="/discussion" backLabel="返回讨论区" />;
  }

  if (isHydroRedirect(raw)) redirect(raw.url);
  const data = raw as DiscussionNodeResponse;
  const vnode = data.vnode;
  if (!vnode) {
    return <LoadErrorCard title="讨论节点" message="Hydro 未返回节点数据，请稍后重试。" backHref="/discussion" backLabel="返回讨论区" />;
  }

  const canCreate = session !== null && hasDomainPerm(session, PERM_CREATE_DISCUSSION);
  const nodeTitle = vnode.title ? String(vnode.title) : name;
  const source = type === 'contest' && vnode.rule === 'homework' ? 'homework' : type;
  const parent = { problem: '/p', contest: '/contest', homework: '/homework', training: '/training' }[source];
  const basePath = `/discussion/node/${type}/${encodeURIComponent(name)}`;

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <div className="mb-6">
        <div className="mb-3 flex flex-wrap gap-4 text-sm text-primary">
          <Link href="/discussion" className="hover:underline">全部讨论</Link>
          {parent && <Link href={`${parent}/${encodeURIComponent(name)}`} className="hover:underline">返回{TYPE_LABEL[source]}</Link>}
        </div>
        <h1 className="text-2xl font-bold tracking-tight">
          {TYPE_LABEL[source] ?? '节点'}：{nodeTitle}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {type === 'problem' ? `题目 ${name} 下的讨论。` : null}
          {source === 'contest' ? '比赛下的讨论。' : null}
          {source === 'homework' ? '作业下的讨论。' : null}
          {type === 'training' ? '训练下的讨论。' : null}
          {type === 'node' ? '节点下的讨论。' : null}
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div>
          <DiscussionList data={data} basePath={basePath} />
        </div>
        <div className="space-y-6">
          <DiscussionNodesWidget
            vnodes={data.vnodes ?? []}
            currentNode={vnode}
            canCreate={canCreate}
            createHref={`${basePath}/create`}
          />
        </div>
      </div>
    </div>
  );
}
