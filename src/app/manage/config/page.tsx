import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getRequestContext, getSession } from '@/lib/auth';
import {
  HydroError,
  PRIV_EDIT_SYSTEM,
  getManageConfig,
  hasPriv,
  isHydroRedirect,
  type ManageConfigResponse,
} from '@/lib/hydro';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ManageConfigForm } from '@/components/manage/config-form';
import { buildConfigGlossary } from '@/lib/config-glossary';
import { PermissionDenied } from '@/components/manage/permission-denied';

// 带 sid 取数的动态页：Cache Components 下用 instant=false 允许阻塞式动态渲染。
export const instant = false;

/**
 * 系统原始配置：`GET /manage/config`（`SystemConfigHandler`，需 sudo）。
 * 回 `{schema, value}`：value 是当前配置的 YAML 文本，secret 项已被替换成
 * `[hidden]`。保存（`POST /manage/config {value}`）是危险操作，
 * 本批只做确认弹窗 + 权限校验，不在无测试域的情况下实交。
 */
export default async function ManageConfigPage() {
  const session = await getSession();
  if (!session) redirect('/login?redirect=%2Fmanage%2Fconfig');
  if (!hasPriv(session, PRIV_EDIT_SYSTEM)) {
    return (
      <PermissionDenied
        title="系统原始配置"
        hydroPage="manage_config（/manage/config）"
        requirement="PRIV_EDIT_SYSTEM（仅 root）"
        backHref="/manage/dashboard"
        backLabel="返回仪表盘"
      />
    );
  }

  let raw: unknown = null;
  let loadError: unknown = null;
  try {
    raw = await getManageConfig(await getRequestContext());
  } catch (error) {
    loadError = error;
  }

  if (loadError) {
    const message =
      loadError instanceof HydroError ? loadError.message : '系统配置加载失败，请稍后重试。';
    const forbidden =
      loadError instanceof HydroError && (loadError.status === 403 || loadError.status === 401);
    if (forbidden) {
      return (
        <PermissionDenied
          title="系统原始配置"
          hydroPage="manage_config（/manage/config）"
          requirement="PRIV_EDIT_SYSTEM（仅 root）"
          backHref="/manage/dashboard"
          backLabel="返回仪表盘"
        />
      );
    }
    return (
      <Card>
        <CardHeader>
          <CardTitle>系统原始配置</CardTitle>
          <CardDescription>对应 Hydro 原版：manage_config（/manage/config）</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">{message}</p>
          <Button asChild variant="outline">
            <Link href="/manage/dashboard">返回仪表盘</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (isHydroRedirect(raw)) redirect(raw.url);
  const data = raw as ManageConfigResponse;
  // 翻译词汇表：把 YAML 里的每个配置键翻成中文逐项说明（见 lib/config-glossary.ts）。
  const glossary = buildConfigGlossary(data.value ?? '', data.schema);

  return (
    <Card>
      <CardHeader>
        <CardTitle>系统原始配置</CardTitle>
        <CardDescription>
          对应 Hydro 原版：manage_config（/manage/config）· 需 sudo · 保存为危险操作，暂不实交
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ManageConfigForm value={data.value ?? ''} glossary={glossary} />
      </CardContent>
    </Card>
  );
}
