'use client';

import { usePathname } from 'next/navigation';
import { useLayoutEffect, useRef, type ReactNode } from 'react';

// 个人设置各页共用一个布局，切换页签时保持导航位置。
const SETTINGS_GROUP_PREFIXES = [
  '/home/settings',
  '/home/security',
  '/home/domain',
  '/home/messages',
  '/user/delete',
];

/**
 * 过渡动画的 React key：设置组内统一返回 `'settings'`，其余返回原 pathname。
 * 纯函数（可单测）：只换 searchParams 时 `usePathname()` 本来就不变，
 * 这里不处理 searchParams。
 */
export function transitionKeyForPath(pathname: string): string {
  const path = pathname.split('?')[0];
  for (const prefix of SETTINGS_GROUP_PREFIXES) {
    if (path === prefix || path.startsWith(`${prefix}/`)) return 'settings';
  }
  return pathname;
}

// 动画作用于已有容器。改变容器的 React key 会重建整个路由树，
// 令返回页面时的缓存、表单状态和 404 边界一起重置。
export function PageTransition({ children }: { children: ReactNode }) {
  const group = transitionKeyForPath(usePathname() ?? '/');
  const container = useRef<HTMLDivElement>(null);
  const previous = useRef(group);

  useLayoutEffect(() => {
    if (previous.current === group) return;
    previous.current = group;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const animation = container.current?.animate?.(
      [
        { opacity: 0.55, transform: 'translateY(6px)' },
        { opacity: 1, transform: 'none' },
      ],
      { duration: 180, easing: 'ease-out' },
    );
    return () => animation?.cancel();
  }, [group]);

  return <div ref={container}>{children}</div>;
}
