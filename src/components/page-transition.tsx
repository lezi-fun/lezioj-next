'use client';

import { usePathname, useSearchParams } from 'next/navigation';
import { useLayoutEffect, useRef } from 'react';
import { routeMotion, type Visit } from '@/lib/motion';

// 只观察导航，不拦截链接、不等待动画，也不给路由子树换 key。
// 表单草稿、Monaco 和实时判题订阅都由原来的路由生命周期管理。
export function PageTransition() {
  const path = usePathname();
  const params = new URLSearchParams(useSearchParams());
  // 关闭深链打开的提交面板时只播放面板动画。
  params.delete('submit');
  const search = params.toString();
  const lastVisit = useRef<Visit | null>(null);

  useLayoutEffect(() => {
    const { navigation } = window as Window & { navigation?: { currentEntry?: { index: number } } };
    const current = { path, search, index: navigation?.currentEntry?.index };
    const motion = routeMotion(lastVisit.current, current);
    lastVisit.current = current;
    const content = document.getElementById('page-content');
    if (!content?.animate) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    let animation: Animation | undefined;

    if (motion && !reduced.matches) {
      const fade = motion === 'fade';
      const distance = Math.min(32, Math.max(16, window.innerWidth * 0.032));
      const x = motion === 'back' ? -distance : distance;
      animation = content.animate(
        [
          { opacity: fade ? 0.7 : 0.32, transform: fade ? 'none' : `translateX(${x}px)` },
          { opacity: 1, transform: 'none' },
        ],
        { duration: fade ? 155 : 280, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' },
      );
    }

    // 点击后先给出离场反馈，路由提交时由入场动画接手。
    // 如果请求取消或响应较慢，动画自行复原，旧页仍可操作。
    const leave = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        reduced.matches ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey
      )
        return;
      const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
      if (
        !(link instanceof HTMLAnchorElement) ||
        link.hasAttribute('download') ||
        (link.target && link.target !== '_self') ||
        link.origin !== location.origin
      )
        return;
      const next = routeMotion(current, { path: link.pathname, search: link.search.slice(1) });
      if (!next || next === 'fade') return;
      animation?.cancel();
      animation = content.animate(
        [
          { opacity: 1, transform: 'none' },
          { opacity: 0.75, transform: `translateX(${next === 'back' ? 8 : -8}px)`, offset: 0.28 },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 400, easing: 'ease-out' },
      );
    };
    document.addEventListener('click', leave, true);
    return () => {
      document.removeEventListener('click', leave, true);
      animation?.cancel();
    };
  }, [path, search]);

  return null;
}
