/**
 * WS 实时推送转译（第六批）。
 *
 * 原版协议（hydrooj 5.1.0 源码 + ui-default 内置 chunk 核对）：
 * - 三条连接（`handler/record.ts`、`handler/manage.ts`）：
 *   - `/record-conn`（`RecordMainConnectionHandler`）：参数
 *     `domainId` / `tid` / `pid` / `uidOrName` / `status` / `pretest` /
 *     `all` / `allDomain` / `noTemplate`。客户端连上后先发
 *     `{"rids": [...]}`（原版 `record_main` 页行为，见内置 chunk
 *     `1604.2d748b.chunk.js` 的 `record_main` 模块），服务端回推这些
 *     记录的当前行；之后判题状态变化时按订阅条件推新行。
 *   - `/record-detail-conn`（`RecordDetailConnectionHandler`）：参数
 *     `rid` / `noTemplate`。判题结束后 30 秒服务端主动 `close(4001,
 *     'Ended')`，与原版一致。
 *   - `/manage/check-conn`（`SystemCheckConnHandler`）：须
 *     `PRIV_EDIT_SYSTEM`；推 `{type: 'log'|'warn'|'error', payload}`，
 *     payload 按 `\n` 分行（原版 `manage_dashboard` 页行为）。
 * - 默认推 HTML 片段：列表推 `record_main_tr.html` 整行（`{html}`），
 *   详情推 `{status, status_html, summary_html}`。但两条记录连接都
 *   接受 `noTemplate=1` 参数，置位后改推结构化 `{rdoc}`（`record.ts`
 *   的 `queueSend` / `sendUpdate` 分支）。**本实现一律带
 *   `noTemplate=1`，只解析结构化记录**，不再把 HTML 片段当数据源；
 *   `{html}` / `{status_html, summary_html}` 只作降级解析（服务端
 *   行为异常或旧版本时仍能更新状态文本，见 `parseRecordListPush` /
 *   `parseRecordDetailPush` 的 `html` 分支）。
 * - 心跳（`framework/server.ts` 的 WS 层 + ui-default `Sock`）：
 *   服务端 40 秒无活动发 `ping`（文本帧），客户端回 `pong`；客户端
 *   连上后每 30 秒发 `ping`，服务端回 `pong`。`ping`/`pong` 文本帧
 *   不进业务解析。
 * - Shorty 压缩（`framework/server.ts`）：只有客户端在 URL 里带
 *   `shorty=on` 时服务端才先发一帧字面量 `'shorty'`、之后各帧用
 *   Shorty 压缩。**本实现不带 `shorty=on`，不请求压缩**，因此不需
 *   要 shorty.js 解压；若服务端意外先发 `'shorty'` 帧，`LiveSocket`
 *   会把它记为 `shortySeen` 并通过 `onShorty` 通知调用方（页面据此
 *   提示“服务端开启了压缩，本页未请求，连接已断开重连”），不静默
 *   丢帧、不把压缩字节当 JSON 解析。
 * - 鉴权（ui-default `components/socket/index.ts` 的 `Sock`）：
 *   同源连接时浏览器自动带 `sid` Cookie；跨源时把 `sid` 追加为查询
 *   参数。本实现沿用同一规则（见 `buildWsUrl`）。
 *
 * 传输选择（见 README“第六批”）：**同源直连 Hydro，不走 BFF 代理**。
 * Next.js Route Handler 接不住 WS 升级请求，BFF 代理 WS 须另起网关
 * 进程；原版默认也是同源（`ws_prefix` 默认 `'/'`，见
 * `hydrooj/src/service/layers/base.ts`），同源 Cookie 自动带上。
 * 开发环境（Next 在 3000、Hydro 在 8888）用
 * `NEXT_PUBLIC_HYDRO_WS_URL` 指到 Hydro/mock 地址，走跨源 + `sid`
 * 查询参数分支（与原版跨源回退一致）。
 */

import { STATUS_TEXTS, STATUS_SHORT } from './status';
import type { JudgeText } from './format';

/** WS 连接状态（供页面右上角状态药丸展示）。 */
export type LiveStatus = 'connecting' | 'open' | 'closed' | 'error';

