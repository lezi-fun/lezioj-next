import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { getRequestContext } from '@/lib/auth';
import { CONTEST_RULE_TEXT, HydroError, getUserDetail, isHydroRedirect, type UserDetailResponse } from '@/lib/hydro';
import { avatarUrl } from '@/lib/avatar';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Markdown } from '@/components/markdown';

// 带 sid 取数的动态页：Cache Components 下用 instant=false 允许阻塞式动态渲染。
export const instant = false;

function formatDate(value?: string): string {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? value : d.toLocaleString('zh-CN');
}

/**
 * 用户主页：`GET /user/:uid`（Hydro `UserDetailHandler`）。
 * 字段以原版模板 `user_detail.html` 为准：
 * - 头部：头像 / 用户名 / 显示名（displayName，仅有查看私人信息权限时原版才显示，
 *   这里按 Hydro JSON 给出的字段渲染）/ 角色 / 注册时间 / 上次登录（sdoc.updateAt）；
 * - 统计：提交数 / 通过数 / 获赞题解数 / RP（缺失按原版 `|default(0)` 计 0）/ 排名；
 * - Bio（Markdown 渲染）、已通过题目、通过题目最多的 20 个标签、
 *   参加过的比赛、最近 10 条题解（仅有题解查看权限时 Hydro 才回 `psdocs`）。
 * 邮箱只在看自己的主页时显示（原版 HTML 不向他人展示邮箱文本）。
 * uid=0 或不存在时 Hydro 回 404，这里 `notFound()`。
 */
