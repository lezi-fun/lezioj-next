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
 * 确认弹窗（管理后台写操作共用）：点确认后调 `onConfirm`。
 * 危险操作（删题、删角色、删用户组、跑脚本、改默认权限）一律先弹这个框，
 * 再发 BFF POST；重启 / 改原始配置 / 踢出域成员则走 `DangerousAction`
 *（确认后不实交，须在测试域验证后才启用）。
 */
export function ConfirmDialog({
  title,
  description,
  confirmLabel = '确认执行',
  trigger,
  onConfirm,
}: {
  title: string;
  description: ReactNode;
  confirmLabel?: string;
  trigger: ReactNode;
  onConfirm: () => void | Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);

  async function handleConfirm() {
    setConfirming(true);
    try {
      await onConfirm();
      setOpen(false);
    } finally {
      setConfirming(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)} disabled={confirming}>
            取消
          </Button>
          <Button variant="destructive" onClick={handleConfirm} disabled={confirming}>
            {confirming ? '执行中……' : confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
