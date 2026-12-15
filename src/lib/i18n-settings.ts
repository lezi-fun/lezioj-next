/**
 * 设置/配置项中文翻译（i18n）。
 *
 * 背景：原版 Hydro 的设置表单用 `partials/setting.html` 渲染，标签取
 * `setting.name`、说明取 `setting.desc`，再经 `_()` 查语言文件翻译。
 * 但 Schema 生成的设置项 `name` 就是 key 本身（如 `smtp.user`、
 * `server.port`、`file.type`、`hydrojudge.sandbox_host`），语言文件里
 * 没有这些 key 的翻译，于是原版直接显示英文 key；部分英文说明
 * （如 `Server Port`）语言文件里也没有。
 *
 * 翻译来源（分三档，优先级：语言文件原文 > 源码内 i18n > 按源码含义补译）：
 * 1. `hydrooj/locales/zh.yaml` 与 `ui-default/locales/zh.yaml` 里现成的
 *    翻译——逐字采用（共 65 条文案，见 README 的 i18n 小节）；
 * 2. 源码里 `.i18n({ en, zh })` 自带的中文（如 `file.type` 的
 *    “存储提供商类型”，`hydrooj/src/service/storage.ts`，共 5 条）；
 * 3. 其余按 Hydro 源码里该配置项的含义、注释、默认值和用法补译
 *    （如 `hydrojudge.sandbox_host`：`monitor.ts` 用它拼沙箱状态地址，
 *    默认 `http://localhost:5050`；`hydrojudge.rate`：`sandbox.ts` 用它
 *    换算 CPU 限时与上报时间）。
 *
 * 覆盖范围：`/manage/setting`（SYSTEM_SETTINGS，59 个可见项）、
 * `/home/settings/*`（preference/account/domain，22 项）、
 * `/domain/edit`（DOMAIN_SETTINGS，5 项）、`/manage/config`
 * （config.yaml 的 `file` / `hydrojudge` / `ui-default` 三个 scope，
 * 约 35 个键）。核对脚本见 `scripts/check-i18n-coverage.mjs`。
 *
 * 规则：页面上不显示裸 key。`tSetting` / `tConfigKey` 对字典里没有的
 * key 也绝不回退到 key 本身，而是依次用 Hydro 回的 `name` / `desc`
 * 的翻译，仍没有则显示“其他设置”（并在控制台告警，便于补字典）。
 */

export interface SettingText {
  /** 中文标签（必填，页面上只显示这个）。 */
  label: string;
  /** 中文说明（可选；Hydro 没给说明的配置项在这里手写一句）。 */
  desc?: string;
}

/**
 * 每个设置/配置键的中文标签。键是 dotted key（如 `server.port`、
 * `file.type`、`hydrojudge.sandbox_host`）。
 */
