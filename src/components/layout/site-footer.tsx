import Link from 'next/link';

export function SiteFooter() {
  return (
    <footer className="border-t py-6">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 text-sm text-muted-foreground sm:flex-row">
        <span>乐子OJ · 前端重写中（Next.js 16.4.6 + React 19.3，后端 Hydro 5.1.0）</span>
        <span>
          <Link prefetch href="/wiki" className="hover:text-foreground">
            帮助
          </Link>
          {' · '}
          <Link prefetch href="/manage" className="hover:text-foreground">
            管理
          </Link>
        </span>
      </div>
    </footer>
  );
}
