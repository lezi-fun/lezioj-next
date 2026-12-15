'use client';

import { useMemo, useState } from 'react';
import { dump as yamlDump } from 'js-yaml';
import { HydroError } from '@/lib/hydro';
import {
  PROBLEM_CONFIG_CHECKER_TYPES,
  PROBLEM_CONFIG_TYPES,
} from '@/lib/hydro';
import { PROBLEM_CONFIG_TESTLIB_CHECKERS } from '@/lib/hydro';
import { parseProblemConfigYaml } from '@/lib/problem-config';
import { uploadOneFile } from '@/lib/upload';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

/**
 * 题目配置编辑器（第六批）：`GET /p/:pid/config` 回的 `config.yaml` 文本。
 *
 * 原版（ui-default `components/problemconfig` + `monaco/schema/problemconfig.ts`）：
 * - 配置就是 `config.yaml`，字段见 `PROBLEM_CONFIG_KEYS`（schema 全量）：
 *   常用的是 `time`（如 `1s`）、`memory`（如 `256m`）、`type`、
 *   `subType`、`checker_type` / `checker`、`langs`、`score`、`detail`、
 *   `subtasks`（每组 `{type: min|max|sum, score, cases: [{input, output, ...}]}`）。
 * - 保存 = 把 YAML 当作 `config.yaml` 用 `operation=upload_file`
 *   上传到 `./files`（`type=testdata`），原版 `onSave` 同款；
 *   有校验错误时原版先弹确认框再保存，本实现同款（`window.confirm`）。
 * - 自动生成子任务：原版在 `CONFIG_LOAD` 后按 testdata 文件名
 *   （`autoCases`）推断 subtasks；本实现不自动改写用户 YAML，只在
 *   下方展示 testdata 文件名与从 YAML 解析出的子任务摘要，供对照。
 * - `redirect` 的题目（引用题）不可改配置，页面层已拦（见 config 页）。
 *
 * 校验：js-yaml 解析 + 未知顶层键检查 + `time` / `memory` 的
 * schema 正则（`time: ^([1-9][0-9]*(\.[0-9]+)?|0\.[0-9]*[1-9][0-9]*)([mu]?)s?$`，
 * `memory: ^([1-9][0-9]*(\.[0-9]+)?|0\.[0-9]*[1-9][0-9]*)([kKmMgG])[bB]?$`）。
 */
function asString(value: unknown): string {
  if (value === undefined || value === null) return '';
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value.join(', ');
  return String(value);
}

