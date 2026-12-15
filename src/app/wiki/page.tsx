import { PlaceholderPage } from '@/components/placeholder';

export default function WikiPage() {
  return (
    <PlaceholderPage
      title="帮助"
      hydroPage="wiki_help（/wiki）"
      description="帮助文档（Wiki），待 BFF getWikiHelp 适配后实现。"
      backHref="/"
      backLabel="返回首页"
    />
  );
}
