import Link from 'next/link';
import type { DiscussionDoc, DiscussionListResponse, DiscussionVNode, HydroUser } from '@/lib/hydro';
import { DISCUSSION_TYPE_DISPLAY } from '@/lib/hydro';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Pagination } from '@/components/pagination';

/** 节点标题：vnode 无标题时按父类型给默认名（原版 `vndict[...].title|default('(missing)')`）。 */
export function discussionNodeTitle(vnode: DiscussionVNode | undefined, ddoc: DiscussionDoc): string {
  if (vnode?.title) return String(vnode.title);
  if (ddoc.parentType === 10) return `题目 ${ddoc.parentId}`;
  if (ddoc.parentType === 30) return `比赛 ${ddoc.parentId}`;
  if (ddoc.parentType === 40) return `训练 ${ddoc.parentId}`;
  return '(missing)';
}

/** 帖子所属节点的链接（原版 `discussion_node` 路由）。 */
export function discussionNodeHref(ddoc: DiscussionDoc): string {
  const type = DISCUSSION_TYPE_DISPLAY[ddoc.parentType] ?? 'node';
  return `/discussion/node/${type}/${encodeURIComponent(String(ddoc.parentId))}`;
}

function nodeLabel(parentType: number): string {
  if (parentType === 10) return '题目';
  if (parentType === 30) return '比赛';
  if (parentType === 40) return '训练';
  return '节点';
}

/**
 * 讨论列表（`partials/discussion_list.html` 1:1）：
 * 回复数方块 + 标题（置顶/高亮标记）+ 节点标签 + 浏览数 + 作者 + 更新时间 + 隐藏标记。
 * `q` 只做本页内标题子串筛选（Hydro 讨论列表没有服务端搜索参数，见 `hydro.ts`）。
 */
export function DiscussionList({
  data,
  basePath,
  query,
  q,
}: {
  data: DiscussionListResponse;
  /** 分页基础路径（主列表 `/discussion`，节点页 `/discussion/node/<type>/<name>`）。 */
  basePath: string;
  query?: Record<string, string>;
  /** 本页内标题筛选（已由调用方过滤 `ddocs`）。 */
  q?: string;
}) {
  const ddocs = data.ddocs ?? [];
  const udict: Record<string, HydroUser> = data.udict ?? {};
  const vndict = data.vndict ?? {};
  return (
    <Card>
      <CardContent className="p-0">
        {ddocs.length === 0 ? (
          <p className="px-6 py-8 text-center text-muted-foreground">
            {q ? `本页内没有标题含“${q}”的讨论。` : '暂无讨论。'}
          </p>
        ) : (
          <ol className="divide-y">
            {ddocs.map((ddoc) => {
              const owner = ddoc.owner !== undefined ? udict[String(ddoc.owner)] : undefined;
              const vnode = vndict[String(ddoc.parentType)]?.[String(ddoc.parentId)];
              return (
                <li key={ddoc._id} className="flex gap-4 px-6 py-4">
                  <div className="w-14 shrink-0 text-center">
                    <div className="text-2xl font-bold">{ddoc.nReply ?? 0}</div>
                    <div className="text-xs text-muted-foreground">评论</div>
                  </div>
                  <div className="min-w-0">
                    <h2 className="font-medium">
                      {ddoc.pin ? <span className="mr-1 text-amber-600 dark:text-amber-400">[置顶]</span> : null}
                      {ddoc.highlight ? <span className="mr-1 text-red-600 dark:text-red-400">[高亮]</span> : null}
                      <Link href={`/discussion/${ddoc._id}`} className="hover:underline">
                        {ddoc.title}
                      </Link>
                    </h2>
                    <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
                      <li>
                        <Link href={discussionNodeHref(ddoc)} className="hover:underline">
                          {nodeLabel(ddoc.parentType)}：{discussionNodeTitle(vnode, ddoc)}
                        </Link>
                      </li>
                      <li>{ddoc.views ?? 0} 次浏览</li>
                      <li>
                        {owner ? (
                          <Link href={`/user/${owner._id}`} className="hover:underline">
                            {owner.uname}
                          </Link>
                        ) : (
                          `用户 ${ddoc.owner}`
                        )}
                        {ddoc.updateAt ? ` @ ${new Date(ddoc.updateAt).toLocaleString('zh-CN')}` : ''}
                      </li>
                      {ddoc.hidden ? <li className="text-orange-600 dark:text-orange-400">（已隐藏）</li> : null}
                      {ddoc.lock ? <li>（已锁定）</li> : null}
                    </ul>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </CardContent>
      <Pagination page={data.page ?? 1} totalPages={data.dpcount ?? 1} basePath={basePath} query={query} className="mt-6 px-6 pb-6" />
    </Card>
  );
}

/**
 * 节点侧栏（`partials/discussion_nodes_widget.html` 1:1）：
 * 全部讨论节点按 `content`（分组）归类，节点名即 `docId`。
 * 当前节点为 `node` 类型时另附“新建讨论”入口（权限由调用方判断后传 `canCreate`）。
 */
export function DiscussionNodesWidget({
  vnodes,
  currentNode,
  canCreate,
  createHref,
}: {
  vnodes: DiscussionVNode[];
  /** 当前节点（节点页传 `vnode`，主列表不传）。 */
  currentNode?: DiscussionVNode | null;
  canCreate?: boolean;
  createHref?: string;
}) {
  const groups = new Map<string, DiscussionVNode[]>();
  for (const node of vnodes) {
    const category = typeof node.content === 'string' && node.content ? node.content : '未分类';
    const list = groups.get(category) ?? [];
    list.push(node);
    groups.set(category, list);
  }
  const currentTitle = currentNode?.title ? String(currentNode.title) : '新建讨论';
  return (
    <Card>
      <CardHeader>
        <CardTitle>{currentNode?.title ? currentTitle : '讨论节点'}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        {currentNode && currentNode._id ? (
          canCreate && createHref ? (
            <Link href={createHref} className="block rounded-md bg-primary px-3 py-2 text-center text-primary-foreground hover:opacity-90">
              新建讨论
            </Link>
          ) : (
            <p className="text-muted-foreground">当前账号无权在此节点发帖（须 PERM_CREATE_DISCUSSION）。</p>
          )
        ) : (
          <p className="text-muted-foreground">选择一个节点查看或新建讨论。</p>
        )}
        <div>
          <h2 className="mb-2 font-medium">讨论节点</h2>
          {groups.size === 0 ? (
            <p className="text-muted-foreground">暂无节点。</p>
          ) : (
            <ul className="space-y-3">
              {Array.from(groups.entries()).map(([category, nodes]) => (
                <li key={category}>
                  <h3 className="text-muted-foreground">{category}</h3>
                  <ol className="mt-1 flex flex-wrap gap-2">
                    {nodes.map((node) => {
                      const name = String(node.docId ?? node.id ?? '');
                      const active = currentNode && String(currentNode.docId ?? currentNode.id ?? '') === name;
                      return (
                        <li key={name}>
                          <Link
                            href={`/discussion/node/node/${encodeURIComponent(name)}`}
                            className={`rounded-full border px-2 py-0.5 hover:underline ${active ? 'border-primary text-primary' : ''}`}
                          >
                            {name}
                          </Link>
                        </li>
                      );
                    })}
                  </ol>
                </li>
              ))}
            </ul>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
