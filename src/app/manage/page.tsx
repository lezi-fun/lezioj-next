import { redirect } from 'next/navigation';

/**
 * 管理后台入口：原版 `SystemMainHandler.get` 直接重定向到 `/manage/dashboard`。
 */
export default function ManagePage() {
  redirect('/manage/dashboard');
}
