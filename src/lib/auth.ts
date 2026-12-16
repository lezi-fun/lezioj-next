import { cache } from 'react';
import { cookies, headers } from 'next/headers';
import { hydroFetch, type HydroUser } from './hydro';
import { getRequestContext } from './hydro-server';

export { getRequestContext };

/**
 * 会话透传。
 *
 * Hydro 的登录态是服务端 session，不是 JWT（Phase 0 §4.4）：
 * 会话标识是 `sid`（MongoDB token 表 TYPE_SESSION 记录），优先取
 * `Authorization: Bearer <sid>`，否则取 Cookie `sid` 或查询参数 `sid`。
 * 浏览器带 Hydro 种下的 `sid` Cookie 访问本站 BFF，BFF 再原样转发
 * Cookie 给 Hydro，由 Hydro 判定登录态；`Set-Cookie: sid=...` 也由
 * BFF 原样回写。登录/登出/换邮等流程的 Cookie 生命周期由 Hydro 决定。
 */

export type SessionUser = HydroUser;

/** 取当前请求的 Cookie 头（供 hydroFetch 透传给 Hydro，含 sid）。 */
export async function getForwardCookie(): Promise<string | undefined> {
  const store = await cookies();
  const cookie = store.toString();
  return cookie || undefined;
}

/** 取当前请求的 Authorization 头（`Bearer <sid>` 时透传给 Hydro）。 */
export async function getAuthorization(): Promise<string | undefined> {
  const h = await headers();
  return h.get('authorization') ?? undefined;
}

/** 取当前请求的客户端真实 IP（供 BFF 透传 X-Forwarded-For，避免限流误伤）。 */
export async function getClientIp(): Promise<string | undefined> {
  const h = await headers();
  return h.get('x-forwarded-for')?.split(',')[0]?.trim() ?? h.get('x-real-ip') ?? undefined;
}

/**
 * 取当前登录用户；未登录返回 null。
 *
 * 实现（Phase 1 §2.3）：调官方 `user` API
 * `GET /d/system/api/user?domainId=system&args={}`，三者都不传参即
 * 当前用户。返回的 `_id` 为 `0` → 游客（Guest）；`> 0` → 已登录用户。
 * 匿名调通也返回 Guest，不抛错；Hydro 不可达等异常时返回 null，
 * 由调用方按未登录处理（不要让会话探针拖垮页面渲染）。
 *
 * 用 React `cache()` 包一层：同一次渲染里顶栏（layout 的 SiteHeader）
 * 和页面各调一次 `getSession()`，原来是两次并行的 Hydro 请求
 * （`cache: 'no-store'` 不去重），每次导航共 3 次 Hydro 操作
 * （2 次会话 + 1 次页面数据），并行打 Hydro 的 100 ops/5s 全局桶；
 * 包上后同请求内只发一次，导航降为 2 次。`cache()` 是请求级 memo，
 * 只在服务端组件里调，不影响跨请求、跨用户的会话隔离。
 */
export const getSession = cache(async (domainId = 'system'): Promise<SessionUser | null> => {
  try {
    const context = await getRequestContext();
    if (domainId === '.' || domainId === '..' || /[\\/]/.test(domainId)) return null;
    const id = encodeURIComponent(domainId);
    const user = await hydroFetch<HydroUser>(`d/${id}/api/user?domainId=${id}&args={}`, {
      context,
    });
    if (!user || typeof user._id !== 'number' || user._id === 0) return null;
    return user;
  } catch {
    return null;
  }
});
