'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';

const tabs = [
  ['/home/settings/preference', '偏好设置'],
  ['/home/settings/account', '个人资料'],
  ['/home/settings/domain', '域内资料'],
  ['/home/security', '安全设置'],
  ['/home/domain', '我的域'],
  ['/home/messages', '站内消息'],
];

export function SettingsNavigation() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="个人设置"
      className="mb-5 grid grid-cols-3 gap-1 rounded-xl border bg-card p-1.5 sm:grid-cols-6"
    >
      {tabs.map(([href, label]) => (
        <Link
          key={href}
          href={href}
          prefetch={false}
          aria-current={pathname === href ? 'page' : undefined}
          className={cn(
            'rounded-lg py-2.5 text-center text-sm font-medium hover:bg-muted',
            pathname === href ? 'bg-accent text-primary' : 'text-muted-foreground',
          )}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