export const SETTING_TEXTS: Record<string, SettingText> = {
  // ---- 系统设置：SMTP（`model/setting.ts` SystemSetting Schema）----
  'smtp.user': { label: 'SMTP 用户名' },
  'smtp.pass': { label: 'SMTP 密码' },
  'smtp.host': { label: 'SMTP 服务器地址' },
  'smtp.port': { label: 'SMTP 服务器端口' },
  'smtp.from': { label: '发件人' },
  'smtp.secure': { label: 'SSL 加密', desc: 'SMTP 连接是否启用 SSL 加密' },
  'smtp.verify': { label: '注册需邮件验证' },
  // ---- 系统设置：server ----
  'server.allowInvite': { label: '允许邀请用户注册' },
  'server.showDefaultRole': { label: '在域用户管理中显示默认角色用户' },
  'server.center': { label: '服务器中心' },
  'server.name': { label: '服务器名称' },
  'server.url': { label: '服务器根地址' },
  'server.upload': { label: '单文件最大上传大小' },
  'server.cdn': { label: 'CDN 路径前缀' },
  'server.cdn_dynamic': { label: '动态 CDN' },
  'server.ws': { label: 'WebSocket 前缀' },
  'server.host': { label: '监听地址' },
  'server.port': { label: '服务器端口' },
  'server.xff': { label: '客户端 IP 请求头' },
  'server.xhost': { label: '主机名请求头' },
  'server.xproxy': { label: '使用反向代理' },
  'server.cors': { label: '跨域白名单' },
  'server.login': { label: '启用内置登录' },
  'server.checkUpdate': { label: '每日自动检查更新' },
  'server.ignoreUA': { label: '忽略的 UA', desc: '统计时忽略的爬虫 / 监控 UA 列表' },
  'server.language': { label: '默认显示语言' },
  'preference.codeLang': { label: '默认代码语言' },
  // ---- 系统设置：limit ----
  'limit.by_user': { label: '按用户限流', desc: '按用户而非按 IP 计限流次数' },
  'limit.problem_files_max': { label: '每题最大文件数' },
  'limit.problem_files_max_size': { label: '每题文件总大小上限' },
  'limit.user_files': { label: '每用户最大文件数' },
  'limit.user_files_size': { label: '每用户文件总大小上限' },
  'limit.contest_files': { label: '每场比赛/训练最大文件数' },
  'limit.contest_files_size': { label: '每场比赛/训练文件总大小上限' },
  'limit.team_members': { label: '每支队伍最大成员数' },
  'limit.submission': { label: '每分钟提交数量限制' },
  'limit.submission_user': { label: '每用户每分钟提交次数上限' },
  'limit.pretest': { label: '每分钟自测数量限制' },
  'limit.codelength': { label: '代码长度上限' },
  // ---- 系统设置：基础 ----
  'avatar.gravatar_url': { label: 'Gravatar地址前缀' },
  'default.priv': { label: '用户默认全站权限' },
  'discussion.nodes': { label: '讨论节点' },
  'problem.categories': { label: '题目标签' },
  'training.enrolled-users': { label: '显示训练已报名用户' },
  'record.statMode': { label: '记录统计模式' },
  'pagination.problem': { label: '每页展示的题目数量' },
  'pagination.contest': { label: '每页展示的比赛数量' },
  'pagination.discussion': { label: '每页展示的讨论数量' },
  'pagination.record': { label: '每页展示的评测记录数量' },
  'pagination.ranking': { label: '每页展示的用户数量' },
  'pagination.solution': { label: '每页展示的题解数量' },
  'pagination.training': { label: '每页展示的训练数量' },
  'pagination.reply': { label: '每页展示的回复数量' },
  'hydrooj.homepage': { label: '首页配置' },
  'hydrooj.langs': { label: '语言配置' },
  // ---- 系统设置：会话 / 存储（多为隐藏项，字典里照样覆盖）----
  'session.keys': { label: '会话密钥' },
  'session.domain': { label: '会话 Cookie 域名' },
  'session.saved_expire_seconds': { label: '保存的会话的过期秒数' },
  'session.unsaved_expire_seconds': { label: '未保存的会话的过期秒数' },
  'db.ver': { label: '数据库版本' },
  installid: { label: '安装 ID' },
  // ---- 系统设置：ui-default ----
  'ui-default.footer_extra_html': { label: '页脚附加 HTML', desc: '追加到全站页脚的 HTML 代码' },
  'ui-default.nav_logo_dark': { label: '深色导航 Logo', desc: '深色主题下导航栏 Logo 图片地址' },
  'ui-default.domainNavigation': { label: '显示域导航' },
  'ui-default.about': { label: '关于页面', desc: '关于页内容（Markdown）' },
  'ui-default.enableScratchpad': { label: '启用草稿模式' },
  // ---- 个人设置：偏好 ----
  viewLang: { label: '用户界面语言' },
  timeZone: { label: '时区' },
  codeLang: { label: '默认代码语言' },
  codeTemplate: { label: '默认代码模板' },
  rounded: { label: '圆角' },
  skipAnimate: { label: '跳过动画' },
  showTimeAgo: { label: '显示相对时间' },
  fontFamily: { label: '界面字体' },
  codeFontFamily: { label: '代码字体' },
  theme: { label: '主题' },
  preferredEditorType: { label: '首选编辑器类型' },
  showInvisibleChar: { label: '显示不可见字符' },
  formatCode: { label: '自动格式化代码' },
  // ---- 个人设置：资料 ----
  avatar: { label: '头像' },
  qq: { label: 'QQ号' },
  gender: { label: '性别' },
  bio: { label: '个人简介' },
  school: { label: '学校' },
  studentId: { label: '学号' },
  phone: { label: '手机号' },
  backgroundImage: { label: '背景图片' },
  // ---- 域内资料 / 域设置 ----
  displayName: { label: '显示名' },
  name: { label: '名称' },
  share: { label: '允许引用该域题目的域（* 表示所有域均允许）' },
  bulletin: { label: '公告' },
  langs: { label: '域内允许使用的提交语言' },
  // ---- 原始配置：file（`service/storage.ts` FileSetting）----
  file: { label: '文件存储设置' },
  'file.type': { label: '存储提供商类型' },
  'file.path': { label: '存储路径' },
  'file.secret': { label: '下载文件签名密钥', desc: '下载文件链接的签名密钥' },
  'file.endPoint': { label: 'S3 端点', desc: 'S3 兼容存储的服务地址' },
  'file.accessKey': { label: 'S3 访问密钥 ID' },
  'file.secretKey': { label: 'S3 密钥', desc: 'S3 访问密钥（密钥项，留空不改）' },
  'file.bucket': { label: 'S3 存储桶' },
  'file.region': { label: 'S3 区域' },
  'file.pathStyle': { label: '路径风格访问', desc: '是否用路径风格（而非子域名风格）访问 S3 存储桶' },
  'file.endPointForUser': { label: '用户侧文件端点', desc: '用户访问文件的代理端点' },
  'file.endPointForJudge': { label: '评测侧文件端点', desc: '评测机访问文件的代理端点' },
  // ---- 原始配置：hydrojudge（`@hydrooj/hydrojudge` JudgeSettings）----
  hydrojudge: { label: '评测机' },
  'hydrojudge.cache_dir': { label: '测试数据缓存目录' },
  'hydrojudge.tmp_dir': { label: '临时目录', desc: '评测过程的临时文件目录' },
  'hydrojudge.stdio_size': { label: '标准输入输出大小上限', desc: '评测输入输出数据的大小上限（如 32m）' },
  'hydrojudge.memoryMax': { label: '内存上限', desc: '评测内存上限（如 512m）' },
  'hydrojudge.strict_memory': { label: '使用地址空间内存限制' },
  'hydrojudge.sandbox_host': { label: '沙箱地址', desc: '评测沙箱（go-judge）的 HTTP 地址，站内用它查沙箱状态' },
  'hydrojudge.testcases_max': { label: '测试点数量上限' },
  'hydrojudge.total_time_limit': { label: '总时间限制', desc: '单次评测的总时间上限（秒）' },
  'hydrojudge.processLimit': { label: '进程数上限' },
  'hydrojudge.parallelism': { label: '并行度' },
  'hydrojudge.concurrency': { label: '并发数' },
  'hydrojudge.singleTaskParallelism': { label: '单任务并行度' },
  'hydrojudge.rerun': { label: '超时重测次数', desc: '超时测试点重测次数（每题上限）' },
  'hydrojudge.rate': { label: '沙箱计时系数', desc: '沙箱 CPU 计时换算系数：上报时间会除以该系数，默认 1' },
  'hydrojudge.env': { label: '评测环境变量', desc: '评测进程的环境变量配置' },
  'hydrojudge.host': { label: '上游 OJ 地址', desc: '评测机连接的上游 OJ 地址' },
  'hydrojudge.hosts': { label: '上游 OJ 列表', desc: '评测机连接的上游 OJ（键为名称，值为连接配置）' },
  'hydrojudge.secret': { label: '评测令牌密钥' },
  'hydrojudge.disable': { label: '禁用内置评测机' },
  'hydrojudge.tracing': { label: '链路追踪' },
  'hydrojudge.tracing.endpoint': { label: 'Tempo 链路追踪端点' },
  'hydrojudge.tracing.samplePercentage': { label: '采样比例' },
  'hydrojudge.pipe_proxy': { label: '启用管道代理' },
  'hydrojudge.detail': { label: '显示作答详情' },
  'hydrojudge.performance': { label: '性能模式' },
  // ---- 原始配置：ui-default ----
  'ui-default': { label: '界面默认配置' },
  'ui-default.serviceWorker': { label: 'Service Worker 优化设置' },
  'ui-default.serviceWorker.preload': { label: 'Service Worker 预加载', desc: 'Service Worker 预加载的地址' },
  'ui-default.serviceWorker.assets': { label: 'Service Worker 资源', desc: 'Service Worker 缓存的静态资源列表' },
  'ui-default.serviceWorker.domains': { label: 'Service Worker 域名', desc: 'Service Worker 生效的域名列表' },
};

