import { createMarkdownRenderer } from '@/lib/markdown/renderer';

/**
 * 客户端 Markdown 渲染（站内消息内容与撰写预览用）：与题面同一套
 * 引擎、插件顺序与 XSS 白名单，唯一差别是不挂 `markdown-it-imsize`
 *（它内部 `require('fs')`，打不进浏览器包；图片尺寸语法在消息里
 * 本来也量不了本地文件，无实际差别）。不要从这里 import 服务端的
 * `src/components/markdown.tsx`，否则构建又会把 imsize 拉进来。
 */

const md = createMarkdownRenderer();

/** 渲染一段消息 Markdown（或含行内 HTML 的 Markdown）为 HTML。 */
export function renderMarkdownClient(content: string): string {
  return md.render(content);
}
