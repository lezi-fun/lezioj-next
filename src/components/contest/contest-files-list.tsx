'use client';

import { useState } from 'react';
import { bffFetch, HydroError } from '@/lib/hydro';
import { ConfirmDialog } from '@/components/manage/confirm-dialog';

/**
 * 附件列表（`partials/files.html` 1:1：文件名 + 大小 + 下载链接 + 删除）。
 *
 * 下载走 BFF 二进制透传（`/api/hydro/<base>/file/<type>/<filename>`；
 * 训练文件下载路径是 `/training/:tid/file/:filename`，无 `type` 段）。
 * 删除接线：`POST <base>/file`，`operation=delete_files`，`{files: [name]}`。
 * 上传走 multipart（第六批已接线：各文件页的 `UploadForm`，`operation=upload_file`）。
 */
export function ContestFilesList({
  basePath,
  files,
  downloadPath,
}: {
  /** BFF 路径（不带 `/api/hydro/` 前缀），如 `homework/11`、`training/21`。 */
  basePath: string;
  files: { _id: string; name: string; size: number; lastModified?: string }[];
  /** 下载链接前缀（不带文件名），如 `/api/hydro/homework/11/file/public`。 */
  downloadPath: string;
}) {
  if (files.length === 0) {
    return <p className="text-sm text-muted-foreground">暂无附件。</p>;
  }
  return (
    <ul className="space-y-2 text-sm">
      {files.map((file) => (
        <li key={file._id} className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <a className="hover:underline" href={`${downloadPath}/${encodeURIComponent(file.name)}`}>
            {file.name}
          </a>
          <span className="text-muted-foreground">（{(file.size / 1024).toFixed(1)} KB）</span>
          <DeleteContestFileButton basePath={basePath} filename={file.name} />
        </li>
      ))}
    </ul>
  );
}

function DeleteContestFileButton({ basePath, filename }: { basePath: string; filename: string }) {
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run() {
    setDeleting(true);
    setError(null);
    try {
      await bffFetch<{ url?: string }>(`${basePath}/file`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ operation: 'delete_files', files: [filename] }),
      });
      window.location.reload();
    } catch (e) {
      setError(e instanceof HydroError ? e.message : '删除失败，请检查网络后重试。');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <ConfirmDialog
        title="删除这个附件？"
        description={`删除后文件 ${filename} 无法恢复。`}
        trigger={
          <button type="button" disabled={deleting} className="text-sm text-red-600 hover:underline disabled:opacity-50 dark:text-red-400">
            删除
          </button>
        }
        onConfirm={run}
      />
      {error ? <span className="text-sm text-red-600 dark:text-red-400">{error}</span> : null}
    </span>
  );
}
