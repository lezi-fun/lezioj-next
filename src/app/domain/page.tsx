import { redirect } from 'next/navigation';

/**
 * 域管理入口：跳到域仪表盘（原版域管理首页就是 `domain_dashboard`）。
 */
export default function DomainPage() {
  redirect('/domain/dashboard');
}
