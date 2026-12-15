'use client';

import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { statementToMarkdown } from '@/lib/html-to-markdown';

/**
 * 题目详情页“复制 Markdown”按钮：复制当前显示题面的 Markdown。
 * 题面源码分两种：纯 Markdown 直接原样复制；HTML 混写（如 P468 的
 * `zh.md`，实为 `<h2>` / `<br />` 的 HTML）先经 statementToMarkdown
 * 转成 Markdown 再复制——直接复制源码会拷出 HTML（2026-12-02 用户
 * 实测指出）。点后短暂显示“已复制”。剪贴板 API 不可用时回退到临时
 * textarea + execCommand，与样例 Copy 按钮（SampleCopyScope）同一
 * 回退策略；复制失败时静默。
 */
export function CopyMarkdownButton({ content }: { content: string }) {
  const [copied, setCopied] = useState(false);

  const onCopy = () => {
    const text = statementToMarkdown(content);
    const done = () => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    };
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(() => {});
    } else {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
        done();
      } catch {
        /* 复制失败时静默 */
      }
      document.body.removeChild(ta);
    }
  };

  return (
    <Button type="button" variant="outline" size="sm" onClick={onCopy}>
      {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
      {copied ? '已复制' : '复制 Markdown'}
    </Button>
  );
}
