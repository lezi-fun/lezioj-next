'use client';

import { useState } from 'react';
import { bffFetch, HydroError, type HydroSetting } from '@/lib/hydro';
import { tFamily, tOption, tSetting } from '@/lib/i18n-settings';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

/**
 * 系统设置保存表单（`POST /manage/setting`，通用 post，需 sudo）。
 *
 * 与个人设置表单的区别（见 `hydro.ts` 的 `saveManageSettings` 注释）：
 * - body 必须是嵌套结构：设置键是 dotted key（如 `server.url`），
 *   原版 `partials/setting.html` 的输入名就是 dotted key，框架解析成
 *   `{server: {url: ...}}`，handler 再按 `${key}.${subkey}` 逐项 `set()`；
 * - `FLAG_HIDDEN(1)` 的项不渲染；`FLAG_DISABLED(2)` 的项渲染为禁用（不提交）；
 * - `FLAG_SECRET(4)` 的项留空表示不改（不发送，见 `manage.ts` 的 `set()`）；
 * - boolean 项：勾选的发 `'on'`，未勾选的从 body 去掉、但列进嵌套的 `booleanKeys`。
 * 按 `family` 分组渲染（原版 `partials/setting.html` 按 family 分节，
 * `setting_storage` 家族不渲染）。
 */
const FLAG_HIDDEN = 1;
const FLAG_DISABLED = 2;
const FLAG_SECRET = 4;

function setNested(target: Record<string, unknown>, dottedKey: string, value: unknown) {
  const parts = dottedKey.split('.');
  let node: Record<string, unknown> = target;
  for (let i = 0; i < parts.length - 1; i++) {
    const part = parts[i];
    if (typeof node[part] !== 'object' || node[part] === null) node[part] = {};
    node = node[part] as Record<string, unknown>;
  }
  node[parts[parts.length - 1]] = value;
}

