'use client';

import { useState } from 'react';
import { bffFetch, HydroError } from '@/lib/hydro';
import { Button } from '@/components/ui/button';

/**
 * 气球颜色配置（`contest_balloon.html` 的颜色配置区）。
 * 接线：`POST /contest/:tid/balloon`，`operation=set_color`，`{color}`（YAML 文本）。
 * 每题一行，形如 `1: {color: '#ff0000', name: '红色'}` 或 `1: '#ff0000'`；
 * 每题都必须有配置，否则 Hydro 报 `ValidationError('color')`。
 */
export function ContestBalloonColorForm({
  tid,
  initialColor,
  pids,
}: {
  tid: string;
  initialColor: string;
  pids: number[];
}) {
  const [color, setColor] = useState(initialColor);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    setSaved(false);
    try {
      await bffFetch<{ url?: string }>(`contest/${encodeURIComponent(tid)}/balloon`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ operation: 'set_color', color }),
      });
      setSaved(true);
    } catch (e) {
      setError(e instanceof HydroError ? e.message : '保存失败，请检查网络后重试。');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-2">
      <p className="text-sm text-muted-foreground">
        YAML 格式，每题一行（如 <code className="rounded bg-muted px-1">1: {'{color: "#ff0000", name: "红色"}'}</code>），
        {pids.length > 0 ? `共 ${pids.length} 道题（docId：${pids.join(', ')}），每题都必须有配置。` : '本场比赛暂无题目。'}
      </p>
      <textarea
        value={color}
        onChange={(e) => setColor(e.target.value)}
        rows={6}
        className="w-full rounded-md border bg-background px-3 py-2 font-mono text-sm"
        placeholder={'1: {color: "#ff0000", name: "红色"}\n2: {color: "#00ff00", name: "绿色"}'}
      />
      <Button type="submit" disabled={submitting}>
        {submitting ? '保存中……' : '保存颜色配置'}
      </Button>
      {saved ? <span className="text-sm text-green-600 dark:text-green-400">已保存。</span> : null}
      {error ? <p className="text-sm text-red-600 dark:text-red-400">{error}</p> : null}
    </form>
  );
}
