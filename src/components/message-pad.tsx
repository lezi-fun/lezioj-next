'use client';

import { memo, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ConfirmDialog } from '@/components/manage/confirm-dialog';
import { renderMarkdownClient } from '@/lib/markdown/client';
import { avatarUrl } from '@/lib/avatar';
import {
  MESSAGE_FLAG_RICHTEXT,
  MESSAGE_FLAG_UNREAD,
  deleteMessage,
  objectIdTimestamp,
  searchUsers,
  sendMessage,
  type HydroUser,
  type MessageDialogue,
  type MessageDoc,
} from '@/lib/hydro';

/**
 * 站内消息（B 批）：原版 `ui-default/components/messagepad` 的 1:1 复刻。
 *
 * 原版结构（home_messages.html 只是 `#messagePad` 挂载点）：
 * 左侧 = 「新建」按钮 + 会话列表（按最新一条消息的 ObjectId 倒序，头像/
 * 用户名/最新一条摘要）；右侧 = 消息流（按 ObjectId 时间戳升序，自己在右、
 * 对方在左，时间是 ObjectId 前 4 字节）；底部 = 输入框（Ctrl+Enter 发送，
 * `POST /home/messages` `operation=send` `{uid, content}`）。
 * 摘要：最新一条带 FLAG_RICHTEXT(4) 时显示“[富文本消息]”，否则显示原文。
 * 系统消息（from === 1）：内容是 `{"message": <i18n key>, "params": {...}}` 的
 * JSON，原版先 JSON.parse 再 i18n(key) 并插值 `{param}`（`:link` 后缀的
 * 参数渲染成链接）。本站前端没有这批 key 的中文目录（key 集合开放，来自
 * 各处 `progress(message, params)`），此处只做 JSON 解析 + 参数插值，
 * key 本身原样显示，不编造翻译；解析失败时显示原文。
 * 未读：原版列表项本身没有角标，未读只体现在顶栏 `unreadMsg` 计数上；
 * 本批按任务要求给会话加角标——角标数 = 该会话里 flag 含 FLAG_UNREAD(1)
 * 且对方发来的条数。注意 Hydro 的 `GET /home/messages` 会把用户的
 * `unreadMsg` 计数清零，但单条消息的 flag 不清，所以角标是本次会话内
 * 有效：打开过某会话就本地清掉（`readDialogueIds`），刷新后会按 flag
 * 重新算出来，这是 Hydro 的原有行为，不是本页的 bug。
 * 实时推送：原版经 `/websocket` 的 `message:{uid}` 频道推新消息；本站
 * 现有 WS 只接了三条记录/管理连接，`/websocket` 网关订阅是另一套协议
 * （connection.ts 的 subscribe/verify），本批先不接——发完消息本地
 * 追加回包的 mdoc，对方新消息靠右上角「刷新」按钮拉取（router.refresh）。
 * 删除：只有自己发的能删（Hydro 只认 `msg.from === 自己`，否则
 * PermissionError），删前弹确认框。
 * 新建会话：原版点「新建」弹用户选择框（DIALOGUES_CREATE）；本站用
 * `api/users` 搜索（用户名/邮箱/uid 前缀匹配，最多 10 条），选人后本地
 * 建一个空会话并切过去，不发消息不建数据。
 */

