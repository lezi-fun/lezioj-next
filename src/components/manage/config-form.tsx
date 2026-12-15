'use client';

import { useState } from 'react';
import { DangerousAction } from '@/components/manage/dangerous-action';
import type { ConfigGlossarySection } from '@/lib/config-glossary';

/**
 * 系统原始配置编辑器（`GET /manage/config` 回 `{schema, value}`，value 是 YAML 文本）。
 * secret 项在服务端已被替换成 `[hidden]`，保存时须原样回传才不覆盖旧值
 * （`manage.ts` 的 `SystemConfigHandler.post` 按 Schema 逐项还原）。
 *
 * **危险操作**：`POST /manage/config {value}` 直接 `saveConfig` 全站配置，
 * 写错即断站。本批只做确认弹窗 + 权限校验，不在无测试域的情况下实交：
 * 下面的保存按钮是 `DangerousAction`（确认后不发请求），YAML 文本框可编辑
 * 仅供检查与复制。
 *
 * i18n：默认展示的是中文“配置项说明”词汇表（每个配置键的中文标签 +
 * 说明 + 当前值，见 `lib/config-glossary.ts`），不显示裸 key；
 * 原始 YAML 编辑器收在折叠区里，点开才渲染——YAML 本身是配置文件格式，
 * 里面的 key 是文件内容、改了就真改配置，无法也不应翻译成中文。
 */
export function ManageConfigForm({
  value,
  glossary,
}: {
  value: string;
  glossary: ConfigGlossarySection[];
}) {
  const [text, setText] = useState(value);
  const [editorOpen, setEditorOpen] = useState(false);

  return (
    <div className="space-y-6">
      {glossary.length > 0 ? (
        <div className="space-y-6">
          <p className="text-sm text-muted-foreground">
            下面是当前配置的中文说明（按配置分组，每项含当前值）。要改配置时，
            再打开下方的原始 YAML 编辑器对照修改。
          </p>
          {glossary.map((section) => (
            <section key={section.key} className="space-y-3">
              <h2 className="border-b pb-2 text-base font-semibold">{section.label}</h2>
              {section.desc ? (
                <p className="text-xs text-muted-foreground">{section.desc}</p>
              ) : null}
              <dl className="space-y-3">
                {section.items.map((item) => (
                  <div key={item.key} className="space-y-0.5">
                    <dt className="text-sm font-medium">{item.label}</dt>
                    {item.desc ? (
                      <dd className="text-xs text-muted-foreground">{item.desc}</dd>
                    ) : null}
                    <dd className="font-mono text-xs break-all">{item.value}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          当前配置无法解析成逐项说明（YAML 为空或格式异常），请直接看下方的原始 YAML。
        </p>
      )}

      <details
        onToggle={(e) => setEditorOpen((e.target as HTMLDetailsElement).open)}
        className="rounded-md border p-4"
      >
        <summary className="cursor-pointer text-sm font-medium">
          编辑原始 YAML（高级）
        </summary>
        {editorOpen ? (
          <div className="mt-4 space-y-4">
            <p className="text-sm text-muted-foreground">
              当前配置（YAML）。密钥类字段已由 Hydro 替换为{' '}
              <code className="font-mono">[hidden]</code>，保存时须原样保留，否则会被覆盖。
              YAML 里面的键名是配置文件本身的格式，改动即改配置，请对照上方的中文说明修改。
            </p>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={24}
              spellCheck={false}
              className="w-full rounded-md border bg-background px-3 py-2 font-mono text-xs leading-relaxed"
            />
            <DangerousAction
              label="保存原始配置"
              confirmTitle="确认保存系统原始配置？"
              confirmDescription={
                <>
                  这会直接覆盖全站运行配置（Hydro 的 <code className="font-mono">saveConfig</code>
                  ），YAML 写错会导致服务无法启动。
                  <code className="font-mono">[hidden]</code> 的密钥项必须原样保留。
                </>
              }
              hydroRef="saveManageConfig() · POST /manage/config {value}"
            />
          </div>
        ) : null}
      </details>
    </div>
  );
}
