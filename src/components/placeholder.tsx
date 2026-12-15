import Link from 'next/link';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

export interface PlaceholderPageProps {
  title: string;
  /** 对应 Hydro 原版的页面/路由，例如 `problem_main（/p）`。 */
  hydroPage: string;
  description: string;
  backHref?: string;
  backLabel?: string;
}

/**
 * 占位页：1:1 迁移前的临时页。只放标题和说明，不放任何假数据，
 * 不冒充真实功能。BFF 适配完成后由真实页面替换。
 */
export function PlaceholderPage({
  title,
  hydroPage,
  description,
  backHref = '/',
  backLabel = '返回首页',
}: PlaceholderPageProps) {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <Card>
        <CardHeader>
          <CardTitle>{title}</CardTitle>
          <CardDescription>待迁移 · 对应 Hydro 原版：{hydroPage}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">{description}</p>
          <p className="text-sm">
            此页目前为占位页，不展示任何真实数据。待 Phase 0 清单对应的 BFF
            适配完成后，按迁移顺序逐页实现。
          </p>
          <Button asChild variant="outline">
            <Link href={backHref}>{backLabel}</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
