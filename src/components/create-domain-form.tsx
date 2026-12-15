'use client';

import { useState } from 'react';
import { bffFetch, HydroError } from '@/lib/hydro';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

/**
 * 新建域：`POST /home/domain/create {id, name, bulletin, avatar?}`
 * （`HomeDomainCreateHandler.post`）。成功回 `{url: "/domain/dashboard?domainId=..."}`。
 * id 即域的 URL 标识（小写字母数字），建好后你就是该域的 root。
 */
export function CreateDomainForm() {
  const [id, setId] = useState('');
  const [name, setName] = useState('');
  const [bulletin, setBulletin] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const result = await bffFetch<{ url?: string }>('home/domain/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ id: id.trim(), name: name.trim(), bulletin }),
      });
      window.location.assign(
        result.url ?? `/domain/dashboard?domainId=${encodeURIComponent(id.trim())}`,
      );
    } catch (e) {
      setError(e instanceof HydroError ? e.message : '创建失败，请检查网络后重试。');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="space-y-2">
        <label htmlFor="domain-id" className="text-sm font-medium">
          域 ID（URL 标识，小写字母数字）
        </label>
        <Input
          id="domain-id"
          value={id}
          onChange={(e) => setId(e.target.value)}
          placeholder="例如 mydomain"
          required
        />
      </div>
      <div className="space-y-2">
        <label htmlFor="domain-name" className="text-sm font-medium">
          域名
        </label>
        <Input
          id="domain-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="显示用的域名称"
          required
        />
      </div>
      <div className="space-y-2">
        <label htmlFor="domain-bulletin" className="text-sm font-medium">
          域公告
        </label>
        <textarea
          id="domain-bulletin"
          value={bulletin}
          onChange={(e) => setBulletin(e.target.value)}
          rows={3}
          placeholder="域公告（Markdown，必填，可先写一句）"
          className="w-full rounded-md border bg-background px-3 py-2 text-sm"
          required
        />
      </div>
      {error && (
        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          创建失败：{error}
        </p>
      )}
      <Button type="submit" disabled={submitting}>
        {submitting ? '创建中……' : '创建域'}
      </Button>
    </form>
  );
}
