import Form from 'next/form';
import Link from 'next/link';
import { ArrowRight, BookOpen, Search, Shuffle } from 'lucide-react';
import { Button } from '@/components/ui/button';

/** 首页检索直接使用题库的 q 语法，随机题目由 Hydro 按当前账号权限抽取。 */
export function HomeSearch() {
  return (
    <section
      aria-label="题库快捷入口"
      className="relative isolate overflow-hidden rounded-2xl border border-blue-200/70 bg-linear-to-br from-[#f1f7ff] via-[#e6efff] to-[#d4e5ff] px-5 py-6 sm:p-8 dark:border-blue-300/15 dark:from-[#182a48] dark:via-[#192f56] dark:to-[#183e77]"
    >
      <div className="absolute inset-0 -z-10 opacity-20 [background-image:radial-gradient(#5f90e0_1px,transparent_1px)] [background-size:16px_16px] [mask-image:linear-gradient(to_left,black,transparent_80%)]" />
      <div className="relative max-w-lg md:w-3/5">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">今天想练哪道题？</h1>
        <Form
          action="/p"
          role="search"
          className="mt-5 flex items-center gap-2 rounded-xl border border-blue-200/70 bg-card p-1.5 shadow-sm dark:border-border"
        >
          <Search size={18} className="ml-2 shrink-0 text-muted-foreground" aria-hidden />
          <input
            name="q"
            type="search"
            aria-label="搜索题目"
            placeholder="题号、标题或标签"
            className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
          <Button type="submit">搜索</Button>
        </Form>
        <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm font-medium text-primary">
          <Link href="/p" className="inline-flex items-center gap-2 hover:underline">
            <BookOpen size={16} />
            浏览题库
            <ArrowRight size={14} />
          </Link>
          <Link
            href="/problem/random"
            prefetch={false}
            className="inline-flex items-center gap-2 hover:underline"
          >
            <Shuffle size={16} />
            随机一题
          </Link>
        </div>
      </div>
      <div
        aria-hidden
        className="pointer-events-none absolute inset-y-0 right-0 hidden w-2/5 select-none items-center justify-center md:flex"
      >
        <div className="absolute h-36 w-60 -rotate-6 rounded-2xl border border-white/70 bg-blue-400/25" />
        <div className="relative w-60 rotate-3 overflow-hidden rounded-2xl border border-blue-950/10 bg-[#172f60] text-[13px] leading-6 text-slate-100 shadow-[0_14px_28px_#254ea12b]">
          <div className="flex items-center gap-1.5 border-b border-white/10 bg-white/5 px-4 py-2.5">
            <span className="size-2 rounded-full bg-rose-300" />
            <span className="size-2 rounded-full bg-yellow-200" />
            <span className="size-2 rounded-full bg-emerald-300" />
            <span className="ml-auto font-mono text-[11px] text-blue-100">main.cpp</span>
          </div>
          <pre className="px-5 py-3">
            <span className="text-sky-300">int</span> a, b;{'\n'}std::cin{' '}
            <span className="text-amber-200">&gt;&gt;</span> a{' '}
            <span className="text-amber-200">&gt;&gt;</span> b;{'\n'}std::cout{' '}
            <span className="text-amber-200">&lt;&lt;</span> a + b;{'\n'}
            <span className="text-emerald-300">return</span> 0;
          </pre>
        </div>
        <span className="absolute right-[11%] bottom-[13%] -rotate-6 rounded-xl border border-white/50 bg-[#3265e3] px-3 py-1.5 font-mono text-xl font-bold text-white shadow-lg">
          {'</>'}
        </span>
      </div>
    </section>
  );
}
