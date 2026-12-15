'use client';

import { useState } from 'react';
import {
  HydroError,
  deleteProblemFiles,
  generateProblemTestdata,
  getProblemFileLinks,
  renameProblemFiles,
  type ProblemFileMeta,
} from '@/lib/hydro';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ConfirmDialog } from '@/components/manage/confirm-dialog';
import { UploadForm } from '@/components/upload/upload-form';

/**
 * 题目文件列表（第六批）：`partials/problem_files.html` 1:1——
 * 文件名 + 大小 + 下载链接 + 重命名/删除（`can_edit` 时）。
 *
 * 接线（`handler/problem.ts` 的 `ProblemFilesHandler`）：
 * - 上传：multipart `POST /p/:pid/files`，`operation=upload_file`，
 *   字段 `filename` / `file` / `type`（见 `UploadForm`）。`.zip`
 *   传到 testdata 时服务端自动解包成多个测试数据文件。
 * - 下载全部：`operation=get_links`，回 `{links: {文件名: 签名地址}}`，
 *   逐个打开签名地址（原版 `downloadAll` 同款：拿到 links 后打包下载）。
 * - 重命名：`operation=rename_files`，`{files, newNames, type}`。
 * - 删除：`operation=delete_files`，`{files, type}`（确认弹窗）。
 * - 生成测试数据：`operation=generate_testdata`，`{std, gen}`，
 *   成功跳到生成记录（`/record/<rid>`）。
 * 单文件下载走 `GET /p/:pid/file/:filename?type=<type>`（BFF 二进制透传，
 * Hydro 回签名地址重定向；测试数据下载另须 `PERM_READ_PROBLEM_DATA`，
 * 题主除外——服务端校验，前端不绕过）。
 */
export function ProblemFiles({
  pid,
  testdata,
  additionalFile,
  canEdit,
}: {
  pid: string;
  testdata: ProblemFileMeta[];
  additionalFile: ProblemFileMeta[];
  canEdit: boolean;
}) {
  return (
    <div className="space-y-8">
      <ProblemFileSection
        pid={pid}
        type="testdata"
        title={`测试数据（${testdata.length} 个）`}
        files={testdata}
        canEdit={canEdit}
      />
      <ProblemFileSection
        pid={pid}
        type="additional_file"
        title={`附加文件（${additionalFile.length} 个）`}
        files={additionalFile}
        canEdit={canEdit}
      />
      {canEdit && (
        <GenerateTestdataForm pid={pid} testdata={testdata} />
      )}
    </div>
  );
}

