/**
 * 把 `node_modules/monaco-editor/min/vs` 拷进 `public/monaco/<版本>/vs`，
 * 供编辑器同源自托管（见 `src/lib/monaco.ts` 的说明）。
 *
 * - 版本号的唯一来源是 `src/lib/monaco.ts` 的 `MONACO_VERSION`；
 *   与已装 `monaco-editor` 版本不一致时直接报错（升级时两边同步改）。
 * - 目标目录已存在且版本标记一致时跳过（`predev` 每次启动都跑，
 *   不重复拷 18MB）；否则清掉整个 `public/monaco` 重拷，避免旧版残留。
 * - 输出进 `public/`、不进 git（`.gitignore` 有 `/public/monaco/`）；
 *   OJ 机部署时 `npm run build` 会先跑 `prebuild` 自动生成，再随
 *   `public/` 一起拷进 standalone。
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const monacoLib = join(root, 'src', 'lib', 'monaco.ts');
const match = readFileSync(monacoLib, 'utf8').match(/MONACO_VERSION\s*=\s*'([^']+)'/);
if (!match) {
  console.error('copy-monaco-vs: 无法从 src/lib/monaco.ts 读到 MONACO_VERSION');
  process.exit(1);
}
const version = match[1];
const installed = JSON.parse(readFileSync(join(root, 'node_modules', 'monaco-editor', 'package.json'), 'utf8')).version;
if (installed !== version) {
  console.error(
    `copy-monaco-vs: 版本不一致：src/lib/monaco.ts 写的是 ${version}，已装 monaco-editor 是 ${installed}。请同步改 MONACO_VERSION 后再构建。`,
  );
  process.exit(1);
}

const src = join(root, 'node_modules', 'monaco-editor', 'min', 'vs');
const destDir = join(root, 'public', 'monaco', version);
const dest = join(destDir, 'vs');
const marker = join(destDir, '.version');
if (existsSync(marker) && readFileSync(marker, 'utf8').trim() === version && existsSync(join(dest, 'loader.js'))) {
  console.log(`copy-monaco-vs: public/monaco/${version}/vs 已存在，跳过。`);
  process.exit(0);
}

rmSync(join(root, 'public', 'monaco'), { recursive: true, force: true });
mkdirSync(dest, { recursive: true });
const copyRecursive = (from, to) => {
  mkdirSync(to, { recursive: true });
  for (const entry of readdirSync(from)) {
    const f = join(from, entry);
    const t = join(to, entry);
    if (statSync(f).isDirectory()) copyRecursive(f, t);
    else copyFileSync(f, t);
  }
};
copyRecursive(src, dest);
writeFileSync(marker, `${version}\n`);
console.log(`copy-monaco-vs: 已拷 monaco-editor@${version} 的 vs/ 到 public/monaco/${version}/vs。`);
