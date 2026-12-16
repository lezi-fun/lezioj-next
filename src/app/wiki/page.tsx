import Link from 'next/link';
import { ChevronDown, ArrowRight } from 'lucide-react';
import { Card } from '@/components/ui/card';

const questions = [
  {
    title: '怎样查找题目？',
    answer:
      '在题库输入题号或标题，结果会自动更新。点击题目旁的标签，可以继续查找同类题目。搜索条件保存在网址里，复制链接就能分享。',
    href: '/p',
    label: '打开题库',
  },
  {
    title: '怎样提交代码？',
    answer:
      '登录后进入题面，选择「提交代码」，再选择语言并输入代码。提交后根据比赛规则进入判题记录、比赛题目列表或作业详情。请在关闭编辑器前保存自己的代码。',
    href: '/record',
    label: '查看提交记录',
  },
  {
    title: 'AC、WA、TLE 和其他判题结果是什么意思？',
    answer:
      'AC 表示通过，WA 表示答案错误。TLE 和 MLE 分别表示超出时间和内存限制。CE 表示编译错误，RE 表示运行错误。点击记录中的状态可以查看允许公开的测试点和错误信息。',
    href: '/record',
    label: '查看判题结果',
  },
  {
    title: '比赛和作业中的提交会计入成绩吗？',
    answer:
      '先报名比赛或领取作业，再从对应的题目列表进入。在题库中单独打开同一道题属于普通练习。限时比赛可能从首次进入题目列表开始计时，请先阅读比赛说明。',
    href: '/contest',
    label: '浏览比赛',
  },
  {
    title: '怎样参加训练或提问？',
    answer:
      '加入训练后，按章节完成前置题目来解锁后续内容。关于某道题的问题，可以从题面点击「讨论」，进入对应节点后发帖。发帖需要相应权限。',
    href: '/training',
    label: '浏览训练',
  },
  {
    title: '在哪里修改资料、密码和默认语言？',
    answer:
      '点击右上角的个人菜单，打开「个人设置」。在偏好设置中选择默认代码语言，在个人资料中修改头像，在安全设置中修改密码或管理登录会话。',
    href: '/home/settings/preference',
    label: '打开个人设置',
  },
];

export default function WikiPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="mb-6 text-2xl font-bold tracking-tight">使用帮助</h1>
      <Card className="divide-y px-5 sm:px-7">
        {questions.map(({ title, answer, href, label }) => (
          <details key={title} className="group">
            <summary className="flex list-none items-center justify-between gap-3 py-5 font-medium [&::-webkit-details-marker]:hidden">
              {title}
              <ChevronDown
                size={17}
                aria-hidden
                className="shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
              />
            </summary>
            <p className="text-sm leading-7 text-muted-foreground">{answer}</p>
            <Link
              href={href}
              prefetch={false}
              className="my-4 inline-flex items-center gap-2 text-sm font-semibold text-primary"
            >
              {label}
              <ArrowRight size={16} aria-hidden />
            </Link>
          </details>
        ))}
      </Card>
    </div>
  );
}
