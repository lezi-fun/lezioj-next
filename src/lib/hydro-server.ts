import { cookies, headers } from 'next/headers';
import type { HydroRequestContext } from './hydro';

/**
 * 服务端专用：从当前请求取 Cookie / Authorization / 客户端 IP，
 * 供 `hydroFetch` 透传给 Hydro。
 *
 * 单独成文件的原因：`next/headers` 只能在服务端组件里用；
 * `hydro.ts` 要给客户端组件（提交表单的 `bffFetch`）共用，顶层
 * 不能出现 `next/headers` 的 import，否则构建失败。
 */

/** 从当前服务端请求取 Cookie / Authorization / 客户端 IP（供 hydroFetch 透传）。 */
export async function getRequestContext(): Promise<HydroRequestContext> {
  const [cookieStore, h] = await Promise.all([cookies(), headers()]);
  const cookie = cookieStore.toString() || undefined;
  const authorization = h.get('authorization') ?? undefined;
  const forwardedFor =
    h.get('x-forwarded-for')?.split(',')[0]?.trim() ?? h.get('x-real-ip') ?? undefined;
  return { cookie, authorization, forwardedFor };
}
