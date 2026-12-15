import Link from 'next/link';
import { getRequestContext } from '@/lib/auth';
import {
  HydroError,
  getRegisterWithCode,
  isHydroRedirect,
  type RegisterWithCodeResponse,
} from '@/lib/hydro';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { RegisterCodeForm } from '@/components/register-code-form';
import { redirect } from 'next/navigation';

// 带 sid 取数的动态页：Cache Components 下用 instant=false 允许阻塞式动态渲染。
export const instant = false;

/**
 * 注册第二步：`GET /register/:code` 取 token 信息（邮箱、是否锁定用户名），
 * code 无效时 Hydro 抛错（InvalidToken），这里按错误页展示，不伪造成功。
 */
export default async function RegisterWithCodePage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;

  let raw: unknown = null;
  let loadError: unknown = null;
  try {
    raw = await getRegisterWithCode(code, await getRequestContext());
  } catch (error) {
    loadError = error;
  }

  if (loadError) {
    const message = loadError instanceof HydroError ? loadError.message : '注册链接无效或已过期。';
    return (
      <div className="mx-auto max-w-md px-4 py-10">
        <Card>
          <CardHeader>
            <CardTitle>注册链接无效</CardTitle>
            <CardDescription>
              对应 Hydro 原版：user_register_with_code（/register/:code）
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">{message}</p>
            <p className="text-sm text-muted-foreground">
              注册链接 1 小时内有效，过期或已使用后须重新在注册页验证邮箱。
            </p>
            <Button asChild variant="outline">
              <Link href="/register">重新注册</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (isHydroRedirect(raw)) redirect(raw.url);
  const data = raw as RegisterWithCodeResponse;

  return (
    <div className="mx-auto max-w-md px-4 py-10">
      <Card>
        <CardHeader>
          <CardTitle>完成注册</CardTitle>
          <CardDescription>
            对应 Hydro 原版：user_register_with_code（/register/:code）
          </CardDescription>
        </CardHeader>
        <CardContent>
          <RegisterCodeForm
            code={code}
            mail={data.mail}
            lockUsername={data.lockUsername}
            lockedUname={data.username}
          />
        </CardContent>
      </Card>
    </div>
  );
}
