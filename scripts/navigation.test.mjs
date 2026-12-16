import assert from 'node:assert/strict';
import { AsyncLocalStorage } from 'node:async_hooks';
import { test } from 'node:test';
import nextConfig from '../next.config.ts';
import { routeMotion } from '../src/lib/motion.ts';
import {
  domainPath,
  listPath,
  listReturnPath,
  localPath,
  loginHref,
  loginReturnPath,
  pageSegment,
  problemPath,
  submissionPath,
  withListReturn,
} from '../src/lib/navigation.ts';

// Next 在启动服务时提供这一全局变量。这里直接用 Node 执行配置，不启动 HTTP 服务。
globalThis.AsyncLocalStorage ??= AsyncLocalStorage;
const { default: testing } = await import('next/experimental/testing/server.js');
const origin = 'https://oj.invalid';
const route = (path) =>
  testing.unstable_getResponseFromNextConfig({
    url: origin + path,
    nextConfig,
  });

test('登录后保留题号、比赛、提交意图与查询中的特殊字符', () => {
  const path = problemPath('P1000', 'winter', true);
  assert.equal(path, '/p/P1000?tid=winter&submit=1');
  for (const target of [path, '/record?uidOrName=A%2BB&page=2#results']) {
    const login = new URL(loginHref(target), origin);
    assert.equal(login.pathname, '/login');
    assert.equal(loginReturnPath(login.searchParams.get('redirect')), target);
  }
});

test('限定站内跳转，阻止返回登录和退出流程', () => {
  for (const path of [
    null,
    ['/p'],
    '//other.invalid',
    'https://other.invalid',
    'javascript:void(0)',
    '/\\other.invalid',
    '/x/..//other.invalid',
    '/\n/other.invalid',
  ]) {
    assert.equal(localPath(path), undefined);
    assert.equal(loginHref(path), '/login');
  }
  for (const path of [
    '/login?redirect=/login',
    '/logout',
    '/api/hydro/login',
    '/d/a/oauth/id/login',
    '/d/b/login',
  ]) {
    assert.equal(loginReturnPath(path), '/');
  }
  assert.equal(loginReturnPath('/d/a/domain/user'), '/d/a/domain/user');
});

test('题库搜索、排序、筛选和页码往返不会丢失或二次编码', () => {
  const list = listPath('/p', { q: '字符串 C++ & #', sort: 'recent' }, 2);
  const url = new URL(withListReturn('/p/P1', list), origin);
  const back = listReturnPath(url.searchParams.get('from'), '/p');
  assert.equal(back, list);
  assert.equal(new URL(back, origin).searchParams.get('q'), '字符串 C++ & #');
  assert.equal(withListReturn('/p/P1', '/p'), '/p/P1');
  assert.equal(listReturnPath('/record?page=2', '/p'), '/p');
  assert.equal(listReturnPath('//other.invalid', '/record'), '/record');
});

test('比赛提交记录分页保留比赛、题号、状态 0 和用户筛选', () => {
  const q = { tid: 'winter', pid: 'P1000', status: '0', uidOrName: '2' };
  const list = listPath('/record', q, 3);
  assert.equal(list, '/record?tid=winter&pid=P1000&status=0&uidOrName=2&page=3');
  assert.equal(listPath('/record', q, 1).includes('page='), false);
  const url = new URL(withListReturn('/record/123', list), origin);
  assert.equal(listReturnPath(url.searchParams.get('from'), '/record'), list);
});

test('普通练习与赛内提交分开，tid 同时传给题面与提交地址', () => {
  assert.equal(problemPath(42), '/p/42');
  assert.equal(submissionPath('P1'), 'p/P1/submit');
  assert.equal(problemPath('P#1', 'A&B'), '/p/P%231?tid=A%26B');
  assert.equal(submissionPath('P#1', 'A&B'), 'p/P%231/submit?tid=A%26B');
});

