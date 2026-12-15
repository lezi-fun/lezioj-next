'use client';

import { useState, type ReactNode } from 'react';
import { bffFetch, HydroError } from '@/lib/hydro';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/manage/confirm-dialog';

/**
 * 通用写操作按钮（比赛/作业/训练共用）：经同源 BFF 向 Hydro 发 POST。
 *
 * 接线：`bffFetch(path, {method: 'POST', body: JSON.stringify(body)})`，
 * body 里含 `operation`（Hydro 按它分发到 `postXxx`）；BFF 已删掉
 * `Referer`（否则 Hydro 的 POST Referer host 校验会 403）。
 * 成功回 `{url}` 时整页跳转（Hydro `back()` / `redirect` 在 JSON 模式
 * 下就是 200 + `{url}`，不是 302）；失败回显 Hydro 的 `{error}`。
 *
 * 注意：生产实交验证留待测试域，不要在生产上实交。危险操作（删比赛/
 * 删作业/删训练、系统重启等）不走这个按钮，走 `DangerousAction`
 *（确认后不发请求）。
 */
export function PostActionButton({
  path,
  body,
  label,
  confirm,
  variant = 'outline',
  disabled = false,
  className,
}: {
  /** BFF 路径（不带 `/api/hydro/` 前缀），如 `contest/<tid>`。 */
  path: string;
  /** POST 的 JSON 体（含 `operation`）。 */
  body: Record<string, unknown>;
  label: string;
  /** 有值时先弹确认框再发请求。 */
  confirm?: { title: string; description: ReactNode };
  variant?: 'default' | 'outline' | 'destructive' | 'secondary' | 'ghost' | 'link';
  disabled?: boolean;
  className?: string;
}) {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run() {
    setSubmitting(true);
    setError(null);
    try {
      const result = await bffFetch<{ url?: string }>(path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(body),
      });
      if (result.url) {
        window.location.assign(result.url);
      } else {
        window.location.reload();
      }
    } catch (e) {
      setError(e instanceof HydroError ? e.message : '操作失败，请检查网络后重试。');
    } finally {
      setSubmitting(false);
    }
  }

  const button = (
    <Button variant={variant} disabled={disabled || submitting} onClick={run} className={className}>
      {submitting ? '执行中……' : label}
    </Button>
  );

  return (
    <span className="inline-flex flex-col items-start gap-1">
      {confirm ? (
        <ConfirmDialog
          title={confirm.title}
          description={confirm.description}
          trigger={button}
          onConfirm={run}
        />
      ) : (
        button
      )}
      {error ? <span className="text-sm text-red-600 dark:text-red-400">{error}</span> : null}
    </span>
  );
}
