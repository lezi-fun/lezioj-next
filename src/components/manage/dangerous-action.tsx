'use client';

import { useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';

/**
 * 危险操作按钮（重启服务、改系统原始配置、踢出域成员）：
 * 按任务要求只做确认弹窗 + 权限校验，**不在无测试域的情况下实交**。
 *
 * 行为：点按钮 → 弹确认框（写明后果与原版行为）→ 点确认后不发任何请求，
 * 只显示“已确认、待测试域验证”的提示，并注明对应的 Hydro 接线
 * （`hydro.ts` 里的函数名与 POST 路径），待 OJ 机测试域验证通过后再启用。
 * 页面级权限已由服务端把关（无权限时页面直接展示权限说明，不渲染此按钮）。
 */
export function DangerousAction({
  label,
  confirmTitle,
  confirmDescription,
  hydroRef,
  triggerVariant = 'destructive',
}: {
  label: string;
  confirmTitle: string;
  confirmDescription: ReactNode;
  /** 对应的 Hydro 接线（函数名 + POST 路径），供测试域验证时对照启用。 */
  hydroRef: string;
  triggerVariant?: 'destructive' | 'outline';
}) {
  const [open, setOpen] = useState(false);
  const [staged, setStaged] = useState(false);

  return (
    <div className="space-y-2">
      <Dialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) setStaged(false);
        }}
      >
        <DialogTrigger asChild>
          <Button variant={triggerVariant}>{label}</Button>
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{confirmTitle}</DialogTitle>
            <DialogDescription>{confirmDescription}</DialogDescription>
          </DialogHeader>
          <p className="rounded-md bg-amber-500/10 px-3 py-2 text-sm text-amber-800 dark:text-amber-200">
            此操作尚未接通测试域：确认后不会向 Hydro 发送请求，待 OJ 机测试域验证通过后再启用。
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              取消
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                setStaged(true);
                setOpen(false);
              }}
            >
              我已知晓，确认此操作
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {staged && (
        <p role="status" className="rounded-md bg-amber-500/10 px-3 py-2 text-sm">
          已确认「{label}」，但按安全要求未向 Hydro 发送请求。接线已预留（{hydroRef}），
          请在 OJ 机测试域验证通过后启用。
        </p>
      )}
    </div>
  );
}