export function ManageSettingsForm({
  settings,
  current,
}: {
  settings: HydroSetting[];
  current: Record<string, unknown>;
}) {
  const visible = settings.filter((s) => !(s.flag ?? 0 & FLAG_HIDDEN) && s.family !== 'setting_storage');
  const [values, setValues] = useState<Record<string, string | boolean | number>>(() => {
    const initial: Record<string, string | boolean | number> = {};
    for (const s of visible) {
      const v = current[s.key];
      if ((s.flag ?? 0) & FLAG_SECRET) initial[s.key] = '';
      else if (s.type === 'boolean') initial[s.key] = v === true || v === 'on';
      else if (v !== undefined && v !== null) initial[s.key] = v as string | number;
      else if (s.value !== undefined && s.value !== null)
        initial[s.key] = s.value as string | number;
      else initial[s.key] = '';
    }
    return initial;
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  function setValue(key: string, value: string | boolean | number) {
    setValues((prev) => ({ ...prev, [key]: value }));
    setSaved(false);
  }

  function rangeOptions(range: HydroSetting['range']): [string, string][] | null {
    if (!range) return null;
    if (Array.isArray(range)) return range.map((v) => [String(v), String(v)]);
    if (typeof range === 'object') {
      const entries: [string, string][] = Object.entries(range as Record<string, unknown>).map(
        ([k, v]): [string, string] => [k, typeof v === 'string' ? v : k],
      );
      return entries.length > 0 ? entries : null;
    }
    return null;
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    setSaved(false);
    try {
      const body: Record<string, unknown> = {};
      const booleanKeys: Record<string, unknown> = {};
      for (const s of visible) {
        if ((s.flag ?? 0) & FLAG_DISABLED) continue;
        if (s.type === 'boolean') {
          setNested(booleanKeys, s.key, true);
          if (values[s.key] === true) setNested(body, s.key, 'on');
        } else if ((s.flag ?? 0) & FLAG_SECRET) {
          // secret 项留空 = 不改；填了才发。
          if (values[s.key] !== '' && values[s.key] !== undefined) {
            setNested(body, s.key, values[s.key]);
          }
        } else if (values[s.key] !== '' && values[s.key] !== undefined) {
          setNested(body, s.key, values[s.key]);
        }
      }
      body.booleanKeys = booleanKeys;
      const result = await bffFetch<{ url?: string }>('manage/setting', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(body),
      });
      if (result.url) {
        window.location.assign(result.url);
      } else {
        setSaved(true);
      }
    } catch (e) {
      setError(e instanceof HydroError ? e.message : '保存失败，请检查网络后重试。');
    } finally {
      setSubmitting(false);
    }
  }

  if (visible.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        没有可改的系统设置项（Hydro 回的设置表为空，或全部是系统保留项）。
      </p>
    );
  }

  const families: string[] = [];
  for (const s of visible) {
    if (!families.includes(s.family ?? '')) families.push(s.family ?? '');
  }

  return (
    <form onSubmit={onSubmit} className="space-y-8">
      {families.map((family) => (
        <section key={family || '(未分组）'} className="space-y-5">
          <h2 className="border-b pb-2 text-base font-semibold">{tFamily(family)}</h2>
          {visible
            .filter((s) => (s.family ?? '') === family)
            .map((s) => {
              const options = s.type === 'select' ? rangeOptions(s.range) : null;
              const value = values[s.key];
              const disabled = ((s.flag ?? 0) & FLAG_DISABLED) !== 0;
              const secret = ((s.flag ?? 0) & FLAG_SECRET) !== 0;
              // 标签与说明一律走 i18n 字典（见 src/lib/i18n-settings.ts）：
              // 原版 `name` 经常就是 key 本身，直接显示会裸露英文 key。
              const text = tSetting(s.key, s.name, s.desc);
              return (
                <div key={s.key} className="space-y-2">
                  <label htmlFor={`setting-${s.key}`} className="text-sm font-medium">
                    {text.label}
                    {secret && (
                      <span className="ml-2 text-xs text-muted-foreground">（密钥，留空不改）</span>
                    )}
                    {disabled && (
                      <span className="ml-2 text-xs text-muted-foreground">（已禁用）</span>
                    )}
                  </label>
                  {text.desc ? (
                    <p className="text-xs text-muted-foreground">{text.desc}</p>
                  ) : null}
                  {s.type === 'boolean' ? (
                    <label className="flex items-center gap-2 text-sm">
                      <input
                        id={`setting-${s.key}`}
                        type="checkbox"
                        checked={value === true}
                        disabled={disabled}
                        onChange={(e) => setValue(s.key, e.target.checked)}
                        className="checkbox"
                      />
                      开启
                    </label>
                  ) : options ? (
                    <select
                      id={`setting-${s.key}`}
                      value={String(value ?? '')}
                      disabled={disabled}
                      onChange={(e) => setValue(s.key, e.target.value)}
                      className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                    >
                      <option value="">（默认）</option>
                      {options.map(([k, label]) => (
                        <option key={k} value={k}>
                          {tOption(s.key, k, label)}
                        </option>
                      ))}
                    </select>
                  ) : s.type === 'textarea' || s.type === 'markdown' ? (
                    <textarea
                      id={`setting-${s.key}`}
                      value={String(value ?? '')}
                      disabled={disabled}
                      placeholder={secret ? '（不修改）' : undefined}
                      onChange={(e) => setValue(s.key, e.target.value)}
                      rows={s.type === 'markdown' ? 6 : 4}
                      className="w-full rounded-md border bg-background px-3 py-2 font-mono text-sm"
                    />
                  ) : (
                    <Input
                      id={`setting-${s.key}`}
                      type={
                        secret
                          ? 'password'
                          : s.type === 'number' || s.type === 'float'
                            ? 'number'
                            : 'text'
                      }
                      value={String(value ?? '')}
                      disabled={disabled}
                      placeholder={secret ? '（不修改）' : undefined}
                      onChange={(e) =>
                        setValue(
                          s.key,
                          s.type === 'number' || s.type === 'float'
                            ? Number(e.target.value)
                            : e.target.value,
                        )
                      }
                    />
                  )}
                </div>
              );
            })}
        </section>
      ))}
      {error && (
        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          保存失败：{error}
        </p>
      )}
      {saved && (
        <p role="status" className="rounded-md bg-green-500/10 px-3 py-2 text-sm">
          已保存。
        </p>
      )}
      <Button type="submit" disabled={submitting}>
        {submitting ? '保存中……' : '保存系统设置'}
      </Button>
    </form>
  );
}
