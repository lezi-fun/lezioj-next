#!/usr/bin/env node
/**
 * i18n 覆盖率核对：`src/lib/i18n-settings.ts` 是否覆盖了源码里能枚举到的
 * 全部设置/配置键、分组与英文说明。
 *
 * 库存清单的来源（见 README 的 i18n 小节）：
 * - 系统设置：`hydrooj/src/model/setting.ts` 的 SystemSetting
 *   （smtp.* / server.* / limit.* / pagination.* / session.* 等）
 *   与 `ui-default/index.ts` 的 SystemSetting（`ui-default.*`）；
 * - 个人/域设置：同一文件的 PreferenceSetting / AccountSetting /
 *   DomainSetting / DomainUserSetting，及 ui-default 的 PreferenceSetting；
 * - 原始配置：`service/storage.ts` 的 FileSetting（`file.*`）、
 *   `@hydrooj/hydrojudge@4.1.0` 的 JudgeSettings（`hydrojudge.*`）、
 *   ui-default 的 Config（`ui-default.serviceWorker.*`）；
 * - 英文说明：上述源码里的全部 `.description()` / `Setting()` name/desc。
 * - 域权限：`hydrooj/src/model/builtin.ts` 的 `PERMS` 清单（family / desc）
 *   与 `BUILTIN_ROLES`（root/default/guest），对照 `src/lib/i18n-perms.ts`
 *   的 `PERM_FAMILY_TEXTS` / `PERM_DESC_TEXTS` / `ROLE_TEXTS`。
 *
 * 用法：`node scripts/check-i18n-coverage.mjs`（仓库根目录的 oj-frontend 下）。
 * 缺失任何一项即以非零退出；字典里多出的键只告警（允许超前覆盖）。
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dict = readFileSync(join(root, 'src/lib/i18n-settings.ts'), 'utf-8');

// ---- 库存：全部设置/配置键（dotted key）----
const SETTING_KEYS = [
  // 系统设置：SMTP / server
  'smtp.user', 'smtp.pass', 'smtp.host', 'smtp.port', 'smtp.from', 'smtp.secure', 'smtp.verify',
  'server.allowInvite', 'server.showDefaultRole', 'server.center', 'server.name', 'server.url',
  'server.upload', 'server.cdn', 'server.cdn_dynamic', 'server.ws', 'server.host', 'server.port',
  'server.xff', 'server.xhost', 'server.xproxy', 'server.cors', 'server.login', 'server.checkUpdate',
  'server.ignoreUA', 'server.language', 'preference.codeLang',
  // 系统设置：limit / 基础 / 分页 / 首页语言 / 会话 / 存储
  'limit.by_user', 'limit.problem_files_max', 'limit.problem_files_max_size', 'limit.user_files',
  'limit.user_files_size', 'limit.contest_files', 'limit.contest_files_size', 'limit.team_members',
  'limit.submission', 'limit.submission_user', 'limit.pretest', 'limit.codelength',
  'avatar.gravatar_url', 'default.priv', 'discussion.nodes', 'problem.categories',
  'training.enrolled-users', 'record.statMode',
  'pagination.problem', 'pagination.contest', 'pagination.discussion', 'pagination.record',
  'pagination.ranking', 'pagination.solution', 'pagination.training', 'pagination.reply',
  'hydrooj.homepage', 'hydrooj.langs',
  'session.keys', 'session.domain', 'session.saved_expire_seconds', 'session.unsaved_expire_seconds',
  'db.ver', 'installid',
  // 系统设置：ui-default
  'ui-default.footer_extra_html', 'ui-default.nav_logo_dark', 'ui-default.domainNavigation',
  'ui-default.about', 'ui-default.enableScratchpad',
  // 个人设置：偏好 / 资料 / 域内资料
  'viewLang', 'timeZone', 'codeLang', 'codeTemplate',
  'rounded', 'skipAnimate', 'showTimeAgo', 'fontFamily', 'codeFontFamily', 'theme',
  'preferredEditorType', 'showInvisibleChar', 'formatCode',
  'avatar', 'qq', 'gender', 'bio', 'school', 'studentId', 'phone', 'backgroundImage',
  'displayName',
  // 域设置
  'name', 'share', 'bulletin', 'langs',
  // 原始配置：file / hydrojudge / ui-default（含分组键）
  'file', 'file.type', 'file.path', 'file.secret', 'file.endPoint', 'file.accessKey',
  'file.secretKey', 'file.bucket', 'file.region', 'file.pathStyle',
  'file.endPointForUser', 'file.endPointForJudge',
  'hydrojudge', 'hydrojudge.cache_dir', 'hydrojudge.tmp_dir', 'hydrojudge.stdio_size',
  'hydrojudge.memoryMax', 'hydrojudge.strict_memory', 'hydrojudge.sandbox_host',
  'hydrojudge.testcases_max', 'hydrojudge.total_time_limit', 'hydrojudge.processLimit',
  'hydrojudge.parallelism', 'hydrojudge.concurrency', 'hydrojudge.singleTaskParallelism',
  'hydrojudge.rerun', 'hydrojudge.rate', 'hydrojudge.env', 'hydrojudge.host', 'hydrojudge.hosts',
  'hydrojudge.secret', 'hydrojudge.disable', 'hydrojudge.tracing', 'hydrojudge.tracing.endpoint',
  'hydrojudge.tracing.samplePercentage', 'hydrojudge.pipe_proxy', 'hydrojudge.detail',
  'hydrojudge.performance',
  'ui-default', 'ui-default.serviceWorker', 'ui-default.serviceWorker.preload',
  'ui-default.serviceWorker.assets', 'ui-default.serviceWorker.domains',
];

// ---- 库存：全部分组 ----
const FAMILIES = [
  'setting_basic', 'setting_customize', 'setting_display', 'setting_domain', 'setting_file',
  'setting_highlight', 'setting_info', 'setting_info_domain', 'setting_limits',
  'setting_markdown', 'setting_privacy', 'setting_server', 'setting_session',
  'setting_smtp', 'setting_usage',
];

// ---- 库存：全部英文说明（Hydro 回的 desc/name 原文）----
// 原版语言文件（hydrooj/locales/zh.yaml、ui-default/locales/zh.yaml）里已有的：
const DESC_FROM_LOCALE = [
  'SMTP Username', 'SMTP Password', 'SMTP Server Host', 'SMTP Server Port', 'Mail From',
  'Verify register email', 'CDN Prefix', 'Allow builtin-login', 'Daily update check',
  'Default display language', 'Default Code Language', 'Max files per problem',
  'Max files size per problem', 'Max files for user', 'Max total file size for user',
  'Max members per contest team', 'Max submission count per minute', 'Max pretest count per minute',
  'Gravatar URL Prefix', 'Default Privilege', 'Discussion Nodes', 'Problem Categories',
  'Problems per page', 'Contests per page', 'Discussions per page', 'Records per page',
  'Solutions per page', 'Trainings per page', 'Replies per page',
  'Saved session expire seconds', 'Unsaved session expire seconds',
  'UI Language', 'Timezone',
  'If left blank, the built-in template of the corresponding language will be used.',
  'Theme', 'Light', 'Dark', 'Split View', 'Avatar',
  'Allow using gravatar:email qq:id github:name url:link format.',
  'Gender', 'Bio', 'School', 'Student ID', 'Phone', 'Profile Background Image',
  'Choose the background image in your profile page.', 'Display Name', 'name',
  'Will be used as the domain icon.', 'Share problem with domain (* for any)', 'Bulletin',
  'Allowed langs',
];
// 源码内 `.i18n({ zh })` 自带的中文：
const DESC_FROM_SOURCE_I18N = [
  'Storage Provider Type', 'Local Directory', 'Storage path', 'File Storage Setting',
  'Download file sign secret',
];
// 按源码含义补译的：
const DESC_SUPPLEMENTED = [
  'SSL', 'Allow invite users', 'Show default role users in domain user management',
  'Server Center', 'Server Name', 'Server BaseURL', 'Max upload file size', 'Dynamic CDN',
  'WebSocket Prefix', 'Listen host', 'Server Port', 'IP Header', 'Hostname Header',
  'Use reverse_proxy', 'CORS domains', 'ignoredUA',
  'Use per-user limits instead of per ip limits', 'Max files for contest or training',
  'Max total file size for contest or training', 'Max submission count per user per minute',
  'Max code length', 'Show enrolled users for training', 'Record stat mode', 'Users per page',
  'Homepage config', 'Language config', 'Database version', 'Installation ID',
  'Show Domain Navigation', 'Enable Scratchpad Mode', 'Rounded Corners', 'Skip Animation',
  'Enable Time Ago', 'Font Family', 'Code Font Family', 'Preferred Editor Type',
  'Monaco Editor', 'Show Invisible Characters', 'Auto Format Code', 'QQ', 'avatar',
  'Testdata cache directory', 'Use address space memory limit',
  'Re-Run testcase if time-limit-exceeded (max per submission)', 'Judge Token Secret',
  'Disable builtin judge', 'Tempo endpoint', 'Sample percentage', 'Enable pipe proxy',
  'Show diff detail', 'Performance mode', 'Service worker optimization settings',
];

const missing = [];
// 从字典文件里结构化提取各段的键：兼容 `'key':` 与 `key:` 两种写法。
function extractKeys(section) {
  const keys = new Set();
  for (const m of section.matchAll(/^\s*(?:'([^']+)'|"([^"]+)"|([A-Za-z0-9_.$-]+))\s*:/gm)) {
    keys.add(m[1] ?? m[2] ?? m[3]);
  }
  return keys;
}
const settingSection = dict.slice(dict.indexOf('export const SETTING_TEXTS'), dict.indexOf('export const FAMILY_TEXTS'));
const familySection = dict.slice(dict.indexOf('export const FAMILY_TEXTS'), dict.indexOf('export const DESC_TEXTS'));
const descSection = dict.slice(dict.indexOf('export const DESC_TEXTS'), dict.indexOf('export const OPTION_TEXTS'));
const dictKeys = extractKeys(settingSection);
const dictFamilies = extractKeys(familySection);
const dictDescs = extractKeys(descSection);
for (const key of SETTING_KEYS) {
  if (!dictKeys.has(key)) missing.push(`设置键缺失: ${key}`);
}
for (const f of FAMILIES) {
  if (!dictFamilies.has(f)) missing.push(`分组缺失: ${f}`);
}
for (const d of [...DESC_FROM_LOCALE, ...DESC_FROM_SOURCE_I18N, ...DESC_SUPPLEMENTED]) {
  if (!dictDescs.has(d)) missing.push(`英文说明缺失: ${d}`);
}

// ---- 权限：库存直接从 Hydro 源码枚举（`model/builtin.ts` 的 PERMS 清单）----
const builtin = readFileSync(join(root, '..', 'src', 'hydrooj', 'src', 'model', 'builtin.ts'), 'utf-8');
const permEntries = [...builtin.matchAll(/Permission\('([^']+)',\s*PERM\.(\w+),\s*'((?:[^'\\]|\\.)*)'\)/g)]
  .map((m) => ({ family: m[1], perm: m[2], desc: m[3].replace(/\\'/g, "'") }));
const permFamilies = [...new Set(permEntries.map((p) => p.family))];
const builtinRoles = [...builtin.match(/BUILTIN_ROLES = \{([^}]+)\}/s)?.[1].matchAll(/(\w+):/g) ?? []]
  .map((m) => m[1]);
const permDict = readFileSync(join(root, 'src/lib/i18n-perms.ts'), 'utf-8');
const permFamilySection = permDict.slice(permDict.indexOf('export const PERM_FAMILY_TEXTS'), permDict.indexOf('export const PERM_DESC_TEXTS'));
const permDescSection = permDict.slice(permDict.indexOf('export const PERM_DESC_TEXTS'), permDict.indexOf('export const ROLE_TEXTS'));
const roleSection = permDict.slice(permDict.indexOf('export const ROLE_TEXTS'));
const dictPermFamilies = extractKeys(permFamilySection);
const dictPermDescs = extractKeys(permDescSection);
const dictRoles = extractKeys(roleSection);
for (const f of permFamilies) {
  if (!dictPermFamilies.has(f)) missing.push(`权限分组缺失: ${f}`);
}
for (const p of permEntries) {
  if (!dictPermDescs.has(p.desc)) missing.push(`权限说明缺失: ${p.perm} (${p.desc})`);
}
for (const r of builtinRoles) {
  if (!dictRoles.has(r)) missing.push(`内置角色缺失: ${r}`);
}

// 字典里实际的条目数（便于汇报）。
const dictKeyCount = dictKeys.size;

console.log(`设置/配置键库存 ${SETTING_KEYS.length} 个，字典实有 ${dictKeyCount} 条`);
console.log(`分组库存 ${FAMILIES.length} 个`);
console.log(`英文说明库存 ${DESC_FROM_LOCALE.length + DESC_FROM_SOURCE_I18N.length + DESC_SUPPLEMENTED.length} 条`
  + `（语言文件 ${DESC_FROM_LOCALE.length} / 源码 i18n ${DESC_FROM_SOURCE_I18N.length} / 补译 ${DESC_SUPPLEMENTED.length}）`);
console.log(`权限库存 ${permEntries.length} 项（${permFamilies.length} 分组、${builtinRoles.length} 内置角色）`
  + `，字典实有分组 ${dictPermFamilies.size} 个、说明 ${dictPermDescs.size} 条、角色 ${dictRoles.size} 个`);
if (missing.length > 0) {
  console.log(`\n缺失 ${missing.length} 项：`);
  for (const m of missing) console.log(`  - ${m}`);
  process.exit(1);
}
console.log('覆盖率 100%：库存里的键、分组、英文说明在字典中齐全。');
