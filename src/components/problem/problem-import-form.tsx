'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { HydroError } from '@/lib/hydro';
import { importProblemHydro } from '@/lib/upload';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

/**
 * 从 Hydro 导入题目（第六批）：`POST /problem/import/hydro`
 *（`ProblemImportHydroHandler`，multipart）。
 * 字段：`file`（Hydro 导出包文件）、`keepUser`（保留原作者，另须
 * `PRIV_EDIT_SYSTEM`，无权限时服务端 403）、`preferredPrefix`
 *（新题号前缀，只允许字母）、`hidden`（导入后隐藏）。
 * Hydro 最多等 5 秒：导入完成回 `{url: '/p'}`，未完成回
 * `{url: '/p?showImport=1'}`（导入在后台继续，失败时给操作者发站内信）。
 * 上传进度按原版上传工具回显（`Uploading... (x%)` → `Processing...`）。
 */
export function ProblemImportForm({ canKeepUser }: { canKeepUser: boolean }) {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [keepUser, setKeepUser] = useState(false);
  const [preferredPrefix, setPreferredPrefix] = useState('');
  const [hidden, setHidden] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [percent, setPercent] = useState<number | null>(null);
  const [phase, setPhase] = useState<'uploading' | 'processing' | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file || uploading) return;
    if (preferredPrefix && !/^[a-zA-Z]+$/.test(preferredPrefix)) {
      setError('题号前缀只允许字母。');
      return;
    }
    setUploading(true);
    setError(null);
    setMessage(null);
    try {
      const result = await importProblemHydro({
        file,
        keepUser: keepUser || undefined,
        preferredPrefix: preferredPrefix.trim() || undefined,
        hidden: hidden || undefined,
        onProgress: (p, ph) => {
          setPercent(p);
          setPhase(ph);
        },
      });
      setMessage('导入请求已提交。');
      if (result.url) router.push(result.url);
      else router.push('/p');
    } catch (e) {
      setError(e instanceof HydroError ? e.message : '导入失败，请检查网络后重试。');
    } finally {
      setUploading(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      <div className="space-y-2">
        <label htmlFor="import-file" className="text-sm font-medium">
          Hydro 导出包文件
        </label>
        <Input
          id="import-file"
          type="file"
          disabled={uploading}
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          aria-label="选择 Hydro 导出包文件"
        />
        <p className="text-xs text-muted-foreground">
          从另一 Hydro 站导出的题目包（`problem.import` 读取的文件）。
        </p>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-2">
          <label htmlFor="import-prefix" className="text-sm font-medium">
            题号前缀（只允许字母，留空不改）
          </label>
          <Input
            id="import-prefix"
            value={preferredPrefix}
            onChange={(e) => setPreferredPrefix(e.target.value)}
            placeholder="如 P"
          />
        </div>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={hidden} onChange={(e) => setHidden(e.target.checked)} />
        导入后隐藏题目
      </label>
      {canKeepUser ? (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={keepUser} onChange={(e) => setKeepUser(e.target.checked)} />
          保留原作者（keepUser，须系统管理权限）
        </label>
      ) : (
        <p className="text-sm text-muted-foreground">
          保留原作者（keepUser）须系统管理权限（PRIV_EDIT_SYSTEM），当前账号无此权限，导入的题目归你所有。
        </p>
      )}
      {percent !== null && uploading && (
        <div className="space-y-1" role="status">
          <p className="text-sm">
            {file?.name} {phase === 'processing' ? 'Processing...' : `Uploading... (${percent}%)`}
          </p>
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
          导入失败：{error}
        </p>
      )}
      <Button type="submit" disabled={uploading || !file}>
        {uploading ? '导入中……' : '导入题目'}
      </Button>
    </form>
  );
}
