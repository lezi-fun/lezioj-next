'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { bffFetch, HydroError, type ManageScript } from '@/lib/hydro';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/manage/confirm-dialog';

/**
 * 运行管理脚本（`POST /manage/script {id, args}`，通用 post，需 sudo）。
 * 脚本在 Hydro 侧以判题任务形式跑，结果进一条记录（成功回 `{rid}` 并跳
 * `/record/<rid>`）。`args` 是 JSON 字符串（默认 `'{}'`），各脚本的
 * 参数 Schema 见 `hydrooj/src/script/*.ts`（如 rating 要 `{domainId}`）。
 * 脚本都会改库，执行前先弹确认框。
 */
export function ScriptForm({ scripts }: { scripts: Record<string, ManageScript> }) {
  const router = useRouter();
  const entries = Object.entries(scripts).filter(([, s]) => !s.hidden);
  const [id, setId] = useState(entries[0]?.[0] ?? '');
  const [args, setArgs] = useState('{}');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run() {
    setSubmitting(true);
    setError(null);
    try {
      const result = await bffFetch<{ url?: string; rid?: string }>('manage/script', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ id, args }),
      });
      if (result.url) {
        window.location.assign(result.url);
      } else if (result.rid) {
        router.push(`/record/${result.rid}`);
      }
    } catch (e) {
      setError(e instanceof HydroError ? e.message : '运行失败，请检查网络后重试。');
    } finally {
      setSubmitting(false);
    }
  }

  if (entries.length === 0) {
    return <p className="text-sm text-muted-foreground">没有可用的管理脚本。</p>;
  }

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <label htmlFor="script-id" className="text-sm font-medium">
          脚本
        </label>
        <select
          id="script-id"
          value={id}
          onChange={(e) => setId(e.target.value)}
          className="w-full rounded-md border bg-background px-3 py-2 text-sm"
        >
          {entries.map(([scriptId, s]) => (
            <option key={scriptId} value={scriptId}>
              {scriptId}
              {s.description ? ` — ${s.description}` : ''}
            </option>
          ))}
        </select>
      </div>
      <div className="space-y-2">
        <label htmlFor="script-args" className="text-sm font-medium">
          参数（JSON）
        </label>
        <textarea
          id="script-args"
          value={args}
          onChange={(e) => setArgs(e.target.value)}
          rows={4}
          spellCheck={false}
          className="w-full rounded-md border bg-background px-3 py-2 font-mono text-sm"
        />
        <p className="text-xs text-muted-foreground">
          例如评级脚本：<code className="font-mono">{'{"domainId": "system"}'}</code>；
          清用户脚本：<code className="font-mono">{'{"uid": 123}'}</code>。
        </p>
      </div>
      {error && (
        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          运行失败：{error}
        </p>
      )}
      <ConfirmDialog
        title={`确认运行脚本 ${id}？`}
        description="脚本会在 Hydro 侧以判题任务形式执行并修改数据库，结果写入一条新记录。执行后请到记录详情页查看输出。"
        confirmLabel="确认运行"
        trigger={
          <Button disabled={submitting || !id}>{submitting ? '运行中……' : '运行脚本'}</Button>
        }
        onConfirm={run}
      />
    </div>
  );
}
