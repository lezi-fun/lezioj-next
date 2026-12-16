import { ChevronRight, Trophy, GraduationCap, ClipboardList, ChartNoAxesColumn, Megaphone, Lightbulb, Quote, Star, Clock3 } from 'lucide-react';
import { problemPath } from '@/lib/navigation';
import type { ReactNode } from 'react';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Markdown } from '@/components/markdown';
import { Hitokoto } from '@/components/hitokoto';
import { DiscussionList, DiscussionNodesWidget } from '@/components/discussion/discussion-list';
import {
  CONTEST_RULE_TEXT,
  contestDurationHours,
  contestStatusText,
  isContestDone,
  isContestOngoing,
  isHomeworkExtended,
  objectIdTimestamp,
  type ContestStatusDoc,
  type DiscussionDoc,
  type DiscussionVNode,
  type HomepageResponse,
  type HydroUser,
  type ProblemDoc,
  type Tdoc,
  type TrainingDoc,
} from '@/lib/hydro';

/**
 * 首页栏目（C 批）：原版 `templates/main.html` + `partials/homepage/*.html`
 * 的 1:1 复刻。栏目与顺序由 Hydro 的 `hydrooj.homepage` 配置驱动（本站
 * 实测两栏 9/3：主栏 bulletin/contest/homework/training/ranking/
 * discussion，侧栏 hitokoto/starred_problems/recent_problems/
 * discussion_nodes/suggestion），本页只按配置渲染、不写死顺序。
 * 空栏目按原版不渲染（各模板都有 `{% if ...length %}` 守卫）；未知
 * section 名按原版出错误框（partials/homepage/error.html）。
 */

type RankingUser = HydroUser & { rp?: number; bio?: string };

function formatDate(iso: string | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
}