export function ProblemConfigForm({
  pid,
  initialYaml,
  testdataNames,
}: {
  pid: string;
  /** 服务端读出的 `config.yaml` 文本（无文件时为空字符串）。 */
  initialYaml: string;
  testdataNames: string[];
}) {
  const [yaml, setYaml] = useState(initialYaml);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const parsed = useMemo(() => parseProblemConfigYaml(yaml), [yaml]);
  const values = parsed.values;
  const subtasks = Array.isArray(values.subtasks) ? values.subtasks : [];
  const totalCases = subtasks.reduce(
    (sum, st) =>
      sum + (st && typeof st === 'object' && Array.isArray((st as { cases?: unknown[] }).cases)
        ? (st as { cases: unknown[] }).cases.length
        : 0),
    0,
  );

  /** 改常用字段后回写 YAML（其余键原样保留）。 */
  function updateField(key: string, value: string) {
    const next = { ...values };
    if (value.trim() === '') delete next[key];
    else if (key === 'langs') next[key] = value.split(',').map((s) => s.trim()).filter(Boolean);
    else if (key === 'score' || key === 'num_processes' || key === 'multi_pass') {
      const n = Number(value);
      if (!Number.isNaN(n)) next[key] = n;
      else return;
    } else next[key] = value;
    try {
      setYaml(yamlDump(next));
    } catch {
      // dump 失败时不改 YAML，只保留输入框的值（下次输入再试）。
    }
  }

  async function onSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    if (parsed.errors.length > 0) {
      const ok = window.confirm(
        `配置有 ${parsed.errors.length} 个问题，仍要保存吗？\n${parsed.errors.join('\n')}`,
      );
      if (!ok) return;
    }
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const form = new FormData();
      form.append('filename', 'config.yaml');
      form.append('file', new Blob([yaml], { type: 'text/plain' }), 'config.yaml');
      form.append('type', 'testdata');
      form.append('operation', 'upload_file');
      await uploadOneFile(`p/${encodeURIComponent(pid)}/files`, form);
      setMessage('File saved.（配置已保存为 config.yaml）');
      window.location.reload();
    } catch (e) {
      setError(e instanceof HydroError ? e.message : '保存失败，请检查网络后重试。');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={onSave} className="space-y-5">
      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-2">
          <label htmlFor="config-time" className="text-sm font-medium">
            时间限制（time，如 1s / 500ms）
          </label>
          <Input
            id="config-time"
            value={asString(values.time)}
            onChange={(e) => updateField('time', e.target.value)}
            placeholder="1s"
          />
        </div>
        <div className="space-y-2">
          <label htmlFor="config-memory" className="text-sm font-medium">
            内存限制（memory，如 256m）
          </label>
          <Input
            id="config-memory"
            value={asString(values.memory)}
            onChange={(e) => updateField('memory', e.target.value)}
            placeholder="256m"
          />
        </div>
        <div className="space-y-2">
          <label htmlFor="config-type" className="text-sm font-medium">
            评测方式（type）
          </label>
          <select
            id="config-type"
            value={asString(values.type) || 'default'}
            onChange={(e) => updateField('type', e.target.value)}
            className="w-full rounded-md border bg-background px-2 py-2 text-sm"
          >
            {PROBLEM_CONFIG_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-2">
          <label htmlFor="config-subtype" className="text-sm font-medium">
            子类型（subType，如 remote_judge 的目标 OJ）
          </label>
          <Input
            id="config-subtype"
            value={asString(values.subType)}
            onChange={(e) => updateField('subType', e.target.value)}
            placeholder="留空为默认"
          />
        </div>
        <div className="space-y-2">
          <label htmlFor="config-checker-type" className="text-sm font-medium">
            Checker 类型（checker_type）
          </label>
          <select
            id="config-checker-type"
            value={asString(values.checker_type) || 'default'}
            onChange={(e) => updateField('checker_type', e.target.value)}
            className="w-full rounded-md border bg-background px-2 py-2 text-sm"
          >
            {PROBLEM_CONFIG_CHECKER_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-2">
          <label htmlFor="config-checker" className="text-sm font-medium">
            Checker（checker：testlib 名或自定义文件）
          </label>
          <Input
            id="config-checker"
            value={asString(values.checker)}
            onChange={(e) => updateField('checker', e.target.value)}
            placeholder="testlib 名（如 fcmp）或 checker 文件"
            list="testlib-checkers"
          />
          <datalist id="testlib-checkers">
            {PROBLEM_CONFIG_TESTLIB_CHECKERS.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </div>
        <div className="space-y-2">
          <label htmlFor="config-langs" className="text-sm font-medium">
            允许的提交语言（langs，逗号分隔）
          </label>
          <Input
            id="config-langs"
            value={asString(values.langs)}
            onChange={(e) => updateField('langs', e.target.value)}
            placeholder="cc, cc17, py, java"
          />
        </div>
        <div className="space-y-2">
          <label htmlFor="config-score" className="text-sm font-medium">
            总分（score，1–100）
          </label>
          <Input
            id="config-score"
            type="number"
            min={1}
            max={100}
            value={asString(values.score)}
            onChange={(e) => updateField('score', e.target.value)}
          />
        </div>
        <div className="space-y-2">
          <label htmlFor="config-detail" className="text-sm font-medium">
            判题详情（detail：full / case / none）
          </label>
          <select
            id="config-detail"
            value={asString(values.detail) || ''}
            onChange={(e) => updateField('detail', e.target.value)}
            className="w-full rounded-md border bg-background px-2 py-2 text-sm"
          >
            <option value="">默认</option>
            <option value="full">full（全部测点）</option>
            <option value="case">case（按测点）</option>
            <option value="none">none（不展示）</option>
          </select>
        </div>
      </div>

      <div className="rounded-md border p-3 text-sm">
        <p className="font-medium">子任务摘要</p>
        <p className="mt-1 text-muted-foreground">
          {subtasks.length === 0
            ? 'YAML 里没有 subtasks（默认把全部测试点当一组计分）。'
            : `${subtasks.length} 个子任务，共 ${totalCases} 个测试点；各组分数：${subtasks
                .map((st) =>
                  st && typeof st === 'object' ? String((st as { score?: unknown }).score ?? '?') : '?',
                )
                .join('、')}。`}
          测试数据文件（{testdataNames.length} 个）：
          {testdataNames.length > 0 ? testdataNames.join('、') : '无'}。
        </p>
      </div>

      <div className="space-y-2">
        <label htmlFor="config-yaml" className="text-sm font-medium">
          config.yaml（完整配置）
        </label>
        <textarea
          id="config-yaml"
          value={yaml}
          onChange={(e) => setYaml(e.target.value)}
          rows={18}
          spellCheck={false}
          className="w-full rounded-md border bg-background px-3 py-2 font-mono text-xs leading-relaxed"
        />
        <p className="text-xs text-muted-foreground">
          上方字段改动会回写到这份 YAML；也可以直接改 YAML。保存时整份 YAML
          当作 config.yaml 上传（覆盖原文件）。
        </p>
      </div>

      {parsed.errors.length > 0 && (
        <div role="alert" className="rounded-md bg-yellow-500/10 px-3 py-2 text-sm text-yellow-700 dark:text-yellow-400">
          <p className="font-medium">配置检查发现 {parsed.errors.length} 个问题：</p>
          <ul className="mt-1 list-disc pl-5">
            {parsed.errors.map((err) => (
              <li key={err}>{err}</li>
            ))}
          </ul>
          <p className="mt-1">仍可保存（原版同样会弹确认框），但评测机可能拒绝该配置。</p>
        </div>
      )}
      {message && (
        <p className="rounded-md bg-green-500/10 px-3 py-2 text-sm text-green-700 dark:text-green-400">
          {message}
        </p>
      )}
      {error && (
        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          保存失败：{error}
        </p>
      )}
      <Button type="submit" disabled={saving}>
        {saving ? '保存中……' : '保存配置'}
      </Button>
    </form>
  );
}
