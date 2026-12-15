/**
 * KaTeX 公式插件：从 Hydro 原版 `src/ui-default/backendlib/markdown-it-katex.ts`
 * 移植（同项目内复用，逻辑 1:1，仅把类型收紧为 @types/markdown-it 的声明）。
 *
 * 规则：`$行内$` / `$$块级$$`，定界符校验与原版一致——`$` 后紧跟数字时
 * 不可闭合（避免 `$5` 这种金额被当成公式），公式过长（>50 字符服务端）
 * 时原样回退为文本。渲染失败时不抛错，输出带 `katex-error` 的段落。
 */
import katex from 'katex';
import type { MarkdownIt as MarkdownItType, StateBlock, StateInline } from 'markdown-it';

const LIMIT = typeof process !== 'undefined' && process.versions?.node ? 50 : 1000;

function isValidDelim(state: StateInline, pos: number): {
  canOpen: boolean;
  canClose: boolean;
} {
  const max = state.posMax;
  const prevChar = pos > 0 ? state.src.charCodeAt(pos - 1) : -1;
  const nextChar = pos + 1 <= max ? state.src.charCodeAt(pos + 1) : -1;
  let canOpen = true;
  let canClose = true;
  // \t 之前不可闭合；$ 后紧跟数字时不可闭合（$5 不是公式）。
  if (prevChar === 0x09 || (nextChar >= 0x30 && nextChar <= 0x39)) canClose = false;
  if (nextChar === 0x09) canOpen = false;
  return { canOpen, canClose };
}

function inlineRule(state: StateInline, silent: boolean): boolean {
  if (state.src[state.pos] !== '$') return false;
  const res = isValidDelim(state, state.pos);
  if (!res.canOpen) {
    if (!silent) state.pending += '$';
    state.pos += 1;
    return true;
  }
  const start = state.pos + 1;
  let match = start;
  while ((match = state.src.indexOf('$', match)) !== -1) {
    let pos = match - 1;
    while (state.src[pos] === '\\') pos -= 1;
    if ((match - pos) % 2) break;
    match += 1;
  }
  if (match === -1) {
    if (!silent) state.pending += '$';
    state.pos = start;
    return true;
  }
  if (match - start === 0) {
    if (!silent) state.pending += '$$';
    state.pos = start + 1;
    return true;
  }
  const closeRes = isValidDelim(state, match);
  if (!closeRes.canClose) {
    if (!silent) state.pending += '$';
    state.pos = start;
    return true;
  }
  if (!silent) {
    const token = state.push('math_inline', 'math', 0);
    token.markup = '$';
    token.content = state.src.slice(start, match);
  }
  state.pos = match + 1;
  return true;
}

function escapeHtml(unsafe: string): string {
  return unsafe
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function blockRule(
  state: StateBlock,
  start: number,
  end: number,
  silent: boolean,
): boolean {
  let lastLine: string | undefined;
  let lastPos: number | undefined;
  let found = false;
  let pos = state.bMarks[start] + state.tShift[start];
  let max = state.eMarks[start];
  if (pos + 2 > max) return false;
  if (state.src.slice(pos, pos + 2) !== '$$') return false;
  pos += 2;
  let firstLine = state.src.slice(pos, max);
  if (silent) return true;
  if (firstLine.trim().slice(-2) === '$$') {
    firstLine = firstLine.trim().slice(0, -2);
    found = true;
  }
  let next = start;
  while (!found) {
    next += 1;
    if (next >= end) break;
    pos = state.bMarks[next] + state.tShift[next];
    max = state.eMarks[next];
    if (pos < max && state.tShift[next] < state.blkIndent) break;
    if (state.src.slice(pos, max).trim().slice(-2) === '$$') {
      lastPos = state.src.slice(0, max).lastIndexOf('$$');
      lastLine = state.src.slice(pos, lastPos);
      found = true;
    }
  }
  state.line = next + 1;
  const token = state.push('math_block', 'math', 0);
  token.block = true;
  token.content =
    (firstLine && firstLine.trim() ? `${firstLine}\n` : '') +
    state.getLines(start + 1, next, state.tShift[start], true) +
    (lastLine && lastLine.trim() ? lastLine : '');
  token.map = [start, state.line];
  token.markup = '$$';
  return true;
}

export default function katexPlugin(md: MarkdownItType): void {
  const render = (latex: string, displayMode = false): string => {
    try {
      const cleaned = latex.replace(/\\def\{\\([a-zA-Z0-9]+)\}/g, '\\def\\$1');
      return katex.renderToString(cleaned, {
        throwOnError: false,
        strict: 'ignore',
        displayMode,
      });
    } catch (error) {
      return `<p class='${displayMode ? 'katex-block ' : ''}katex-error' title='${escapeHtml(String(error))}'>${escapeHtml(latex)}</p>`;
    }
  };
  md.inline.ruler.after('escape', 'math_inline', inlineRule);
  md.block.ruler.after('blockquote', 'math_block', blockRule, {
    alt: ['paragraph', 'reference', 'blockquote', 'list'],
  });
  md.renderer.rules.math_inline = (tokens, idx) => {
    if (tokens[idx].content.length > LIMIT) {
      return `$${escapeHtml(tokens[idx].content.trim())}$`;
    }
    return render(tokens[idx].content);
  };
  md.renderer.rules.math_block = (tokens, idx) => {
    if (tokens[idx].content.length > LIMIT) {
      return `$$${escapeHtml(tokens[idx].content.trim())}$$`;
    }
    return `${render(tokens[idx].content, true)}\n`;
  };
}
