'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { Menu, X } from 'lucide-react';
import { Button } from '@/components/ui/button';

/**
 * 手机端汉堡菜单：顶栏第一行只留 Logo、主题切换和这个按钮；导航项与
 * 用户操作收进下拉面板（`children`，服务端渲染后传进来）。
 * 面板用 absolute 挂在 sticky 的 header 下沿、可滚动；点面板里的
 * 链接后自动收起，Esc 也收起。只在 md 以下渲染（lg:hidden），
 * 桌面端布局不动。
 */
export function MobileMenu({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-expanded={open}
        aria-controls="mobile-main-menu"
        aria-label={open ? '关闭菜单' : '打开菜单'}
        onClick={() => setOpen((v) => !v)}
      >
        {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
      </Button>
      <div
        id="mobile-main-menu"
        aria-hidden={!open}
        inert={!open}
        className={`absolute inset-x-0 top-full z-50 max-h-[calc(100dvh-3.5rem)] overflow-y-auto border-b bg-background px-4 py-2 shadow-lg transition-[opacity,transform,visibility] duration-200 ease-out motion-reduce:transition-none lg:hidden ${
          open
            ? 'visible translate-y-0 opacity-100'
            : 'invisible pointer-events-none -translate-y-2 opacity-0'
        }`}
        onClick={(e) => {
          // 点面板里的链接后自动收起（登出是按钮，走自己的提交流程）。
          if ((e.target as HTMLElement).closest('a')) setOpen(false);
        }}
      >
        {children}
      </div>
    </>
  );
}
