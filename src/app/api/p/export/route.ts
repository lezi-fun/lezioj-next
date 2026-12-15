import { NextResponse } from 'next/server';
import { dump as yamlDump } from 'js-yaml';
import { getRequestContext } from '@/lib/hydro-server';
import {
  HydroError,
  PERM_EDIT_PROBLEM,
  getProblemDetail,
  getProblemFileLinks,
  getProblemFiles,
  hasDomainPerm,
  hydroFetch,
  type HydroUser,
  type StatementEntry,
} from '@/lib/hydro';
import { ZipBuilder } from '@/lib/zip';

/**
 * 题目批量下载：`GET /api/p/export?docIds=1,2,3&filename=Export`，回 zip 附件。
 *
 * 原版（`problem_main.html` 的 Download Selected + ui-default 的下载实现）
 * 是在浏览器里调 `problem` API 取题面、调 `get_links` 取 S3 预签名地址、
 * 再拼 zip；新版前端与 Hydro 不同源，浏览器直取预签名地址会被 CORS 挡，
 * 所以改由本路由在服务端取数拼包再回给浏览器。包内结构与原版一致：
 * 每题一个以 docId 命名的目录，含题面文件（`problem_<name>`）、
 * `problem.yaml`（pid / owner / title / tag / nSubmit / nAccept /
 * statements）、`testdata/` 与 `additional_file/`。
 *
 * 权限：与原版模板一致，下载按钮只对 `PERM_EDIT_PROBLEM` 开放；此处
 * 服务端再校验一次（Hydro 的 `get_links` 本身也会按权限拒绝）。
 * 一次最多导出 100 道（与列表页每页 100 道对应；原版勾选也只覆盖当前页）。
 * 整包在内存里拼（测试数据通常不大；超大题包可能占内存，见注释）。
 */

// 题面条目：Hydro 回的 JSON 里除 `lang/content` 外还有 `name`（如
// `zh_CN.md`）与 `file`（题面存在附加文件里时）；前端的 StatementEntry
// 只声明了前两者，这里按实测补全。
interface ExportStatement extends StatementEntry {
  name?: string;
  file?: string;
}

function sanitizeFilename(raw: string | null): string {
  const cleaned = (raw ?? 'Export')
    .replace(/[^A-Za-z0-9 _\-.]/g, '_')
    .replace(/^\.+/, '')
    .trim()
    .slice(0, 100);
  return cleaned || 'Export';
}

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const docIds = Array.from(
      new Set(
        (url.searchParams.get('docIds') ?? '')
          .split(',')
          .map((s) => Number(s.trim()))
          .filter((n) => Number.isSafeInteger(n) && n > 0),
      ),
    );
    if (docIds.length === 0) {
      return NextResponse.json({ error: '请先选择要下载的题目。' }, { status: 400 });
    }
    if (docIds.length > 100) {
      return NextResponse.json({ error: '一次最多导出 100 道题目。' }, { status: 400 });
    }
    const filename = sanitizeFilename(url.searchParams.get('filename'));

    // 登录态与权限：直接调官方 user API（与 `getSession` 同款逻辑；
    // 不用 React `cache()` 包过的 `getSession`，它在 Route Handler 里
    // 没有请求级 memo 的语义保证）。
    const context = await getRequestContext();
    let user: HydroUser | null = null;
    try {
      const u = await hydroFetch<HydroUser>('d/system/api/user?domainId=system&args={}', {
        context,
      });
      if (u && typeof u._id === 'number' && u._id !== 0) user = u;
    } catch {
      user = null;
    }
    if (!user) {
      return NextResponse.json({ error: '请先登录。' }, { status: 401 });
    }
    if (!hasDomainPerm(user, PERM_EDIT_PROBLEM)) {
      return NextResponse.json({ error: '没有下载题目的权限（需要 PERM_EDIT_PROBLEM）。' }, { status: 403 });
    }

    const zip = new ZipBuilder();
    for (const docId of docIds) {
      const detail = await getProblemDetail(String(docId), context);
      const pdoc = detail.pdoc;
      const files = await getProblemFiles(String(pdoc.docId), context);
      const statements = (detail.statements ?? []) as ExportStatement[];
      const yamlStatements: { name: string; lang: string; source?: string; file?: string }[] = [];
      for (const s of statements) {
        if (!s.name || /[/\\\0]/.test(s.name)) {
          return NextResponse.json(
            { error: `题目 ${pdoc.pid} 的题面文件名无效：${s.name ?? '(空)'}` },
            { status: 400 },
          );
        }
        if (s.file) {
          if (!(files.additional_file ?? []).some((f) => f.name === s.file)) {
            return NextResponse.json(
              { error: `题目 ${pdoc.pid} 的题面文件缺失：${s.file}` },
              { status: 400 },
            );
          }
          yamlStatements.push({ name: s.name, lang: s.lang, file: s.file });
        } else {
          const source = `problem_${s.name}`;
          zip.add(`${pdoc.docId}/${source}`, s.content ?? '');
          yamlStatements.push({ name: s.name, lang: s.lang, source });
        }
      }
      zip.add(
        `${pdoc.docId}/problem.yaml`,
        yamlDump({
          pid: pdoc.pid,
          owner: pdoc.owner,
          title: pdoc.title,
          tag: pdoc.tag,
          nSubmit: pdoc.nSubmit,
          nAccept: pdoc.nAccept,
          statements: yamlStatements,
        }),
      );

      for (const type of ['testdata', 'additional_file'] as const) {
        const list = files[type] ?? [];
        if (list.length === 0) continue;
        const { links } = await getProblemFileLinks(
          String(pdoc.docId),
          list.map((f) => f.name),
          type,
          context,
        );
        for (const [name, link] of Object.entries(links ?? {})) {
          // 预签名地址指向对象存储，服务端直取无 CORS 问题。
          const res = await fetch(link);
          if (!res.ok) {
            return NextResponse.json(
              { error: `题目 ${pdoc.pid} 的文件 ${name} 下载失败（${res.status}）。` },
              { status: 502 },
            );
          }
          zip.add(`${pdoc.docId}/${type}/${name}`, Buffer.from(await res.arrayBuffer()));
        }
      }
    }

    return new NextResponse(new Uint8Array(zip.build()), {
      status: 200,
      headers: {
        'Content-Type': 'application/zip',
        'Content-Disposition': `attachment; filename="${filename}.zip"`,
      },
    });
  } catch (e) {
    if (e instanceof HydroError) {
      return NextResponse.json({ error: e.message }, { status: e.status || 500 });
    }
    return NextResponse.json(
      { error: e instanceof Error ? e.message : '导出失败，请稍后重试。' },
      { status: 500 },
    );
  }
}
