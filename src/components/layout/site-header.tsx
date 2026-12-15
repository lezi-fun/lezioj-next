import Link from 'next/link';
import { ThemeToggle } from '@/components/theme-toggle';
import { LogoutButton } from '@/components/logout-button';
import { MobileMenu } from '@/components/layout/mobile-menu';
import { getSession } from '@/lib/auth';
import {
  PERM_EDIT_DOMAIN,
  PRIV_EDIT_SYSTEM,
  hasDomainPerm,
  hasPriv,
  type HydroUser,
} from '@/lib/hydro';

/**
 * 主导航：按 Hydro 原版导航结构（hydrooj/src/lib/ui.ts 的 Nav 注入顺序）：
 * 首页 / 题目 / 训练 / 比赛 / 作业 / 讨论 / 记录 / 排名 / 域管理 / 系统管理。
 *
 * 登录态已接通（第二批）：服务端调官方 `user` API 校验会话
 * （`getSession()`，`_id==0` 为游客、原样返回 `null`；Hydro 不可达也
 * 返回 `null`，不拖垮渲染）。已登录显示用户名（链到个人主页）+
 * 设置 + 登出；游客显示登录/注册。
 *
 * 注意：`SiteHeader` 是 async 服务端组件（调 `cookies()` 取 sid），
 * layout 里必须包在 `<Suspense>` 里（fallback 用下面的静态版），
 * 否则 Cache Components 下静态页预渲染会失败。
 */
const NAV_ITEMS = [
  { href: '/', label: '首页' },
  { href: '/p', label: '题目' },
  { href: '/training', label: '训练' },
  { href: '/contest', label: '比赛' },
  { href: '/homework', label: '作业' },
  { href: '/discussion', label: '讨论' },
  { href: '/record', label: '记录' },
  { href: '/ranking', label: '排名' },
];

