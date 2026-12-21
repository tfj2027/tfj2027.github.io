import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { access, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

async function exists(relativePath) {
  await access(path.join(root, relativePath));
}

const manifest = JSON.parse(await readFile(path.join(root, 'manifest.json'), 'utf8'));
assert.equal(manifest.manifest_version, 3);
assert.equal(manifest.name, '小恐龙离线跑酷');
assert.equal(manifest.version, '8.0.0');
assert.deepEqual(manifest.permissions, ['webNavigation', 'storage']);
assert.equal(manifest.host_permissions, undefined);
assert.equal(manifest.background.service_worker, 'background.js');
assert.equal(manifest.action.default_popup, 'popup.html');
assert.equal(manifest.action.default_icon['16'], 'icons/icon16.png');
assert.equal(manifest.action.default_title, 'The Webpage Went Home For Dinner');
assert.equal(manifest.content_scripts.length, 1);
assert.deepEqual(manifest.content_scripts[0].matches, ['http://*/*', 'https://*/*']);
assert.deepEqual(manifest.content_scripts[0].js, ['transition-content.js']);
assert.deepEqual(manifest.content_scripts[0].css, ['curtain.css']);
assert.equal(manifest.content_scripts[0].run_at, 'document_start');
assert.equal(manifest.content_scripts[0].all_frames, false);

for (const [size, relativePath] of Object.entries(manifest.icons)) {
  await exists(relativePath);
  const png = await readFile(path.join(root, relativePath));
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', `${relativePath} 不是 PNG`);
  assert.equal(png.readUInt32BE(16), Number(size), `${relativePath} 宽度`);
  assert.equal(png.readUInt32BE(20), Number(size), `${relativePath} 高度`);
}

const applicationFiles = [
  'manifest.json',
  'background.js',
  'theme-init.js',
  'transition-content.js',
  'curtain.css',
  'skin-files.js',
  'game-visuals.js',
  'audio.js',
  'popup.html',
  'popup.css',
  'popup.js',
  'offline.html',
  'offline.css',
  'game.js',
  'page.js',
  'icons/wifi-off.svg',
  'assets/demo-2.ogg',
];

for (const relativePath of applicationFiles) {
  await exists(relativePath);
}

for (const script of [
  'background.js',
  'theme-init.js',
  'transition-content.js',
  'skin-files.js',
  'game-visuals.js',
  'audio.js',
  'popup.js',
  'game.js',
  'page.js',
]) {
  const check = spawnSync(process.execPath, ['--check', path.join(root, script)], {
    encoding: 'utf8',
  });
  assert.equal(check.status, 0, `${script} 语法检查失败:\n${check.stderr}`);
}

for (const htmlFile of ['popup.html', 'offline.html']) {
  const html = await readFile(path.join(root, htmlFile), 'utf8');
  assert.ok(
    html.includes('<title>The Webpage Went Home For Dinner</title>'),
    `${htmlFile} 的 title 不是指定英文标题`,
  );
  assert.ok(!/<script(?![^>]*\bsrc=)[^>]*>/i.test(html), `${htmlFile} 含有内联脚本`);
  assert.ok(!/\son[a-z]+\s*=/i.test(html), `${htmlFile} 含有内联事件处理器`);
  for (const match of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
    const ref = match[1];
    if (!ref || ref.startsWith('#') || ref.startsWith('data:')) continue;
    await exists(ref.replace(/[?#].*$/, ''));
  }
}

const offlineHtml = await readFile(path.join(root, 'offline.html'), 'utf8');
for (const id of ['skinToggle', 'historyToggle', 'menuToggle', 'gameBrand', 'headline', 'menuPanel', 'skinPanel', 'historyPanel']) {
  assert.ok(offlineHtml.includes(`id="${id}"`), `offline.html 缺少 #${id}`);
}
assert.ok(!offlineHtml.includes('id="themeToggle"'), '亮色主题按钮应已删除');
assert.ok(!offlineHtml.includes('id="overlayAction"'), '不应再存在开始游戏按钮');
assert.ok(!offlineHtml.includes('id="pauseButton"'), '不应再存在暂停按钮');
assert.ok(offlineHtml.includes('WEBPAGE LOST') && offlineHtml.includes("Gatehumex Can't Help"), '游戏内消息应已翻译为英语');
assert.ok(offlineHtml.includes('src="skin-files.js"') && offlineHtml.includes('src="game-visuals.js"'));
const backgroundText = await readFile(path.join(root, 'background.js'), 'utf8');
assert.ok(backgroundText.includes('#*test*#/dinosaur(543812)'), '后台缺少搜索/地址栏触发词');
assert.ok(backgroundText.includes('#*/dinosaur*#'), '后台缺少正常模式触发词');
assert.ok(offlineHtml.includes('user-scalable=no') && offlineHtml.includes('maximum-scale=1'), '离线页应禁止缩放');
const gameText = await readFile(path.join(root, 'game.js'), 'utf8');
assert.ok(/HISTORY_LIMIT\s*=\s*25/.test(gameText), '最近纪录上限应为 25 条');
assert.ok(gameText.includes("groundBand: '#0b1017'"), '地板应为不透明纯色');
assert.ok(gameText.includes('SKILL_COOLDOWNS'), '技能冷却配置缺失');
const visualsText = await readFile(path.join(root, 'game-visuals.js'), 'utf8');
assert.ok(visualsText.includes('drawDangerOutline'), '视觉模块缺少危险物红色细轮廓');

const localOnlyFiles = [
  'background.js',
  'theme-init.js',
  'transition-content.js',
  'curtain.css',
  'skin-files.js',
  'game-visuals.js',
  'audio.js',
  'popup.html',
  'popup.css',
  'popup.js',
  'offline.html',
  'offline.css',
  'game.js',
  'page.js',
];
for (const relativePath of localOnlyFiles) {
  const text = await readFile(path.join(root, relativePath), 'utf8');
  assert.ok(!/\bfetch\s*\(|XMLHttpRequest|new\s+WebSocket|EventSource/.test(text), `${relativePath} 含网络请求`);
  const checkedText = relativePath === 'page.js' ? text.replace(/const GITEE_URL = '[^']+';/, '') : text;
  assert.ok(!/https?:\/\//.test(checkedText), `${relativePath} 含外部 URL`);
}

const pageScript = await readFile(path.join(root, 'page.js'), 'utf8');
assert.ok(pageScript.includes("const GITEE_URL = 'https://gitee.com/TanFoJze'"), 'Gitee 跳转地址应指向用户主页');
assert.ok(!/document\.title\s*=/.test(pageScript), 'page.js 不应改写指定的 title');
const css = await readFile(path.join(root, 'offline.css'), 'utf8');
assert.ok(!/border-radius:\s*[1-9]/.test(css), 'offline.css 不应包含非零圆角');
assert.ok(
  !css
    .split('\n')
    .some((line) => /^\s*box-shadow\s*:/.test(line) && !/^\s*box-shadow\s*:\s*none\s*;/.test(line)),
  'offline.css 不应包含外发光或阴影',
);
const visualsV49 = await readFile(path.join(root, 'game-visuals.js'), 'utf8');
assert.ok(visualsV49.includes('function drawCoinSprite'), '地图金币与掉落金币应复用统一像素金币绘制');
assert.ok(!/thickness = 1\.5/.test(visualsV49), '红色危险物描边应细化为约 1px');
const gameV49 = await readFile(path.join(root, 'game.js'), 'utf8');
assert.ok(gameV49.includes('const distortion = 0.08'), '鱼眼桶形畸变强度应已提高');
assert.ok(gameV49.includes('updateDrops(dt, speed = 0)'), '掉落物必须按游戏速度随场景滚动');

console.log(`静态检查通过：${applicationFiles.length} 个应用文件，权限最小化为 webNavigation + storage`);