/** 从 Hydro 推送里转译出的结构化记录（只取页面要用的字段）。 */
export interface LiveRecord {
  _id: string;
  domainId?: string;
  pid?: number;
  uid?: number;
  lang?: string;
  status: number;
  score?: number;
  time?: number;
  memory?: number;
  progress?: number;
  testCases?: {
    id?: number;
    status?: number;
    score?: number;
    time?: number;
    memory?: number;
    message?: JudgeText;
    subtaskId?: number;
    [key: string]: unknown;
  }[];
  compilerTexts?: string[];
  judgeTexts?: JudgeText[];
  subtasks?: Record<string, { status?: number; score?: number; [key: string]: unknown }>;
  [key: string]: unknown;
}

/** 把 Hydro 的 rdoc（JSON 里的原始记录）规整成 LiveRecord。 */
export function toLiveRecord(rdoc: Record<string, unknown>): LiveRecord | null {
  if (!rdoc || typeof rdoc !== 'object') return null;
  const id = rdoc._id;
  const status = rdoc.status;
  if (typeof id !== 'string' || typeof status !== 'number') return null;
  return {
    _id: id,
    domainId: typeof rdoc.domainId === 'string' ? rdoc.domainId : undefined,
    pid: typeof rdoc.pid === 'number' ? rdoc.pid : undefined,
    uid: typeof rdoc.uid === 'number' ? rdoc.uid : undefined,
    lang: typeof rdoc.lang === 'string' ? rdoc.lang : undefined,
    status,
    score: typeof rdoc.score === 'number' ? rdoc.score : undefined,
    time: typeof rdoc.time === 'number' ? rdoc.time : undefined,
    memory: typeof rdoc.memory === 'number' ? rdoc.memory : undefined,
    progress: typeof rdoc.progress === 'number' ? rdoc.progress : undefined,
    testCases: Array.isArray(rdoc.testCases) ? (rdoc.testCases as LiveRecord['testCases']) : undefined,
    compilerTexts: Array.isArray(rdoc.compilerTexts)
      ? (rdoc.compilerTexts as string[])
      : undefined,
    judgeTexts: Array.isArray(rdoc.judgeTexts) ? (rdoc.judgeTexts as JudgeText[]) : undefined,
    subtasks: rdoc.subtasks && typeof rdoc.subtasks === 'object'
      ? (rdoc.subtasks as LiveRecord['subtasks'])
      : undefined,
  };
}

/** 状态文本（全称/简称）反查状态码：只用于 `{html}` 降级解析。 */
const STATUS_BY_TEXT: Record<string, number> = {};
for (const [code, text] of Object.entries(STATUS_TEXTS)) STATUS_BY_TEXT[text] = Number(code);
for (const [code, text] of Object.entries(STATUS_SHORT)) STATUS_BY_TEXT[text] = Number(code);

/** 去掉 HTML 标签与实体，取纯文本（降级解析用；不做完整 HTML 解析）。 */
export function stripHtml(html: string): string {
  return html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&ge;/g, '>=')
    .replace(/\s+/g, ' ')
    .trim();
}

export type RecordListPush =
  | { kind: 'rdoc'; record: LiveRecord }
  | { kind: 'html'; rid: string; patch: Partial<LiveRecord> }
  | { kind: 'error'; message: string }
  | null;

/**
 * 提取服务端错误帧的文案：`{error}` 可能是字符串，也可能是
 * `{name, params}` 对象——Hydro WS 层实测：匿名连 `/record-conn` 时
 * 回 `{"error":{"name":"PrivilegeError","params":[4]}}`。两种形态都要认，
 * 否则错误帧会被静默丢掉。
 */
function errorMessage(obj: Record<string, unknown>): string | null {
  if (typeof obj.error === 'string') return obj.error;
  if (obj.error && typeof obj.error === 'object') {
    const e = obj.error as Record<string, unknown>;
    return typeof e.name === 'string' ? e.name : 'Error';
  }
  return null;
}

