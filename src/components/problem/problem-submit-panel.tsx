'use client';

import { useState } from 'react';
import { useSearchParams } from 'next/navigation';
import * as Dialog from '@radix-ui/react-dialog';
import { Code2 } from 'lucide-react';
import { SubmitForm } from '@/components/submit-form';
import { Button } from '@/components/ui/button';

export function ProblemSubmitPanel(props: {
  pid: string;
  langs: string[];
  defaultLang?: string;
  tid?: string;
}) {
  const params = useSearchParams();
  const [openedHere, setOpenedHere] = useState(false);
  const deepLink = params.get('submit') === '1';

  function changeOpen(open: boolean) {
    setOpenedHere(open);
    if (!open && deepLink) {
      const url = new URL(window.location.href);
      url.searchParams.delete('submit');
      window.history.replaceState(null, '', url);
    }
  }

  return (
    <Dialog.Root open={openedHere || deepLink} onOpenChange={changeOpen}>
      <Dialog.Trigger asChild>
        <Button type="button" className="min-h-11">
          <Code2 aria-hidden />
          提交代码
        </Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay
          data-oj-motion="overlay"
          className="fixed inset-0 z-50 bg-slate-950/35 backdrop-blur-[2px]"
        />
        <Dialog.Content
          data-oj-motion="submission"
          aria-describedby={undefined}
          className="fixed inset-x-0 bottom-0 z-50 max-h-[94dvh] overflow-y-auto overscroll-contain rounded-t-2xl bg-card pb-[env(safe-area-inset-bottom)] shadow-2xl outline-none md:inset-y-0 md:left-auto md:max-h-none md:w-[min(55vw,760px)] md:rounded-none"
        >
          <Dialog.Title className="sr-only">提交代码</Dialog.Title>
          <SubmitForm
            {...props}
            onClose={() => changeOpen(false)}
            className="min-h-full border-0 shadow-none"
          />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