test('页面动态段解码一次，中文、百分号和保留字符能往返', () => {
  for (const name of ['100%正确', '%23', 'C++', '中文 #1?']) {
    assert.equal(pageSegment(encodeURIComponent(name)), name);
  }
  assert.equal(pageSegment('100%'), '100%');
});

test('域管理导航不会切回默认域', () => {
  assert.equal(domainPath('user', 'system'), '/domain/user');
  assert.equal(domainPath('role', 'class-a'), '/domain/role?domainId=class-a');
});

const aliases = [
  ['/d/system/p/P1000?tid=a', '/p/P1000?tid=a'],
  ['/d/class-a/domain/user?page=2', '/domain/user?page=2&domainId=class-a'],
  ['/d/class-a/login?redirect=%2Fp', '/login?redirect=%2Fp'],
  ['/home', '/home/settings/preference'],
  ['/home/settings', '/home/settings/preference'],
  ['/home/domain/create', '/home/domain#create-domain'],
  ['/problem?q=dp', '/p?q=dp'],
  ['/p/P1000/submit?tid=winter', '/p/P1000?tid=winter&submit=1'],
  ['/contest/1/management', '/contest/1/manage'],
  ['/homework/1/file', '/homework/1/files'],
  ['/training/1/file', '/training/1/files'],
  ['/discuss/problem/42', '/discussion/node/problem/42'],
  ['/discuss/123/edit', '/discussion/123/edit'],
  [
    '/discuss/node/100%25%E6%AD%A3%E7%A1%AE/create',
    '/discussion/node/node/100%25%E6%AD%A3%E7%A1%AE/create',
  ],
];
for (const [from, to] of aliases) {
  test('旧入口 ' + from + ' 转到对应页面且不循环', async () => {
    const response = await route(from);
    assert.equal(response.status, from.startsWith('/discuss/') ? 308 : 307);
    assert.equal(response.headers.get('location'), origin + to);
    assert.equal((await route(to)).headers.get('location'), null);
  });
}

test('页面兼容规则不拦截 API、OAuth、编辑器静态资源', async () => {
  for (const path of [
    '/api/hydro/p/P1000/submit?tid=a',
    '/oauth/github/login',
    '/monaco/0.58.0/vs/loader.js',
  ]) {
    assert.equal((await route(path)).headers.get('location'), null);
  }
});

test('首屏、原地址和锚点定位不触发内容切换', () => {
  const list = { path: '/p', search: 'q=dp', index: 1 };
  assert.equal(routeMotion(null, list), null);
  assert.equal(routeMotion(list, { ...list, index: 2 }), null);
});

test('打开详情与回到上级列表使用相反方向', () => {
  const list = { path: '/p', search: 'page=2' };
  const problem = { path: '/p/P1000', search: '' };
  assert.equal(routeMotion(list, problem), 'forward');
  assert.equal(routeMotion(problem, list), 'back');
  assert.equal(routeMotion(problem, { path: '/', search: '' }), 'back');
  assert.equal(routeMotion(problem, { path: '/problem', search: '' }), 'forward');
});

test('跨栏目后退和前进跟随历史序号', () => {
  const first = { path: '/contest', search: '', index: 0 };
  const next = { path: '/record', search: 'tid=a', index: 1 };
  assert.equal(routeMotion(next, first), 'back');
  assert.equal(routeMotion(first, next), 'forward');
});

test('筛选、翻页和切换共享侧栏时只淡入', () => {
  const first = { path: '/record', search: 'tid=a', index: 1 };
  assert.equal(routeMotion(first, { ...first, search: 'tid=a&page=2' }), 'fade');
  for (const group of ['home', 'manage', 'domain']) {
    assert.equal(
      routeMotion(
        { path: '/' + group + '/settings', search: '', index: 2 },
        { path: '/' + group + '/user', search: '', index: 1 },
      ),
      'fade',
    );
  }
});
