import { redirect } from 'next/navigation';
import { getRequestContext } from '@/lib/auth';
import { hydroFetch, HydroError, isHydroRedirect } from '@/lib/hydro';
import { problemPath } from '@/lib/navigation';
import { LoadErrorCard } from '@/components/load-error';

export const instant = false;

export default async function RandomProblemPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q } = await searchParams;
  let data;
  try {
    data = await hydroFetch<{ pid?: string | number }>(
      q ? `problem/random?q=${encodeURIComponent(q)}` : 'problem/random',
      { context: await getRequestContext() },
    );
  } catch (error) {
    return (
      <LoadErrorCard
        title="随机一题"
        message={error instanceof HydroError ? error.message : '暂时无法抽取题目。'}
        backHref="/p"
        backLabel="浏览题库"
      />
    );
  }

  if (isHydroRedirect(data)) redirect(data.url);
  if (data.pid) redirect(problemPath(data.pid));
  redirect('/p');
}
