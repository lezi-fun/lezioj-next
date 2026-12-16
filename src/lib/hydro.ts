/**
 * 注意：本文件是纯模块，绝不能 import `next/headers`（提交表单等
 * 客户端组件也要引本文件的 `bffFetch` / `HydroError`；一旦顶层引了
 * `next/headers`，构建就会报“Pages Router”错。服务端取请求头的
 * 逻辑在 `hydro-server.ts`（仅服务端组件引）。
 * Hydro BFF 客户端（服务端调用 Hydro 的底层封装）。
 *
 * 架构（Phase 0 §4、§5；Phase 1 §1 已验证）：
 * - Hydro 5.1.0 没有面向外部前端的公开 REST API，但 Handler 基类是
 *   双模式的：请求头带 `Accept: application/json` 时，同一条路由直接
 *   回模板上下文的 JSON；不带才渲染 HTML。Hydro 自己的前端
 *   （ui-default 的 `request.ajax`）全部走这条 JSON 路。
 *   所以 BFF 是“薄透传”：固定发 `Accept: application/json` +
 *   `X-Hydro-Inject: uicontext,usercontext,pagename,routemap`，
 *   按页给 JSON 做 TypeScript 类型 + 字段映射即可，不解析 HTML。
 * - 本前端不直连 Hydro、不直读 MongoDB。服务端组件走本文件的
 *   `hydroFetch` 直连 `HYDRO_BASE_URL`；浏览器端走同源 BFF
 *   `/api/hydro/*`（见 `src/app/api/hydro/[...path]/route.ts`）。
 * - 会话：Hydro 用 `sid` Cookie（MongoDB token 表 TYPE_SESSION 记录），
 *   也可走 `Authorization: Bearer <sid>`。服务端调用时从当前请求的
 *   Cookie / Authorization 头取（`getRequestContext()`），原样透传；
 *   登录态由 Hydro 决定，Next.js 不自建 JWT、不自建会话表。
 * - 没有 CSRF token：Hydro POST 只认会话 + Referer host 校验
 *   （BFF 层已删掉 Referer，见 Route Handler 注释）。
 * - 限流：Hydro 5 秒 100 次/用户（或 IP），透传 `X-Forwarded-For`。
 * - 域前缀：多域下路由形如 `/d/:domainId/...`，乐子OJ 单域 system，
 *   1:1 复刻仍保留透传，见 `withDomain()`。
 *
 * Hydro JSON 的特殊形态（Phase 1 §1，调用方必须按此处理）：
 * - 重定向：JSON 模式下重定向是 **200 + 含 `url` 的 JSON**（带
 *   `X-Hydro-Inject` 时还会附 `UiContext`/`UserContext`/`routeMap`，
 *   见 `isHydroRedirect`）
 *   （如匿名访问 `/record` 回 `{"url":"/login?redirect=%2Frecord"}`），
 *   不是 302。见 `isHydroRedirect()`。
 * - 错误：JSON 模式出错回 `{error:{message, params}}` + HTTP 状态码。
 * - 序列化清洗：`_` 开头键一律删掉（`_id` 除外）；`bigint` 变成
 *   `"BigInt::..."` 字符串；`perm/scope` 这类位掩码以字符串形式出现，
 *   前端不要当数字算。
 */

import { localPath, submissionPath } from './navigation';
import type { JudgeText } from './format';

export const HYDRO_BASE_URL = process.env.HYDRO_BASE_URL ?? 'http://127.0.0.1:8888';

/** Hydro 侧返回非 2xx 时抛出的错误（message 取自 `{error}` 体）。 */
export class HydroError extends Error {
  readonly status: number;
  readonly hydroPath: string;

  constructor(status: number, hydroPath: string, message?: string) {
    super(message ?? `Hydro 请求失败：${hydroPath}（HTTP ${status}）`);
    this.name = 'HydroError';
    this.status = status;
    this.hydroPath = hydroPath;
  }
}

/** Hydro JSON 模式的重定向体：`url` + 注入的上下文键，也可能带残留业务字段（见下）。 */
export interface HydroRedirect {
  url: string;
}

/**
 * 判断 Hydro 的 JSON 模式重定向。
 *
 * 框架行为（`framework/base.ts`）：JSON 模式下只要 `response.redirect` 被设置，
 * 就把 `response.body.url = response.redirect` 再序列化，HTTP 仍是 200。
 * `url` 一定是站内相对路径（`this.url()` 生成，以 `/` 开头）。
 *
 * 注意（2026-11-30 公网实测修正 Phase 1 的“仅含 url”判断）：
 * body 里除了 `url` 还可能带残留业务字段——若 handler 的 `prepare()` 在抛权限
 * 错误前已经往 body 里写过字段，残留字段会一起返回。例如匿名 GET
 * `/p/P1000/edit`：`ProblemDetailHandler._prepare` 先把 `pdoc/udoc/psdoc/...`
 * 写进 body，随后 `ProblemManageHandler.prepare` 的 `checkPerm` 对游客抛
 * `PrivilegeError`，框架改成登录跳转，最终 body 是
 * `{pdoc, udoc, psdoc, ..., url: '/login?redirect=%2Fp%2FP1000%2Fedit'}`。
 * 旧版“所有键都必须是上下文键”的判断会漏掉这种形状，误把重定向当成数据
 * 渲染（编辑表单会泄露给匿名用户）。因此判定条件改为：顶层 `url` 为站内
 * 相对路径（以 `/` 开头）即视为重定向。GET 页面成功响应本身不会带顶层
 * 站内 `url`（`judge.ts` 的下载链接是绝对地址，不以 `/` 开头，不受影响）。
 */
export function isHydroRedirect(value: unknown): value is HydroRedirect {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const obj = value as Record<string, unknown>;
  if (typeof obj.url !== 'string' || !obj.url) return false;
  return localPath(obj.url) !== undefined;
}

/**
 * Hydro JSON 模式的错误体：`{error:{message, params}}`。
 *
 * `params` 是位置参数数组（2026-12-01 对 ojdev 实测确认）：
 * 错用户回 `{"message":"User {0} not found.","params":["testnouser999"]}`，
 * 错密码回 `{"message":"Invalid password for user {0}.","params":["lezi"]}`。
 * 按 Hydro 的 i18n 规则把 `{0}`、`{1}`… 替换成对应参数；没有对应
 * 参数的占位符原样保留，不编造、不崩。
 */
export function getHydroErrorMessage(value: unknown): string | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const error = (value as { error?: { message?: unknown; params?: unknown } }).error;
  if (!error || typeof error.message !== 'string') return undefined;
  const params = Array.isArray(error.params) ? error.params : [];
  return error.message.replace(/\{(\d+)\}/g, (match, index) => {
    const param = params[Number(index)];
    return param === undefined || param === null ? match : String(param);
  });
}

/** 服务端向 Hydro 透传当前请求的会话/IP 所需的上下文（见 hydro-server.ts）。 */
export interface HydroRequestContext {
  cookie?: string;
  authorization?: string;
  forwardedFor?: string;
}

export interface HydroFetchOptions extends Omit<RequestInit, 'body'> {
  /** 请求体（FormData / 文件上传等非 JSON 体时用；与 json 二选一）。 */
  body?: BodyInit;
  /** 转发给 Hydro 的 Cookie 头（服务端从 next/headers 取，含 sid）。 */
  cookie?: string;
  /** 转发给 Hydro 的 Authorization 头（如 `Bearer <sid>`）。 */
  authorization?: string;
  /** 透传给 Hydro 的客户端真实 IP，避免 BFF 出口 IP 被单用户限流。 */
  forwardedFor?: string;
  /** 请求体：对象会被 JSON 序列化；FormData / 文件上传直接透传。 */
  json?: unknown;
  /** Hydro POST 动作分发字段（如 `submit`、`upload_file`）。与 json 合并进请求体。 */
  operation?: string;
  /** 已透传好的上下文（`getRequestContext()` 的返回值），与上面三个字段二选一。 */
  context?: HydroRequestContext;
}

/** 给 Hydro 路径补域前缀（单域 system 时原样返回；跨域引用时用 `/d/:domainId/...`）。 */
export function withDomain(path: string, domainId?: string): string {
  if (!domainId || domainId === 'system') return path;
  if (domainId === '.' || domainId === '..' || /[\\/]/.test(domainId)) {
    throw new HydroError(400, path, '域 ID 无效');
  }
  return `/d/${encodeURIComponent(domainId)}/${path.replace(/^\//, '')}`;
}

/**
 * 服务端调用 Hydro 的底层 fetch（只应在 Server Component / Route
 * Handler / Server Action 里调用）。默认发 `Accept: application/json`
 * + `X-Hydro-Inject`，回 JSON；Hydro 回 HTML（不应发生）或 `{error}`
 * 时抛 HydroError；重定向 JSON（含 `url`）原样返回，由调用方识别。
 */
