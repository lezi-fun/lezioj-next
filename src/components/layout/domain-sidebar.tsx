'use client';

import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * 域管理侧边导航：按 Hydro 原版 `domain_base.html` 的 DomainManage 分组
 * （`ui.ts` 注入顺序：Properties 家族在前，Access Control 家族在后）。
 * - Properties：域仪表盘（/domain/dashboard）、域设置（/domain/edit）、
 *   加入申请（/domain/join_applications）
 * - Access Control：角色（/domain/role）、成员（/domain/user）、
 *   权限矩阵（/domain/permission）、用户组（/domain/group）
 * `domainId` 查询参数会透传到各链接（多域下保持当前域）。
 */
const SECTIONS: { title: string; items: { label: string; href: string }[] }[] = [
  {
    title: '属性',
    items: [
      { label: '域仪表盘', href: '/domain/dashboard' },
      { label: '域设置', href: '/domain/edit' },
      { label: '加入申请', href: '/domain/join_applications' },
    ],
  },
  {
    title: '访问控制',
    items: [
      { label: '角色', href: '/domain/role' },
      { label: '成员', href: '/domain/user' },
      { label: '权限矩阵', href: '/domain/permission' },
      { label: '用户组', href: '/domain/group' },
    ],
  },
];

export function DomainSidebar() {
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
            domainId && domainId !== 'system'
              ? `${item.href}?domainId=${encodeURIComponent(domainId)}`
              : item.href;
          const active = pathname === item.href;
          return (
            <li key={item.label}>
              <Link
                href={href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'block rounded-md px-2 py-1.5 text-sm hover:bg-accent hover:text-accent-foreground',
                  active ? 'bg-accent font-medium text-accent-foreground' : 'text-muted-foreground',
                )}
              >
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  ));
  const systemLink = (
    <p className="text-xs text-muted-foreground">
      系统管理（题目/用户/脚本/配置）请走
      <Link href="/manage" className="mx-1 underline">
        管理后台
      </Link>
      。
    </p>
  );
  return (
    <aside className="w-full shrink-0 md:w-56" aria-label="域管理导航">
      <details key={pathname} className="group rounded-xl border bg-card md:hidden">
        <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between px-4 py-3 font-medium [&::-webkit-details-marker]:hidden">
          <span>{activeLabel ? `域管理导航 · ${activeLabel}` : '域管理导航'}</span>
          <ChevronDown className="h-4 w-4 text-muted-foreground transition-transform group-open:rotate-180" />
        </summary>
        <div className="space-y-6 border-t p-4">
          {sections}
          {systemLink}
        </div>
      </details>
      <div className="hidden space-y-6 rounded-xl border bg-card p-4 md:block">
        {sections}
        {systemLink}
      </div>
    </aside>
  );
}
