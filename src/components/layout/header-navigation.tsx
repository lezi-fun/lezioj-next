'use client';

import { Suspense } from 'react';
import Image from 'next/image';
import Link, { useLinkStatus } from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import * as Dropdown from '@radix-ui/react-dropdown-menu';
import {
  BookOpen,
  ChartNoAxesColumn,
  ChevronDown,
  CircleUserRound,
  ClipboardList,
  GraduationCap,
  House,
  Inbox,
  Layers,
  LoaderCircle,
  MessagesSquare,
  Settings,
  Shield,
  SquareTerminal,
  Timer,
  Trophy,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { loginHref } from '@/lib/navigation';
import { ThemeToggle } from '@/components/theme-toggle';
import { LogoutButton } from '@/components/logout-button';
import { MobileMenu } from './mobile-menu';

const sections = [
  { href: '/', label: '首页', icon: House },
  { href: '/p', label: '题库', icon: BookOpen },
  { href: '/training', label: '训练', icon: GraduationCap },
  { href: '/contest', label: '比赛', icon: Trophy },
  { href: '/homework', label: '作业', icon: ClipboardList },
  { href: '/discussion', label: '讨论', icon: MessagesSquare },
  { href: '/record', label: '记录', icon: Timer },
  { href: '/ranking', label: '排名', icon: ChartNoAxesColumn },
];

type Account = {
  id: number;
  name: string;
  unread: number;
  domainAdmin: boolean;
  systemAdmin: boolean;
};

function Pending() {
  const { pending } = useLinkStatus();
  return pending ? (
    <LoaderCircle
      aria-hidden
      size={13}
      className="absolute right-0 top-0 animate-spin text-primary motion-reduce:animate-none"
    />
  ) : null;
}

function Navigation({ mobile = false }: { mobile?: boolean }) {
  const pathname = usePathname();
  const section = pathname.split('/')[1];
  const current = section === 'problem' ? '/p' : `/${section}`;
  return (
    <nav
      aria-label={mobile ? '移动导航' : '主导航'}
      className={mobile ? 'grid grid-cols-2 gap-2' : 'hidden items-center gap-1 lg:flex'}
    >
      {sections.map(({ href, label, icon: Icon }) => (
        <Link
          key={href}
          href={href}
          aria-current={current === href ? 'page' : undefined}
          className={cn(
            'relative flex items-center gap-2.5 rounded-lg px-3 text-sm font-medium transition-colors hover:bg-accent hover:text-accent-foreground',
            mobile ? 'h-11 bg-muted/60' : 'h-9',
            current === href ? 'bg-accent font-semibold text-primary' : 'text-muted-foreground',
          )}
        >
          {mobile && <Icon size={17} aria-hidden />}
          {label}
          <Pending />
        </Link>
      ))}
    </nav>
  );
}

function LoginLink() {
  const path = usePathname();
  const search = useSearchParams().toString();
  if (path === '/login') return null;
  return (
    <Link
      prefetch={false}
      className="px-3 py-2 text-sm font-semibold hover:text-primary"
      href={loginHref(search ? `${path}?${search}` : path)}
    >
      登录
    </Link>
  );
}

function AccountMenu({ account }: { account: Account }) {
  const links = [
    { href: `/user/${account.id}`, label: '个人主页', icon: CircleUserRound },
    { href: '/home/settings/preference', label: '个人设置', icon: Settings },
    { href: '/home/domain', label: '我的域', icon: Layers },
    ...(account.domainAdmin ? [{ href: '/domain/dashboard', label: '域管理', icon: Shield }] : []),
    ...(account.systemAdmin
      ? [{ href: '/manage/dashboard', label: '系统管理', icon: SquareTerminal }]
      : []),
  ];
  return (
    <>
      <Link
        href="/home/messages"
        prefetch={false}
        aria-label={`站内消息，${account.unread} 条未读`}
        className="relative inline-flex size-9 items-center justify-center rounded-lg hover:bg-accent"
      >
        <Inbox size={18} aria-hidden />
        {account.unread > 0 && (
          <span className="absolute -top-0.5 right-0 rounded-full bg-primary px-1 text-[10px] text-primary-foreground">
            {account.unread > 99 ? '99+' : account.unread}
          </span>
        )}
      </Link>
      <Dropdown.Root>
        <Dropdown.Trigger
          aria-label="个人菜单"
          className="oj-press flex h-10 items-center gap-2 rounded-lg px-1 text-sm font-medium hover:bg-accent sm:px-2"
        >
          <span className="flex size-8 items-center justify-center rounded-full bg-accent font-bold text-primary">
            {Array.from(account.name)[0]}
          </span>
          <span className="hidden max-w-28 truncate sm:block">{account.name}</span>
          <ChevronDown size={14} className="oj-chevron hidden sm:block" aria-hidden />
        </Dropdown.Trigger>
        <Dropdown.Portal>
          <Dropdown.Content
            data-oj-motion="menu"
            align="end"
            sideOffset={10}
            collisionPadding={12}
            className="z-50 max-h-[var(--radix-dropdown-menu-content-available-height)] w-52 overflow-y-auto rounded-xl border bg-popover p-1.5 text-sm shadow-lg"
          >
            <Dropdown.Label className="truncate border-b px-3 py-2 font-semibold">
              {account.name}
            </Dropdown.Label>
            {links.map(({ href, label, icon: Icon }) => (
              <Dropdown.Item key={href} asChild>
                <Link
                  href={href}
                  className="flex items-center gap-3 rounded-md px-3 transition-colors py-2.5 outline-none data-[highlighted]:bg-accent data-[highlighted]:text-primary"
                >
                  <Icon size={16} aria-hidden />
                  {label}
                </Link>
              </Dropdown.Item>
            ))}
            <Dropdown.Separator className="my-1 h-px bg-border" />
            <Dropdown.Item asChild>
              <Link
                href="/logout"
                className="block rounded-md px-3 py-2 text-destructive outline-none data-[highlighted]:bg-destructive/10"
              >
                退出登录
              </Link>
            </Dropdown.Item>
          </Dropdown.Content>
        </Dropdown.Portal>
      </Dropdown.Root>
    </>
  );
}

export function HeaderNavigation({ account }: { account: Account | null }) {
  return (
    <header className="sticky top-0 z-40 border-b bg-card/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-2 px-3 sm:px-4 lg:gap-5">
        <Link
          href="/"
          aria-label="乐子OJ 首页"
          className="flex shrink-0 items-center gap-2 font-bold tracking-tight sm:text-lg"
        >
          <Image
            src="/lezioj.webp"
            alt=""
            width={36}
            height={36}
            className="size-9 shrink-0 rounded-[10px]"
            loading="eager"
            unoptimized
          />
          乐子OJ
        </Link>
        <Navigation />
        <div className="ml-auto flex shrink-0 items-center gap-0.5 sm:gap-1">
          <ThemeToggle />
          {account ? (
            <AccountMenu account={account} />
          ) : (
            <>
              <Suspense
                fallback={
                  <Link className="px-3 py-2 text-sm" href="/login">
                    登录
                  </Link>
                }
              >
                <LoginLink />
              </Suspense>
              <Link
                href="/register"
                className="hidden rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90 sm:inline-flex"
              >
                注册
              </Link>
            </>
          )}
          <MobileMenu>
            <Navigation mobile />
            <div className="mt-4 flex items-center justify-between gap-2 border-t pt-3 text-sm">
              <Link href="/wiki" className="p-2 text-muted-foreground">
                使用帮助
              </Link>
              {account ? (
                <LogoutButton />
              ) : (
                <Link href="/register" className="p-2 font-semibold text-primary">
                  注册账号
                </Link>
              )}
            </div>
          </MobileMenu>
        </div>
      </div>
    </header>
  );
}