export async function hydroFetch<T = unknown>(
  path: string,
  options: HydroFetchOptions = {},
): Promise<T> {
  const {
    cookie: optCookie,
    authorization: optAuth,
    forwardedFor: optFf,
    context,
    json,
    operation,
    headers,
    body: initBody,
    ...init
  } = options;
  const url = `${HYDRO_BASE_URL.replace(/\/$/, '')}/${path.replace(/^\//, '')}`;
  const cookie = optCookie ?? context?.cookie;
  const authorization = optAuth ?? context?.authorization;
  const forwardedFor = optFf ?? context?.forwardedFor;

  const body =
    json !== undefined
      ? JSON.stringify(operation !== undefined ? { ...json, operation } : json)
      : (initBody as BodyInit | undefined);

  const res = await fetch(url, {
    ...init,
    cache: 'no-store',
    headers: {
      Accept: 'application/json',
      'X-Hydro-Inject': 'uicontext,usercontext,pagename,routemap',
      ...(json !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(cookie ? { Cookie: cookie } : {}),
      ...(authorization ? { Authorization: authorization } : {}),
      ...(forwardedFor ? { 'X-Forwarded-For': forwardedFor } : {}),
      ...headers,
    },
    body,
  });

  const contentType = res.headers.get('content-type') ?? '';
  if (!contentType.includes('application/json')) {
    // 文件下载（octet-stream / text/plain）不在本批页面的调用范围；
    // 页面接口预期只回 JSON，回 HTML 说明打法不对，直接报错别静默吞掉。
    throw new HydroError(
      res.status,
      path,
      `Hydro 回了非 JSON（${contentType || '未知类型'}），无法按模板上下文解析`,
    );
  }
  const data: unknown = await res.json();
  if (!res.ok) {
    throw new HydroError(res.status, path, getHydroErrorMessage(data));
  }
  return checkedResponse<T>(path, data);
}

// 登录、提交、管理等接口的顶层 url 会直接交给浏览器导航。下载链接位于 links 内。
export function checkedResponse<T>(path: string, data: unknown): T {
  if (data && typeof data === 'object' && 'url' in data && data.url) {
    const url = localPath(data.url);
    if (!url) throw new HydroError(502, path, '返回的跳转地址无效');
    return { ...data, url } as T;
  }
  return data as T;
}

/** 浏览器端调用本站 BFF（/api/hydro/*），由 Route Handler 转发到 Hydro。 */
export async function bffFetch<T = unknown>(path: string, init: RequestInit = {}): Promise<T> {
  // Hydro 只看 Accept 头决定回 JSON 还是 HTML（`framework/base.ts:25`：
  // `(accept || '').includes('application/json')`）；浏览器 fetch 默认发
  // `Accept: */*`，不带它 Hydro 会回 HTML。官方前端（ui-default 的
  // `request.ajax`）同样固定发 `Accept: application/json`，此处跟官方保持一致。
  // 调用方显式传了 Accept 时尊重调用方（例如以后有文件下载要 octet-stream）。
  const headers = new Headers(init.headers);
  if (!headers.has('Accept')) headers.set('Accept', 'application/json');
  const res = await fetch(`/api/hydro/${path.replace(/^\//, '')}`, {
    ...init,
    credentials: 'include',
    headers,
  });
  const contentType = res.headers.get('content-type') ?? '';
  let data: unknown = null;
  if (contentType.includes('application/json')) {
    data = (await res.json()) as unknown;
  }
  if (!res.ok) {
    throw new HydroError(res.status, path, getHydroErrorMessage(data));
  }
  return checkedResponse<T>(path, data);
}

/* ------------------------------------------------------------------ */
/* 业务类型：字段以 Phase 0 清单 + Phase 1 实测为准                    */
/* ------------------------------------------------------------------ */

export interface ProblemConfig {
  count?: number;
  timeMin?: number;
  timeMax?: number;
  memoryMin?: number;
  memoryMax?: number;
  type?: string;
  subType?: string;
  langs?: string[];
  target?: string;
  hackable?: boolean;
  [key: string]: unknown;
}

export interface ProblemDoc {
  _id: string;
  docId: number;
  pid: string;
  title: string;
  content?: string;
  tag?: string[];
  hidden?: boolean;
  difficulty?: number | null;
  nSubmit?: number;
  nAccept?: number;
  /** Hydro 把 stats 序列化成字符串（如 `{'AC': 1}`）或对象，两种形态都要容忍。 */
  stats?: string | Record<string, number>;
  config?: ProblemConfig | string;
  data?: { _id: string; name: string; size: number; lastModified?: string }[];
  additional_file?: { _id: string; name: string; size: number }[];
  owner?: number;
}

export interface ProblemListResponse {
  page: number;
  pcount: number;
  /** 总页数（595/100 向上取整 = 6），不是每页条数。 */
  ppcount: number;
  pcountRelation?: string;
  pdocs: ProblemDoc[];
  psdict?: Record<string, { rid?: string; score?: number; status?: number } | null>;
  qs?: string;
  sort?: string;
  [key: string]: unknown;
}

export interface StatementEntry {
  lang: string;
  content: string;
}

export interface ProblemDetailResponse {
  pdoc: ProblemDoc;
  udoc?: { _id: number; uname: string; avatar?: string };
  /** 当前用户做题状态（未登录为 null）：`{rid/score/status/star}`。 */
  psdoc?: { rid?: string; score?: number; status?: number; star?: boolean } | null;
  title?: string;
  solutionCount?: number;
  discussionCount?: number;
  owner_udoc?: { _id: number; uname: string };
  mode?: string;
  tdoc?: Tdoc;
  tsdoc?: ContestStatusDoc | null;
  statements: StatementEntry[];
  stmtLangs?: string[];
  activeLang?: string;
  stmtFiles?: unknown[];
  [key: string]: unknown;
}

export interface RecordDoc {
  _id: string;
  uid: number;
  pid: string | number;
  lang: string;
  code?: string;
  status: number;
  score: number;
  time: number;
  memory: number;
  judgeAt?: string;
  testCases?: {
    id?: number;
    status?: number;
    score?: number;
    time?: number;
    memory?: number;
    // 测点 message 与 judgeTexts 一样是 `string | JudgeMessage`
    //（hydrooj `src/common/types.ts` 的 `TestCase`），对象形须经
    // `formatJudgeText` 展开，直接渲染/ join 会出 "[object Object]"。
    message?: JudgeText;
    [key: string]: unknown;
  }[];
  compilerTexts?: string[];
  judgeTexts?: JudgeText[];
  contest?: string | null;
  [key: string]: unknown;
}

export interface RecordListResponse {
  tdoc?: Tdoc;
  page: number;
  rdocs: RecordDoc[];
  /** uid -> 用户简档（列表页用它显示提交者名字，不再逐个查用户）。 */
  udict?: Record<string, { _id: number; uname: string; avatar?: string }>;
  rcount?: number;
  rpcount?: number;
  [key: string]: unknown;
}

export interface RecordDetailResponse {
  rdoc: RecordDoc;
  tdoc?: Tdoc | null;
  pdoc?: ProblemDoc | null;
  udoc?: { _id: number; uname: string; avatar?: string };
  allRevs?: Record<string, string>;
  [key: string]: unknown;
}

/** 预测试记录的 contest 占位 id（`record.ts` 的 `RECORD_PRETEST`；原版 `record_main_tr.html` 的 `_isPretest` 判定）。 */
export const RECORD_PRETEST_CONTEST = '000000000000000000000000';

/** 记录是否是 hack 记录（`rdoc.files.hack`；原版两处模板都据此隐藏重判按钮）。 */
export function isHackRecord(rdoc: RecordDoc): boolean {
  const files = rdoc.files as { hack?: unknown } | undefined;
  return !!files?.hack;
}

/** 预测试与生成数据使用 23 个前导零的内部 ID，不属于真实比赛。 */
export function isPretestRecord(rdoc: RecordDoc): boolean {
  return String(rdoc.contest ?? '').startsWith(RECORD_PRETEST_CONTEST.slice(0, 23));
}

/**
 * 记录侧的重判/取消分数可显条件（不含权限位）：非 hack 且非 pretest。
 * 原版 `record_main_tr.html:8` 与 `record_detail.html:33` 同款。
 * `files`/`contest` 缺失时按原版模板的 falsy 语义视为“不是”（显示按钮）：
 * 列表 JSON（`PROJECTION_LIST` 含这两字段）与详情全量记录都带它们，
 * 缺失只出现在 WS 推送新插的行（`toLiveRecord` 不带它们），后端
 * `RecordDetailHandler.post()` 同样会拦 hack/pretest，误显只会换来
 * Hydro 的真实报错，不会越权执行。
 */
export function canRejudgeRecord(rdoc: RecordDoc): boolean {
  return !isHackRecord(rdoc) && !isPretestRecord(rdoc);
}

export interface HydroUser {
  _id: number;
  uname: string;
  mail?: string;
  avatar?: string;
  role?: string;
  priv?: number;
  /** 位掩码以 `"BigInt::..."` 字符串形式出现，不要当数字算。 */
  perm?: string;
  scope?: string;
  /** 是否已开启 TFA / WebAuthn（登录页与安全页据此决定显示哪些入口）。 */
  tfa?: boolean;
  authn?: boolean;
  /** 做题统计（域用户设置里的字段；Hydro JSON 里缺失时按 0 / '—' 处理，见原版模板的 `|default(0)`）。 */
  nAccept?: number;
  nSubmit?: number;
  /** 未读站内信数（`user.unreadMsg`；`GET /home/messages` 会清零）。顶栏「站内消息」角标用，缺失时不显示。 */
  unreadMsg?: number;
  nLiked?: number;
  rp?: number;
  rpdelta?: number;
  rpInfo?: Record<string, number>;
  rank?: number;
  level?: number;
  join?: boolean;
  regat?: string;
  loginat?: string;
  bio?: string;
  gender?: number;
  school?: string;
  studentId?: string;
  displayName?: string;
  backgroundImage?: string;
  viewLang?: string;
  timeZone?: string;
  [key: string]: unknown;
}

/* ------------------------------------------------------------------ */
/* 第一批页面的 BFF 适配函数                                           */
/* ------------------------------------------------------------------ */

/** 题目列表：`GET /p?page=&q=&sort=`（Hydro 服务端解析 `q` 的搜索语法）。 */
export async function getProblemList(
  params: { page?: number; q?: string; sort?: string },
  context?: HydroRequestContext,
): Promise<ProblemListResponse> {
  const qs = new URLSearchParams();
  if (params.page && params.page > 1) qs.set('page', String(params.page));
  if (params.q) qs.set('q', params.q);
  if (params.sort) qs.set('sort', params.sort);
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return hydroFetch<ProblemListResponse>(`p${suffix}`, { context });
}

/** 题目详情：`GET /p/:pid`（题面在 `statements` 里，不在 `pdoc.content`）。 */
export async function getProblemDetail(
  pid: string,
  context?: HydroRequestContext,
  tid?: string,
): Promise<ProblemDetailResponse> {
  const suffix = tid ? `?tid=${encodeURIComponent(tid)}` : '';
  return hydroFetch<ProblemDetailResponse>(`p/${encodeURIComponent(pid)}${suffix}`, { context });
}

/* ------------------------------------------------------------------ */
/* 题解（`handler/problem.ts` 的 `ProblemSolutionHandler`，模板           */
/* `problem_solution.html` + `components/comments_solution.html`）。    */
/* 列表按票数倒序（`model/solution.ts` 的 `getMulti` 固定 `.sort({vote: -1})`， */
/* 无排序参数）；`sid` 有值时只回单条题解。回复子文档只有 `_id/content/owner` */
/* 三个字段（`model/document.ts` 的 `push`），没有 `edited` 标记。         */
/* 2026-12-01 对生产站匿名实测：`/p/P1000/solution` 回 200，`pscount: 1`  */
/* （Louis__2013 的 A+B 题解）；`/p/J0001/solution` 回 200，`pscount: 0`。  */
/* ------------------------------------------------------------------ */

/** 题解下的一条回复（`ProblemSolutionDoc.reply[]`）。 */
export interface ProblemSolutionReplyDoc {
  _id: string;
  content: string;
  owner: number;
  [key: string]: unknown;
}

/** 一篇题解（`model/solution.ts` 的 `ProblemSolutionDoc`）。 */
export interface ProblemSolutionDoc {
  _id: string;
  docId?: string;
  content: string;
  owner: number;
  vote?: number;
  reply?: ProblemSolutionReplyDoc[];
  parentId?: number | string;
  parentType?: number;
  [key: string]: unknown;
}

/** `GET /p/:pid/solution`（或 `/p/:pid/solution/:sid` 单条）的回包。 */
export interface ProblemSolutionsResponse {
  psdocs: ProblemSolutionDoc[];
  page: number;
  pcount: number;
  pscount: number;
  udict: Record<string, HydroUser>;
  /** `psid hex -> {docId, vote}`：当前用户对各题解的投票（未登录为空对象）。 */
  pssdict: Record<string, { docId?: string; vote?: number }>;
  pdoc: ProblemDoc;
  sid?: string;
  [key: string]: unknown;
}

/** 题解列表：`GET /p/:pid/solution?page=`；`sid` 有值时取单条（详情页）。 */
export async function getProblemSolutions(
  pid: string,
  params: { page?: number; sid?: string },
  context?: HydroRequestContext,
): Promise<ProblemSolutionsResponse> {
  const qs = new URLSearchParams();
  if (params.page && params.page > 1) qs.set('page', String(params.page));
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  const base = params.sid
    ? `p/${encodeURIComponent(pid)}/solution/${encodeURIComponent(params.sid)}`
    : `p/${encodeURIComponent(pid)}/solution`;
  return hydroFetch<ProblemSolutionsResponse>(`${base}${suffix}`, { context });
}

/** 记录列表：`GET /record?page=&pid=&uidOrName=&lang=&status=`。 */
export async function getRecordList(
  params: {
    page?: number;
    pid?: string;
    uidOrName?: string;
    lang?: string;
    status?: number;
    /** 比赛/作业 docId：Hydro `RecordMainHandler.get` 按 `contest: tid` 过滤（`handler/record.ts:30,47`）。 */
    tid?: string;
  },
  context?: HydroRequestContext,
): Promise<RecordListResponse> {
  const qs = new URLSearchParams();
  if (params.page && params.page > 1) qs.set('page', String(params.page));
  if (params.pid) qs.set('pid', params.pid);
  if (params.uidOrName) qs.set('uidOrName', params.uidOrName);
  if (params.lang) qs.set('lang', params.lang);
  if (params.status !== undefined) qs.set('status', String(params.status));
  if (params.tid) qs.set('tid', params.tid);
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return hydroFetch<RecordListResponse>(`record${suffix}`, { context });
}

/** 记录详情：`GET /record/:rid`（只读展示；实时 WS 推送留待下一批）。 */
export async function getRecordDetail(
  rid: string,
  context?: HydroRequestContext,
): Promise<RecordDetailResponse> {
  return hydroFetch<RecordDetailResponse>(`record/${encodeURIComponent(rid)}`, { context });
}

export interface SubmitResult {
  /** 成功时 Hydro 在 JSON 模式下回 `{"url": "/record/<rid>"}`（200，不是 302）。 */
  url?: string;
  [key: string]: unknown;
}

/**
 * 提交：`POST /p/:pid/submit`，参数 `lang`（必填）+ `code`
 * （Hydro 的 ProblemSubmitHandler.post）。成功回 `{url}`，
 * 未登录回 `{url: "/login?redirect=..."}`，语言不允许等情况抛 HydroError。
 * 注意：**不要带 `operation` 字段**——该 Handler 只有通用 `post()`，
 * 没有 `postSubmit()`，带 `operation: 'submit'` 会 405
 * `MethodNotAllowedError`（2026-12-01 用户在 ojdev 上真实踩到）。
 * 注意：本函数只负责接线正确，生产实交验证留待测试域，不要在生产上实交。
 */
export async function submitProblem(
  pid: string,
  args: { lang: string; code: string; pretest?: boolean; input?: string[]; tid?: string },
  context?: HydroRequestContext,
): Promise<SubmitResult> {
  const json: Record<string, unknown> = { lang: args.lang, code: args.code };
  if (args.pretest !== undefined) json.pretest = args.pretest;
  if (args.input !== undefined) json.input = args.input;
  if (args.tid) json.tid = args.tid;
  return hydroFetch<SubmitResult>(submissionPath(pid, args.tid), {
    method: 'POST',
    json,
    context,
  });
}

/* ------------------------------------------------------------------ */
/* 第二批：用户 / 登录注册 / 设置（Phase 0 §3 G 组 + A 组设置/安全）    */
/* 字段以 hydrooj 5.1.0 源码（handler/user.ts、home.ts、domain.ts）    */
/* 与公网 JSON 实测为准；不写假数据，缺失字段按原版模板的 default 处理 */
/* ------------------------------------------------------------------ */

/** OAuth 登录方式（`GET /login` 的 `loginMethods`；本站实测为空数组，无 OAuth 提供方）。 */
export interface LoginMethod {
  id: string;
  icon?: string;
  text?: string;
  name?: string;
}

export interface LoginPageResponse {
  redirect?: string;
  /** 内置密码登录是否开启（`system.server.login`）；关了就只能走 OAuth。 */
  builtInLogin?: boolean;
  loginMethods?: LoginMethod[];
  [key: string]: unknown;
}

/** 登录页数据：`GET /login?redirect=`。 */
export async function getLoginPage(
  redirect?: string,
  context?: HydroRequestContext,
): Promise<LoginPageResponse> {
  const suffix = redirect ? `?redirect=${encodeURIComponent(redirect)}` : '';
  return hydroFetch<LoginPageResponse>(`login${suffix}`, { context });
}

/** 登录：`POST /login`（通用 post，无 operation）。成功回 `{url}`（JSON 模式 200，非 302），失败抛 HydroError（`{error}`）。 */
export async function loginUser(
  args: { uname: string; password: string; rememberme?: boolean; redirect?: string; tfa?: string },
  context?: HydroRequestContext,
): Promise<SubmitResult> {
  const json: Record<string, unknown> = { uname: args.uname, password: args.password };
  if (args.rememberme !== undefined) json.rememberme = args.rememberme;
  if (args.redirect) json.redirect = args.redirect;
  if (args.tfa) json.tfa = args.tfa;
  return hydroFetch<SubmitResult>('login', { method: 'POST', json, context });
}

/** 登出：`POST /logout`（通用 post）。成功回 `{url: "/"}`。 */
export async function logoutUser(context?: HydroRequestContext): Promise<SubmitResult> {
  return hydroFetch<SubmitResult>('logout', { method: 'POST', json: {}, context });
}

/** TFA/WebAuthn 状态探针：`GET /user/tfa?q=<用户名或邮箱>`，回 `{tfa, authn}`（查无此人也回 false，不抛错）。 */
export async function getTfaStatus(
  q: string,
  context?: HydroRequestContext,
): Promise<{ tfa: boolean; authn: boolean }> {
  return hydroFetch<{ tfa: boolean; authn: boolean }>(`user/tfa?q=${encodeURIComponent(q)}`, {
    context,
  });
}

/** 注册第一步：`POST /register {mail}`（通用 post）。SMTP 校验开时回 `{mail}`（进“邮件已发送”页）；没开时回 `{url: "/register/<code>"}`。 */
export async function registerSendMail(
  mail: string,
  context?: HydroRequestContext,
): Promise<{ url?: string; mail?: string; [key: string]: unknown }> {
  return hydroFetch<{ url?: string; mail?: string }>('register', {
    method: 'POST',
    json: { mail },
    context,
  });
}

export interface RegisterWithCodeResponse {
  /** 注册 token 里的邮箱（SMTP 校验开时有；OAuth 注册时可能没有）。 */
  mail?: string;
  /** OAuth 提供方锁定用户名时为 true，此时用户名不可改（取 token 里的用户名）。 */
  lockUsername?: boolean;
  username?: string;
  redirect?: string;
  [key: string]: unknown;
}

/** 注册第二步取数：`GET /register/:code`（code 无效抛 HydroError）。 */
export async function getRegisterWithCode(
  code: string,
  context?: HydroRequestContext,
): Promise<RegisterWithCodeResponse> {
  return hydroFetch<RegisterWithCodeResponse>(`register/${encodeURIComponent(code)}`, { context });
}

/**
 * 注册第二步：`POST /register/:code {uname, password, verifyPassword, code}`（通用 post）。
 * 用户名规则：3–31 字符（或 2 个汉字）；密码 6–255 字符；两次密码须一致。成功回 `{url}`（跳个人设置页）。
 */
export async function registerWithCode(
  code: string,
  args: { uname: string; password: string; verifyPassword: string },
  context?: HydroRequestContext,
): Promise<SubmitResult> {
  return hydroFetch<SubmitResult>(`register/${encodeURIComponent(code)}`, {
    method: 'POST',
    json: { ...args, code },
    context,
  });
}

/** 找回密码第一步：`POST /lostpass {mail}`（通用 post）。成功回邮件已发送页（`{}` 附近无 url）。 */
export async function lostpassSendMail(
  mail: string,
  context?: HydroRequestContext,
): Promise<{ url?: string; [key: string]: unknown }> {
  return hydroFetch<{ url?: string }>('lostpass', { method: 'POST', json: { mail }, context });
}

/** 找回密码第二步取数：`GET /lostpass/:code`，回 `{uname}`（code 无效抛 HydroError）。 */
export async function getLostpassWithCode(
  code: string,
  context?: HydroRequestContext,
): Promise<{ uname?: string; [key: string]: unknown }> {
  return hydroFetch<{ uname?: string }>(`lostpass/${encodeURIComponent(code)}`, { context });
}

/** 找回密码第二步：`POST /lostpass/:code {code, password, verifyPassword}`。成功回 `{url: "/"}`。 */
export async function resetLostpass(
  code: string,
  args: { password: string; verifyPassword: string },
  context?: HydroRequestContext,
): Promise<SubmitResult> {
  return hydroFetch<SubmitResult>(`lostpass/${encodeURIComponent(code)}`, {
    method: 'POST',
    json: { ...args, code },
    context,
  });
}

export interface UserDetailResponse {
  isSelfProfile?: boolean;
  udoc: HydroUser;
  /** 该用户最近一次会话（`{createAt, updateAt}`），即上次登录时间。 */
  sdoc?: { createAt?: string; updateAt?: string };
  /** 已通过的题目（按 `psdoc` 取的 AC 列表）。 */
  pdocs?: ProblemDoc[];
  /** 通过题目最多的 20 个标签：`[tag, count]`。 */
  tags?: [string, number][];
  /** 参加过的比赛（`{docId, title, rule}`）。 */
  tdocs?: { docId?: number; title?: string; rule?: string }[];
  /** 该用户最近 10 条题解（仅有 `PERM_VIEW_PROBLEM_SOLUTION` 时才有）。 */
  psdocs?: { _id?: string; parentId?: number | string; title?: string; [key: string]: unknown }[];
  /** 题解对应的题目（`docId -> ProblemDoc`）。 */
  pdict?: Record<string, ProblemDoc>;
  [key: string]: unknown;
}

/** 用户主页：`GET /user/:uid`（uid=0 或不存在抛 404 HydroError）。 */
export async function getUserDetail(
  uid: string | number,
  context?: HydroRequestContext,
): Promise<UserDetailResponse> {
  return hydroFetch<UserDetailResponse>(`user/${encodeURIComponent(String(uid))}`, { context });
}

export interface RankingResponse {
  udocs: HydroUser[];
  /** 符合条件（rp>0 且已入域）的用户总数，用于分页。 */
  upcount?: number;
  ucount?: number;
  page?: number;
  [key: string]: unknown;
}

/** 排名：`GET /ranking?page=`（默认每页 100 人，`pagination.ranking` 默认值）。 */
export async function getRanking(
  page = 1,
  context?: HydroRequestContext,
): Promise<RankingResponse> {
  const suffix = page > 1 ? `?page=${page}` : '';
  return hydroFetch<RankingResponse>(`ranking${suffix}`, { context });
}

/** 单条设置项（`GET /home/settings/:category` 的 `settings` 数组元素；`range` 为 select 的候选项）。 */
export interface HydroSetting {
  key: string;
  name?: string;
  desc?: string;
  type?: string;
  subType?: string;
  family?: string;
  flag?: number;
  range?: Record<string, string> | string[] | unknown;
  value?: unknown;
  [key: string]: unknown;
}

export interface HomeSettingsResponse {
  category: string;
  page_name?: string;
  /** 当前用户文档（各设置项的当前值就取自这里）。 */
  current?: HydroUser;
  /** preference/account 是数组；domain 是 Schema 对象，需调用方归一化（见 normalizeSettings）。 */
  settings?: HydroSetting[] | Record<string, unknown>;
  [key: string]: unknown;
}

/**
 * 把 `settings` 归一化为数组：preference/account 本来就是数组；
 * domain 那组是 Schema 对象时，从 `properties` 或顶层键里抽（跳过
 * `setting_storage` 家族的统计字段：rp/nAccept/nSubmit/…）。
 */
const DOMAIN_STORAGE_KEYS = new Set([
  'rpInfo',
  'nAccept',
  'nSubmit',
  'nLiked',
  'rp',
  'rpdelta',
  'rank',
  'level',
  'join',
]);

export function normalizeSettings(settings: HomeSettingsResponse['settings']): HydroSetting[] {
  if (!settings) return [];
  if (Array.isArray(settings)) return settings;
  const obj = settings as Record<string, unknown>;
  // domain 那组是 Schema 对象：只认 `properties` 里的定义，或顶层键值
  // 本身就是“像设置定义的对象”（含 type/description/desc/default/meta
  // 之一）。其他形态（如回显/异常体）一律不渲染，免得把无关字段当成设置项。
  const props = obj.properties as Record<string, unknown> | undefined;
  const candidates: Record<string, unknown> | undefined =
    props && typeof props === 'object'
      ? props
      : Object.values(obj).every(
            (v) =>
              v !== null &&
              typeof v === 'object' &&
              ('type' in (v as Record<string, unknown>) ||
                'description' in (v as Record<string, unknown>) ||
                'desc' in (v as Record<string, unknown>) ||
                'default' in (v as Record<string, unknown>) ||
                'meta' in (v as Record<string, unknown>)),
          ) && Object.keys(obj).length > 0
        ? (obj as Record<string, unknown>)
        : undefined;
  if (!candidates) return [];
  return Object.entries(candidates)
    .filter(([key]) => !DOMAIN_STORAGE_KEYS.has(key))
    .map(([key, value]) => {
      const v = (value ?? {}) as Record<string, unknown>;
      return {
        key,
        name: (v.description as string) ?? (v.desc as string) ?? key,
        desc: (v.desc as string) ?? '',
        type: (v.type as string) ?? 'text',
        family: (v.family as string) ?? '',
        flag: (v.flag as number) ?? 0,
        range: v.range as HydroSetting['range'],
        value: v.default,
      };
    });
}

/* ------------------------------------------------------------------ */
/* 站内消息（B 批：Hydro `handler/home.ts` HomeMessagesHandler）      */
/* 原版路由 `GET /home/messages`（须 PRIV_USER_PROFILE，即登录态），     */
/* 模板 home_messages.html 本身只是 `#messagePad` 挂载点，真正 UI 在   */
/* ui-default/components/messagepad（左会话列表 + 右消息流 + 底部输入）。*/
/* ------------------------------------------------------------------ */

/** 站内信 flag（`model/message.ts` MessageModel）：1 未读、4 富文本、8 系统信息、16 i18n。 */
export const MESSAGE_FLAG_UNREAD = 1;
export const MESSAGE_FLAG_RICHTEXT = 4;
export const MESSAGE_FLAG_INFO = 8;
export const MESSAGE_FLAG_I18N = 16;

/** 单条站内信（`interface.ts` MessageDoc；`_id` 是 ObjectId 字符串，前 4 字节是秒级时间戳）。 */
export interface MessageDoc {
  _id: string;
  from: number;
  to: number | number[];
  content: string;
  flag: number;
}

/** 一个会话（按对方 uid 分组；`udoc` 含对方 uname/avatarUrl）。 */
export interface MessageDialogue {
  _id: number;
  udoc: HydroUser & { avatarUrl?: string };
  messages: MessageDoc[];
}

/** `GET /home/messages` 回包：`{messages: {<对方 uid>: MessageDialogue}}`。 */
export interface MessagesResponse {
  messages?: Record<string, MessageDialogue>;
  [key: string]: unknown;
}

/**
 * 站内信取数：`GET /home/messages`。
 * 注意：Hydro 的 get() 里会把当前用户的 `unreadMsg` 计数清零（`user.setById(..., { unreadMsg: 0 })`），
 * 但单条消息的 FLAG_UNREAD 不清——所以“未读”角标以各条消息的 flag 为准，且只在本次会话内
 * 按“打开过该会话”清掉（见 MessagePad 的 readDialogueIds），不要指望刷新后角标还在。
 * 未登录回重定向 JSON（isHydroRedirect 判）。
 */
export async function getMessages(
  context?: HydroRequestContext,
): Promise<MessagesResponse> {
  return hydroFetch<MessagesResponse>('home/messages', { context });
}

/** 发站内信：`POST /home/messages`，`operation=send`，`{uid, content}`（须 PRIV_SEND_MESSAGE；成功回 `{mdoc, udoc}` + back 的 `{url}`）。 */
export async function sendMessage(
  uid: number,
  content: string,
): Promise<{ mdoc?: MessageDoc; udoc?: HydroUser; url?: string }> {
  return bffFetch('home/messages', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ operation: 'send', uid, content }),
  });
}

/**
 * 删站内信：`POST /home/messages`，`operation=deleteMessage`，`{messageId}`。
 * 只有发信人能删（对方发来的删不动，Hydro 抛 PermissionError）。
 */
export async function deleteMessage(messageId: string): Promise<{ url?: string }> {
  return bffFetch('home/messages', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ operation: 'deleteMessage', messageId }),
  });
}

/**
 * 用户搜索（给“新建会话”用）：`GET /d/system/api/users?domainId=system&args={"search": "...", "limit": 10}`。
 * Hydro 的 UserApi.users：先按 id/uname/邮箱精确匹配，再按前缀补齐（最多 10 条），回 `[{_id, uname, avatarUrl, ...}]`。
 * 2026-12-01 用 ojdev BFF 未登录实测：搜 "lezi" 回 1 条（uid 2，uname lezi，带 avatarUrl）。
 */
export async function searchUsers(query: string): Promise<HydroUser[]> {
  const args = encodeURIComponent(JSON.stringify({ search: query, limit: 10 }));
  const result = await bffFetch<HydroUser[] | { error?: unknown }>(
    `d/system/api/users?domainId=system&args=${args}`,
  );
  return Array.isArray(result) ? result : [];
}

/** ObjectId 前 4 字节是秒级时间戳（消息流按它排序、显示时间用）。 */
export function objectIdTimestamp(id: string): number {
  const n = parseInt(id.slice(0, 8), 16);
  return Number.isNaN(n) ? 0 : n;
}

/* ------------------------------------------------------------------ */
/* 首页（C 批：Hydro `handler/home.ts` HomeHandler.get，模板 main.html） */
/* 首页是栏目配置驱动的：`hydrooj.homepage` YAML 定两栏（本站实测 9/3），  */
/* 每栏若干 section；`GET /` 回 `{contents: [{width, sections: [[name,  */
/* payload], ...]}], udict, domain}`。section 名与 payload 形态见       */
/* `partials/homepage/*.html`。注意 BFF 的 `[...path]` 接不住空路径，    */
/* 首页只能由服务端组件经 hydroFetch('') 直连 Hydro 取（浏览器端不要调）。 */
/* ------------------------------------------------------------------ */

export interface HomepageResponse {
  contents?: { width: number; sections: [string, unknown][] }[];
  udict?: Record<string, HydroUser>;
  domain?: { _id?: string; name?: string; bulletin?: string; avatar?: string; [key: string]: unknown };
  [key: string]: unknown;
}

