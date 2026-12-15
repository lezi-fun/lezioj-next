/**
 * 域权限矩阵中文翻译（i18n）。
 *
 * 背景：原版 Hydro 的权限矩阵（`domain_permission.html`）用 `_()` 查语言文件
 * 翻译分组名与权限说明；但 `PERMS_BY_FAMILY` 经 JSON 模式透传时只给英文
 * `desc` 与 `perm_general` 这样的 family key，页面上直接显示就是裸 key / 英文。
 * 本模块按第四批 i18n 的做法（`src/lib/i18n-settings.ts`）做同一件事：
 * 字典 + `t*` 函数，页面上只显示中文，不显示裸 key。
 *
 * 翻译来源（分两档，优先级：语言文件原文 > 按源码含义补译）：
 * 1. `hydrooj/locales/zh.yaml` 里现成的翻译——逐字采用（分组 9 个、权限说明 63 条）；
 * 2. 语言文件里没有的 1 条按含义补译：`React to discussion`（PERM_ADD_REACTION，
 *    讨论区的表情回应功能）→“对讨论发表情回应”。
 *
 * 覆盖范围：`/domain/permission` 权限矩阵（9 分组 × 64 权限）、`/domain/role`
 * 角色管理（内置角色 root/default/guest）、`/domain/user` 成员管理（角色分组标题
 * 与设角色下拉）。核对脚本见 `scripts/check-i18n-coverage.mjs` 的权限一节。
 *
 * 规则：页面上不显示裸 key。`tPermFamily` 对字典里没有的分组显示“其他”
 * （并 console.warn，便于补字典）；`tPermDesc` 对字典里没有的说明原文显示
 * Hydro 回的英文说明本身（是一句可读的英文，不是 key），并 console.warn；
 * `tRoleName` 只翻三个内置角色，管理员自建的角色名是管理员自己起的名字，
 * 原样显示。`bit N` 与权限位掩码是提交协议的数值、不是 key，原样保留。
 */

/** 权限分组中文名：key 是 Hydro `PERMS_BY_FAMILY` 的 family key。 */
export const PERM_FAMILY_TEXTS: Record<string, string> = {
  "perm_general": "一般",
  "perm_problem": "题库",
  "perm_record": "记录",
  "perm_problem_solution": "题解",
  "perm_discussion": "讨论",
  "perm_contest": "比赛",
  "perm_homework": "作业",
  "perm_training": "训练",
  "perm_ranking": "排名",
};

