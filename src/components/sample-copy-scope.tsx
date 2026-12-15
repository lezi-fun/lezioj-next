'use client';

import { useCallback } from 'react';

/**
 * 样例代码块 Copy 按钮的客户端接管（事件委托）。
 *
 * 配对后的样例块在服务端 HTML 里带 `<button data-copy>`（见
 * `src/lib/markdown/samples.ts`）；点击时复制同一 `.sample-block`
 * 里 pre code 的纯文本，按钮短暂显示“已复制”后恢复。
 * 只处理 data-copy 点击，其他点击原样放行；复制失败时静默（不弹窗）。
 */
export function SampleCopyScope({ children }: { children: React.ReactNode }) {
  const onClick = useCallback((event: React.MouseEvent<HTMLDivElement>) => {
    const target = (event.target as HTMLElement).closest?.('[data-copy]');
    if (!target) return;
    const button = target as HTMLButtonElement;
    const code = button.closest('.sample-block')?.querySelector('pre code');
    if (!code) return;
    const text = code.textContent ?? '';
    const done = () => {
      const prev = button.textContent;
      button.textContent = '已复制';
      window.setTimeout(() => {
        button.textContent = prev;
      }, 1500);
    };
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(() => {});
    } else {
      // 极老浏览器回退：临时 textarea + execCommand。
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
        done();
      } catch {
        /* 复制失败时静默 */
      }
      document.body.removeChild(ta);
    }
  }, []);

  return <div onClick={onClick}>{children}</div>;
}
