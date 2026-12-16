# LeziOJ Next

乐子 OJ 的 Next.js 前端，1:1 重写 Hydro 5.1.0 原版界面，后端
Hydro + MongoDB + hydrojudge 不动。

当前状态（2026-12-15）：已部署在测试域
[ojdev.lezi.chat](https://ojdev.lezi.chat)，生产站
[oj.lezi.chat](https://oj.lezi.chat) 仍走原版界面。六批页面已落地
（题目配置/文件/新建/导入、文件上传、WS 实时推送转译等，见下）；
还剩 POST 实交验证与 WebAuthn/OAuth（见“还剩什么”）。

下面各批的记录是开发过程日志，日期为当时状态。

## 第五批页面（2026-11-30 已完成，讨论区 + 收尾）

- **权限模型（按 hydrooj 5.1.0 源码核对）**：`VIEW_DISCUSSION` bit 27、
  `CREATE_DISCUSSION` 28、`HIGHLIGHT_DISCUSSION` 29、`EDIT_DISCUSSION`
  30、`EDIT_DISCUSSION_SELF` 31、`DELETE_DISCUSSION` 32、
  `DELETE_DISCUSSION_SELF` 33、`REPLY_DISCUSSION` 34、
  `EDIT_DISCUSSION_REPLY_SELF` 36、`DELETE_DISCUSSION_REPLY` 38、
  `DELETE_DISCUSSION_REPLY_SELF` 39、
  `DELETE_DISCUSSION_REPLY_SELF_DISCUSSION` 40、`PIN_DISCUSSION` 61、
  `ADD_REACTION` 62、`LOCK_DISCUSSION` 64；`EDIT_CONTEST` 50、
  `EDIT_HOMEWORK` 57/58、`EDIT_TRAINING` 48/49；`PRIV_USER_PROFILE` = 4。
  游客（Guest，`PERM_BASIC`）有 VIEW_DISCUSSION，可看列表/详情，不可发帖。
- **`/discussion` 讨论列表**：置顶/高亮标记、回复数、浏览数、所属节点
  （`vndict` 的节点标题）、节点侧栏（原版同款：按 `content` 分组，链
  接文本是节点 `docId`，不是标题）；分页；`q` 只做本页标题子串筛选
  （Hydro 列表没有服务端搜索参数，页面已注明）；`all`（含隐藏帖）仅
  `PERM_MOD_BADGE`（bit 2）可见。
- **`/discussion/node/:type/:name` 节点列表**：题目/比赛/节点/训练四
  类节点；新建入口仅登录且有 `CREATE_DISCUSSION` 时显示。
- **`/discussion/:did` 讨论详情**：节点标签、Markdown 正文、编辑/
  收藏/锁定按钮、reaction（常用 emoji + 自定义）、楼层 + 楼中楼（按
  原版 `comments_discussion.html` 的权限矩阵逐条判断编辑/删除显隐；
  锁定时只读）；回帖表单（未登录给登录链接、无权限给说明）。楼层时间
  取 ObjectId 前 8 位时间戳（`oidTime`，与原版 `datetimeSpan` 同款）。
- **`/discussion/node/:type/:name/create`、`/discussion/:did/edit`
  新建/编辑**：新建无 operation（`POST /discuss/:type/:name/create`），
  编辑 `operation=update`；高亮/置顶复选框按权限显隐；删除走
  `DangerousAction`（只确认弹窗 + 权限校验，不实交）。
- **写操作接线（只接线未实交）**：回帖/楼中楼回帖/编辑/删除楼层/
  楼中楼、收藏、锁定、reaction——`operation` 分发见 `hydro.ts`。
  两个源码核对出的坑已写进注释：① 收藏只发 `operation=star` +
  `{star: boolean}`，模板写的 `unstar` 在 Hydro 里不存在
  （`postUnstar` 缺失，ui-default 的 star 组件同款改写）；② reaction
  的参数错位：`postReaction` 声明 `nodeType, id, emoji, reverse`，实参
  是 `(domainId, type, did, id, reverse)`，所以 body 的 `id` 是目标
  `_id`、body 的 `emoji` 落在 handler 的 `id` 位置——按此发
  `{operation: 'reaction', nodeType: 'did'|'drid', id: <目标 _id>,
  emoji, reverse}`。
- **比赛管理页**：`/contest/:id/manage`（公开/私有附件下载 + 删除、
  每题满分 `operation=set_score`、代码导出 best/all 链接）、
  `/contest/:id/user`（选手表 + 直接拉人 `add_user`、计入排名切换
  `rank`、恢复 `resume`、移除 `remove_user`）、`/contest/:id/balloon`
  （气球颜色 YAML 配置 `set_color`、待送出筛选、标记已送出 `done`）、
  `/contest/:id/clarification`（澄清列表 + 裁判回复 `did`、广播澄清
  `subject` 0 综合/-1 技术/题号）、`/contest/:id/print`（提交打印
  任务、任务列表服务端首屏取 `get_print_task`、分配 `allocate_print_task`、
  改状态 `update_print_task`；`allowPrint` 且已参赛/题主/有权限才进，
  参赛状态 Hydro 在 POST 时校验）。比赛详情页已接管理入口链接（题主
  或 `EDIT_CONTEST` 可见；`allowPrint` 时打印入口对已参赛者也可见）。
- **作业/训练文件页**：`/homework/:id/files`、`/training/:id/files`
  （文件列表 + 下载 + `operation=delete_files` 删除；权限按原版
  handler：题主或 `EDIT_HOMEWORK`/`EDIT_TRAINING`，本人为
  `_SELF` 位）。作业/训练详情页已接文件入口。
- **作业日历视图**：`/homework?view=calendar&month=YYYY-MM`，周日
  起始月网格，按 `calendar` 的 `endAt` 排布本页作业（延期/已结束取硬
  截止，否则取 `penaltySince`，与原版 `UiContext.docs = calendar` 同
  口径）；`calendar` 只含当前分页的作业，跨页须翻页（页面已注明）。
  作业详情的讨论标题链到 `/discussion/<did>`，新建讨论指到作业节点
  `/discussion/node/contest/<tid>`。
- **榜单导出下载内容本地验证**：`/contest/:tid/scoreboard/csv|html|ghost`
  经 BFF 透传，CSV 带 BOM（`Rank,User,Score`）、HTML 为榜单表格、
  Ghost 为 `@contest/@contlen/@problems/@teams/@submissions` 文本行，
  均 `application/octet-stream` + `Content-Disposition: attachment`。
- **写操作接线验证**：本地回显服务器（127.0.0.1:8888，见下）实测——
  27 个 BFF POST（新建/回帖/楼中楼/编辑/删除/收藏/锁定/reaction/
  改满分/删附件/选手四操作/气球颜色+送出/澄清回复+广播/打印任务
  三操作+提交打印/作业+训练删文件）上游收到的请求均无 `referer`、
  `Accept: application/json`、`X-Hydro-Inject`、sid Cookie 与 body
  （`operation` + 参数）原样透传，回 `{url}`；打印任务三个 operation
  回真实形状（`{tasks, udict}` / `{task, udoc}` / `{success: true}`）。
  dev 下 25 个新/改页游客/普通用户/root 三态逐个 curl 核对通过（列表、
  节点、详情、创建、编辑、管理五页、文件两页、日历两月、详情管理入口）。
  公网低频只读 GET 核对：当时站内讨论区为空（`没有讨论…`），页面须能
  正确渲染空列表——**本批讨论区未经真实有数据的讨论验证**，只有本地
  夹具验证（生产实交验证留待测试域）。
- **回显服务器重建**：沙盒 2026-11-30 13:17 UTC 重建清空了 `/tmp`
  （原 echo4/echo5 无备份丢失），本批按页面实际调用重建了最小版
  `echo5.cjs`，改存 workspace `~/workspace/oj-nextjs-rewrite/echo5.cjs`
  （持久化，不再放 `/tmp`）；会话权限按 `@hydrooj/common` 实测值：
  普通用户 `priv 16842756` + `DEFAULT_PERM 1370624076369558733505`
  （注意 echo4 用的 `37483536664552833153` 只是 `PERM_BASIC`，权限不足，
  当时讨论发帖/回帖按钮会被隐藏）。
- **本批修的两个真 bug**：① `oidTime` 原定义在 `'use client'` 的
  讨论详情组件里，服务端页 import 后调用会 500——已移到 `src/lib/hydro.ts`
  共享；② 作业列表页 `new Date()` 在 Cache Components 预渲染时报错——
  已在取时间前 `await connection()` 明确按请求时动态渲染。另修一个
  跨批问题：③ `bffFetch` 原先不显式发 `Accept`，浏览器 fetch 默认
  `*/*` 经 BFF 原样转发到 Hydro，而 Hydro 只看 Accept 头是否含
  `application/json` 才回 JSON（`framework/base.ts:25`，Phase 1 已
  核实）——生产环境下全部客户端表单 POST 会拿到 HTML。已让 `bffFetch`
  默认发 `Accept: application/json`（调用方显式传 Accept 时仍尊重调用方，
  与官方前端 `request.ajax` 一致）；服务端 `hydroFetch` 本来就显式发。
- **不在本批**：POST 实交验证（须 OJ 机测试域 + 测试账号）、
  WebAuthn/OAuth 全流程（见“还剩什么”）。

## 第六批页面（2026-11-30 已完成，题目配置/文件/新建/导入 + 文件上传 + WS 转译）

- **权限模型（按 hydrooj 5.1.0 源码核对）**：`PERM_CREATE_PROBLEM` bit 4、
  `PERM_EDIT_PROBLEM` 5、`PERM_EDIT_PROBLEM_SELF` 6、`PERM_VIEW_PROBLEM` 7、
  `PERM_VIEW_PROBLEM_HIDDEN` 8、`PERM_READ_PROBLEM_DATA` 10；`PRIV_EDIT_SYSTEM` = 1。
  无权限时按原版权限说明页展示（`PermissionDenied`），不伪造数据。
- **`/p/:pid/config` 题目配置**：`GET /p/:pid/config` 回 `config`（`config.yaml`
  文本）+ `testdata`；常用字段（time/memory/type/subType/checker_type/checker/
  langs/score/detail）改动回写 YAML，下方展示子任务摘要；保存 = 把 YAML 当作
  `config.yaml` 用 `operation=upload_file` 上传到 `./files`（`type=testdata`，
  原版 `problem_config` 同款）；校验错误先弹确认框再保存。校验规则取自
  ui-default `monaco/schema/problemconfig.ts`（time/memory 正则、checker_type
  枚举、testlib checker 名 21 个），见 `src/lib/problem-config.ts`（纯函数，
  可单测）。引用题目（`pdoc.reference` 非空）只读。配置页无 POST 路由。
- **`/p/:pid/files` 题目文件**：`GET /p/:pid/files` 回 `testdata` /
  `additional_file` / `reference`；列表/上传/下载/重命名/删除/生成测试数据
  （`get_links` / `upload_file` / `rename_files` / `delete_files` /
  `generate_testdata`，operation 分发见 `hydro.ts`）。下载全部走 `get_links`
  逐个打开签名地址（原版打包成 zip 下载，本实现等价性见页面注释）。
  `.zip` 传到 testdata 时服务端自动解包（Hydro 原版行为）。
- **`/problem/create` 新建题目**：`title` 必填，`pid` 留空分配 `P<docId>`；
  成功回 `{pid, url: '/p/:pid/files'}`；5 秒内同一用户限 2 次（Hydro 限流）。
- **`/problem/import/hydro` 导入题目**：multipart（`file` 导出包 +
  `keepUser` + `preferredPrefix` 字母 + `hidden`）；Hydro 最多等 5 秒，
  未完成回 `{url: '/p?showImport=1'}`、完成回 `{url: '/p'}`，导入后台继续，
  失败时给操作者发站内信。`keepUser` 另须 `PRIV_EDIT_SYSTEM`。
- **文件上传（multipart 透传）**：BFF 不改——Route Handler 用
  `request.arrayBuffer()` 原样转发请求体与 `Content-Type`（含 boundary）；
  客户端用 XHR（`src/lib/upload.ts`），**不手动设 Content-Type**，只设
  `Accept: application/json`；进度回显 `[i/n] 文件名` + `Uploading... (x%)`，
  到 100% 显示 `Processing...`，多文件逐个顺序传，上传期间 `beforeunload`
  提示（原版 `uploadFile` 同款）。头像 `POST /home/avatar`（只收
  `.jpg/.jpeg/.png`、≤8MB）；题目文件/比赛附件（`type=public|private`）/
  作业/训练文件同款接线。multipart 体原样到达已用本地回显验证（字段名、
  文件名、内容，见下“验证”）。
- **WS 实时推送转译**：三条连接 `/record-conn`、`/record-detail-conn`、
  `/manage/check-conn`，见 `src/lib/live.ts`。客户端一律带 `noTemplate=1`
  只解析结构化 `{rdoc}`；`{html}`（行片段 / `status_html` / `summary_html`）
  只作降级解析。记录列表连上先发 `{"rids": [...]}`，行就地更新，新行只在
  第 1 页插表头；详情页更新状态/分数/时间/内存/逐测点，终态不建连接；
  仪表盘 Messages 区按 `log/warn/error` 着色分行追加。心跳：服务端 40 秒
  发 `ping`、客户端回 `pong`，客户端每 30 秒发 `ping`；`code >= 4000`
  不重连（详情页判题结束服务端 `close(4001, 'Ended')`）；重连上限 100 次、
  最大延迟 10 秒。**传输选择：同源直连 Hydro，不走 BFF 代理**——Next.js
  Route Handler 接不住 WS 升级请求，BFF 代理 WS 须另起网关进程；原版默认
  也是同源（`ws_prefix` 默认 `'/'`），同源 Cookie 自动带上。开发环境用
  `NEXT_PUBLIC_HYDRO_WS_URL` 指到 Hydro/mock 地址，走跨源 + `sid` 查询参数
  分支（与原版跨源回退一致）。生产 Caddy 须把三条 WS 路径反代到 Hydro。
  不请求 Shorty 压缩（不带 `shorty=on`）；服务端若意外先发 `'shorty'` 帧，
  客户端记 `shortySeen` 并提示，不静默丢帧。
- **写操作接线（只接线未实交）**：新建题目、导入题目、上传/重命名/删除/
  生成测试数据、头像上传——`operation` 分发见 `hydro.ts`，只在本地回显
  服务器验证透传（`../echo6.cjs`，:8888），危险操作只做确认弹窗 + 权限校验。
- **验证（第六批，2026-11-30）**：`npm run build` 通过、`npm run lint` 干净、
  `npx tsc --noEmit` 干净；纯函数单测 `../live-test.cjs` 11/11（`buildWsUrl`
  同源/跨源分支、三种推送解析、config.yaml 校验）；WS 端到端
  `../ws-verify.cjs` 11/11（本地模拟 WS `../ws-mock.cjs`，:8899：记录行
  Running→AC、新行插表头、文本 ping/pong 往返、详情 4001 断开、check-conn
  三类推送）；dev 逐页 curl（游客/`sid=user`/`sid=root`：新四页、记录列表/
  详情、仪表盘、设置 account、作业/训练/比赛文件页，权限门均按设计表现）；
  BFF POST 透传 curl 验证（`get_links` 回真实形状链接、multipart 字段/
  文件名/内容原样到达、默认 `Accept: application/json`、无 Referer、
  `X-Hydro-Inject` 与 sid Cookie 透传）；公网只读 GET 核对（约 1 秒间隔，
  不登录、不 POST）：`/`、`/p`、`/contest` 200，`/record` 302 到
  `/login?redirect=%2Frecord`（生产站记录列表须登录），`/discuss` 200
  （原版讨论路由是 `/discuss`，`/discussion` 404 是前端路由与原版路由
  的映射差异，前五批已知）。**验证边界**：浏览器内实际 WS 连接/重连/
  ping-pong 未用真实浏览器验证，只做到纯函数单测 + mock WS 协议验证 +
  dev curl 看服务端渲染；POST 实交仍待测试域（见“还剩什么”）。
  单测中修了一个真 bug：`{html}` 行片段的状态格文本是“分数 + 状态全称”
  （如 `100 Accepted`），反查状态码前须先去掉开头的分数数字。
- **本地验证工具（workspace 持久化，不放 /tmp）**：`../echo6.cjs`
  （echo5 的扩展：新增题目配置/文件/新建/导入、记录、设置、管理仪表盘
  GET 夹具 + multipart 感知 POST 回显，日志 `../requests6.log`）、
  `../ws-mock.cjs`（手写 WS 服务端，零依赖，日志 `../ws-mock.log`）、
  `../live-test.cjs`、`../ws-verify.cjs`。

## i18n：设置/配置页中文翻译（2026-11-30 已完成，覆盖率 100%）

## 第四批页面（2026-11-30 已完成，比赛 + 作业 + 训练）

- **权限模型（按 hydrooj 5.1.0 源码核对）**：`VIEW_CONTEST` bit 41、
  `VIEW_CONTEST_SCOREBOARD` 42、`CREATE_CONTEST` 44、`ATTEND_CONTEST`
  45、`VIEW_TRAINING` 46、`CREATE_TRAINING` 47、`EDIT_TRAINING` 48/49、
  `EDIT_CONTEST` 50/51、`VIEW_HOMEWORK` 52、`VIEW_HOMEWORK_SCOREBOARD`
  53、`CREATE_HOMEWORK` 55、`ATTEND_HOMEWORK` 56、`EDIT_HOMEWORK` 57/58、
  `PIN_TRAINING` 63、`VIEW_HIDDEN_CONTEST` 68、`VIEW_HIDDEN_HOMEWORK`
  69。游客（Guest）实算有 VIEW_CONTEST / VIEW_CONTEST_SCOREBOARD /
  VIEW_TRAINING / VIEW_HOMEWORK，无 ATTEND——匿名可看列表/详情/榜单，
  报名/领取/加入训练须登录（创建页游客 307 跳 `/login`）。
- **`/contest` 比赛列表**：按原版字段渲染（状态、时间、赛制、参赛人数），
  进行中/即将开始高亮块，`q`/`group`/`rule` 筛选 + 分页；创建按钮按
  `CREATE_CONTEST` 权限显示。状态按原版判断：`isNew`（开始前 1 天以上）、
  `isUpcoming`（开始前 7 天内）、`isOngoing`（含 `tsdoc.endAt` 与
  duration 限时）、`isDone`、`isLocked`（lockAt 已过且未解锁）。
- **`/contest/[id]` 比赛详情**：状态/赛制/时间/主办/参赛、Markdown
  说明、进行中与限时提示、私有附件；报名（邀请码一律“可选”——
  `tdoc._code` 以 `_` 开头，JSON 序列化时被删，前端无法判断是否设码）、
  订阅、提前结束、榜单/编辑入口。比赛管理（选手/气球/澄清回复/打印任务）
  与打印页已由第五批落地（见上）。
- **`/contest/[id]/problems` 比赛题目**：字母编号、状态/上次提交/满分列，
  提交入口链到 `/p/<pid>?tid=<tid>`（`SubmitForm` 已接 `tid`，POST 体带
  上）；提交记录表、澄清列表与发澄清表单（subject：0 综合问题、-1 技术
  问题、其余为题号 docId）。**题目列表页打开即开始计时**（已参赛、未开始
  计时、进行中时 Hydro 把 `startAt` 写成现在）；`showScore` 当且仅当
  `tdoc.score` 里有不为 100 的值。**注意 `docId` 不是题号数字**（P1000
  的 docId 是 1，J0001 的 docId 是 320）：比赛/作业编辑表单的 `pids`
  填 docId 数字；训练 DAG 的 pids 可用 P1000 形式或 docId，Hydro 会解析。
- **`/contest/[id]/scoreboard` 榜单**：`ScoreboardService` 回调注册的
  `GET /contest/:tid/scoreboard`（视图 default/html/csv/ghost），
  `rows[0]` 是表头；`record` 格链接只在自己这行/题主时给出（原版
  `canViewAll` 另含赛制 `showRecord` 与隐藏榜单权限，前端无法完整复刻，
  页面已注明）；封榜提示（已结束等主办方解封 / 未结束提示最后 N 分钟待定）；
  导出 HTML/CSV/Ghost 走 BFF 二进制透传。作业榜单
  `/homework/[id]/scoreboard` 共用同一张表。
- **`/contest/create`、`/contest/[id]/edit` 比赛创建/编辑**：赛制下拉
  （acm=XCPCC、oi=OI、ioi=IOI、strictioi=IOI(Strict)、ledo=Ledo、
  homework=Assignment 隐藏）、开始日期/时间、时长、题目 docId、封榜、
  限时参赛、Rated 等字段按原版接线；保存走 BFF POST（`operation` 分发，
  见 `hydro.ts`）。**`/contest/team` 组队**：建队/改名/邀请/接受/拒绝/
  离队；队伍是 vuser，显示名是 `displayName`（不是 `name`）。
- **`/homework` 作业列表/详情**：列表 rule 固定 `'homework'`，按
  `penaltySince` 倒序；详情含题目表、领取、罚分规则（默认 `1: 0.9, 3: 0.8,
  12: 0.75, 9999: 0.5`）、讨论列表；`pdict` 缺失时按 `tsdoc.attend` 区分
  “尚未开放”与“请先领取”；创建/编辑表单的 `endAt = penaltySince +
  extensionDays 天`。日历视图已由第五批落地（`?view=calendar`，见上）。
- **`/training` 训练列表/详情**：列表含进度条、已加入/完成节点数；详情
  含 DAG 节点（`{ _id, title, requireNids, pids }`）、按 `nsdict` 的
  `isDone/isOpen/isInvalid` 状态、加入/进度、查看他人 `?uid=`（所看用户
  的做题状态走 `psdict`，自己的走 `selfPsdict`）；创建/编辑表单的 DAG
  为 JSON 文本（默认模板为原版 `partials/training_default.json` 两节点）。
  `tsdoc.enroll` 是数字（`1` = 已加入，不是 boolean）。
- **写操作先接 BFF POST 接线，只在本地回显验证透传，不实交**：报名、
  订阅、提前结束、解封榜单、发澄清、建队/改名/邀请/接受/拒绝/离队、
  新建/编辑/删除比赛/作业/训练、领取作业、加入训练——危险操作只做确认
  弹窗 + 权限校验（复用 `DangerousAction`）。本地回显实测：
  `POST /contest/1 operation=attend` 与 `POST /training/21
  operation=enroll` 上游收到的请求均无 `referer`、有 `X-Hydro-Inject`、
  sid Cookie 与 body 原样透传，回 `{url}`。
- **接线验证方式**：本地回显服务器（127.0.0.1:8888，`/tmp/oj-echo/
  echo4.cjs`，由第三批 `echo.cjs` 扩展）实测——dev 下 9 个公开页
  （比赛/作业/训练列表 + 详情 + 题目列表 + 榜单）游客态逐个 curl 200
  且内容核对通过（标题/状态/榜单/章节均在），12 个登录态页（创建/编辑/
  组队/设置页）root 态 200，游客创建页 307 跳 `/login`。公网低频只读
  GET 核对：当时站内三列表均为 `tdocs: []`（暂无比赛/作业/训练），页面
  须能正确渲染空列表。**生产实交验证留待测试域**（未登录真实账号、未向
  生产发 POST）。

## i18n：设置/配置页中文翻译（2026-11-30 已完成，覆盖率 100%）

- **问题**：管理后台的设置/配置页原版直接显示原始 key（如
  `file.type`、`hydrojudge.sandbox_host`），用户看不懂。根因已查实：
  原版用 `partials/setting.html` 渲染，标签取 `setting.name`、说明取
  `setting.desc` 再经 `{{ _(label) }}` 查语言文件翻译；但 Schema 生成
  的设置项 `name` 就是 key 本身（`model/setting.ts` 的
  `schemaToSettings` 里 `name: key`），语言文件里没有这些 key 的翻译，
  于是原版直接显示英文 key；`setting_limits` 等分组在语言文件里也没有翻译。
- **机制**（`src/lib/i18n-settings.ts`）：`SETTING_TEXTS`（135 个键的中文
  标签 + 部分手写说明）、`FAMILY_TEXTS`（15 个分组）、`DESC_TEXTS`
  （110 条英文说明→中文）、`OPTION_TEXTS`（theme/preferredEditorType/
  gender/file.type/hydrojudge.detail 的选项值翻译）；查找函数
  `tSetting(key, hydroName?, hydroDesc?)` / `tFamily(family)` /
  `tConfigKey(dottedKey, schemaDesc?)` / `tOption(settingKey, value,
  displayLabel)`。**规则：绝不回退到 key 本身**；字典里没有的 key 依次用
  Hydro 回的 `name` / `desc` 的翻译，仍没有则显示“其他设置”并
  `console.warn`。**默认中文**。
- **翻译来源与数量**（脚本 `scripts/check-i18n-coverage.mjs` 双向核对，
  2026-11-30 运行通过）：设置/配置键库存 135 个，字典实有 135 条；
  分组库存 15 个；英文说明库存 110 条。**覆盖率 100%，还剩 0 未翻译**。
  其中：原版语言文件（`hydrooj/locales/zh.yaml` +
  `ui-default/locales/zh.yaml`，共 1372 条）现成翻译 **65 条**（分组
  12 条、说明 53 条）；源码内 `.i18n({ en, zh })` 自带中文 **5 条**
  （全在 `storage.ts`：存储提供商类型、本地目录、存储路径、文件存储设置、
  下载文件签名密钥）；其余 **55 条**（说明 52 + 分组 3：`setting_highlight`、
  `setting_limits`、`setting_markdown`）按 Hydro 源码里该配置项的含义、
  注释、默认值和用法补译，未望文生义（拿不准的查了源码上下文再定，如
  `hydrojudge.rate` 是沙箱 CPU 计时换算系数、`hydrojudge.host` 是评测机
  连接的上游 OJ 地址）。性别选项值（`USER_GENDER_RANGE`：0→'Boy ♂'、
  1→'Girl ♀'、2→'Other'）语言文件里也没有，已补译为男生 ♂ / 女生 ♀ / 其他。
- **键的来源已核实**：`/manage/setting` 回 `SYSTEM_SETTINGS`
  （`manage.ts` 的 `SystemSettingHandler.get`）；`file.*` 与
  `hydrojudge.*` 是**原始配置**（`/manage/config` 的 YAML）里的键，不是
  设置页的键——`file` 是 storage 服务插件配置（scope `file`），
  `hydrojudge` 是 `@hydrooj/hydrojudge` 插件配置（scope
  `hydrojudge`；生产 addon.json 为 `["@hydrooj/ui-default",
  "@hydrooj/hydrojudge"]`）。生产配置顶层 scope 只有 `file`、
  `hydrojudge`、`ui-default` 三个。`hydrojudge.sandbox_host` 在
  `hydrooj/src/service/monitor.ts:49` 被 `system.get('hydrojudge.sandbox_host')`
  用于拼沙箱状态地址，默认 `http://localhost:5050`。`@hydrooj/hydrojudge@4.1.0`
  源码从 npm 公开 tarball 核实过字段与含义。
- **覆盖的页面**：`/manage/setting`（系统设置表单，标签/说明/下拉选项/
  分组标题全走翻译；`FLAG_HIDDEN` 跳过、`FLAG_DISABLED` 只读、
  `setting_storage` 家族跳过）、`/manage/config`（`src/lib/config-glossary.ts`
  用 `js-yaml` 解析 YAML 当前值枚举全部配置键，沿 schema JSON 取英文说明
  交给 `tConfigKey` 翻译，默认展示中文“配置项说明”词汇表；原始 YAML
  编辑器收进 `<details>` 折叠区，点开才渲染——YAML 本身是配置文件格式，
  里面的 key 是文件内容、改了就真改配置，无法也不应翻译成中文；词汇表是
  默认展示的“看得懂”的视图）、`/domain/edit`、`/home/settings`
  （preference/account/domain 三类）。**个人设置与域设置共用的
  `settings-form.tsx` 也改走翻译**，标签旁的 mono 字体裸 key 显示已删掉。
- **逐页核对结果**（2026-11-30，本地回显 + dev 实测，root 态）：
  `/manage/setting`（15 个真实条目，family 按源码核实为 `setting_smtp` /
  `setting_server` / `setting_limits` / `setting_basic` / `setting_session`，
  分组标题 SMTP 设置/服务器设置/限制设置/基础设置/Session 设置全中文；
  `server.center` 隐藏、`db.ver` 被 `setting_storage` 过滤）、
  `/manage/config`（词汇表含文件存储/沙箱等中文标签；YAML 编辑器默认不渲染，
  key 只在 RSC 载荷的序列化 props 里出现，不在可见文本里）、
  `/home/settings/preference`（用户界面语言/时区/默认代码语言/主题/首选
  编辑器类型/圆角/显示相对时间/自动格式化代码/默认代码模板）、
  `/home/settings/account`（头像/QQ号/性别 男生♂ 女生♀ 其他/学校/学号/
  个人简介/背景图片）、`/domain/edit`（域名/头像/公告/域内允许使用的提交
  语言）。**五页可见文本里均无裸 key**（`id`/`for` 等表单属性里的 key 是
  表单接线必需，不显示；`gravatar:email，qq:id，…` 是翻译后说明里的格式
  占位，不是 key）。
- **有意未翻的**：原始 YAML 编辑器里的 key（见上，配置文件格式本身）；
  `tSetting` 对字典外未知 key 的兜底是显示“其他设置”并 `console.warn`
  （字典已覆盖源码可枚举的全部 135 个键；生产站若装了源码之外的插件、
  出现新 key，会走该兜底，需补字典）。

## 第三批页面（2026-11-30 已完成，管理后台）

- **权限模型（按 hydrooj 5.1.0 源码核对）**：系统管理全在
  `SystemHandler.prepare` 下须 `PRIV_EDIT_SYSTEM`（bit 0，root priv
  为 -1）；域管理须 `PERM_EDIT_DOMAIN`（bit 1）；题目编辑须
  `PERM_EDIT_PROBLEM`（bit 5）或自有题的 `PERM_EDIT_PROBLEM_SELF`。
  `src/lib/hydro.ts` 新增 `parsePermString / hasPriv / hasDomainPerm /
  permBitIndex`（BigInt 字面量 `2n` 在 ES2017 target 下编不过，统一用
  `BigInt(n)`）。无权限时按原版权限说明页展示（`PermissionDenied` 组件，
  写明所需 bit 与原版页名），不伪造数据、不绕过。
- **`/manage` 系统管理**：`/manage` 跳 `/manage/dashboard`。仪表盘
  （Messages 区由 WS `/manage/check-conn` 供数，未接，页上注明；Information
  区只读展示域 + 重启按钮）；`/manage/script` 脚本运行（`rating` 等 7 个
  系统脚本，`POST /manage/script {id, args}`，成功回 `{rid, url}` 跳记录）；
  `/manage/setting` 系统设置（按 `SYSTEM_SETTINGS` 家族动态渲染，嵌套体
  `{family: {key: value}}` + 嵌套 `booleanKeys`，与原版 dotted-key 表单
  解析一致；`FLAG_HIDDEN` 跳过、`FLAG_DISABLED` 只读、`FLAG_SECRET`
  留空不发送，`setting_storage` 家族跳过）；`/manage/config` 原始配置
  （YAML 只读展示，secrets 已是 `[hidden]`）；`/manage/userimport`
  批量导入用户（`邮箱<TAB/逗号>用户名<TAB/逗号>密码[显示名[额外 JSON]]`，
  `draft=true` 先预览再提交）；`/manage/userpriv` 用户权限（`priv` 非
  默认且非 0 的用户 + 封禁 `priv=0` 列表，单用户改权限 + 改全体默认
  `priv`，改 superadmin 会抛错）；`/manage/problems` 题目管理列表
  （复用 `/p` 列表 + 行操作：隐藏/取消隐藏/删除，`POST /p
  operation=hide|unhide|delete {pids: [docId]}`，删除有确认弹窗）。
- **`/domain` 域管理**：`/domain` 跳 `/domain/dashboard`；`/domain/user`
  成员管理（按角色分组，设角色 `operation=setUsers {uids, role, join}`）；
  `/domain/permission` 权限矩阵（按 `PERMS_BY_FAMILY` 分组，bit 索引
  `log2(perm.key)` 提交，root 列跳过）；`/domain/role` 角色增删（新角色
  继承 default 权限，root/default/guest 不可删）；`/domain/group` 分组
  （`operation=update {name, uids}` / `operation=del {name}`）；`/domain/
  join_applications` 加入申请（方式 0 关闭/1 全部通过/2 凭邀请码，角色/
  分组/有效期 0 保持/−1 永久/3/24/72/168/720 小时、邀请码）；`/domain/
  edit` 域设置保存已接（复用第二批 `SettingsForm`，新增 `postPath` 属性，
  体不带 `category`，只应用 `DOMAIN_SETTINGS_BY_KEY` 的键）。
- **`/p/[pid]/edit` 题目编辑**：`statementsJSON`（题面各语言条目 JSON 字符串）
  原样进 `content` 文本框，`tag` 以逗号分隔字符串提交，`difficulty` 0–10，
  `pid` 可改（改后跳新题号详情）。
- **危险操作只做确认弹窗 + 权限校验，不实交**：系统重启（`POST /manage/
  dashboard operation=restart`，会调 `pm2 reload`）、原始配置保存、
  域成员踢出（`operation=kick`）。确认后只提示“已留档、未发送”，并写明
  对应的 `hydro.ts` 函数与 POST 路径，等测试域验证后再放开。
- **导航接线**：`SiteHeader` 的“域管理/系统管理”入口按权限显示（无权限
  不显示）；`ManageSidebar` 与新建的 `DomainSidebar` 按原版结构分组
  （ControlPanel / Properties / Access Control），未迁移项标“待迁移”。
- **接线验证方式**：本地回显服务器（127.0.0.1:8888，`/tmp/oj-echo/
  echo.cjs`）实测——6 个 BFF POST（系统设置保存、题目批量删除、脚本运行、
  域权限矩阵保存、用户导入 draft、题目编辑保存）上游收到的请求均无
  `referer`、有 `X-Hydro-Inject`、sid Cookie 与 body（含 `operation`）
  原样透传，全部 200；dev 下 15 个管理页 root 态逐个 curl 200 且内容核对
  通过，普通用户态显权限说明、无数据泄露，未 sudo 态 307 跳
  `/user/sudo`，匿名态 307 跳 `/login`。**生产实交验证留待测试域**（未登录
  真实账号、未向生产发 POST）。
- **重定向识别二次修正（2026-11-30 公网实测）**：Phase 1 的“全部键都
  是上下文键”判据不完备。匿名 GET `/p/P1000/edit` 真站回 200 +
  `{pdoc, udoc, psdoc, ..., url: '/login?redirect=...'}`——
  `ProblemDetailHandler._prepare` 先把详情字段写进 body，随后
  `ProblemManageHandler.prepare` 的 `checkPerm` 对游客抛
  `PrivilegeError`，框架把 `url` 追加进已有 body。`isHydroRedirect`
  已改为：顶层 `url` 为站内相对路径（以 `/` 开头）即视为重定向（框架
  `base.ts`：只要 `response.redirect` 被设置就写 `body.url`；GET 页面
  成功响应本身不会带顶层站内 `url`，`judge.ts` 的下载链接是绝对地址，
  不受影响）。旧判据会把这类重定向当成数据渲染，编辑表单会泄露给匿名
  用户——已修并用回显服务器的同形夹具验证（匿名编辑页现 307 跳登录）。

## 第二批页面（2026-11-30 已完成，用户 + 设置）

- **会话已接通 header**：`getSession()` 早在第一批就已实现（调官方
  `user` API，不传参即当前用户，`_id==0` 为游客返回 `null`），本批把它
  接进 `SiteHeader`：已登录显示用户名（链到个人主页）+ 设置 + 登出，
  游客显示登录/注册。header 是 async 服务端组件（调 `cookies()` 取 sid），
  layout 里包在 `<Suspense>` 里（fallback 为静态游客版），否则 Cache
  Components 下静态页预渲染会失败。
- **`/login` 登录**：服务端先调 `GET /login` 取 `builtInLogin /
loginMethods`（本站实测 `builtInLogin: true`、`loginMethods: []`，无
  OAuth 提供方）；表单经 BFF `POST /login`（`uname/password/rememberme/
redirect`，无 operation），成功回 `{url}` 整页跳转，失败回显 Hydro 的
  `{error}`。TFA：填完用户名后调 `GET /user/tfa?q=` 探针，开了 TFA 才显示
  6 位验证码框（原版同款流程）。WebAuthn 登录只做入口与占位说明，未接线。
- **`/register` + `/register/[code]` 注册（两步）**：第一步 `POST /register
{mail}` 发验证邮件（SMTP 校验开时回 `{mail}` 进“邮件已发送”状态；没开
  时直接回 `{url: "/register/<code>"}`）；第二步 `POST /register/:code
{uname, password, verifyPassword, code}`，用户名 3–31 字符（或 2 个汉字）、
  密码 6–255 字符（Hydro `Types.Username / Types.Password` 原规则）。
- **`/lostpass` + `/lostpass/[code]` 找回密码（两步）**：发重置邮件 →
  凭 code 设新密码；成功后 Hydro 会同时清掉该账号的 TFA 与 WebAuthn，
  页面上已写清。
- **`/user/[uid]` 用户主页**：调 `GET /user/:uid` 的 JSON（公网实测
  `/user/2`：`{isSelfProfile, udoc, sdoc, pdocs, tags, tdocs}`），按原版
  `user_detail.html` 字段渲染：头像（`gravatar:/qq:/github:/url:` 解析，
  见 `src/lib/avatar.ts`）、角色/注册时间/上次登录、提交/通过/获赞统计、
  RP（缺失按原版 `|default(0)` 计 0）、Bio（Markdown）、已通过题目、
  标签 Top 20、参加过的比赛、最近 10 条题解；邮箱只在看自己主页时显示；
  uid=0 或不存在回 404。注意：实测生产 JSON 里 `udoc` 常不带
  `rp / nAccept`（域用户设置未合并进用户文档），不编造数字。
- **`/ranking` 排名**：调 `GET /ranking?page=`（公网实测 `{udocs, upcount,
ucount, page}`，当时全站仅 1 名上榜用户），按原版 `ranking.html` 渲染
  名次/用户/RP/通过数/简介，`rpInfo` 细项列按本页实际出现的键动态出列；
  每页 100 人（`pagination.ranking` 默认值）。
- **`/home/settings/[category]` 个人设置**：`GET /home/settings/:category`
  取 Schema 设置项，preference（UI 语言/时区/默认代码语言/模板）、account
  （头像/QQ/性别/简介/学校/学号/主页背景图）、domain（显示名）三类动态渲染；
  保存走 `POST /home/settings/:category`（通用 post）。Hydro 的坑已处理：
  boolean 项只有值是字符串 `'on'` 才算 true，JSON 的 `true` 会被当成
  false——勾选的发 `'on'`，未勾选的列进 `booleanKeys`；`FLAG_DISABLED /
FLAG_HIDDEN` 与 `setting_storage` 家族项不渲染。
- **`/home/security` 安全页**：`GET /home/security`（**需要 sudo**，未 sudo
  时 Hydro 回重定向 JSON，跳 `/user/sudo`）。已接：改密码（成功后全部会话
  失效跳登录页）、换邮箱（发验证邮件）、删指定会话/删全部会话、TFA 开关
  （开启时密钥由浏览器现生成 base32，见 `src/lib/totp.ts`，再填 6 位验证码；
  关闭为 `operation=disableTfa`）。WebAuthn 只做占位说明，未接线（须浏览器端
  ceremony + `postRegister / postEnableAuthn`）。第三方账号绑定/解绑未接，只读展示。
- **`/user/sudo` sudo 验证页**：`POST /user/sudo {password, tfa?}`（有 tfa
  参数且账号开了 TFA 时验 TFA，否则验密码；原版行为）；无待验证操作时提交报
  403 属正常。`/logout` 登出确认页：`POST /logout` 后跳首页。
- **`/user/delete` 注销账号**：`POST /user/delete {password}`，Hydro 不会立即
  删号，而是排 7 天后执行的删除任务，页面上已写清。
- **`/home/domain` 我的域 + `/home/domain/create` 新建域**：列表调
  `GET /home/domain`（`{ddocs, canManage, role}`）；新建域 `POST
/home/domain/create {id, name, bulletin, avatar?}`。
- **`/domain/dashboard` + `/domain/edit` 域管理**：服务端先做权限判断，
  无 `PERM_EDIT_DOMAIN` 时按权限说明页展示，不伪造数据、不绕过。**域设置
  保存与成员/权限/角色/分组/加入申请管理已在第三批接线**（见上），本批
  只读展示域信息与设置项。
- **接线验证方式**：本地回显服务器（127.0.0.1:8888）实测 BFF 转发——
  `POST /login` 与 `POST /home/security` 上游收到的请求均无 `referer`、
  有 `X-Hydro-Inject`、sid Cookie 与 body（含 `operation=changePassword`）
  原样透传；dev 下登录/注册/用户/排名/设置等页逐个 curl 200（未登录态），
  `/user/2`、`/user/0` 在回显无 `udoc` 时回 404（已修：缺 `udoc` 时按
  404 处理，不再 500）。**生产实交验证留待测试域**（未登录真实账号、未向生产发 POST）。

## 第一批页面（2026-11-30 已完成）

- **BFF 修 Referer bug**（`src/app/api/hydro/[...path]/route.ts`）：
  此前全量转发请求头含浏览器 `Referer`，Hydro POST 时校验 Referer
  host 与 Hydro host，不一致就 403 `CsrfTokenError`。现转发时删掉
  `Referer`（无 Referer 时 Hydro 不校验）；`sid` Cookie /
  `Authorization` / `Set-Cookie` 回写 / `X-Forwarded-For` 透传都在。
  本地回显服务器实测：POST 提交上游收到的请求无 `referer`、
  有 `Accept: application/json` + `X-Hydro-Inject` + `sid`，
  Set-Cookie 正常回写。注意：调用方显式带 `Accept` 时 BFF 尊重
  调用方（例如文件下载要 octet-stream）；不带时默认补
  `application/json`。服务端 `hydroFetch` 与提交表单都显式带了
  `Accept: application/json`。
- **`/p` 题目列表**：调 BFF 取 `/p` 的 JSON（实测 `pcount: 595`、
  每页 100 条），搜索（`q`，Hydro 服务端解析语法）、排序、
  分页均按原版字段渲染，无假数据。
- **`/p/[pid]` 题目详情**：调 `/p/:pid` 的 JSON，题面语言优先 `zh`
  （站内题面以中文为主），展示限制/提交数/难度/标签/`psdoc` 已提交
  状态；`config` 为字符串时显示配置错误、不可提交。内嵌提交表单。
- **提交表单**（`src/components/submit-form.tsx`）：Monaco 编辑器 +
  语言下拉以本题 `config.langs` 为准（remote_judge 题按 subType 过滤），
  经 BFF POST `operation=submit`（`lang` 必填 + `code`，可选
  `pretest/input/tid`），成功回 `{url: "/record/<rid>"}`。**接线已用
  代码审查 + 构建 + 本地回显验证，未在生产实交**；实交验证留待测试域。
- **`/record` 记录列表**：筛选（pid/uidOrName/lang/status）+ 表格
  （题目/提交者/语言/状态/分数/时间/内存/提交时间），状态按
  pass/fail 着色。匿名访问时 Hydro 回重定向 JSON，页面 307 跳
  `/login?redirect=%2Frecord`（实测通过）。
- **`/record/[id]` 记录详情**：只读展示（状态/分数/时间/内存、
  逐测点表、编译信息、判题信息、提交代码）；判题进行中提示手动刷新。
  不存在的 id 回 404（Hydro 404 → `notFound()`）。
- **题面渲染切到 markdown-it 同引擎路线**：react-markdown 已卸。
  markdown-it 15 + KaTeX、media、imsize、footnote、mark、anchor、
  TOC、merge-cells、XSS 白名单（从 Hydro 原版 1:1 移植逻辑），
  服务端 PrismJS 高亮。合成题面 11 项抽样全过（行内/块级公式、
  `$5` 不变公式、mark、脚注、图片尺寸、代码高亮、youtube 嵌入、
  script/onclick 过滤、TOC 锚点）；`/p/P1000`（A+B 中英文题面）、
  `/p/P1`（`<h2>` + 样例代码块）实页验证通过。已知坑：
  `prism-php` 依赖 `prism-markup-templating`，不加载时每次
  `Prism.highlight` 都抛错（被 try/catch 吞掉回退纯文本）——已补加载。
- **重定向识别修正（两轮）**：Hydro JSON 模式的重定向不是“仅含 `url`”，
  带 `X-Hydro-Inject` 时还附 `UiContext`/`UserContext`/`routeMap`
  （实测匿名 `/record` 回 4 个键）。第一轮判据（`url` 为字符串且全部键
  都在注入上下文集合里）在第三批公网实测中被证伪：匿名 `/p/P1000/edit`
  回的 body 还带残留详情字段（见第三批说明）。现行判据：顶层 `url` 为
  站内相对路径（以 `/` 开头）即视为重定向。Phase 1 报告里的“仅含 url”
  口径与第一轮判据均已过时，以此为准。

## 还剩什么（下一批）

- POST 实交验证：登录/注册/设置/安全页、管理后台与比赛/作业/训练的
  POST，以及第六批的新建题目、导入题目、上传/重命名/删除/生成测试数据、
  头像上传，只在本地回显验证过接线，须在 OJ 机测试域用测试账号实交一次
  （不要在生产站实交、不要试真实账号）。危险操作（系统重启、原始配置
  保存、域成员踢出、删比赛/删作业/删训练）有意未实交，放开前须在
  测试域先验。**需要用户给的条件：OJ 机上的测试域 + 一个测试账号。**
- WebAuthn 全流程：登录（`authnChallenge`）与安全页的注册/启用/停用，
  须浏览器端 `@simplewebauthn` ceremony，只做了占位说明。
  **需要用户给的条件：浏览器端实测环境（真浏览器 + 测试账号）。**
- OAuth 登录回调：本站 `loginMethods` 实测为空，无提供方可测；有提供方时
  `/oauth/:type/login` 与 callback 仍是 Route Handler 占位。
  **需要用户给的条件：一个真实 OAuth 提供方（或在测试域配一个）。**
- 题目配置/文件/新建/导入、文件上传、WS 实时推送转译——**第六批已全部
  落地并本地验证**（见上）；管理侧栏已改为真实链接。
- i18n：生产站若装了源码之外的插件、出现字典外的新 key，会走“其他设置”
  兜底并 `console.warn`，需补字典；原始 YAML 编辑器里的 key 是配置文件
  格式本身，无法翻译（默认折叠不渲染，词汇表承担中文说明）。

## 技术栈（已锁定精确版本）

| 依赖              | 版本                                       | 说明                                                  |
| ----------------- | ------------------------------------------ | ----------------------------------------------------- |
| Next.js           | **16.4.6**                                 | App Router + Turbopack，`cacheComponents` 开启        |
| React / React DOM | **19.3.0**                                 |                                                       |
| TypeScript        | 5（strict）                                | `tsconfig.json` 已开 `strict: true`                   |
| Tailwind CSS      | 4.3.3                                      | v4，`@custom-variant dark` 做 class 暗色              |
| shadcn/ui         | 手工接入                                   | Button / Card / Input / Table / Dialog（Radix + CVA） |
| next-themes       | 0.4.6                                      | 暗色模式（system / light / dark）                     |
| Monaco            | monaco-editor 0.58.0                       | 自托管代码编辑器                                            |
| Markdown          | markdown-it 15 + KaTeX + PrismJS（服务端） | 与 Hydro 原版同引擎，插件逐个对齐，见“第一批页面”     |

## 怎么跑

```bash
cd lezioj-next
npm ci
npm test         # 导航及 Next.js 重定向测试，使用 Node.js 22.18+ 或 24 LTS
npm run dev      # 开发：http://localhost:3000
npm run build    # 生产构建（Turbopack）
npm run start    # 生产：http://localhost:3202（standalone）
npm run lint
npx prettier --write .
```

`npm run build` 会将 `public`（含自托管的 Monaco）和 `.next/static` 一起复制进
`.next/standalone`。部署时保留整个目录。若跳过 npm 生命周期直接运行 `next build`，
需再执行 `npm run postbuild`。同源部署仍需由反向代理把 `/oauth/*` 和 WebSocket
连接交给 Hydro。

导航回归可以用测试账号检查以下路径。

- 从题库搜索结果的第二页进入题目，点击“返回题目列表”，确认关键词、排序和页码保持不变。
- 在开放中的比赛或作业点击“提交”，确认题面和提交请求的地址都保留 `tid`。按 Esc 关闭面板后刷新，应保留当前题目且不再弹出面板。
- 进入比赛的“我的提交”，按题号筛选，翻页后打开记录并返回，确认比赛、用户和筛选条件都保留。
- 使用手机宽度打开个人菜单，进入设置和“我的域”，切换到其他域的成员页，确认地址保留域 ID。

本地验证（第六批工具，均在 `..` 即 `~/workspace/oj-nextjs-rewrite/` 下持久化）：

```bash
node ../echo6.cjs    # 回显 Hydro（:8888），dev 的 HYDRO_BASE_URL 默认即此
node ../ws-mock.cjs  # 模拟 WS（:8899）
node ../live-test.cjs   # 纯函数单测
node ../ws-verify.cjs   # WS 端到端验证（须先起 ws-mock）
# dev 连 mock WS：
NEXT_PUBLIC_HYDRO_WS_URL=ws://127.0.0.1:8899 npm run dev
```

## 端口约定（别撞）

| 服务            | 端口                                       |
| --------------- | ------------------------------------------ |
| 本工程开发      | **3000**                                   |
| 本工程生产      | **3202**（`npm run start` / `start:prod`） |
| Hydro 后端      | 8888（只绑 127.0.0.1）                     |

生产部署（OJ 机）用 standalone 输出：`npm run build` 后
`node .next/standalone/server.js`，PM2 托管，端口 3202，
Caddy 按路径把已迁移的路由切过来、其余仍走 Hydro 8888。

## 环境变量

复制 `.env.example` 为 `.env.local`：

| 变量             | 默认                    | 说明                           |
| ---------------- | ----------------------- | ------------------------------ |
| `HYDRO_BASE_URL` | `http://127.0.0.1:8888` | BFF 转发目标（Hydro 监听地址） |
| `NEXT_PUBLIC_HYDRO_WS_URL` | （空） | WS 直连地址：空 = 同源相对地址（生产）；开发时设为 `ws://127.0.0.1:8899`（本地 mock）或 Hydro 的 WS 地址，跨源时自动把 `sid` 追加为查询参数 |
| `PORT`           | `3202`                  | 生产监听端口                   |

## 目录结构

```
src/
  app/
    layout.tsx            # 根布局：Header + Footer + ThemeProvider
    page.tsx              # 首页（占位：栏目入口卡片，无假数据）
    p/                    # 题目列表 /p
    p/[pid]/              # 题目详情 /p/:pid
    p/[pid]/config/       # 题目配置 /p/:pid/config（第六批）
    p/[pid]/files/        # 题目文件 /p/:pid/files（第六批）
    problem/create/       # 新建题目 /problem/create（第六批）
    problem/import/hydro/ # 导入题目 /problem/import/hydro（第六批）
    record/               # 提交记录 /record
    record/[id]/          # 记录详情 /record/:id
    contest/              # 比赛 /contest
    contest/[id]/         # 比赛详情 /contest/:id
    contest/[id]/manage/  # 比赛管理 /contest/:id/manage（附件/满分/代码导出）
    contest/[id]/user/    # 选手管理 /contest/:id/user
    contest/[id]/balloon/ # 气球管理 /contest/:id/balloon
    contest/[id]/clarification/ # 澄清管理 /contest/:id/clarification
    contest/[id]/print/   # 打印任务 /contest/:id/print
    discussion/           # 讨论区 /discussion
    discussion/[id]/      # 讨论详情 /discussion/:id
    discussion/[id]/edit/ # 编辑讨论 /discussion/:id/edit
    discussion/node/[type]/[name]/ # 节点列表 /discussion/node/:type/:name
    discussion/node/[type]/[name]/create/ # 新建讨论
    training/             # 训练 /training
    training/[id]/files/  # 训练文件 /training/:id/files
    homework/             # 作业 /homework
    homework/[id]/files/  # 作业文件 /homework/:id/files
    user/[uid]/           # 用户主页 /user/:uid
    user/sudo/            # sudo 验证 /user/sudo
    user/delete/          # 注销账号 /user/delete
    ranking/              # 排名 /ranking
    domain/               # 域管理 /domain（dashboard/edit/user/permission/role/group/join_applications）
    home/settings/[category]/ # 个人设置 /home/settings/:category
    home/security/        # 安全页 /home/security
    home/domain/          # 我的域 /home/domain
    wiki/                 # 帮助 /wiki
    login/ register/      # 登录 / 注册（已接 BFF POST）
    lostpass/             # 找回密码 /lostpass（两步）
    logout/               # 登出确认 /logout
    manage/               # 管理后台 /manage（dashboard/script/setting/config/userimport/userpriv/problems）
    api/hydro/[...path]/  # BFF 同源代理 -> HYDRO_BASE_URL
  components/
    layout/               # SiteHeader（async，调 getSession）/ SiteFooter / ManageSidebar
    ui/                   # shadcn：Button / Card / Input / Table / Dialog
    markdown.tsx          # 题面 Markdown 渲染（markdown-it 15 + 插件）
    code-editor.tsx       # Monaco 代码编辑器
    pagination.tsx        # 表格分页（保留其他查询参数）
    discussion/           # 讨论区：列表/节点侧栏/详情楼层/表单/回帖/收藏锁定/reaction
    contest/              # 比赛管理表单：满分/删附件/选手/气球/澄清/打印/文件列表
    live/                 # WS 转译组件：RecordLiveList / RecordLiveDetail / ManageCheckLive（第六批）
    upload/               # 文件上传：UploadForm（XHR multipart + 进度，第六批）
    problem/              # 题目配置/文件/新建/导入表单（第六批）
    settings/             # 设置页表单：AvatarUploadForm（第六批）
    placeholder.tsx       # 占位页共用组件
    submit-form.tsx       # 提交表单（Monaco + 语言下拉 + BFF POST）
    login-form.tsx        # 登录表单（TFA 探针 + BFF POST /login）
    register-form.tsx     # 注册第一步（发验证邮件）
    register-code-form.tsx # 注册第二步（凭 code 设用户名密码）
    lostpass-form.tsx / lostpass-code-form.tsx # 找回密码两步
    settings-form.tsx     # 个人设置动态表单（按 Schema 渲染）
    security-forms.tsx    # 安全页表单（改密/换邮/删会话/TFA/WebAuthn 占位）
    sudo-form.tsx         # sudo 验证表单
    delete-user-form.tsx  # 注销账号表单（7 天延迟说明）
    create-domain-form.tsx # 新建域表单
    logout-button.tsx     # header 登出按钮（POST /logout）
    theme-provider.tsx    # next-themes
    theme-toggle.tsx      # 深色/浅色切换
  lib/
    hydro.ts              # Hydro BFF 客户端（sid 透传、operation 分发、
                          #   重定向识别、题目/记录/用户/设置适配函数）
    live.ts               # WS 转译：三条连接的推送解析 + LiveSocket（第六批）
    upload.ts             # XHR multipart 上传（进度/错误回显，第六批）
    problem-config.ts     # config.yaml 解析 + 校验（纯函数，第六批）
    hydro-server.ts       # 服务端专用 getRequestContext（next/headers）
    auth.ts               # 会话：getSession() 调官方 user API
    avatar.ts             # 头像 URL 解析（gravatar/qq/github/url，服务端专用）
    totp.ts               # TFA 密钥生成（base32，客户端用）
    status.ts             # 判题 STATUS 19 码（文本/归类）
    langs.ts              # 29 语言显示名 + Monaco/Prism 映射
    markdown/             # markdown-it 插件（自原版移植）
      katex.ts media.ts xss.ts
    utils.ts              # cn()
  types/
    markdown-plugins.d.ts # 无类型声明的插件补类型
```

## 关键设计（依据 Phase 0 盘点报告 `../phase0-inventory.md`）

- **Hydro 没有公开 REST API**：110 条路由的 GET 一律回服务端渲染 HTML，
  POST 靠 `operation` 字段分发；唯一官方 JSON 入口是 `/api/:op`，
  只有 8 个操作。**Phase 1 已证实 BFF 是“薄透传”**：请求头带
  `Accept: application/json` 时同一条路由直接回模板上下文 JSON，
  不用解析 HTML；BFF 只做透传 + 注入 `X-Hydro-Inject`，业务适配
  由 `src/lib/hydro.ts` 做（`{error}` 抛 `HydroError`、`{url}` 按
  重定向识别、BigInt 是 `"BigInt::..."` 字符串、`_` 开头键已被删）。
- **会话是 `sid` Cookie，不是 JWT**：BFF 原样透传浏览器 `sid` Cookie
  （及 `Authorization: Bearer <sid>`）给 Hydro，并把 `Set-Cookie: sid=...`
  原样回写；登录态由 Hydro 决定。**Hydro 没有 CSRF 机制**
  （Phase 0 全仓 grep 确认 `csrf` 出现 0 次），不要给 Hydro 补 CSRF 参数。
- **限流**：Hydro 5 秒 100 次/用户（或 IP），BFF 必须透传
  `X-Forwarded-For`，否则出口 IP 会被当成单用户限流。
- **域前缀**：多域下路由形如 `/d/:domainId/...`，见 `withDomain()`。
- **实时判题**：`/record-conn` 与 `/record-detail-conn` 推的是 HTML 片段，
  不是 JSON，需在 BFF/前端翻译成结构化状态（Phase 0 §5.4）。
- **题面渲染**：已切到 Hydro 原版同一引擎 markdown-it 15 全套插件
  （KaTeX 公式、图片尺寸、媒体嵌入等）+ 同一份 XSS 白名单；代码高亮
  原版是浏览器端 PrismJS，本实现在服务端用同一套 PrismJS。
  595 道题的全面抽样回归还没做（只抽了 P1000/P1 + 合成题面）。

## 后续按 Phase 0 清单逐页迁移的流程

迁移顺序（Phase 0 §8）：阶段 1 题目 + 提交 + 记录 + 首页 →
阶段 2 用户 + 设置 → 阶段 3 管理后台 → 阶段 4 比赛 + 作业 + 训练 →
阶段 5 讨论 + 收尾。每组流程：

1. 在 `src/lib/hydro.ts` 里加该页的 BFF 适配函数（先跑 Phase 1 验证，
   确认 Hydro 回 JSON 还是只能解析 HTML）。
2. 把对应占位页替换为真实页面（服务端取数 + `cache: 'no-store'`，
   带 `sid` 会话的页不能静态缓存）。
3. 本地 `npm run build` 通过后，在 OJ 机测试域验证，再让 Caddy
   按路径切一组流量，出问题单组切回 Hydro。
4. 在 `phase0-inventory.md` 附录 A 的路由注册表里逐条打勾。

不在迁移范围：判题机内部接口（`/judge/*`）、`/heap-snapshot`。
