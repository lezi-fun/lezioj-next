/**
 * 文件上传（第六批）：BFF multipart/form-data 透传。
 *
 * 原版协议（hydrooj 5.1.0 + ui-default 内置 chunk 的 `uploadFile` 工具）：
 * - 每个文件单独一个 multipart POST，FormData 字段：
 *   `filename`（服务端用的文件名）、`file`（文件本体）、
 *   可选 `type`（`testdata` / `additional_file`，题目文件用）、
 *   `operation=upload_file`（Hydro 按 operation 分发到 `postUploadFile`）。
 *   头像上传（`POST /home/avatar`）与用户文件（`POST /file`）同款，
 *   只是没有 `type` 字段；导入题目（`POST /problem/import/hydro`）
 *   的字段是 `file` + `keepUser` / `preferredPrefix` / `hidden`。
 * - `fetch` 拿不到上传进度，原版用 `XMLHttpRequest` + `upload` 进度
 *   事件；本实现同样用 XHR（`withCredentials: true`，走同源 BFF，
 *   BFF 再删 Referer、透传 sid 过去——见 `src/app/api/hydro`）。
 *   注意：**不要手动设 `Content-Type`**，浏览器会按 boundary 自动生成；
 *   手动设了会丢 boundary，Hydro 解析不到文件。
 * - 进度文案沿用原版：`[i/n] 文件名` + `Uploading... (x%)`，到 100%
 *   显示 `Processing...`（服务端正在落盘/解 zip），全部传完显示
 *   `File uploaded successfully.`，失败显示 `File upload failed: ...`。
 *   传多个文件时逐个顺序传（原版同款，服务端一次只处理一个文件体）。
 *
 * BFF 侧不需要改：Route Handler 用 `request.arrayBuffer()` 原样转发
 * 请求体与 `Content-Type`（含 boundary），multipart 体原样到达 Hydro。
 * 验证方式见 `~/workspace/oj-nextjs-rewrite/echo6.cjs`（解析 multipart
 * 并回显字段名/文件名/内容）与 README“第六批”。
 */

import { checkedResponse, HydroError, getHydroErrorMessage } from './hydro';

export interface UploadProgress {
  /** 当前第几个文件（从 1 起）。 */
  fileIndex: number;
  fileCount: number;
  fileName: string;
  /** 0–100。 */
  percent: number;
  /** 原版阶段：上传中 / 服务端处理中 / 完成。 */
  phase: 'uploading' | 'processing' | 'done';
}

/** 上传一个文件（XHR），返回 Hydro 回的 JSON（成功时一般含 `{url}`）。 */
export function uploadOneFile<T = { url?: string }>(
  /** BFF 路径（不带 `/api/hydro/` 前缀），如 `p/P1000/files`、`home/avatar`。 */
  path: string,
  form: FormData,
  onProgress?: (percent: number, phase: 'uploading' | 'processing') => void,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `/api/hydro/${path.replace(/^\//, '')}`);
    xhr.withCredentials = true;
    xhr.setRequestHeader('Accept', 'application/json');
    xhr.upload.addEventListener('loadstart', () => onProgress?.(0, 'uploading'));
    xhr.upload.addEventListener('progress', (event) => {
      if (!event.lengthComputable) return;
      const percent = Math.round((event.loaded / event.total) * 100);
      if (percent >= 100) onProgress?.(100, 'processing');
      else onProgress?.(percent, 'uploading');
    });
    xhr.addEventListener('load', () => {
      let data: unknown = null;
      try {
        data = xhr.responseText ? JSON.parse(xhr.responseText) : null;
      } catch {
        data = null;
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress?.(100, 'processing');
        try {
          resolve(checkedResponse<T>(path, data));
        } catch (error) {
          reject(error);
        }
      } else {
        reject(
          new HydroError(
            xhr.status,
            path,
            getHydroErrorMessage(data) ?? `上传失败（HTTP ${xhr.status}）`,
          ),
        );
      }
    });
    xhr.addEventListener('error', () => {
      reject(new HydroError(0, path, '上传失败，请检查网络后重试。'));
    });
    xhr.send(form);
  });
}

/**
 * 逐个上传多个文件（题目文件上传的原版流程）。
 * `filenameOf` 不传时用 `file.name`；`type` 传给 Hydro 区分
 * testdata / additional_file。
 */
export async function uploadFiles(
  path: string,
  files: File[],
  opts: {
    type?: string;
    filenameOf?: (file: File) => string;
    onProgress?: (progress: UploadProgress) => void;
  } = {},
): Promise<void> {
  for (let i = 0; i < files.length; i += 1) {
    const file = files[i];
    const form = new FormData();
    form.append('filename', opts.filenameOf?.(file) ?? file.name);
    form.append('file', file);
    if (opts.type) form.append('type', opts.type);
    form.append('operation', 'upload_file');
    await uploadOneFile(path, form, (percent, phase) => {
      opts.onProgress?.({
        fileIndex: i + 1,
        fileCount: files.length,
        fileName: file.name,
        percent,
        phase,
      });
    });
    opts.onProgress?.({
      fileIndex: i + 1,
      fileCount: files.length,
      fileName: file.name,
      percent: 100,
      phase: 'done',
    });
  }
}

/**
 * 头像上传：`POST /home/avatar`（`HomeAvatarHandler`）。
 * 原版限制：只接受 `.jpg` / `.jpeg` / `.png`，≤ 8 MB；否则
 * `ValidationError('file')`。成功后 Hydro 把头像写成
 * `url:/file/<uid>/.avatar<ext>`，回 `{url}`（回当前页）。
 */
export async function uploadAvatar(
  file: File,
  onProgress?: (percent: number, phase: 'uploading' | 'processing') => void,
): Promise<{ url?: string }> {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (!['jpg', 'jpeg', 'png'].includes(ext)) {
    throw new HydroError(400, 'home/avatar', '头像只接受 .jpg / .jpeg / .png。');
  }
  if (file.size > 8 * 1024 * 1024) {
    throw new HydroError(400, 'home/avatar', '头像文件不能超过 8 MB。');
  }
  const form = new FormData();
  form.append('file', file);
  return uploadOneFile<{ url?: string }>('home/avatar', form, onProgress);
}

/**
 * 导入题目：`POST /problem/import/hydro`（`ProblemImportHydroHandler`）。
 * multipart 字段：`file`（Hydro 导出包）、`keepUser`（保留原作者，
 * 须 `PRIV_EDIT_SYSTEM`）、`preferredPrefix`（只允许字母）、`hidden`。
 * Hydro 最多等 5 秒，导入未完成时回 `{url: '/p?showImport=1'}`、完成后
 * 回 `{url: '/p'}`；导入本身在后台继续跑，失败时给操作者发站内信。
 */
export async function importProblemHydro(args: {
  file: File;
  keepUser?: boolean;
  preferredPrefix?: string;
  hidden?: boolean;
  onProgress?: (percent: number, phase: 'uploading' | 'processing') => void;
}): Promise<{ url?: string }> {
  const form = new FormData();
  form.append('file', args.file);
  if (args.keepUser !== undefined) form.append('keepUser', args.keepUser ? 'true' : 'false');
  if (args.preferredPrefix) form.append('preferredPrefix', args.preferredPrefix);
  if (args.hidden !== undefined) form.append('hidden', args.hidden ? 'true' : 'false');
  return uploadOneFile<{ url?: string }>('problem/import/hydro', form, args.onProgress);
}
