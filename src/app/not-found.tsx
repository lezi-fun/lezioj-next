import { Button } from '@/components/ui/button';

// 从异步 notFound 边界恢复时重新加载文档，避免客户端路由复用已抛出 404 的流式片段。
const destinations = [
  { href: '/', label: '返回首页', variant: 'default' },
  { href: '/p', label: '去题库搜索', variant: 'outline' },
] as const;

export default function NotFound() {
  return (
    <section className="mx-auto max-w-lg px-4 py-24 text-center">
      <p className="font-mono text-6xl font-bold text-primary">404</p>
      <h1 className="mt-4 text-2xl font-bold">找不到这个页面</h1>
      <p className="mt-2 text-sm text-muted-foreground">链接可能已失效，或内容已被移除。</p>
      <div className="mt-6 flex justify-center gap-3">
        {destinations.map(({ href, label, variant }) => (
          <Button key={href} asChild variant={variant}>
            <a href={href}>{label}</a>
          </Button>
        ))}
      </div>
    </section>
  );
}
