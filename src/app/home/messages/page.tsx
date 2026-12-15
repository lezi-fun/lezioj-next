import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getRequestContext, getSession } from '@/lib/auth';
import {
  HydroError,
  getMessages,
  isHydroRedirect,
  type MessageDialogue,
} from '@/lib/hydro';
import { avatarUrl } from '@/lib/avatar';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { MessagePad } from '@/components/message-pad';

// 带 sid 取数的动态页：Cache Components 下用 instant=false 允许阻塞式动态渲染。
export const instant = false;

const TABS = [
  { id: 'preference', label: '偏好设置', href: '/home/settings/preference' },
  { id: 'account', label: '个人资料', href: '/home/settings/account' },
  { id: 'domain', label: '域内资料', href: '/home/settings/domain' },
  { id: 'security', label: '安全设置', href: '/home/security' },
  { id: 'domain-list', label: '我的域', href: '/home/domain' },
  { id: 'messages', label: '站内消息', href: '/home/messages' },
] as const;

/**
 * 站内消息：`GET /home/messages`（Hydro `HomeMessagesHandler`，须登录）。
 * 回包是按对方 uid 分组的会话字典 `{messages: {<uid>: {udoc, messages}}}`；
 * 打开本页时 Hydro 会把当前用户的 `unreadMsg` 计数清零（见 lib/hydro 的
 * getMessages 注释），角标只在本次会话内按 flag 算。
 * 未登录时 Hydro 回重定向 JSON，跳登录页。
 */
export default async function HomeMessagesPage() {
  const context = await getRequestContext();
  const session = await getSession();

  let raw: unknown = null;
  let loadError: unknown = null;
  try {
    raw = await getMessages(context);
  } catch (error) {
    loadError = error;
  }

  if (loadError) {
    const message =
      loadError instanceof HydroError ? loadError.message : '消息加载失败，请稍后重试。';
    return (
      <div className="mx-auto max-w-3xl px-4 py-10">
        <Card>
          <CardHeader>
            <CardTitle>消息加载失败</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">{message}</p>
            <Button asChild variant="outline">
              <Link href="/login?redirect=%2Fhome%2Fmessages">去登录</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (isHydroRedirect(raw)) redirect(raw.url);
  const dialogues = Object.values((raw as { messages?: Record<string, MessageDialogue> }).messages ?? {});

  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <div className="mb-6 flex flex-wrap items-center gap-2">
        {TABS.map((t) => (
          <Button key={t.id} asChild variant={t.id === 'messages' ? 'default' : 'outline'} size="sm">
            <Link href={t.href}>{t.label}</Link>
          </Button>
        ))}
      </div>
      <MessagePad
        dialogues={dialogues}
        selfId={session?._id ?? 0}
        selfAvatarUrl={avatarUrl(session?.avatar, 64)}
      />
    </div>
  );
}
