'use client';

import type { ReactNode } from 'react';
import { Presence } from '@radix-ui/react-presence';

// 退出时先停用交互，动画结束再卸载。没有动画时 Presence 立即卸载。
export function Reveal({ open, children }: { open: boolean; children: ReactNode }) {
  return (
    <Presence present={open}>
      <div className="oj-reveal" data-state={open ? 'open' : 'closed'} inert={!open}>
        <div className="flow-root min-h-0 min-w-0">{children}</div>
      </div>
    </Presence>
  );
}