/** 权限说明中文名：key 是 Hydro `PERMS` 的英文 desc 原文（`model/builtin.ts`）。 */
export const PERM_DESC_TEXTS: Record<string, string> = {
  "View this domain": "查看此域",  // PERM_VIEW
  "View domain user private info": "显示域中用户的私有信息",  // PERM_VIEW_USER_PRIVATE_INFO
  "Edit domain settings": "编辑域设置",  // PERM_EDIT_DOMAIN
  "Show MOD badge": "展示 MOD 徽章",  // PERM_MOD_BADGE
  "Create problems": "创建题目",  // PERM_CREATE_PROBLEM
  "Edit problems": "修改题目",  // PERM_EDIT_PROBLEM
  "Edit own problems": "修改自己的题目",  // PERM_EDIT_PROBLEM_SELF
  "View problems": "查看题目",  // PERM_VIEW_PROBLEM
  "View hidden problems": "查看隐藏的题目",  // PERM_VIEW_PROBLEM_HIDDEN
  "Submit problem": "递交题目",  // PERM_SUBMIT_PROBLEM
  "Read data of problem": "读取题目数据",  // PERM_READ_PROBLEM_DATA
  "Read all record codes": "读取所有记录的代码",  // PERM_READ_RECORD_CODE
  "Read record codes after accept": "题目通过后读取记录的代码",  // PERM_READ_RECORD_CODE_ACCEPT
  "Rejudge problems": "重测题目",  // PERM_REJUDGE_PROBLEM
  "Rejudge records": "重测记录",  // PERM_REJUDGE
  "View problem solutions": "查看题解",  // PERM_VIEW_PROBLEM_SOLUTION
  "View problem solutions after accept": "题目通过后查看题解",  // PERM_VIEW_PROBLEM_SOLUTION_ACCEPT
  "Create problem solutions": "创建题解",  // PERM_CREATE_PROBLEM_SOLUTION
  "Vote problem solutions": "为题解投票",  // PERM_VOTE_PROBLEM_SOLUTION
  "Edit problem solutions": "修改题解",  // PERM_EDIT_PROBLEM_SOLUTION
  "Edit own problem solutions": "修改自己的题解",  // PERM_EDIT_PROBLEM_SOLUTION_SELF
  "Delete problem solutions": "删除题解",  // PERM_DELETE_PROBLEM_SOLUTION
  "Delete own problem solutions": "删除自己的题解",  // PERM_DELETE_PROBLEM_SOLUTION_SELF
  "Reply problem solutions": "回复题解",  // PERM_REPLY_PROBLEM_SOLUTION
  "Edit own problem solution replies": "修改题解中自己的回复",  // PERM_EDIT_PROBLEM_SOLUTION_REPLY_SELF
  "Delete problem solution replies": "删除题解的回复",  // PERM_DELETE_PROBLEM_SOLUTION_REPLY
  "Delete own problem solution replies": "删除题解中自己的回复",  // PERM_DELETE_PROBLEM_SOLUTION_REPLY_SELF
  "View discussions": "查看讨论",  // PERM_VIEW_DISCUSSION
  "Create discussions": "创建讨论",  // PERM_CREATE_DISCUSSION
  "Highlight discussions": "高亮讨论",  // PERM_HIGHLIGHT_DISCUSSION
  "Pin discussions": "置顶讨论",  // PERM_PIN_DISCUSSION
  "Edit discussions": "修改讨论",  // PERM_EDIT_DISCUSSION
  "Edit own discussions": "修改自己的讨论",  // PERM_EDIT_DISCUSSION_SELF
  "Lock discussions": "锁定讨论",  // PERM_LOCK_DISCUSSION
  "Delete discussions": "删除讨论",  // PERM_DELETE_DISCUSSION
  "Delete own discussions": "删除自己的讨论",  // PERM_DELETE_DISCUSSION_SELF
  "Reply discussions": "回复讨论",  // PERM_REPLY_DISCUSSION
  "React to discussion": "对讨论发表情回应",  // PERM_ADD_REACTION
  "Edit own discussion replies": "修改讨论中自己的回复",  // PERM_EDIT_DISCUSSION_REPLY_SELF
  "Delete discussion replies": "删除讨论回复",  // PERM_DELETE_DISCUSSION_REPLY
  "Delete own discussion replies": "删除讨论中自己的回复",  // PERM_DELETE_DISCUSSION_REPLY_SELF
  "Delete discussion replies of own discussion": "删除自己讨论中的回复",  // PERM_DELETE_DISCUSSION_REPLY_SELF_DISCUSSION
  "View contests": "查看比赛",  // PERM_VIEW_CONTEST
  "View contest scoreboard": "查看比赛成绩表",  // PERM_VIEW_CONTEST_SCOREBOARD
  "View hidden contest submission status and scoreboard": "查看隐藏的比赛递交状态和成绩表",  // PERM_VIEW_CONTEST_HIDDEN_SCOREBOARD
  "Create contests": "创建比赛",  // PERM_CREATE_CONTEST
  "Attend contests": "参加比赛",  // PERM_ATTEND_CONTEST
  "Edit any contests": "修改任意的比赛",  // PERM_EDIT_CONTEST
  "Edit own contests": "修改自己的比赛",  // PERM_EDIT_CONTEST_SELF
  "View all contests": "查看所有比赛",  // PERM_VIEW_HIDDEN_CONTEST
  "View homework": "查看作业",  // PERM_VIEW_HOMEWORK
  "View homework scoreboard": "查看作业成绩表",  // PERM_VIEW_HOMEWORK_SCOREBOARD
  "View hidden homework submission status and scoreboard": "查看隐藏的作业递交状态和成绩表",  // PERM_VIEW_HOMEWORK_HIDDEN_SCOREBOARD
  "Create homework": "创建作业",  // PERM_CREATE_HOMEWORK
  "Claim homework": "认领作业",  // PERM_ATTEND_HOMEWORK
  "Edit any homework": "修改任意的作业",  // PERM_EDIT_HOMEWORK
  "Edit own homework": "修改自己的作业",  // PERM_EDIT_HOMEWORK_SELF
  "View all homework": "查看所有作业",  // PERM_VIEW_HIDDEN_HOMEWORK
  "View training plans": "查看训练计划",  // PERM_VIEW_TRAINING
  "Create training plans": "创建训练计划",  // PERM_CREATE_TRAINING
  "Edit training plans": "修改训练计划",  // PERM_EDIT_TRAINING
  "Pin training plans": "置顶训练计划",  // PERM_PIN_TRAINING
  "Edit own training plans": "修改自己的训练计划",  // PERM_EDIT_TRAINING_SELF
  "View ranking": "查看排名",  // PERM_VIEW_RANKING
};

/** 内置角色中文名：`model/builtin.ts` 的 BUILTIN_ROLES（guest/default/root）。 */
export const ROLE_TEXTS: Record<string, string> = {
  root: '超级管理员',
  default: '注册用户',
  guest: '游客',
};

/** 权限分组 key → 中文名；未知分组显示“其他”并告警（开发时补字典）。 */
export function tPermFamily(family: string): string {
  const label = PERM_FAMILY_TEXTS[family];
  if (label) return label;
  if (typeof console !== 'undefined') console.warn(`[i18n-perms] 未翻译的权限分组: ${family}`);
  return '其他';
}

/** 权限英文说明 → 中文名；字典里没有时显示英文原文（可读句子，不是 key）并告警。 */
export function tPermDesc(desc: string | undefined): string {
  if (!desc) return '其他权限';
  const label = PERM_DESC_TEXTS[desc];
  if (label) return label;
  if (typeof console !== 'undefined') console.warn(`[i18n-perms] 未翻译的权限说明: ${desc}`);
  return desc;
}

/** 角色 id → 中文名；只翻三个内置角色，自建角色名原样显示。 */
export function tRoleName(roleId: string): string {
  return ROLE_TEXTS[roleId] ?? roleId;
}
