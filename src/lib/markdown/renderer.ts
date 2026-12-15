import MarkdownIt, { type MarkdownIt as MarkdownItType } from 'markdown-it';
import Footnote from 'markdown-it-footnote';
import Mark from 'markdown-it-mark';
import Anchor from 'markdown-it-anchor';
import TOC from 'markdown-it-table-of-contents';
import MergeCells from 'markdown-it-merge-cells';
import Prism from 'prismjs';
// Prism 按需加载语言（核心只带 markup/css/clike/javascript；其余需显式加载，
// 否则代码块会回退为纯文本）。语言名与 Hydro 的 highlight 字段一致。
import 'prismjs/components/prism-c';
import 'prismjs/components/prism-cpp';
import 'prismjs/components/prism-csharp';
import 'prismjs/components/prism-python';
import 'prismjs/components/prism-java';
import 'prismjs/components/prism-kotlin';
import 'prismjs/components/prism-bash';
import 'prismjs/components/prism-go';
import 'prismjs/components/prism-rust';
import 'prismjs/components/prism-ruby';
// prism-php 的 before/after-tokenize hook 依赖 markup-templating，
// 不加载它时每次 Prism.highlight 都会抛错（被 try/catch 吞掉回退纯文本）。
import 'prismjs/components/prism-markup-templating';
import 'prismjs/components/prism-php';
import 'prismjs/components/prism-haskell';
import 'prismjs/components/prism-pascal';
import 'prismjs/components/prism-typescript';
import 'prismjs/components/prism-r';
import { mediaPlugin } from '@/lib/markdown/media';
import katexPlugin from '@/lib/markdown/katex';
import { xssProtector } from '@/lib/markdown/xss';

/**
 * 题面 Markdown 渲染器工厂：与 Hydro 原版同一引擎、同一插件、同一顺序
 * （Phase 1 §3.3 的选型结论；原版清单见
 * `src/ui-default/backendlib/markdown.js`）。
 *
 * 引擎 markdown-it 15（`linkify: true, html: true`，`.py` 不当顶级域），
 * 插件顺序与原版一致：Media → Imsize → Footnote → Mark → Anchor →
 * TOC → KaTeX → MergeCells → XSS 白名单。代码高亮不在 markdown 渲染里
 * 由 rehype 做：原版是浏览器端 PrismJS，本实现在服务端用同一套
 * PrismJS 高亮（`prism-vs` 主题无独立包，用默认 `prism.css`，见 layout）。
 *
 * 与原版唯一已知差异：`markdown-it-attrs` 在原版 package.json 里有但
 * `markdown.js` 没有 `.use()` 它，属未启用依赖，本实现同样不启用。
 * 另：题面是用户内容，`html: true` 的行内 HTML 全部过 `xssProtector`
 * 白名单（与原版同一份白名单），不要绕过它直接输出。
 *
 * 注意：`markdown-it-imsize` 内部 `require('fs')`，只能跑在服务端，
 * 不要把它引进这个文件——需要它的地方（服务端题面渲染）把插件当参数
 * 传进来（`createMarkdownRenderer(Imsize)`），顺序仍是原版的
 * Media → Imsize → Footnote → …；客户端（站内消息）不传，图片尺寸
 * 语法在消息里本来也量不了本地文件，无实际差别。
 */

type MarkdownItPlugin = (md: MarkdownItType, ...params: unknown[]) => void;

export function createMarkdownRenderer(imsizePlugin?: MarkdownItPlugin): MarkdownItType {
  const md = new MarkdownIt({
    linkify: true,
    html: true,
    highlight: (str: string, lang: string): string => {
      const grammar = lang ? Prism.languages[lang] : undefined;
      if (lang && grammar) {
        try {
          return Prism.highlight(str, grammar, lang);
        } catch {
          // 高亮失败时回退为转义纯文本，不要让整段渲染失败。
        }
      }
      return md.utils.escapeHtml(str);
    },
  });
  md.linkify.tlds('.py', false);
  md.use(mediaPlugin);
  if (imsizePlugin) md.use(imsizePlugin);
  md.use(Footnote);
  md.use(Mark);
  md.use(Anchor);
  md.use(TOC);
  md.use(katexPlugin);
  md.use(MergeCells);
  md.use(xssProtector);
  return md;
}
