'use client';

import { useState } from 'react';
import { bffFetch, HydroError } from '@/lib/hydro';
import { generateTotpSecret, totpAuthUrl } from '@/lib/totp';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

/**
 * 安全页的操作表单（`POST /home/security`，按 `operation` 分发，
 * 见 `src/lib/hydro.ts` 的 `postHomeSecurity` 注释）。
 *
 * 共通约定：Hydro 成功时多半 `back()` 或设 `redirect`，JSON 模式回
 * `{url}`——拿到 `url` 就整页跳过去（改密成功跳登录页、删全部会话跳
 * 登录页、未 sudo 时跳 `/user/sudo`）；没回 `url` 时显示成功状态。
 * 失败回 `{error}`，原样显示。所有操作都需要 sudo（1 小时内验证过），
 * sudo 过期时 Hydro 回 `{url: "/user/sudo..."}`，表单会直接跳过去。
 */

type SecurityOperation =
  'changePassword' | 'changeMail' | 'deleteToken' | 'deleteAllTokens' | 'enableTfa' | 'disableTfa';

async function postSecurity(
  operation: SecurityOperation,
  args: Record<string, unknown>,
): Promise<{ url?: string; mail?: string }> {
  return bffFetch<{ url?: string; mail?: string }>('home/security', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ ...args, operation }),
  });
}

function useSecurityAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  async function run(
    operation: SecurityOperation,
    args: Record<string, unknown>,
    successMessage: string,
  ): Promise<boolean> {
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      const result = await postSecurity(operation, args);
      if (result.url) {
        window.location.assign(result.url);
        return true;
      }
      setDone(successMessage);
      return true;
    } catch (e) {
      setError(e instanceof HydroError ? e.message : '操作失败，请检查网络后重试。');
      return false;
    } finally {
      setBusy(false);
    }
  }

  return { busy, error, done, run, setError, setDone };
}

function Status({ error, done }: { error: string | null; done: string | null }) {
  return (
    <>
      {error && (
        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          操作失败：{error}
        </p>
      )}
      {done && (
        <p role="status" className="rounded-md bg-green-500/10 px-3 py-2 text-sm">
          {done}
        </p>
      )}
    </>
  );
}

/** 改密码：`operation=changePassword {current, password, verifyPassword}`。成功后全部会话失效，跳登录页。 */
export function ChangePasswordForm() {
  const [current, setCurrent] = useState('');
  const [password, setPassword] = useState('');
  const [verifyPassword, setVerifyPassword] = useState('');
  const { busy, error, done, run } = useSecurityAction();

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (password !== verifyPassword) {
      return;
    }
    await run('changePassword', { current, password, verifyPassword }, '密码已修改。');
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <div className="space-y-2">
        <label htmlFor="current-password" className="text-sm font-medium">
          当前密码
        </label>
        <Input
          id="current-password"
          type="password"
          value={current}
          onChange={(e) => setCurrent(e.target.value)}
          autoComplete="current-password"
          required
        />
      </div>
      <div className="space-y-2">
        <label htmlFor="new-password" className="text-sm font-medium">
          新密码
        </label>
        <Input
          id="new-password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="6–255 个字符"
          autoComplete="new-password"
          required
        />
      </div>
      <div className="space-y-2">
        <label htmlFor="verify-new-password" className="text-sm font-medium">
          确认新密码
        </label>
        <Input
          id="verify-new-password"
          type="password"
          value={verifyPassword}
          onChange={(e) => setVerifyPassword(e.target.value)}
          autoComplete="new-password"
          required
        />
      </div>
      {password !== verifyPassword && verifyPassword && (
        <p className="text-sm text-destructive">两次输入的新密码不一致。</p>
      )}
      <Status error={error} done={done} />
      <p className="text-xs text-muted-foreground">
        改密成功后，所有登录会话都会失效，须重新登录。
      </p>
      <Button type="submit" disabled={busy || password !== verifyPassword}>
        {busy ? '修改中……' : '修改密码'}
      </Button>
    </form>
  );
}

/** 换邮箱：`operation=changeMail {password, mail}`。成功后发验证邮件到新邮箱（回邮件已发送页）。 */
export function ChangeMailForm() {
  const [password, setPassword] = useState('');
  const [mail, setMail] = useState('');
  const { busy, error, done, run } = useSecurityAction();

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await run(
      'changeMail',
      { password, mail: mail.trim() },
      `验证邮件已发送到 ${mail.trim()}，请打开邮件里的链接完成换邮箱。`,
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <div className="space-y-2">
        <label htmlFor="changemail-password" className="text-sm font-medium">
          当前密码
        </label>
        <Input
          id="changemail-password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="current-password"
          required
        />
      </div>
      <div className="space-y-2">
        <label htmlFor="changemail-mail" className="text-sm font-medium">
          新邮箱
        </label>
        <Input
          id="changemail-mail"
          type="email"
          value={mail}
          onChange={(e) => setMail(e.target.value)}
          autoComplete="email"
          required
        />
      </div>
      <Status error={error} done={done} />
      <Button type="submit" disabled={busy}>
        {busy ? '发送中……' : '发送验证邮件'}
      </Button>
    </form>
  );
}

