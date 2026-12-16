import Link from 'next/link';

export function SiteFooter() {
  return (
    <footer className="mt-6 border-t bg-card py-5">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 text-xs text-muted-foreground sm:text-sm">
        <span>乐子OJ <span className="mx-1 opacity-50">/</span> Powered by Hydro</span>
        <Link href="/wiki" className="hover:text-primary">使用帮助</Link>
      </div>
    </footer>
  );
}
