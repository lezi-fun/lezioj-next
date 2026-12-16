import Link from 'next/link';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { listPath } from '@/lib/navigation';

export interface PaginationProps {
  page: number;
  totalPages: number;
  basePath: string;
  query?: Record<string, string>;
  className?: string;
}

export function Pagination({ page, totalPages, basePath, query, className }: PaginationProps) {
  if (!totalPages || totalPages <= 1) return null;
  const href = (p: number) => listPath(basePath, query, p);
  const pages = [page - 1, page, page + 1].filter((p) => p >= 1 && p <= totalPages);
  return (
    <nav
      className={cn('flex flex-wrap items-center justify-center gap-1.5', className)}
      aria-label="分页"
    >
      {page > 1 ? (
        <Button asChild variant="outline" size="icon">
          <Link href={href(page - 1)} aria-label="上一页">
            <ChevronLeft />
          </Link>
        </Button>
      ) : (
        <Button disabled variant="outline" size="icon" aria-label="上一页">
          <ChevronLeft />
        </Button>
      )}
      {pages.map((p) => (
        <Button key={p} asChild variant={p === page ? 'default' : 'outline'} size="icon">
          {p === page ? <span aria-current="page">{p}</span> : <Link href={href(p)}>{p}</Link>}
        </Button>
      ))}
      {page < totalPages ? (
        <Button asChild variant="outline" size="icon">
          <Link href={href(page + 1)} aria-label="下一页">
            <ChevronRight />
          </Link>
        </Button>
      ) : (
        <Button disabled variant="outline" size="icon" aria-label="下一页">
          <ChevronRight />
        </Button>
      )}
      <span className="px-2 text-sm text-muted-foreground">共 {totalPages} 页</span>
    </nav>
  );
}
