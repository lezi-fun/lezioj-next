'use client';

import { useState, type ReactNode } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Menu, X } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function MobileMenu({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="打开菜单"
          className="lg:hidden"
        >
          <Menu />
        </Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay
          data-oj-motion="overlay"
          className="fixed inset-0 z-50 bg-slate-950/35 backdrop-blur-[2px]"
        />
        <Dialog.Content
          data-oj-motion="navigation"
          aria-describedby={undefined}
          className="fixed inset-x-0 top-0 z-50 mx-auto max-h-[95dvh] max-w-xl overflow-auto rounded-b-2xl bg-card px-4 pb-4 shadow-xl outline-none"
          onClick={(event) => {
            if ((event.target as Element).closest('a')) setOpen(false);
          }}
        >
          <div className="flex h-16 items-center justify-between">
            <Dialog.Title className="font-semibold">站点导航</Dialog.Title>
            <Dialog.Close asChild>
              <Button variant="ghost" size="icon" aria-label="关闭菜单">
                <X />
              </Button>
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
