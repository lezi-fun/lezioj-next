'use client';

import { useState } from 'react';
import { submissionPath } from '@/lib/navigation';
import { useRouter } from 'next/navigation';
import { bffFetch, HydroError } from '@/lib/hydro';
import { langDisplay, langMonaco } from '@/lib/langs';
import { CodeEditor } from '@/components/code-editor';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { X } from 'lucide-react';

/**
 * 提交表单（题目详情页内嵌）。
 *
 * 接线（Phase 0 §3C、Phase 1 §1.1）：`POST /p/:pid/submit`，
 * 参数 `lang`（必填）+ `code`，**不要带 `operation` 字段**。
 * 原版 `problem_submit.html` 就是普通 `<form method="post">`，
 * 只发 lang/code；`ProblemSubmitHandler` 只有通用 `post()`，没有
 * `postSubmit()`——带 `operation: 'submit'` 会让框架按
 * `post{Operation}` 分发去找不存在的 `postSubmit`，直接抛
 * `MethodNotAllowedError`（405）。2026-12-01 10:55 CST 用户在 ojdev
 * 上提交 P1000 时真实踩到：OJ 机 Hydro 日志
 * `User: 2(lezi) post: /d/system/p/P1000/submit MethodNotAllowedError
 * [ 'Submit' ]`，三次提交全是这一条。修法就是去掉 operation。
 * 经同源 BFF `/api/hydro/p/:pid/submit` 转发，BFF 已删掉 Referer
 * （否则 Hydro 的 Referer host 校验会 403）。成功时 Hydro 在 JSON
 * 模式下回 `{"url": "/record/<rid>"}`（200，不是 302）；未登录回
 * `{"url": "/login?redirect=..."}`。拿到 url 后直接 router.push(url)
 * 跳到记录详情页看实时判题（记录详情页的实时推送已接通，commit
 * fa9b8db），不再只留一个链接让用户自己点；失败、没回 url 时保持
 * 原有报错提示不动。比赛内提交带 tid 时 url 由服务端给，原样跳，
 * 不自己拼地址。
 *
 * 注意：生产实交验证留待测试域，不要在生产上实交。
 * 本组件只负责接线正确：提交按钮、语言选择、代码编辑器、成功/失败
 * 回显都已接通，点提交即真实发往 Hydro（需登录）。
 *
 * 比赛内提交：原版 `ProblemDetailHandler` 的提交走同一接口，`tid`
 * 放在提交参数里（`submitProblem` 支持 `tid`）。比赛/作业/训练
 * 题目页带 `?tid=<docId>` 打开时，`tid` 经本组件原样带入 POST 体。
 */
export function SubmitForm({
  pid,
  langs,
  defaultLang,
  tid,
  onClose,
  className,
}: {
  pid: string;
  langs: string[];
  defaultLang?: string;
  /** 比赛/作业/训练 docId（比赛内提交时带上），原样进 POST 体。 */
  tid?: string;
  /** 在侧边提交面板中显示关闭按钮。 */
  onClose?: () => void;
  className?: string;
}) {
  const router = useRouter();
  const [lang, setLang] = useState(defaultLang ?? langs[0] ?? 'cc');
  const [code, setCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const result = await bffFetch<{ url?: string }>(submissionPath(pid, tid), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ lang, code, ...(tid ? { tid } : {}) }),
      });
      if (result.url) {
        // 成功即跳记录详情页（未登录时 url 是 /login?redirect=...，同样直接跳过去）。
        onClose?.();
        router.push(result.url);
      } else {
        setError('提交已发送，但 Hydro 未返回记录地址，请到记录页查看。');
      }
    } catch (e) {
      if (e instanceof HydroError) {
        setError(e.message);
      } else {
        setError('提交失败，请检查网络后重试。');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Card id="submit" className={className}>
      <CardHeader
        className={onClose ? 'flex-row items-center justify-between space-y-0' : undefined}
      >
        <CardTitle>提交代码</CardTitle>
        {onClose ? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label="关闭提交面板"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </Button>
        ) : null}
      </CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="submit-lang" className="text-sm text-muted-foreground">
              语言
            </label>
            <select
              id="submit-lang"
              value={lang}
              onChange={(e) => setLang(e.target.value)}
              className="rounded-md border bg-background px-2 py-2 text-sm"
            >
              {langs.map((l) => (
                <option key={l} value={l}>
                  {langDisplay(l)}
                </option>
              ))}
            </select>
            <span className="text-xs text-muted-foreground">
              {pid} · {tid ? '赛内或作业提交' : '普通提交'}
            </span>
          </div>
          <CodeEditor
            value={code}
            language={langMonaco(lang)}
            onChange={(v) => setCode(v ?? '')}
            height="min(400px, 48dvh)"
          />
          {error && (
            <p
              role="alert"
              className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive"
            >
              提交失败：{error}
            </p>
          )}
          <Button type="submit" disabled={submitting || langs.length === 0}>
            {submitting ? '提交中……' : '提交'}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