function formatTimeAgo(tsSeconds: number): string {
  if (!tsSeconds) return '';
  const diff = Math.floor(Date.now() / 1000) - tsSeconds;
  if (diff < 60) return '刚刚';
  if (diff < 3600) return `${Math.floor(diff / 60)} 分钟前`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} 小时前`;
  if (diff < 7 * 86400) return `${Math.floor(diff / 86400)} 天前`;
  return new Date(tsSeconds * 1000).toLocaleDateString('zh-CN');
}

function formatFullTime(tsSeconds: number): string {
  if (!tsSeconds) return '';
  return new Date(tsSeconds * 1000).toLocaleString('zh-CN');
}

/** 最新一条消息（按 ObjectId 字符串比较，ObjectId 是时间有序的十六进制）。 */
function latestMessage(d: MessageDialogue): MessageDoc | undefined {
  return d.messages.length ? [...d.messages].sort((a, b) => (a._id < b._id ? -1 : 1)).at(-1) : undefined;
}

/** 会话按最新一条消息倒序（原版 DialogueListContainer 的 _.orderBy 逻辑）。 */
function sortDialogues(ds: MessageDialogue[]): MessageDialogue[] {
  return [...ds].sort((a, b) => {
    const la = latestMessage(a)?._id ?? '';
    const lb = latestMessage(b)?._id ?? '';
    return la < lb ? 1 : -1;
  });
}

function summaryOf(d: MessageDialogue): string {
  const last = latestMessage(d);
  if (!last) return '';
  if (last.flag & MESSAGE_FLAG_RICHTEXT) return '[富文本消息]';
  return last.content;
}

/** 系统消息内容渲染：JSON `{message, params}` → 插值；不是 JSON 就显示原文。 */
function renderSystemContent(content: string): ReactNode {
  try {
    const data = JSON.parse(content) as { message?: unknown; params?: Record<string, unknown> };
    if (!data || typeof data.message !== 'string') return content;
    const params = data.params ?? {};
    const parts = data.message.split(/(\{[^{}]+\})/g);
    return parts.map((part, i) => {
      const m = /^\{([^{}]+)\}$/.exec(part);
      if (!m) return <span key={i}>{part}</span>;
      const key = m[1];
      if (key.endsWith(':link')) {
        const url = String(params[key.slice(0, -5)] ?? '');
        return url ? (
          <a key={i} href={url} target="_blank" rel="noreferrer" className="underline">
            {url}
          </a>
        ) : (
          <span key={i}>{part}</span>
        );
      }
      const value = params[key];
      return <span key={i}>{value === undefined ? part : String(value)}</span>;
    });
  } catch {
    return content;
  }
}

/** 单条消息内容：走题面同一套 Markdown 渲染器（含 XSS 白名单；Hydro 存
 * 纯文本，Markdown 只是写法，系统富文本里的行内 HTML 同样过白名单）。
 * memo 住，避免输入框每敲一个字都重渲染全部消息。 */
const MessageContent = memo(function MessageContent({ content }: { content: string }) {
  const html = useMemo(() => renderMarkdownClient(content), [content]);
  return (
    <div
      className="markdown-body message-markdown text-left"
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
});

export function MessagePad({
  dialogues: initial,
  selfId,
  selfAvatarUrl,
}: {
  dialogues: MessageDialogue[];
  selfId: number;
  selfAvatarUrl: string;
}) {
  const router = useRouter();
  const [dialogues, setDialogues] = useState<MessageDialogue[]>(initial);
  const [activeId, setActiveId] = useState<number | null>(() => sortDialogues(initial)[0]?._id ?? null);
  // 服务端刷新（右上角「刷新」或发/删后兜底）推新 props 时同步本地态。
  // 渲染期调整 state（React 官方推荐的 derived-state 写法）：props 换了
  // 身份才同步一次；本地 setState 触发的重渲染里 initial 身份不变，不重复同步。
  const [prevInitial, setPrevInitial] = useState(initial);
  if (prevInitial !== initial) {
    setPrevInitial(initial);
    setDialogues(initial);
    setActiveId((prev) =>
      prev !== null && initial.some((d) => d._id === prev) ? prev : (sortDialogues(initial)[0]?._id ?? null),
    );
  }
  const [readDialogueIds, setReadDialogueIds] = useState<Set<number>>(new Set());
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState('');
  // 窄屏下列表与详情分屏显示（桌面端始终两栏并排）。
  const [mobileDetail, setMobileDetail] = useState(false);
  // Markdown 撰写：工具栏 + 预览切换（Hydro 只存纯文本，Markdown 只是
  // 写法，发送仍是原 operation=send、原样发纯文本）。
  const [preview, setPreview] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [newOpen, setNewOpen] = useState(false);
  const [newQuery, setNewQuery] = useState('');
  const [newResults, setNewResults] = useState<HydroUser[]>([]);
  const [newSearching, setNewSearching] = useState(false);
  const [newError, setNewError] = useState('');
  const threadRef = useRef<HTMLDivElement>(null);

  // 服务端刷新（右上角「刷新」或发/删后兜底）推新 props 时同步本地态（见上）。
  const ordered = useMemo(() => sortDialogues(dialogues), [dialogues]);
  const active = dialogues.find((d) => d._id === activeId) ?? null;
  const activeAvatar = active ? (active.udoc.avatarUrl ?? avatarUrl(active.udoc.avatar, 64)) : selfAvatarUrl;
  const activeMessages = useMemo(
    () =>
      active ? [...active.messages].sort((a, b) => objectIdTimestamp(a._id) - objectIdTimestamp(b._id)) : [],
    [active],
  );

  // 切会话 / 新消息进来时滚到底（原版 MessagePadDialogueContentContainer 的行为）。
  useEffect(() => {
    const node = threadRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [activeId, activeMessages.length]);

  function openDialogue(id: number) {
    setActiveId(id);
    setMobileDetail(true);
    setReadDialogueIds((prev) => new Set(prev).add(id));
    setSendError('');
  }

  /** 工具栏：在选区两侧包 Markdown 标记（无选区时插占位并选中它，方便直接打字覆盖）。 */
  function wrapSelection(before: string, after: string, placeholder: string) {
    const el = textareaRef.current;
    if (!el) return;
    setPreview(false);
    const start = el.selectionStart ?? input.length;
    const end = el.selectionEnd ?? input.length;
    const selected = input.slice(start, end) || placeholder;
    const next = input.slice(0, start) + before + selected + after + input.slice(end);
    setInput(next);
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + before.length;
      el.setSelectionRange(pos, pos + selected.length);
    });
  }

  /** 工具栏：在选区所在行首加 `- `（已是列表行时不重复加）。 */
  function insertList() {
    const el = textareaRef.current;
    if (!el) return;
    setPreview(false);
    const start = el.selectionStart ?? input.length;
    const lineStart = input.lastIndexOf('\n', start - 1) + 1;
    const line = input.slice(lineStart);
    const prefix = /^\s*[-*]\s/.test(line) ? '' : '- ';
    const next = input.slice(0, lineStart) + prefix + input.slice(lineStart);
    setInput(next);
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + prefix.length;
      el.setSelectionRange(pos, pos);
    });
  }

  /** 工具栏：链接——有选区时把它当文字、把光标留在地址上；无选区时插占位。 */
  function insertLink() {
    const el = textareaRef.current;
    if (!el) return;
    setPreview(false);
    const start = el.selectionStart ?? input.length;
    const end = el.selectionEnd ?? input.length;
    const selected = input.slice(start, end);
    const url = 'https://example.com';
    if (selected) {
      const next = `${input.slice(0, start)}[${selected}](${url})${input.slice(end)}`;
      setInput(next);
      requestAnimationFrame(() => {
        el.focus();
        const urlStart = start + selected.length + 3;
        el.setSelectionRange(urlStart, urlStart + url.length);
      });
    } else {
      wrapSelection('[', '](https://example.com)', '文字');
    }
  }

  function unreadCount(d: MessageDialogue): number {
    if (readDialogueIds.has(d._id)) return 0;
    return d.messages.filter((m) => m.from !== selfId && m.flag & MESSAGE_FLAG_UNREAD).length;
  }

  async function handleSend() {
    if (activeId === null || !input.trim() || sending) return;
    setSending(true);
    setSendError('');
    try {
      const result = await sendMessage(activeId, input.trim());
      setInput('');
      if (result.mdoc) {
        const mdoc = result.mdoc;
        setDialogues((prev) =>
          prev.map((d) => (d._id === activeId ? { ...d, messages: [...d.messages, mdoc] } : d)),
        );
      } else {
        router.refresh();
      }
    } catch (e) {
      setSendError(e instanceof Error ? e.message : '发送失败，请检查网络后重试。');
    } finally {
      setSending(false);
    }
  }

  async function handleDelete(mdoc: MessageDoc) {
    if (activeId === null) return;
    await deleteMessage(mdoc._id);
    setDialogues((prev) =>
      prev.map((d) =>
        d._id === activeId ? { ...d, messages: d.messages.filter((m) => m._id !== mdoc._id) } : d,
      ),
    );
  }

  async function handleSearchNew() {
    const q = newQuery.trim();
    if (!q) return;
    setNewSearching(true);
    setNewError('');
    try {
      const users = await searchUsers(q);
      setNewResults(users.filter((u) => u._id !== selfId));
      if (users.filter((u) => u._id !== selfId).length === 0) setNewError('没有找到这个用户。');
    } catch (e) {
      setNewError(e instanceof Error ? e.message : '搜索失败，请检查网络后重试。');
    } finally {
      setNewSearching(false);
    }
  }

  function handlePickNew(user: HydroUser) {
    setDialogues((prev) => {
      if (prev.some((d) => d._id === user._id)) return prev;
      return [
        ...prev,
        { _id: user._id, udoc: { ...user, avatarUrl: user.avatar ? avatarUrl(user.avatar, 64) : undefined }, messages: [] },
      ];
    });
    setNewOpen(false);
    setNewQuery('');
    setNewResults([]);
    openDialogue(user._id);
  }

  return (
    <div className="flex h-[calc(100dvh-13rem)] min-h-[480px] overflow-hidden rounded-lg border bg-card md:h-[640px]">
      {/* 左：会话列表（窄屏下与详情分屏切换） */}
      <div
        className={`${
          mobileDetail ? 'hidden' : 'flex'
        } w-full shrink-0 flex-col md:flex md:w-64 md:border-r`}
      >
        <div className="border-b p-3">
          <Button className="w-full" onClick={() => setNewOpen(true)}>
            + 新建
          </Button>
        </div>
        <ol className="flex-1 overflow-y-auto" style={{ overscrollBehavior: 'contain' }}>
          {ordered.length === 0 && (
            <li className="px-4 py-6 text-sm text-muted-foreground">暂无会话，点击「新建」开始对话。</li>
          )}
          {ordered.map((d) => {
            const unread = unreadCount(d);
            return (
              <li key={d._id}>
                <button
                  type="button"
                  onClick={() => openDialogue(d._id)}
                  className={`flex w-full items-center gap-3 px-3 py-3 text-left hover:bg-accent ${
                    d._id === activeId ? 'bg-accent' : ''
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={d.udoc.avatarUrl ?? avatarUrl(d.udoc.avatar, 64)}
                    alt={d.udoc.uname}
                    width={40}
                    height={40}
                    className="shrink-0 rounded-full"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="truncate text-sm font-medium">{d.udoc.uname}</span>
                      {unread > 0 && (
                        <span className="shrink-0 rounded-full bg-primary px-1.5 py-0.5 text-[11px] leading-none text-primary-foreground">
                          {unread > 99 ? '99+' : unread}
                        </span>
                      )}
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">{summaryOf(d)}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </div>

      {/* 右：消息流 + 输入（窄屏下与列表分屏切换） */}
      <div className={`${mobileDetail ? 'flex' : 'hidden'} min-w-0 flex-1 flex-col md:flex`}>
        <div className="flex items-center justify-between gap-2 border-b px-4 py-2">
          <div className="flex min-w-0 items-center gap-1">
            <Button variant="ghost" size="sm" className="shrink-0 md:hidden" onClick={() => setMobileDetail(false)}>
              ‹ 返回
            </Button>
            <h2 className="truncate text-sm font-medium">{active ? active.udoc.uname : '站内消息'}</h2>
          </div>
          <Button variant="ghost" size="sm" className="shrink-0" onClick={() => router.refresh()}>
            刷新
          </Button>
        </div>
        <div ref={threadRef} className="flex-1 overflow-y-auto px-4 py-4">
          {active === null && <p className="text-sm text-muted-foreground">请选择一个会话，或点击「新建」开始对话。</p>}
          {active !== null && activeMessages.length === 0 && (
            <p className="text-sm text-muted-foreground">还没有消息，在下方输入框发送第一条吧。</p>
          )}
          <ol className="space-y-4">
            {activeMessages.map((m) => {
              const isSelf = m.from === selfId;
              const isSystem = m.from === 1;
              const ts = objectIdTimestamp(m._id);
              if (isSystem) {
                return (
                  <li key={m._id} className="flex justify-center">
                    <div className="max-w-[80%] rounded-md bg-muted px-3 py-2 text-center text-xs text-muted-foreground">
                      {renderSystemContent(m.content)}
                      <div className="mt-1">{formatTimeAgo(ts)}</div>
                    </div>
                  </li>
                );
              }
              return (
                <li key={m._id} className={`flex gap-3 ${isSelf ? 'flex-row-reverse' : ''}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={isSelf ? selfAvatarUrl : activeAvatar}
                    alt=""
                    width={40}
                    height={40}
                    className="h-10 w-10 shrink-0 rounded-full"
                  />
                  <div className={`max-w-[70%] ${isSelf ? 'text-right' : ''}`}>
                    <div
                      className={`inline-block rounded-lg px-3 py-2 text-sm break-words ${
                        isSelf ? 'bg-primary text-primary-foreground' : 'bg-muted'
                      }`}
                    >
                      <MessageContent content={m.content} />
                    </div>
                    <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
                      <time title={formatFullTime(ts)}>{formatTimeAgo(ts)}</time>
                      {isSelf && (
                        <ConfirmDialog
                          title="确认删除这条消息？"
                          description="删除后对方也看不到这条消息，且无法恢复。"
                          confirmLabel="确认删除"
                          trigger={
                            <button type="button" className="underline hover:text-foreground">
                              删除
                            </button>
                          }
                          onConfirm={() => handleDelete(m)}
                        />
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
        <div className="border-t p-3">
          {/* Markdown 工具栏（粗体/斜体/代码/代码块/链接/列表）+ 编辑/预览切换 */}
          <div className="mb-2 flex flex-wrap items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={activeId === null}
              onClick={() => wrapSelection('**', '**', '粗体')}
              title="粗体"
            >
              B
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={activeId === null}
              onClick={() => wrapSelection('*', '*', '斜体')}
              title="斜体"
            >
              <em>I</em>
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={activeId === null}
              onClick={() => wrapSelection('`', '`', '代码')}
              title="行内代码"
            >
              {'</>'}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={activeId === null}
              onClick={() => wrapSelection('```\n', '\n```', '代码块')}
              title="代码块"
            >
              代码块
            </Button>
            <Button type="button" variant="ghost" size="sm" disabled={activeId === null} onClick={insertLink} title="链接">
              链接
            </Button>
            <Button type="button" variant="ghost" size="sm" disabled={activeId === null} onClick={insertList} title="列表">
              列表
            </Button>
            <span className="ml-auto flex gap-1">
              <Button
                type="button"
                variant={preview ? 'ghost' : 'secondary'}
                size="sm"
                disabled={activeId === null}
                onClick={() => setPreview(false)}
              >
                编辑
              </Button>
              <Button
                type="button"
                variant={preview ? 'secondary' : 'ghost'}
                size="sm"
                disabled={activeId === null}
                onClick={() => setPreview(true)}
              >
                预览
              </Button>
            </span>
          </div>
          {preview ? (
            <div className="max-h-40 min-h-[76px] overflow-y-auto rounded-md border bg-background px-3 py-2">
              {input.trim() ? (
                <MessageContent content={input} />
              ) : (
                <p className="text-sm text-muted-foreground">（预览为空，先输入内容）</p>
              )}
            </div>
          ) : (
            <textarea
              ref={textareaRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                  e.preventDefault();
                  void handleSend();
                }
              }}
              disabled={activeId === null || sending}
              rows={3}
              className="w-full rounded-md border bg-background px-3 py-2 text-sm disabled:opacity-50"
              placeholder={activeId === null ? '请先选择一个会话' : '输入消息，支持 Markdown，Ctrl+Enter 发送……'}
            />
          )}
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-muted-foreground">Ctrl+Enter 发送</p>
            <div className="flex items-center gap-2">
              {sendError && <p className="text-sm text-red-600 dark:text-red-400">{sendError}</p>}
              <Button onClick={() => void handleSend()} disabled={activeId === null || sending || !input.trim()}>
                {sending ? '发送中……' : '发送'}
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* 新建会话 */}
      <Dialog open={newOpen} onOpenChange={setNewOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>新建会话</DialogTitle>
            <DialogDescription>输入对方的用户名、邮箱或用户 ID，搜索后点一下就建一个空会话。</DialogDescription>
          </DialogHeader>
          <div className="flex gap-2">
            <Input
              value={newQuery}
              onChange={(e) => setNewQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleSearchNew();
                }
              }}
              placeholder="用户名 / 邮箱 / UID"
              aria-label="搜索用户"
            />
            <Button onClick={() => void handleSearchNew()} disabled={newSearching || !newQuery.trim()}>
              {newSearching ? '搜索中……' : '搜索'}
            </Button>
          </div>
          {newError && <p className="text-sm text-red-600 dark:text-red-400">{newError}</p>}
          {newResults.length > 0 && (
            <ul className="space-y-1">
              {newResults.map((u) => (
                <li key={u._id}>
                  <button
                    type="button"
                    onClick={() => handlePickNew(u)}
                    className="flex w-full items-center gap-3 rounded-md px-2 py-2 text-left hover:bg-accent"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={avatarUrl(u.avatar, 64)} alt={u.uname} width={32} height={32} className="rounded-full" />
                    <span className="text-sm font-medium">{u.uname}</span>
                    <span className="text-xs text-muted-foreground">UID {u._id}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
