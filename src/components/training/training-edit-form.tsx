'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { bffFetch, HydroError, type TrainingDoc } from '@/lib/hydro';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DangerousAction } from '@/components/manage/dangerous-action';

/** 原版默认 DAG 模板（`partials/training_default.json`）。 */
export const DEFAULT_TRAINING_DAG = `[
  {
    "_id": 1,
    "title": "最初的最初 - A+B Problem",
    "requireNids": [],
    "pids": ["P1000"]
  },
  {
    "_id": 2,
    "title": "最初的进阶",
    "requireNids": [1],
    "pids": [2, 3]
  }
]`;

/**
 * 新建/编辑训练表单（`training_edit.html` 1:1）。
 *
 * 接线：`POST /training/create` 或 `POST /training/:tid/edit`
 * （通用 post，无 operation；`TrainingEditHandler.post`）。
 * 字段：title / pin（置顶等级，改动须 `PERM_PIN_TRAINING`）/
 * content（简介纯文本）/ description（Markdown 说明）/ dag（JSON 字符串，
 * 节点 `{_id, title, requireNids: number[], pids: number[]}`，`_id` 唯一、
 * 每节点至少 1 题、前置 nid 必须存在；题号可用 P1000 形式或 docId 数字，
 * Hydro 会解析成 docId）。成功回 `{tid, url: "/training/<tid>"}`；
 * 删除走 `DangerousAction`（确认后不实交，待测试域验证后再启用）。
 */
export function TrainingEditForm({
  mode,
  tid,
  tdoc,
  dag: initialDag,
}: {
  mode: 'create' | 'edit';
  tid?: string;
  tdoc?: TrainingDoc;
  dag?: string;
}) {
  const [title, setTitle] = useState(tdoc?.title ?? '');
  const [pin, setPin] = useState(String(tdoc?.pin ?? 0));
  const [content, setContent] = useState(tdoc?.content ?? '');
  const [description, setDescription] = useState(tdoc?.description ?? '');
  const [dag, setDag] = useState(initialDag ?? DEFAULT_TRAINING_DAG);
  const [submitting, setSubmitting] = useState(false);
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      JSON.parse(dag);
      const path = mode === 'create' ? 'training/create' : `training/${encodeURIComponent(tid ?? '')}/edit`;
      const result = await bffFetch<{ url?: string; tid?: string }>(path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          title,
          content,
          dag,
          pin: Number(pin) || 0,
          description,
        }),
      });
      if (result.url) router.push(result.url);
      else if (result.tid) router.push(`/training/${result.tid}`);
      else router.push('/training');
    } catch (e) {
      setError(
        e instanceof HydroError
          ? e.message
          : e instanceof SyntaxError
            ? 'DAG 不是合法 JSON，请检查格式。'
            : '保存失败，请检查网络后重试。',
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1">
          <label htmlFor="training-title" className="text-sm font-medium">
            标题
          </label>
          <Input id="training-title" value={title} onChange={(e) => setTitle(e.target.value)} required />
        </div>
        <div className="space-y-1">
          <label htmlFor="training-pin" className="text-sm font-medium">
            置顶等级（0 不置顶；改动须置顶权限）
          </label>
          <Input id="training-pin" value={pin} onChange={(e) => setPin(e.target.value)} inputMode="numeric" />
        </div>
      </div>
      <div className="space-y-1">
        <label htmlFor="training-content" className="text-sm font-medium">
          简介（纯文本，显示在列表页）
        </label>
        <textarea
          id="training-content"
          value={content}
          onChange={(e) => setContent(e.target.value)}
          rows={3}
          className="w-full rounded-md border bg-background px-3 py-2 text-sm"
        />
      </div>
      <div className="space-y-1">
        <label htmlFor="training-description" className="text-sm font-medium">
          说明（Markdown，显示在详情页）
        </label>
        <textarea
          id="training-description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={6}
          className="w-full rounded-md border bg-background px-3 py-2 text-sm"
        />
      </div>
      <div className="space-y-1">
        <label htmlFor="training-dag" className="text-sm font-medium">
          训练节点（DAG，JSON）
        </label>
        <textarea
          id="training-dag"
          value={dag}
          onChange={(e) => setDag(e.target.value)}
          rows={16}
          spellCheck={false}
          className="w-full rounded-md border bg-background px-3 py-2 font-mono text-sm"
        />
        <p className="text-xs text-muted-foreground">
          每节点：`_id`（唯一数字）、`title`（第一行为节标题，第二行为副标题）、
          `requireNids`（须先完成的前置节点）、`pids`（题目，至少 1 题）。
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={submitting}>
          {submitting ? '保存中……' : mode === 'create' ? '创建训练' : '保存修改'}
        </Button>
        {mode === 'edit' && tid ? (
          <DangerousAction
            label="删除训练"
            confirmTitle="删除训练？"
            confirmDescription={
              <>
                <p>将删除这份训练计划及其文件，此操作不可恢复。</p>
                <p className="mt-2 text-xs">接线：deleteTraining / POST /training/{tid} operation=delete。</p>
              </>
            }
            hydroRef="deleteTraining / POST /training/:tid operation=delete"
          />
        ) : null}
      </div>
      {error ? <p className="text-sm text-red-600 dark:text-red-400">{error}</p> : null}
    </form>
  );
}
