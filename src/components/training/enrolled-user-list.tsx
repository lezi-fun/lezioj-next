'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { avatarUrl } from '@/lib/avatar';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';

export interface EnrolledUserEntry {
  uid: number;
  uname: string;
  displayName?: string;
  avatar?: string;
}

export interface EnrolledUserGroup {
  name?: string;
  uids?: number[];
}

/**
 * 训练已报名用户列表（`training_detail.html:7-38` 1:1）。
 *
 * - 仅 `udict` 非空时渲染（由调用方控制；Hydro 只在登录且
 *   `training.enrolled-users` 开时下发 `udict`，见 `handler/training.ts:108`）。
 * - 每行：头像 + 名，点用户切 `?uid=` 看他人进度；无 `uid` 参数时自己的行高亮
 *   （原版：`(query.uid or user._id) == uid`）。
 * - 有 `PERM_VIEW_USER_PRIVATE_INFO` 且 displayName 与 uname 不同时显示
 *   `displayName (uname)`，否则只显示 uname（原版同款分档）。
 * - 分组下拉与用户名搜索框的过滤语义与原版 `training_detail` 的 JS 一致：
 *   名字/显示名含搜索串（忽略大小写）且在所选分组内；搜索串恰好等于某 uid 时
 *   该行无视分组过滤直接显示；回车且仅剩一行可见时跳到那人。
 */
export function EnrolledUserList({
  tid,
  users,
  groups,
  currentUid,
  ownUid,
  canViewPrivateInfo,
}: {
  tid: string;
  users: EnrolledUserEntry[];
  groups: EnrolledUserGroup[];
  /** `?uid=` 参数；缺失时按自己的 uid 高亮。 */
  currentUid?: number;
  ownUid: number | null;
  canViewPrivateInfo: boolean;
}) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState('all');
  const activeUid = currentUid ?? ownUid ?? undefined;

  const visible = useMemo(() => {
    const q = query.toLowerCase();
    const groupUids = group === 'all' ? null : (groups.find((g) => (g.uids ?? []).join(',') === group)?.uids ?? []);
    return users.filter((u) => {
      const nameMatch =
        q === '' ||
        u.uname.toLowerCase().includes(q) ||
        (u.displayName ?? '').toLowerCase().includes(q);
      const groupMatch = groupUids === null || groupUids.includes(u.uid);
      // 原版：`u === g` 时无视分组过滤（`enroll_user_menu` 的 toggle 条件）。
      const uidMatch = q !== '' && String(u.uid) === q;
      return (nameMatch && groupMatch) || uidMatch;
    });
  }, [users, groups, query, group]);

  function submitSearch(e: React.FormEvent) {
    e.preventDefault();
    if (visible.length === 1) router.push(`/training/${tid}?uid=${visible[0].uid}`);
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>已报名用户</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <form onSubmit={submitSearch} className="space-y-2">
          {groups.length > 0 ? (
            <select
              name="group"
              value={group}
              onChange={(e) => setGroup(e.target.value)}
              aria-label="按分组筛选"
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            >
              <option value="all">全部</option>
              {groups.map((g, index) => (
                <option key={`${index}-${g.name ?? ''}`} value={(g.uids ?? []).join(',')}>
                  {g.name ?? '未命名分组'}
                </option>
              ))}
            </select>
          ) : null}
          <Input
            name="uid"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="选择用户"
            aria-label="按用户名搜索"
          />
        </form>
        {visible.length === 0 ? (
          <p className="text-sm text-muted-foreground">没有匹配的用户。</p>
        ) : (
          <ul className="space-y-1">
            {visible.map((u) => {
              const label =
                canViewPrivateInfo && u.displayName && u.displayName !== u.uname
                  ? `${u.displayName} (${u.uname})`
                  : u.uname;
              const active = activeUid !== undefined && activeUid === u.uid;
              return (
                <li key={u.uid}>
                  <Link
                    href={`/training/${tid}?uid=${u.uid}`}
                    aria-current={active ? 'true' : undefined}
                    className={`flex items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-muted ${
                      active ? 'bg-muted font-medium' : ''
                    }`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={avatarUrl(u.avatar, 40)}
                      width={20}
                      height={20}
                      alt={u.uname}
                      loading="lazy"
                      className="rounded-full"
                    />
                    <span className="min-w-0 truncate">{label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
