import { cn } from '@/lib/utils';

/**
 * 骨架占位块（shadcn 同款）：灰块 + 脉冲动画，只画占位，不含任何
 * 文字、数字或假数据。配合各路由段的 `loading.tsx` 使用。
 */
export function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div aria-hidden="true" className={cn('motion-safe:animate-pulse rounded-md bg-muted', className)} {...props} />;
}