/**
 * 解析 `/record-conn` 的一帧。
 * - `{rdoc}`：结构化记录（`noTemplate=1` 时的正常形态）。
 * - `{html}`：`record_main_tr.html` 整行。降级解析：取 `data-rid`、
 *   状态格里的状态文本（反查状态码）与分数、时间/内存格的数值。
 *   行里题目/提交者等格不解析（推送只用来更新状态列，行本身已在页上）。
 * - `{error}`：服务端错误（如 `PermissionError`，原版 `Sock` 收到即关连接）。
 */
export function parseRecordListPush(raw: string): RecordListPush {
  let msg: unknown;
  try {
    msg = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!msg || typeof msg !== 'object') return null;
  const obj = msg as Record<string, unknown>;
  const err = errorMessage(obj);
  if (err !== null) return { kind: 'error', message: err };
  if (obj.rdoc && typeof obj.rdoc === 'object') {
    const record = toLiveRecord(obj.rdoc as Record<string, unknown>);
    return record ? { kind: 'rdoc', record } : null;
  }
  if (typeof obj.html === 'string') {
    const html = obj.html;
    const ridMatch = html.match(/data-rid="([^"]+)"/);
    if (!ridMatch) return null;
    const patch: Partial<LiveRecord> = {};
    // 状态格：<a class="record-status--text ..."><span …>分数</span>状态文本</a>
    const statusAnchor = html.match(
      /<a[^>]*class="[^"]*record-status--text[^"]*"[^>]*>([\s\S]*?)<\/a>/,
    );
    if (statusAnchor) {
      const inner = statusAnchor[1];
      const scoreMatch = inner.match(/<span[^>]*>(-?\d+)<\/span>/);
      if (scoreMatch) patch.score = Number(scoreMatch[1]);
      // 状态格文本是“分数 + 状态全称”（如 `100 Accepted`），反查前先去
      // 掉开头的分数数字；只含文本时（无分数 span）原样查。
      const text = stripHtml(inner).replace(/^(-?\d+)\s*/, '');
      const code = STATUS_BY_TEXT[text];
      if (code !== undefined) patch.status = code;
    }
    const timeMatch = html.match(/<td class="col--time">([\s\S]*?)<\/td>/);
    if (timeMatch) {
      const t = stripHtml(timeMatch[1]).replace(/[^0-9.]/g, '');
      if (t !== '') patch.time = Number(t);
    }
    const memMatch = html.match(/<td class="col--memory">([\s\S]*?)<\/td>/);
    if (memMatch) {
      const m = stripHtml(memMatch[1]).replace(/[^0-9.]/g, '');
      if (m !== '') patch.memory = Number(m);
    }
    if (patch.status === undefined && patch.score === undefined) return null;
    return { kind: 'html', rid: ridMatch[1], patch };
  }
  return null;
}

export type RecordDetailPush =
  | { kind: 'rdoc'; record: LiveRecord }
  | { kind: 'html'; status: number; score?: number; statusText?: string; summaryText?: string }
  | { kind: 'error'; message: string }
  | null;

/**
 * 解析 `/record-detail-conn` 的一帧。
 * - `{rdoc}`：结构化记录（`noTemplate=1` 时的正常形态）。
 * - `{status, status_html, summary_html}`：`status` 本身就是数字码，
 *   直接取；`status_html` 的 `#status` 带 `data-status` 属性可二次核对；
 *   `summary_html` 只取纯文本作展示降级（逐测点表不从 HTML 反解析，
 *   结构化数据以 rdoc 为准）。
 */