/** 删指定会话：`operation=deleteToken {tokenDigest}`（digest 是列表里 `_id` 的 md5 值）。 */
export function DeleteSessionButton({ tokenDigest }: { tokenDigest: string }) {
  const { busy, error, run } = useSecurityAction();
  return (
    <span className="inline-flex items-center gap-2">
      {error && (
        <span role="alert" className="text-xs text-destructive">
          {error}
        </span>
      )}
      <Button
        variant="outline"
        size="sm"
        disabled={busy}
        onClick={async () => {
          const ok = await run('deleteToken', { tokenDigest }, '会话已删除。');
          if (ok) window.location.reload();
        }}
      >
        删除此会话
      </Button>
    </span>
  );
}

/** 删全部会话：`operation=deleteAllTokens`。成功后跳登录页。 */
export function DeleteAllTokensButton() {
  const { busy, error, run } = useSecurityAction();
  return (
    <span className="inline-flex items-center gap-2">
      {error && (
        <span role="alert" className="text-xs text-destructive">
          {error}
        </span>
      )}
      <Button
        variant="destructive"
        size="sm"
        disabled={busy}
        onClick={() => run('deleteAllTokens', {}, '全部会话已删除。')}
      >
        {busy ? '删除中……' : '删除全部会话'}
      </Button>
    </span>
  );
}

/**
 * TFA 开关：`operation=enableTfa {code, secret}` / `operation=disableTfa`。
 * 开启流程（与原版一致，secret 由浏览器现生成）：
 * 1. 点“生成密钥”，浏览器生成 base32 TOTP 密钥；
 * 2. 把密钥手动加进验证器应用（或按 `otpauth://` 链接导入）；
 * 3. 填验证器应用显示的 6 位验证码提交。Hydro 校验通过才开启。
 */
export function TfaSection({ enabled, uname }: { enabled: boolean; uname: string }) {
  const [secret, setSecret] = useState('');
  const [code, setCode] = useState('');
  const { busy, error, done, run, setError, setDone } = useSecurityAction();

  if (enabled) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-muted-foreground">
          两步验证已开启。登录时除密码外还须填写验证器应用里的 6 位验证码。
        </p>
        <Status error={error} done={done} />
        <Button
          variant="outline"
          disabled={busy}
          onClick={() => run('disableTfa', {}, '两步验证已关闭。')}
        >
          {busy ? '关闭中……' : '关闭两步验证'}
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        未开启两步验证。开启后登录时须额外填写验证器应用里的 6 位验证码。
      </p>
      {!secret ? (
        <Button
          variant="outline"
          onClick={() => {
            setSecret(generateTotpSecret());
            setError(null);
            setDone(null);
          }}
        >
          生成密钥并开启
        </Button>
      ) : (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await run('enableTfa', { code, secret }, '两步验证已开启。');
          }}
          className="space-y-3"
        >
          <div className="space-y-2">
            <label htmlFor="tfa-secret" className="text-sm font-medium">
              密钥（手动加进验证器应用）
            </label>
            <Input id="tfa-secret" value={secret} readOnly onFocus={(e) => e.target.select()} />
            <p className="text-xs text-muted-foreground">
              导入链接：
              <span className="break-all font-mono">{totpAuthUrl(secret, uname)}</span>
            </p>
          </div>
          <div className="space-y-2">
            <label htmlFor="tfa-code" className="text-sm font-medium">
              6 位验证码
            </label>
            <Input
              id="tfa-code"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="验证器应用里显示的 6 位数字"
              autoComplete="one-time-code"
              inputMode="numeric"
              required
            />
          </div>
          <Status error={error} done={done} />
          <div className="flex gap-2">
            <Button type="submit" disabled={busy || code.length !== 6}>
              {busy ? '验证中……' : '验证并开启'}
            </Button>
            <Button type="button" variant="ghost" onClick={() => setSecret('')}>
              重新生成
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}

/** WebAuthn 占位：原版有注册/启用/停用三步浏览器 ceremony，本批未接线，不假装可用。 */
export function WebauthnPlaceholder({ enabled }: { enabled: boolean }) {
  return (
    <div className="space-y-2">
      <p className="text-sm text-muted-foreground">
        通行密钥（WebAuthn / 安全密钥）：
        {enabled ? '已绑定至少一个验证器。' : '未绑定。'}
      </p>
      <p className="text-sm text-muted-foreground">
        本批前端尚未接入 WebAuthn 的注册/验证流程（须浏览器端 `@simplewebauthn` ceremony + Hydro 的
        `postRegister / postEnableAuthn`）， 暂不能在此添加或移除验证器；登录仍可用密码（+ TFA）。
      </p>
      <Button variant="outline" disabled>
        添加验证器（未实现）
      </Button>
    </div>
  );
}
