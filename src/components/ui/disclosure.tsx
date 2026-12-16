import type { ComponentPropsWithoutRef, ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

type DisclosureProps = ComponentPropsWithoutRef<'details'> & {
  summary: ReactNode;
  summaryClassName?: string;
};

// ::details-content 的网格始终只有一个可收缩的子项，内边距、表格和表单都放在里面。
export function Disclosure({
  summary,
  summaryClassName,
  className,
  children,
  ...props
}: DisclosureProps) {
  return (
    <details className={cn('oj-disclosure', className)} {...props}>
      <summary
        className={cn('flex items-center justify-between gap-3 font-medium', summaryClassName)}
      >
        {summary}
        <ChevronDown className="oj-chevron shrink-0 text-muted-foreground" size={17} aria-hidden />
      </summary>
      <div className="flow-root min-h-0 min-w-0">{children}</div>
    </details>
  );
}
