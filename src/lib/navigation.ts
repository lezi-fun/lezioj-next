/** Hydro 返回的是站内路径。先用 URL 归一化，避免把外部地址传给路由或登录接口。 */
export function localPath(value: unknown): string | undefined {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//')) return;
  if (value.includes('\\') || /[\r\n\t]/.test(value)) return;
  const url = new URL(value, 'https://oj.invalid');
  if (url.origin !== 'https://oj.invalid' || url.pathname.startsWith('//')) return;
  return url.pathname + url.search + url.hash;
}

export function loginReturnPath(value: unknown): string {
  const path = localPath(value);
  if (
    !path ||
    /^\/(?:d\/[^/]+\/)?(?:login|logout|register|lostpass|oauth|api)(?:[/?#]|$)/i.test(path)
  ) {
    return '/';
  }
  return path;
}

export function loginHref(target: string): string {
  const path = loginReturnPath(target);
  return path === '/' ? '/login' : `/login?redirect=${encodeURIComponent(path)}`;
}

/** 只允许回到指定列表，保留其分页、排序和筛选。 */
export function listReturnPath(value: unknown, list: '/p' | '/record'): string {
  const path = localPath(value);
  return path?.startsWith(`${list}?`) ? path : list;
}

export function withListReturn(path: string, list: string): string {
  return list.includes('?') ? `${path}?from=${encodeURIComponent(list)}` : path;
}

export function problemPath(pid: string | number, tid?: string | null, submit = false) {
  const query = new URLSearchParams();
  if (tid) query.set('tid', tid);
  if (submit) query.set('submit', '1');
  return `/p/${encodeURIComponent(pid)}${query.size ? `?${query}` : ''}`;
}

export function domainPath(page: string, domainId?: string) {
  const suffix =
    domainId && domainId !== 'system' ? `?domainId=${encodeURIComponent(domainId)}` : '';
  return `/domain/${page}${suffix}`;
}

// Hydro 读取题面和提交预处理都从 query 取 tid，提交正文仍保留 tid。
export function submissionPath(pid: string, tid?: string) {
  return `p/${encodeURIComponent(pid)}/submit${tid ? `?tid=${encodeURIComponent(tid)}` : ''}`;
}

export function listPath(basePath: string, query: Record<string, string> = {}, page = 1) {
  const params = new URLSearchParams(query);
  if (page > 1) params.set('page', String(page));
  return params.size ? `${basePath}?${params}` : basePath;
}

// Next 16.4 页面 params 中的动态段仍是编码后的值。只在页面入口解码一次，
// 之后由生成链接或 Hydro 请求的函数统一编码。Route Handler 的 params 已解码。
export function pageSegment(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}
