import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { getRequestContext, getSession } from '@/lib/auth';
import {
  HydroError,
  PERM_ADD_REACTION,
  PERM_DELETE_DISCUSSION_REPLY,
  PERM_DELETE_DISCUSSION_REPLY_SELF,
  PERM_DELETE_DISCUSSION_REPLY_SELF_DISCUSSION,
  PERM_EDIT_DISCUSSION,
  PERM_EDIT_DISCUSSION_REPLY_SELF,
  PERM_EDIT_DISCUSSION_SELF,
  PERM_LOCK_DISCUSSION,
  PERM_REPLY_DISCUSSION,
  discussionTypeName,
  getDiscussionDetail,
  hasDomainPerm,
  hasPriv,
  isHydroRedirect,
  oidTime,
  PRIV_USER_PROFILE,
  type DiscussionDetailResponse,
} from '@/lib/hydro';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Markdown } from '@/components/markdown';
import { Pagination } from '@/components/pagination';
import { LoadErrorCard } from '@/components/load-error';
import { PermissionDenied } from '@/components/manage/permission-denied';
import { DiscussionReactions, DiscussionStarLockButtons } from '@/components/discussion/discussion-actions';
import { DiscussionReplyForm } from '@/components/discussion/discussion-reply-forms';
import { DiscussionReplyItem } from '@/components/discussion/discussion-detail';
import { discussionNodeHref, discussionNodeTitle } from '@/components/discussion/discussion-list';

// 带 sid 取数的动态页：Cache Components 下用 instant=false 允许阻塞式动态渲染。
export const instant = false;

