import TurndownService from 'turndown';
import { gfm } from 'turndown-plugin-gfm';

/**
 * 题面源码转 Markdown（供“复制 Markdown”用）。
 *
 * 站内题面分两种：纯 Markdown（如 P1000）直接原样复制；HTML 混写
 * （如 P468 的 `zh.md`，实为 `<h2>` / `<br />` / `&#44;` 的 HTML，
 * 是一本通导入题的常见形态）须经 turndown 转成 Markdown，否则复制
 * 出来的是 HTML——2026-12-02 用户实测指出。
 *
 * 两个坑：
 * - turndown 会转义数学段里的 `\`、`_`、`*`（`\frac` → `\\frac`、
 *   `$n_1$` → `$n\_1$`），KaTeX 渲染就坏了。转换前先把 `$…$` /
 *   `$$…$$` 抽出来占位，转完原样放回。
 * - 表格/删除线/任务列表是 GFM 扩展，turndown 核心不认，须挂 gfm 插件。
 * 转换失败时回落原样，复制永不崩。
 */

/** 含 HTML 标签即判定为 HTML 题面（纯 Markdown 没有标签）。 */
const HTML_TAG_RE = /<[a-z][a-z0-9]*(\s[^>]*)?\/?>/i;

/** 行内 `$…$` 与块级 `$$…$$` 数学段。 */
const MATH_RE = /\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$/g;
/** 占位符只能用字母数字 + @：turndown 会转义 `_` 等字符
 * （`@@OJ_MATH_0@@` 会被改写成 `@@OJ\_MATH\_0@@` 导致还原失败）。 */
const PLACEHOLDER = (i: number) => `@@OJMATH${i}@@`;

let service: TurndownService | null = null;

function getService(): TurndownService {
  if (!service) {
    service = new TurndownService({ headingStyle: 'atx', codeBlockStyle: 'fenced' });
    service.use(gfm);
  }
  return service;
}

export function statementToMarkdown(content: string): string {
  if (!content || !HTML_TAG_RE.test(content)) return content;
  try {
    const maths: string[] = [];
    const protectedHtml = content.replace(MATH_RE, (match, display: string, inline: string) => {
      const inner = display ?? inline;
      if (!inner || !inner.trim()) return match;
      maths.push(match);
      return PLACEHOLDER(maths.length - 1);
    });
    const md = getService().turndown(protectedHtml);
    return md.replace(/@@OJMATH(\d+)@@/g, (_, i) => maths[Number(i)] ?? '').trim();
  } catch {
    return content;
  }
}
