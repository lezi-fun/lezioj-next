/**
 * 判题状态码表（Phase 1 §4.1：`@hydrooj/common@0.0.11` 的 `status.ts`
 * 全文抄录）。BFF 的状态映射表直接按此表冻结，不要自己编。
 */

export const STATUS_TEXTS: Record<number, string> = {
  0: 'Waiting',
  1: 'Accepted',
  2: 'Wrong Answer',
  3: 'Time Exceeded',
  4: 'Memory Exceeded',
  5: 'Output Exceeded',
  6: 'Runtime Error',
  7: 'Compile Error',
  8: 'System Error',
  9: 'Cancelled',
  10: 'Unknown Error',
  11: 'Hacked',
  20: 'Running',
  21: 'Compiling',
  22: 'Fetched',
  30: 'Ignored',
  31: 'Format Error',
  32: 'Hack Successful',
  33: 'Hack Unsuccessful',
};

export const STATUS_SHORT: Record<number, string> = {
  1: 'AC',
  2: 'WA',
  3: 'TLE',
  4: 'MLE',
  5: 'OLE',
  6: 'RE',
  7: 'CE',
  8: 'SE',
  9: 'IGN',
  11: 'HK',
  30: 'IGN',
  31: 'FE',
  32: 'Hack Successful',
  33: 'Hack Unsuccessful',
};

/** 归类：pending / progress / pass / fail / ignored（与原版一致）。 */
export const STATUS_CATEGORIES: Record<number, string> = {
  0: 'pending',
  1: 'pass',
  2: 'fail',
  3: 'fail',
  4: 'fail',
  5: 'fail',
  6: 'fail',
  7: 'fail',
  8: 'fail',
  9: 'ignored',
  10: 'fail',
  11: 'fail',
  20: 'progress',
  21: 'progress',
  22: 'progress',
  30: 'ignored',
  31: 'ignored',
  32: 'pass',
  33: 'fail',
};

export function statusShort(status: number): string {
  return STATUS_SHORT[status] ?? STATUS_TEXTS[status] ?? `Status ${status}`;
}

export function statusText(status: number): string {
  return STATUS_TEXTS[status] ?? `Status ${status}`;
}

export function statusCategory(status: number): string {
  return STATUS_CATEGORIES[status] ?? 'fail';
}

/** 判题是否已结束（不再变化）：AC/WA/TLE/MLE/OLE/RE/CE/SE 等终态。 */
export function isFinalStatus(status: number): boolean {
  return ![0, 20, 21, 22].includes(status);
}