export function parseRecordDetailPush(raw: string): RecordDetailPush {
  let msg: unknown;
  try {
    msg = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!msg || typeof msg !== 'object') return null;
  const obj = msg as Record<string, unknown>;
  const err = errorMessage(obj);
  if (err !== null) return { kind: 'error', message: err };
  if (obj.rdoc && typeof obj.rdoc === 'object') {
    const record = toLiveRecord(obj.rdoc as Record<string, unknown>);
    return record ? { kind: 'rdoc', record } : null;
  }
  if (typeof obj.status === 'number') {
    const result: Extract<RecordDetailPush, { kind: 'html' }> = {
      kind: 'html',
      status: obj.status,
    };
    if (typeof obj.status_html === 'string') {
      const dataStatus = obj.status_html.match(/data-status="(\d+)"/);
      if (dataStatus) result.status = Number(dataStatus[1]);
      const text = stripHtml(obj.status_html);
      // 状态文本是全称（STATUS_TEXTS），如 "Accepted"；分数在文本最前。
      const scoreMatch = text.match(/^(-?\d+)\s/);
      if (scoreMatch) result.score = Number(scoreMatch[1]);
      result.statusText = text.replace(/^(-?\d+)\s/, '');
    }
    if (typeof obj.summary_html === 'string') result.summaryText = stripHtml(obj.summary_html);
    return result;
  }
  return null;
}

export type CheckPush = { type: 'log' | 'warn' | 'error'; lines: string[] } | null;

/**
 * 解析 `/manage/check-conn` 的一帧：`{type, payload}`，payload 按
 * `\n` 分行（原版 `manage_dashboard` 页把每行包进一个 `<p>`）。
 */
export function parseCheckPush(raw: string): CheckPush {
  let msg: unknown;
  try {
    msg = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!msg || typeof msg !== 'object') return null;
  const obj = msg as Record<string, unknown>;
  if (obj.type !== 'log' && obj.type !== 'warn' && obj.type !== 'error') return null;
  const payload = typeof obj.payload === 'string' ? obj.payload : '';
  return { type: obj.type, lines: payload.split('\n') };
}

/**
 * 拼 WS 地址（纯函数，可单测；与 ui-default `Sock` 的规则一致）。
 * - 设了 `NEXT_PUBLIC_HYDRO_WS_URL`：绝对地址（开发时指
 *   `ws://127.0.0.1:8888` 或 mock 地址），此时 Cookie 不会自动带上，
 *   须把 `sid` 追加为查询参数（原版跨源回退同款做法；`sid` 从
 *   `document.cookie` 读，调用方也可显式传）。
 * - 未设：同源。**必须拼出绝对地址**：WebSocket 构造器不接受相对地址
 *   （按 WHATWG 规范，`new WebSocket('/…')` 抛 `TypeError: Invalid URL`；
 *   Node 24 实测亦然），按当前页面协议取 `ws:`/`wss:` + `location.host`；
 *   同源下浏览器自动带 `sid` Cookie。生产 ojdev 的 `.env.local` 里
 *   `NEXT_PUBLIC_HYDRO_WS_URL` 为空，故走此分支——第六批误写成相对地址，
 *   导致浏览器里构造即抛错、连接从未建立，是推送不生效的根因
 *   （mock 验证用的是绝对地址，故 11/11 通过、没抓到）。
 * - 非浏览器环境（SSR 时不会调用）才回落相对地址，仅作占位。
 */
