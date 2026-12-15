'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * 一言（原版 `ui-default/components/hitokoto/index.page.js`）：
 * `GET https://v1.hitokoto.cn?c=a&c=b&c=c&c=d&c=e&c=f`，取回
 * `{hitokoto: "..."}`；失败时显示“无法获取一言。”（原版行为）。
 *
 * 本站加了一点：文字本身可点击换一条，但不留任何看得出能点的样式
 *（无小手指针、无悬停底色、无提示文字）；新句子用打字机逐字输出
 *（带闪烁光标）；打字或请求进行中再次点击忽略。`prefers-reduced-motion`
 * 时直接显示整句。接口地址、分类参数、失败文案均与原版一致。
 */
const API_URL = 'https://v1.hitokoto.cn?c=a&c=b&c=c&c=d&c=e&c=f';
const FAIL_TEXT = '无法获取一言。';
const TYPE_INTERVAL_MS = 35;

export function Hitokoto() {
  const [text, setText] = useState('加载中……');
  const [typing, setTyping] = useState(false);
  // 忙碌态用 ref 守（点击回调里读 state 会拿到旧值）。
  const busyRef = useRef(false);
  const timerRef = useRef<number | null>(null);
  const aliveRef = useRef(true);
  const reducedMotionRef = useRef(false);

  const stopTyping = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  /** 逐字输出；减弱动效时直接显示整句。 */
  const typeText = useCallback(
    (full: string) => {
      stopTyping();
      if (reducedMotionRef.current) {
        setText(full);
        setTyping(false);
        busyRef.current = false;
        return;
      }
      setText('');
      setTyping(true);
      let i = 0;
      timerRef.current = window.setInterval(() => {
        i += 1;
        if (!aliveRef.current) return;
        setText(full.slice(0, i));
        if (i >= full.length) {
          stopTyping();
          setTyping(false);
          busyRef.current = false;
        }
      }, TYPE_INTERVAL_MS);
    },
    [stopTyping],
  );

  const fetchOne = useCallback(async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    stopTyping();
    try {
      const res = await fetch(API_URL);
      const data: unknown = await res.json();
      if (!aliveRef.current) return;
      const hitokoto = (data as { hitokoto?: unknown })?.hitokoto;
      typeText(typeof hitokoto === 'string' && hitokoto ? hitokoto : FAIL_TEXT);
      // 失败文案直接显示，不走打字机。
      if (typeof hitokoto !== 'string' || !hitokoto) {
        setText(FAIL_TEXT);
        setTyping(false);
        busyRef.current = false;
      }
    } catch {
      if (!aliveRef.current) return;
      setText(FAIL_TEXT);
      setTyping(false);
      busyRef.current = false;
    }
  }, [stopTyping, typeText]);

  useEffect(() => {
    aliveRef.current = true;
    reducedMotionRef.current =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // 挂载时拉一次：setState 都在 await fetch 之后才发生，不是 effect 内
    // 的同步 setState（react-hooks/set-state-in-effect 在此是误报）。
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void fetchOne();
    return () => {
      aliveRef.current = false;
      stopTyping();
    };
  }, [fetchOne, stopTyping]);

  return (
    <button type="button" onClick={() => void fetchOne()} className="w-full text-left">
      <span className="text-sm leading-7">
        {text}
        {typing ? (
          <span aria-hidden className="ml-0.5 inline-block h-4 w-[2px] animate-pulse bg-current align-middle" />
        ) : null}
      </span>
    </button>
  );
}
