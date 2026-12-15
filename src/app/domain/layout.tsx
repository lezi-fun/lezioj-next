import { Suspense } from 'react';
import { DomainSidebar } from '@/components/layout/domain-sidebar';

/**
 * 域管理布局：左侧域管理侧栏（原版 `domain_base.html` 的 DomainManage 分组：
 * Properties / Access Control），右侧为各域管理页内容。
 */
export default function DomainLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-10 md:flex-row">
      <Suspense>
        <DomainSidebar />
      </Suspense>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
