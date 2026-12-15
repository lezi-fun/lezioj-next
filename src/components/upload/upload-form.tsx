'use client';

import { useRef, useState } from 'react';
import { HydroError } from '@/lib/hydro';
import { uploadFiles, type UploadProgress } from '@/lib/upload';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

/**
 * 通用文件上传表单（第六批）：选文件 → 逐个 multipart 上传 → 进度回显。
 *
 * 进度文案沿用原版（ui-default 的 `uploadFile` 工具）：
 * `[i/n] 文件名` + `Uploading... (x%)`，到 100% 显示 `Processing...`，
 * 全部传完显示 `File uploaded successfully.`。失败显示
 * `File upload failed: ...`。上传期间 `beforeunload` 会提示
 * （原版同款：传一半关页面会丢文件）。
 * 成功后默认整页刷新（调用方可传 `onDone` 改行为，如只刷新列表）。
 */
export function UploadForm({
  path,
  type,
  accept,
  multiple = true,
  buttonLabel = '上传',
  onDone,
}: {
  /** BFF 路径（不带 `/api/hydro/` 前缀），如 `p/P1000/files`。 */
  path: string;
  /** 题目文件用 `testdata` / `additional_file`；比赛附件用 `public` / `private`；头像/作业/训练文件不传。 */
  type?: string;
  accept?: string;
  multiple?: boolean;
  buttonLabel?: string;
  onDone?: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState<UploadProgress | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function beforeUnload(event: BeforeUnloadEvent) {
    event.preventDefault();
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (files.length === 0 || uploading) return;
    setUploading(true);
    setError(null);
    setMessage(null);
    window.addEventListener('beforeunload', beforeUnload);
    try {
      await uploadFiles(path, files, {
        type,
        onProgress: (p) => {
          setProgress(p);
          if (p.phase === 'done') setMessage(`File uploaded successfully.（${p.fileName}）`);
        },
      });
      setMessage(
        files.length === 1
          ? 'File uploaded successfully.'
          : `File uploaded successfully.（共 ${files.length} 个文件）`,
      );
      setFiles([]);
      if (inputRef.current) inputRef.current.value = '';
      if (onDone) onDone();
      else window.location.reload();
    } catch (e) {
      setError(
        e instanceof HydroError ? `File upload failed: ${e.message}` : 'File upload failed.',
      );
    } finally {
      window.removeEventListener('beforeunload', beforeUnload);
      setUploading(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Input
          ref={inputRef}
          type="file"
          accept={accept}
          multiple={multiple}
          disabled={uploading}
          onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
          aria-label="选择要上传的文件"
        />
        <Button type="submit" disabled={uploading || files.length === 0}>
          {uploading ? '上传中……' : buttonLabel}
        </Button>
      </div>
      {files.length > 0 && !uploading && (
        <p className="text-sm text-muted-foreground">
          已选 {files.length} 个文件：
          {files.map((f) => f.name).join('、')}
        </p>
      )}
      {progress && uploading && (
        <div className="space-y-1" role="status">
          <p className="text-sm">
            [{progress.fileIndex}/{progress.fileCount}] {progress.fileName}{' '}
            {progress.phase === 'processing' ? 'Processing...' : `Uploading... (${progress.percent}%)`}
          </p>
          <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
            <div
              className="h-full bg-primary transition-all"
              style={{ width: `${progress.percent}%` }}
            />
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
