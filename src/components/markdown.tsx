import Imsize from 'markdown-it-imsize';
import { createMarkdownRenderer } from '@/lib/markdown/renderer';
import { pairSampleBlocks } from '@/lib/markdown/samples';
import { SampleCopyScope } from '@/components/sample-copy-scope';

/**
 * 题面 Markdown 渲染：与 Hydro 原版同一引擎、同一插件、同一顺序
 * （Phase 1 §3.3 的选型结论；原版清单见
 * `src/ui-default/backendlib/markdown.js`）。渲染器工厂见
 * `src/lib/markdown/renderer.ts`；Imsize 只挂在服务端这里（它内部
 * `require('fs')`，进不了浏览器包，客户端渲染见
 * `src/lib/markdown/client.ts`）。
 *
 * 题面是用户内容，`html: true` 的行内 HTML 全部过 `xssProtector`
 * 白名单（与原版同一份白名单），不要绕过它直接输出。
 */

// 渲染器无状态，可模块级复用（markdown-it 实例创建成本不高但没必要每题重建）。
const md = createMarkdownRenderer(Imsize);

/** 渲染一段题面 Markdown（或含行内 HTML 的 Markdown）为 HTML。 */
export function renderMarkdown(content: string): string {
  return md.render(content);
}

/** 题面渲染组件（服务端组件）：`content` 为 `statements[]` 里的原始 Markdown。
 * `samplePairing` 只在题目详情页开：把 ```inputN / ```outputN 围栏块按
 * 编号配对成“输入数据 N / 输出数据 N”两列（见 `src/lib/markdown/samples.ts`），
 * 其他地方（题解、讨论、公告等）的同名围栏块保持普通代码块原样。 */
export function Markdown({ content, samplePairing }: { content: string; samplePairing?: boolean }) {
  const html = samplePairing ? pairSampleBlocks(renderMarkdown(content)) : renderMarkdown(content);
  const body = <div className="markdown-body" dangerouslySetInnerHTML={{ __html: html }} />;
  return samplePairing ? <SampleCopyScope>{body}</SampleCopyScope> : body;
}
