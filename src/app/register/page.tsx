import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { RegisterForm } from '@/components/register-form';

/** 注册第一步：只填邮箱发验证链接（对应 Hydro 原版：user_register（/register））。 */
export default function RegisterPage() {
  return (
    <div className="mx-auto max-w-md px-4 py-10">
      <Card>
        <CardHeader>
          <CardTitle>注册</CardTitle>
          <CardDescription>对应 Hydro 原版：user_register（/register）</CardDescription>
        </CardHeader>
        <CardContent>
          <RegisterForm />
        </CardContent>
      </Card>
    </div>
  );
}