export default async function UserDetailPage({ params }: { params: Promise<{ uid: string }> }) {
  const { uid } = await params;

  let raw: unknown = null;
  let loadError: unknown = null;
  try {
    raw = await getUserDetail(uid, await getRequestContext());
  } catch (error) {
    loadError = error;
  }

  if (loadError) {
    if (loadError instanceof HydroError && loadError.status === 404) notFound();
    const message =
      loadError instanceof HydroError ? loadError.message : '用户主页加载失败，请稍后重试。';
    return (
      <div className="mx-auto max-w-3xl px-4 py-10">
        <Card>
          <CardHeader>
            <CardTitle>用户主页加载失败</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">{message}</p>
            <Button asChild variant="outline">
              <Link href="/ranking">返回排名</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (isHydroRedirect(raw)) redirect(raw.url);
  const data = raw as UserDetailResponse;
  // Hydro 正常总会回 `udoc`（不存在的用户回 404）；没回说明数据异常，按不存在处理。
  if (!data.udoc) notFound();
  const udoc = data.udoc;
  const pdocs = data.pdocs ?? [];
  const tags = data.tags ?? [];
  const tdocs = data.tdocs ?? [];
  // 题解 tab 的显隐按原版 `partials/user_detail/solution.html`：Hydro 只有
  // 查看者有 PERM_VIEW_PROBLEM_SOLUTION 时才回 `psdocs` 键；键存在即渲染
  // （含空态），键不存在（无权限）才不渲染。不能只看长度。
  const hasPsdocs = data.psdocs !== undefined;
  const psdocs = data.psdocs ?? [];
  const pdict = data.pdict ?? {};

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
        <div className="space-y-6">
          <Card>
            <CardContent className="flex flex-wrap items-center gap-4 pt-6">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={avatarUrl(udoc.avatar, 120)}
                width={120}
                height={120}
                alt={udoc.uname}
                className="rounded-full"
              />
              <div className="min-w-0">
                <h1 className="text-2xl font-bold tracking-tight">
                  {udoc.uname}
                  {udoc.displayName && (
                    <small className="ml-2 text-base font-normal text-muted-foreground">
                      （{udoc.displayName}）
                    </small>
                  )}
                </h1>
                <p className="mt-1 text-sm text-muted-foreground">
                  {udoc.role ? `角色：${udoc.role}` : ''}
                  {udoc.role ? ' · ' : ''}注册于 {formatDate(udoc.regat)}
                  {data.sdoc?.updateAt ? ` · 上次登录 ${formatDate(data.sdoc.updateAt)}` : ''}
                </p>
                {data.isSelfProfile && udoc.mail && (
                  <p className="mt-1 text-sm text-muted-foreground">邮箱：{udoc.mail}</p>
                )}
                <p className="mt-1 text-sm text-muted-foreground">
                  已通过 {udoc.nAccept ?? 0} 题，RP：{(udoc.rp ?? 0).toFixed(2)}
                  （第 {udoc.rank ?? '—'} 名）
                </p>
                {data.isSelfProfile && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button asChild size="sm" variant="outline">
                      <Link href="/home/settings/account">编辑资料</Link>
                    </Button>
                    <Button asChild size="sm" variant="outline">
                      <Link href="/home/security">安全设置</Link>
                    </Button>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>简介</CardTitle>
            </CardHeader>
            <CardContent>
              {udoc.bio ? (
                <Markdown content={udoc.bio} />
              ) : (
                <p className="text-sm text-muted-foreground">这个人很懒，什么都没写。</p>
              )}
            </CardContent>
          </Card>

          {pdocs.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>已通过的题目（{pdocs.length}）</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="columns-2 gap-6 text-sm md:columns-3">
                  {pdocs.map((pdoc) => (
                    <li key={pdoc._id} className="mb-1 break-inside-avoid">
                      <Link href={`/p/${encodeURIComponent(pdoc.pid || pdoc.docId)}`} className="hover:underline">
                        {pdoc.pid || pdoc.docId} · {pdoc.title}
                      </Link>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}

          {hasPsdocs && (
            <Card>
              <CardHeader>
                <CardTitle>最近的题解</CardTitle>
                <CardDescription>最多显示最近 10 篇题解。</CardDescription>
              </CardHeader>
              <CardContent>
                {psdocs.length === 0 ? (
                  <p className="text-sm text-muted-foreground">这个人很懒，没有写过任何题解。</p>
                ) : (
                  <ul className="space-y-2 text-sm">
                    {psdocs.map((psdoc) => {
                      const pid = String(psdoc.parentId ?? '');
                      const title = pdict[pid]?.title ?? pdict[String(psdoc.parentId)]?.title ?? pid;
                      return (
                        <li key={String(psdoc._id ?? `${pid}-${psdoc.title ?? ''}`)}>
                          <Link
                            href={`/p/${pid}/solution/${psdoc._id ?? ''}`}
                            className="hover:underline"
                          >
                            {title}
                            {psdoc.title ? ` · ${psdoc.title}` : ''}
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle>参加过的比赛</CardTitle>
            </CardHeader>
            <CardContent>
              {tdocs.length === 0 ? (
                <p className="text-sm text-muted-foreground">暂未参加比赛或作业。</p>
              ) : (
                <ul className="space-y-2 text-sm">
                  {tdocs.map((tdoc) => (
                    <li key={tdoc.docId}>
                      <Link
                        href={
                          tdoc.rule === 'homework'
                            ? `/homework/${tdoc.docId}`
                            : `/contest/${tdoc.docId}`
                        }
                        className="hover:underline"
                      >
                        {tdoc.title ?? `比赛 ${tdoc.docId}`}
                      </Link>
                      {tdoc.rule ? (
                        <span className="ml-2 text-muted-foreground">
                          （{CONTEST_RULE_TEXT[tdoc.rule] ?? tdoc.rule}）
                        </span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>统计</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-3 gap-4 text-center">
              <div>
                <div className="text-xl font-bold">{udoc.nSubmit ?? 0}</div>
                <div className="text-xs text-muted-foreground">提交</div>
              </div>
              <div>
                <div className="text-xl font-bold">{udoc.nAccept ?? 0}</div>
                <div className="text-xs text-muted-foreground">通过</div>
              </div>
              <div>
                <div className="text-xl font-bold">{udoc.nLiked ?? 0}</div>
                <div className="text-xs text-muted-foreground">题解获赞</div>
              </div>
            </CardContent>
          </Card>

          {tags.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>通过题目的标签</CardTitle>
              </CardHeader>
              <CardContent>
                <dl className="space-y-1 text-sm">
                  {tags.map(([tag, count]) => (
                    <div key={tag} className="flex justify-between gap-2">
                      <dt className="text-muted-foreground">{tag}</dt>
                      <dd className="font-mono">{count}</dd>
                    </div>
                  ))}
                </dl>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
