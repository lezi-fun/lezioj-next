'use client';

import { useEffect, useRef, useState } from 'react';
import { LiveSocket, buildWsUrl, parseCheckPush } from '@/lib/live';

/**
 * 系统自检实时日志（第六批）：订阅 `/manage/check-conn`，把服务端
 * 自检推送逐条追加到 Messages 区。
 *
 * 原版行为（ui-default 内置 chunk 的 `manage_dashboard` 模块）：
 * - 连上后追加一条蓝色 `Connection opened.`；
 * - 每帧 `{type, payload}` 按 type 着色（log 蓝 / warn 黄 / error 红），
 *   payload 按 `\n` 分行，每行一个 `<p>`；
 * - 断开后追加一条黄色 `Connection closed, reason=...`。
 * 本实现沿用同一展示（用 div + 边框色代替 blockquote 样式类）。
 * 权限：`SystemCheckConnHandler.prepare` 要求 `PRIV_EDIT_SYSTEM`，
 * 无权限时服务端直接拒连，页面会显示错误帧/断开原因，不伪造日志。
 */
export interface CheckLine {
  key: number;
  type: 'log' | 'warn' | 'error' | 'info';
  text: string;
}

const TYPE_STYLE: Record<CheckLine['type'], string> = {
  log: 'border-blue-500 bg-blue-500/10',
  warn: 'border-yellow-500 bg-yellow-500/10',
  error: 'border-red-500 bg-red-500/10',
  info: 'border-blue-500 bg-blue-500/10',
};

export function ManageCheckLive() {
  const [lines, setLines] = useState<CheckLine[]>([]);
  const [conn, setConn] = useState<'connecting' | 'open' | 'closed' | 'error'>('connecting');
  const keyRef = useRef(0);

  useEffect(() => {
    function push(type: CheckLine['type'], text: string) {
      keyRef.current += 1;
      const key = keyRef.current;
      setLines((prev) => [...prev, { key, type, text }]);
    }
    const socket = new LiveSocket(buildWsUrl('manage/check-conn', {}), {
      onShorty: () => push('warn', '服务端开启了 Shorty 压缩（本页未请求），后续推送帧无法解析。'),
      onErrorMessage: (message) => push('error', `推送服务返回错误：${message}`),
    });
    socket.onopen = () => {
      setConn('open');
      push('info', 'Connection opened.');
    };
    socket.onmessage = (data) => {
      const parsed = parseCheckPush(data);
      if (!parsed) return;
      for (const line of parsed.lines) push(parsed.type, line);
    };
    socket.onclose = (code, reason) => {
      setConn('closed');
      push('warn', `Connection closed, reason=${JSON.stringify(reason || code)}`);
    };
    return () => socket.close();
  }, []);

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground" role="status">
        {conn === 'open' && '系统自检推送已连接。'}
        {conn === 'connecting' && '正在连接系统自检推送（/manage/check-conn）……'}
        {conn !== 'open' && conn !== 'connecting' && '系统自检推送已断开。'}
      </p>
      <div id="messages" className="space-y-2" aria-live="polite">
        {lines.length === 0 && (
          <p className="text-sm text-muted-foreground">暂无自检日志。</p>
        )}
        {lines.map((line) => (
          <div key={line.key} className={`rounded-md border-l-4 px-3 py-2 text-sm ${TYPE_STYLE[line.type]}`}>
            <p>{line.text === '' ? ' ' : line.text}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