function ProblemFileSection({
  pid,
  type,
  title,
  files,
  canEdit,
}: {
  pid: string;
  type: 'testdata' | 'additional_file';
  title: string;
  files: ProblemFileMeta[];
  canEdit: boolean;
}) {
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function downloadAll() {
    if (files.length === 0 || downloading) return;
    setDownloading(true);
    setError(null);
    try {
      const result = await getProblemFileLinks(pid, files.map((f) => f.name), type);
      const links = result.links ?? {};
      const names = Object.keys(links);
      if (names.length === 0) {
        setError('没有可下载的文件链接（可能无下载权限）。');
        return;
      }
      // 原版是把 links 打包成 zip 下载；本实现逐个打开签名地址
      // （签名地址本身就是 storage 的下载链接，逐个打开等价）。
      for (const name of names) window.open(links[name], '_blank');
    } catch (e) {
      setError(e instanceof HydroError ? e.message : '下载失败，请检查网络后重试。');
    } finally {
      setDownloading(false);
    }
  }

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">{title}</h2>
        {files.length > 0 && (
          <Button type="button" variant="outline" size="sm" onClick={downloadAll} disabled={downloading}>
            {downloading ? '取下载链接中……' : '下载全部'}
          </Button>
        )}
      </div>
      {error && (
        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      )}
      {files.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          暂无{type === 'testdata' ? '测试数据' : '附加文件'}。
        </p>
      ) : (
        <ul className="space-y-2 text-sm">
          {files.map((file) => (
            <li key={file.name} className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <a
                className="hover:underline"
                href={`/api/hydro/p/${encodeURIComponent(pid)}/file/${encodeURIComponent(file.name)}?type=${type}`}
              >
                {file.name}
              </a>
              <span className="text-muted-foreground">（{(file.size / 1024).toFixed(1)} KB）</span>
              {canEdit && (
                <span className="inline-flex gap-3">
                  <RenameProblemFileButton pid={pid} type={type} filename={file.name} />
                  <DeleteProblemFileButton pid={pid} type={type} filename={file.name} />
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      {canEdit && (
        <div className="rounded-md border p-3">
          <p className="mb-2 text-sm font-medium">
            上传{type === 'testdata' ? '测试数据' : '附加文件'}
            {type === 'testdata' ? '（.zip 会自动解包成多个测试数据文件）' : ''}
          </p>
          <UploadForm path={`p/${encodeURIComponent(pid)}/files`} type={type} />
        </div>
      )}
    </section>
  );
}

function RenameProblemFileButton({
  pid,
  type,
  filename,
}: {
  pid: string;
  type: 'testdata' | 'additional_file';
  filename: string;
}) {
  const [open, setOpen] = useState(false);
  const [newName, setNewName] = useState(filename);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run() {
    if (!newName.trim() || newName.trim() === filename || busy) return;
    setBusy(true);
    setError(null);
    try {
      await renameProblemFiles(pid, [filename], [newName.trim()], type);
      window.location.reload();
    } catch (e) {
      setError(e instanceof HydroError ? e.message : '重命名失败，请检查网络后重试。');
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <span className="inline-flex gap-3">
        <button
          type="button"
          className="text-sm hover:underline"
          onClick={() => {
            setNewName(filename);
            setError(null);
            setOpen(true);
          }}
        >
          重命名
        </button>
      </span>
      {open && (
        <span className="mt-1 flex flex-wrap items-center gap-2 rounded-md border p-2">
          <Input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            className="w-48"
            aria-label="新文件名"
          />
          <Button type="button" size="sm" disabled={busy} onClick={run}>
            {busy ? '保存中……' : '保存'}
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={() => setOpen(false)}>
            取消
          </Button>
          {error && <span className="text-sm text-destructive">{error}</span>}
        </span>
      )}
    </span>
  );
}

function DeleteProblemFileButton({
  pid,
  type,
  filename,
}: {
  pid: string;
  type: 'testdata' | 'additional_file';
  filename: string;
}) {
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run() {
    setDeleting(true);
    setError(null);
    try {
      await deleteProblemFiles(pid, [filename], type);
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
        title="删除这个文件？"
        description={`删除后文件 ${filename} 无法恢复。`}
        trigger={
          <button
            type="button"
            disabled={deleting}
            className="text-sm text-red-600 hover:underline disabled:opacity-50 dark:text-red-400"
          >
            删除
          </button>
        }
        onConfirm={run}
      />
      {error ? <span className="text-sm text-red-600 dark:text-red-400">{error}</span> : null}
    </span>
  );
}

function GenerateTestdataForm({
  pid,
  testdata,
}: {
  pid: string;
  testdata: ProblemFileMeta[];
}) {
  const [std, setStd] = useState('');
  const [gen, setGen] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const names = testdata.map((f) => f.name);

  async function run(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!std || !gen || busy) return;
    setBusy(true);
    setError(null);
    try {
      const result = await generateProblemTestdata(pid, std, gen);
      if (result.url) window.location.assign(result.url);
      else window.location.reload();
    } catch (e) {
      setError(e instanceof HydroError ? e.message : '生成失败，请检查网络后重试。');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-3 rounded-md border p-4">
      <h2 className="text-lg font-semibold">生成测试数据</h2>
      <p className="text-sm text-muted-foreground">
        用已上传的标程（std）与生成器（gen）跑一遍，生成测试数据。原版行为：
        新建一条生成记录，完成后跳到该记录页。两个文件都须已在测试数据里。
      </p>
      {names.length === 0 ? (
        <p className="text-sm text-muted-foreground">测试数据为空，请先上传标程与生成器。</p>
      ) : (
        <form onSubmit={run} className="flex flex-wrap items-end gap-2">
          <label className="space-y-1 text-sm">
            <span className="block font-medium">标程（std）</span>
            <select
              value={std}
              onChange={(e) => setStd(e.target.value)}
              className="rounded-md border bg-background px-2 py-2"
              aria-label="标程文件"
            >
              <option value="">请选择</option>
              {names.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-sm">
            <span className="block font-medium">生成器（gen）</span>
            <select
              value={gen}
              onChange={(e) => setGen(e.target.value)}
              className="rounded-md border bg-background px-2 py-2"
              aria-label="生成器文件"
            >
              <option value="">请选择</option>
              {names.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <Button type="submit" disabled={busy || !std || !gen}>
            {busy ? '生成中……' : '生成'}
          </Button>
        </form>
      )}
      {error && (
        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      )}
    </section>
  );
}