/** 首页取数：`GET /`（公开，无需登录；各 section 按权限过滤，游客只能看到公开内容）。 */
export async function getHomepage(
  context?: HydroRequestContext,
): Promise<HomepageResponse> {
  return hydroFetch<HomepageResponse>('', { context });
}

/** 个人设置取数：`GET /home/settings/:category`（category 只能是 preference/account/domain；未登录回重定向 JSON）。 */
export async function getHomeSettings(
  category: string,
  context?: HydroRequestContext,
): Promise<HomeSettingsResponse> {
  return hydroFetch<HomeSettingsResponse>(`home/settings/${encodeURIComponent(category)}`, {
    context,
  });
}

/**
 * 个人设置保存：`POST /home/settings/:category`（通用 post，无 operation）。
 * 注意 Hydro 的 `set()` 对 boolean 的处理：只有值是字符串 `'on'` 才算 true，
 * JSON 的 `true` 会被当成 false——所以调用方须把勾选的 boolean 发成 `'on'`，
 * 未勾选的从 body 里去掉、但列进 `booleanKeys`（Hydro 会据此补 false）。
 * 成功时 Hydro `back()`，JSON 模式回 `{url}`。
 */
export async function saveHomeSettings(
  category: string,
  values: Record<string, unknown>,
  booleanKeys: Record<string, boolean>,
  context?: HydroRequestContext,
): Promise<SubmitResult> {
  return hydroFetch<SubmitResult>(`home/settings/${encodeURIComponent(category)}`, {
    method: 'POST',
    json: { category, ...values, booleanKeys },
    context,
  });
}

export interface HomeSecuritySession {
  /** 会话 id 的 md5（Hydro 侧已脱敏，删会话时就传这个值）。 */
  _id?: string;
  isCurrent?: boolean;
  createIp?: string;
  updateIp?: string;
  createAt?: string;
  updateAt?: string;
  updateUa?: string;
  createUa?: string;
  updateUaInfo?: { browser?: { name?: string }; os?: { name?: string }; [key: string]: unknown };
  updateGeoip?: { city?: string; country?: string; [key: string]: unknown } | string;
  [key: string]: unknown;
}

export interface HomeSecurityResponse {
  sudoUid?: number | null;
  sessions?: HomeSecuritySession[];
  authenticators?: {
    credentialID?: string;
    name?: string;
    credentialType?: string;
    regat?: number;
    [key: string]: unknown;
  }[];
  geoipProvider?: string;
  /** 已绑定的 OAuth 账号（`{platform, ...}`；mail 平台不显示）。 */
  relations?: { platform?: string; [key: string]: unknown }[];
  loginMethods?: LoginMethod[];
  [key: string]: unknown;
}

/**
 * 安全页取数：`GET /home/security`。**需要 sudo**（1 小时内验证过）：
 * 未 sudo 时 Hydro 回重定向 JSON（`{url: "/user/sudo?...}`），调用方按重定向处理。
 */
export async function getHomeSecurity(
  context?: HydroRequestContext,
): Promise<HomeSecurityResponse> {
  return hydroFetch<HomeSecurityResponse>('home/security', { context });
}

/**
 * 安全页 POST（按 `operation` 分发到 `postXxx`；都需要 sudo，未 sudo 时回 `{url: "/user/sudo..."}`）：
 * - changePassword `{current, password, verifyPassword}`：成功后全部会话失效，跳登录页；
 * - changeMail `{password, mail}`：发验证邮件到新邮箱，成功回邮件已发送页；
 * - deleteToken `{tokenDigest}`：删指定会话（digest 是列表里 `_id` 的 md5 值）；
 * - deleteAllTokens：删全部会话，跳登录页；
 * - enableTfa `{code, secret}`：secret 是 TOTP 密钥（客户端生成，见 `src/lib/totp.ts`），code 是 6 位验证码；
 * - disableTfa：关闭 TFA。
 * WebAuthn（postRegister/postEnableAuthn/postDisableAuthn）本批只做占位说明，不接线。
 */
export async function postHomeSecurity(
  operation:
    | 'changePassword'
    | 'changeMail'
    | 'deleteToken'
    | 'deleteAllTokens'
    | 'enableTfa'
    | 'disableTfa',
  args: Record<string, unknown>,
  context?: HydroRequestContext,
): Promise<SubmitResult & { mail?: string }> {
  return hydroFetch<SubmitResult & { mail?: string }>('home/security', {
    method: 'POST',
    json: args,
    operation,
    context,
  });
}

/** sudo 验证：`POST /user/sudo {password, tfa?}`。成功回 `{url}`（回原操作）或 sudo 重定向页数据。 */
export async function postSudo(
  args: { password?: string; tfa?: string },
  context?: HydroRequestContext,
): Promise<SubmitResult> {
  return hydroFetch<SubmitResult>('user/sudo', { method: 'POST', json: args, context });
}

export interface HomeDomainResponse {
  ddocs?: {
    _id?: string;
    name?: string;
    bulletin?: string;
    avatar?: string;
    [key: string]: unknown;
  }[];
  canManage?: Record<string, boolean>;
  role?: Record<string, string>;
  [key: string]: unknown;
}

/** 我的域列表：`GET /home/domain`（未登录回重定向 JSON）。 */
export async function getHomeDomain(context?: HydroRequestContext): Promise<HomeDomainResponse> {
  return hydroFetch<HomeDomainResponse>('home/domain', { context });
}

/** 新建域：`POST /home/domain/create {id, name, bulletin, avatar?}`。成功回 `{url: "/domain/dashboard?domainId=..."}`。 */
export async function createDomain(
  args: { id: string; name: string; bulletin: string; avatar?: string },
  context?: HydroRequestContext,
): Promise<SubmitResult> {
  return hydroFetch<SubmitResult>('home/domain/create', {
    method: 'POST',
    json: args,
    context,
  });
}

export interface DomainDashboardResponse {
  domain?: {
    _id?: string;
    name?: string;
    bulletin?: string;
    avatar?: string;
    owner?: number;
    [key: string]: unknown;
  };
  owner?: HydroUser;
  [key: string]: unknown;
}

/** 域仪表盘（只读）：`GET /domain/dashboard`（需 `PERM_EDIT_DOMAIN`，否则 Hydro 抛错/重定向）。 */
export async function getDomainDashboard(
  domainId = 'system',
  context?: HydroRequestContext,
): Promise<DomainDashboardResponse> {
  return hydroFetch<DomainDashboardResponse>(withDomain('domain/dashboard', domainId), { context });
}

export interface DomainEditResponse {
  current?: {
    _id?: string;
    name?: string;
    bulletin?: string;
    avatar?: string;
    host?: string | string[];
    [key: string]: unknown;
  };
  /** 域设置的 Schema 列表（只读展示用，本批不接写接口）。 */
  settings?: HydroSetting[] | Record<string, unknown>;
  [key: string]: unknown;
}

/** 域设置（只读）：`GET /domain/edit`（需 `PERM_EDIT_DOMAIN`）。写接口本批不接，见页面说明。 */
export async function getDomainEdit(
  domainId = 'system',
  context?: HydroRequestContext,
): Promise<DomainEditResponse> {
  return hydroFetch<DomainEditResponse>(withDomain('domain/edit', domainId), { context });
}

/**
 * 注销账号：`POST /user/delete {password}`。Hydro 不会立即删号，
 * 而是排一个 7 天后执行的删除任务，回 `user_delete_pending` 页。
 * 本函数只接线，页面上必须写清 7 天延迟。
 */
export async function deleteUser(
  password: string,
  context?: HydroRequestContext,
): Promise<{ url?: string; [key: string]: unknown }> {
  return hydroFetch<{ url?: string }>('user/delete', {
    method: 'POST',
    json: { password },
    context,
  });
}

/* ------------------------------------------------------------------ */
/* 第三批：管理后台（Phase 0 §3 I 组系统管理 + H 组域管理 + B 组题目管理） */
/* 字段以 hydrooj 5.1.0 源码（handler/manage.ts、domain.ts、problem.ts） */
/* 与 @hydrooj/common 的 permission.ts 为准；不写假数据                */
/* ------------------------------------------------------------------ */

/**
 * 权限位（`@hydrooj/common@0.0.11` permission.ts）：
 * - PRIV 是 32 位整数特权位：`PRIV_EDIT_SYSTEM = 1 << 0`（系统管理入口），
 *   root 的 priv 为 -1（全 1），按位与同样成立。
 * - PERM 是 64+ 位 bigint 域权限位，JSON 里以 `"BigInt::..."` 字符串出现：
 *   `PERM_EDIT_DOMAIN = 1n << 1n`，`PERM_CREATE_PROBLEM = 1n << 4n`，
 *   `PERM_EDIT_PROBLEM = 1n << 5n`。root 的 perm 为 -1n，同样全 1。
 * 服务端页面以 Hydro 实际返回的 401/403 为准做权限说明页；这里的位
 * 检查只用于导航显隐与“进页前先判”的辅助判断，不代替 Hydro 校验。
 */
export const PRIV_EDIT_SYSTEM = 1;
export const PRIV_SET_PERM = 2;
/** `builtin.ts` 的 `PRIV_USER_PROFILE: 1 << 2`（已登录用户；发帖/回帖等入口须它）。 */
export const PRIV_USER_PROFILE = 4;
/** `PRIV_READ_RECORD_CODE: 1 << 7`（读他人记录的代码；`@hydrooj/common@0.0.11` `permission.ts` 的 PRIV 一节）。 */
export const PRIV_READ_RECORD_CODE = 128;
/** `PERM_READ_RECORD_CODE = 1n << 12n`（读全部记录的代码；同上 `permission.ts` 的 perm_record 一节）。 */
export const PERM_READ_RECORD_CODE = BigInt(1) << BigInt(12);
/** `PERM_VIEW_USER_PRIVATE_INFO = 1n << 67n`（查看域中用户的私有信息，如 displayName；同上）。 */
export const PERM_VIEW_USER_PRIVATE_INFO = BigInt(1) << BigInt(67);
export const PERM_EDIT_DOMAIN = BigInt(2);
export const PERM_CREATE_PROBLEM = BigInt(16);
export const PERM_EDIT_PROBLEM = BigInt(32);
/** `PERM_EDIT_PROBLEM_SELF = 1n << 6n`（题主改自己的题，见 `common/permission.ts`）。 */
export const PERM_EDIT_PROBLEM_SELF = BigInt(64);
/** `PERM_VIEW_PROBLEM = 1n << 7n`；`PERM_VIEW_PROBLEM_HIDDEN = 1n << 8n`。 */
export const PERM_VIEW_PROBLEM = BigInt(128);
export const PERM_VIEW_PROBLEM_HIDDEN = BigInt(256);
/** `PERM_READ_PROBLEM_DATA = 1n << 10n`（下载他人题目的测试数据须它）。 */
export const PERM_READ_PROBLEM_DATA = BigInt(1024);
/** `PERM_REJUDGE_PROBLEM = 1n << 13n`（`@hydrooj/common@0.0.11` permission.ts；`ProblemDetailHandler.postRejudge` 校验它）。 */
export const PERM_REJUDGE_PROBLEM = BigInt(1) << BigInt(13);
/** `PERM_REJUDGE = 1n << 14n`（`src/common/permission.ts`；原版 `record_main_tr.html:8` 与 `record_detail.html:33` 的重判门）。 */
export const PERM_REJUDGE = BigInt(1) << BigInt(14);

/**
 * 题解权限（`common/permission.ts` 的 Problem Solution 一节；
 * 中文名见 `src/lib/i18n-perms.ts` 的 `perm_problem_solution` 分组）。
 * 查看规则（`handler/problem.ts` 的 `ProblemSolutionHandler.get`）：
 * 本题已通过、或持有 `PERM_VIEW_PROBLEM_SOLUTION_ACCEPT` 时只要求
 * `PERM_VIEW_PROBLEM_SOLUTION`；否则同样要求它——本站游客（PERM_BASIC）
 * 与注册用户（PERM_DEFAULT）默认都有这两位，所以匿名也能看题解。
 * 编辑/删除：原版题解列表模板把 `comment_edit_perm` 写成 `PERM_NEVER`，
 * 界面上只给“本人 + *_SELF”档（见 `components/solution/solution-detail.tsx`）。
 */
export const PERM_VIEW_PROBLEM_SOLUTION = BigInt(1) << BigInt(15);
export const PERM_VIEW_PROBLEM_SOLUTION_ACCEPT = BigInt(1) << BigInt(65);
export const PERM_CREATE_PROBLEM_SOLUTION = BigInt(1) << BigInt(16);
export const PERM_VOTE_PROBLEM_SOLUTION = BigInt(1) << BigInt(17);
export const PERM_EDIT_PROBLEM_SOLUTION = BigInt(1) << BigInt(18);
export const PERM_EDIT_PROBLEM_SOLUTION_SELF = BigInt(1) << BigInt(19);
export const PERM_DELETE_PROBLEM_SOLUTION = BigInt(1) << BigInt(20);
export const PERM_DELETE_PROBLEM_SOLUTION_SELF = BigInt(1) << BigInt(21);
export const PERM_REPLY_PROBLEM_SOLUTION = BigInt(1) << BigInt(22);
export const PERM_EDIT_PROBLEM_SOLUTION_REPLY_SELF = BigInt(1) << BigInt(24);
export const PERM_DELETE_PROBLEM_SOLUTION_REPLY = BigInt(1) << BigInt(25);
export const PERM_DELETE_PROBLEM_SOLUTION_REPLY_SELF = BigInt(1) << BigInt(26);

/** 把 Hydro 的 `"BigInt::123"` / `"BigInt::-1"` 字符串解析成 bigint，解析失败回 null。 */
export function parsePermString(value: string | undefined): bigint | null {
  if (!value || typeof value !== 'string') return null;
  const raw = value.startsWith('BigInt::') ? value.slice('BigInt::'.length) : value;
  try {
    return BigInt(raw);
  } catch {
    return null;
  }
}

/** 当前用户是否有某 PRIV 特权位（priv 缺失按无权限计）。 */
export function hasPriv(user: HydroUser | null | undefined, bit: number): boolean {
  if (!user || typeof user.priv !== 'number') return false;
  return (user.priv & bit) !== 0;
}

/** 当前用户是否有某 PERM 域权限位（perm 是 `"BigInt::..."` 字符串；缺失按无权限计）。 */
export function hasDomainPerm(user: HydroUser | null | undefined, bit: bigint): boolean {
  if (!user) return false;
  const perm = parsePermString(user.perm);
  if (perm === null) return false;
  return (perm & bit) !== BigInt(0);
}

/** `PERMS_BY_FAMILY` 里的权限条目：key 是 `"BigInt::..."` 字符串，log2(key) 即复选框的值（见 domain_permission.html）。 */
export function permBitIndex(key: string | undefined): number | null {
  const value = parsePermString(key);
  if (value === null || value <= BigInt(0)) return null;
  return value.toString(2).length - 1;
}

