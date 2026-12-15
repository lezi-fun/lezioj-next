/**
 * 题目配置 YAML 解析（第六批，纯函数，可单测）。
 *
 * 字段与校验规则以 ui-default `monaco/schema/problemconfig.ts` 的
 * JSON Schema 为准：顶层键全集见 `PROBLEM_CONFIG_KEYS`；`time` /
 * `memory` 的正则直接取自 schema 的 `definitions.time` / `memory`；
 * `checker_type` 的枚举取自 schema 的 `properties.checker_type`。
 * 解析只做“读 + 找问题”，不改写 YAML；保存时的上传见
 * `src/components/problem/problem-config-form.tsx`。
 */

import { load as yamlLoad } from 'js-yaml';
import { PROBLEM_CONFIG_CHECKER_TYPES, PROBLEM_CONFIG_KEYS } from './hydro';

const TIME_RE = /^([1-9][0-9]*(?:\.[0-9]+)?|0\.[0-9]*[1-9][0-9]*)([mu]?)s?$/;
const MEMORY_RE = /^([1-9][0-9]*(?:\.[0-9]+)?|0\.[0-9]*[1-9][0-9]*)([kKmMgG])[bB]?$/;

export interface ParsedConfig {
  values: Record<string, unknown>;
  errors: string[];
}

export function parseProblemConfigYaml(text: string): ParsedConfig {
  const errors: string[] = [];
  let values: Record<string, unknown> = {};
  try {
    const data = yamlLoad(text || '{}') as unknown;
    if (data === null || data === undefined || data === '') values = {};
    else if (typeof data === 'object' && !Array.isArray(data)) values = data as Record<string, unknown>;
    else {
      errors.push('config.yaml 顶层须是对象。');
      return { values: {}, errors };
    }
  } catch (e) {
    errors.push(`YAML 解析失败：${e instanceof Error ? e.message : String(e)}`);
    return { values: {}, errors };
  }
  for (const key of Object.keys(values)) {
    if (!(PROBLEM_CONFIG_KEYS as readonly string[]).includes(key)) {
      errors.push(`未知配置键：${key}（不在 problemconfig schema 里）。`);
    }
  }
  if (typeof values.time === 'string' && !TIME_RE.test(values.time)) {
    errors.push(`time 格式不对：${values.time}（应如 1s / 500ms / 2s）。`);
  }
  if (typeof values.memory === 'string' && !MEMORY_RE.test(values.memory)) {
    errors.push(`memory 格式不对：${values.memory}（应如 256m / 1g）。`);
  }
  if (
    values.checker_type !== undefined &&
    typeof values.checker_type === 'string' &&
    !(PROBLEM_CONFIG_CHECKER_TYPES as readonly string[]).includes(values.checker_type)
  ) {
    errors.push(`checker_type 不在可选值里：${values.checker_type}。`);
  }
  return { values, errors };
}
