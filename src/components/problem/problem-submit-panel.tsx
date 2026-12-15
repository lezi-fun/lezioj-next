'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Code2 } from 'lucide-react';
import { SubmitForm } from '@/components/submit-form';
import { Button } from '@/components/ui/button';

export function ProblemSubmitPanel({
  pid,
  langs,
  defaultLang,
  tid,
}: {
  pid: string;
  langs: string[];
  defaultLang?: string;
  tid?: string;
}) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <>
      <Button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-controls={open ? 'problem-submit-panel' : undefined}
        className="min-h-11"
      >
        <Code2 className="mr-2 h-4 w-4" aria-hidden="true" />
        {open ? '关闭提交面板' : '提交代码'}
      </Button>
      {open && typeof document !== 'undefined'
        ? createPortal(
            <div
              className="fixed inset-0 z-50 bg-black/35 backdrop-blur-[1px]"
              onMouseDown={(event) => {
                if (event.target === event.currentTarget) setOpen(false);
              }}
            >
              <section
                id="problem-submit-panel"
                role="dialog"
                aria-modal="true"
                aria-label="提交代码"
                className="absolute inset-x-0 bottom-0 max-h-[92dvh] overflow-y-auto overscroll-contain rounded-t-2xl bg-background shadow-2xl md:inset-y-0 md:left-auto md:right-0 md:h-full md:max-h-none md:w-[min(44vw,680px)] md:rounded-none md:border-l"
              >
                <SubmitForm
                  pid={pid}
                  langs={langs}
                  defaultLang={defaultLang}
                  tid={tid}
                  onClose={() => setOpen(false)}
                  className="min-h-full rounded-none border-0 shadow-none"
                />
              </section>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
