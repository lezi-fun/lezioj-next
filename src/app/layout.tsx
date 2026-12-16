import type { Metadata } from 'next';
import { Suspense, type ReactNode } from 'react';
import { Geist, Geist_Mono } from 'next/font/google';
import './globals.css';
import './motion.css';
// 题面渲染的全局样式：KaTeX 公式 + PrismJS 代码高亮（与 Hydro 原版同款，
// prism-vs 主题无独立 npm 包，用 Prism 默认主题 prism.css）。
import 'katex/dist/katex.min.css';
import 'prismjs/themes/prism.css';
import { ThemeProvider } from '@/components/theme-provider';
import { PageTransition } from '@/components/page-transition';
import { SiteHeader, SiteHeaderFallback } from '@/components/layout/site-header';
import { SiteFooter } from '@/components/layout/site-footer';

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

export const metadata: Metadata = {
  title: '乐子OJ',
  icons: { icon: '/favicon.ico?v=lezi', apple: '/apple-icon.png' },
  description: '乐子OJ —— 在线编程练习、算法训练与比赛平台',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="zh-CN"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">
        <ThemeProvider>
          {/* SiteHeader 是 async 服务端组件（调 getSession 取 sid），
              必须包在 Suspense 里，否则静态页预渲染会失败；
              fallback 先按游客渲染，会话返回后流式替换。 */}
          <Suspense fallback={<SiteHeaderFallback />}>
            <SiteHeader />
          </Suspense>
          <main id="main" className="min-w-0 flex-1 overflow-x-clip">
            <Suspense fallback={null}>
              <PageTransition />
            </Suspense>
            <div id="page-content">{children}</div>
          </main>
          <SiteFooter />
        </ThemeProvider>
      </body>
    </html>
  );
}
