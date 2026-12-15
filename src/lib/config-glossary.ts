import 'server-only';
import { load as yamlLoad } from 'js-yaml';
import { tConfigKey } from './i18n-settings';

/**
 * `/manage/config` 翻译词汇表：把原始配置 YAML 翻成中文逐项说明。
 *
 * 原版 `/manage/config` 只给一个 YAML 文本框，里面全是英文 key
 * （`file.type`、`hydrojudge.sandbox_host`……），用户看不懂。
 * 本模块在服务端做两件事：
 * 1. 解析 YAML 当前值，枚举出实际出现的全部配置键（dotted path）；
 * 2. 沿 schema JSON（`Schema.intersect(...).toJSON()`）取每个键的英文
 *    说明，交给 `tConfigKey` 翻译。
 * 标签与说明一律来自 `src/lib/i18n-settings.ts` 的字典，不显示裸 key。
 * YAML 本身是配置文件格式，编辑器里仍保留原文（见表单组件的说明）；
 * 词汇表是默认展示的“看得懂”的视图。
 */

export interface ConfigGlossaryItem {
  /** dotted key，仅用于 React key 与调试，不渲染。 */
  key: string;
  label: string;
  desc?: string;
  /** 当前值（标量转字符串；密钥项 YAML 里已是 `[hidden]`）。 */
  value: string;
}

export interface ConfigGlossarySection {
  /** 顶层 scope（如 `file`），仅用于 React key，不渲染。 */
  key: string;
  label: string;
  desc?: string;
  items: ConfigGlossaryItem[];
}

/** 沿 schemastery toJSON 收集 `dotted key -> 英文说明`（结构容错：兼容 properties/dict/members/list 几种形态）。 */
function collectSchemaDescs(node: unknown, prefix: string[], out: Map<string, string>): void {
  if (!node || typeof node !== 'object') return;
  const n = node as Record<string, unknown>;
  const desc =
    (typeof n.description === 'string' ? n.description : undefined) ??
    (n.meta && typeof n.meta === 'object' && typeof (n.meta as Record<string, unknown>).description === 'string'
      ? ((n.meta as Record<string, unknown>).description as string)
      : undefined);
  if (desc && prefix.length > 0) out.set(prefix.join('.'), desc);
  const children: Record<string, unknown> | undefined =
    (n.properties as Record<string, unknown> | undefined) ??
    (n.dict as Record<string, unknown> | undefined);
  if (children) {
    for (const [k, v] of Object.entries(children)) collectSchemaDescs(v, [...prefix, k], out);
  }
  const members = (n.members ?? n.list) as unknown[] | undefined;
  if (Array.isArray(members)) {
    for (const m of members) collectSchemaDescs(m, prefix, out);
  }
  if (n.inner && typeof n.inner === 'object') collectSchemaDescs(n.inner, prefix, out);
}

function formatValue(value: unknown): string {
  if (value === null || value === undefined) return '（未设置）';
  if (typeof value === 'string') return value === '' ? '（空）' : value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  const s = JSON.stringify(value);
  return s.length > 120 ? `${s.slice(0, 120)}……` : s;
}

function walkValue(node: unknown, prefix: string[], out: ConfigGlossaryItem[]): void {
  if (!node || typeof node !== 'object' || Array.isArray(node)) {
    if (prefix.length > 0) {
      const key = prefix.join('.');
      const text = tConfigKey(key);
      out.push({ key, label: text.label, desc: text.desc, value: formatValue(node) });
    }
    return;
  }
  for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
    walkValue(v, [...prefix, k], out);
  }
}

/**
 * 由 YAML 文本 + schema JSON 生成词汇表（按顶层 scope 分组）。
 * YAML 解析失败时返回空数组，调用方回退到只显示原始编辑器。
 */
export function buildConfigGlossary(valueYaml: string, schema: unknown): ConfigGlossarySection[] {
  let parsed: unknown = null;
  try {
    parsed = yamlLoad(valueYaml);
  } catch {
    return [];
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return [];
  const schemaDescs = new Map<string, string>();
  collectSchemaDescs(schema, [], schemaDescs);
  const sections: ConfigGlossarySection[] = [];
  for (const [topKey, topValue] of Object.entries(parsed as Record<string, unknown>)) {
    const topText = tConfigKey(topKey);
    const items: ConfigGlossaryItem[] = [];
    walkValue(topValue, [topKey], items);
    // 用 schema 里的英文说明补一次 desc（字典里没写说明的键）。
    for (const item of items) {
      if (!item.desc) {
        const schemaDesc = schemaDescs.get(item.key);
        if (schemaDesc) {
          const text = tConfigKey(item.key, schemaDesc);
          if (text.desc) item.desc = text.desc;
        }
      }
    }
    sections.push({ key: topKey, label: topText.label, desc: topText.desc, items });
  }
  return sections;
}
