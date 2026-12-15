'use client';

import { useCallback, useState } from 'react';
import Link from 'next/link';
import { bffFetch, HydroError, type ContestPrintTask, type HydroUser } from '@/lib/hydro';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

/**
 * 打印任务面板（`contest_print.html` + `ContestPrintHandler` 的任务接口）。
 *
 * - 任务列表：`POST /contest/:tid/print`，`operation=get_print_task`，回 `{tasks, udict}`
 *   （管理员看全部任务，选手只看自己的；GET 只回 `{tdoc}`，列表必须另调本接口）。
 * - 提交任务：`POST /contest/:tid/print`，无 operation，`{title, content}`（内容 ≤1MB，每小时限 60 次）。
 * - 分配任务：`operation=allocate_print_task`，回 `{task, udoc}`（取最早一条待打印任务）。
 * - 更新状态：`operation=update_print_task`，`{taskId, status: 'printed' | 'pending'}`。
 * 打印本页走浏览器 `window.print()`（原版打印页同款）。
 */
export function ContestPrintPanel({
  tid,
  isAdmin,
  canSubmit,
  initialTasks,
  initialUdict,
}: {
  tid: string;
  /** 题主或 PERM_EDIT_CONTEST：可看全部任务、分配与改状态。 */
  isAdmin: boolean;
  /** 已参赛且比赛进行中：可提交打印任务。 */
  canSubmit: boolean;
  /** 服务端首屏取到的任务（`POST get_print_task` 的结果，避免客户端 useEffect 里 setState）。 */
  initialTasks: ContestPrintTask[];
  initialUdict: Record<string, HydroUser>;
}) {
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [tasks, setTasks] = useState<ContestPrintTask[]>(initialTasks);
  const [udict, setUdict] = useState<Record<string, HydroUser>>(initialUdict);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadTasks = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await bffFetch<{ tasks: ContestPrintTask[]; udict?: Record<string, HydroUser> }>(
        `contest/${encodeURIComponent(tid)}/print`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ operation: 'get_print_task' }),
        },
      );
      setTasks(result.tasks ?? []);
      setUdict(result.udict ?? {});
    } catch (e) {
      setError(e instanceof HydroError ? e.message : '打印任务加载失败，请检查网络后重试。');
    } finally {
      setLoading(false);
    }
  }, [tid]);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!content.trim()) return;
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      await bffFetch<{ url?: string }>(`contest/${encodeURIComponent(tid)}/print`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ title, content }),
      });
      setNotice('打印任务已提交。');
      setTitle('');
      setContent('');
      loadTasks();
    } catch (e) {
      setError(e instanceof HydroError ? e.message : '提交失败，请检查网络后重试。');
    } finally {
      setSubmitting(false);
    }
  }

  async function allocate() {
    setError(null);
    setNotice(null);
    try {
      const result = await bffFetch<{ task?: ContestPrintTask | null; udoc?: HydroUser }>(
        `contest/${encodeURIComponent(tid)}/print`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ operation: 'allocate_print_task' }),
        },
      );
      if (result.task) {
        setNotice(`已分配任务「${result.task.title}」（${result.udoc?.uname ?? `用户 ${result.task.owner}`}）。`);
      } else {
        setNotice('暂无待打印任务。');
      }
      loadTasks();
    } catch (e) {
      setError(e instanceof HydroError ? e.message : '分配失败，请检查网络后重试。');
    }
  }

  async function updateStatus(taskId: string, status: 'printed' | 'pending') {
    setError(null);
    try {
      await bffFetch<{ success?: boolean }>(`contest/${encodeURIComponent(tid)}/print`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ operation: 'update_print_task', taskId, status }),
      });
      loadTasks();
    } catch (e) {
      setError(e instanceof HydroError ? e.message : '更新失败，请检查网络后重试。');
    }
  }

  return (
    <div className="space-y-6">
      {canSubmit ? (
        <form onSubmit={onSubmit} className="space-y-3">
          <div className="space-y-1">
            <label htmlFor="print-title" className="text-sm font-medium">
              标题
            </label>
            <Input id="print-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="打印任务标题（可空）" />
          </div>
          <div className="space-y-1">
            <label htmlFor="print-content" className="text-sm font-medium">
              内容
            </label>
            <textarea
              id="print-content"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              required
              rows={6}
              className="w-full rounded-md border bg-background px-3 py-2 font-mono text-sm"
              placeholder="要打印的代码或文字（≤1MB）……"
            />
          </div>
          <Button type="submit" disabled={submitting || !content.trim()}>
            {submitting ? '提交中……' : '提交打印任务'}
          </Button>
          {notice ? <p className="text-sm text-green-600 dark:text-green-400">{notice}</p> : null}
        </form>
      ) : (
        <p className="text-sm text-muted-foreground">只有已参赛且比赛进行中的选手才能提交打印任务。</p>
      )}

      <div>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <h2 className="font-medium">打印任务（{tasks.length} 个）</h2>
          <Button type="button" variant="outline" size="sm" onClick={loadTasks} disabled={loading}>
            刷新
          </Button>
          {isAdmin ? (
            <Button type="button" variant="outline" size="sm" onClick={allocate}>
              分配下一条任务
            </Button>
          ) : null}
          <Button type="button" variant="outline" size="sm" onClick={() => window.print()}>
            打印本页
          </Button>
        </div>
        {loading ? (
          <p className="text-sm text-muted-foreground">加载中……</p>
        ) : tasks.length === 0 ? (
          <p className="text-sm text-muted-foreground">暂无打印任务。</p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-muted-foreground">
                <th className="px-2 py-2 font-medium">标题</th>
                <th className="px-2 py-2 font-medium">提交者</th>
                <th className="px-2 py-2 font-medium">状态</th>
                {isAdmin ? <th className="px-2 py-2 font-medium">操作</th> : null}
              </tr>
            </thead>
            <tbody>
              {tasks.map((task) => {
                const user = udict[String(task.owner)];
                return (
                  <tr key={task._id} className="border-b last:border-b-0">
                    <td className="px-2 py-2">{task.title || '(无标题)'}</td>
                    <td className="px-2 py-2">
                      {user ? (
                        <Link href={`/user/${user._id}`} className="hover:underline">
                          {user.uname}
                        </Link>
                      ) : (
                        `用户 ${task.owner}`
                      )}
                    </td>
                    <td className="px-2 py-2">{task.status === 1 ? '已打印' : '待打印'}</td>
                    {isAdmin ? (
                      <td className="px-2 py-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => updateStatus(task._id, task.status === 1 ? 'pending' : 'printed')}
                        >
                          {task.status === 1 ? '改回待打印' : '标记已打印'}
                        </Button>
                      </td>
                    ) : null}
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
        {error ? <p className="mt-2 text-sm text-red-600 dark:text-red-400">{error}</p> : null}
      </div>
    </div>
  );
}
