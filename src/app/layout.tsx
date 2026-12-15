import type { Metadata } from 'next';
import { Suspense, type ReactNode } from 'react';
import { Geist, Geist_Mono } from 'next/font/google';
import './globals.css';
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
  description: '乐子OJ —— 前端重写中（Next.js 16.4.6 + React 19.3，后端 Hydro 5.1.0）',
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
          <main className="flex-1">
            <PageTransition>{children}</PageTransition>
          </main>
          <SiteFooter />
        </ThemeProvider>
      </body>
    </html>
  );
}
