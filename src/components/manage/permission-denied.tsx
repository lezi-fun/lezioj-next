import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

/**
 * 权限说明页（管理后台共用）：服务端取数被 Hydro 以 401/403 拒绝，
 * 或会话无对应权限位时展示。按原版权限说明，不伪造数据、不绕过。
 * `requirement` 写清原版要求的权限位（如 `PRIV_EDIT_SYSTEM` /
 * `PERM_EDIT_DOMAIN`），`hydroPage` 写清对应原版页面。
 */
export function PermissionDenied({
  title,
  hydroPage,
  requirement,
  note,
  backHref = '/',
  backLabel = '返回首页',
}: {
  title: string;
  hydroPage: string;
  requirement: string;
  note?: string;
  backHref?: string;
  backLabel?: string;
}) {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <Card>
        <CardHeader>
          <CardTitle>{title}</CardTitle>
          <CardDescription>权限不足 · 对应 Hydro 原版：{hydroPage}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">
            需要权限（{requirement}）才能访问此页。当前账号没有该权限（Hydro 原版同样会拒绝访问）。
          </p>
          {note ? <p className="text-sm text-muted-foreground">{note}</p> : null}
          <Button asChild variant="outline">
            <Link href={backHref}>{backLabel}</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