/**
 * 设置分组标题。原版模板用 `{{ _(family) }}` 翻译；其中
 * `setting_limits` / `setting_highlight` / `setting_markdown`
 * 在两份 `zh.yaml` 里都没有，是按分组含义补译的。
 */
export const FAMILY_TEXTS: Record<string, string> = {
  setting_basic: '基础设置',
  setting_customize: '个性化',
  setting_display: '显示偏好',
  setting_domain: '域设置',
  setting_file: '存储桶设置',
  setting_highlight: '代码高亮',
  setting_info: '个人信息',
  setting_info_domain: '个人信息',
  setting_limits: '限制设置',
  setting_markdown: 'Markdown 编辑器',
  setting_privacy: '隐私',
  setting_server: '服务器设置',
  setting_session: 'Session 设置',
  setting_smtp: 'SMTP 设置',
  setting_usage: '使用偏好',
};

/**
 * Hydro 回的英文说明（`desc` / `name`）→ 中文。原版 `_()` 查语言文件
 * 的就是这些字符串；有翻译的逐字采用语言文件原文，没有的按源码含义补译。
 * 只用于“说明”文字；标签一律以 `SETTING_TEXTS` 为准。
 */
export const DESC_TEXTS: Record<string, string> = {
  // ---- 语言文件原文（逐字采用）----
  'SMTP Username': 'SMTP 用户名',
  'SMTP Password': 'SMTP 密码',
  'SMTP Server Host': 'SMTP 服务器地址',
  'SMTP Server Port': 'SMTP 服务器端口',
  'Mail From': '发件人',
  'Verify register email': '注册需邮件验证',
  'CDN Prefix': 'CDN 路径前缀',
  'Allow builtin-login': '启用内置登录',
  'Daily update check': '每日自动检查更新',
  'Default display language': '默认显示语言',
  'Default Code Language': '默认代码语言',
  'Max files per problem': '单题最大文件数量',
  'Max files size per problem': '单题最大总文件大小',
  'Max files for user': '单用户最大文件数量',
  'Max total file size for user': '单用户最大总文件大小',
  'Max members per contest team': '每个参赛队伍最大成员数',
  'Max submission count per minute': '每分钟提交数量限制',
  'Max pretest count per minute': '每分钟自测数量限制',
  'Gravatar URL Prefix': 'Gravatar地址前缀',
  'Default Privilege': '用户默认全站权限',
  'Discussion Nodes': '讨论节点',
  'Problem Categories': '题目标签',
  'Problems per page': '每页展示的题目数量',
  'Contests per page': '每页展示的比赛数量',
  'Discussions per page': '每页展示的讨论数量',
  'Records per page': '每页展示的评测记录数量',
  'Solutions per page': '每页展示的题解数量',
  'Trainings per page': '每页展示的训练数量',
  'Replies per page': '每页展示的回复数量',
  'Saved session expire seconds': '保存的会话的过期秒数',
  'Unsaved session expire seconds': '未保存的会话的过期秒数',
  'UI Language': '用户界面语言',
  Timezone: '时区',
  'If left blank, the built-in template of the corresponding language will be used.':
    '若留空，则将使用对应语言的内置代码模板。',
  Theme: '主题',
  Light: '亮色',
  Dark: '暗色',
  'Split View': '分屏预览',
  Avatar: '头像',
  'Allow using gravatar:email qq:id github:name url:link format.':
    '允许使用 gravatar:email，qq:id，github:name，url:link 格式。',
  Gender: '性别',
  Bio: '个人简介',
  School: '学校',
  'Student ID': '学号',
  Phone: '手机号',
  'Profile Background Image': '背景图片',
  'Choose the background image in your profile page.': '选择您资料页面的背景图片。',
  'Display Name': '显示名',
  name: '名称',
  'Will be used as the domain icon.': '将被用作系统图标。',
  'Share problem with domain (* for any)': '允许引用该域题目的域（* 表示所有域均允许）',
  Bulletin: '公告',
  'Allowed langs': '域内允许使用的提交语言',
  // ---- 源码内 `.i18n({ zh })` 自带的中文（逐字采用）----
  'Storage Provider Type': '存储提供商类型',
  'Local Directory': '本地目录',
  'Storage path': '存储路径',
  'File Storage Setting': '文件存储设置',
  'Download file sign secret': '下载文件签名密钥',
  // ---- 按源码含义补译 ----
  SSL: 'SSL 加密',
  'Allow invite users': '允许邀请用户注册',
  'Show default role users in domain user management': '在域用户管理中显示默认角色用户',
  'Server Center': '服务器中心',
  'Server Name': '服务器名称',
  'Server BaseURL': '服务器根地址',
  'Max upload file size': '单文件最大上传大小',
  'Dynamic CDN': '动态 CDN',
  'WebSocket Prefix': 'WebSocket 前缀',
  'Listen host': '监听地址',
  'Server Port': '服务器端口',
  'IP Header': '客户端 IP 请求头',
  'Hostname Header': '主机名请求头',
  'Use reverse_proxy': '使用反向代理',
  'CORS domains': '跨域白名单',
  ignoredUA: '忽略的 UA',
  'Use per-user limits instead of per ip limits': '按用户而非按 IP 计限流次数',
  'Max files for contest or training': '每场比赛/训练最大文件数',
  'Max total file size for contest or training': '每场比赛/训练文件总大小上限',
  'Max submission count per user per minute': '每用户每分钟提交次数上限',
  'Max code length': '代码长度上限',
  'Show enrolled users for training': '显示训练已报名用户',
  'Record stat mode': '记录统计模式',
  'Users per page': '每页展示的用户数量',
  'Homepage config': '首页配置',
  'Language config': '语言配置',
  'Database version': '数据库版本',
  'Installation ID': '安装 ID',
  'Show Domain Navigation': '显示域导航',
  'Enable Scratchpad Mode': '启用草稿模式',
  'Rounded Corners': '圆角',
  'Skip Animation': '跳过动画',
  'Enable Time Ago': '显示相对时间',
  'Font Family': '界面字体',
  'Code Font Family': '代码字体',
  'Preferred Editor Type': '首选编辑器类型',
  'Monaco Editor': 'Monaco 编辑器',
  'Show Invisible Characters': '显示不可见字符',
  'Auto Format Code': '自动格式化代码',
  QQ: 'QQ号',
  avatar: '头像',
  'Testdata cache directory': '测试数据缓存目录',
  'Use address space memory limit': '使用地址空间内存限制',
  'Re-Run testcase if time-limit-exceeded (max per submission)': '超时测试点重测次数（每题上限）',
  'Judge Token Secret': '评测令牌密钥',
  'Disable builtin judge': '禁用内置评测机',
  'Tempo endpoint': 'Tempo 链路追踪端点',
  'Sample percentage': '采样比例',
  'Enable pipe proxy': '启用管道代理',
  'Show diff detail': '显示作答详情',
  'Performance mode': '性能模式',
  'Service worker optimization settings': 'Service Worker 优化设置',
};

