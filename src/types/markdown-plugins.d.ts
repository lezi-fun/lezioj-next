/**
 * 无类型声明的第三方模块的类型补丁（本文件只补类型，不含运行时逻辑）。
 * - markdown-it-* 插件（footnote/mark/table-of-contents/imsize/merge-cells）
 *   与 cssfilter 均未自带类型声明；markdown-it-anchor 自带类型，不在此列。
 * - `prismjs/components/*` 是 Prism 的按需语言包（副作用导入）。
 */
declare module 'markdown-it-footnote' {
  const plugin: import('markdown-it').PluginSimple;
  export default plugin;
}

declare module 'markdown-it-mark' {
  const plugin: import('markdown-it').PluginSimple;
  export default plugin;
}

declare module 'markdown-it-table-of-contents' {
  const plugin: import('markdown-it').PluginSimple;
  export default plugin;
}

declare module 'markdown-it-imsize' {
  const plugin: import('markdown-it').PluginSimple;
  export default plugin;
}

declare module 'markdown-it-merge-cells' {
  const plugin: import('markdown-it').PluginSimple;
  export default plugin;
}

declare module 'cssfilter' {
  export class FilterCSS {
    constructor(options: unknown);
    process(value: string): string;
  }
}

declare module 'prismjs/components/*';

/** turndown-plugin-gfm 未自带类型声明（turndown 本身有 @types/turndown）。 */
declare module 'turndown-plugin-gfm' {
  import type TurndownService from 'turndown';
  export const gfm: (service: TurndownService) => void;
  export const tables: (service: TurndownService) => void;
  export const strikethrough: (service: TurndownService) => void;
  export const taskListItems: (service: TurndownService) => void;
}
