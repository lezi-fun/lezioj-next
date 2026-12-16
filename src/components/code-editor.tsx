'use client';

import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { useTheme } from 'next-themes';
import type { editor } from 'monaco-editor';
import { loadMonaco, type Monaco } from '@/lib/monaco';

export interface CodeEditorProps {
  value: string;
  language: string;
  onChange?: (value: string | undefined) => void;
  height?: string | number;
  readOnly?: boolean;
}

// Next 的 Activity 隐藏页面时清理 effect，返回时会保留 React 状态。
// 仅复用自托管的 Monaco 模块，每次显示都重新创建编辑器实例，避免复用已销毁的服务。
export function CodeEditor({
  value,
  language,
  onChange,
  height = '400px',
  readOnly = false,
}: CodeEditorProps) {
  const { resolvedTheme } = useTheme();
  const theme = resolvedTheme === 'dark' ? 'vs-dark' : 'vs';
  const host = useRef<HTMLDivElement>(null);
  const instance = useRef<{ monaco: Monaco; editor: editor.IStandaloneCodeEditor } | null>(null);
  const [failed, setFailed] = useState(false);
  const currentOptions = useEffectEvent(() => ({ value, language, readOnly, theme }));
  const updateCode = useEffectEvent((code: string) => onChange?.(code));

  useEffect(() => {
    if (failed) return;
    let cancelled = false;
    const timeout = window.setTimeout(() => setFailed(true), 15000);
    async function mount() {
      const monaco = await loadMonaco();
      if (cancelled || !host.current) return;
      window.clearTimeout(timeout);
      const editor = monaco.editor.create(host.current, {
        ...currentOptions(),
        ariaLabel: '源代码',
        minimap: { enabled: false },
        fontSize: 14,
        tabSize: 4,
        automaticLayout: true,
        scrollBeyondLastLine: false,
      });
      instance.current = { monaco, editor };
      editor.onDidChangeModelContent(() => updateCode(editor.getValue()));
    }
    mount().catch(() => {
      if (!cancelled) setFailed(true);
    });
    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
      const editor = instance.current?.editor;
      instance.current = null;
      const model = editor?.getModel();
      editor?.dispose();
      model?.dispose();
    };
  }, [failed]);

  useEffect(() => {
    const editor = instance.current?.editor;
    if (editor && editor.getValue() !== value) editor.setValue(value);
  }, [value]);

  useEffect(() => {
    const active = instance.current;
    if (!active) return;
    const model = active.editor.getModel();
    if (model) active.monaco.editor.setModelLanguage(model, language);
    active.monaco.editor.setTheme(theme);
    active.editor.updateOptions({ readOnly });
  }, [language, theme, readOnly]);

  if (failed) {
    return (
      <div className="space-y-2">
        <p role="status" className="text-sm text-muted-foreground">
          编辑器未能加载，可在下方直接输入或粘贴代码。
        </p>
        <textarea
          aria-label="源代码"
          className="w-full rounded-lg border bg-background p-3 font-mono text-sm"
          style={{ height }}
          readOnly={readOnly}
          spellCheck={false}
          value={value}
          onChange={(event) => onChange?.(event.target.value)}
        />
      </div>
    );
  }

  return (
    <div className="relative overflow-hidden rounded-lg border" style={{ height }}>
      <div ref={host} className="peer h-full w-full" />
      <span
        role="status"
        className="pointer-events-none absolute inset-0 hidden items-center justify-center text-sm text-muted-foreground peer-empty:flex"
      >
        编辑器加载中…
      </span>
    </div>
  );
}
