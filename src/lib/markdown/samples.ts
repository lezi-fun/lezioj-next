/**
 * 样例输入输出配对（对齐原版 `highlighter.page.ts` 的 runHighlight）。
 *
 * 题面 Markdown 里的 ```inputN / ```outputN 围栏块经渲染器输出为
 * `<pre><code class="language-inputN">…`（inputN/outputN 没有 Prism
 * 语法，内容是转义纯文本）。原版在浏览器里找到 language-inputN 的块，
 * 再找同号的 pre.language-outputN，把两者包进一个 row、分别在前面插
 * `<h2>输入数据 N</h2>` / `<h2>输出数据 N</h2>`（各占 medium-6 columns，
 * 即桌面两列）。本实现在服务端对渲染后的 HTML 字符串做同一变换，
 * 于是 SSR 里直接就是配对好的结构，不闪。
 *
 * 只有 inputN 与同号 outputN 都出现时才配对；单号只有一边时按普通
 * 代码块原样显示，不崩。配对不要求两块相邻：output 块在哪里都能被
 * 找到并挪到 input 块旁边（与原版在整个容器里 find 一致）；两块之间
 * 的其他内容留在原地。
 *
 * Copy 按钮：原版来自 Prism toolbar 的 copy-to-clipboard；新版没引
 * 该插件，配对后的每块右上角放一个 `<button data-copy>`，点击由
 * `SampleCopyScope` 在客户端接管（复制同一块里 pre code 的纯文本）。
 *
 * “填充到自测”没有做：原版点后 dispatch SCRATCHPAD_PRETEST_DATA_CHANGE
 * 把输入填进自测输入框，但新版题目页没有自测输入框（SubmitForm 只有
 * 语言 + 代码 + 提交），不硬造一个不存在的框；只做 Copy。
 *
 * 本函数是纯字符串变换，注入的都是固定静态片段 + 渲染器已转义过的
 * 代码块原文，不引入新的 XSS 面。
 */

const SAMPLE_PRE_RE =
  /<pre><code class="language-(input|output)([0-9]+)">([\s\S]*?)<\/code><\/pre>/g;

interface SampleMatch {
  start: number;
  end: number;
  type: 'input' | 'output';
  id: number;
  pre: string;
}

function sampleColumn(title: string, pre: string): string {
  return (
    `<div class="sample-column min-w-0"><h2>${title}</h2>` +
    `<div class="sample-block relative">` +
    `<button type="button" data-copy class="sample-copy-btn">Copy</button>${pre}</div></div>`
  );
}

export function pairSampleBlocks(html: string): string {
  const matches: SampleMatch[] = [];
  for (const m of html.matchAll(SAMPLE_PRE_RE)) {
    matches.push({
      start: m.index ?? 0,
      end: (m.index ?? 0) + m[0].length,
      type: m[1] as 'input' | 'output',
      id: Number(m[2]),
      pre: m[0],
    });
  }
  if (!matches.some((x) => x.type === 'input')) return html;

  // 第一遍：每个 input 按出现顺序认领第一个未被认领的同号 output。
  const outputsById = new Map<number, number[]>();
  matches.forEach((x, i) => {
    if (x.type === 'output') {
      const arr = outputsById.get(x.id) ?? [];
      arr.push(i);
      outputsById.set(x.id, arr);
    }
  });
  const claimedBy = new Map<number, number>(); // input 下标 -> output 下标
  const claimedOutputs = new Set<number>();
  for (let i = 0; i < matches.length; i++) {
    const x = matches[i];
    if (x.type !== 'input') continue;
    const oi = (outputsById.get(x.id) ?? []).find((j) => !claimedOutputs.has(j));
    if (oi !== undefined) {
      claimedBy.set(i, oi);
      claimedOutputs.add(oi);
    }
  }
  if (claimedBy.size === 0) return html;

  // 第二遍：按原文顺序重建；配对的 input 处输出整行，被挪走的 output
  // 处只保留它前面的正文；未配对的块原样保留。
  let out = '';
  let pos = 0;
  for (let i = 0; i < matches.length; i++) {
    const x = matches[i];
    if (x.type === 'output' && claimedOutputs.has(i)) {
      out += html.slice(pos, x.start);
      pos = x.end;
      continue;
    }
    if (x.type === 'input' && claimedBy.has(i)) {
      const y = matches[claimedBy.get(i)!];
      out += html.slice(pos, x.start);
      out +=
        `<div class="sample-group">` +
        `<div class="sample-group-title">样例 ${x.id}</div>` +
        `<div class="sample-row grid gap-4 md:grid-cols-2">` +
        sampleColumn(`输入数据 ${x.id}`, x.pre) +
        sampleColumn(`输出数据 ${y.id}`, y.pre) +
        `</div></div>`;
      pos = x.end;
      continue;
    }
    out += html.slice(pos, x.end);
    pos = x.end;
  }
  out += html.slice(pos);
  return out;
}
