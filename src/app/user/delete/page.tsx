import { redirect } from 'next/navigation';
import { getSession } from '@/lib/auth';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { DeleteUserForm } from '@/components/delete-user-form';

// 带 sid 取数的动态页：Cache Components 下用 instant=false 允许阻塞式动态渲染。
export const instant = false;

/** 注销账号页（对应 Hydro 原版：user_delete（/user/delete））。未登录时跳登录页。 */
export default async function UserDeletePage() {
  const session = await getSession();
  if (!session) redirect('/login?redirect=%2Fuser%2Fdelete');

  return (
    <div className="mx-auto max-w-md px-4 py-10">
      <Card>
        <CardHeader>
          <CardTitle>注销账号</CardTitle>
          <CardDescription>对应 Hydro 原版：user_delete（/user/delete）</CardDescription>
        </CardHeader>
        <CardContent>
          <DeleteUserForm uname={session.uname} />
        </CardContent>
      </Card>
    </div>
  );
}
