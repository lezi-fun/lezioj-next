import { createHash } from 'node:crypto';

/**
 * 头像 URL 解析（与 Hydro 原版 `hydrooj/src/lib/avatar.ts` 同规则）。
 *
 * `udoc.avatar` 的形态是 `gravatar:<邮箱> / qq:<QQ号> / github:<用户名> / url:<链接>`；
 * gravatar 前缀用站内默认 `//cn.gravatar.com/avatar/`。
 * 仅服务端组件引用（用了 `node:crypto` 算 md5，不要从客户端组件 import）。
 */
export function avatarUrl(src: string | undefined | null, size = 128): string {
  const fallback = avatarUrlFromProvider('gravatar', '', size);
  if (!src) return fallback;
  const index = src.indexOf(':');
  if (index === -1) return fallback;
  const provider = src.substring(0, index);
  const value = src.substring(index + 1);
  if (!value) return fallback;
  return avatarUrlFromProvider(provider, value, size);
}

function avatarUrlFromProvider(provider: string, value: string, size: number): string {
  switch (provider) {
    case 'gravatar': {
      const md5 = createHash('md5').update(value.trim().toLowerCase()).digest('hex');
      return `//cn.gravatar.com/avatar/${md5}?d=mm&s=${size || 32}`;
    }
    case 'qq': {
      const id = /(\d+)/.exec(value)?.[1] ?? '';
      return `//q1.qlogo.cn/g?b=qq&nk=${id}&s=160`;
    }
    case 'github':
      return `//github.com/${value}.png?size=${Math.min(size, 460)}`;
    case 'url':
      return value;
    default:
      return avatarUrlFromProvider('gravatar', '', size);
  }
}

/** 校验头像字符串格式（与 Hydro `avatar.validate` 同规则，设置页用）。 */
export function validateAvatar(input: string): boolean {
  if (!input) return true;
  if (input.startsWith('url:')) return true;
  if (input.startsWith('github:')) return /^[a-zA-Z0-9-]+$/.test(input.substring(7));
  if (input.startsWith('qq:')) return /^[1-9]\d{4,}$/.test(input.substring(3));
  if (input.startsWith('gravatar:')) return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.substring(9));
  return false;
}
