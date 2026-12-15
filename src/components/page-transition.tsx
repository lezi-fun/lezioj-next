'use client';

import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

/**
 * 设置组：组内各页共用同一个过渡 key，切换时不重播动画。
 *
 * 症状（2026-12-01 定位，见下）：设置页的标签栏（偏好设置/个人资料/
 * 域内资料/安全设置/我的域/站内消息/注销账号）不在共享 layout 里，而是写在各页
 * 组件内部；`PageTransition` 原来按完整 pathname 做 key，于是每点一次
 * 标签就整页重挂载、标签栏自己也跟着淡入上移重播一次；同时这些页是
 * 阻塞式动态页，切换时先出 loading.tsx 骨架——骨架包在刚重挂载的
 * `.page-enter` 里（`both` 填充，从 opacity 0 起播），骨架淡入 220ms
 * 后内容又硬切进来，读起来就是闪一下再抖一下。
 * 修法：组内切换共用一个 key，不重挂载、不重播；从站内其他地方第
 * 一次进设置组、或离开设置组时 key 变化，动画照常只播一次。
 * 顶栏 SiteHeader 本来就在 PageTransition 外面，不参与动画，不动。
 * 系统设了减弱动效（prefers-reduced-motion）时 CSS 直接关掉动画（不变）。
 */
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

/**
 * 页面切换过渡：按过渡 key 重新挂载内容区，播放轻微淡入 + 上移
 *（`globals.css` 的 `.page-enter` 动画，220ms）。同一路径下只换
 * searchParams（如列表翻页）不重播、不重挂载；设置组内切换标签/
 * 子页也不重播（key 不变）。
 *
 * 没用 React `<ViewTransition>`：官方指南要求把 wrapper 放进每个
 * page.tsx（放 layout 里 enter/exit 不触发），65 个页面逐个包成本
 * 高；淡入 + 上移这个效果用 CSS 动画在所有浏览器都一样，不需要
 * View Transitions API 的兼容回退。
 */
export function PageTransition({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? '/';
  return (
    <div key={transitionKeyForPath(pathname)} className="page-enter">
      {children}
    </div>
  );
}
