/**
 * 媒体嵌入插件：从 Hydro 原版 `src/ui-default/backendlib/markdown-it-media.ts`
 * 移植（同项目内复用，逻辑 1:1，仅两处改动：去掉对全局 `Hydro.module.richmedia`
 * 的依赖——新前端没有插件系统；PDF 的 classid 用 `crypto.randomUUID()` 代替 `uuid` 包）。
 *
 * 语法：`@[youtube](https://youtube.com/watch?v=xxx)`、`@[bilibili](BV...)`、
 * `@[pdf](...)`、`@[video](...)` 等。外部 PDF 不允许内嵌（只能下载），
 * 因为外站的 Content-Disposition 头不可控。
 */
import type { MarkdownIt as MarkdownItType } from 'markdown-it';

const allowFullScreen = ' webkitallowfullscreen mozallowfullscreen allowfullscreen';

const ytRegex = /^.*((youtu.be\/)|(v\/)|(\/u\/\w\/)|(embed\/)|(watch\?))\??v?=?([^#&?]*).*/;
function youtubeParser(url: string): string {
  const match = url.match(ytRegex);
  return match && match[7].length === 11 ? match[7] : url;
}

const vimeoRegex =
  /https?:\/\/(?:www\.|player\.)?vimeo.com\/(?:channels\/(?:\w+\/)?|groups\/([^/]*)\/videos\/|album\/(\d+)\/video\/|)(\d+)(?:$|\/|\?)/;
function vimeoParser(url: string): string {
  const match = url.match(vimeoRegex);
  return match && typeof match[3] === 'string' ? match[3] : url;
}

const vineRegex = /^http(?:s?):\/\/(?:www\.)?vine\.co\/v\/([a-zA-Z0-9]{1,13}).*/;
function vineParser(url: string): string {
  const match = url.match(vineRegex);
  return match && match[1].length === 11 ? match[1] : url;
}

const preziRegex = /^https:\/\/prezi.com\/(.[^/]+)/;
function preziParser(url: string): string {
  const match = url.match(preziRegex);
  return match ? match[1] : url;
}

const EMBED_REGEX = /@\[([a-zA-Z].+?)\]\((.*?)\)/;

function extractVideoParameters(url: string): Map<string, string> {
  const parameterMap = new Map<string, string>();
  const params = url.replace(/&amp;/gi, '&').split(/[#?&]/);
  if (params.length > 1) {
    for (let i = 1; i < params.length; i += 1) {
      const keyValue = params[i].split('=');
      if (keyValue.length > 1) parameterMap.set(keyValue[0], keyValue[1]);
    }
  }
  return parameterMap;
}

function resourceUrl(service: string, src: string, url: string): string {
  if (service === 'youtube') {
    const parameters = extractVideoParameters(url);
    const timeParameter = parameters.get('t');
    if (timeParameter !== undefined) {
      let startTime = 0;
      const timeParts = timeParameter.match(/[0-9]+/g) ?? [];
      let j = 0;
      while (timeParts.length > 0) {
        startTime += Number(timeParts.pop()) * 60 ** j;
        j += 1;
      }
      parameters.set('start', String(startTime));
      parameters.delete('t');
    }
    parameters.delete('v');
    parameters.delete('feature');
    parameters.delete('origin');
    const parameterArray = Array.from(parameters, (p) => p.join('='));
    const parameterPos = src.indexOf('?');
    let finalUrl = `https://www.youtube.com/embed/${parameterPos > -1 ? src.substring(0, parameterPos) : src}`;
    if (parameterArray.length > 0) finalUrl += `?${parameterArray.join('&')}`;
    return finalUrl;
  }
  if (service === 'bilibili') {
    let id = src;
    if (id.startsWith('http')) id = id.split('/').pop() ?? id;
    if (id.toLowerCase().startsWith('av')) id = id.toLowerCase().split('av')[1];
    id = id.split('?')[0];
    return `//player.bilibili.com/player.html?${id.startsWith('BV') ? 'bvid' : 'aid'}=${id}&autoplay=0`;
  }
  if (service === 'msoffice') {
    return `https://view.officeapps.live.com/op/view.aspx?src=${encodeURIComponent(src)}`;
  }
  if (service === 'youku') return `https://player.youku.com/embed/${src}`;
  if (service === 'vimeo') return `https://player.vimeo.com/video/${src}`;
  if (service === 'vine') return `https://vine.co/v/${src}/embed/simple`;
  if (service === 'prezi') {
    return (
      `https://prezi.com/embed/${src}/?bgcolor=ffffff&lock_to_path=0&autoplay=0&autohide_ctrls=0&` +
      'landing_data=bHVZZmNaNDBIWnNjdEVENDRhZDFNZGNIUE43MHdLNWpsdFJLb2ZHanI5N1lQVHkxSHFxazZ0UUNCRHloSXZROHh3PT0&' +
      'landing_sign=1kD6c0N6aYpMUS0wxnQjxzSqZlEB8qNFdxtdjYhwSuI'
    );
  }
  return src;
}

function pdfUrlKind(src: string): 'data' | 'local' | 'external' | 'invalid' {
  const normalizedSrc = src.replace(/\s/g, '').replace(/\\/g, '/');
  if (/^data:application\/pdf(?:;[^,]*)?,/i.test(normalizedSrc)) return 'data';
  if (/^file:\/\//i.test(normalizedSrc)) return 'local';
  if (/^https?:\/\//i.test(normalizedSrc)) return 'external';
  if (normalizedSrc.startsWith('//') || /^[a-z][a-z\d+.-]*:/i.test(normalizedSrc)) return 'invalid';
  return 'local';
}

export function mediaPlugin(md: MarkdownItType, { pdfToolbar = false }: { pdfToolbar?: boolean } = {}): void {
  const supported = ['youtube', 'vimeo', 'vine', 'prezi', 'bilibili', 'youku', 'msoffice'];
  md.renderer.rules.video = (tokens, idx) => {
    const src = (tokens[idx].attrGet('src') ?? '').toString();
    const service = (tokens[idx].attrGet('service') ?? '').toString().replace(/[^A-Z0-9]/gi, '').toLowerCase();
    if (service === 'pdf') {
      const kind = pdfUrlKind(src);
      if (kind === 'external') {
        return `<p>Embedding an external PDF is no longer supported.</p> <a href="${md.utils.escapeHtml(src)}">Download</a>`;
      }
      if (kind === 'invalid') return '<p>Embedding this PDF URL is not supported.</p>';
      const fragmentPos = src.indexOf('#');
      const pdfUrl = fragmentPos === -1 ? src : src.slice(0, fragmentPos);
      const fragment = fragmentPos === -1 ? '' : src.slice(fragmentPos);
      const pdfSrc = kind === 'data' ? src : `${pdfUrl}${pdfUrl.includes('?') ? '&' : '?'}noDisposition=1${fragment}`;
      return `
        <object classid="clsid:${crypto.randomUUID().toUpperCase()}">
          <param name="SRC" value="${md.utils.escapeHtml(pdfSrc)}">
          <embed type="application/pdf" width="100%" style="min-height:100vh;border:none;" fullscreen="yes" src="${md.utils.escapeHtml(`${pdfSrc}#toolbar=${pdfToolbar ? '0' : '1'}&navpanes=0&view=FitH`)}">
            <noembed></noembed>
          </embed>
        </object>`;
    }
    if (['url', 'video'].includes(service)) {
      return `
        <video width="100%" controls>
          <source src="${md.utils.escapeHtml(src)}" type="${src.endsWith('ogg') ? 'video/ogg' : 'video/mp4'}">
          Your browser doesn't support video tag.
        </video>`;
    }
    if (supported.includes(service)) {
      return `
      <iframe class="embed-responsive-item ${service}-player" type="text/html"
        width="100%" style="min-height: 500px" ${allowFullScreen}
        src="${md.utils.escapeHtml(resourceUrl(service, src, (tokens[idx].attrGet('url') ?? '').toString()))}"
        scrolling="no" border="0" frameborder="no" framespacing="0"></iframe>`;
    }
    return `<div data-${service}>${md.utils.escapeHtml(src)}</div>`;
  };
  md.inline.ruler.before('emphasis', 'video', (state, silent) => {
    const theState = state;
    const oldPos = state.pos;
    if (state.src.charCodeAt(oldPos) !== 0x40 || state.src.charCodeAt(oldPos + 1) !== 0x5b) {
      return false;
    }
    const match = EMBED_REGEX.exec(state.src.slice(state.pos, state.src.length));
    if (!match || match.length < 3) return false;
    let [, service, src] = match;
    service = service.toLowerCase();
    if (service === 'youtube') src = youtubeParser(src);
    else if (service === 'vimeo') src = vimeoParser(src);
    else if (service === 'vine') src = vineParser(src);
    else if (service === 'prezi') src = preziParser(src);
    if (src === ')') src = '';
    const serviceStart = oldPos + 2;
    if (!silent) {
      theState.pos = serviceStart;
      const newState = new theState.md.inline.State(service, theState.md, theState.env, []);
      newState.md.inline.tokenize(newState);
      const token = theState.push('video', '', 0);
      token.attrPush(['src', src]);
      token.attrPush(['service', service]);
      token.attrPush(['url', match[2]]);
      token.level = theState.level;
    }
    theState.pos += theState.src.indexOf(')', theState.pos);
    return true;
  });
}
