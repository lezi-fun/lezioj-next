'use client';

import { useState } from 'react';
import { bffFetch, HydroError, type HydroSetting } from '@/lib/hydro';
import { tOption, tSetting } from '@/lib/i18n-settings';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

/**
 * 个人设置保存表单（`POST /home/settings/:category`，通用 post）。
 *
 * 字段按 Hydro 回的 `settings` Schema 动态渲染（`home.ts` HomeSettingsHandler）：
 * preference（UI 语言 / 时区 / 默认代码语言 / 默认代码模板）、
 * account（头像 / QQ / 性别 / 简介 / 学校 / 学号 / 主页背景图）、
 * domain（显示名）。
 * `FLAG_DISABLED(2) / FLAG_HIDDEN(1)` 的项由服务端页过滤，不渲染。
 *
 * 两个 Hydro 侧的坑（见 `src/lib/hydro.ts` 的 `saveHomeSettings` 注释）：
 * - boolean 项：只有值是字符串 `'on'` 才算 true，JSON 的 `true` 会被当成
 *   false——勾选的发 `'on'`，未勾选的从 body 去掉、但列进 `booleanKeys`；
 * - select 的候选项在 `range` 里（对象映射或数组），没有 `range` 时退化为文本框。
 * 成功时 Hydro `back()`，JSON 模式回 `{url}`，整页跳转刷新。
 */
export function SettingsForm({
  category,
  settings,
  current,
  postPath,
}: {
  category: string;
  settings: HydroSetting[];
  current: Record<string, unknown>;
  /**
   * 覆盖默认提交地址。默认 `home/settings/:category`（个人设置）。
   * 域设置页复用本表单时传 `domain/edit`（+ `?domainId=` 后缀）：
   * Hydro 的 `DomainEditHandler.post` 只认 `DOMAIN_SETTINGS_BY_KEY` 里的键，
   * 其余字段忽略；boolean 处理与个人设置相同（勾选发 `'on'` + `booleanKeys`）。
   */
  postPath?: string;
}) {
  const [values, setValues] = useState<Record<string, string | boolean | number>>(() => {
    const initial: Record<string, string | boolean | number> = {};
    for (const s of settings) {
      const v = current[s.key];
      if (s.type === 'boolean') initial[s.key] = v === true || v === 'on';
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
      const booleanKeys: Record<string, boolean> = {};
      for (const s of settings) {
        if (s.type === 'boolean') {
          booleanKeys[s.key] = true;
          if (values[s.key] === true) body[s.key] = 'on';
        } else if (values[s.key] !== '' && values[s.key] !== undefined) {
          body[s.key] = values[s.key];
        }
      }
      const result = await bffFetch<{ url?: string }>(
        postPath ?? `home/settings/${encodeURIComponent(category)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify(
            postPath ? { ...body, booleanKeys } : { category, ...body, booleanKeys },
          ),
        },
      );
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

  if (settings.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        本分类下没有可改的设置项（Hydro 回的设置表为空，或全部是系统保留项）。
      </p>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      {settings.map((s) => {
        const options = s.type === 'select' ? rangeOptions(s.range) : null;
        const value = values[s.key];
        // 标签与说明一律走 i18n 字典（见 src/lib/i18n-settings.ts）：
        // 原版 `name` 经常就是 key 本身，直接显示会裸露英文 key。
        const text = tSetting(s.key, s.name, s.desc);
        return (
          <div key={s.key} className="space-y-2">
            <label htmlFor={`setting-${s.key}`} className="text-sm font-medium">
              {text.label}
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
                  onChange={(e) => setValue(s.key, e.target.checked)}
                  className="checkbox"
                />
                开启
              </label>
            ) : options ? (
              <select
                id={`setting-${s.key}`}
                value={String(value ?? '')}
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
                onChange={(e) => setValue(s.key, e.target.value)}
                rows={s.type === 'markdown' ? 6 : 4}
                className="w-full rounded-md border bg-background px-3 py-2 text-sm"
              />
            ) : (
              <Input
                id={`setting-${s.key}`}
                type={s.type === 'number' || s.type === 'float' ? 'number' : 'text'}
                value={String(value ?? '')}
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
            {s.key === 'avatar' && (
              <p className="text-xs text-muted-foreground">
                格式：`gravatar:邮箱` / `qq:QQ号` / `github:用户名` / `url:链接`。
              </p>
            )}
            {s.key === 'viewLang' && (
              <p className="text-xs text-muted-foreground">
                界面语言：留空为跟随系统。Hydro 原版候选为 en / ko / zh / zh_TW。
              </p>
            )}
          </div>
        );
      })}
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
        {submitting ? '保存中……' : '保存设置'}
      </Button>
    </form>
  );
}
