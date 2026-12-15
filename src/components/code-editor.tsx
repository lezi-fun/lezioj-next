'use client';

import dynamic from 'next/dynamic';
import { useTheme } from 'next-themes';
import type { EditorProps } from '@monaco-editor/react';
import { MONACO_VS_PATH } from '@/lib/monaco';

const MonacoEditor = dynamic(
  () =>
    import('@monaco-editor/react').then((m) => {
      // 自托管：编辑器 JS/CSS 不再走 jsdelivr CDN（见 src/lib/monaco.ts），
      // 改从本站同源 /monaco/<版本>/vs 加载；须在首次 init 前配好，
      // 这里在模块加载时配（Editor 的 init 在挂载的 effect 里才发生）。
      m.loader.config({ paths: { vs: MONACO_VS_PATH } });
      return m.Editor;
    }),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full items-center justify-center rounded-md border text-sm text-muted-foreground">
        编辑器加载中……
      </div>
    ),
  },
);

export interface CodeEditorProps {
  value: string;
  language: string;
  onChange?: (value: string | undefined) => void;
  height?: string | number;
  readOnly?: boolean;
}

/**
 * 代码编辑器（Monaco）：提交页与题目详情页共用。
 * 自托管（2026-12-01）：`loader.config` 把 `vs` 指到本站
 * `/monaco/<版本>/vs`（构建时从 node_modules 拷入 public，见
 * `src/lib/monaco.ts`），不再走 jsdelivr CDN；该路径带长期 immutable
 * 缓存，二次打开直接走磁盘缓存。
 * 语言 ID 由 Hydro 语言表映射而来（Phase 0 §1：默认 30 个键，生产以
 * OJ 机 MongoDB system 设置为准，BFF 不应写死语言表）。
 * 主题跟随站点主题：浅色用亮色 `vs`、深色用深色 `vs-dark`（此前写死
 * `vs-dark`，浅色模式下编辑区整块是黑的）。`resolvedTheme` 在挂载前
 * 为 undefined 时先用 `vs`；编辑器是 ssr:false 的动态导入，Monaco
 * 代码块加载完成时主题早已解析，不会闪一下黑底；加载占位与外框
 * 都走主题色，不写死底色。
 */
export function CodeEditor({
  value,
  language,
  onChange,
  height = '400px',
  readOnly = false,
}: CodeEditorProps) {
  const { resolvedTheme } = useTheme();
  const theme = resolvedTheme === 'dark' ? 'vs-dark' : 'vs';
  const props: EditorProps = {
    height,
    language,
    value,
    onChange,
    theme,
    options: {
      readOnly,
      minimap: { enabled: false },
      fontSize: 14,
      tabSize: 4,
      automaticLayout: true,
      scrollBeyondLastLine: false,
    },
  };
  return <MonacoEditor {...props} />;
}