export interface DomainCurrentResponse {
  domain?: {
    _id?: string;
    lower?: string;
    owner?: number;
    name?: string;
    bulletin?: string;
    avatar?: string;
    roles?: Record<string, unknown>;
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

/** 当前域信息：官方 API `domain.current`（Phase 1 §2.2 匿名实测通）。 */
export async function getDomainCurrent(
  context?: HydroRequestContext,
): Promise<DomainCurrentResponse> {
  return hydroFetch<DomainCurrentResponse>('d/system/api/domain.current?args={}', { context });
}

/* ---------------- 系统管理（manage.ts） ---------------- */

/**
 * 系统管理入口的权限门：`SystemHandler.prepare` 要求 `PRIV_EDIT_SYSTEM`。
 * `/manage` 本身只做重定向到 `/manage/dashboard`（`SystemMainHandler.get`）。
 */

/** 仪表盘取数：`GET /manage/dashboard`（body 为空，模板只含域信息与重启按钮；域信息另调 `getDomainCurrent`）。 */
export async function getManageDashboard(
  context?: HydroRequestContext,
): Promise<Record<string, unknown>> {
  return hydroFetch<Record<string, unknown>>('manage/dashboard', { context });
}

/**
 * 重启服务：`POST /manage/dashboard`，`operation=restart`。
 * **危险操作**：原版直接 `pm2 reload` 整个 Hydro 进程（且要求 pm2 启动，
 * 否则抛 `NotLaunchedByPM2Error`）。本批只做确认弹窗 + 权限校验，
 * 不在无测试域的情况下实交（见 `DangerousAction` 组件）。
 */
export async function restartSystem(
  context?: HydroRequestContext,
): Promise<SubmitResult> {
  return hydroFetch<SubmitResult>('manage/dashboard', {
    method: 'POST',
    json: {},
    operation: 'restart',
    context,
  });
}

export interface ManageScript {
  description?: string;
  hidden?: boolean;
  [key: string]: unknown;
}

export interface ManageScriptsResponse {
  /** 脚本 id -> 脚本定义（`global.Hydro.script`；只有 `description/hidden` 等可序列化字段会到 JSON）。 */
  scripts?: Record<string, ManageScript>;
  [key: string]: unknown;
}

/** 脚本列表：`GET /manage/script`（需 sudo，未 sudo 回重定向 JSON）。 */
export async function getManageScripts(
  context?: HydroRequestContext,
): Promise<ManageScriptsResponse> {
  return hydroFetch<ManageScriptsResponse>('manage/script', { context });
}

/**
 * 运行脚本：`POST /manage/script {id, args}`（通用 post，无 operation；
 * `args` 是 JSON 字符串，默认 `'{}'`）。成功回 `{rid}` 并跳记录详情
 * （`{url: "/record/<rid>"}`）。脚本在 Hydro 侧以判题任务形式跑，
 * 结果进记录（`record.add(..., {type: 'pretest'})`）。
 * 注意：脚本会改库（如 `cleanUserEffect` 清用户数据、`rating` 重算 RP），
 * 页面上必须先弹确认框；`cleanUserEffect` 按危险操作处理（确认后不实交）。
 */
export async function runManageScript(
  id: string,
  args: string,
  context?: HydroRequestContext,
): Promise<SubmitResult & { rid?: string }> {
  return hydroFetch<SubmitResult & { rid?: string }>('manage/script', {
    method: 'POST',
    json: { id, args },
    context,
  });
}

export interface ManageSettingsResponse {
  /** 当前值表，键是设置全键（如 `server.url`）。 */
  current?: Record<string, unknown>;
  settings?: HydroSetting[] | Record<string, unknown>;
  [key: string]: unknown;
}

/** 系统设置取数：`GET /manage/setting`（需 sudo；`settings` 为 SYSTEM_SETTINGS，`current` 为当前值）。 */
export async function getManageSettings(
  context?: HydroRequestContext,
): Promise<ManageSettingsResponse> {
  return hydroFetch<ManageSettingsResponse>('manage/setting', { context });
}

/**
 * 系统设置保存：`POST /manage/setting`（通用 post，需 sudo）。
 * body 必须是嵌套结构（原版 `partials/setting.html` 的输入名是 dotted key，
 * 框架解析成 `{server: {url: ...}}`；handler 按 `${key}.${subkey}` 逐项 `set()`）：
 * `{server: {url: '...'}, booleanKeys: {server: {allowRegister: true}}}`。
 * boolean 项只有 `'on'` 才算 true（见 `manage.ts` 的 `set()`），
 * 未勾选的列进 `booleanKeys`；`FLAG_SECRET` 项留空表示不改（不发送）。
 */
export async function saveManageSettings(
  body: Record<string, unknown>,
  context?: HydroRequestContext,
): Promise<SubmitResult> {
  return hydroFetch<SubmitResult>('manage/setting', {
    method: 'POST',
    json: body,
    context,
  });
}

export interface ManageConfigResponse {
  /** 配置的 JSON Schema（`Schema.intersect(...).toJSON()`）。 */
  schema?: unknown;
  /** 当前配置的 YAML 文本（secret 项已被替换成 `[hidden]`）。 */
  value?: string;
  [key: string]: unknown;
}

/** 系统原始配置取数：`GET /manage/config`（需 sudo；secret 项回 `[hidden]`，保存时须原样回传才不覆盖）。 */
export async function getManageConfig(
  context?: HydroRequestContext,
): Promise<ManageConfigResponse> {
  return hydroFetch<ManageConfigResponse>('manage/config', { context });
}

/**
 * 系统原始配置保存：`POST /manage/config {value}`（YAML 文本，需 sudo）。
 * **危险操作**：直接 `saveConfig` 全站配置，写错即断站。本批只做确认弹窗 +
 * 权限校验，不在无测试域的情况下实交（见 `DangerousAction` 组件）。
 */
export async function saveManageConfig(
  value: string,
  context?: HydroRequestContext,
): Promise<SubmitResult> {
  return hydroFetch<SubmitResult>('manage/config', {
    method: 'POST',
    json: { value },
    context,
  });
}

export interface ImportedUserDraft {
  email: string;
  username: string;
  password: string;
  displayName?: string;
  [key: string]: unknown;
}

export interface UserImportResponse {
  /** 解析出的用户草稿（`draft=true` 预览时只有这个，不建号）。 */
  users?: ImportedUserDraft[];
  /** 逐行校验信息 + 末尾的 `N users found.`。 */
  messages?: string[];
  [key: string]: unknown;
}

/** 批量导入取数：`GET /manage/userimport`（body 只有 `users: []`）。 */
export async function getUserImport(
  context?: HydroRequestContext,
): Promise<UserImportResponse> {
  return hydroFetch<UserImportResponse>('manage/userimport', { context });
}

/**
 * 批量导入：`POST /manage/userimport {users, draft}`（通用 post）。
 * `users` 是多行文本，每行 `邮箱<TAB/逗号>用户名<TAB/逗号>密码[<TAB/逗号>显示名[<TAB/逗号>额外 JSON]]`；
 * `draft=true` 只解析校验不建号（原版“预览”按钮），`draft=false` 才建号并返回 `messages`。
 */
export async function importUsers(
  users: string,
  draft: boolean,
  context?: HydroRequestContext,
): Promise<UserImportResponse> {
  return hydroFetch<UserImportResponse>('manage/userimport', {
    method: 'POST',
    json: { users, draft },
    context,
  });
}

export interface ManageUserPrivEntry {
  _id: number;
  uname: string;
  avatar?: string;
  /** PRIV 特权位整数（root 为 -1；-1 与 allPriv 禁止改，见 `SystemUserPrivHandler.post`）。 */
  priv: number;
  [key: string]: unknown;
}

export interface UserPrivResponse {
  /** priv 非默认且非 0 的用户 + priv 为 0（被禁）的用户，各最多 1000 条。 */
  udocs?: ManageUserPrivEntry[];
  defaultPriv?: number;
  /** PRIV 字典（已去掉 PRIV_DEFAULT/PRIV_NEVER/PRIV_NONE/PRIV_ALL）。 */
  Priv?: Record<string, number>;
  [key: string]: unknown;
}

/** 用户权限列表取数：`GET /manage/userpriv`（需 sudo；支持 `?extraIgnore=` 排除特定 priv 值）。 */
export async function getUserPrivs(
  context?: HydroRequestContext,
): Promise<UserPrivResponse> {
  return hydroFetch<UserPrivResponse>('manage/userpriv', { context });
}

/**
 * 改用户权限：`POST /manage/userpriv {uid, priv, system}`（通用 post，需 sudo）。
 * - `system=false`：改单个用户的 priv；改超管（priv -1 / allPriv）抛 `CannotEditSuperAdminError`；
 * - `system=true`：批量把所有默认 priv 用户改成 `priv`，并改 `default.priv`（影响全站新/默认用户）。
 */
export async function setUserPriv(
  uid: number,
  priv: number,
  system: boolean,
  context?: HydroRequestContext,
): Promise<SubmitResult> {
  return hydroFetch<SubmitResult>('manage/userpriv', {
    method: 'POST',
    json: { uid, priv, system },
    context,
  });
}

/* ---------------- 域管理（domain.ts） ---------------- */

/**
 * 域管理入口的权限门：`ManageHandler.prepare` 要求 `PERM_EDIT_DOMAIN`；
 * 多数子页另需 sudo（见各函数注释）。
 * 非 system 域须把域 ID 放在 /d/:domainId/ 路径中，确保 Hydro 加载该域信息。
 */

export interface DomainRole {
  _id: string;
  /** 角色权限位掩码（`"BigInt::..."` 字符串；root 为 -1n）。 */
  perm?: string;
  [key: string]: unknown;
}

export interface DomainUserEntry {
  _id: number;
  uname: string;
  avatar?: string;
  role?: string;
  join?: boolean;
  displayName?: string;
  [key: string]: unknown;
}

export interface DomainUsersResponse {
  roles?: DomainRole[];
  /** 按角色分组的用户表：`{root: [...], default: [...], guest: [...]}`。 */
  rudocs?: Record<string, DomainUserEntry[]>;
  domain?: { _id?: string; name?: string; owner?: number; [key: string]: unknown };
  [key: string]: unknown;
}

/** 域成员列表取数：`GET /domain/user`（需 sudo；`?format=raw` 时回纯文本版 `domain_user_raw.html` 的数据）。 */
export async function getDomainUsers(
  domainId = 'system',
  context?: HydroRequestContext,
): Promise<DomainUsersResponse> {
  return hydroFetch<DomainUsersResponse>(withDomain('domain/user', domainId), { context });
}

/**
 * 批量设角色：`POST /domain/user`，`operation=setUsers`，`{uids, role, join}`（需 sudo）。
 * `join=true` 且未开 `server.allowInvite` 时还需 `PRIV_MANAGE_ALL_DOMAIN`。
 * 注意：uids 含域主时抛 `ForbiddenError`。
 */
export async function setDomainUsers(
  domainId: string,
  uids: number[],
  role: string,
  join: boolean,
  context?: HydroRequestContext,
): Promise<SubmitResult> {
  return hydroFetch<SubmitResult>(withDomain('domain/user', domainId), {
    method: 'POST',
    json: { uids, role, join },
    operation: 'setUsers',
    context,
  });
}

/**
 * 踢出域：`POST /domain/user`，`operation=kick`，`{uids}`（需 sudo）。
 * 被踢者角色变 `guest`、join 变 false，并收到站内信通知。
 * **危险操作**（删用户）：本批只做确认弹窗 + 权限校验，不在无测试域的情况下实交。
 */
export async function kickDomainUsers(
  domainId: string,
  uids: number[],
  context?: HydroRequestContext,
): Promise<SubmitResult> {
  return hydroFetch<SubmitResult>(withDomain('domain/user', domainId), {
    method: 'POST',
    json: { uids },
    operation: 'kick',
    context,
  });
}

export interface PermEntry {
  /** 权限位掩码（`"BigInt::..."` 字符串）。 */
  key: string;
  desc?: string;
  family?: string;
  [key: string]: unknown;
}

export interface DomainPermissionsResponse {
  roles?: DomainRole[];
  /** 按 family 分组的权限表（`PERMS_BY_FAMILY`，见 `model/builtin.ts` 的 PERMS 清单）。 */
  PERMS_BY_FAMILY?: Record<string, PermEntry[]>;
  domain?: { _id?: string; name?: string; [key: string]: unknown };
  [key: string]: unknown;
}

/** 权限矩阵取数：`GET /domain/permission`（需 sudo；root 列不可改，由页面禁用）。 */
export async function getDomainPermissions(
  domainId = 'system',
  context?: HydroRequestContext,
): Promise<DomainPermissionsResponse> {
  return hydroFetch<DomainPermissionsResponse>(withDomain('domain/permission', domainId), {
    context,
  });
}

/**
 * 保存权限矩阵：`POST /domain/permission`（通用 post，需 sudo）。
 * body 是 `{角色: [位序号, ...]}`（位序号 = `log2(perm.key)`，原版复选框的 value；
 * 1000 是占位行，服务端跳过；root 角色服务端跳过不改）。
 */
export async function saveDomainPermissions(
  domainId: string,
  roles: Record<string, (string | number)[]>,
  context?: HydroRequestContext,
): Promise<SubmitResult> {
  return hydroFetch<SubmitResult>(withDomain('domain/permission', domainId), {
    method: 'POST',
    json: roles,
    context,
  });
}

export interface DomainRolesResponse {
  roles?: DomainRole[];
  domain?: { _id?: string; name?: string; [key: string]: unknown };
  [key: string]: unknown;
}

/** 角色列表取数：`GET /domain/role`（需 sudo；`roles` 含各角色的用户数统计字段）。 */
export async function getDomainRoles(
  domainId = 'system',
  context?: HydroRequestContext,
): Promise<DomainRolesResponse> {
  return hydroFetch<DomainRolesResponse>(withDomain('domain/role', domainId), { context });
}

/**
 * 新建角色：`POST /domain/role`，`operation=add`，`{role}`。
 * 角色名只允许数字/字母/下划线（`Types.Role`）；新角色初始权限取 `default` 角色的。
 */
export async function addDomainRole(
  domainId: string,
  role: string,
  context?: HydroRequestContext,
): Promise<SubmitResult> {
  return hydroFetch<SubmitResult>(withDomain('domain/role', domainId), {
    method: 'POST',
    json: { role },
    operation: 'add',
    context,
  });
}

/**
 * 删除角色：`POST /domain/role`，`operation=delete`，`{roles: [...]}`（需 sudo）。
 * 内置角色 `root/default/guest` 不可删（服务端抛 `ValidationError`）。
 */
export async function deleteDomainRoles(
  domainId: string,
  roles: string[],
  context?: HydroRequestContext,
): Promise<SubmitResult> {
  return hydroFetch<SubmitResult>(withDomain('domain/role', domainId), {
    method: 'POST',
    json: { roles },
    operation: 'delete',
    context,
  });
}

export interface DomainGroup {
  name: string;
  uids: number[];
  [key: string]: unknown;
}

export interface DomainGroupsResponse {
  domain?: { _id?: string; name?: string; [key: string]: unknown };
  groups?: DomainGroup[];
  [key: string]: unknown;
}

/** 用户组列表取数：`GET /domain/group`。 */
export async function getDomainGroups(
  domainId = 'system',
  context?: HydroRequestContext,
): Promise<DomainGroupsResponse> {
  return hydroFetch<DomainGroupsResponse>(withDomain('domain/group', domainId), { context });
}

/** 新建/更新用户组：`POST /domain/group`，`operation=update`，`{name, uids}`。 */
export async function updateDomainGroup(
  domainId: string,
  name: string,
  uids: number[],
  context?: HydroRequestContext,
): Promise<SubmitResult> {
  return hydroFetch<SubmitResult>(withDomain('domain/group', domainId), {
    method: 'POST',
    json: { name, uids },
    operation: 'update',
    context,
  });
}

/** 删除用户组：`POST /domain/group`，`operation=del`，`{name}`。 */
export async function deleteDomainGroup(
  domainId: string,
  name: string,
  context?: HydroRequestContext,
): Promise<SubmitResult> {
  return hydroFetch<SubmitResult>(withDomain('domain/group', domainId), {
    method: 'POST',
    json: { name },
    operation: 'del',
    context,
  });
}

export interface JoinSettingsResponse {
  /** 可选角色列表（`[[role, role], ...]`，不含 guest）。 */
  rolesWithText?: [string, string][];
  /** 当前加入设置；`null` 表示不允许加入。`method`：0 不允许 / 1 任意加入 / 2 凭邀请码。 */
  joinSettings?: {
    method?: number;
    role?: string;
    group?: string;
    expire?: string | null;
    code?: string;
  } | null;
  /** 有效期选项：`{0: 'Keep current expiration', 3: 'In 3 hours', 24: 'In 1 day', 72, 168, 720, -1: 'Never expire'}`。 */
  expirations?: Record<string, string>;
  url_prefix?: string;
  [key: string]: unknown;
}

/** 加入申请设置取数：`GET /domain/join_applications`。 */
export async function getJoinApplications(
  domainId = 'system',
  context?: HydroRequestContext,
): Promise<JoinSettingsResponse> {
  return hydroFetch<JoinSettingsResponse>(withDomain('domain/join_applications', domainId), {
    context,
  });
}

/**
 * 保存加入设置：`POST /domain/join_applications`（通用 post，需 sudo）。
 * `expire`：0 保持当前有效期、-1 永不过期、其余为小时数（3/24/72/168/720）；
 * `method=2`（凭邀请码）时 `invitationCode` 必填；`method=0` 时其余字段忽略。
 */
export async function saveJoinSettings(
  domainId: string,
  args: {
    method: number;
    role?: string;
    group?: string;
    expire?: number;
    invitationCode?: string;
  },
  context?: HydroRequestContext,
): Promise<SubmitResult> {
  return hydroFetch<SubmitResult>(withDomain('domain/join_applications', domainId), {
    method: 'POST',
    json: args,
    context,
  });
}

/**
 * 域设置保存：`POST /domain/edit`（通用 post；只认 `DOMAIN_SETTINGS_BY_KEY` 里的键，
 * 其余忽略；boolean 项未勾选的列进 `booleanKeys`）。成功跳域仪表盘。
 */
export async function saveDomainEdit(
  domainId: string,
  body: Record<string, unknown>,
  context?: HydroRequestContext,
): Promise<SubmitResult> {
  return hydroFetch<SubmitResult>(withDomain('domain/edit', domainId), {
    method: 'POST',
    json: body,
    context,
  });
}

/* ---------------- 题目管理（problem.ts） ---------------- */

export interface ProblemEditResponse {
  pdoc: ProblemDoc;
  additional_file?: { _id: string; name: string; size: number }[];
  /** 题面各语言条目 JSON 字符串（原版编辑器的 `content` 文本框就填这个，见 `problem_edit.html`）。 */
  statementsJSON?: string;
  /**
   * 题面语言：Hydro 的 `i18n.langs(false)` 回对象（`{zh: '简体中文', …}`），
   * 不是数组（见 `lib/i18n.ts`）；前端曾按 `string[]` 直接 `.map` 致整页
   * 白屏。取数后一律走 `normalizeStatementLangs` 归一化再用。
   */
  statementLangs?: string[] | Record<string, string>;
  [key: string]: unknown;
}

/**
 * 题目编辑取数：`GET /p/:pid/edit`。
 * 权限：`ProblemManageHandler.prepare`——题主有 `PERM_EDIT_PROBLEM_SELF` 即可，
 * 否则需 `PERM_EDIT_PROBLEM`。
 */
export async function getProblemEdit(
  pid: string,
  context?: HydroRequestContext,
): Promise<ProblemEditResponse> {
  return hydroFetch<ProblemEditResponse>(`p/${encodeURIComponent(pid)}/edit`, { context });
}

/**
 * 题目编辑保存：`POST /p/:pid/edit`（通用 post）。
 * 参数：`title`（必填）、`content`（题面各语言条目 JSON 字符串，原样回传）、
 * `pid`（新题号，留空不改；改题号时若已存在抛错）、`hidden`（bool）、
 * `tag`（逗号分隔字符串，服务端 `parseCategory` 解析）、`difficulty`（0–10 的整数）。
 * 成功跳题目详情页。
 */
export async function saveProblemEdit(
  pid: string,
  args: {
    title: string;
    content: string;
    pid?: string;
    hidden?: boolean;
    tag?: string;
    difficulty?: number;
  },
  context?: HydroRequestContext,
): Promise<SubmitResult> {
  return hydroFetch<SubmitResult>(`p/${encodeURIComponent(pid)}/edit`, {
    method: 'POST',
    json: args,
    context,
  });
}

/**
 * 题目批量操作：`POST /p`，`operation=hide|unhide|delete`，`{pids: [docId, ...]}`。
 * 挂在 `ProblemMainHandler`（列表页）上，pids 是 `docId`（数字），不是题号字符串。
 * `delete` 为危险操作，调用方必须先弹确认框。
 */
export async function manageProblems(
  operation: 'hide' | 'unhide' | 'delete',
  pids: number[],
  context?: HydroRequestContext,
): Promise<SubmitResult> {
  return hydroFetch<SubmitResult>('p', {
    method: 'POST',
    json: { pids },
    operation,
    context,
  });
}

/* ------------------------------------------------------------------ */
/* 第四批：比赛 + 作业 + 训练（Phase 0 §3 D 组 + E 组）                */
/* 字段以 hydrooj 5.1.0 源码（handler/contest.ts、homework.ts、       */
/* training.ts、model/contest.ts、interface.ts）与 2026-11-30 公网    */
/* JSON 实测为准；不写假数据。站内现状：比赛/作业/训练列表目前均为空  */
/* （公网实测 tdocs: []），页面须能正确渲染空列表。                   */
/* ------------------------------------------------------------------ */

/**
 * 比赛/作业/训练的权限位（`@hydrooj/common@0.0.11` permission.ts，
 * `hydrooj/src/model/builtin.ts` 的 PERMS 清单）：
 * 游客（Guest，perm `BigInt::37483536664552833153`）有 VIEW_CONTEST /
 * VIEW_CONTEST_SCOREBOARD / VIEW_TRAINING / VIEW_HOMEWORK，但没有
 * ATTEND_CONTEST / ATTEND_HOMEWORK（2026-11-30 实算确认）——匿名可看
 * 列表/详情/榜单，报名/领取/加入训练须登录（报名另需对应 ATTEND 位）。
 */
export const PERM_VIEW_CONTEST = BigInt(1) << BigInt(41);
export const PERM_VIEW_CONTEST_SCOREBOARD = BigInt(1) << BigInt(42);
export const PERM_VIEW_CONTEST_HIDDEN_SCOREBOARD = BigInt(1) << BigInt(43);
export const PERM_CREATE_CONTEST = BigInt(1) << BigInt(44);
export const PERM_ATTEND_CONTEST = BigInt(1) << BigInt(45);
export const PERM_VIEW_TRAINING = BigInt(1) << BigInt(46);
export const PERM_CREATE_TRAINING = BigInt(1) << BigInt(47);
export const PERM_EDIT_TRAINING = BigInt(1) << BigInt(48);
export const PERM_EDIT_TRAINING_SELF = BigInt(1) << BigInt(49);
export const PERM_EDIT_CONTEST = BigInt(1) << BigInt(50);
export const PERM_EDIT_CONTEST_SELF = BigInt(1) << BigInt(51);
export const PERM_VIEW_HOMEWORK = BigInt(1) << BigInt(52);
export const PERM_VIEW_HOMEWORK_SCOREBOARD = BigInt(1) << BigInt(53);
export const PERM_VIEW_HOMEWORK_HIDDEN_SCOREBOARD = BigInt(1) << BigInt(54);
export const PERM_CREATE_HOMEWORK = BigInt(1) << BigInt(55);
export const PERM_ATTEND_HOMEWORK = BigInt(1) << BigInt(56);
export const PERM_EDIT_HOMEWORK = BigInt(1) << BigInt(57);
export const PERM_EDIT_HOMEWORK_SELF = BigInt(1) << BigInt(58);
export const PERM_PIN_TRAINING = BigInt(1) << BigInt(63);
export const PERM_VIEW_HIDDEN_CONTEST = BigInt(1) << BigInt(68);
export const PERM_VIEW_HIDDEN_HOMEWORK = BigInt(1) << BigInt(69);

/** 赛制显示名（`model/contest.ts` 的 `RULES[rule].TEXT`；homework 是隐藏赛制，TEXT 为 'Assignment'）。 */
export const CONTEST_RULE_TEXT: Record<string, string> = {
  acm: 'XCPC',
  oi: 'OI',
  ioi: 'IOI',
  strictioi: 'IOI(Strict)',
  ledo: 'Ledo',
  homework: 'Assignment',
};

/** 列表页赛制筛选只列非隐藏赛制（`ContestListHandler.get` 的 `rules` 过滤逻辑）。 */
export const CONTEST_LIST_RULES = ['acm', 'oi', 'ioi', 'strictioi', 'ledo'];

export interface HydroFileInfo {
  _id: string;
  name: string;
  size: number;
  lastModified?: string;
}

/**
 * 比赛/作业共用的文档（`interface.ts` 的 `Tdoc`；比赛与作业同表同结构，
 * 以 `rule` 区分，作业的 rule 为 `'homework'`）。
 * JSON 里 `docId` 是 ObjectId 的十六进制字符串，日期是 ISO 字符串。
 */
export interface Tdoc {
  _id: string;
  docId: string;
  docType?: number;
  beginAt: string;
  endAt: string;
  attend?: number;
  title: string;
  content: string;
  rule: string;
  pids: number[];
  rated?: boolean;
  assign?: string[];
  files?: HydroFileInfo[];
  privateFiles?: HydroFileInfo[];
  allowViewCode?: boolean;
  allowPrint?: boolean;
  keepScoreboardHidden?: boolean;
  lockAt?: string | null;
  unlocked?: boolean;
  autoHide?: boolean;
  balloon?: Record<string, string | { color: string; name: string }>;
  /** 每题满分（缺省 100；`showScore` 当且仅当有值不为 100 时为 true）。 */
  score?: Record<string, number>;
  langs?: string[];
  allowTeam?: boolean;
  /** 限时参赛（小时）：从首次打开比赛算起须在 X 小时内完成；无则为整场时长。 */
  duration?: number | null;
  penaltySince?: string;
  penaltyRules?: Record<string, number>;
  description?: string;
  dag?: TrainingNode[];
  owner?: number;
  maintainer?: number[];
  [key: string]: unknown;
}

export interface TrainingNode {
  _id: number;
  title: string;
  requireNids: number[];
  pids: number[];
  /** 节点正文（Markdown；`partials/training_detail.html` 用 `node['content']|markdown` 渲染）。 */
  content?: string;
}

/**
 * 训练文档。注意不用 `Omit<Tdoc, ...>`：`Tdoc` 带 `[key: string]: unknown`
 * 索引签名，`Omit` 后声明属性（`title`/`docId` 等）会被吞成 `unknown`
 *（2026-11-30 build 实测）；直接继承 `Tdoc`，`dag` 收窄为必填即可。
 */
export interface TrainingDoc extends Tdoc {
  description: string;
  pin?: number;
  dag: TrainingNode[];
}

/** 参赛状态（`ContestDetailBaseHandler.tsdocAsPublic()` 的公开子集）。 */
export interface ContestStatusDoc {
  attend?: number;
  subscribe?: number;
  startAt?: string;
  endAt?: string;
  displayName?: string;
  members?: number[];
  [key: string]: unknown;
}

/** 榜单单元格（`interface.ts` 的 `ScoreboardNode`；`rows[0]` 是表头行）。 */
export interface ScoreboardNode {
  type: 'string' | 'rank' | 'user' | 'email' | 'record' | 'records' | 'problem' | 'solved' | 'time' | 'total_score';
  value: string;
  raw?: unknown;
  score?: number;
  style?: string;
  hover?: string;
}

export type ScoreboardRow = ScoreboardNode[];

/* ---------------- 比赛状态判断（model/contest.ts 原样复刻） ---------------- */

function toTime(value: string | undefined | null): number | null {
  if (!value) return null;
  const t = new Date(value).getTime();
  return Number.isNaN(t) ? null : t;
}

/** `isNew`：开始前 1 天以上（`Date.now() < beginAt - 1 天`）。 */
export function isContestNew(tdoc: Tdoc): boolean {
  const begin = toTime(tdoc.beginAt);
  return begin !== null && Date.now() < begin - 86400000;
}

/** `isUpcoming`：开始前 7 天内。 */
export function isContestUpcoming(tdoc: Tdoc): boolean {
  const begin = toTime(tdoc.beginAt);
  if (begin === null) return false;
  const now = Date.now();
  return now > begin - 7 * 86400000 && now < begin;
}

export function isContestNotStarted(tdoc: Tdoc): boolean {
  const begin = toTime(tdoc.beginAt);
  return begin !== null && new Date() < new Date(begin);
}

/**
 * `isOngoing`：场内时间且个人限时未耗尽。
 * 个人结束时间（`tsdoc.endAt`，提前结束或限时）到了即不算进行中；
 * `duration` 限时赛：`startAt + duration 小时` 到了即不算进行中。
 */
export function isContestOngoing(tdoc: Tdoc, tsdoc?: ContestStatusDoc | null): boolean {
  const now = new Date();
  const begin = toTime(tdoc.beginAt);
  const end = toTime(tdoc.endAt);
  if (begin === null || end === null) return false;
  const tsEnd = toTime(tsdoc?.endAt);
  if (tsEnd !== null && tsEnd <= now.getTime()) return false;
  if (tsdoc?.startAt && tdoc.duration) {
    const start = toTime(tsdoc.startAt);
    if (start !== null && start <= Date.now() - Math.floor(tdoc.duration * 3600000)) return false;
  }
  return begin <= now.getTime() && now.getTime() < end;
}

/** `isDone`：场结束，或个人结束时间到了，或个人限时耗尽。 */
export function isContestDone(tdoc: Tdoc, tsdoc?: ContestStatusDoc | null): boolean {
  const now = new Date();
  const end = toTime(tdoc.endAt);
  if (end !== null && end <= now.getTime()) return true;
  const tsEnd = toTime(tsdoc?.endAt);
  if (tsEnd !== null && tsEnd <= now.getTime()) return true;
  if (tsdoc?.startAt && tdoc.duration) {
    const start = toTime(tsdoc.startAt);
    if (start !== null && start <= Date.now() - Math.floor(tdoc.duration * 3600000)) return true;
  }
  return false;
}

/** `isLocked`（封榜）：`lockAt` 已过且未解锁。 */
export function isContestLocked(tdoc: Tdoc, time = new Date()): boolean {
  if (!tdoc.lockAt) return false;
  const lock = toTime(tdoc.lockAt);
  return lock !== null && lock < time.getTime() && !tdoc.unlocked;
}

/** `isExtended`（作业延期中）：`penaltySince <= now < endAt`。 */
export function isHomeworkExtended(tdoc: Tdoc): boolean {
  const penalty = toTime(tdoc.penaltySince);
  const end = toTime(tdoc.endAt);
  if (penalty === null || end === null) return false;
  const now = Date.now();
  return penalty <= now && now < end;
}

/** 首页、比赛与作业页共用同一组状态文案，包含个人限时。 */
export function contestStatusText(tdoc: Tdoc, tsdoc?: ContestStatusDoc | null): string {
  if (isContestNew(tdoc)) return '未开始';
  if (isContestNotStarted(tdoc)) return '即将开始';
  if (isContestOngoing(tdoc, tsdoc)) return '进行中';
  return '已结束';
}

/** `render_duration`：`duration`（小时，保留 1 位小数），无则按 `(endAt-beginAt)` 算。 */
export function contestDurationHours(tdoc: Tdoc): number {
  if (tdoc.duration) return Math.round(tdoc.duration * 10) / 10;
  const begin = toTime(tdoc.beginAt);
  const end = toTime(tdoc.endAt);
  if (begin === null || end === null) return 0;
  return Math.round(((end - begin) / 3600000) * 10) / 10;
}

/** 榜单/题目列表的题号字母：0→A、25→Z、26→AA（`@hydrooj/utils` 的 `getAlphabeticId`）。 */
export function getAlphabeticId(index: number): string {
  let result = '';
  let i = index;
  do {
    result = String.fromCharCode(65 + (i % 26)) + result;
    i = Math.floor(i / 26) - 1;
  } while (i >= 0);
  return result;
}

/** 榜单单元格分数着色（原版 `utils.status.getScoreColor` 的分档：满分绿、部分得分橙、0 分默认）。 */
export function scoreboardScoreColor(score: number | undefined): string | undefined {
  if (score === undefined) return undefined;
  if (score >= 100) return 'var(--score-full, #16a34a)';
  if (score > 0) return 'var(--score-partial, #d97706)';
  return undefined;
}

export interface ContestListResponse {
  page: number;
  tpcount: number;
  qs?: string;
  rule?: string;
  tdocs: Tdoc[];
  /** `docId -> {attend}`（当前用户对每场比赛的参赛状态）。 */
  tsdict?: Record<string, ContestStatusDoc>;
  groups?: string[];
  group?: string;
  q?: string;
  [key: string]: unknown;
}

/**
 * 比赛列表：`GET /contest?rule=&group=&page=&q=`（`ContestListHandler.get`）。
 * 排序：`endAt` 倒序再 `beginAt` 倒序；分页按 `pagination.contest`（默认每页 10 场）。
 * `q` 搜标题：长度 ≥2 时子串匹配，否则前缀匹配；`group` 不在用户分组里时 Hydro 抛 `NotAssignedError`。
 */
export async function getContestList(
  params: { rule?: string; group?: string; page?: number; q?: string },
  context?: HydroRequestContext,
): Promise<ContestListResponse> {
  const qs = new URLSearchParams();
  if (params.rule) qs.set('rule', params.rule);
  if (params.group) qs.set('group', params.group);
  if (params.page && params.page > 1) qs.set('page', String(params.page));
  if (params.q) qs.set('q', params.q);
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return hydroFetch<ContestListResponse>(`contest${suffix}`, { context });
}

export interface ContestDetailResponse {
  tdoc: Tdoc;
  /** 公开的参赛状态（未参赛时 `attend` 缺失；`startAt` 为个人开始时间）。 */
  tsdoc?: ContestStatusDoc | null;
  udict?: Record<string, HydroUser>;
  /** 参赛队伍（`allowTeam` 且已登录时才有）。 */
  team_vdocs?: { _id: number; displayName?: string; members?: number[] }[];
  /** 参赛且已开始后可见的私有文件；未参赛/未开始时为空数组。 */
  files?: HydroFileInfo[];
  [key: string]: unknown;
}

/**
 * 比赛详情：`GET /contest/:tid`（`ContestDetailHandler.get`）。
 * 注意：`tdoc._code`（邀请码）以 `_` 开头，JSON 序列化时会被删掉，
 * 前端无法据此判断比赛是否设了邀请码——报名表单的邀请码框一律以
 * “可选”形式出现，空码发给无码比赛同样通过（原版只在 `_code` 非空时校验）。
 */
export async function getContestDetail(
  tid: string,
  context?: HydroRequestContext,
): Promise<ContestDetailResponse> {
  return hydroFetch<ContestDetailResponse>(`contest/${encodeURIComponent(tid)}`, { context });
}

export interface ContestProblemListResponse {
  tdoc: Tdoc;
  tsdoc?: ContestStatusDoc | null;
  /** `pid -> ProblemDoc`（比赛内投影：题面统计等字段按比赛规则裁剪）。 */
  pdict?: Record<string, ProblemDoc>;
  /** `pid -> journal`（当前用户的每题提交：`{rid, pid, score, status}`）。 */
  psdict?: Record<string, { rid?: string; score?: number; status?: number; penaltyScore?: number; [key: string]: unknown }>;
  udict?: Record<string, HydroUser>;
  /** `rid -> RecordDoc`（可看记录时才有完整记录，否则只有 `{_id}` 占位）。 */
  rdict?: Record<string, RecordDoc>;
  /** 本场提交（按 `canViewRecord` 决定是否脱敏）。 */
  rdocs?: RecordDoc[];
  /** 是否显示“满分”列：`tdoc.score` 里有不为 100 的值时为 true。 */
  showScore?: boolean;
  /** 赛后重测的修正记录（`pid -> {rid, ...}`，仅已结束且可看记录时有）。 */
  correction?: Record<string, { rid?: string; [key: string]: unknown }>;
  canViewRecord?: boolean;
  /** 澄清（`{subject, content, owner, ...}`；subject 0 综合问题、-1 技术问题、其余为题号 docId）。 */
  tcdocs?: { _id?: string; subject?: number; content?: string; owner?: number; [key: string]: unknown }[];
  [key: string]: unknown;
}

/**
 * 比赛题目列表：`GET /contest/:tid/problems`（`ContestProblemListHandler.get`）。
 * 未开始抛 `ContestNotLiveError`；未参赛且未结束抛 `ContestNotAttendedError`。
 * 注意：打开本页即开始计时——已参赛且未开始计时、比赛进行中时，Hydro 会把
 * `startAt` 写成现在（限时赛的个人计时从此开始），页面上须注明这一点。
 */
export async function getContestProblems(
  tid: string,
  context?: HydroRequestContext,
): Promise<ContestProblemListResponse> {
  return hydroFetch<ContestProblemListResponse>(`contest/${encodeURIComponent(tid)}/problems`, {
    context,
  });
}

export interface ScoreboardResponse {
  tdoc: Tdoc;
  tsdoc?: ContestStatusDoc | null;
  /** `rows[0]` 是表头行，其余是选手行（`ScoreboardNode[]`）。 */
  rows: ScoreboardRow[];
  /** `uid -> 用户简档`（组队时含 `teamMembers`）。 */
  udict?: Record<string, HydroUser & { teamMembers?: number[] }>;
  /** `pid -> ProblemDoc`（表头的问题列用它取标题与通过/提交数）。 */
  pdict?: Record<string, ProblemDoc>;
  page_name?: string;
  /** 可按分组过滤榜单的分组列表。 */
  groups?: { name?: string; uids?: number[] }[];
  /** 可用的导出视图（html/csv/ghost 等）。 */
  availableViews?: Record<string, string>;
  [key: string]: unknown;
}

/**
 * 榜单：`GET /contest/:tid/scoreboard`（`ContestScoreboardHandler.get`，
 * 路由由 `ScoreboardService` 回调注册，Phase 1 §4.3 已确认）。
 * 未开始抛 `ContestNotLiveError`；封榜/隐藏期间非主办方抛
 * `ContestScoreboardHiddenError`（有 `PERM_VIEW_CONTEST_HIDDEN_SCOREBOARD`
 * 或题主本人除外）。`view` 为 `html/csv/ghost` 时回文件下载（二进制），
 * 不走本函数（导出链接直接走 BFF `/api/hydro/contest/:tid/scoreboard/:view`，
 * Route Handler 原样透传二进制）。
 */
export async function getContestScoreboard(
  tid: string,
  view = 'default',
  context?: HydroRequestContext,
): Promise<ScoreboardResponse> {
  const path =
    view === 'default'
      ? `contest/${encodeURIComponent(tid)}/scoreboard`
      : `contest/${encodeURIComponent(tid)}/scoreboard/${encodeURIComponent(view)}`;
  return hydroFetch<ScoreboardResponse>(path, { context });
}

/** 作业榜单：`GET /homework/:tid/scoreboard`（与比赛榜单同一 Handler，`homework.ts` 注册）。 */
export async function getHomeworkScoreboard(
  tid: string,
  context?: HydroRequestContext,
): Promise<ScoreboardResponse> {
  return hydroFetch<ScoreboardResponse>(`homework/${encodeURIComponent(tid)}/scoreboard`, {
    context,
  });
}

/**
 * 报名参赛：`POST /contest/:tid`，`operation=attend`，`{code?, vuid?}`（`ContestDetailHandler.postAttend`）。
 * 须 `PERM_ATTEND_CONTEST`；已结束抛 `ContestNotLiveError`；邀请码不对抛
 * `InvalidTokenError`；组队（`vuid`）时须是该队成员且全员在 `assign` 范围内。
 * 成功回 `{url}`（JSON 模式 200）。生产实交验证留待测试域。
 */
export async function attendContest(
  tid: string,
  args: { code?: string; vuid?: number },
  context?: HydroRequestContext,
): Promise<SubmitResult> {
  return hydroFetch<SubmitResult>(`contest/${encodeURIComponent(tid)}`, {
    method: 'POST',
    json: args,
    operation: 'attend',
    context,
  });
}

/**
 * 订阅/取消订阅比赛通知：`POST /contest/:tid`，`operation=subscribe`，`{subscribe}`。
 * 须已参赛，否则抛 `ContestNotAttendedError`。
 */
export async function subscribeContest(
  tid: string,
  subscribe: boolean,
  context?: HydroRequestContext,
): Promise<SubmitResult> {
  return hydroFetch<SubmitResult>(`contest/${encodeURIComponent(tid)}`, {
    method: 'POST',
    json: { subscribe },
    operation: 'subscribe',
    context,
  });
}

/**
 * 提前结束比赛：`POST /contest/:tid`，`operation=early_end`（原版是 `postEarlyEnd`，
 * operation 名是 `early_end`，见 `contest_sidebar.html` 的确认表单）。
 * 须已参赛且比赛进行中；会把个人 `endAt` 写成现在（之后不可再提交）。
 * 调用方必须先弹确认框（“提前结束后无法再提交”）。
 */
export async function earlyEndContest(
  tid: string,
  context?: HydroRequestContext,
): Promise<SubmitResult> {
  return hydroFetch<SubmitResult>(`contest/${encodeURIComponent(tid)}`, {
    method: 'POST',
    json: {},
    operation: 'early_end',
    context,
  });
}

/**
 * 解封榜单：`POST /contest/:tid/scoreboard`，`operation=unlock`。
 * 须是题主或有 `PERM_EDIT_CONTEST`，且比赛已结束；未结束抛 `ContestNotEndedError`。
 */
export async function unlockScoreboard(
  tid: string,
  context?: HydroRequestContext,
): Promise<SubmitResult> {
  return hydroFetch<SubmitResult>(`contest/${encodeURIComponent(tid)}/scoreboard`, {
    method: 'POST',
    json: {},
    operation: 'unlock',
    context,
  });
}

/**
 * 发澄清：`POST /contest/:tid/problems`，`operation=clarification`，
 * `{content, subject}`（subject 0 综合问题、-1 技术问题、其余为题号 docId）。
 * 须已参赛且比赛进行中；每小时限 60 次。成功后 Hydro 会站内信通知题主/管理员。
 */
export async function postContestClarification(
  tid: string,
  args: { content: string; subject: number },
  context?: HydroRequestContext,
): Promise<SubmitResult> {
  return hydroFetch<SubmitResult>(`contest/${encodeURIComponent(tid)}/problems`, {
    method: 'POST',
    json: args,
    operation: 'clarification',
    context,
  });
}

export interface ContestEditResponse {
  /** 非隐藏赛制：`{acm: 'XCPC', oi: 'OI', ioi: 'IOI', ledo: 'Ledo', strictioi: 'IOI(Strict)'}`。 */
  rules?: Record<string, string>;
  tdoc?: Tdoc;
  /** 新建时默认 2 小时；编辑时为 `-beginAt.diff(endAt, 'hour', true)`（负数表示时长）。 */
  duration?: number;
  /** 编辑时为 `pids.join(',')`。 */
  pids?: string;
  /** `moment` 序列化成的 ISO 字符串（编辑表单据此拆日期/时间）。 */
  beginAt?: string;
  page_name?: string;
  files?: HydroFileInfo[];
  [key: string]: unknown;
}

/** 新建取数：`GET /contest/create`；编辑取数：`GET /contest/:tid/edit`（`ContestEditHandler.get`）。 */
export async function getContestEdit(
  tid?: string,
  context?: HydroRequestContext,
): Promise<ContestEditResponse> {
  const path = tid ? `contest/${encodeURIComponent(tid)}/edit` : 'contest/create';
  return hydroFetch<ContestEditResponse>(path, { context });
}

/**
 * 新建/编辑比赛保存：`POST /contest/create` 或 `POST /contest/:tid/edit`，
 * `operation=update`（`ContestEditHandler.postUpdate`）。
 * 必填：`beginAtDate`（YYYY-M-D）、`beginAtTime`（H:mm）、`duration`（小时，浮点）、
 * `title`、`content`、`rule`、`pids`（逗号分隔的 docId 数字字符串，支持中文逗号；
 * **注意 docId 不是题号**：如 P1000 的 docId 是 1、J0001 的 docId 是 320，
 * 2026-11-30 公网实测确认）。
 * 其余：`rated`、`code`（邀请码，空为公开）、`autoHide`（结束自动取消隐藏须
 * `PERM_EDIT_PROBLEM`）、`assign`（逗号分隔的组/UID）、`lock`（封榜分钟数，
 * 与 `contestDuration` 互斥）、`contestDuration`（限时参赛小时数）、
 * `maintainer`（数字数组）、`allowViewCode`、`allowPrint`、`keepScoreboardHidden`、
 * `allowTeam`、`langs`（逗号分隔）。日期按账号时区解析（Hydro 用 `user.timeZone`）。
 * 成功回 `{tid, url: "/contest/<tid>"}`。
 */
export async function saveContest(
  tid: string | undefined,
  args: {
    beginAtDate: string;
    beginAtTime: string;
    duration: number;
    title: string;
    content: string;
    rule: string;
    pids: string;
    rated?: boolean;
    code?: string;
    autoHide?: boolean;
    assign?: string;
    lock?: number | null;
    contestDuration?: number | null;
    maintainer?: number[];
    allowViewCode?: boolean;
    allowPrint?: boolean;
    keepScoreboardHidden?: boolean;
    allowTeam?: boolean;
    langs?: string;
  },
  context?: HydroRequestContext,
): Promise<SubmitResult & { tid?: string }> {
  const path = tid ? `contest/${encodeURIComponent(tid)}/edit` : 'contest/create';
  return hydroFetch<SubmitResult & { tid?: string }>(path, {
    method: 'POST',
    json: args,
    operation: 'update',
    context,
  });
}

/**
 * 删除比赛：`POST /contest/:tid/edit`，`operation=delete`。
 * **危险操作**：同时删关联讨论、清记录的 `contest` 字段、删定时任务与文件。
 * 本批只做确认弹窗 + 权限校验，不在无测试域的情况下实交（见 `DangerousAction`）。
 */
export async function deleteContest(
  tid: string,
  context?: HydroRequestContext,
): Promise<SubmitResult> {
  return hydroFetch<SubmitResult>(`contest/${encodeURIComponent(tid)}/edit`, {
    method: 'POST',
    json: {},
    operation: 'delete',
    context,
  });
}

export interface ContestTeam {
  _id: number;
  displayName?: string;
  members?: number[];
  invite?: number[];
  [key: string]: unknown;
}

export interface ContestTeamResponse {
  /** 我所在的队伍。 */
  mine?: ContestTeam[];
  /** 邀请我加入的队伍。 */
  invites?: ContestTeam[];
  udict?: Record<string, HydroUser>;
  [key: string]: unknown;
}

/** 我的队伍：`GET /contest/team`（须 `PRIV_USER_PROFILE`，即登录）。 */
export async function getContestTeam(
  context?: HydroRequestContext,
): Promise<ContestTeamResponse> {
  return hydroFetch<ContestTeamResponse>('contest/team', { context });
}

/**
 * 队伍操作（`ContestTeamHandler`，均须是队伍成员，`operation` 分发）：
 * - create `{name}`：新建队伍；rename `{vuid, name}`：改名；
 * - invite `{vuid, uid}`：邀请；accept/reject `{vuid}`：接受/拒绝邀请；
 * - leave `{vuid, uid?}`：离队（不传 uid 时退自己；队长可踢人）。
 */
export async function postContestTeam(
  operation: 'create' | 'rename' | 'invite' | 'accept' | 'reject' | 'leave',
  args: Record<string, unknown>,
  context?: HydroRequestContext,
): Promise<SubmitResult> {
  return hydroFetch<SubmitResult>('contest/team', {
    method: 'POST',
    json: args,
    operation,
    context,
  });
}

/* ---------------- 作业（homework.ts） ---------------- */

export interface HomeworkListResponse {
  tdocs: Tdoc[];
  /** 日历视图数据：每项是带 `url`（详情链接）的 tdoc；未开放/未结束时 `endAt` 取 `penaltySince`。 */
  calendar?: (Tdoc & { url?: string })[];
  tpcount: number;
  page: number;
  qs?: string;
  groups?: string[];
  group?: string;
  q?: string;
  [key: string]: unknown;
}

/**
 * 作业列表：`GET /homework?group=&page=&q=`（`HomeworkMainHandler.get`，
 * rule 固定为 `'homework'`）。排序：`penaltySince` 倒序再 `endAt`/`beginAt` 倒序。
 */
export async function getHomeworkList(
  params: { group?: string; page?: number; q?: string },
  context?: HydroRequestContext,
): Promise<HomeworkListResponse> {
  const qs = new URLSearchParams();
  if (params.group) qs.set('group', params.group);
  if (params.page && params.page > 1) qs.set('page', String(params.page));
  if (params.q) qs.set('q', params.q);
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return hydroFetch<HomeworkListResponse>(`homework${suffix}`, { context });
}

export interface HomeworkDetailResponse {
  tdoc: Tdoc;
  tsdoc?: ContestStatusDoc | null;
  udict?: Record<string, HydroUser>;
  /** 作业下的讨论（分页，`page` 参数控制）。 */
  ddocs?: { _id?: string; title?: string; owner?: number; [key: string]: unknown }[];
  page?: number;
  dpcount?: number;
  dcount?: number;
  /** 未开放/未领取时缺失：只有 `(已开始 && 已领取) || 已结束 || 题主 || 有隐藏榜单权限` 时才有。 */
  pdict?: Record<string, ProblemDoc>;
  psdict?: Record<string, { rid?: string; score?: number; status?: number; [key: string]: unknown }>;
  rdict?: Record<string, RecordDoc>;
  [key: string]: unknown;
}

/**
 * 作业详情：`GET /homework/:tid?page=`（`HomeworkDetailHandler.get`）。
 * 注意：`pdict` 缺失时模板按两种情况展示——已领取显示“作业尚未开放，无法查看题目”，
 * 未领取显示“请先领取作业以查看题目”；页面须按 `tsdoc.attend` 区分，不可一概而论。
 */
export async function getHomeworkDetail(
  tid: string,
  page = 1,
  context?: HydroRequestContext,
): Promise<HomeworkDetailResponse> {
  const suffix = page > 1 ? `?page=${page}` : '';
  return hydroFetch<HomeworkDetailResponse>(`homework/${encodeURIComponent(tid)}${suffix}`, {
    context,
  });
}

/**
 * 领取作业：`POST /homework/:tid`，`operation=attend`（`HomeworkDetailHandler.postAttend`）。
 * 须 `PERM_ATTEND_HOMEWORK`；已结束抛 `HomeworkNotLiveError`。
 */
export async function attendHomework(
  tid: string,
  context?: HydroRequestContext,
): Promise<SubmitResult> {
  return hydroFetch<SubmitResult>(`homework/${encodeURIComponent(tid)}`, {
    method: 'POST',
    json: {},
    operation: 'attend',
    context,
  });
}

export interface HomeworkEditResponse {
  tdoc?: Tdoc | null;
  dateBeginText?: string;
  timeBeginText?: string;
  datePenaltyText?: string;
  timePenaltyText?: string;
  /** 延期天数（编辑时 `(endAt-penaltySince)` 换算；新建默认 1 天）。 */
  extensionDays?: number;
  /** 罚分规则 YAML 文本（编辑时由 `penaltyRules` 对象 dump；新建为 null，表单填默认值）。 */
  penaltyRules?: string | null;
  pids?: string;
  page_name?: string;
  [key: string]: unknown;
}

/** 新建取数：`GET /homework/create`；编辑取数：`GET /homework/:tid/edit`。 */
export async function getHomeworkEdit(
  tid?: string,
  context?: HydroRequestContext,
): Promise<HomeworkEditResponse> {
  const path = tid ? `homework/${encodeURIComponent(tid)}/edit` : 'homework/create';
  return hydroFetch<HomeworkEditResponse>(path, { context });
}

/**
 * 新建/编辑作业保存：`POST /homework/create` 或 `POST /homework/:tid/edit`，
 * `operation=update`（`HomeworkEditHandler.postUpdate`）。
 * 必填：`beginAtDate/beginAtTime`（开放时间）、`penaltySinceDate/penaltySinceTime`
 * （截止时间）、`extensionDays`（延期天数）、`penaltyRules`（YAML 对象，
 * 形如 `{1: 0.9, 3: 0.8, 12: 0.75, 9999: 0.5}`，键为逾期小时数、值为得分系数）、
 * `title`、`content`、`pids`（逗号分隔的 docId 数字字符串；
 * **注意 docId 不是题号**：如 P1000 的 docId 是 1，2026-11-30 公网实测确认）。`endAt = penaltySince + extensionDays 天`。
 */
export async function saveHomework(
  tid: string | undefined,
  args: {
    beginAtDate: string;
    beginAtTime: string;
    penaltySinceDate: string;
    penaltySinceTime: string;
    extensionDays: number;
    penaltyRules: Record<string, number>;
    title: string;
    content: string;
    pids: string;
    rated?: boolean;
    maintainer?: number[];
    assign?: string;
    langs?: string;
  },
  context?: HydroRequestContext,
): Promise<SubmitResult & { tid?: string }> {
  const path = tid ? `homework/${encodeURIComponent(tid)}/edit` : 'homework/create';
  return hydroFetch<SubmitResult & { tid?: string }>(path, {
    method: 'POST',
    json: args,
    operation: 'update',
    context,
  });
}

/**
 * 删除作业：`POST /homework/:tid/edit`，`operation=delete`。
 * **危险操作**：同时清记录的 `contest` 字段、删文件。本批只做确认弹窗 +
 * 权限校验，不在无测试域的情况下实交。
 */
export async function deleteHomework(
  tid: string,
  context?: HydroRequestContext,
): Promise<SubmitResult> {
  return hydroFetch<SubmitResult>(`homework/${encodeURIComponent(tid)}/edit`, {
    method: 'POST',
    json: {},
    operation: 'delete',
    context,
  });
}

/* ---------------- 训练（training.ts） ---------------- */

export interface TrainingListResponse {
  tdocs: TrainingDoc[];
  page: number;
  tpcount: number;
  /** `docId -> 当前用户的训练状态`（`{enroll, done, doneNids, donePids, ...}`，见 `interface.ts` 的 `TrainingStatusDoc`）。 */
  tsdict?: Record<string, { enroll?: number; done?: boolean; doneNids?: number[]; donePids?: number[]; [key: string]: unknown }>;
  /** 当前页之外的已报名训练（`docId -> TrainingDoc`，列表模板只渲染 `tdocs`）。 */
  tdict?: Record<string, TrainingDoc>;
  q?: string;
  [key: string]: unknown;
}

/** 训练列表：`GET /training?page=&q=`（`TrainingMainHandler.get`，标题子串搜索）。 */
export async function getTrainingList(
  params: { page?: number; q?: string },
  context?: HydroRequestContext,
): Promise<TrainingListResponse> {
  const qs = new URLSearchParams();
  if (params.page && params.page > 1) qs.set('page', String(params.page));
  if (params.q) qs.set('q', params.q);
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return hydroFetch<TrainingListResponse>(`training${suffix}`, { context });
}

export interface TrainingNodeStatus {
  /** 该节点已完成题数 / 总题数。 */
  progress: number;
  isDone: boolean;
  isProgress: boolean;
  isOpen: boolean;
  /** 前置节点未完成，当前节点不可挑战。 */
  isInvalid: boolean;
}

export interface TrainingDetailResponse {
  tdoc: TrainingDoc;
  /** 当前用户的训练状态（打开详情页时 Hydro 会重算并写回 `doneNids/donePids/done`）。 */
  tsdoc?: { enroll?: number; done?: boolean; doneNids?: number[]; donePids?: number[]; [key: string]: unknown };
  /** 全部题号（`dag` 各节点 `pids` 的并集）。 */
  pids?: number[];
  /** `pid -> ProblemDoc`（缺失/无权限的题不在其中，见 `missing`）。 */
  pdict?: Record<string, ProblemDoc>;
  /** `pid -> {rid, score, status, star}`（`?uid=` 看他人时是该用户的；不传为自己）。 */
  psdict?: Record<string, { rid?: string; score?: number; status?: number; star?: boolean }>;
  /** `nid -> TrainingNode`。 */
  ndict?: Record<string, TrainingNode>;
  /** `nid -> TrainingNodeStatus`。 */
  nsdict?: Record<string, TrainingNodeStatus>;
  udoc?: HydroUser;
  /** 已报名用户（`training.enrolled-users` 开时才有，最多 500 人）。 */
  udict?: Record<string, HydroUser>;
  /** `?uid=` 看他人时，自己的做题状态（用于双列对照）。 */
  selfPsdict?: Record<string, { rid?: string; score?: number; status?: number; star?: boolean }>;
  groups?: { name?: string; uids?: number[] }[];
  /** `dag` 里引用但取不到/无权限的题号。 */
  missing?: number[];
  [key: string]: unknown;
}

/**
 * 训练详情：`GET /training/:tid?uid=`（`TrainingDetailHandler.get`）。
 * `uid` 不传看自己；传他人 uid 且 `training.enrolled-users` 开时看他人进度
 * （同时回 `selfPsdict` 供对照）。节点状态由 `nsdict` 给出，前端不自己算
 * 前置依赖（`isDone/isProgress/isOpen/isInvalid` 的判定在 `model/training.ts`）。
 */
export async function getTrainingDetail(
  tid: string,
  uid?: number,
  context?: HydroRequestContext,
): Promise<TrainingDetailResponse> {
  const suffix = uid !== undefined ? `?uid=${uid}` : '';
  return hydroFetch<TrainingDetailResponse>(`training/${encodeURIComponent(tid)}${suffix}`, {
    context,
  });
}

/**
 * 报名训练：`POST /training/:tid`，`operation=enroll`（`TrainingDetailHandler.postEnroll`）。
 * 须 `PRIV_USER_PROFILE`（即登录）；`enroll` 成功后回 `{url}`。
 */
export async function enrollTraining(
  tid: string,
  context?: HydroRequestContext,
): Promise<SubmitResult> {
  return hydroFetch<SubmitResult>(`training/${encodeURIComponent(tid)}`, {
    method: 'POST',
    json: {},
    operation: 'enroll',
    context,
  });
}

export interface TrainingEditResponse {
  page_name?: string;
  tdoc?: TrainingDoc;
  /** 编辑时为 `dag` 的 JSON 文本（2 空格缩进）；新建时缺失，表单填默认模板。 */
  dag?: string;
  [key: string]: unknown;
}

/** 新建取数：`GET /training/create`；编辑取数：`GET /training/:tid/edit`。 */
export async function getTrainingEdit(
  tid?: string,
  context?: HydroRequestContext,
): Promise<TrainingEditResponse> {
  const path = tid ? `training/${encodeURIComponent(tid)}/edit` : 'training/create';
  return hydroFetch<TrainingEditResponse>(path, { context });
}

/**
 * 新建/编辑训练保存：`POST /training/create` 或 `POST /training/:tid/edit`
 * （通用 post，无 operation；`TrainingEditHandler.post`）。
 * 参数：`title`、`content`（简介纯文本）、`dag`（JSON 字符串，节点
 * `{_id, title, requireNids: number[], pids: number[]}`，`_id` 唯一、
 * 每节点至少 1 题、前置 nid 必须存在）、`pin`（置顶等级，改动须
 * `PERM_PIN_TRAINING`）、`description`（Markdown 说明）。成功回 `{tid, url}`。
 */
export async function saveTraining(
  tid: string | undefined,
  args: { title: string; content: string; dag: string; pin?: number; description?: string },
  context?: HydroRequestContext,
): Promise<SubmitResult & { tid?: string }> {
  const path = tid ? `training/${encodeURIComponent(tid)}/edit` : 'training/create';
  return hydroFetch<SubmitResult & { tid?: string }>(path, {
    method: 'POST',
    json: args,
    context,
  });
}

/**
 * 删除训练：`POST /training/:tid`，`operation=delete`。
 * **危险操作**：同时删训练文件。本批只做确认弹窗 + 权限校验，
 * 不在无测试域的情况下实交。
 */
export async function deleteTraining(
  tid: string,
  context?: HydroRequestContext,
): Promise<SubmitResult> {
  return hydroFetch<SubmitResult>(`training/${encodeURIComponent(tid)}`, {
    method: 'POST',
    json: {},
    operation: 'delete',
    context,
  });
}

/* ---------------- 第五批：讨论区（discussion.ts） ---------------- */

/** 讨论权限位（`@hydrooj/common` 的 `permission.ts`，与 `builtin.ts` 的 `PERMS_BY_FAMILY` 一致）。 */
export const PERM_VIEW_DISCUSSION = BigInt(1) << BigInt(27);
export const PERM_CREATE_DISCUSSION = BigInt(1) << BigInt(28);
export const PERM_HIGHLIGHT_DISCUSSION = BigInt(1) << BigInt(29);
export const PERM_EDIT_DISCUSSION = BigInt(1) << BigInt(30);
export const PERM_EDIT_DISCUSSION_SELF = BigInt(1) << BigInt(31);
export const PERM_DELETE_DISCUSSION = BigInt(1) << BigInt(32);
export const PERM_DELETE_DISCUSSION_SELF = BigInt(1) << BigInt(33);
export const PERM_REPLY_DISCUSSION = BigInt(1) << BigInt(34);
export const PERM_EDIT_DISCUSSION_REPLY_SELF = BigInt(1) << BigInt(36);
export const PERM_DELETE_DISCUSSION_REPLY = BigInt(1) << BigInt(38);
export const PERM_DELETE_DISCUSSION_REPLY_SELF = BigInt(1) << BigInt(39);
export const PERM_DELETE_DISCUSSION_REPLY_SELF_DISCUSSION = BigInt(1) << BigInt(40);
export const PERM_PIN_DISCUSSION = BigInt(1) << BigInt(61);
export const PERM_ADD_REACTION = BigInt(1) << BigInt(62);
export const PERM_LOCK_DISCUSSION = BigInt(1) << BigInt(64);

/** 讨论父类型（`model/document.ts`）：题目 10、讨论节点 20、比赛 30、训练 40。 */
export const DISCUSSION_PARENT_TYPE = {
  PROBLEM: 10,
  DISCUSSION_NODE: 20,
  CONTEST: 30,
  TRAINING: 40,
} as const;

/** `model/discussion.ts` 的 `typeDisplay`：parentType -> 路由里的 type 名（作业复用 contest）。 */
export const DISCUSSION_TYPE_DISPLAY: Record<number, string> = {
  10: 'problem',
  20: 'node',
  30: 'contest',
  40: 'training',
};

export function discussionTypeName(parentType: number): string {
  return DISCUSSION_TYPE_DISPLAY[parentType] ?? 'node';
}

/** 讨论节点（`discussion.getVnode` 的返回值；题目/比赛/训练节点是原文档拼 `type/id`，普通节点是节点文档本身）。 */
export interface DiscussionVNode {
  _id?: string;
  /** 节点名（普通节点）或 docId（题目/比赛/训练节点）。 */
  id?: string | number;
  docId?: string | number;
  title?: string;
  /** 节点分组（普通节点文档的 `content` 字段，侧栏按它分组）。 */
  content?: string;
  type?: number;
  owner?: number;
  hidden?: boolean;
  pic?: string;
  [key: string]: unknown;
}

/**
 * 从 ObjectId 十六进制取创建时间（原版 `datetimeSpan(doc._id)` 同款：前 8 位是秒时间戳）。
 * 纯函数放共享 lib：服务端页与客户端组件都要用，不能留在 'use client' 的组件文件里
 * （服务端 import 客户端模块的函数会 500，见第五批验证）。
 */
export function oidTime(oid: string | undefined): string {
  if (!oid || oid.length < 8) return '';
  const seconds = Number.parseInt(oid.slice(0, 8), 16);
  if (!Number.isFinite(seconds)) return '';
  return new Date(seconds * 1000).toLocaleString('zh-CN');
}

/**
 * 讨论帖（`interface.ts` 的 `DiscussionDoc`）。
 * JSON 里 `_id` 是 ObjectId 十六进制字符串（`docId` 同值）；`updateAt` 是 ISO 字符串。
 */
export interface DiscussionDoc {
  _id: string;
  docId?: string;
  parentType: number;
  parentId: string | number;
  title: string;
  content: string;
  owner: number;
  pin?: boolean;
  highlight?: boolean;
  updateAt?: string;
  nReply?: number;
  views?: number;
  edited?: boolean;
  editor?: number;
  /** `emoji -> 计数`（如 `{'👍': 3}`）。 */
  react?: Record<string, number>;
  lock?: boolean;
  hidden?: boolean;
  [key: string]: unknown;
}

/** 楼中楼回复（`DiscussionTailReplyDoc`；`_id` 是 ObjectId 十六进制字符串）。 */
export interface DiscussionTailReplyDoc {
  _id: string;
  owner: number;
  content: string;
  edited?: boolean;
  editor?: number;
  [key: string]: unknown;
}

/** 楼层回复（`DiscussionReplyDoc`；`reply` 是楼中楼数组）。 */
export interface DiscussionReplyDoc {
  _id: string;
  docId?: string;
  parentId?: string;
  owner: number;
  content: string;
  reply?: DiscussionTailReplyDoc[];
  edited?: boolean;
  editor?: number;
  react?: Record<string, number>;
  [key: string]: unknown;
}

/** 当前用户对某帖的状态（`document.getStatus` 的 `DiscussionStatusDoc` 子集）。 */
export interface DiscussionStatusDoc {
  star?: boolean;
  view?: boolean;
  /** 我对该帖/各楼层的 reaction（`emoji -> 0/1`）。 */
  react?: Record<string, number>;
  [key: string]: unknown;
}

export interface DiscussionListResponse {
  ddocs: DiscussionDoc[];
  dpcount: number;
  page: number;
  /** `parentType -> parentId -> vnode`（列表页用它显示每帖所属节点标题）。 */
  vndict?: Record<string, Record<string, DiscussionVNode>>;
  /** 全部讨论节点（侧栏按 `content` 分组展示）。 */
  vnodes?: DiscussionVNode[];
  udict?: Record<string, HydroUser>;
  /** 节点页才有（当前节点）；主列表为 `{}`。 */
  vnode?: DiscussionVNode;
  page_name?: string;
  [key: string]: unknown;
}

/**
 * 讨论主列表：`GET /discuss?page=&all=`（`DiscussionMainHandler.get`）。
 * 注意：Hydro 的讨论列表**没有服务端搜索参数**（只有 `page` 与 `all`；
 * `all` 须 `PERM_MOD_BADGE` 才含隐藏帖）。列表页的标题搜索是本页内
 * 对当前页 `ddocs` 的子串筛选，页面上已注明，不冒充服务端搜索。
 * 分页按 `pagination.discussion`（默认每页 10 条）。
 */
export async function getDiscussionList(
  params: { page?: number; all?: boolean },
  context?: HydroRequestContext,
): Promise<DiscussionListResponse> {
  const qs = new URLSearchParams();
  if (params.page && params.page > 1) qs.set('page', String(params.page));
  if (params.all) qs.set('all', '1');
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return hydroFetch<DiscussionListResponse>(`discuss${suffix}`, { context });
}

export interface DiscussionNodeResponse extends DiscussionListResponse {
  vnode: DiscussionVNode;
}

/**
 * 节点讨论列表：`GET /discuss/:type/:name?page=`（`DiscussionNodeHandler.get`）。
 * `type` 为 `problem/contest/node/training` 之一；`name` 为节点名或
 * docId（题目为数字 docId、比赛/训练为 ObjectId hex、普通节点为节点名）。
 * 节点不存在或不可见时 Hydro 抛 `DiscussionNodeNotFoundError`（404）。
 */
export async function getDiscussionNode(
  type: string,
  name: string,
  params: { page?: number },
  context?: HydroRequestContext,
): Promise<DiscussionNodeResponse> {
  const suffix = params.page && params.page > 1 ? `?page=${params.page}` : '';
  return hydroFetch<DiscussionNodeResponse>(
    `discuss/${encodeURIComponent(type)}/${encodeURIComponent(name)}${suffix}`,
    { context },
  );
}

export interface DiscussionDetailResponse {
  ddoc: DiscussionDoc;
  /** 当前用户的帖子状态（游客为 null；`star` 决定收藏按钮文案）。 */
  dsdoc?: DiscussionStatusDoc | null;
  drdocs: DiscussionReplyDoc[];
  page: number;
  /** 回复总页数。 */
  pcount: number;
  /** 回复总数。 */
  drcount: number;
  udict?: Record<string, HydroUser>;
  vnode: DiscussionVNode;
  /** `docId hex -> 我对该帖/楼层的 reaction`（`reactions[did]` 是帖子的，`reactions[drid]` 是楼层的）。 */
  reactions?: Record<string, Record<string, number>>;
  path?: [string, string, unknown?, boolean?][];
  [key: string]: unknown;
}

/**
 * 讨论详情：`GET /discuss/:did?page=`（`DiscussionDetailHandler.get`）。
 * 注意：已登录用户打开详情页时 Hydro 会把 `views + 1` 并写 `dsdoc.view`；
 * 楼层按 `pagination.reply` 分页（默认每页 10 条）。
 */
export async function getDiscussionDetail(
  did: string,
  params: { page?: number },
  context?: HydroRequestContext,
): Promise<DiscussionDetailResponse> {
  const suffix = params.page && params.page > 1 ? `?page=${params.page}` : '';
  return hydroFetch<DiscussionDetailResponse>(`discuss/${encodeURIComponent(did)}${suffix}`, {
    context,
  });
}

export interface DiscussionCreateResponse {
  vnode: DiscussionVNode;
  path?: [string, string, unknown?, boolean?][];
  [key: string]: unknown;
}

/** 新建取数：`GET /discuss/:type/:name/create`（须 `PRIV_USER_PROFILE + PERM_CREATE_DISCUSSION`）。 */
export async function getDiscussionCreate(
  type: string,
  name: string,
  context?: HydroRequestContext,
): Promise<DiscussionCreateResponse> {
  return hydroFetch<DiscussionCreateResponse>(
    `discuss/${encodeURIComponent(type)}/${encodeURIComponent(name)}/create`,
    { context },
  );
}

/**
 * 新建讨论帖：`POST /discuss/:type/:name/create`（通用 post，无 operation；
 * `DiscussionCreateHandler.post`）。`highlight` 须 `PERM_HIGHLIGHT_DISCUSSION`，
 * `pin` 须 `PERM_PIN_DISCUSSION`；每小时限 60 次。成功回 `{did, url}`。
 * 生产实交验证留待测试域。
 */
export async function createDiscussion(
  type: string,
  name: string,
  args: { title: string; content: string; highlight?: boolean; pin?: boolean },
  context?: HydroRequestContext,
): Promise<SubmitResult & { did?: string }> {
  return hydroFetch<SubmitResult & { did?: string }>(
    `discuss/${encodeURIComponent(type)}/${encodeURIComponent(name)}/create`,
    { method: 'POST', json: args, context },
  );
}

export interface DiscussionEditResponse {
  ddoc: DiscussionDoc;
  [key: string]: unknown;
}

/** 编辑取数：`GET /discuss/:did/edit`（`DiscussionEditHandler.get`）。 */
export async function getDiscussionEdit(
  did: string,
  context?: HydroRequestContext,
): Promise<DiscussionEditResponse> {
  return hydroFetch<DiscussionEditResponse>(`discuss/${encodeURIComponent(did)}/edit`, { context });
}

/**
 * 编辑讨论帖：`POST /discuss/:did/edit`，`operation=update`
 *（`DiscussionEditHandler.postUpdate`）。非本人须 `PERM_EDIT_DISCUSSION`，
 *本人须 `PERM_EDIT_DISCUSSION_SELF`；无高亮/置顶权限时 `highlight/pin`
 *沿用原值。成功回 `{did, url}`。
 */
export async function updateDiscussion(
  did: string,
  args: { title: string; content: string; highlight?: boolean; pin?: boolean },
  context?: HydroRequestContext,
): Promise<SubmitResult & { did?: string }> {
  return hydroFetch<SubmitResult & { did?: string }>(`discuss/${encodeURIComponent(did)}/edit`, {
    method: 'POST',
    json: args,
    operation: 'update',
    context,
  });
}

/**
 * 删除讨论帖：`POST /discuss/:did/edit`，`operation=delete`。
 * **危险操作**：同时删全部回复与历史记录。本批只做确认弹窗 + 权限校验，
 * 不在无测试域的情况下实交（见 `DangerousAction`）。
 */
export async function deleteDiscussion(
  did: string,
  context?: HydroRequestContext,
): Promise<SubmitResult> {
  return hydroFetch<SubmitResult>(`discuss/${encodeURIComponent(did)}/edit`, {
    method: 'POST',
    json: {},
    operation: 'delete',
    context,
  });
}

/**
 * 回帖：`POST /discuss/:did`，`operation=reply`，`{content}`
 *（`DiscussionDetailHandler.postReply`）。须 `PERM_REPLY_DISCUSSION`；
 *帖子被锁时抛 `DiscussionLockedError`；每小时限 60 次。内容里的
 * `@[](/user/<uid>)` 会触发站内信提醒被 @ 的用户。成功回 `{url}`（带 `drid`）。
 */
export async function postDiscussionReply(
  did: string,
  content: string,
  context?: HydroRequestContext,
): Promise<SubmitResult> {
  return hydroFetch<SubmitResult>(`discuss/${encodeURIComponent(did)}`, {
    method: 'POST',
    json: { content },
    operation: 'reply',
    context,
  });
}

/**
 * 楼中楼回复：`POST /discuss/:did`，`operation=tail_reply`，`{drid, content}`
 *（`DiscussionDetailHandler.postTailReply`）。须 `PERM_REPLY_DISCUSSION`；
 *帖子被锁时同样拒绝。成功回 `{url}`。
 */
export async function postDiscussionTailReply(
  did: string,
  drid: string,
  content: string,
  context?: HydroRequestContext,
): Promise<SubmitResult> {
  return hydroFetch<SubmitResult>(`discuss/${encodeURIComponent(did)}`, {
    method: 'POST',
    json: { drid, content },
    operation: 'tail_reply',
    context,
  });
}

/**
 * 编辑自己的楼层：`POST /discuss/:did`，`operation=edit_reply`，`{drid, content}`
 *（`DiscussionDetailHandler.postEditReply`）。须本人且有
 * `PERM_EDIT_DISCUSSION_REPLY_SELF`。成功回 `{url}`。
 */
export async function editDiscussionReply(
  did: string,
  drid: string,
  content: string,
  context?: HydroRequestContext,
): Promise<SubmitResult> {
  return hydroFetch<SubmitResult>(`discuss/${encodeURIComponent(did)}`, {
    method: 'POST',
    json: { drid, content },
    operation: 'edit_reply',
    context,
  });
}

/**
 * 删除楼层：`POST /discuss/:did`，`operation=delete_reply`，`{drid}`
 *（`DiscussionDetailHandler.postDeleteReply`）。本人删须
 * `PERM_DELETE_DISCUSSION_REPLY_SELF`，帖主删本帖下的回复须
 * `PERM_DELETE_DISCUSSION_REPLY_SELF_DISCUSSION`，管理员删须
 * `PERM_DELETE_DISCUSSION_REPLY`。调用方须先弹确认框。
 */
export async function deleteDiscussionReply(
  did: string,
  drid: string,
  context?: HydroRequestContext,
): Promise<SubmitResult> {
  return hydroFetch<SubmitResult>(`discuss/${encodeURIComponent(did)}`, {
    method: 'POST',
    json: { drid },
    operation: 'delete_reply',
    context,
  });
}

/**
 * 编辑自己的楼中楼：`POST /discuss/:did`，`operation=edit_tail_reply`，
 * `{drid, drrid, content}`（`DiscussionDetailHandler.postEditTailReply`）。
 * 须本人且有 `PERM_EDIT_DISCUSSION_REPLY_SELF`。成功回 `{url}`。
 */
export async function editDiscussionTailReply(
  did: string,
  drid: string,
  drrid: string,
  content: string,
  context?: HydroRequestContext,
): Promise<SubmitResult> {
  return hydroFetch<SubmitResult>(`discuss/${encodeURIComponent(did)}`, {
    method: 'POST',
    json: { drid, drrid, content },
    operation: 'edit_tail_reply',
    context,
  });
}

/**
 * 删除楼中楼：`POST /discuss/:did`，`operation=delete_tail_reply`，
 * `{drid, drrid}`（`DiscussionDetailHandler.postDeleteTailReply`）。
 * 本人删须 `PERM_DELETE_DISCUSSION_REPLY_SELF`，否则须
 * `PERM_DELETE_DISCUSSION_REPLY`。调用方须先弹确认框。
 */
export async function deleteDiscussionTailReply(
  did: string,
  drid: string,
  drrid: string,
  context?: HydroRequestContext,
): Promise<SubmitResult> {
  return hydroFetch<SubmitResult>(`discuss/${encodeURIComponent(did)}`, {
    method: 'POST',
    json: { drid, drrid },
    operation: 'delete_tail_reply',
    context,
  });
}

/**
 * 收藏/取消收藏：`POST /discuss/:did`，`operation=star`，`{star}`
 *（`DiscussionDetailHandler.postStar`）。
 *
 * 注意（源码核对）：原版模板 `discussion_detail.html` 里 operation 写的是
 * `star` / `unstar`，但框架按 operation 分发到 `postStar` / `postUnstar`，
 * `postUnstar` 不存在；实际是 ui-default 的 `components/star/star.page.ts`
 * 在点击时把 operation 重写为 `star` 并把 `star` 字段在 true/false 间切换。
 * 所以接线一律发 `operation=star` + `star` 布尔值，不要发 `unstar`。
 */
export async function starDiscussion(
  did: string,
  star: boolean,
  context?: HydroRequestContext,
): Promise<SubmitResult> {
  return hydroFetch<SubmitResult>(`discuss/${encodeURIComponent(did)}`, {
    method: 'POST',
    json: { star },
    operation: 'star',
    context,
  });
}

/**
 * 锁定/解锁帖子：`POST /discuss/:did`，`operation=set_lock`，`{lock}`
 *（`DiscussionDetailHandler.postSetLock`）。帖主或有 `PERM_LOCK_DISCUSSION`
 *才能操作；锁定时任何人不能再回帖。成功回 `{url}`。
 */
export async function setDiscussionLock(
  did: string,
  lock: boolean,
  context?: HydroRequestContext,
): Promise<SubmitResult> {
  return hydroFetch<SubmitResult>(`discuss/${encodeURIComponent(did)}`, {
    method: 'POST',
    json: { lock },
    operation: 'set_lock',
    context,
  });
}

/**
 * 点赞（reaction）：`POST /discuss/:did`，`operation=reaction`，
 * `{nodeType: 'did' | 'drid', id, emoji, reverse}`
 *（`DiscussionDetailHandler.postReaction`）。须 `PERM_ADD_REACTION`。
 *
 * 注意（框架 `@param` 按声明顺序绑定到函数形参，见 `framework/decorators.ts`）：
 * 声明顺序是 `nodeType, id, emoji, reverse`，函数形参是
 * `(domainId, type, did, id, reverse)`——体里的 `id` 实际是 emoji 字符串，
 * `did` 实际是目标文档的 ObjectId（`nodeType=did` 时为帖子本身，
 * `drid` 时为楼层）。所以请求体里的 `id` 填目标文档 `_id`（hex），
 * `emoji` 填表情（如 `👍`）；`reverse=true` 表示取消已点的赞。
 * 成功回 `{doc, sdoc}`（更新后的 react 计数与本人状态），前端据此刷新。
 */
export async function reactDiscussion(
  did: string,
  args: { nodeType: 'did' | 'drid'; id: string; emoji: string; reverse?: boolean },
  context?: HydroRequestContext,
): Promise<SubmitResult & { doc?: { react?: Record<string, number> }; sdoc?: { react?: Record<string, number> } }> {
  return hydroFetch<
    SubmitResult & { doc?: { react?: Record<string, number> }; sdoc?: { react?: Record<string, number> } }
  >(`discuss/${encodeURIComponent(did)}`, {
    method: 'POST',
    json: args,
    operation: 'reaction',
    context,
  });
}

/* ---------------- 第五批：比赛管理（contest.ts） ---------------- */

export interface ContestManageResponse {
  tdoc: Tdoc;
  tsdoc?: ContestStatusDoc | null;
  owner_udoc?: HydroUser;
  pdict?: Record<string, ProblemDoc>;
  /** 公开附件（按 `limit.contest_files` 计上限，与私有附件共用配额）。 */
  files?: HydroFileInfo[];
  /** 私有附件（仅参赛且进行中/已结束可见；管理页全量展示）。 */
  privateFiles?: HydroFileInfo[];
  [key: string]: unknown;
}

/**
 * 比赛管理页取数：`GET /contest/:tid/management`（`ContestManagementHandler.get`）。
 * 须题主或 `PERM_EDIT_CONTEST`（`ContestManagementBaseHandler.prepare`）。
 * 回公开/私有附件列表与题目字典（`pdict` 含 tag，用于每题满分设置）。
 */
export async function getContestManage(
  tid: string,
  context?: HydroRequestContext,
): Promise<ContestManageResponse> {
  return hydroFetch<ContestManageResponse>(`contest/${encodeURIComponent(tid)}/management`, {
    context,
  });
}

/**
 * 设置某题满分：`POST /contest/:tid/management`，`operation=set_score`，
 * `{pid, score}`（`ContestManagementHandler.postSetScore`）。`pid` 须在
 * `tdoc.pids` 内；保存后 Hydro 会重算全部选手状态。成功回 `{url}`。
 */
export async function setContestProblemScore(
  tid: string,
  args: { pid: number; score: number },
  context?: HydroRequestContext,
): Promise<SubmitResult> {
  return hydroFetch<SubmitResult>(`contest/${encodeURIComponent(tid)}/management`, {
    method: 'POST',
    json: args,
    operation: 'set_score',
    context,
  });
}

/**
 * 删除比赛附件：`POST /contest/:tid/management`，`operation=delete_files`，
 * `{files: [name], type: 'public' | 'private'}`（`ContestManagementHandler.postDeleteFiles`）。
 * 调用方须先弹确认框。上传走 multipart（第六批已接线，见 `src/lib/upload.ts` 的 `uploadFiles`，`type: 'public' | 'private'`）。
 */
export async function deleteContestFiles(
  tid: string,
  args: { files: string[]; type: 'public' | 'private' },
  context?: HydroRequestContext,
): Promise<SubmitResult> {
  return hydroFetch<SubmitResult>(`contest/${encodeURIComponent(tid)}/management`, {
    method: 'POST',
    json: args,
    operation: 'delete_files',
    context,
  });
}

export interface ContestUserStatus {
  uid: number;
  attend?: number;
  startAt?: string;
  /** 限时赛时 Hydro 会把个人结束时间算进 `endAt`（`startAt + duration` 与场结束取最小）。 */
  endAt?: string;
  unrank?: boolean;
  displayName?: string;
  members?: number[];
  [key: string]: unknown;
}

export interface ContestUsersResponse {
  tdoc: Tdoc;
  tsdocs: ContestUserStatus[];
  udict?: Record<string, HydroUser>;
  [key: string]: unknown;
}

/**
 * 选手管理取数：`GET /contest/:tid/user`（`ContestUserHandler.get`）。
 * 须题主或 `PERM_EDIT_CONTEST`。
 */
export async function getContestUsers(
  tid: string,
  context?: HydroRequestContext,
): Promise<ContestUsersResponse> {
  return hydroFetch<ContestUsersResponse>(`contest/${encodeURIComponent(tid)}/user`, { context });
}

/**
 * 选手操作（`ContestUserHandler`，`operation` 分发）：
 * - `add_user {uids: number[], unrank?}`：直接拉人参赛（不走报名）；
 * - `rank {uid}`：切换该选手是否计入排名（`unrank` 取反）；
 * - `resume {uid}`：清除该选手的个人结束时间（限时赛未耗尽且场未结束时）；
 * - `remove_user {uid}`：仅比赛未开始时可移除选手。
 * 成功均回 `{url}`（`back()`）。
 */
export async function postContestUser(
  tid: string,
  operation: 'add_user' | 'rank' | 'resume' | 'remove_user',
  args: Record<string, unknown>,
  context?: HydroRequestContext,
): Promise<SubmitResult> {
  return hydroFetch<SubmitResult>(`contest/${encodeURIComponent(tid)}/user`, {
    method: 'POST',
    json: args,
    operation,
    context,
  });
}

export interface ContestBalloonDoc {
  _id: string;
  uid: number;
  pid: number;
  /** 已送出时为送出者 uid。 */
  sent?: number;
  sentAt?: string;
  [key: string]: unknown;
}

export interface ContestBalloonResponse {
  tdoc: Tdoc;
  tsdoc?: ContestStatusDoc | null;
  owner_udoc?: HydroUser;
  pdict?: Record<string, ProblemDoc>;
  bdocs: ContestBalloonDoc[];
  udict?: Record<string, HydroUser>;
  [key: string]: unknown;
}

/**
 * 气球管理取数：`GET /contest/:tid/balloon?todo=`（`ContestBalloonHandler.get`）。
 * 须题主或 `PERM_EDIT_CONTEST`；封榜后非榜单可见权限者只能看到封榜前的气球。
 * `todo=1` 只列未送出的气球。
 */
export async function getContestBalloon(
  tid: string,
  params: { todo?: boolean },
  context?: HydroRequestContext,
): Promise<ContestBalloonResponse> {
  const suffix = params.todo ? '?todo=1' : '';
  return hydroFetch<ContestBalloonResponse>(`contest/${encodeURIComponent(tid)}/balloon${suffix}`, {
    context,
  });
}

/**
 * 气球颜色配置：`POST /contest/:tid/balloon`，`operation=set_color`，
 * `{color}`（YAML 文本，每题一行 `pid: {color, name}` 或颜色字符串，
 * `ContestBalloonHandler.postSetColor`）。保存进 `tdoc.balloon`。
 */
export async function setContestBalloonColor(
  tid: string,
  color: string,
  context?: HydroRequestContext,
): Promise<SubmitResult> {
  return hydroFetch<SubmitResult>(`contest/${encodeURIComponent(tid)}/balloon`, {
    method: 'POST',
    json: { color },
    operation: 'set_color',
    context,
  });
}

/**
 * 标记气球已送出：`POST /contest/:tid/balloon`，`operation=done`，
 * `{balloon: <bid>}`（`ContestBalloonHandler.postDone`）。已送出的
 * 气球再点会报 `Balloon already sent`。
 */
export async function markContestBalloonDone(
  tid: string,
  balloon: string,
  context?: HydroRequestContext,
): Promise<SubmitResult> {
  return hydroFetch<SubmitResult>(`contest/${encodeURIComponent(tid)}/balloon`, {
    method: 'POST',
    json: { balloon },
    operation: 'done',
    context,
  });
}

export interface ContestClarificationDoc {
  _id: string;
  subject: number;
  content: string;
  owner: number;
  /** 裁判回复（楼中楼结构，与讨论尾回复同形）。 */
  reply?: DiscussionTailReplyDoc[];
  [key: string]: unknown;
}

export interface ContestClarificationResponse {
  tdoc: Tdoc;
  tsdoc?: ContestStatusDoc | null;
  owner_udoc?: HydroUser;
  pdict?: Record<string, ProblemDoc>;
  tcdocs: ContestClarificationDoc[];
  udict?: Record<string, HydroUser>;
  [key: string]: unknown;
}

/**
 * 澄清管理取数：`GET /contest/:tid/clarification`（`ContestClarificationHandler.get`）。
 * 须题主或 `PERM_EDIT_CONTEST`。
 */
export async function getContestClarification(
  tid: string,
  context?: HydroRequestContext,
): Promise<ContestClarificationResponse> {
  return hydroFetch<ContestClarificationResponse>(
    `contest/${encodeURIComponent(tid)}/clarification`,
    { context },
  );
}

/**
 * 回复澄清 / 广播：`POST /contest/:tid/clarification`，`operation=clarification`
 *（`ContestClarificationHandler.postClarification`）。
 * - 带 `did`（澄清 ObjectId）：给该澄清回一条裁判回复，并站内信通知提问者；
 * - 不带 `did`：新增一条广播澄清（`subject` 0 综合问题、-1 技术问题、其余为题号 docId），
 *   并站内信通知全部已订阅选手（进行中为提醒，未开始为普通消息）。
 */
export async function postContestClarificationReply(
  tid: string,
  args: { content: string; did?: string; subject?: number },
  context?: HydroRequestContext,
): Promise<SubmitResult> {
  return hydroFetch<SubmitResult>(`contest/${encodeURIComponent(tid)}/clarification`, {
    method: 'POST',
    json: args,
    operation: 'clarification',
    context,
  });
}

export interface ContestPrintTask {
  _id: string;
  title: string;
  owner: number;
  /** 0 待打印、1 已打印（`contest.PrintTaskStatus`）。 */
  status: number;
  [key: string]: unknown;
}

export interface ContestPrintResponse {
  tdoc: Tdoc;
  [key: string]: unknown;
}

/**
 * 打印页取数：`GET /contest/:tid/print`（`ContestPrintHandler.get`，只回 `{tdoc}`）。
 * 须 `tdoc.allowPrint` 且（题主 / 有 `PERM_EDIT_CONTEST` / 已参赛），否则 404。
 * 打印任务列表不随 GET 返回，须另调 `POST /contest/:tid/print`
 * `operation=get_print_task`（见 `getContestPrintTasks`）。
 */
export async function getContestPrint(
  tid: string,
  context?: HydroRequestContext,
): Promise<ContestPrintResponse> {
  return hydroFetch<ContestPrintResponse>(`contest/${encodeURIComponent(tid)}/print`, { context });
}

/**
 * 取打印任务：`POST /contest/:tid/print`，`operation=get_print_task`
 *（`ContestPrintHandler.postGetPrintTask`）。管理员看全部任务，选手只看
 *自己的。成功回 `{tasks, udict}`（不是 `{url}`）。
 */
export async function getContestPrintTasks(
  tid: string,
  context?: HydroRequestContext,
): Promise<{ tasks: ContestPrintTask[]; udict?: Record<string, HydroUser> }> {
  return hydroFetch<{ tasks: ContestPrintTask[]; udict?: Record<string, HydroUser> }>(
    `contest/${encodeURIComponent(tid)}/print`,
    { method: 'POST', json: {}, operation: 'get_print_task', context },
  );
}

/**
 * 提交打印任务：`POST /contest/:tid/print`，无 operation（`ContestPrintHandler.postPrint`）。
 * 须已参赛且比赛进行中；内容 ≤1MB（带文件时读文件内容）；每小时限 60 次。
 * 成功回 `{url}`。
 */
export async function submitContestPrint(
  tid: string,
  args: { title?: string; content?: string },
  context?: HydroRequestContext,
): Promise<SubmitResult> {
  return hydroFetch<SubmitResult>(`contest/${encodeURIComponent(tid)}/print`, {
    method: 'POST',
    json: args,
    context,
  });
}

/**
 * 分配打印任务：`POST /contest/:tid/print`，`operation=allocate_print_task`
 *（`ContestPrintHandler.postAllocatePrintTask`）。须题主或 `PERM_EDIT_CONTEST`；
 *取最早一条待打印任务。成功回 `{task, udoc}`（无任务时 `task` 为 null）。
 */
export async function allocateContestPrintTask(
  tid: string,
  context?: HydroRequestContext,
): Promise<{ task?: ContestPrintTask | null; udoc?: HydroUser }> {
  return hydroFetch<{ task?: ContestPrintTask | null; udoc?: HydroUser }>(
    `contest/${encodeURIComponent(tid)}/print`,
    { method: 'POST', json: {}, operation: 'allocate_print_task', context },
  );
}

/**
 * 更新打印任务状态：`POST /contest/:tid/print`，`operation=update_print_task`，
 * `{taskId, status: 'printed' | 'pending'}`（`ContestPrintHandler.postUpdatePrintTask`）。
 * 须题主或 `PERM_EDIT_CONTEST`。成功回 `{success: true}`。
 */
export async function updateContestPrintTask(
  tid: string,
  args: { taskId: string; status: 'printed' | 'pending' },
  context?: HydroRequestContext,
): Promise<SubmitResult> {
  return hydroFetch<SubmitResult>(`contest/${encodeURIComponent(tid)}/print`, {
    method: 'POST',
    json: args,
    operation: 'update_print_task',
    context,
  });
}

/** 比赛代码导出（zip）：`GET /contest/:tid/code?all=`（`ContestCodeHandler.get`），走 BFF 二进制透传。 */
export function contestCodeExportUrl(tid: string, all = false): string {
  return `/api/hydro/contest/${encodeURIComponent(tid)}/code${all ? '?all=1' : ''}`;
}

/**
 * 作业代码导出（zip）：`GET /homework/:tid/code?all=`（`HomeworkCodeHandler`，
 * `handler/homework.ts:313`，复用 `ContestCodeHandler`；题主直通，非题主须
 * `PRIV_READ_RECORD_CODE` / `PERM_READ_RECORD_CODE` 且作业已结束），
 * 走 BFF 二进制透传（通用 `/api/hydro/[...path]`，与比赛导出同款）。
 */
export function homeworkCodeExportUrl(tid: string, all = false): string {
  return `/api/hydro/homework/${encodeURIComponent(tid)}/code${all ? '?all=1' : ''}`;
}

/* ---------------- 第五批：作业 / 训练文件页 ---------------- */

export interface ContestFilesResponse {
  tdoc: Tdoc;
  tsdoc?: ContestStatusDoc | null;
  udoc?: HydroUser;
  files: HydroFileInfo[];
  [key: string]: unknown;
}

/**
 * 作业文件页取数：`GET /homework/:tid/file`（`HomeworkFilesHandler.get`，
 * 只含公开文件；上传进 `contest/<tid>/public/`）。
 * 须题主或 `PERM_EDIT_HOMEWORK`（本人为 `PERM_EDIT_HOMEWORK_SELF`）。
 */
export async function getHomeworkFiles(
  tid: string,
  context?: HydroRequestContext,
): Promise<ContestFilesResponse> {
  return hydroFetch<ContestFilesResponse>(`homework/${encodeURIComponent(tid)}/file`, { context });
}

/**
 * 删除作业文件：`POST /homework/:tid/file`，`operation=delete_files`，
 * `{files: [name]}`（`HomeworkFilesHandler.postDeleteFiles`）。
 * 调用方须先弹确认框。上传走 multipart（第六批已接线，见 `src/lib/upload.ts` 的 `uploadFiles`）。
 */
export async function deleteHomeworkFiles(
  tid: string,
  files: string[],
  context?: HydroRequestContext,
): Promise<SubmitResult> {
  return hydroFetch<SubmitResult>(`homework/${encodeURIComponent(tid)}/file`, {
    method: 'POST',
    json: { files },
    operation: 'delete_files',
    context,
  });
}

/**
 * 训练文件页取数：`GET /training/:tid/file`（`TrainingFilesHandler.get`）。
 * 须题主或 `PERM_EDIT_TRAINING`（本人为 `PERM_EDIT_TRAINING_SELF`）。
 */
export async function getTrainingFiles(
  tid: string,
  context?: HydroRequestContext,
): Promise<ContestFilesResponse> {
  return hydroFetch<ContestFilesResponse>(`training/${encodeURIComponent(tid)}/file`, { context });
}

/**
 * 删除训练文件：`POST /training/:tid/file`，`operation=delete_files`，
 * `{files: [name]}`（`TrainingFilesHandler.postDeleteFiles`）。
 * 调用方须先弹确认框。上传走 multipart（第六批已接线，见 `src/lib/upload.ts` 的 `uploadFiles`）。
 */
export async function deleteTrainingFiles(
  tid: string,
  files: string[],
  context?: HydroRequestContext,
): Promise<SubmitResult> {
  return hydroFetch<SubmitResult>(`training/${encodeURIComponent(tid)}/file`, {
    method: 'POST',
    json: { files },
    operation: 'delete_files',
    context,
  });
}

/* ------------------------------------------------------------------ */
/* 第六批：题目配置 / 题目文件 / 新建题目 / 导入题目 + 文件上传接线  */
/* 字段以 hydrooj 5.1.0 源码（handler/problem.ts、import.ts、home.ts、 */
/* misc.ts）与 ui-default 的 problemconfig schema / 内置 chunk 为准； */
/* 不写假数据。写操作只接线、本地回显验证透传，生产实交留待测试域。   */
/* ------------------------------------------------------------------ */

export interface ProblemFileMeta {
  _id: string;
  name: string;
  size: number;
  lastModified?: string;
}

/**
 * 题目配置取数：`GET /p/:pid/config`（`ProblemConfigHandler`）。
 * 权限：`ProblemManageHandler.prepare`——题主有 `PERM_EDIT_PROBLEM_SELF`
 * 即可，否则需 `PERM_EDIT_PROBLEM`。Hydro 侧校验，401/403 时页面按
 * 权限说明页展示。
 *
 * 注意：**这条路由没有 POST**。配置本身就是测试数据里的 `config.yaml`
 * 文件内容（`config` 字段是服务端从 storage 读出的 YAML 文本，没有
 * config.yaml 时为空字符串；`testdata` 是测试数据文件列表）。保存配置
 * = 把改好的 YAML 当作 `config.yaml` 用 `operation=upload_file`
 * 上传到 `/p/:pid/files`（原版 `ProblemConfig` 编辑器的 `onSave`
 * 同款做法，见 ui-default 内置 chunk 的 `problem_config` 模块）。
 * 引用题目（`reference` 非空）时 Hydro 抛错，不可改配置。
 */
export interface ProblemConfigResponse {
  /** `config.yaml` 的文本内容（无此文件时为空字符串）。 */
  config?: string;
  testdata?: ProblemFileMeta[];
  pdoc?: ProblemDoc;
  [key: string]: unknown;
}

export async function getProblemConfig(
  pid: string,
  context?: HydroRequestContext,
): Promise<ProblemConfigResponse> {
  return hydroFetch<ProblemConfigResponse>(`p/${encodeURIComponent(pid)}/config`, { context });
}

/**
 * 题目文件取数：`GET /p/:pid/files`（`ProblemFilesHandler`）。
 * 权限：路由要求 `PERM_VIEW_PROBLEM`；比赛中的题目（`tdoc` 存在）会抛
 * `ContestNotEndedError`。`d` 参数可选 `testdata` / `additional_file`
 *（默认两者都回；`sidebar=true` 时只回片段，本实现只用整页形态）。
 * 引用题目时 `reference` 非空，只读展示。
 */
export interface ProblemFilesResponse {
  testdata?: ProblemFileMeta[];
  additional_file?: ProblemFileMeta[];
  reference?: { domainId: string; pid: string } | null;
  pdoc?: ProblemDoc;
  [key: string]: unknown;
}

export async function getProblemFiles(
  pid: string,
  context?: HydroRequestContext,
): Promise<ProblemFilesResponse> {
  return hydroFetch<ProblemFilesResponse>(`p/${encodeURIComponent(pid)}/files`, { context });
}

/**
 * 题目文件批量下载链接：`POST /p/:pid/files`，`operation=get_links`，
 * `{files: [name], type}`（`ProblemFilesHandler.postGetLinks`）。
 * 成功回 `{links: {文件名: 签名下载地址}}`。测试数据下载另须
 * `PRIV_READ_PROBLEM_DATA` 或 `PERM_READ_PROBLEM_DATA`（题主除外），
 * 比赛未结束时不许下载。
 */
export async function getProblemFileLinks(
  pid: string,
  files: string[],
  type: 'testdata' | 'additional_file',
  context?: HydroRequestContext,
): Promise<{ links?: Record<string, string> }> {
  return hydroFetch<{ links?: Record<string, string> }>(`p/${encodeURIComponent(pid)}/files`, {
    method: 'POST',
    json: { files, type },
    operation: 'get_links',
    context,
  });
}

/**
 * 题目文件重命名：`POST /p/:pid/files`，`operation=rename_files`，
 * `{files: [原名...], newNames: [新名...], type}`。两个数组须等长。
 */
export async function renameProblemFiles(
  pid: string,
  files: string[],
  newNames: string[],
  type: 'testdata' | 'additional_file',
  context?: HydroRequestContext,
): Promise<SubmitResult> {
  return hydroFetch<SubmitResult>(`p/${encodeURIComponent(pid)}/files`, {
    method: 'POST',
    json: { files, newNames, type },
    operation: 'rename_files',
    context,
  });
}

/**
 * 题目文件删除：`POST /p/:pid/files`，`operation=delete_files`，
 * `{files: [name...], type}`。调用方须先弹确认框。
 * 注意：同名 operation 在比赛/作业/训练文件页是不同 handler，
 * 这里是 `ProblemFilesHandler.postDeleteFiles`。
 */
export async function deleteProblemFiles(
  pid: string,
  files: string[],
  type: 'testdata' | 'additional_file',
  context?: HydroRequestContext,
): Promise<SubmitResult> {
  return hydroFetch<SubmitResult>(`p/${encodeURIComponent(pid)}/files`, {
    method: 'POST',
    json: { files, type },
    operation: 'delete_files',
    context,
  });
}

/**
 * 生成测试数据：`POST /p/:pid/files`，`operation=generate_testdata`，
 * `{std, gen}`（两个文件名都须已在 testdata 里）。Hydro 会建一条
 * `type: 'generate'` 的记录（`record.add(..., `${gen}\n${std}`)`），
 * 成功回 `{url: '/record/<rid>'}`，跳过去看生成记录。
 */
export async function generateProblemTestdata(
  pid: string,
  std: string,
  gen: string,
  context?: HydroRequestContext,
): Promise<SubmitResult> {
  return hydroFetch<SubmitResult>(`p/${encodeURIComponent(pid)}/files`, {
    method: 'POST',
    json: { std, gen },
    operation: 'generate_testdata',
    context,
  });
}

/**
 * 新建题目取数：`GET /problem/create`（`ProblemCreateHandler`）。
 * 路由要求 `PERM_CREATE_PROBLEM`；body 只有 `additional_file`、
 * `statementsJSON`（`'[]'`）、`statementLangs`（语言列表）。
 */
export interface ProblemCreateResponse {
  additional_file?: ProblemFileMeta[];
  statementsJSON?: string;
  /** 同 ProblemEditResponse：Hydro 回对象不是数组，用前先归一化。 */
  statementLangs?: string[] | Record<string, string>;
  [key: string]: unknown;
}

export async function getProblemCreate(
  context?: HydroRequestContext,
): Promise<ProblemCreateResponse> {
  return hydroFetch<ProblemCreateResponse>('problem/create', { context });
}

/**
 * 新建题目：`POST /problem/create`（通用 post，无 operation）。
 * 参数与题目编辑相同：`title`（必填）、`content`（题面各语言条目
 * JSON 字符串）、`pid`（可选，留空由 Hydro 分配 `P<docId>`；
 * 数字会被拼成 `P<数字>`）、`hidden`、`difficulty`（0–10）、
 * `tag`（逗号分隔）。成功回 `{pid}` + `{url: '/p/:pid/files'}`，
 * 跳到题目文件页继续传测试数据。
 * 注意：5 秒内同一用户限 2 次（`limitRate('problem_create', 5, 2)`）。
 */
export async function createProblem(
  args: {
    title: string;
    content: string;
    pid?: string;
    hidden?: boolean;
    difficulty?: number;
    tag?: string;
  },
  context?: HydroRequestContext,
): Promise<SubmitResult> {
  return hydroFetch<SubmitResult>('problem/create', {
    method: 'POST',
    json: args,
    context,
  });
}

/**
 * 导入题目页取数：`GET /problem/import/hydro`（`ProblemImportHydroHandler`）。
 * 路由要求 `PERM_CREATE_PROBLEM`；GET 只回模板上下文，无业务字段。
 * 导入本身是 multipart POST，见 `src/lib/upload.ts` 的
 * `importProblemHydro`（字段 `file` + `keepUser` / `preferredPrefix` /
 * `hidden`；`keepUser` 另须 `PRIV_EDIT_SYSTEM`）。
 */
export async function getProblemImportHydro(
  context?: HydroRequestContext,
): Promise<Record<string, unknown>> {
  return hydroFetch<Record<string, unknown>>('problem/import/hydro', { context });
}

/** `config.yaml` 的已知顶层键（ui-default `monaco/schema/problemconfig.ts` 的 schema 全量）。 */
export const PROBLEM_CONFIG_KEYS = [
  'redirect', 'key', 'type', 'subType', 'langs', 'target',
  'checker_type', 'checker', 'interactor', 'manager',
  'num_processes', 'multi_pass', 'validator',
  'user_extra_files', 'judge_extra_files',
  'cases', 'subtasks', 'filename', 'detail',
  'time', 'memory', 'score', 'template', 'answers',
  'time_limit_rate', 'memory_limit_rate',
] as const;

/** 评测类型（`type` 字段的枚举，见同一 schema）。 */
export const PROBLEM_CONFIG_TYPES = [
  'default', 'interactive', 'communication', 'submit_answer', 'objective', 'remote_judge',
] as const;

/**  checker 类型（`checker_type` 字段的枚举，见同一 schema）。 */
export const PROBLEM_CONFIG_CHECKER_TYPES = [
  'default', 'lemon', 'syzoj', 'hustoj', 'testlib', 'strict', 'qduoj', 'kattis',
] as const;

/** testlib 内置 checker 名（schema 的 `testlibCheckers` 全量）。 */
export const PROBLEM_CONFIG_TESTLIB_CHECKERS = [
  'acmp', 'caseicmp', 'casencmp', 'casewcmp', 'dcmp', 'fcmp', 'hcmp',
  'icmp', 'lcmp', 'ncmp', 'nyesno', 'pointscmp', 'pointsinfo',
  'rcmp', 'rcmp4', 'rcmp6', 'rcmp9', 'rncmp', 'uncmp', 'wcmp', 'yesno',
] as const;