export default async function DiscussionDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  const { id: did } = await params;
  const sp = await searchParams;
  const page = Math.max(1, Number.parseInt(sp.page ?? '1', 10) || 1);

  const session = await getSession();
  let raw: unknown = null;
  let loadError: unknown = null;
  try {
    raw = await getDiscussionDetail(did, { page }, await getRequestContext());
  } catch (error) {
    loadError = error;
  }

  if (loadError) {
    if (loadError instanceof HydroError && loadError.status === 404) notFound();
    if (loadError instanceof HydroError && (loadError.status === 401 || loadError.status === 403)) {
      return (
        <PermissionDenied
          title="讨论详情"
          hydroPage="discussion_detail（/discuss/:did）"
          requirement="PERM_VIEW_DISCUSSION（bit 27）"
          note="帖子不存在、节点不可见或当前账号无权查看时 Hydro 原版同样拒绝访问。"
          backHref="/discussion"
          backLabel="返回讨论区"
        />
      );
    }
    const message = loadError instanceof HydroError ? loadError.message : '讨论加载失败，请稍后重试。';
    return <LoadErrorCard title="讨论详情" message={message} backHref="/discussion" backLabel="返回讨论区" />;
  }

  if (isHydroRedirect(raw)) redirect(raw.url);
  const data = raw as DiscussionDetailResponse;
  const ddoc = data.ddoc;
  if (!ddoc) {
    return <LoadErrorCard title="讨论详情" message="Hydro 未返回讨论数据，请稍后重试。" backHref="/discussion" backLabel="返回讨论区" />;
  }

  const udict = data.udict ?? {};
  const vnode = data.vnode;
  const drdocs = data.drdocs ?? [];
  const reactions = data.reactions ?? {};
  const dsdoc = data.dsdoc ?? null;
  const uid = session?._id ?? null;
  const isOwner = uid !== null && uid === ddoc.owner;
  const canEdit = hasDomainPerm(session, PERM_EDIT_DISCUSSION) || (isOwner && hasDomainPerm(session, PERM_EDIT_DISCUSSION_SELF));
  const canReply = hasDomainPerm(session, PERM_REPLY_DISCUSSION);
  const canReact = hasDomainPerm(session, PERM_ADD_REACTION);
  const canStar = session !== null && hasPriv(session, PRIV_USER_PROFILE);
  const canLock = isOwner || hasDomainPerm(session, PERM_LOCK_DISCUSSION);
  const ownerUdoc = udict[String(ddoc.owner)];
  const nodeTitle = discussionNodeTitle(vnode, ddoc);

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
        <div className="space-y-6">
          <Card>
            <CardContent className="space-y-4 pt-6">
              <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
                <li>
                  <Link href={discussionNodeHref(ddoc)} className="hover:underline">
                    {discussionTypeName(ddoc.parentType) === 'problem'
                      ? '题目'
                      : discussionTypeName(ddoc.parentType) === 'contest'
                        ? '比赛'
                        : discussionTypeName(ddoc.parentType) === 'training'
                          ? '训练'
                          : '节点'}
                    ：{nodeTitle}
                  </Link>
                </li>
                <li>
                  {ownerUdoc ? (
                    <Link href={`/user/${ownerUdoc._id}`} className="hover:underline">
                      {ownerUdoc.uname}
                    </Link>
                  ) : (
                    `用户 ${ddoc.owner}`
                  )}
                  {` @ ${oidTime(ddoc._id)}`}
                </li>
              </ul>
              <h1 className="text-2xl font-bold tracking-tight">
                {ddoc.pin ? <span className="mr-1 text-amber-600 dark:text-amber-400">[置顶]</span> : null}
                {ddoc.highlight ? <span className="mr-1 text-red-600 dark:text-red-400">[高亮]</span> : null}
                {ddoc.title}
              </h1>
              <div className="text-sm">
                <Markdown content={ddoc.content} />
              </div>
            </CardContent>
            <CardContent className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t pt-4 text-sm text-muted-foreground">
              {canEdit ? (
                <Button asChild variant="outline" size="sm">
                  <Link href={`/discussion/${ddoc._id}/edit`}>编辑</Link>
                </Button>
              ) : null}
              {ddoc.edited ? <span>已编辑</span> : null}
              <span>{ddoc.views ?? 0} 次浏览</span>
              {ddoc.lock ? <span className="text-amber-600 dark:text-amber-400">已锁定（无法再回复）</span> : null}
              <DiscussionStarLockButtons did={ddoc._id} starred={Boolean(dsdoc?.star)} locked={ddoc.lock} canStar={canStar} canLock={canLock} />
              <Link href="/wiki" className="hover:underline">
                举报
              </Link>
              <div className="w-full">
                <DiscussionReactions
                  did={ddoc._id}
                  nodeType="did"
                  targetId={ddoc._id}
                  counts={ddoc.react ?? {}}
                  mine={reactions[ddoc._id] ?? {}}
                  canReact={canReact}
                />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{data.drcount ?? drdocs.length} 条评论</CardTitle>
            </CardHeader>
            <CardContent>
              {canReply ? (
                <div className="mb-6">
                  <DiscussionReplyForm did={ddoc._id} locked={ddoc.lock} />
                </div>
              ) : session === null ? (
                <p className="mb-6 text-sm text-muted-foreground">
                  <Link href={`/login?redirect=${encodeURIComponent(`/discussion/${ddoc._id}`)}`} className="text-primary hover:underline">
                    登录后回复
                  </Link>
                </p>
              ) : (
                <p className="mb-6 text-sm text-muted-foreground">当前账号没有回帖权限（须 PERM_REPLY_DISCUSSION）。</p>
              )}
              {drdocs.length === 0 ? (
                <p className="py-4 text-center text-sm text-muted-foreground">暂无评论。</p>
              ) : (
                <ul>
                  {drdocs.map((drdoc) => (
                    <DiscussionReplyItem
                      key={drdoc._id}
                      did={ddoc._id}
                      drdoc={drdoc}
                      udict={udict}
                      reactions={reactions}
                      locked={ddoc.lock}
                      uid={uid}
                      isDiscussionOwner={isOwner}
                      canReply={canReply}
                      canReact={canReact}
                      canEditReplySelf={hasDomainPerm(session, PERM_EDIT_DISCUSSION_REPLY_SELF)}
                      canDeleteReplySelf={hasDomainPerm(session, PERM_DELETE_DISCUSSION_REPLY_SELF)}
                      canDeleteReply={hasDomainPerm(session, PERM_DELETE_DISCUSSION_REPLY)}
                      canDeleteReplySelfDiscussion={hasDomainPerm(session, PERM_DELETE_DISCUSSION_REPLY_SELF_DISCUSSION)}
                      contentNode={<Markdown content={drdoc.content} />}
                      tailContentNodes={Object.fromEntries(
                        (drdoc.reply ?? []).map((tail) => [tail._id, <Markdown key={tail._id} content={tail.content} />]),
                      )}
                    />
                  ))}
                </ul>
              )}
              <Pagination page={data.page ?? page} totalPages={data.pcount ?? 1} basePath={`/discussion/${ddoc._id}`} className="mt-6" />
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>楼主</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <p>
                {ownerUdoc ? (
                  <Link href={`/user/${ownerUdoc._id}`} className="font-medium hover:underline">
                    {ownerUdoc.uname}
                  </Link>
                ) : (
                  `用户 ${ddoc.owner}`
                )}
              </p>
              <ul className="flex gap-4 text-muted-foreground">
                <li>通过 {ownerUdoc?.nAccept ?? 0} 题</li>
                <li>获赞 {ownerUdoc?.nLiked ?? 0} 次</li>
              </ul>
              {ownerUdoc?.bio ? <p className="text-muted-foreground">{ownerUdoc.bio}</p> : null}
            </CardContent>
          </Card>
          <Button asChild variant="outline" className="w-full">
            <Link href={discussionNodeHref(ddoc)}>返回{nodeTitle}节点</Link>
          </Button>
          <Button asChild variant="outline" className="w-full">
            <Link href="/discussion">返回讨论区</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
