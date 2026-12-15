/**
 * 判题内存格式化：库里 `rdoc.memory` / `tc.memory` 的单位是 KB
 *（go-judge 返回字节，hydrojudge 除以 1024 存库），不要直接当 MB 打印。
 * 对齐原版 Hydro 界面 `size(memory, 1024)` 的行为：
 * - 0 或缺失 → `—`
 * - < 1024 → `N KB`
 * - ≥ 1024 → MB，保留 2 位小数（3392 → `3.31 MB`）
 * 注意：题目配置的内存上限（`config.memoryMax`）单位本身就是 MB，
 * 不要用这个函数格式化它。
 */
export function formatMemoryKB(kb: number | undefined | null): string {
  if (kb === undefined || kb === null || Number.isNaN(kb) || kb <= 0) return '—';
  if (kb < 1024) return `${kb} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

/**
 * Hydro 判题文本：`judgeTexts` / 测点 `message` 里的条目不一定是字符串。
 * hydrojudge 发来的 `JudgeResultBody.message` 与测点 `message` 是
 * `string | JudgeMessage`（hydrooj `src/common/types.ts`），其中
 * JudgeMessage = `{message: string, params?: string[], stack?: string}`。
 * 原版 `formatJudgeTexts`（ui-default `backendlib/template.ts`）对对象条目
 * 取 `message` 模板、用 `params` 插值 `{0}`/`{1}`…；新版之前直接
 * `Array.join('\n')`，对象条目被转成 "[object Object]"
 *（2026-12-01 记录 6b0e86af… 的“判题信息”栏即因此显示异常）。
 * 插值规则与 `getHydroErrorMessage`（src/lib/hydro.ts）一致：
 * 无对应参数的占位符原样保留；生产环境不附加 `stack`（与原版一致）。
 */
export interface JudgeTextObject {
  message: string;
  params?: unknown[];
  stack?: string;
}

export type JudgeText = string | JudgeTextObject;

export function formatJudgeText(text: JudgeText | undefined | null): string {
  if (text === undefined || text === null) return '';
  if (typeof text === 'string') return text;
  if (typeof text !== 'object' || typeof text.message !== 'string') return '';
  const params = Array.isArray(text.params) ? text.params : [];
  return text.message.replace(/\{(\d+)\}/g, (match, index) => {
    const param = params[Number(index)];
    return param === undefined || param === null ? match : String(param);
  });
}

export function formatJudgeTexts(texts: readonly JudgeText[] | undefined | null): string {
  if (!texts) return '';
  return texts.map((text) => formatJudgeText(text)).join('\n');
}
