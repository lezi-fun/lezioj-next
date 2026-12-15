import { Suspense } from 'react';
import { ManageSidebar } from '@/components/layout/manage-sidebar';

/**
 * 管理后台布局：左侧管理侧栏（原版 ControlPanel / DomainManage 分组），
 * 右侧为各管理页内容。`/manage` 入口本身重定向到 `/manage/dashboard`。
 */
export default function ManageLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-10 md:flex-row">
      <Suspense>
        <ManageSidebar />
      </Suspense>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
