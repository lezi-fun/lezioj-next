export type Visit = {
  path: string;
  search: string;
  index?: number;
};

const sharedLayouts = ['/home/', '/domain/', '/manage/'];

// 没有历史序号时，仍然能识别从详情页回到上级列表的链接。
export function routeMotion(previous: Visit | null, current: Visit) {
  if (!previous) return null;
  const from = previous.path;
  const to = current.path;
  if (from === to) return previous.search === current.search ? null : 'fade';
  if (sharedLayouts.some((prefix) => from.startsWith(prefix) && to.startsWith(prefix))) {
    return 'fade';
  }
  if (
    current.index !== undefined &&
    previous.index !== undefined &&
    current.index < previous.index
  ) {
    return 'back';
  }
  return to === '/' || from.startsWith(to + '/') ? 'back' : 'forward';
}