/**
 * 下拉选项值翻译（按设置键区分；语言名、字体名、时区名等专有名词
 * 不在表里，原样显示——那不是 key，是值本身）。
 */
export const OPTION_TEXTS: Record<string, Record<string, string>> = {
  theme: { light: '亮色', dark: '暗色' },
  preferredEditorType: { sv: '分屏预览', monaco: 'Monaco 编辑器' },
  gender: { '0': '男生 ♂', '1': '女生 ♀', '2': '其他' },
  'file.type': { file: '本地目录', s3: 'S3' },
  'hydrojudge.detail': { full: '完整', case: '按测试点', none: '不显示' },
};

/** 分组标题翻译；未知分组显示“未分组”（ui-default 那组在原版里 family 为空）。 */
export function tFamily(family: string | undefined | null): string {
  if (!family) return '未分组';
  return FAMILY_TEXTS[family] ?? '未分组';
}

/**
 * 设置项翻译。`hydroName` / `hydroDesc` 是 Hydro 回的原值
 * （Schema 生成的项 `name` 就是 key，`desc` 是英文说明）。
 * 绝不回退到 key 本身：字典里没有时，依次用 `name` / `desc` 的翻译，
 * 仍没有则显示“其他设置”并在控制台告警（便于补字典）。
 */
