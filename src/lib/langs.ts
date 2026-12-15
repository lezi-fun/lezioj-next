/**
 * 语言表（默认值，来自 Hydro `setting.yaml` 的 `langs` 默认配置，
 * 与 Phase 1 §4.2 实测的 `/p/P1000` 的 `config.langs` 逐个一致，共 29 键）。
 *
 * 规则（`@hydrooj/common` 的 `parseLang`）：
 * - 带点键（如 `cc.cc98`）继承同名前缀键的未覆写字段；
 * - `display` 未显式写时用键名本身；`highlight` 默认取键名，
 *   `monaco` 默认取 `highlight`。
 * - 提交页的语言下拉**以每题 `pdoc.config.langs` 为准**，本表只用于
 *   显示名 / Monaco 模式的映射，不要拿本表代替每题的语言列表
 *   （remote_judge 题的语言子集由 `subType` 决定，见 Phase 0 §3B）。
 */

export const LANG_DISPLAY: Record<string, string> = {
  bash: 'Bash',
  c: 'C',
  cc: 'C++',
  'cc.cc98': 'C++98',
  'cc.cc98o2': 'C++98(O2)',
  'cc.cc11': 'C++11',
  'cc.cc11o2': 'C++11(O2)',
  'cc.cc14': 'C++14',
  'cc.cc14o2': 'C++14(O2)',
  'cc.cc17': 'C++17',
  'cc.cc17o2': 'C++17(O2)',
  'cc.cc20': 'C++20',
  'cc.cc20o2': 'C++20(O2)',
  pas: 'Pascal',
  java: 'Java',
  kt: 'Kotlin',
  'kt.jvm': 'Kotlin/JVM',
  py: 'Python',
  'py.py2': 'Python 2',
  'py.py3': 'Python 3',
  'py.pypy3': 'PyPy3',
  php: 'PHP',
  rs: 'Rust',
  hs: 'Haskell',
  js: 'NodeJS',
  go: 'Golang',
  rb: 'Ruby',
  cs: 'C#',
  r: 'R',
};

/** Monaco 编辑器模式（Hydro 的 `monaco` 字段，继承规则同上）。 */
const LANG_MONACO: Record<string, string> = {
  bash: 'shell',
  c: 'c',
  cc: 'cpp',
  pas: 'pascal',
  java: 'java',
  kt: 'kotlin',
  py: 'python',
  php: 'php',
  rs: 'rust',
  hs: 'haskell',
  js: 'javascript',
  go: 'go',
  rb: 'ruby',
  cs: 'csharp',
  r: 'r',
};

export function langDisplay(lang: string): string {
  return LANG_DISPLAY[lang] ?? lang;
}

/**
 * 题面语言代码 -> 显示名（Hydro 自带 locale 的 `__langname` 为准：
 * `locales/zh.yaml` 简体中文、`zh_TW.yaml` 正體中文、`en.yaml` English、
 * `ko.yaml` 한국어；`ja` 是 `lib/i18n.ts` 里硬编码的日本語）。
 * 题面语言代码来自题面文件名（如 `zh.md`），理论上任意 locale 代码都可能
 * 出现，未映射的回落显示原代码。`zh-CN` / `zh-TW` 等连字符写法先归一化
 * 为下划线再查表，查不到再按基语言（如 `zh`）回落。
 */
export const STATEMENT_LANG_DISPLAY: Record<string, string> = {
  zh: '简体中文',
  zh_TW: '正體中文',
  en: 'English',
  ko: '한국어',
  ja: '日本語',
};

export function statementLangDisplay(lang: string): string {
  const key = lang.replace(/-/g, '_');
  if (STATEMENT_LANG_DISPLAY[key]) return STATEMENT_LANG_DISPLAY[key];
  const base = key.split('_')[0];
  return STATEMENT_LANG_DISPLAY[base] ?? lang;
}

/**
 * 题面语言列表归一化：Hydro 的 `i18n.langs(false)` 回的是对象
 * （`{zh: '简体中文', en: 'English', …}`，见 `lib/i18n.ts`），
 * 不是数组；前端曾按 `string[]` 直接 `.map`，在题目编辑/新建页
 * 抛 `(...).map is not a function` 导致整页白屏（2026-12-02 实测
 * /p/P468/edit）。对象取键（语言代码）再走 statementLangDisplay
 * 显示；数组原样用；其他一律空数组，绝不崩。
 */
export function normalizeStatementLangs(value: unknown): string[] {
  if (Array.isArray(value)) return value.filter((v): v is string => typeof v === 'string');
  if (value && typeof value === 'object') return Object.keys(value as Record<string, unknown>);
  return [];
}

/** 语言键 -> Monaco 模式：带点变体继承基类（如 `cc.cc17` -> `cpp`）。 */
export function langMonaco(lang: string): string {
  if (LANG_MONACO[lang]) return LANG_MONACO[lang];
  const base = lang.split('.')[0];
  return LANG_MONACO[base] ?? 'plaintext';
}

/** 语言键 -> PrismJS 高亮名：与 Monaco 映射基本一致，C++ 系用 `cpp`。 */
export function langPrism(lang: string): string {
  const monaco = langMonaco(lang);
  // Prism 的语言名与 Monaco 基本一致，只有 shell 叫 bash。
  return monaco === 'shell' ? 'bash' : monaco;
}