export function buildWsUrl(
  path: string,
  query: Record<string, string | number | boolean | undefined>,
  opts: { base?: string; sid?: string } = {},
): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === '') continue;
    params.set(key, String(value));
  }
  const base = opts.base ?? process.env.NEXT_PUBLIC_HYDRO_WS_URL ?? '';
  const cleanPath = path.replace(/^\//, '');
  if (base) {
    const url = new URL(`${base.replace(/\/$/, '')}/${cleanPath}`);
    params.forEach((value, key) => url.searchParams.set(key, value));
    const sid =
      opts.sid ??
      (typeof document !== 'undefined'
        ? document.cookie.match(/(?:^|;\s*)sid=([^;]+)/)?.[1]
        : undefined);
    if (sid && !url.searchParams.has('sid')) {
      url.searchParams.set('sid', decodeURIComponent(sid));
    }
    return url.toString();
  }
  const suffix = `${cleanPath}${params.toString() ? `?${params.toString()}` : ''}`;
  if (typeof window !== 'undefined') {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}/${suffix}`;
  }
  return `/${suffix}`;
}

export interface LiveSocketOptions {
  /** 服务端意外发来 'shorty' 帧时通知（本实现不请求压缩，见文件头）。 */
  onShorty?: () => void;
  /** 收到服务端错误帧（`{error}`）时通知；原版收到即关连接。 */
  onErrorMessage?: (message: string) => void;
  maxRetries?: number;
}

/**
 * 最小 WS 客户端（对标 ui-default `Sock`，不用 `reconnecting-websocket`
 * 依赖，原生 WebSocket + 手动重连）：
 * - 30 秒发一次 `ping` 文本帧；收到 `ping` 回 `pong`，收到 `pong` 忽略。
 * - 收到字面量 `'shorty'` 帧时记 `shortySeen` 并调 `onShorty`（不解析压缩帧）。
 * - 断线自动重连（指数退避，上限 10 秒，最多 100 次）；服务端主动
 *   `close(code >= 4000)`（如详情页判题结束后的 4001）与手动 `close()`
 *   不重连。重连后 `onopen` 再次触发，调用方据此重发订阅
 *   （列表页重发 `{"rids": [...]}`，服务端立即回推这些记录的当前行，
 *   即断线期间的补拉取；详情页服务端在 `prepare` 里立即推一次当前 rdoc）。
 * - 构造永不抛错：`new WebSocket` 失败时走 `onErrorMessage`/`onclose`
 *   回调通知页面，而不是把异常抛进调用方的 `useEffect`。
 */
export class LiveSocket {
  readonly url: string;
  onopen: ((socket: LiveSocket) => void) | null = null;
  onmessage: ((data: string) => void) | null = null;
  onclose: ((code: number, reason: string) => void) | null = null;
  status: LiveStatus = 'connecting';
  shortySeen = false;

  private ws: WebSocket | null = null;
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private retries = 0;
  private manualClose = false;
  private readonly maxRetries: number;
  private readonly onShorty?: () => void;
  private readonly onErrorMessage?: (message: string) => void;

  constructor(url: string, options: LiveSocketOptions = {}) {
    this.url = url;
    this.maxRetries = options.maxRetries ?? 100;
    this.onShorty = options.onShorty;
    this.onErrorMessage = options.onErrorMessage;
    this.connect();
  }

  private connect() {
    this.status = 'connecting';
    let ws: WebSocket;
    try {
      ws = new WebSocket(this.url);
    } catch (err) {
      // 构造即失败（如地址非法）：绝不能把异常抛到调用方的 useEffect 里
      // （会连带卸掉整个组件树）。改为走回调通知；回调在构造返回后才由
      // 调用方挂上，用微任务推迟到挂上之后再触发。
      this.status = 'error';
      const message = err instanceof Error ? err.message : String(err);
      queueMicrotask(() => {
        this.onErrorMessage?.(`无法建立推送连接：${message}`);
        this.onclose?.(0, message);
      });
      return;
    }
    this.ws = ws;
    ws.onopen = () => {
      this.status = 'open';
      this.retries = 0;
      this.pingTimer = setInterval(() => this.send('ping'), 30000);
      this.onopen?.(this);
    };
    ws.onmessage = (event: MessageEvent) => {
      const data = typeof event.data === 'string' ? event.data : '';
      if (data === 'pong') return;
      if (data === 'ping') {
        this.send('pong');
        return;
      }
      if (data === 'shorty') {
        this.shortySeen = true;
        this.onShorty?.();
        return;
      }
      this.onmessage?.(data);
    };
    ws.onclose = (event: CloseEvent) => {
      this.status = 'closed';
      if (this.pingTimer) {
        clearInterval(this.pingTimer);
        this.pingTimer = null;
      }
      this.onclose?.(event.code, event.reason);
      if (this.manualClose || event.code >= 4000) return;
      if (this.retries >= this.maxRetries) return;
      const delay = Math.min(10000, 1000 * 2 ** this.retries);
      this.retries += 1;
      setTimeout(() => {
        if (!this.manualClose) this.connect();
      }, delay);
    };
    ws.onerror = () => {
      this.status = 'error';
    };
  }

  send(data: string) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) this.ws.send(data);
  }

  close() {
    this.manualClose = true;
    if (this.pingTimer) clearInterval(this.pingTimer);
    this.ws?.close();
  }
}
