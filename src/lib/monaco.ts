// 版本须与 package.json 保持一致，prebuild 会检查并复制同源静态文件。
export const MONACO_VERSION = '0.58.0';

export const MONACO_VS_PATH = `/monaco/${MONACO_VERSION}/vs`;

export type Monaco = typeof import('monaco-editor');
type AmdLoader = {
  config(options: { paths: { vs: string } }): void;
  (modules: string[], onLoad: (monaco: Monaco) => void, onError: (error: unknown) => void): void;
};

let pending: Promise<Monaco> | undefined;

// 仅从本站加载固定版本的 AMD 文件。网络不可用时允许提交表单切换到纯文本输入。
export function loadMonaco(): Promise<Monaco> {
  if (pending) return pending;
  pending = new Promise<Monaco>((resolve, reject) => {
    const client = window as unknown as { require?: AmdLoader };
    function start() {
      try {
        const amd = client.require;
        if (!amd?.config) throw new Error('无法加载代码编辑器');
        amd.config({ paths: { vs: MONACO_VS_PATH } });
        amd(['vs/editor/editor.main'], resolve, reject);
      } catch (error) {
        reject(error);
      }
    }
    if (client.require?.config) return start();
    const script = document.createElement('script');
    script.src = MONACO_VS_PATH + '/loader.js';
    script.onload = start;
    script.onerror = () => {
      script.remove();
      reject(new Error('编辑器资源加载失败'));
    };
    document.head.appendChild(script);
  }).catch((error) => {
    pending = undefined;
    throw error;
  });
  return pending;
}
