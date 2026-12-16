'use client';

import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * 管理后台侧边导航（第三批已接线）：按 Hydro 原版分组
 * （`ui.ts` 的 ControlPanel / DomainManage 注入 + 题目管理）。
 * 已实现的项链到真实页面并高亮当前页；未实现的项仍标“待迁移”，不链接。
 *
 * 分组（原版）：
 * - 题目管理：题目列表（/manage/problems）、新建题目（/problem/create）、
 *   题目导入（/problem/import/hydro）、测试数据（经题目进入 /p/:pid/files）
 * - 比赛管理：比赛列表（/contest）、新建比赛（/contest/create）
 * - 用户管理：用户列表（/domain/user）、批量导入（/manage/userimport）、权限（/manage/userpriv）
 * - 域管理：域设置（/domain/edit）、成员（/domain/user）、角色（/domain/role）、
 *   权限矩阵（/domain/permission）、用户组（/domain/group）、加入申请（/domain/join_applications）
 * - 系统：系统设置（/manage/setting）、系统配置（/manage/config）、
 *   脚本（/manage/script）、系统自检（在仪表盘 /manage/dashboard 内，第六批已接 WS）
 */
type Item = { label: string; href?: string };

const SECTIONS: { title: string; items: Item[] }[] = [
  {
    title: '题目管理',
    items: [
      { label: '题目列表', href: '/manage/problems' },
      { label: '新建题目', href: '/problem/create' },
      { label: '题目导入', href: '/problem/import/hydro' },
      { label: '测试数据（经题目进入）', href: '/p' },
    ],
  },
  {
    title: '比赛管理',
    items: [
      { label: '比赛列表', href: '/contest' },
      { label: '新建比赛', href: '/contest/create' },
    ],
  },
  {
    title: '用户管理',
    items: [
      { label: '用户列表', href: '/domain/user' },
      { label: '批量导入', href: '/manage/userimport' },
      { label: '权限', href: '/manage/userpriv' },
    ],
  },
  {
    title: '域管理',
    items: [
      { label: '域设置', href: '/domain/edit' },
      { label: '成员', href: '/domain/user' },
      { label: '角色', href: '/domain/role' },
      { label: '权限矩阵', href: '/domain/permission' },
      { label: '用户组', href: '/domain/group' },
      { label: '加入申请', href: '/domain/join_applications' },
    ],
  },
  {
    title: '系统',
    items: [
      { label: '仪表盘', href: '/manage/dashboard' },
      { label: '系统设置', href: '/manage/setting' },
      { label: '系统配置', href: '/manage/config' },
      { label: '脚本', href: '/manage/script' },
    ],
  },
];

export function ManageSidebar() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const domainId = searchParams.get('domainId');
  const activeLabel = SECTIONS.flatMap((section) => section.items).find(
    (item) => item.href === pathname,
  )?.label;
  const sections = SECTIONS.map((section) => (
    <div key={section.title}>
      <h3 className="mb-2 text-sm font-semibold">{section.title}</h3>
      <ul className="space-y-1">
        {section.items.map((item) => {
          const href =
            item.href && domainId && item.href.startsWith('/domain')
              ? `${item.href}?domainId=${encodeURIComponent(domainId)}`
              : item.href;
          const active = !!href && pathname === item.href;
          return (
            <li key={item.label}>
              {href ? (
                <Link
                  href={href}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'block rounded-md px-2 py-1.5 text-sm hover:bg-accent hover:text-accent-foreground',
                    active
                      ? 'bg-accent font-medium text-accent-foreground'
                      : 'text-muted-foreground',
                  )}
                >
                  {item.label}
                </Link>
              ) : (
                <span className="flex items-center justify-between rounded-md px-2 py-1.5 text-sm text-muted-foreground">
                  {item.label}
                  <span className="rounded bg-muted px-1.5 py-0.5 text-xs">待迁移</span>
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  ));
  return (
    <aside className="w-full shrink-0 md:w-56" aria-label="管理后台导航">
      <details key={pathname} className="group rounded-xl border bg-card md:hidden">
        <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between px-4 py-3 font-medium [&::-webkit-details-marker]:hidden">
          <span>{activeLabel ? `管理导航 · ${activeLabel}` : '管理导航'}</span>
          <ChevronDown className="h-4 w-4 text-muted-foreground transition-transform group-open:rotate-180" />
        </summary>
        <div className="space-y-6 border-t p-4">{sections}</div>
      </details>
      <div className="hidden space-y-6 rounded-xl border bg-card p-4 md:block">{sections}</div>
    </aside>
  );
}