function formatRelative(tsSeconds: number): string {
  if (!tsSeconds) return '';
  const diff = Math.floor(Date.now() / 1000) - tsSeconds;
  if (diff < 60) return '刚刚';
  if (diff < 3600) return `${Math.floor(diff / 60)} 分钟前`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} 小时前`;
  if (diff < 7 * 86400) return `${Math.floor(diff / 86400)} 天前`;
  return new Date(tsSeconds * 1000).toLocaleDateString('zh-CN');
}

const sectionIcons = {
  比赛: Trophy, 作业: ClipboardList, 训练: GraduationCap, 排名: ChartNoAxesColumn,
  站点公告: Megaphone, 一言: Quote, 收藏题目: Star, 最新题目: Clock3, 推荐: Lightbulb,
};

function SectionCard({ title, href, children }: { title: keyof typeof sectionIcons; href?: string; children: ReactNode }) {
  const Icon = sectionIcons[title];
  const heading = <><Icon size={18} className="text-primary" aria-hidden />{title}</>;
  return (
    <Card>
      <CardHeader className="pb-4 sm:pb-4">
        <CardTitle>
          {href ? (
            <Link href={href} className="flex items-center gap-2 hover:text-primary">
              {heading}<ChevronRight className="ml-auto text-muted-foreground" size={16} aria-hidden />
            </Link>
          ) : <span className="flex items-center gap-2">{heading}</span>}
        </CardTitle>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

/** 公告：domain.bulletin 的 Markdown（空时不渲染）。 */
function BulletinSection({ domain }: { domain: HomepageResponse['domain'] }) {
  const bulletin = typeof domain?.bulletin === 'string' ? domain.bulletin.trim() : '';
  if (!bulletin) return null;
  return (
    <SectionCard title="站点公告">
      <Markdown content={bulletin} />
    </SectionCard>
  );
}

type TdocListPayload = [Tdoc[], Record<string, ContestStatusDoc>];

/** 比赛：标题/赛制/时长/参加人数/状态（进行中高亮）。 */
function ContestSection({ payload }: { payload: unknown }) {
  const [tdocs, tsdict] = (Array.isArray(payload) ? payload : [[], {}]) as TdocListPayload;
  if (!tdocs.length) return null;
  return (
    <SectionCard title="比赛" href="/contest">
      <ol className="space-y-4">
        {tdocs.map((tdoc) => {
          const tsdoc = tsdict[String(tdoc.docId)];
          const ongoing = isContestOngoing(tdoc, tsdoc);
          const begin = new Date(tdoc.beginAt);
          return (
            <li key={tdoc.docId} className="flex gap-4">
              <div className="w-16 shrink-0 self-start rounded-xl bg-accent py-2 text-center text-primary">
                <div className="text-xl font-bold leading-none">{Number.isNaN(begin.getTime()) ? '' : begin.getDate()}</div>
                <div className="mt-1 text-xs text-muted-foreground">
                  {Number.isNaN(begin.getTime()) ? '' : `${begin.getFullYear()}-${begin.getMonth() + 1}`}
                </div>
              </div>
              <div className="min-w-0">
                <Link href={`/contest/${tdoc.docId}`} className="font-semibold hover:text-primary">
                  {tdoc.title}
                </Link>
                <ul className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
                  <li>{CONTEST_RULE_TEXT[tdoc.rule] ?? tdoc.rule}</li>
                  {tdoc.rated && <li>Rated</li>}
                  <li>{contestDurationHours(tdoc)} 小时</li>
                  <li>{tdoc.attend ?? 0} 人参加</li>
                  <li className={ongoing ? 'font-medium text-green-600 dark:text-green-400' : ''}>
                    {contestStatusText(tdoc, tsdoc)}
                  </li>
                  {tsdoc?.attend === 1 && <li>已参加</li>}
                </ul>
              </div>
            </li>
          );
        })}
      </ol>
    </SectionCard>
  );
}

/** 作业：标题/状态/开始时间/截止时间（延期中显示硬截止）。 */
function HomeworkSection({ payload }: { payload: unknown }) {
  const [tdocs, tsdict] = (Array.isArray(payload) ? payload : [[], {}]) as TdocListPayload;
  if (!tdocs.length) return null;
  return (
    <SectionCard title="作业" href="/homework">
      <ol className="space-y-4">
        {tdocs.map((tdoc) => {
          const tsdoc = tsdict[String(tdoc.docId)];
          const extended = isHomeworkExtended(tdoc);
          const done = isContestDone(tdoc, tsdoc);
          const status = done ? '已结束' : extended ? '延期中' : '进行中';
          const penalty = new Date(tdoc.penaltySince ?? '');
          return (
            <li key={tdoc.docId} className="flex gap-4">
              <div className="w-16 shrink-0 self-start rounded-xl bg-accent py-2 text-center text-primary">
                <div className="text-xl font-bold leading-none">{Number.isNaN(penalty.getTime()) ? '' : penalty.getDate()}</div>
                <div className="mt-1 text-xs text-muted-foreground">
                  {Number.isNaN(penalty.getTime()) ? '' : `${penalty.getFullYear()}-${penalty.getMonth() + 1}`}
                </div>
              </div>
              <div className="min-w-0">
                <Link href={`/homework/${tdoc.docId}`} className="font-semibold hover:text-primary">
                  {tdoc.title}
                </Link>
                <ul className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
                  <li>状态：{status}</li>
                  <li>开始：{formatDate(tdoc.beginAt)}</li>
                  <li>{extended || done ? '硬截止' : '截止'}：{formatDate(extended || done ? tdoc.endAt : tdoc.penaltySince)}</li>
                  {tsdoc?.attend === 1 && <li>已认领</li>}
                </ul>
              </div>
            </li>
          );
        })}
      </ol>
    </SectionCard>
  );
}

type TrainingListPayload = [
  TrainingDoc[],
  Record<string, { enroll?: number; done?: boolean; donePids?: number[]; doneNids?: number[] }>,
];

/** 训练：标题/简介/章节数/题数/报名进度。 */
function TrainingSection({ payload }: { payload: unknown }) {
  const [tdocs, tsdict] = (Array.isArray(payload) ? payload : [[], {}]) as TrainingListPayload;
  if (!tdocs.length) return null;
  return (
    <SectionCard title="训练" href="/training">
      <ol className="space-y-4">
        {tdocs.map((tdoc) => {
          const tsdoc = tsdict[String(tdoc.docId)];
          const dag = tdoc.dag ?? [];
          const pids = Array.from(new Set(dag.flatMap((n) => n.pids ?? [])));
          const doneCount = tsdoc?.donePids?.length ?? 0;
          const progress = pids.length ? Math.round((100 * doneCount) / pids.length) : 0;
          return (
            <li key={tdoc.docId} className="flex gap-4">
              <div className="w-16 shrink-0 self-start rounded-xl bg-accent py-2 text-center text-primary">
                <div className="text-xl font-bold leading-none">{tdoc.attend ?? 0}</div>
                <div className="mt-1 text-xs text-muted-foreground">已报名</div>
              </div>
              <div className="min-w-0">
                <Link href={`/training/${tdoc.docId}`} className="font-semibold hover:text-primary">
                  {tdoc.title}
                </Link>
                {tdoc.content && <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{tdoc.content}</p>}
                <ul className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
                  <li>{dag.length} 章节，{pids.length} 道题</li>
                  {tsdoc?.enroll ? (
                    <li>已完成 {tsdoc.done ? 100 : progress}%</li>
                  ) : (
                    <li>未报名</li>
                  )}
                </ul>
              </div>
            </li>
          );
        })}
      </ol>
    </SectionCard>
  );
}

/** 排名：前 50（本站配置取 50），rank/用户名/RP/简介 + 更多链接。 */
function RankingSection({ payload, udict }: { payload: unknown; udict: Record<string, HydroUser> }) {
  const uids = Array.isArray(payload) ? (payload as number[]) : [];
  if (!uids.length) return null;
  return (
    <SectionCard title="排名" href="/ranking">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-muted-foreground">
            <th className="w-12 py-1 font-medium">排名</th>
            <th className="py-1 font-medium">用户名</th>
            <th className="py-1 text-right font-medium">RP</th>
            <th className="py-1 pl-4 font-medium">简介</th>
          </tr>
        </thead>
        <tbody>
          {uids.map((uid, i) => {
            const udoc = udict[String(uid)] as RankingUser | undefined;
            return (
              <tr key={uid} className="border-t">
                <td className="py-2">{i + 1}</td>
                <td className="py-2">
                  <Link href={`/user/${uid}`} className="hover:underline">
                    {udoc?.uname ?? `用户 ${uid}`}
                  </Link>
                </td>
                <td className="py-2 text-right">{Math.round(udoc?.rp ?? 0)}</td>
                <td className="max-w-0 truncate py-2 pl-4 text-muted-foreground">{(udoc?.bio ?? '').slice(0, 64)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="mt-2 text-right text-sm">
        <Link href="/ranking" className="hover:underline">
          更多 &gt;
        </Link>
      </p>
    </SectionCard>
  );
}

/** 讨论：最新 20 条（复用 DiscussionList），空时不渲染。 */
function DiscussionSection({ payload, udict }: { payload: unknown; udict: Record<string, HydroUser> }) {
  const [ddocs, vndict] = (Array.isArray(payload) ? payload : [[], {}]) as [
    DiscussionDoc[],
    Record<string, Record<string, DiscussionVNode>>,
  ];
  if (!ddocs.length) return null;
  return (
    <div className="space-y-2">
      <h2 className="text-lg font-semibold tracking-tight">
        <Link href="/discussion" className="hover:underline">
          讨论
        </Link>
      </h2>
      <DiscussionList data={{ ddocs, dpcount: ddocs.length, page: 1, vndict, udict }} basePath="/discussion" />
      <p className="text-right text-sm">
        <Link href="/discussion" className="hover:underline">
          更多 &gt;
        </Link>
      </p>
    </div>
  );
}

/** 一言：客户端拉 https://v1.hitokoto.cn（原版行为，失败显示提示）。
 * 文字在卡片内垂直居中（内容区给最小高度、上下留白均匀），前后各配一个
 * 淡淡的中文引号装饰（“ … ”，静态装饰、放在 Hitokoto 组件外面，不进
 * 打字机）；点击换一条与打字机行为在 Hitokoto 组件里，不动。 */
function HitokotoSection() {
  return (
    <SectionCard title="一言">
      <div className="flex min-h-16 items-center gap-1">
        <span aria-hidden className="shrink-0 self-start text-xl leading-7 text-muted-foreground/40">
          “
        </span>
        <div className="min-w-0 flex-1">
          <Hitokoto />
        </div>
        <span aria-hidden className="shrink-0 self-end text-xl leading-7 text-muted-foreground/40">
          ”
        </span>
      </div>
    </SectionCard>
  );
}

/** 收藏题目：只列标题（带题号），空时不渲染。 */
function StarredProblemsSection({ payload }: { payload: unknown }) {
  const [pdocs] = (Array.isArray(payload) ? payload : [[]]) as [ProblemDoc[]];
  if (!pdocs.length) return null;
  return (
    <SectionCard title="收藏题目">
      {pdocs.map((pdoc) => (
        <p key={pdoc.docId} className="py-1 text-sm">
          <Link href={problemPath(pdoc.pid || pdoc.docId)} className="hover:underline">
            {pdoc.pid} {pdoc.title}
          </Link>
        </p>
      ))}
    </SectionCard>
  );
}

/** 最新题目：标题 + ObjectId 时间（右侧），空时不渲染。 */
function RecentProblemsSection({ payload }: { payload: unknown }) {
  const [pdocs] = (Array.isArray(payload) ? payload : [[]]) as [ProblemDoc[]];
  if (!pdocs.length) return null;
  return (
    <SectionCard title="最新题目" href="/p">
      {pdocs.map((pdoc) => (
        <p
          key={pdoc.docId}
          className="-mx-2 flex items-baseline justify-between gap-2 rounded-md px-2 py-1 text-sm transition-colors hover:bg-accent"
        >
          <Link href={problemPath(pdoc.pid || pdoc.docId)} className="min-w-0 truncate hover:underline">
            {pdoc.title}
          </Link>
          <span className="shrink-0 text-xs text-muted-foreground">{formatRelative(objectIdTimestamp(pdoc._id ?? ''))}</span>
        </p>
      ))}
    </SectionCard>
  );
}

/** 讨论节点：复用 DiscussionNodesWidget（按 content 分组），空时不渲染。 */
function DiscussionNodesSection({ payload }: { payload: unknown }) {
  const vnodes = Array.isArray(payload) ? (payload as DiscussionVNode[]) : [];
  if (!vnodes.length) return null;
  return <DiscussionNodesWidget vnodes={vnodes} />;
}

/** 推荐：原版模板写死的站外 OJ/工具链接（1:1 照搬）。 */
function SuggestionSection() {
  const groups: { title: string; links: { label: string; href: string }[] }[] = [
    {
      title: '中文',
      links: [
        { label: 'LibreOJ', href: 'https://loj.ac/' },
        { label: '洛谷', href: 'https://www.luogu.com.cn/' },
        { label: 'UOJ', href: 'https://uoj.ac/' },
        { label: 'CometOJ', href: 'https://www.cometoj.com/' },
        { label: 'Vijos', href: 'https://vijos.org/' },
      ],
    },
    {
      title: '英文',
      links: [
        { label: 'Codeforces', href: 'https://codeforces.com/' },
        { label: 'AtCoder', href: 'https://atcoder.jp/' },
        { label: 'CodeChef', href: 'https://www.codechef.com/' },
        { label: 'SPOJ', href: 'https://www.spoj.com/' },
        { label: 'TopCoder', href: 'https://www.topcoder.com/' },
        { label: 'OnlineJudge', href: 'https://onlinejudge.org/' },
      ],
    },
    {
      title: '工具',
      links: [{ label: 'OIerDb', href: 'https://oier.baoshuo.dev/' }],
    },
  ];
  return (
    <SectionCard title="推荐">
      <ul className="space-y-3">
        {groups.map((g) => (
          <li key={g.title}>
            <h3 className="text-sm font-medium">{g.title}</h3>
            <ol className="mt-1 flex flex-wrap gap-2">
              {g.links.map((l) => (
                <li key={l.href}>
                  <a href={l.href} target="_blank" rel="noreferrer" className="text-sm text-primary hover:underline">
                    {l.label}
                  </a>
                </li>
              ))}
            </ol>
          </li>
        ))}
      </ul>
    </SectionCard>
  );
}

/** 未知 section：按原版 error.html 出错框（不静默吞掉配置错误）。 */
function UnknownSection({ name }: { name: string }) {
  return (
    <Card>
      <CardContent className="pt-6">
        <p className="text-sm text-red-600 dark:text-red-400">模板 {name} 不存在。</p>
      </CardContent>
    </Card>
  );
}

export function HomepageSection({
  name,
  payload,
  udict,
  domain,
}: {
  name: string;
  payload: unknown;
  udict: Record<string, HydroUser>;
  domain: HomepageResponse['domain'];
}) {
  switch (name) {
    case 'bulletin':
      return <BulletinSection domain={domain} />;
    case 'contest':
      return <ContestSection payload={payload} />;
    case 'homework':
      return <HomeworkSection payload={payload} />;
    case 'training':
      return <TrainingSection payload={payload} />;
    case 'ranking':
      return <RankingSection payload={payload} udict={udict} />;
    case 'discussion':
      return <DiscussionSection payload={payload} udict={udict} />;
    case 'hitokoto':
      return <HitokotoSection />;
    case 'starred_problems':
      return <StarredProblemsSection payload={payload} />;
    case 'recent_problems':
      return <RecentProblemsSection payload={payload} />;
    case 'discussion_nodes':
      return <DiscussionNodesSection payload={payload} />;
    case 'suggestion':
      return <SuggestionSection />;
    default:
      return <UnknownSection name={name} />;
  }
}
