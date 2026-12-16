import { redirect } from 'next/navigation';
import { domainPath } from '@/lib/navigation';

export const instant = false;

export default async function DomainPage({ searchParams }: { searchParams: Promise<{ domainId?: string }> }) {
  const { domainId } = await searchParams;
  redirect(domainPath('dashboard', domainId));
}
