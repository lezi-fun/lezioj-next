import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getRequestContext } from '@/lib/auth';
import { HydroError, getLostpassWithCode, isHydroRedirect } from '@/lib/hydro';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { LostpassCodeForm } from '@/components/lostpass-code-form';

// 带 sid 取数的动态页：Cache Components 下用 instant=false 允许阻塞式动态渲染。
export const instant = false;

/** 找回密码第二步：`GET /lostpass/:code` 取账号名，code 无效时按错误页展示。 */
export default async function LostpassWithCodePage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;

  let raw: unknown = null;
  let loadError: unknown = null;
  try {
    raw = await getLostpassWithCode(code, await getRequestContext());
  } catch (error) {
    loadError = error;
  }

  if (loadError) {
    const message = loadError instanceof HydroError ? loadError.message : '重置链接无效或已过期。';
    return (
      <div className="mx-auto max-w-md px-4 py-10">
        <Card>
          <CardHeader>
            <CardTitle>重置链接无效</CardTitle>
            <CardDescription>
              对应 Hydro 原版：user_lostpass_with_code（/lostpass/:code）
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">{message}</p>
            <Button asChild variant="outline">
              <Link href="/lostpass">重新发送重置邮件</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (isHydroRedirect(raw)) redirect(raw.url);
  const data = raw as { uname?: string };

  return (
    <div className="mx-auto max-w-md px-4 py-10">
      <Card>
        <CardHeader>
          <CardTitle>重置密码</CardTitle>
          <CardDescription>
            对应 Hydro 原版：user_lostpass_with_code（/lostpass/:code）
          </CardDescription>
        </CardHeader>
        <CardContent>
          <LostpassCodeForm code={code} uname={data.uname} />
        </CardContent>
      </Card>
    </div>
  );
}
