import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { LostpassForm } from '@/components/lostpass-form';

/** 找回密码第一步（对应 Hydro 原版：user_lostpass（/lostpass））。 */
export default function LostpassPage() {
  return (
    <div className="mx-auto max-w-md px-4 py-10">
      <Card>
        <CardHeader>
          <CardTitle>找回密码</CardTitle>
          <CardDescription>对应 Hydro 原版：user_lostpass（/lostpass）</CardDescription>
        </CardHeader>
        <CardContent>
          <LostpassForm />
        </CardContent>
      </Card>
    </div>
  );
}
