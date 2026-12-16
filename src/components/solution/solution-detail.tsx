'use client';

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { Reveal } from '@/components/ui/reveal';
import type { HydroUser, ProblemSolutionDoc } from '@/lib/hydro';
import { oidTime } from '@/lib/hydro';
import {
  SolutionCopyLink,
  SolutionDeleteButton,
  SolutionEditForm,
  SolutionReplyDeleteButton,
  SolutionReplyEditForm,
  SolutionReplyForm,
  SolutionVoteButtons,
} from '@/components/solution/solution-forms';

function UserLink({ user, uid }: { user?: HydroUser; uid: number }) {
  if (!user) return <span>用户 {uid}</span>;
  return (
    <Link href={`/user/${user._id}`} className="hover:underline">
      {user.uname}
    </Link>
  );
}

/**
 * 一篇题解 + 回复（`components/comments_solution.html` 的 solution 视图 1:1）。
 *
 * 操作显隐按原版模板的 `render` 参数逐条判断：
 * - 投票：`PERM_VOTE_PROBLEM_SOLUTION`（`canVote`），无权限时只显示票数；
 * - 回复题解/回复：`PERM_REPLY_PROBLEM_SOLUTION`（`canReply`）；
 * - 编辑题解：原版把 `comment_edit_perm` 写成 `PERM_NEVER`，所以只有
 *   本人 + `PERM_EDIT_PROBLEM_SOLUTION_SELF`（`canEditSelf`）这一档；
 * - 删题解：本人 + `PERM_DELETE_PROBLEM_SOLUTION_SELF`，或管理员的
 *   `PERM_DELETE_PROBLEM_SOLUTION`（`canDelete`）；
 * - 编辑回复：本人 + `PERM_EDIT_PROBLEM_SOLUTION_REPLY_SELF`
 *   （`canEditReplySelf`，`reply_edit_perm` 同样是 `PERM_NEVER`）；
 * - 删回复：本人 + `PERM_DELETE_PROBLEM_SOLUTION_REPLY_SELF`，或管理员的
 *   `PERM_DELETE_PROBLEM_SOLUTION_REPLY`（`canDeleteReply`）。
 *
 * 内容渲染：`Markdown` 是服务端组件（含 Node-only 的 markdown-it-imsize），不能被
 * 本客户端组件引入；题解/回复的正文由服务端页渲染成 `ReactNode` 后经 `contentNode` /
 * `replyContentNodes` 传入（Server → Client 的 props 透传）。
 */
export function SolutionItem({
  pid,
  psdoc,
  udict,
  userVote,
  uid,
  canVote,
  canReply,
  canEditSelf,
  canDeleteSelf,
  canDelete,
  canEditReplySelf,
  canDeleteReplySelf,
  canDeleteReply,
  contentNode,
  replyContentNodes,
}: {
  pid: string;
  psdoc: ProblemSolutionDoc;
  udict: Record<string, HydroUser>;
  /** 当前用户对这篇题解的投票：1 好评、-1 差评、0/缺失 未投票。 */
  userVote: number;
  /** 当前登录用户 uid，未登录为 null。 */
  uid: number | null;
  canVote: boolean;
  canReply: boolean;
  canEditSelf: boolean;
  canDeleteSelf: boolean;
  canDelete: boolean;
  canEditReplySelf: boolean;
  canDeleteReplySelf: boolean;
  canDeleteReply: boolean;
  /** 题解正文（服务端渲染的 `<Markdown>`）。 */
  contentNode: ReactNode;
  /** `psrid -> 回复正文`（服务端渲染的 `<Markdown>`）。 */
  replyContentNodes: Record<string, ReactNode>;
}) {
  const [showReplyForm, setShowReplyForm] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editingReply, setEditingReply] = useState<string | null>(null);

  const owner = udict[String(psdoc.owner)];
  const replies = psdoc.reply ?? [];
  const isOwn = uid !== null && uid === psdoc.owner;
  const canEdit = isOwn && canEditSelf;
  const canDeleteThis = (isOwn && canDeleteSelf) || canDelete;

  return (
    <li className="border-t py-4 first:border-t-0 first:pt-0">
      <div className="flex gap-4">
        <div className="w-10 shrink-0">
          <SolutionVoteButtons
            pid={pid}
            psid={psdoc._id}
            vote={psdoc.vote ?? 0}
            userVote={userVote}
            canVote={canVote}
          />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
            <UserLink user={owner} uid={psdoc.owner} />
            <span>@ {oidTime(psdoc._id)}</span>
            <span className="ml-auto flex gap-3">
              <SolutionCopyLink pid={pid} sid={psdoc._id} />
              {canReply ? (
                <button type="button" className="hover:underline" aria-expanded={showReplyForm} onClick={() => setShowReplyForm((v) => !v)}>
                  回复
                </button>
              ) : null}
              {canEdit ? (
                <button type="button" className="hover:underline" onClick={() => setEditing((v) => !v)}>
                  编辑
                </button>
              ) : null}
              {canDeleteThis ? <SolutionDeleteButton pid={pid} psid={psdoc._id} /> : null}
            </span>
          </div>

          {editing ? (
            <div className="mt-3">
              <SolutionEditForm pid={pid} psid={psdoc._id} initialContent={psdoc.content} onDone={() => setEditing(false)} />
            </div>
          ) : (
            <div className="mt-2 text-sm">{contentNode}</div>
          )}

          {replies.length > 0 ? (
            <ul className="mt-4 space-y-3 border-l-2 pl-4">
              {replies.map((reply) => {
                const replyOwner = udict[String(reply.owner)];
                const isOwnReply = uid !== null && uid === reply.owner;
                const canEditReply = isOwnReply && canEditReplySelf;
                const canDeleteReplyThis = (isOwnReply && canDeleteReplySelf) || canDeleteReply;
                return (
                  <li key={reply._id}>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
                      <UserLink user={replyOwner} uid={reply.owner} />
                      <span>@ {oidTime(reply._id)}</span>
                      <span className="ml-auto flex gap-3">
                        {canEditReply ? (
                          <button
                            type="button"
                            className="hover:underline"
                            onClick={() => setEditingReply((v) => (v === reply._id ? null : reply._id))}
                          >
                            编辑
                          </button>
                        ) : null}
                        {canDeleteReplyThis ? (
                          <SolutionReplyDeleteButton pid={pid} psid={psdoc._id} psrid={reply._id} />
                        ) : null}
                      </span>
                    </div>
                    {editingReply === reply._id ? (
                      <div className="mt-2">
                        <SolutionReplyEditForm
                          pid={pid}
                          psid={psdoc._id}
                          psrid={reply._id}
                          initialContent={reply.content}
                          onDone={() => setEditingReply(null)}
                        />
                      </div>
                    ) : (
                      <div className="mt-1 text-sm">{replyContentNodes[reply._id]}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : null}

          <Reveal open={showReplyForm && canReply}>
            <div className="mt-3">
              <SolutionReplyForm pid={pid} psid={psdoc._id} onDone={() => setShowReplyForm(false)} autoFocus />
            </div>
          </Reveal>
        </div>
      </div>
    </li>
  );
}
