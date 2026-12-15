'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { bffFetch, HydroError } from '@/lib/hydro';
import { Button } from '@/components/ui/button';

/**
 * 登出按钮：`POST /logout`（经 BFF，Hydro 回写清空后的 `sid` Cookie，
 * 成功回 `{url: "/"}`）。失败时显示 Hydro 的 `{error}`，不静默。
 */
export function LogoutButton({ className }: { className?: string }) {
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
    <span className="inline-flex items-center gap-1">
      {error && (
        <span role="alert" className="text-xs text-destructive">
          {error}
        </span>
      )}
      <Button
        variant="outline"
        size="sm"
        onClick={onLogout}
        disabled={busy}
        className={`border-destructive/40 bg-destructive/5 font-semibold text-destructive hover:bg-destructive/10 hover:text-destructive ${className ?? ''}`}
      >
        {busy ? '登出中……' : '退出登录'}
      </Button>
    </span>
  );
}
