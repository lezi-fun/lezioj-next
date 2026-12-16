'use client';

import { useCallback, useEffect, useRef, useState, useTransition } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

/**
 * 题目列表搜索（输入即搜，走服务端 q 检索）。
 *
 * 原来是原生 GET 表单，必须按 Enter 或点“搜索”才提交整页刷新；现在
 * 输入后防抖约 300ms 自动 router.replace 更新 URL 的 q 参数并回到第 1 页，
 * Enter 照样立即搜。不是只过滤当前页那 100 条：全站 595 题，搜 P1000 这类
 * 必须走服务端 q 才能跨页命中；q 始终留在 URL 里，可分享可刷新。
 * 排序下拉换选项即生效（同样回到第 1 页），行为与原来提交表单一致。
 * 搜索进行时（路由过渡未完成）输入框右侧显示一个小转圈。
 *
 * 注意两点：
 * - 不用 useSearchParams()（它要求包 Suspense 边界），q/sort 由服务端组件
 *   当 props 传进来，拼 URL 只用这两个值 + pathname；page 参数在搜
 *   索/排序变化时本来就该清掉（回第 1 页），所以不需要读现有查询串。
 * - router.replace 传 { scroll: false }：默认导航会滚回页顶，边敲字边
 *   滚顶会把用户从列表里拽走；搜索框本来就在页顶附近，不滚也没影响。
 * - URL 变化时跟输入框同步（前进/后退、或别的入口带 q 打开），但用户在
 *   路由过渡期间又敲了新字时不覆盖——用 committedRef 记上次提交的值，
 *   只有输入框内容还等于上次提交值时才同步，避免把刚敲的字吃掉。
 */
export function ProblemSearch({ q, sort }: { q: string; sort: 'default' | 'recent' }) {
  const router = useRouter();
  const pathname = usePathname();
  const [value, setValue] = useState(q);
  const [isPending, startTransition] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const committedRef = useRef(q);
  const composing = useRef(false);

  useEffect(() => {
    setValue((prev) => (prev === committedRef.current ? q : prev));
    committedRef.current = q;
  }, [q]);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const navigate = useCallback(
    (nextQ: string, nextSort: string) => {
      if (nextQ === committedRef.current && nextSort === sort) return;
      committedRef.current = nextQ;
      const params = new URLSearchParams();
      if (nextQ) params.set('q', nextQ);
      if (nextSort !== 'default') params.set('sort', nextSort);
      const url = params.size ? `${pathname}?${params.toString()}` : pathname;
      startTransition(() => {
        router.replace(url, { scroll: false });
      });
    },
    [pathname, router, sort],
  );

  const commit = useCallback(
    (nextValue: string) => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
      navigate(nextValue, sort);
    },
    [navigate, sort],
  );

  const onChange = (next: string) => {
    setValue(next);
    if (timer.current) clearTimeout(timer.current);
    if (!composing.current) timer.current = setTimeout(() => commit(next), 300);
  };

  const onSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!composing.current) commit(value);
  };

  const onSortChange = (nextSort: string) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    navigate(value, nextSort);
  };

  return (
    <form
      onSubmit={onSubmit}
      action="/p"
      role="search"
      className="grid w-full grid-cols-[1fr_auto] gap-2 sm:flex sm:w-auto"
    >
      <div className="relative col-span-2 w-full sm:w-auto">
        <Input
          type="search"
          name="q"
          onCompositionStart={() => {
            composing.current = true;
          }}
          onCompositionEnd={(event) => {
            composing.current = false;
            onChange(event.currentTarget.value);
          }}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="搜索题号 / 标题 / 标签，如 P1000"
          className="w-full pr-9 sm:w-64"
          aria-label="搜索题目"
        />
        {isPending ? (
          <Loader2
            aria-hidden
            className="absolute top-1/2 right-2.5 h-4 w-4 -translate-y-1/2 animate-spin text-muted-foreground"
          />
        ) : null}
      </div>
      <select
        name="sort"
        value={sort}
        onChange={(e) => onSortChange(e.target.value)}
        className="rounded-md border bg-background px-2 py-2 text-sm"
        aria-label="排序"
      >
        <option value="default">默认排序</option>
        <option value="recent">最近更新</option>
      </select>
      <Button type="submit">搜索</Button>
    </form>
  );
}
