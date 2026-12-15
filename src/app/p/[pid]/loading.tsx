import { ProblemDetailSkeleton } from '@/components/loading-skeletons';

/**
 * 路由切换 loading 边界：先出骨架占位（灰块，无假数据），不等
 * BFF 到 Hydro 的往返，避免切换时白屏。
 */
export default function Loading() {
  return <ProblemDetailSkeleton />;
}
