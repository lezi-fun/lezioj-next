'use client';

import { useRef } from 'react';
import { flushSync } from 'react-dom';
import { useTheme } from 'next-themes';
import { Moon, Sun } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function ThemeToggle() {
  const { setTheme } = useTheme();
  const active = useRef<ViewTransition | null>(null);

  function toggle(button: HTMLButtonElement) {
    const root = document.documentElement;
    const change = () => setTheme(root.classList.contains('dark') ? 'light' : 'dark');
    // 连点时先结束旧快照，直接应用新选择，避免同一帧创建多层过渡。
    if (active.current) {
      active.current.skipTransition();
      flushSync(change);
      return;
    }
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      change();
      return;
    }
    if (!document.startViewTransition) {
      change();
      root.animate?.([{ opacity: 0.8 }, { opacity: 1 }], { duration: 180 });
      return;
    }

    // 键盘触发时没有鼠标坐标，也从主题按钮的中心展开。
    const rect = button.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    const transition = document.startViewTransition(() => flushSync(change));
    active.current = transition;
    transition.finished.then(() => {
      active.current = null;
    });
    transition.ready.then(
      () => {
        root.animate(
          {
            clipPath: [
              `circle(0px at ${x}px ${y}px)`,
              `circle(${Math.ceil(radius)}px at ${x}px ${y}px)`,
            ],
          },
          {
            pseudoElement: '::view-transition-new(root)',
            duration: 420,
            easing: 'cubic-bezier(0.22, 0.65, 0.25, 1)',
          },
        );
      },
      // 连续切换或页面跳转时浏览器会跳过前一次过渡，主题变更仍然生效。
      () => {},
    );
  }

  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label="切换深色 / 浅色"
      onClick={(event) => toggle(event.currentTarget)}
    >
      <Sun className="h-4 w-4 dark:hidden" />
      <Moon className="hidden h-4 w-4 dark:block" />
    </Button>
  );
}
