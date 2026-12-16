import { loginReturnPath } from '@/lib/navigation';
import { redirect } from 'next/navigation';
import { getRequestContext } from '@/lib/auth';
import { HydroError, getLoginPage, isHydroRedirect, type LoginPageResponse } from '@/lib/hydro';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { LoginForm } from '@/components/login-form';
import Link from 'next/link';

// 带 sid 取数的动态页：Cache Components 下用 instant=false 允许阻塞式动态渲染。
export const instant = false;

/**
 * 登录页：服务端先调 `GET /login` 取 `builtInLogin / loginMethods`
 * （Hydro `UserLoginHandler.get`），表单提交走 BFF `POST /login`。
 * 已登录访问时 Hydro 的登录页本身不拦，这里也不拦（与原版一致）。
 */
export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ redirect?: string }>;
}) {
  const sp = await searchParams;
  const redirectParam = loginReturnPath(sp.redirect);

  let raw: unknown = null;
  let loadError: unknown = null;
  try {
    raw = await getLoginPage(redirectParam, await getRequestContext());
  } catch (error) {
    loadError = error;
  }

  if (loadError) {
    const message =
      loadError instanceof HydroError ? loadError.message : '登录页加载失败，请稍后重试。';
    return (
      <div className="mx-auto max-w-md px-4 py-10">
        <Card>
          <CardHeader>
            <CardTitle>登录页加载失败</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">{message}</p>
            <Button asChild variant="outline">
              <Link href="/">返回首页</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (isHydroRedirect(raw)) redirect(raw.url);
  const data = raw as LoginPageResponse;

  return (
    <div className="mx-auto max-w-md px-4 py-10">
      <Card>
        <CardHeader>
          <CardTitle>登录</CardTitle>
          <CardDescription>{redirectParam === '/' ? '登录后可以提交代码、参加比赛和查看记录。' : '登录成功后将返回刚才的页面。'}</CardDescription>
        </CardHeader>
        <CardContent>
          <LoginForm
            redirect={redirectParam}
            builtInLogin={data.builtInLogin ?? true}
            loginMethods={data.loginMethods ?? []}
          />
        </CardContent>
      </Card>
    </div>
  );
}
