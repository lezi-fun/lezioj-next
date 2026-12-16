// next build 的 standalone 输出默认不包含这两个目录，npm start 直接从该目录运行。
import { cpSync } from 'node:fs';
import { resolve } from 'node:path';

for (const dir of ['public', '.next/static']) {
  cpSync(resolve(dir), resolve('.next/standalone', dir), { recursive: true });
}
