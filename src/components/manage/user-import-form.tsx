'use client';

import { useState } from 'react';
import { bffFetch, HydroError, type ImportedUserDraft } from '@/lib/hydro';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/manage/confirm-dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

/**
 * 用户批量导入（`POST /manage/userimport {users, draft}`，通用 post）。
 * 输入格式（原版 `manage.ts` 的 `SystemUserImportHandler.post`）：
 * 每行 `邮箱<TAB 或逗号>用户名<TAB 或逗号>密码[<TAB 或逗号>显示名[<TAB 或逗号>额外 JSON]]`，
 * 额外 JSON 里可带 `group`（建号后加入该用户组）、`school`、`studentId`。
 * - 预览（`draft=true`）：只解析校验不建号，回 `users` 草稿与 `messages`；
 * - 提交（`draft=false`）：真正建号，`messages` 里有逐行结果与 `N users found.`。
 */
export function UserImportForm() {
  const [users, setUsers] = useState('');
  const [drafts, setDrafts] = useState<ImportedUserDraft[]>([]);
  const [messages, setMessages] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(draft: boolean) {
    setSubmitting(true);
    setError(null);
    try {
      const result = await bffFetch<{ users?: ImportedUserDraft[]; messages?: string[] }>(
        'manage/userimport',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ users, draft }),
        },
      );
      setDrafts(result.users ?? []);
      setMessages(result.messages ?? []);
    } catch (e) {
      setError(e instanceof HydroError ? e.message : '提交失败，请检查网络后重试。');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <label htmlFor="import-users" className="text-sm font-medium">
          用户（每行一个）
        </label>
        <textarea
          id="import-users"
          value={users}
          onChange={(e) => setUsers(e.target.value)}
          rows={10}
          spellCheck={false}
          placeholder={'user@example.com\tusername\tpassword\t显示名'}
          className="w-full rounded-md border bg-background px-3 py-2 font-mono text-sm"
        />
        <p className="text-xs text-muted-foreground">
          字段用 Tab 或逗号分隔：邮箱、用户名、密码、显示名（可选）、额外 JSON（可选，
          如 <code className="font-mono">{'{"group": "2026级"}'}</code>）。
          用户名 3–31 字符、密码 6–255 字符；邮箱或用户名已存在时会逐行报错。
        </p>
      </div>
      {messages.length > 0 && (
        <pre className="max-h-48 overflow-auto rounded-md bg-muted p-3 font-mono text-xs whitespace-pre-wrap">
          {messages.join('\n')}
        </pre>
      )}
      {drafts.length > 0 && (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>邮箱</TableHead>
              <TableHead>用户名</TableHead>
              <TableHead>显示名</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {drafts.map((u) => (
              <TableRow key={u.email}>
                <TableCell className="font-mono text-xs">{u.email}</TableCell>
                <TableCell>{u.username}</TableCell>
                <TableCell>{u.displayName ?? '—'}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {error && (
        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          提交失败：{error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" disabled={submitting || !users.trim()} onClick={() => submit(true)}>
          {submitting ? '处理中……' : '预览（只校验不建号）'}
        </Button>
        <ConfirmDialog
          title="确认批量建号？"
          description="这会按上面的内容真正创建账号（邮箱/用户名已存在会逐行报错跳过）。建议先点“预览”确认解析无误。"
          confirmLabel="确认提交建号"
          trigger={
            <Button disabled={submitting || !users.trim()}>
              {submitting ? '处理中……' : '提交建号'}
            </Button>
          }
          onConfirm={() => submit(false)}
        />
      </div>
    </div>
  );
}
