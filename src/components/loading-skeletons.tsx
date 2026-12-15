import { Skeleton } from '@/components/ui/skeleton';

/**
 * 各路由段 `loading.tsx` 共用的骨架排版：只画灰块占位，绝不放假
 * 数据、假标题、假数字。排版与对应页面的真实布局一致（容器宽度、
 * 标题/筛选栏/表格/卡片的大致结构），切换时先出骨架、不白屏。
 *
 * 每个骨架根节点带 `role="status"` + 读屏文案“加载中”，不影响视觉。
 */

function Status({ children }: { children: React.ReactNode }) {
  return (
    <div role="status" aria-label="加载中">
      <span className="sr-only">加载中…</span>
      {children}
    </div>
  );
}

/** 列表页通用头：标题 + 一行筛选栏（搜索框 + 按钮）。 */
function ListHeader() {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-9 w-24" />
      </div>
      <div className="flex flex-wrap gap-2">
        <Skeleton className="h-9 flex-1 sm:max-w-xs" />
        <Skeleton className="h-9 w-20" />
        <Skeleton className="h-9 w-20" />
      </div>
    </div>
  );
}

/** 表格骨架：表头 + 若干行（默认 8 行）。 */
function TableBlock({ rows = 8 }: { rows?: number }) {
  return (
    <div className="space-y-2 rounded-lg border p-4">
      <div className="flex gap-4 border-b pb-3">
        <Skeleton className="h-4 w-16" />
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-4 w-20" />
        <Skeleton className="h-4 w-20" />
      </div>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-4 border-b py-3 last:border-0">
          <Skeleton className="h-4 w-12" />
          <Skeleton className="h-4 flex-1" />
          <Skeleton className="h-4 w-16" />
          <Skeleton className="h-4 w-16" />
        </div>
      ))}
    </div>
  );
}

/** 列表行骨架（讨论/域列表等非表格列表）：标题 + 附言。 */
function RowsBlock({ rows = 8 }: { rows?: number }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="rounded-lg border p-4">
          <Skeleton className="h-5 w-2/3" />
          <Skeleton className="mt-2 h-4 w-1/3" />
        </div>
      ))}
    </div>
  );
}

/** 详情页通用头：标题 + 元信息行 + 操作按钮。 */
function DetailHeader() {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <Skeleton className="h-8 w-72" />
        <Skeleton className="h-9 w-24" />
      </div>
      <Skeleton className="h-4 w-96 max-w-full" />
    </div>
  );
}

/** 居中窄卡片表单骨架（登录/注册/新建/编辑/设置等）。 */
function FormCard({ fields = 4 }: { fields?: number }) {
  return (
    <div className="mx-auto max-w-md px-4 py-10">
      <div className="space-y-6 rounded-lg border p-6">
        <div className="space-y-2">
          <Skeleton className="h-7 w-24" />
          <Skeleton className="h-4 w-64 max-w-full" />
        </div>
        {Array.from({ length: fields }).map((_, i) => (
          <div key={i} className="space-y-2">
            <Skeleton className="h-4 w-20" />
            <Skeleton className="h-9 w-full" />
          </div>
        ))}
        <Skeleton className="h-10 w-full" />
      </div>
    </div>
  );
}

/** 首页：标题 + 栏目卡片网格。 */
export function HomeSkeleton() {
  return (
    <Status>
      <div className="mx-auto max-w-6xl px-4 py-10">
        <div className="mb-8 space-y-2">
          <Skeleton className="h-9 w-32" />
          <Skeleton className="h-4 w-96 max-w-full" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="space-y-3 rounded-lg border p-6">
              <Skeleton className="h-5 w-16" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-2/3" />
            </div>
          ))}
        </div>
      </div>
    </Status>
  );
}

/** 列表（表格型）：题目 / 记录 / 排名 / 题目管理 / 域用户 / 榜单 / 文件等。 */
export function ListTableSkeleton() {
  return (
    <Status>
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-10">
        <ListHeader />
        <TableBlock />
        <div className="flex justify-center gap-2">
          <Skeleton className="h-9 w-9" />
          <Skeleton className="h-9 w-9" />
          <Skeleton className="h-9 w-9" />
          <Skeleton className="h-9 w-9" />
        </div>
      </div>
    </Status>
  );
}

/** 列表（卡片型）：比赛 / 作业 / 训练。 */
export function CardsListSkeleton() {
  return (
    <Status>
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-10">
        <ListHeader />
        <div className="grid gap-4 sm:grid-cols-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="space-y-3 rounded-lg border p-6">
              <Skeleton className="h-6 w-2/3" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-1/2" />
              <div className="flex justify-between pt-2">
                <Skeleton className="h-9 w-24" />
                <Skeleton className="h-4 w-16" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </Status>
  );
}

/** 列表（行型）：讨论 / 域列表 / 澄清 / 队伍等。 */
export function ListRowsSkeleton() {
  return (
    <Status>
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-10">
        <ListHeader />
        <RowsBlock />
      </div>
    </Status>
  );
}

