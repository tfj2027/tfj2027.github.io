import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { access, readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => readFile(path.join(root, file), 'utf8');
const exists = async (file) => {
  await access(path.join(root, file));
};

const webFiles = [
  'index.html',
  'web-app.js',
  'game.js',
  'game-visuals.js',
  'audio.js',
  'offline.css',
  'assets/demo-2.ogg',
];
for (const file of webFiles) await exists(file);

const html = await read('index.html');
const webApp = await read('web-app.js');
const game = await read('game.js');

assert.ok(html.startsWith('<!doctype html>'), 'index.html 应为标准 HTML5 文档');
assert.ok(html.includes('<html lang="zh-CN"'), '网页版应声明中文语言');
assert.ok(html.includes('<title>小恐龙跑酷 · 网页版</title>'), '网页标题应为纯游戏名称');
assert.ok(html.includes('id="headline">小恐龙跑酷</h1>'), '首页只显示原版游戏品牌样式');
assert.ok(html.includes('href="offline.css"'), '网页版应直接使用原版游戏样式 offline.css');
assert.ok(!html.includes('web.css'), '网页版不应再叠加自定义样式');
assert.ok(!/<script(?![^>]*\bsrc=)[^>]*>/i.test(html), 'index.html 不应包含内联脚本');
assert.ok(!/\son[a-z]+\s*=/i.test(html), 'index.html 不应包含内联事件处理器');
for (const match of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
  const ref = match[1];
  if (!ref || ref.startsWith('#') || ref.startsWith('data:')) continue;
  await exists(ref.replace(/[?#].*$/, ''));
}

const scriptSources = [...html.matchAll(/<script\s+src="([^"]+)"><\/script>/g)].map((match) => match[1]);
assert.deepEqual(
  scriptSources,
  ['game-visuals.js', 'audio.js', 'game.js', 'web-app.js'],
  '网页版应只加载游戏引擎、绘制、音频和独立网页控制器',
);
assert.ok(!/skin-files\.js|page\.js|theme-init\.js/.test(html), '网页入口不应引用扩展专用脚本');

const requiredIds = [
  'topActions', 'skinToggle', 'musicToggle', 'historyToggle', 'menuToggle',
  'musicPanel', 'menuPanel', 'shopPanel', 'skinPanel', 'historyPanel',
  'bossBoardPanel', 'codexPanel', 'gamePanel', 'gameCanvas', 'gameOverlay',
  'overlayTitle', 'overlayDesc', 'overlayStats', 'shopList', 'skinList',
  'characterList', 'historyList', 'achievementList', 'bossBoardList', 'codexList',
];
for (const id of requiredIds) {
  assert.ok(html.includes(`id="${id}"`), `index.html 缺少 #${id}`);
}
for (const id of new Set([...webApp.matchAll(/byId\('([^']+)'\)/g)].map((match) => match[1]))) {
  assert.ok(html.includes(`id="${id}"`), `web-app.js 引用了 index.html 中不存在的 #${id}`);
}

const removedHtml = [
  'pageCurtain', 'leaveHint', 'errorMeta', 'uploadSkinButton', 'exportTemplateButton',
  'skinFileInput', 'skinStatus', 'overlayAction', 'pauseButton', 'themeToggle',
  'WEBPAGE LOST', "Gatehumex Can't Help", 'ERR_', '网络连接', '网页加载失败', '重试',
  'Gitee', '继续加载', '回到用户', 'web-start-hint', 'hero-tags', 'brand-kicker', 'dino-pixel.svg',
];
for (const word of removedHtml) {
  assert.ok(!html.includes(word), `index.html 仍包含已移除的插件内容: ${word}`);
}

const removedWebAppPatterns = [
  /\bchrome\s*\./, /\bbrowser\s*\./, /\bfetch\s*\(/, /XMLHttpRequest/, /new\s+WebSocket/,
  /EventSource/, /location\.(?:assign|replace|reload|href\s*=)/, /window\.location/,
  /__dinoPage/, /GITEE/, /gitee/, /dino:retry/, /pageCurtain/, /leaveHint/, /errorMeta/,
  /uploadSkinButton/, /exportTemplateButton/, /skinFileInput/, /DinosaurSkins/,
  /loadCustomSkins/, /handleSkinUpload/, /deleteUploadedSkin/, /wheelUpAction/,
  /targetUrl/, /errorCode/, /demoMode/, /invincibleMode/, /http:\/\//, /https:\/\//,
];
for (const pattern of removedWebAppPatterns) {
  assert.ok(!pattern.test(webApp), `web-app.js 仍包含扩展/跳转逻辑: ${pattern}`);
}
assert.ok(webApp.includes("kind: 'standalone-web'"), '独立网页控制器应标记自身为 standalone-web');
assert.ok(webApp.includes("game.idleErrorTitle = '开始奔跑'"), '独立网页应覆盖插件错误标题');
assert.ok(webApp.includes('function handleMaxScore()'), '最高分结算回调应保留');
assert.ok(!webApp.includes('向上滚动滚轮继续'), '最高分提示不应再要求滚轮继续');

for (const [name, text] of [
  ['index.html', html],
  ['web-app.js', webApp],
  ['game.js', game],
  ['game-visuals.js', await read('game-visuals.js')],
  ['audio.js', await read('audio.js')],
  ['offline.css', await read('offline.css')],
]) {
  assert.ok(!/https?:\/\//.test(text), `${name} 不应包含外部 URL`);
  assert.ok(!/\bfetch\s*\(|XMLHttpRequest|new\s+WebSocket|EventSource/.test(text), `${name} 不应包含网络请求`);
}
assert.ok(!/\bchrome\s*\.|\bbrowser\s*\./.test(game), '游戏引擎应保持浏览器通用，不依赖扩展 API');
assert.ok(!/uploadSkinButton|exportTemplateButton|skinFileInput|skinStatus/.test(html), '上传/模板等扩展专属控件已移除');
assert.ok(!/\.skin-delete/.test(webApp), '网页版不应创建自定义皮肤删除入口');
assert.ok(!/__dinoPage/.test(game + webApp), '不应保留旧插件页面控制器');
assert.ok(!/invincibleMode/.test(webApp), '网页控制器不应启用插件无敌模式');
assert.ok(!game.includes('idleTitle ='), '原版 game.js 引擎不应被网页版改动');
assert.ok(game.includes("'网络连接异常 · ERR_FAILED'"), '原版 game.js 的扩展错误标题逻辑应保持原样');
await assert.rejects(access(path.join(root, 'web.css')), '自定义覆盖样式 web.css 应保持移除');
await assert.rejects(access(path.join(root, 'icons', 'dino-pixel.svg')), '自定义图标 dino-pixel.svg 应保持移除');

for (const script of ['web-app.js', 'game.js', 'game-visuals.js', 'audio.js']) {
  const check = spawnSync(process.execPath, ['--check', path.join(root, script)], { encoding: 'utf8' });
  assert.equal(check.status, 0, `${script} 语法检查失败:\n${check.stderr}`);
}

// 资源清理守卫：icons/ 与 assets/ 下的每个文件都必须被运行文件、扩展清单或图标构建脚本引用。
const resourceReferences = (
  await Promise.all(
    [
      'index.html', 'offline.html', 'manifest.json', 'popup.html', 'popup.js',
      'page.js', 'web-app.js', 'tests/build-icons.mjs', 'tests/static.mjs', 'tests/web-e2e.mjs',
    ].map(read),
  )
).join('\n');
let resourceCount = 0;
for (const dir of ['icons', 'assets']) {
  const entries = await readdir(path.join(root, dir), { recursive: true, withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const relative = path.relative(root, path.join(entry.parentPath, entry.name)).replaceAll('\\', '/');
    assert.ok(resourceReferences.includes(relative), `发现未被引用的资源: ${relative}`);
    resourceCount += 1;
  }
}
assert.equal(resourceCount, 6, 'icons/ 与 assets/ 应只保留 6 个实际被引用的资源');
await assert.rejects(access(path.join(root, 'icons', 'original')), 'icons/original 占位图目录应保持删除');

await assert.rejects(access(path.join(root, 'preview')), '交付目录不应保留不参与运行的 preview 截图目录');

console.log(`网页版静态检查通过：${webFiles.length} 个运行文件、${resourceCount} 个实际资源引用完整，入口为 index.html，无 preview 截图残留`);
