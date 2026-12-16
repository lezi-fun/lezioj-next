import { HomeSearch } from '@/components/home-search';
import { redirect } from 'next/navigation';
import { getRequestContext } from '@/lib/auth';
import { HydroError, getHomepage, isHydroRedirect } from '@/lib/hydro';
import { LoadErrorCard } from '@/components/load-error';
import { HomepageSection } from '@/components/homepage-sections';

// 带 sid 取数的动态页：Cache Components 下用 instant=false 允许阻塞式动态渲染。
export const instant = false;

/**
 * 首页在题库快捷入口下方保留站点配置的栏目。
 *
 * 数据：`GET /`（Hydro `HomeHandler.get`），栏目与顺序由
 * `hydrooj.homepage` 配置驱动（本站实测两栏 9/3）；各栏目按
 * `partials/homepage/*.html` 渲染，空栏目不显示（原版守卫），未知
 * section 名出错误框。Hydro 不可达时显示加载失败卡片，不回退到占位页。
 * 宽度映射（原版 Foundation 12 栏 → Tailwind 4 栏）：9→3、3→1，其余整行。
 */
function columnSpanClass(width: number): string {
  if (width === 9) return 'lg:col-span-3';
  if (width === 3) return 'lg:col-span-1';
  return 'lg:col-span-4';
}

export default async function HomePage() {
  const context = await getRequestContext();
  let raw: unknown = null;
  let loadError: unknown = null;
  try {
    raw = await getHomepage(context);
  } catch (error) {
    loadError = error;
  }

  if (loadError) {
    const message =
      loadError instanceof HydroError ? loadError.message : '首页加载失败，请稍后重试。';
    return (
      <div className="mx-auto max-w-6xl px-4 py-6">
        <HomeSearch />
        <LoadErrorCard
          title="首页栏目暂时不可用"
          message={message}
          backHref="/wiki"
          backLabel="查看帮助"
        />
      </div>
    );
  }

  if (isHydroRedirect(raw)) redirect(raw.url);
  const data = raw as Awaited<ReturnType<typeof getHomepage>>;
  const contents = data.contents ?? [];
  const udict = data.udict ?? {};
  const domain = data.domain;

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:py-8">
      <HomeSearch />
      <div className="grid gap-6 lg:grid-cols-4">
        {contents.map((column, ci) => (
          <div key={ci} className={`min-w-0 space-y-6 ${columnSpanClass(column.width)}`}>
            {column.sections.map(([name, payload], si) => (
              <HomepageSection
                key={`${name}-${si}`}
                name={name}
                payload={payload}
                udict={udict}
                domain={domain}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
