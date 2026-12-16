import { NextRequest, NextResponse } from 'next/server';
import { HYDRO_BASE_URL } from '@/lib/hydro';

/**
 * BFF 同源代理：`/api/hydro/*` -> `HYDRO_BASE_URL/*`。
 *
 * 透传规则（Phase 0 §4.4、§5；Phase 1 §1.4）：
 * - 请求：原样转发 Cookie（含 `sid`）、Authorization（`Bearer <sid>`）、
 *   Content-Type 与请求体（含 multipart 文件上传与 POST `operation` 字段）；
 *   补 `X-Forwarded-For`（客户端真实 IP，避免 Hydro 5 秒 100 次限流
 *   把 BFF 出口当成单用户）。
 * - 向 Hydro 发请求时固定带 `Accept: application/json` 与
 *   `X-Hydro-Inject: uicontext,usercontext,pagename,routemap`
 *   （Phase 1：Hydro 见 `Accept: application/json` 就回模板上下文 JSON，
 *   这是官方前端的正常工作方式，不是后门）。
 * - **Referer 修复（Phase 1 §1.4 的 bug）**：此前全量转发请求头含
 *   浏览器发来的 `Referer`，Hydro 的 `Handler.init()` 会在 POST 时校验
 *   Referer host 与 Hydro host 是否一致，不一致抛 `CsrfTokenError`
 *   （403）。浏览器经同源 BFF 发 POST 时 Referer 是 Next.js 自己的
 *   origin，与 Hydro host 不一致，所有经 BFF 的 POST 都会 403。
 *   修法：转发时删掉 `Referer`（无 Referer 时 Hydro 不检查），改成
 *   Hydro 自身 origin 亦可，但删掉更简单且不伪造来源。
 *   GET 不受影响（检查只针对 POST），但同样删掉以保持一致。
 * - 响应：原样回状态码、Content-Type 与响应体；`Set-Cookie: sid=...`
 *   原样回写给浏览器（登录态由 Hydro 决定）。
 *
 * 现阶段只做透传，不解析、不改写 Hydro 的 JSON。业务适配
 * （`{"url": ...}` 重定向识别、`{error}` 错误透传、WS 透传）
 * 由调用方（`src/lib/hydro.ts` 与各业务页）处理。
 */

const HOP_BY_HOP = new Set([
  'host',
  'connection',
  'keep-alive',
  'proxy-connection',
  'te',
  'trailer',
  'proxy-authorization',
  'proxy-authenticate',
  'upgrade',
  'content-length',
]);

// 绝不向 Hydro 转发的头：
// - referer：会触发 Hydro 的 POST host 校验（见上）。
// - accept-encoding：浏览器发的是 `gzip, deflate, br, zstd`，Hydro 会选
//   zstd 回包；undici 在 Accept-Encoding 由调用方显式指定时不自动解压，
//   BFF 拿到的就是 zstd 原字节，再经 Next.js/Caddy 又包一层 gzip 回去，
//   浏览器只解一层、拿到 zstd 字节当 JSON 解析直接抛错，登录就报
//   “请检查网络后重试”（2026-12-01 实测：回包是 gzip(zstd(JSON))，
//   file 检出内层为 Zstandard，magic 28 b5 2f fd）。不转发它，undici
//   自己管 Accept-Encoding 并正确解压，BFF 永远只回明文。
const STRIPPED_HEADERS = new Set(['referer', 'accept-encoding']);

type RouteContext = { params: Promise<{ path: string[] }> };

async function proxy(request: NextRequest, context: RouteContext) {
  const { path } = await context.params;
  // Next 已解码动态参数，转发时重新编码，保留文件名和讨论节点中的 ?、#、% 等字符。
  const hydroPath = path.map(encodeURIComponent).join('/');
  const incoming = new URL(request.url);
  const target = `${HYDRO_BASE_URL.replace(/\/$/, '')}/${hydroPath}${incoming.search}`;

  const headers = new Headers();
  request.headers.forEach((value, key) => {
    const lower = key.toLowerCase();
    if (!HOP_BY_HOP.has(lower) && !STRIPPED_HEADERS.has(lower)) headers.set(key, value);
  });
  // 标准打法（Phase 1 §1.4）：固定要 JSON + 注入上下文；调用方已显式
  // 带了 Accept 时尊重调用方（例如文件下载要 octet-stream 时）。
  if (!headers.has('accept')) headers.set('Accept', 'application/json');
  if (!headers.has('x-hydro-inject')) {
    headers.set('X-Hydro-Inject', 'uicontext,usercontext,pagename,routemap');
  }
  // 删掉的 Referer 不再补回：无 Referer 时 Hydro 不做 host 校验。
  // （如将来需要，可改为重写为 Hydro 自身 origin。）
  const forwardedFor = request.headers.get('x-forwarded-for');
  if (!forwardedFor) {
    const ip = request.headers.get('x-real-ip');
    if (ip) headers.set('X-Forwarded-For', ip);
  }
  // 让 Hydro 知道浏览器实际访问的公开域名：注册验证、找回密码邮件里
  // 的链接前缀要跟用户所在的站一致（ojdev 注册的账号，验证链接就
  // 该指 ojdev 而不是生产站）。Hydro 的 Koa 开了 proxy（server.xproxy），
  // `this.request.hostname` 会取 X-Forwarded-Host 的首值；Caddy 到
  // 生产 Hydro 也会带这个头。这里用本次请求的 Host 覆盖掉浏览器可能
  // 自带的同名头，只认真实 Host；Hydro 侧另有本站域名白名单兜底。
  const incomingHost = request.headers.get('host');
  if (incomingHost) headers.set('X-Forwarded-Host', incomingHost);

  const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
  const res = await fetch(target, {
    method: request.method,
    headers,
    body: hasBody ? await request.arrayBuffer() : undefined,
    cache: 'no-store',
    redirect: 'manual',
  });

  const outHeaders = new Headers();
  res.headers.forEach((value, key) => {
    const lower = key.toLowerCase();
    // content-encoding 同样不回传：BFF 回的是已解码的明文字节，绝不能
    // 对外宣称它还带编码，否则浏览器会按该编码再解一次、直接报错。
    if (!HOP_BY_HOP.has(lower) && lower !== 'content-encoding') outHeaders.append(key, value);
  });

  return new NextResponse(await res.arrayBuffer(), {
    status: res.status,
    headers: outHeaders,
  });
}

export async function GET(request: NextRequest, context: RouteContext) {
  return proxy(request, context);
}

export async function POST(request: NextRequest, context: RouteContext) {
  return proxy(request, context);
}

export async function PUT(request: NextRequest, context: RouteContext) {
  return proxy(request, context);
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  return proxy(request, context);
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  return proxy(request, context);
}
