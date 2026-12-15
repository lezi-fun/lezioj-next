/**
 * TOTP 密钥生成（客户端用，供安全页开启 TFA）。
 *
 * Hydro 的 `postEnableTfa` 要的是 `{code, secret}`：secret 由用户自己的
 * 验证器应用持有，原版前端在浏览器里现生成 secret、展示给用户扫码/手动
 * 输入，再由用户回填 6 位验证码。这里只生成符合 RFC 4226 的 base32 密钥
 * （20 字节随机），不做服务端验证、不存任何值。
 * 客户端组件可用（只用 Web Crypto，不引 node 模块）。
 */

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

/** 生成 32 个字符的 base32 TOTP 密钥（20 字节随机）。 */
export function generateTotpSecret(): string {
  const bytes = new Uint8Array(20);
  crypto.getRandomValues(bytes);
  let bits = 0;
  let value = 0;
  let out = '';
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      out += BASE32_ALPHABET[(value >>> bits) & 31];
    }
  }
  if (bits > 0) out += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  return out;
}

/** `otpauth://` 链接（供验证器应用扫码/手动导入；用户名与站名按原版格式）。 */
export function totpAuthUrl(secret: string, uname: string): string {
  return `otpauth://totp/${encodeURIComponent(`乐子OJ:${uname}`)}?secret=${secret}&issuer=${encodeURIComponent('乐子OJ')}`;
}
