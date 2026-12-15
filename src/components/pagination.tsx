import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export interface PaginationProps {
  page: number;
  totalPages: number;
  /** 列表页基础路径，页码以 `?page=` 拼在后面。 */
  basePath: string;
  /** 翻页时要保留的其他查询参数（如题目列表的 q/sort），不含 page。 */
  query?: Record<string, string>;
  className?: string;
}

/** 表格分页组件：题目列表、记录列表、比赛列表等共用。 */
export function Pagination({ page, totalPages, basePath, query, className }: PaginationProps) {
  if (totalPages <= 1) return null;
  const href = (p: number) => {
    const params = new URLSearchParams(query ?? {});
    params.set('page', String(p));
    return `${basePath}?${params.toString()}`;
  };
  const windowPages = [page - 1, page, page + 1].filter((p) => p >= 1 && p <= totalPages);
  return (
    <nav className={cn('flex flex-wrap items-center gap-1', className)} aria-label="分页">
      <Button asChild variant="outline" size="sm" disabled={page <= 1}>
        <Link href={href(page - 1)} aria-disabled={page <= 1}>
          上一页
        </Link>
      </Button>
      {windowPages.map((p) => (
        <Button key={p} asChild variant={p === page ? 'default' : 'outline'} size="sm">
          <Link href={href(p)} aria-current={p === page ? 'page' : undefined}>
            {p}
          </Link>
        </Button>
      ))}
      <span className="px-2 text-sm text-muted-foreground">/ 共 {totalPages} 页</span>
      <Button asChild variant="outline" size="sm" disabled={page >= totalPages}>
        <Link href={href(page + 1)} aria-disabled={page >= totalPages}>
          下一页
        </Link>
      </Button>
    </nav>
  );
}
