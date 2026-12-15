'use client';

import { useState } from 'react';
import { HydroError } from '@/lib/hydro';
import { uploadAvatar } from '@/lib/upload';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

/**
 * 头像上传（第六批）：`POST /home/avatar`（`HomeAvatarHandler`，multipart）。
 * 原版限制：只接受 `.jpg` / `.jpeg` / `.png`，≤ 8 MB；否则
 * `ValidationError('file')`。成功后 Hydro 把头像写成
 * `url:/file/<uid>/.avatar<ext>`，回 `{url}`。
 * 也可以直接在个人设置的 `avatar` 字段里填 `gravatar:/qq:/github:/url:`
 * 地址（见 `src/lib/avatar.ts`），那条是纯文本保存，不走上传。
 */
export function AvatarUploadForm() {
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [percent, setPercent] = useState<number | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file || uploading) return;
    setUploading(true);
    setError(null);
    setMessage(null);
    setPercent(0);
    try {
      await uploadAvatar(file, (p) => setPercent(p));
      setMessage('头像已上传。');
      window.location.reload();
    } catch (e) {
      setError(e instanceof HydroError ? e.message : '上传失败，请检查网络后重试。');
    } finally {
      setUploading(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Input
          type="file"
          accept=".jpg,.jpeg,.png"
          disabled={uploading}
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          aria-label="选择头像文件"
        />
        <Button type="submit" disabled={uploading || !file}>
          {uploading ? '上传中……' : '上传头像'}
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        只接受 .jpg / .jpeg / .png，≤ 8 MB。上传成功后刷新页面查看新头像。
      </p>
      {percent !== null && uploading && (
        <div className="space-y-1" role="status">
          <p className="text-sm">Uploading... ({percent}%)</p>
          <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
            <div className="h-full bg-primary transition-all" style={{ width: `${percent}%` }} />
          </div>
        </div>
      )}
      {message && (
        <p className="rounded-md bg-green-500/10 px-3 py-2 text-sm text-green-700 dark:text-green-400">
          {message}
        </p>
      )}
      {error && (
        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      )}
    </form>
  );
}
