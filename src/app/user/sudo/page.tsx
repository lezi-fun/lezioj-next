import { redirect } from 'next/navigation';
import { getSession } from '@/lib/auth';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { SudoForm } from '@/components/sudo-form';

// 带 sid 取数的动态页：Cache Components 下用 instant=false 允许阻塞式动态渲染。
export const instant = false;

/**
 * sudo 验证页：`GET /user/sudo` 本身不取数（无待验证操作时 Hydro 直接 403，
 * 这里不发该请求）；只按当前会话决定是否显示 TFA 输入框，验证走
 * BFF `POST /user/sudo`（见 `SudoForm`）。未登录时跳登录页。
 */
export default async function SudoPage() {
  const session = await getSession();
  if (!session) redirect('/login?redirect=%2Fuser%2Fsudo');

  return (
    <div className="mx-auto max-w-md px-4 py-10">
      <Card>
        <CardHeader>
          <CardTitle>验证身份</CardTitle>
          <CardDescription>对应 Hydro 原版：user_sudo（/user/sudo）</CardDescription>
        </CardHeader>
        <CardContent>
          <SudoForm needsTfa={session.tfa === true} />
        </CardContent>
      </Card>
    </div>
  );
}
