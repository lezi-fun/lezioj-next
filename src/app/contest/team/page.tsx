import { redirect } from 'next/navigation';
import { getRequestContext, getSession } from '@/lib/auth';
import {
  HydroError,
  getContestTeam,
  isHydroRedirect,
  type ContestTeamResponse,
} from '@/lib/hydro';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { LoadErrorCard } from '@/components/load-error';
import { TeamCard, TeamCreateForm, TeamInviteActions } from '@/components/contest/team-forms';

// 带 sid 取数的动态页：Cache Components 下用 instant=false 允许阻塞式动态渲染。
export const instant = false;

export default async function ContestTeamPage() {
  const session = await getSession();
  // 队伍页要求 PRIV_USER_PROFILE（即登录），见 ContestTeamHandler.prepare。
  if (!session) redirect('/login?redirect=%2Fcontest%2Fteam');

  let raw: unknown = null;
  let loadError: unknown = null;
  try {
    raw = await getContestTeam(await getRequestContext());
  } catch (error) {
    loadError = error;
  }

  if (loadError) {
    const message =
      loadError instanceof HydroError ? loadError.message : '队伍加载失败，请稍后重试。';
    return <LoadErrorCard title="我的队伍" message={message} backHref="/contest" backLabel="返回比赛列表" />;
  }

  if (isHydroRedirect(raw)) redirect(raw.url);
  const data = raw as ContestTeamResponse;
  const mine = data.mine ?? [];
  const invites = data.invites ?? [];
  const udict = data.udict ?? {};

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="mb-6 text-2xl font-bold tracking-tight">我的队伍</h1>
      <p className="mb-6 text-sm text-muted-foreground">
        队伍用于组队参赛：允许组队的比赛报名时可选队伍参赛。
      </p>

      <Card className="mb-6">
        <CardHeader>
          <CardTitle>创建队伍</CardTitle>
        </CardHeader>
        <CardContent>
          <TeamCreateForm />
        </CardContent>
      </Card>

      {invites.length > 0 ? (
        <Card className="mb-6">
          <CardHeader>
            <CardTitle>收到的邀请</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {invites.map((team) => (
              <TeamInviteActions key={team._id} team={team} />
            ))}
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>我所在的队伍</CardTitle>
          <CardDescription>改名、邀请队员、离队都在这里操作。</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {mine.length === 0 ? (
            <p className="text-sm text-muted-foreground">你还没有加入任何队伍。</p>
          ) : (
            mine.map((team) => (
              <TeamCard key={team._id} team={team} udict={udict} sessionUid={session._id} />
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
