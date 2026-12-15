'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { bffFetch, HydroError } from '@/lib/hydro';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

/**
 * 登出确认页：对应 Hydro 原版 `user_logout.html`（`GET /logout`）。
 * 点确认后 `POST /logout`（Hydro 把会话换成 Guest，成功回 `{url: "/"}`），
 * 再整页跳首页刷新 header。
 */
export default function LogoutPage() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onLogout() {
    setBusy(true);
    setError(null);
    try {
      const result = await bffFetch<{ url?: string }>('logout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({}),
      });
      router.push(result.url ?? '/');
      router.refresh();
    } catch (e) {
      setError(e instanceof HydroError ? e.message : '登出失败，请重试。');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-md px-4 py-10">
      <Card>
        <CardHeader>
          <CardTitle>登出</CardTitle>
          <CardDescription>对应 Hydro 原版：user_logout（/logout）</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">
            确定要登出吗？登出后须重新登录才能提交代码。
          </p>
          {error && (
            <p
              role="alert"
              className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive"
            >
              登出失败：{error}
            </p>
          )}
          <div className="flex gap-2">
            <Button onClick={onLogout} disabled={busy}>
              {busy ? '登出中……' : '确认登出'}
            </Button>
            <Button asChild variant="outline">
              <Link href="/">返回首页</Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
