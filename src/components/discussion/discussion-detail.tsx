'use client';

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { Reveal } from '@/components/ui/reveal';
import type { DiscussionReplyDoc, HydroUser } from '@/lib/hydro';
import { oidTime } from '@/lib/hydro';
import { DiscussionReactions } from '@/components/discussion/discussion-actions';
import {
  DiscussionDeleteButton,
  DiscussionEditReplyForm,
  DiscussionTailReplyForm,
} from '@/components/discussion/discussion-reply-forms';

function UserLink({ user, uid }: { user?: HydroUser; uid: number }) {
  if (!user) return <span>用户 {uid}</span>;
  return (
    <Link href={`/user/${user._id}`} className="hover:underline">
      {user.uname}
    </Link>
  );
}

/**
 * 一条楼层 + 楼中楼（`components/comments_discussion.html` 的 discussion 视图 1:1）。
 *
 * 操作显隐按原版规则逐条判断（`comments_discussion.html` 的 `render` 参数）：
 * - 回复楼层/楼中楼：`PERM_REPLY_DISCUSSION`（`canReply`）；
 * - 编辑：本人 + `PERM_EDIT_DISCUSSION_REPLY_SELF`（`canEditReplySelf`）；
 * - 删楼层：本人 + `PERM_DELETE_DISCUSSION_REPLY_SELF`，或帖主 +
 *   `PERM_DELETE_DISCUSSION_REPLY_SELF_DISCUSSION`（`isDiscussionOwner` 时），
 *   或管理员的 `PERM_DELETE_DISCUSSION_REPLY`（`canDeleteReply`）；
 * - 删楼中楼：本人 + `PERM_DELETE_DISCUSSION_REPLY_SELF`，或管理员的 `PERM_DELETE_DISCUSSION_REPLY`
 *   （没有“帖主删”这一档）。
 * - 点赞：`PERM_ADD_REACTION`（`canReact`，与回帖权限独立）。
 * 引用：原版楼中楼回复框点“回复”时直接在该楼层下展开新回复框（不带引用文本），此处同款。
 *
 * 内容渲染：`Markdown` 是服务端组件（含 Node-only 的 markdown-it-imsize），不能被
 * 本客户端组件引入；楼层/楼中楼的正文由服务端页渲染成 `ReactNode` 后经 `contentNode` /
 * `tailContentNodes` 传入（Server → Client 的 props 透传）。
 */
