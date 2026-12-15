import { Skeleton } from '@/components/ui/skeleton';

/**
 * 站内消息加载骨架：左侧会话列表 + 右侧消息流，只画灰块、无假数据。
 */
export default function Loading() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-10" role="status" aria-label="加载中">
      <div className="mb-6 flex flex-wrap items-center gap-2">
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} className="h-8 w-20" />
        ))}
      </div>
      <div className="flex h-[640px] overflow-hidden rounded-lg border">
        <div className="w-64 shrink-0 space-y-3 border-r p-3">
          <Skeleton className="h-9 w-full" />
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="flex items-center gap-3">
              <Skeleton className="h-10 w-10 rounded-full" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="h-3 w-full" />
              </div>
            </div>
          ))}
        </div>
        <div className="flex-1 space-y-4 p-4">
          <Skeleton className="h-10 w-1/3" />
          <Skeleton className="h-10 w-1/2" />
          <Skeleton className="ml-auto h-10 w-2/5" />
          <Skeleton className="h-24 w-full" />
        </div>
      </div>
    </div>
  );
}
