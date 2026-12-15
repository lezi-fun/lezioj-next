import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { getRequestContext, getSession } from '@/lib/auth';
import {
  HydroError,
  PERM_EDIT_CONTEST,
  getAlphabeticId,
  getContestClarification,
  hasDomainPerm,
  isHydroRedirect,
  type ContestClarificationResponse,
} from '@/lib/hydro';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Markdown } from '@/components/markdown';
import { LoadErrorCard } from '@/components/load-error';
import { PermissionDenied } from '@/components/manage/permission-denied';
import { ClarificationBroadcastForm, ClarificationReplyForm } from '@/components/contest/contest-clarification-forms';

// 带 sid 取数的动态页：Cache Components 下用 instant=false 允许阻塞式动态渲染。
export const instant = false;

export default async function ContestClarificationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: tid } = await params;
  const session = await getSession();

  let raw: unknown = null;
  let loadError: unknown = null;
  try {
    raw = await getContestClarification(tid, await getRequestContext());
  } catch (error) {
    loadError = error;
  }

  if (loadError) {
    if (loadError instanceof HydroError && loadError.status === 404) notFound();
    if (loadError instanceof HydroError && (loadError.status === 401 || loadError.status === 403)) {
      return (
        <PermissionDenied
          title="澄清管理"
          hydroPage="contest_clarification（/contest/:tid/clarification）"
          requirement="题主或 PERM_EDIT_CONTEST（bit 50）"
          backHref={`/contest/${tid}`}
          backLabel="返回比赛详情"
        />
      );
    }
    const message = loadError instanceof HydroError ? loadError.message : '澄清列表加载失败，请稍后重试。';
    return <LoadErrorCard title="澄清管理" message={message} backHref={`/contest/${tid}`} backLabel="返回比赛详情" />;
  }

  if (isHydroRedirect(raw)) redirect(raw.url);
  const data = raw as ContestClarificationResponse;
  const tdoc = data.tdoc;
  if (!tdoc) {
    return <LoadErrorCard title="澄清管理" message="Hydro 未返回比赛数据，请稍后重试。" backHref={`/contest/${tid}`} backLabel="返回比赛详情" />;
  }

  const isOwner = session !== null && tdoc.owner !== undefined && session._id === tdoc.owner;
  if (!isOwner && !hasDomainPerm(session, PERM_EDIT_CONTEST)) {
    return (
      <PermissionDenied
        title="澄清管理"
        hydroPage="contest_clarification（/contest/:tid/clarification）"
        requirement="题主或 PERM_EDIT_CONTEST（bit 50）"
        backHref={`/contest/${tid}`}
        backLabel="返回比赛详情"
      />
    );
  }

  const tcdocs = data.tcdocs ?? [];
  const pdict = data.pdict ?? {};
  const udict = data.udict ?? {};
  const titles: Record<string, string> = {};
  for (const [pid, pdoc] of Object.entries(pdict)) titles[pid] = pdoc.title;

  function subjectText(subject: number): string {
    if (subject === 0) return '综合问题';
    if (subject === -1) return '技术问题';
    const index = (tdoc.pids ?? []).indexOf(subject);
    const letter = index >= 0 ? `${getAlphabeticId(index)}. ` : '';
    return `${letter}${titles[String(subject)] ?? `题目 ${subject}`}`;
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight">澄清管理：{tdoc.title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          选手在题目列表页发的澄清（原版 `contest_clarification.html`）。回复后提问者会收到站内信提醒。
        </p>
      </div>

      <div className="mb-6 flex flex-wrap gap-2 text-sm">
        <Link href={`/contest/${tdoc.docId}/manage`} className="rounded-md border px-3 py-1.5 hover:bg-muted">
          比赛管理
        </Link>
        <Link href={`/contest/${tdoc.docId}`} className="rounded-md border px-3 py-1.5 hover:bg-muted">
          返回比赛详情
        </Link>
      </div>

      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>广播澄清</CardTitle>
          </CardHeader>
          <CardContent>
            <ClarificationBroadcastForm tid={tdoc.docId} tdoc={tdoc} problemTitles={titles} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>澄清列表（{tcdocs.length} 条）</CardTitle>
          </CardHeader>
          <CardContent>
            {tcdocs.length === 0 ? (
              <p className="py-4 text-center text-sm text-muted-foreground">暂无澄清。</p>
            ) : (
              <ul className="space-y-6">
                {tcdocs.map((tcdoc) => {
                  const user = udict[String(tcdoc.owner)];
                  const replies = tcdoc.reply ?? [];
                  return (
                    <li key={tcdoc._id} className="border-b pb-6 last:border-b-0 last:pb-0">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
                        <span className="font-medium text-foreground">{subjectText(tcdoc.subject ?? 0)}</span>
                        <span>
                          {user ? (
                            <Link href={`/user/${user._id}`} className="hover:underline">
                              {user.uname}
                            </Link>
                          ) : (
                            `用户 ${tcdoc.owner}`
                          )}
                        </span>
                      </div>
                      <div className="mt-2 text-sm">
                        <Markdown content={tcdoc.content} />
                      </div>
                      {replies.length > 0 ? (
                        <ul className="mt-3 space-y-2 border-l-2 pl-4">
                          {replies.map((reply) => {
                            const replyUser = udict[String(reply.owner)];
                            return (
                              <li key={reply._id} className="text-sm">
                                <span className="text-muted-foreground">
                                  {replyUser ? (
                                    <Link href={`/user/${replyUser._id}`} className="hover:underline">
                                      {replyUser.uname}
                                    </Link>
                                  ) : (
                                    `用户 ${reply.owner}`
                                  )}
                                  （裁判回复）：
                                </span>{' '}
                                <Markdown content={reply.content} />
                              </li>
                            );
                          })}
                        </ul>
                      ) : null}
                      <div className="mt-3">
                        <ClarificationReplyForm tid={tdoc.docId} did={tcdoc._id} />
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