export function DiscussionReplyItem({
  did,
  drdoc,
  udict,
  reactions,
  locked,
  uid,
  isDiscussionOwner,
  canReply,
  canReact,
  canEditReplySelf,
  canDeleteReplySelf,
  canDeleteReply,
  canDeleteReplySelfDiscussion,
  contentNode,
  tailContentNodes,
}: {
  did: string;
  drdoc: DiscussionReplyDoc;
  udict: Record<string, HydroUser>;
  /** `drid hex -> 我对该楼层的 reaction`。 */
  reactions: Record<string, Record<string, number>>;
  locked?: boolean;
  /** 当前登录用户 uid，未登录为 null。 */
  uid: number | null;
  /** 当前用户是否为帖主。 */
  isDiscussionOwner: boolean;
  canReply: boolean;
  canReact: boolean;
  canEditReplySelf: boolean;
  canDeleteReplySelf: boolean;
  canDeleteReply: boolean;
  canDeleteReplySelfDiscussion: boolean;
  /** 楼层正文（服务端渲染的 `<Markdown>`）。 */
  contentNode: ReactNode;
  /** `drrid -> 楼中楼正文`（服务端渲染的 `<Markdown>`）。 */
  tailContentNodes: Record<string, ReactNode>;
}) {
  const [showTailForm, setShowTailForm] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editingTail, setEditingTail] = useState<string | null>(null);
  const [showTailReplyForm, setShowTailReplyForm] = useState(false);

  const owner = udict[String(drdoc.owner)];
  const tails = drdoc.reply ?? [];
  const isOwnReply = uid !== null && uid === drdoc.owner;
  const canEdit = isOwnReply && canEditReplySelf;
  const canDelete =
    (isOwnReply && canDeleteReplySelf) ||
    canDeleteReply ||
    (isDiscussionOwner && canDeleteReplySelfDiscussion);

  return (
    <li className="border-t py-4 first:border-t-0 first:pt-0">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
        <UserLink user={owner} uid={drdoc.owner} />
        <span>@ {oidTime(drdoc._id)}</span>
        {drdoc.edited ? <span>（已编辑）</span> : null}
        <span className="ml-auto flex gap-3">
          {canReply && !locked ? (
            <button type="button" className="hover:underline" aria-expanded={showTailForm} onClick={() => setShowTailForm((v) => !v)}>
              回复
            </button>
          ) : null}
          {canEdit ? (
            <button type="button" className="hover:underline" onClick={() => setEditing((v) => !v)}>
              编辑
            </button>
          ) : null}
          {canDelete ? <DiscussionDeleteButton did={did} drid={drdoc._id} /> : null}
        </span>
      </div>

      {editing ? (
        <div className="mt-3">
          <DiscussionEditReplyForm did={did} drid={drdoc._id} initialContent={drdoc.content} onDone={() => setEditing(false)} />
        </div>
      ) : (
        <div className="mt-2 text-sm">{contentNode}</div>
      )}

      <div className="mt-3">
        <DiscussionReactions
          did={did}
          nodeType="drid"
          targetId={drdoc._id}
          counts={drdoc.react ?? {}}
          mine={reactions[drdoc._id] ?? {}}
          canReact={canReact}
        />
      </div>

      {tails.length > 0 ? (
        <ul className="mt-4 space-y-3 border-l-2 pl-4">
          {tails.map((tail) => {
            const tailOwner = udict[String(tail.owner)];
            const isOwnTail = uid !== null && uid === tail.owner;
            const canEditTail = isOwnTail && canEditReplySelf;
            const canDeleteTail = (isOwnTail && canDeleteReplySelf) || canDeleteReply;
            return (
              <li key={tail._id}>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
                  <UserLink user={tailOwner} uid={tail.owner} />
                  <span>@ {oidTime(tail._id)}</span>
                  {tail.edited ? <span>（已编辑）</span> : null}
                  <span className="ml-auto flex gap-3">
                    {canReply && !locked ? (
                      <button type="button" className="hover:underline" aria-expanded={showTailReplyForm} onClick={() => setShowTailReplyForm((v) => !v)}>
                        回复
                      </button>
                    ) : null}
                    {canEditTail ? (
                      <button
                        type="button"
                        className="hover:underline"
                        onClick={() => setEditingTail((v) => (v === tail._id ? null : tail._id))}
                      >
                        编辑
                      </button>
                    ) : null}
                    {canDeleteTail ? <DiscussionDeleteButton did={did} drid={drdoc._id} drrid={tail._id} /> : null}
                  </span>
                </div>
                {editingTail === tail._id ? (
                  <div className="mt-2">
                    <DiscussionTailReplyForm
                      did={did}
                      drid={drdoc._id}
                      drrid={tail._id}
                      initialContent={tail.content}
                      onDone={() => setEditingTail(null)}
                      autoFocus
                    />
                  </div>
                ) : (
                  <div className="mt-1 text-sm">{tailContentNodes[tail._id]}</div>
                )}
              </li>
            );
          })}
        </ul>
      ) : null}

      <Reveal open={showTailReplyForm && canReply && !locked}>
        <div className="mt-3 border-l-2 pl-4">
          <DiscussionTailReplyForm did={did} drid={drdoc._id} onDone={() => setShowTailReplyForm(false)} autoFocus />
        </div>
      </Reveal>
      <Reveal open={showTailForm && canReply && !locked}>
        <div className="mt-3">
          <DiscussionTailReplyForm did={did} drid={drdoc._id} onDone={() => setShowTailForm(false)} autoFocus />
        </div>
      </Reveal>
    </li>
  );
}