export async function SiteHeader() {
  const session = await getSession();

  // 原版 Nav 注入（`ui.ts`）：域管理入口要求 PERM_EDIT_DOMAIN，
  // 系统管理入口要求 PRIV_EDIT_SYSTEM；无权限时原版导航里也不显示这两项。
  const adminNav = getAdminNav(session);

  return (
    <header className="sticky top-0 z-40 border-b bg-background/95 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-3 sm:px-4 lg:gap-6">
        <Link prefetch href="/" className="text-lg font-bold tracking-tight">
          乐子OJ
        </Link>
        <nav className="hidden flex-1 items-center gap-1 lg:flex" aria-label="主导航">
          {NAV_ITEMS.map((item) => (
            <Link
              prefetch
              key={item.href}
              href={item.href}
              className="rounded-md px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
            >
              {item.label}
            </Link>
          ))}
          {adminNav.map((item) => (
            <Link
              prefetch
              key={item.href}
              href={item.href}
              className="rounded-md px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto hidden items-center gap-1 lg:ml-0 lg:flex">
          {session ? (
            <>
              <Link
                prefetch
                href={`/user/${session._id}`}
                className="rounded-md px-3 py-2 text-sm font-medium hover:bg-accent hover:text-accent-foreground"
              >
                {session.uname}
              </Link>
              <Link
                prefetch
                href="/home/messages"
                className="rounded-md px-3 py-2 text-sm text-muted-foreground hover:bg-accent hover:text-accent-foreground"
              >
                站内消息
                {typeof session.unreadMsg === 'number' && session.unreadMsg > 0 && (
                  <span className="ml-1 rounded-full bg-primary px-1.5 py-0.5 text-[11px] leading-none text-primary-foreground">
                    {session.unreadMsg > 99 ? '99+' : session.unreadMsg}
                  </span>
                )}
              </Link>
              <Link
                prefetch
                href="/home/settings/preference"
                className="rounded-md px-3 py-2 text-sm text-muted-foreground hover:bg-accent hover:text-accent-foreground"
              >
                设置
              </Link>
              <LogoutButton />
            </>
          ) : (
            <>
              <Link
                prefetch
                href="/login"
                className="whitespace-nowrap rounded-md border border-primary/30 px-3 py-2 text-sm font-medium text-primary transition-colors hover:bg-primary/5"
              >
                登录
              </Link>
              <Link
                prefetch
                href="/register"
                className="whitespace-nowrap rounded-md bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground shadow-sm hover:bg-primary/90"
              >
                注册
              </Link>
            </>
          )}
          <ThemeToggle />
        </div>
        {/* 手机端第一行只留 Logo、主题切换、汉堡；导航与用户操作收进菜单。 */}
        <div className="ml-auto flex items-center gap-1 lg:hidden">
          <ThemeToggle />
          <MobileMenu>
            <MobileMenuContent session={session} adminNav={adminNav} />
          </MobileMenu>
        </div>
      </div>
    </header>
  );
}

/**
 * 按会话权限决定是否显示管理入口（原版 `ui.ts` 的 Nav 注入条件）。
 * 只决定导航显隐，不代替服务端页面的 Hydro 权限校验。
 */
function getAdminNav(session: HydroUser | null): { href: string; label: string }[] {
  if (!session) return [];
  const items: { href: string; label: string }[] = [];
  if (hasDomainPerm(session, PERM_EDIT_DOMAIN)) {
    items.push({ href: '/domain/dashboard', label: '域管理' });
  }
  if (hasPriv(session, PRIV_EDIT_SYSTEM)) {
    items.push({ href: '/manage', label: '系统管理' });
  }
  return items;
}

/**
 * 汉堡菜单里的内容（导航 + 用户操作）：顺序与权限显隐和桌面导航一致，
 * 未读角标保留在“站内消息”那行。服务端渲染后作为 children 传给
 * 客户端的 MobileMenu（点链接后菜单自动收起）。
 */
function MobileMenuContent({
  session,
  adminNav,
}: {
  session: HydroUser | null;
  adminNav: { href: string; label: string }[];
}) {
  return (
    <nav aria-label="主导航（移动端）" className="flex flex-col">
      {[...NAV_ITEMS, ...adminNav].map((item) => (
        <Link
          prefetch
          key={item.href}
          href={item.href}
          className="rounded-md px-3 py-2 text-sm text-muted-foreground hover:bg-accent hover:text-accent-foreground"
        >
          {item.label}
        </Link>
      ))}
      <div className="mt-2 flex flex-col border-t pt-2">
        {session ? (
          <>
            <Link
              prefetch
              href={`/user/${session._id}`}
              className="rounded-md px-3 py-2 text-sm font-medium hover:bg-accent hover:text-accent-foreground"
            >
              {session.uname}
            </Link>
            <Link
              prefetch
              href="/home/messages"
              className="rounded-md px-3 py-2 text-sm text-muted-foreground hover:bg-accent hover:text-accent-foreground"
            >
              站内消息
              {typeof session.unreadMsg === 'number' && session.unreadMsg > 0 && (
                <span className="ml-1 rounded-full bg-primary px-1.5 py-0.5 text-[11px] leading-none text-primary-foreground">
                  {session.unreadMsg > 99 ? '99+' : session.unreadMsg}
                </span>
              )}
            </Link>
            <Link
              prefetch
              href="/home/settings/preference"
              className="rounded-md px-3 py-2 text-sm text-muted-foreground hover:bg-accent hover:text-accent-foreground"
            >
              设置
            </Link>
            <div className="px-1 py-1">
              <LogoutButton className="w-full justify-center" />
            </div>
          </>
        ) : (
          <div className="grid grid-cols-2 gap-2 px-1 py-2">
            <Link
              prefetch
              href="/login"
              className="flex min-h-11 items-center justify-center rounded-md border border-primary/30 px-3 py-2 text-sm font-semibold text-primary transition-colors hover:bg-primary/5"
            >
              登录
            </Link>
            <Link
              prefetch
              href="/register"
              className="flex min-h-11 items-center justify-center rounded-md bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground shadow-sm transition-colors hover:bg-primary/90"
            >
              注册
            </Link>
          </div>
        )}
      </div>
    </nav>
  );
}

/**
 * 静态 fallback（layout 的 `<Suspense>` 用）：不取会话，先按游客渲染，
 * 会话返回后流式替换为 `SiteHeader` 的真实登录态。结构与上者一致，
 * 避免首屏布局跳动。
 */
export function SiteHeaderFallback() {
  return (
    <header className="sticky top-0 z-40 border-b bg-background/95 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-3 sm:px-4 lg:gap-6">
        <Link prefetch href="/" className="text-lg font-bold tracking-tight">
          乐子OJ
        </Link>
        <nav className="hidden flex-1 items-center gap-1 lg:flex" aria-label="主导航">
          {NAV_ITEMS.map((item) => (
            <Link
              prefetch
              key={item.href}
              href={item.href}
              className="rounded-md px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto hidden items-center gap-1 lg:ml-0 lg:flex">
          <Link
            prefetch
            href="/login"
            className="whitespace-nowrap rounded-md border border-primary/30 px-3 py-2 text-sm font-medium text-primary transition-colors hover:bg-primary/5"
          >
            登录
          </Link>
          <Link
            prefetch
            href="/register"
            className="whitespace-nowrap rounded-md bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground shadow-sm hover:bg-primary/90"
          >
            注册
          </Link>
          <ThemeToggle />
        </div>
        {/* 手机端第一行只留 Logo、主题切换、汉堡；导航与登录入口收进菜单。 */}
        <div className="ml-auto flex items-center gap-1 lg:hidden">
          <ThemeToggle />
          <MobileMenu>
            <MobileMenuContent session={null} adminNav={[]} />
          </MobileMenu>
        </div>
      </div>
    </header>
  );
}
