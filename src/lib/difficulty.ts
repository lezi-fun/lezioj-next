/**
 * 题目难度估算：Hydro `lib/difficulty.ts` 的 1:1 移植（纯函数，无外部依赖）。
 *
 * 原版模板在 `pdoc.difficulty` 为空时用它兜底
 * （`partials/training_detail.html`：
 * `pdoc['difficulty'] or lib.difficulty(pdoc.nSubmit, pdoc.nAccept) or _('(None)')`）。
 * 无提交时回 null（原版同款）。
 */
const _CACHE_INFO = {
  s: 0.0,
  y: 0,
  values: [0.0],
};

function _LOGP(x: number) {
  const sqrtPi = 2.506628274631; // Sqrt[Pi]
  return (2 * Math.exp(-2.0 * (Math.log(x) ** 2))) / x / sqrtPi;
}

function _intergrateEnsureCache(y: number) {
  let lastY = _CACHE_INFO.y;
  if (y <= lastY) return _CACHE_INFO;
  let s = _CACHE_INFO.s;
  const dx = 0.1;
  const dT = 2;
  let x0 = (lastY / dT) * dx;
  while (y > lastY) {
    x0 += dx;
    s += _LOGP(x0) * dx;
    for (let i = 1; i <= dT; i++) _CACHE_INFO.values.push(s);
    lastY += dT;
  }
  _CACHE_INFO.y = lastY;
  _CACHE_INFO.s = s;
  return _CACHE_INFO;
}

_intergrateEnsureCache(10000);

function _integrate(y: number) {
  _intergrateEnsureCache(y);
  return _CACHE_INFO.values[y];
}

/** 按提交数与通过数估算难度（1–10 的整数；无提交回 null）。 */
export function estimateDifficulty(nSubmit: number, nAccept: number): number | null {
  if (!nSubmit) return null;
  const s = _integrate(nSubmit);
  const acRate = nAccept / nSubmit;
  const ans = Math.round(10 - 13 * s * acRate);
  return Math.max(ans, 1);
}
