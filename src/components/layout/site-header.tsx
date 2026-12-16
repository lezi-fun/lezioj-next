import { getSession } from '@/lib/auth';
import { PERM_EDIT_DOMAIN, PRIV_EDIT_SYSTEM, hasDomainPerm, hasPriv } from '@/lib/hydro';
import { HeaderNavigation } from './header-navigation';

export async function SiteHeader() {
  const user = await getSession();
  return (
    <HeaderNavigation
      account={user ? {
        id: user._id,
        name: user.uname,
        unread: user.unreadMsg ?? 0,
        domainAdmin: hasDomainPerm(user, PERM_EDIT_DOMAIN),
        systemAdmin: hasPriv(user, PRIV_EDIT_SYSTEM),
      } : null}
    />
  );
}

export function SiteHeaderFallback() {
  return <div className="h-16 shrink-0 border-b bg-card" aria-hidden />;
}
