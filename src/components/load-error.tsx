import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

/**
 * 加载失败卡片（服务端取数被 Hydro 拒绝 / 取数异常时共用，与记录列表页
 * 的内联写法一致）。`message` 直接取 Hydro 的 `{error}` 文本；
 * 未开始/未参赛/榜单隐藏等业务错误也会走到这里（Hydro 抛错即无数据，
 * 不伪造内容）。
 */
export function LoadErrorCard({
  title,
  message,
  backHref = '/',
  backLabel = '返回首页',
}: {
  title: string;
  message: string;
  backHref?: string;
  backLabel?: string;
}) {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <Card>
        <CardHeader>
          <CardTitle>{title}</CardTitle>
          <CardDescription>加载失败</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">{message}</p>
          <Button asChild variant="outline">
            <Link href={backHref}>{backLabel}</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