export function tSetting(
  key: string,
  hydroName?: string,
  hydroDesc?: string,
): SettingText {
  const entry = SETTING_TEXTS[key];
  const label =
    entry?.label ??
    (hydroName ? DESC_TEXTS[hydroName] : undefined) ??
    (hydroDesc ? DESC_TEXTS[hydroDesc] : undefined) ??
    '其他设置';
  if (!entry && typeof console !== 'undefined') {
    console.warn(`[i18n] 设置项 ${key} 没有中文翻译，已用兜底显示，请补 src/lib/i18n-settings.ts`);
  }
  const desc =
    entry?.desc ?? (hydroDesc ? DESC_TEXTS[hydroDesc] : undefined) ?? undefined;
  // 说明与标签相同时只显示标签，不重复。
  return { label, desc: desc && desc !== label ? desc : undefined };
}

/** 原始配置键翻译（`/manage/config` 词汇表用；`schemaDesc` 是 schema 里的英文说明）。 */
export function tConfigKey(dottedKey: string, schemaDesc?: string): SettingText {
  return tSetting(dottedKey, undefined, schemaDesc);
}

/** 下拉选项翻译：先按设置键查表，再按显示文本查说明表，否则原样显示（专有名词）。 */
export function tOption(settingKey: string, value: string, displayLabel: string): string {
  return (
    OPTION_TEXTS[settingKey]?.[value] ??
    OPTION_TEXTS[settingKey]?.[displayLabel] ??
    DESC_TEXTS[displayLabel] ??
    displayLabel
  );
}