/** 详情页通用：标题 + 元信息 + 大内容块 + 侧栏卡片。 */
export function DetailSkeleton() {
  return (
    <Status>
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-10">
        <DetailHeader />
        <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
          <div className="space-y-4 rounded-lg border p-6">
            <Skeleton className="h-5 w-48" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-5/6" />
            <Skeleton className="h-32 w-full" />
            <Skeleton className="h-4 w-3/4" />
          </div>
          <div className="space-y-4">
            <div className="space-y-3 rounded-lg border p-4">
              <Skeleton className="h-5 w-24" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-2/3" />
            </div>
            <div className="space-y-3 rounded-lg border p-4">
              <Skeleton className="h-5 w-24" />
              <Skeleton className="h-9 w-full" />
            </div>
          </div>
        </div>
      </div>
    </Status>
  );
}

/** 题目详情：标题 + 标签行 + 题面卡片 + 样例块 + 提交按钮条。 */
export function ProblemDetailSkeleton() {
  return (
    <Status>
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-10">
        <DetailHeader />
        <div className="space-y-4 rounded-lg border p-6">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-5/6" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-2/3" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2 rounded-lg border p-4">
            <Skeleton className="h-5 w-20" />
            <Skeleton className="h-24 w-full" />
          </div>
          <div className="space-y-2 rounded-lg border p-4">
            <Skeleton className="h-5 w-20" />
            <Skeleton className="h-24 w-full" />
          </div>
        </div>
        <div className="flex gap-2">
          <Skeleton className="h-10 w-28" />
          <Skeleton className="h-10 w-24" />
        </div>
      </div>
    </Status>
  );
}

/** 提交记录详情：标题 + 判题状态条 + 测点网格。 */
export function RecordDetailSkeleton() {
  return (
    <Status>
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-10">
        <DetailHeader />
        <div className="space-y-2 rounded-lg border p-4">
          <Skeleton className="h-6 w-full" />
          <Skeleton className="h-4 w-1/2" />
        </div>
        <div className="grid grid-cols-4 gap-3 sm:grid-cols-5">
          {Array.from({ length: 10 }).map((_, i) => (
            <Skeleton key={i} className="h-16 w-full" />
          ))}
        </div>
        <div className="space-y-2 rounded-lg border p-4">
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-3/4" />
        </div>
      </div>
    </Status>
  );
}

/** 讨论详情：标题 + 正文卡片 + 评论区。 */
export function PostDetailSkeleton() {
  return (
    <Status>
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-10">
        <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
          <div className="space-y-6">
            <div className="space-y-4 rounded-lg border p-6">
              <div className="flex items-center gap-3">
                <Skeleton className="h-10 w-10 rounded-full" />
                <div className="space-y-2">
                  <Skeleton className="h-4 w-24" />
                  <Skeleton className="h-3 w-32" />
                </div>
              </div>
              <Skeleton className="h-7 w-3/4" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-5/6" />
              <Skeleton className="h-32 w-full" />
            </div>
            <div className="space-y-4 rounded-lg border p-6">
              <Skeleton className="h-5 w-24" />
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="space-y-2 border-t pt-4">
                  <Skeleton className="h-4 w-32" />
                  <Skeleton className="h-4 w-full" />
                  <Skeleton className="h-4 w-2/3" />
                </div>
              ))}
            </div>
          </div>
          <div className="space-y-3 rounded-lg border p-4">
            <Skeleton className="h-5 w-24" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-2/3" />
          </div>
        </div>
      </div>
    </Status>
  );
}

/** 用户主页：头像 + 名字 + 数据行 + 内容卡片。 */
export function ProfileSkeleton() {
  return (
    <Status>
      <div className="mx-auto max-w-6xl px-4 py-10">
        <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
          <div className="space-y-6">
            <div className="flex flex-wrap items-center gap-4 rounded-lg border p-6">
              <Skeleton className="h-16 w-16 rounded-full" />
              <div className="space-y-2">
                <Skeleton className="h-7 w-40" />
                <Skeleton className="h-4 w-56 max-w-full" />
              </div>
            </div>
            <div className="space-y-3 rounded-lg border p-6">
              <Skeleton className="h-5 w-32" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-3/4" />
            </div>
          </div>
          <div className="space-y-3 rounded-lg border p-4">
            <Skeleton className="h-5 w-24" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-2/3" />
          </div>
        </div>
      </div>
    </Status>
  );
}

/** 仪表盘：统计卡片行 + 表格。 */
export function DashboardSkeleton() {
  return (
    <Status>
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-10">
        <Skeleton className="h-8 w-48" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="space-y-2 rounded-lg border p-4">
              <Skeleton className="h-4 w-20" />
              <Skeleton className="h-7 w-16" />
            </div>
          ))}
        </div>
        <TableBlock rows={5} />
      </div>
    </Status>
  );
}

/** 表单页：登录/注册/新建/编辑/设置/配置/找回等（居中窄卡片）。 */
export function FormSkeleton({ fields = 4 }: { fields?: number }) {
  return (
    <Status>
      <FormCard fields={fields} />
    </Status>
  );
}
