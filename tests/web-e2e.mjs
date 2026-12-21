import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { EDGE_PATH, openPage, setViewport, sleep, waitFor } from './cdp.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tempParent = path.join(root, '.tmp');
const indexPath = path.join(root, 'index.html');
const indexUrl = pathToFileURL(indexPath).href;
const passed = [];
const allRequests = [];
const pageErrors = [];
let browser = null;
let main = null;
let mobile = null;
let tempRoot = null;
let previewDir = null;

function pass(name, detail = '') {
  passed.push(name);
  console.log(`PASS  ${name}${detail ? ` — ${detail}` : ''}`);
}

async function launchBrowser(profileDir) {
  await mkdir(profileDir, { recursive: true });
  const edge = spawn(
    EDGE_PATH,
    [
      '--headless=new',
      '--disable-gpu',
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-background-networking',
      '--disable-component-update',
      '--disable-sync',
      '--metrics-recording-only',
      '--hide-scrollbars',
      '--autoplay-policy=no-user-gesture-required',
      `--user-data-dir=${profileDir}`,
      '--remote-debugging-port=0',
      '--remote-allow-origins=*',
      'about:blank',
    ],
    { stdio: ['ignore', 'pipe', 'pipe'] },
  );
  let stderr = '';
  edge.stderr.on('data', (chunk) => {
    stderr += chunk.toString();
  });
  edge.stdout.on('data', () => {});

  let port = 0;
  try {
    port = await waitFor(
      async () => {
        const raw = await readFile(path.join(profileDir, 'DevToolsActivePort'), 'utf8');
        const value = Number(raw.split('\n')[0]);
        return Number.isInteger(value) && value > 0 ? value : 0;
      },
      { timeoutMs: 15000, intervalMs: 120, label: '独立浏览器 DevToolsActivePort' },
    );
  } catch (error) {
    spawnSync('taskkill', ['/PID', String(edge.pid), '/T', '/F'], { stdio: 'ignore' });
    throw new Error(`${error.message}\nEdge stderr:\n${stderr.slice(-2000)}`);
  }

  return {
    edge,
    port,
    async close() {
      spawnSync('taskkill', ['/PID', String(edge.pid), '/T', '/F'], {
        stdio: 'ignore',
        timeout: 5000,
      });
      await sleep(450);
    },
  };
}

function watchPage(page, label) {
  page.on('Runtime.exceptionThrown', ({ exceptionDetails }) => {
    pageErrors.push(`${label}: ${exceptionDetails.exception?.description || exceptionDetails.text}`);
  });
  page.on('Runtime.consoleAPICalled', ({ type, args }) => {
    if (type !== 'error') return;
    pageErrors.push(`${label}: ${(args || []).map((arg) => arg.value ?? arg.description ?? '').join(' ')}`);
  });
  page.on('Log.entryAdded', ({ entry }) => {
    if (entry?.level === 'error') pageErrors.push(`${label}: ${entry.text}`);
  });
  page.on('Network.requestWillBeSent', ({ request }) => {
    allRequests.push({ label, url: request.url });
  });
}

async function capture(page, filename) {
  const { data } = await page.send('Page.captureScreenshot', {
    format: 'png', fromSurface: true, captureBeyondViewport: false,
  });
  await writeFile(path.join(previewDir, filename), Buffer.from(data, 'base64'));
}

async function keyDown(page, key, code, vk) {
  await page.send('Input.dispatchKeyEvent', {
    type: 'rawKeyDown', key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk,
  });
}

async function keyUp(page, key, code, vk) {
  await page.send('Input.dispatchKeyEvent', {
    type: 'keyUp', key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk,
  });
}

async function tapKey(page, key, code, vk, holdMs = 55) {
  await keyDown(page, key, code, vk);
  await sleep(holdMs);
  await keyUp(page, key, code, vk);
}

async function clickAt(page, x, y, button = 'left') {
  await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
  await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button, clickCount: 1 });
  await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button, clickCount: 1 });
}

async function rectOf(page, selector) {
  return page.evaluate(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height };
  })()`);
}

async function clickSelector(page, selector) {
  const rect = await rectOf(page, selector);
  assert.ok(rect && rect.w > 0 && rect.h > 0, `控件不可点击: ${selector}`);
  await clickAt(page, rect.x + rect.w / 2, rect.y + rect.h / 2);
}

async function wheel(page, x, y, deltaY) {
  await page.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY });
}

async function touchStart(page, x, y) {
  await page.send('Input.dispatchTouchEvent', {
    type: 'touchStart', touchPoints: [{ x, y, id: 1 }],
  });
}

async function touchEnd(page) {
  await page.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

async function touchTap(page, x, y, holdMs = 70) {
  await touchStart(page, x, y);
  await sleep(holdMs);
  await touchEnd(page);
}

function overlaps(a, b) {
  if (!a || !b) return false;
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function inside(rect, width, height, label) {
  assert.ok(rect && rect.w > 0 && rect.h > 0, `${label} 应可见`);
  assert.ok(rect.x >= -1 && rect.y >= -1 && rect.x + rect.w <= width + 1 && rect.y + rect.h <= height + 1,
    `${label} 超出视口: ${JSON.stringify(rect)} / ${width}x${height}`);
}

async function waitForGame(page) {
  await waitFor(
    async () => page.evaluate("document.readyState === 'complete' && Boolean(window.__dinoGame) && Boolean(window.__dinoWeb)"),
    { timeoutMs: 15000, intervalMs: 80, label: '独立网页版游戏初始化' },
  );
  await sleep(350);
}

async function waitState(page, state) {
  await waitFor(
    async () => page.evaluate(`window.__dinoGame?.state === ${JSON.stringify(state)}`),
    { timeoutMs: 6000, intervalMs: 45, label: `游戏状态 ${state}` },
  );
}

async function waitPanel(page, panel) {
  await waitFor(
    async () => page.evaluate(`window.__dinoWeb?.activePanel === ${JSON.stringify(panel)}`),
    { timeoutMs: 5000, intervalMs: 45, label: `面板 ${panel}` },
  );
  await sleep(250);
}

async function navigate(page, url) {
  const loaded = page.waitForEvent('Page.loadEventFired', 15000);
  await page.send('Page.navigate', { url });
  await loaded;
  await waitForGame(page);
}

async function reload(page) {
  const loaded = page.waitForEvent('Page.loadEventFired', 15000);
  await page.send('Page.reload', { ignoreCache: true });
  await loaded;
  await waitForGame(page);
}

async function calmGame(page) {
  return page.evaluate(`(() => {
    const g = window.__dinoGame;
    g.nextSpawnAt = Infinity;
    g.nextBossThreshold = Infinity;
    g.bossCooldown = 99999;
    g.eventCooldown = 99999;
    g.pickupTimer = 99999;
    g.invulnerable = 999;
    g.obstacles = [];
    g.bossHazards = [];
    g.bossProjectiles = [];
    g.projectiles = [];
    g.pickups = [];
    g.groundHazards = [];
    g.zombies = [];
    g.moths = [];
    g.imps = [];
    g.armoreds = [];
    g.manholes = [];
    g.summoners = [];
    g.boss = null;
    g.event = null;
    return g.state;
  })()`);
}

async function mobileGeometry(page, width, height, state) {
  return page.evaluate(`(() => {
    const rect = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.x, y: r.y, w: r.width, h: r.height };
    };
    const buttons = [...document.querySelectorAll('.mobile-button')].map((el) => {
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return { id: el.id, x: r.x, y: r.y, w: r.width, h: r.height, display: s.display, visibility: s.visibility, opacity: Number(s.opacity) };
    });
    const overlay = document.getElementById('gameOverlay');
    return {
      state: window.__dinoGame.state,
      isMobile: document.documentElement.classList.contains('is-mobile'),
      isPortrait: document.documentElement.classList.contains('is-portrait'),
      rotateHidden: document.getElementById('rotateDevice').hidden,
      rotateDisplay: getComputedStyle(document.getElementById('rotateDevice')).display,
      controlsDisplay: getComputedStyle(document.getElementById('mobileControls')).display,
      buttons,
      topActions: rect('#topActions'),
      brand: rect('#gameBrand'),
      hero: rect('.overlay-content'),
      hud: rect('.hud'),
      inventory: rect('#inventory'),
      overlayHidden: overlay.hidden,
      overlayState: overlay.dataset.state,
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth,
      scrollHeight: document.documentElement.scrollHeight,
      innerHeight,
    };
  })()`);
}

try {
  await mkdir(tempParent, { recursive: true });
  tempRoot = await mkdtemp(path.join(tempParent, 'web-e2e-'));
  previewDir = path.join(tempRoot, 'preview');
  await mkdir(previewDir, { recursive: true });
  browser = await launchBrowser(path.join(tempRoot, 'profile-desktop'));

  const opened = await openPage(browser.port, 'about:blank');
  main = opened.page;
  await main.send('Log.enable');
  watchPage(main, 'desktop');
  await setViewport(main, 1440, 900);
  await navigate(main, indexUrl);

  const home = await main.evaluate(`(() => {
    const q = (sel) => document.querySelector(sel);
    const g = window.__dinoGame;
    return {
      title: document.title,
      headline: q('#headline').textContent.trim(),
      subline: q('.subline').textContent.trim(),
      overlayTitle: q('#overlayTitle').textContent.trim(),
      overlayDesc: q('#overlayDesc').textContent.trim(),
      controls: q('#overlayControls').textContent.trim(),
      state: g.state,
      invincible: window.__dinoWeb.invincible,
      kind: window.__dinoWeb.kind,
      legacyController: Boolean(window.__dinoPage),
      customNodes: q('.web-start-hint, .hero-tags, .brand-kicker, #pageCurtain, #leaveHint, #errorMeta, #uploadSkinButton, #exportTemplateButton, #skinFileInput') !== null,
      styleSheets: [...document.styleSheets].map((sheet) => sheet.href && sheet.href.split('/').pop()),
      visibleText: document.body.innerText,
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth,
      scrollHeight: document.documentElement.scrollHeight,
      innerHeight,
    };
  })()`);
  assert.equal(home.title, '小恐龙跑酷 · 网页版');
  assert.equal(home.headline, '小恐龙跑酷');
  assert.equal(home.subline, 'DINO RUN · 网页版');
  assert.equal(home.overlayTitle, '开始奔跑');
  assert.ok(home.overlayDesc.includes('按空格') && home.overlayDesc.includes('点击画面'));
  assert.ok(home.controls.includes('二段跳') && home.controls.includes('Esc'));
  assert.equal(home.state, 'idle');
  assert.equal(home.invincible, false);
  assert.equal(home.kind, 'standalone-web');
  assert.equal(home.legacyController, false);
  assert.equal(home.customNodes, false);
  assert.deepEqual(home.styleSheets, ['offline.css']);
  assert.ok(!/网络连接|WEBPAGE LOST|ERR_|Gitee|重试|继续加载|回到用户|搜索/.test(home.visibleText));
  assert.equal(home.scrollWidth, home.innerWidth);
  assert.equal(home.scrollHeight, home.innerHeight);

  const brandRect = await rectOf(main, '#gameBrand');
  const inventoryRect = await rectOf(main, '#inventory');
  const heroRect = await rectOf(main, '.overlay-content');
  inside(brandRect, 1440, 900, '桌面品牌');
  inside(heroRect, 1440, 900, '桌面开始内容');
  assert.ok(!overlaps(brandRect, inventoryRect), '原版样式下品牌与物品栏不应重叠');
  assert.ok(!overlaps(brandRect, heroRect), '原版样式下品牌与开始内容不应重叠');
  await capture(main, 'web-home.png');
  pass('index.html 直接复用原版 offline.css，首页只保留游戏内容');

  await clickAt(main, 720, 450);
  await waitState(main, 'running');
  await calmGame(main);
  await main.evaluate("window.__webRunToken = 'stable-run'");
  await sleep(900);
  const running = await main.evaluate(`(() => {
    const g = window.__dinoGame;
    const brand = getComputedStyle(document.getElementById('gameBrand'));
    return {
      state: g.state,
      score: g.score,
      overlayHidden: document.getElementById('gameOverlay').hidden,
      hasStarted: document.documentElement.classList.contains('has-started'),
      brandVisibility: brand.visibility,
      brandOpacity: Number(brand.opacity),
      token: window.__webRunToken,
    };
  })()`);
  assert.equal(running.state, 'running');
  assert.ok(running.score > 0);
  assert.equal(running.overlayHidden, true);
  assert.equal(running.hasStarted, true);
  assert.ok(running.brandVisibility === 'hidden' || running.brandOpacity === 0);
  await capture(main, 'web-game.png');
  pass('点击画面开始，原版 Canvas 场景与 HUD 正常奔跑', `score=${running.score}`);

  await tapKey(main, ' ', 'Space', 32, 40);
  await waitFor(async () => main.evaluate("window.__dinoGame.dino.airborne && window.__dinoGame.dino.airJumps === 1"), {
    timeoutMs: 2000, intervalMs: 30, label: '第一次跳跃',
  });
  await sleep(110);
  await tapKey(main, ' ', 'Space', 32, 35);
  await waitFor(async () => main.evaluate("window.__dinoGame.dino.airborne && window.__dinoGame.dino.airJumps === 0"), {
    timeoutMs: 1500, intervalMs: 25, label: '二段跳',
  });
  await waitFor(async () => main.evaluate('!window.__dinoGame.dino.airborne'), {
    timeoutMs: 3500, intervalMs: 40, label: '落地',
  });
  await keyDown(main, 's', 'KeyS', 83);
  await sleep(70);
  assert.equal(await main.evaluate('window.__dinoGame.dino.duckHeld'), true);
  await keyUp(main, 's', 'KeyS', 83);
  await sleep(60);
  assert.equal(await main.evaluate('window.__dinoGame.dino.duckHeld'), false);
  pass('键盘输入：空格二段跳、S 下蹲与松开正常');

  await tapKey(main, 'Escape', 'Escape', 27);
  await waitPanel(main, 'menu');
  await waitState(main, 'paused');
  const menuState = await main.evaluate(`(() => ({
    menuHidden: document.getElementById('menuPanel').hidden,
    overlayTitle: document.getElementById('overlayTitle').textContent.trim(),
    overlayHidden: document.getElementById('gameOverlay').hidden,
    menuText: document.getElementById('menuPanel').innerText.replace(/\\s+/g, ' ').trim(),
  }))()`);
  assert.equal(menuState.menuHidden, false);
  assert.equal(menuState.overlayHidden, false);
  assert.equal(menuState.overlayTitle, '已暂停');
  assert.ok(!/加载|恢复|重试|搜索|Gitee|上传/.test(menuState.menuText));
  await capture(main, 'web-pause.png');
  await tapKey(main, 'Escape', 'Escape', 27);
  await waitState(main, 'running');
  assert.equal(await main.evaluate('window.__dinoWeb.activePanel'), null);
  await tapKey(main, 'p', 'KeyP', 80);
  await waitState(main, 'paused');
  await wheel(main, 720, 450, -140);
  await tapKey(main, 'r', 'KeyR', 82);
  await sleep(300);
  const held = await main.evaluate("({ state: window.__dinoGame.state, token: window.__webRunToken, href: location.href })");
  assert.equal(held.state, 'paused');
  assert.equal(held.token, 'stable-run');
  assert.equal(held.href, indexUrl);
  await tapKey(main, 'p', 'KeyP', 80);
  await waitState(main, 'running');
  pass('Esc 暂停菜单与继续正常，暂停时滚轮/R 不再重载或跳转');

  await main.evaluate(`(() => {
    const g = window.__dinoGame;
    g.score = 123;
    g.scoreFloat = 123;
    g.gameOver();
  })()`);
  await waitState(main, 'over');
  await sleep(220);
  const over = await main.evaluate(`(() => ({
    title: document.getElementById('overlayTitle').textContent.trim(),
    desc: document.getElementById('overlayDesc').textContent.trim(),
    score: document.getElementById('overlayScore').textContent.trim(),
    hi: document.getElementById('overlayHi').textContent.trim(),
    saved: JSON.parse(localStorage.getItem('gatehumex_history_v1') || 'null'),
  }))()`);
  assert.equal(over.title, '你死了！');
  assert.equal(over.desc, '空格 - 重新开始');
  assert.equal(over.score, '00123');
  assert.equal(over.hi, '00123');
  assert.equal(over.saved?.best?.score, 123);
  await tapKey(main, ' ', 'Space', 32);
  await waitState(main, 'running');
  await calmGame(main);

  await clickSelector(main, '#historyToggle');
  await waitPanel(main, 'history');
  await waitState(main, 'paused');
  const history = await main.evaluate(`(() => ({
    best: document.getElementById('bestScore').textContent.trim(),
    rows: document.querySelectorAll('#historyList .history-row').length,
    first: document.querySelector('#historyList .history-score')?.textContent.trim(),
  }))()`);
  assert.equal(history.best, '00123');
  assert.equal(history.rows, 1);
  assert.equal(history.first, '00123');
  await clickSelector(main, '#historyToggle');
  await waitState(main, 'running');
  pass('死亡结算、历史纪录与重新开始正常');

  await tapKey(main, 'Escape', 'Escape', 27);
  await waitPanel(main, 'menu');
  await clickSelector(main, '#menuSkins');
  await waitPanel(main, 'skins');
  const skins = await main.evaluate(`(() => ({
    characters: document.querySelectorAll('#characterList .character-option').length,
    skinLabels: [...document.querySelectorAll('#skinList .skin-option')].map((el) => el.textContent.trim()),
    extraControls: document.querySelectorAll('#uploadSkinButton, #exportTemplateButton, #skinFileInput, .skin-delete').length,
    preview: document.getElementById('characterPreviewName').textContent.trim(),
  }))()`);
  assert.equal(skins.characters, 4);
  assert.deepEqual(skins.skinLabels, ['原色', '薄荷', '珊瑚', '海盐']);
  assert.equal(skins.extraControls, 0);
  assert.ok(skins.preview.includes('小恐龙'));
  await clickSelector(main, '.skin-option[data-skin="mint"]');
  await sleep(160);
  const picked = await main.evaluate(`(() => {
    window.__dinoGame.syncActiveSkin();
    return {
      dataset: document.documentElement.dataset.skin,
      gameSkin: window.__dinoGame.skin,
      saved: JSON.parse(localStorage.getItem('gatehumex_skin_by_character_v1') || '{}').dino,
    };
  })()`);
  assert.equal(picked.dataset, 'mint');
  assert.equal(picked.gameSkin, 'mint');
  assert.equal(picked.saved, 'mint');

  await clickSelector(main, '#menuToggle');
  await waitPanel(main, 'menu');
  await clickSelector(main, '#menuBossBoard');
  await waitPanel(main, 'bossBoard');
  assert.ok(await main.evaluate("document.querySelectorAll('#achievementList .achievement-row').length >= 20"));
  assert.ok(await main.evaluate("document.querySelectorAll('#bossBoardList .boss-board-row').length >= 6"));
  await clickSelector(main, '#menuToggle');
  await waitPanel(main, 'menu');
  await clickSelector(main, '#menuCodex');
  await waitPanel(main, 'codex');
  assert.equal(await main.evaluate("document.querySelectorAll('#codexList .codex-group').length"), 5);
  await clickSelector(main, '#menuToggle');
  await waitPanel(main, 'menu');
  await main.evaluate("window.__dinoGame.coins = 9999; window.__dinoGame.saveSkillState();");
  await clickSelector(main, '#menuShop');
  await waitPanel(main, 'shop');
  const shopBefore = await main.evaluate("({ wallet: document.getElementById('shopCoins').textContent.trim(), rows: document.querySelectorAll('#shopList .shop-row').length, price: window.__dinoGame.getShopState().skills[0].price, stock: window.__dinoGame.getShopState().skills[0].stock, id: window.__dinoGame.getShopState().skills[0].id })");
  assert.equal(shopBefore.wallet, '9999');
  assert.ok(shopBefore.rows >= 4);
  await clickSelector(main, '#shopList .shop-row .shop-buy');
  await sleep(140);
  const afterBuy = await main.evaluate("(() => { const s = window.__dinoGame.getShopState(); return { coins: s.coins, stock: s.skills[0].stock }; })()");
  assert.equal(afterBuy.coins, 9999 - shopBefore.price);
  assert.equal(afterBuy.stock, shopBefore.stock + 2);
  await clickSelector(main, '#shopList .shop-row .shop-equip');
  await sleep(140);
  assert.equal(await main.evaluate('window.__dinoGame.equippedSkill'), shopBefore.id);
  await clickSelector(main, '#shopUnequip');
  await sleep(120);
  assert.equal(await main.evaluate('window.__dinoGame.equippedSkill'), null);
  await clickSelector(main, '#menuToggle');
  await waitPanel(main, 'menu');
  await clickSelector(main, '#menuResume');
  await waitState(main, 'running');
  await calmGame(main);
  pass('皮肤、成就、图鉴、商店与暂停菜单继续按钮均正常工作');

  await clickSelector(main, '#musicToggle');
  await waitPanel(main, 'music');
  await waitState(main, 'paused');
  await main.evaluate(`(() => {
    const input = document.getElementById('musicVolume');
    input.value = '55';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    const sampleRate = 8000;
    const samples = 640;
    const buffer = new ArrayBuffer(44 + samples * 2);
    const view = new DataView(buffer);
    const text = (offset, value) => { for (let i = 0; i < value.length; i += 1) view.setUint8(offset + i, value.charCodeAt(i)); };
    text(0, 'RIFF'); view.setUint32(4, 36 + samples * 2, true); text(8, 'WAVE'); text(12, 'fmt ');
    view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
    view.setUint32(24, sampleRate, true); view.setUint32(28, sampleRate * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
    text(36, 'data'); view.setUint32(40, samples * 2, true);
    for (let i = 0; i < samples; i += 1) view.setInt16(44 + i * 2, Math.round(Math.sin(i / 9) * 5000), true);
    const file = new File([buffer], '本地测试旋律.wav', { type: 'audio/wav' });
    const transfer = new DataTransfer();
    transfer.items.add(file);
    const picker = document.getElementById('musicFileInput');
    picker.files = transfer.files;
    picker.dispatchEvent(new Event('change', { bubbles: true }));
  })()`);
  await waitFor(async () => main.evaluate("document.querySelectorAll('#musicSelect option').length === 2 && document.getElementById('musicVolumeLabel').textContent.startsWith('55')"), {
    timeoutMs: 4000, intervalMs: 60, label: '本地音乐导入',
  });
  assert.equal(await main.evaluate("document.getElementById('musicSelect').selectedOptions[0].textContent.trim()"), '本地测试旋律');
  await clickSelector(main, '#musicToggle');
  await waitState(main, 'running');
  await calmGame(main);
  pass('音乐面板音量与本地导入正常');

  await reload(main);
  const persisted = await main.evaluate(`(() => {
    window.__dinoGame.syncActiveSkin();
    const select = document.getElementById('musicSelect');
    return {
      state: window.__dinoGame.state,
      title: document.getElementById('overlayTitle').textContent.trim(),
      desc: document.getElementById('overlayDesc').textContent.trim(),
      skin: window.__dinoGame.skin,
      hi: document.getElementById('hiScore').textContent.trim(),
      historyCount: window.__dinoGame.getHistory().recent.length,
      music: select.selectedOptions[0]?.textContent.trim(),
    };
  })()`);
  assert.equal(persisted.state, 'idle');
  assert.equal(persisted.title, '开始奔跑');
  assert.equal(persisted.desc, '按空格或点击画面开始游戏');
  assert.equal(persisted.skin, 'mint');
  assert.equal(persisted.hi, '00123');
  assert.equal(persisted.historyCount, 1);
  assert.equal(persisted.music, '本地测试旋律');
  pass('刷新后首页回到纯游戏待开始状态，皮肤、纪录与音乐偏好保留');

  const legacyUrl = `${indexUrl}?mode=invincible&target=https%3A%2F%2Fexample.com%2F&error=ERR_INTERNET_DISCONNECTED&return=1&demo=1&from=token`;
  await navigate(main, legacyUrl);
  const legacy = await main.evaluate(`(() => ({
    title: document.getElementById('overlayTitle').textContent.trim(),
    invincible: window.__dinoWeb.invincible,
    gameInvincible: window.__dinoGame.invincibleMode,
    datasetMode: document.documentElement.dataset.mode || null,
    text: document.body.innerText,
  }))()`);
  assert.equal(legacy.title, '开始奔跑');
  assert.equal(legacy.invincible, false);
  assert.equal(legacy.gameInvincible, false);
  assert.equal(legacy.datasetMode, null);
  assert.ok(!/example\.com|ERR_INTERNET|Gitee|重试|搜索/.test(legacy.text));
  await main.evaluate("window.__webIdleToken = 'stay-here'");
  await wheel(main, 720, 450, -140);
  await tapKey(main, 'r', 'KeyR', 82);
  await sleep(320);
  assert.equal(await main.evaluate('window.__webIdleToken'), 'stay-here');
  assert.equal(await main.evaluate('location.href'), legacyUrl);
  pass('旧插件 URL 参数不生效，待开始时滚轮/R 不重载不跳转');

  await setViewport(main, 1024, 600);
  await navigate(main, indexUrl);
  await sleep(180);
  const compact = await main.evaluate(`(() => {
    const rect = (sel) => { const r = document.querySelector(sel).getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; };
    return { brand: rect('#gameBrand'), hero: rect('.overlay-content'), inventory: rect('#inventory'), top: rect('#topActions'), sw: document.documentElement.scrollWidth, iw: innerWidth, sh: document.documentElement.scrollHeight, ih: innerHeight };
  })()`);
  inside(compact.brand, 1024, 600, '紧凑品牌');
  inside(compact.hero, 1024, 600, '紧凑开始内容');
  assert.ok(!overlaps(compact.brand, compact.inventory));
  assert.ok(!overlaps(compact.brand, compact.hero));
  assert.equal(compact.sw, compact.iw);
  assert.equal(compact.sh, compact.ih);
  await capture(main, 'web-compact.png');
  pass('1024×600 紧凑桌面布局沿用原版自适应，无溢出与遮挡');

  // 手机端：使用真实 Android UA + 触屏事件，覆盖多种横屏尺寸。
  const mobileOpened = await openPage(browser.port, 'about:blank');
  mobile = mobileOpened.page;
  await mobile.send('Log.enable');
  watchPage(mobile, 'mobile');
  await mobile.send('Emulation.setUserAgentOverride', {
    userAgent: 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36',
    platform: 'Linux armv8l',
  });
  await mobile.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await setViewport(mobile, 844, 390, { mobile: true, dpr: 2 });
  await navigate(mobile, indexUrl);

  const mobileSizes = [[932, 430], [844, 390], [800, 360], [740, 360], [667, 375], [640, 360], [568, 320]];
  for (const [width, height] of mobileSizes) {
    await setViewport(mobile, width, height, { mobile: true, dpr: 2 });
    await sleep(180);
    const geo = await mobileGeometry(mobile, width, height, 'idle');
    const label = `${width}×${height}`;
    assert.equal(geo.isMobile, true, `${label} 应识别为移动端`);
    assert.equal(geo.isPortrait, false, `${label} 应为横屏状态`);
    assert.equal(geo.rotateHidden, true, `${label} 旋转提示应隐藏`);
    assert.equal(geo.controlsDisplay, 'none', `${label} 待开始时触控键应隐藏`);
    assert.equal(geo.scrollWidth, geo.innerWidth, `${label} 横向不应溢出`);
    assert.equal(geo.scrollHeight, geo.innerHeight, `${label} 纵向不应溢出`);
    inside(geo.topActions, width, height, `${label} 顶栏`);
    inside(geo.brand, width, height, `${label} 品牌`);
    inside(geo.hero, width, height, `${label} 开始内容`);
    assert.ok(!overlaps(geo.brand, geo.hero), `${label} 品牌不应遮挡开始内容`);
  }
  await setViewport(mobile, 844, 390, { mobile: true, dpr: 2 });
  await sleep(220);
  await capture(mobile, 'web-mobile-home.png');
  pass('手机端横屏待开始界面通过 7 种尺寸检查', mobileSizes.map(([w, h]) => `${w}×${h}`).join(' / '));

  await touchTap(mobile, 600, 190, 80);
  await waitState(mobile, 'running');
  await calmGame(mobile);
  await sleep(380);
  for (const [width, height] of mobileSizes) {
    await setViewport(mobile, width, height, { mobile: true, dpr: 2 });
    await sleep(180);
    const geo = await mobileGeometry(mobile, width, height, 'running');
    const label = `${width}×${height}`;
    assert.equal(geo.state, 'running', `${label} 应保持运行`);
    assert.equal(geo.isMobile, true);
    assert.equal(geo.controlsDisplay, 'block', `${label} 运行时应显示触控键`);
    assert.equal(geo.overlayHidden, true, `${label} 运行时开始遮罩应隐藏`);
    assert.equal(geo.scrollWidth, geo.innerWidth);
    assert.equal(geo.scrollHeight, geo.innerHeight);
    assert.equal(geo.buttons.length, 4);
    for (const button of geo.buttons) {
      assert.ok(button.display !== 'none' && button.visibility !== 'hidden' && button.opacity > 0.5, `${label} ${button.id} 应可见`);
      inside(button, width, height, `${label} ${button.id}`);
    }
    for (let i = 0; i < geo.buttons.length; i += 1) {
      for (let j = i + 1; j < geo.buttons.length; j += 1) {
        assert.ok(!overlaps(geo.buttons[i], geo.buttons[j]), `${label} ${geo.buttons[i].id} 与 ${geo.buttons[j].id} 不应重叠`);
      }
    }
    inside(geo.topActions, width, height, `${label} 顶栏`);
  }
  await setViewport(mobile, 844, 390, { mobile: true, dpr: 2 });
  await sleep(220);
  await capture(mobile, 'web-mobile-game.png');
  pass('手机端运行界面通过 7 种尺寸检查，四个触控键均可见、在视口内且互不重叠');

  const jumpRect = await rectOf(mobile, '#mobileJump');
  await touchTap(mobile, jumpRect.x + jumpRect.w / 2, jumpRect.y + jumpRect.h / 2, 75);
  await waitFor(async () => mobile.evaluate("window.__dinoGame.dino.airborne && window.__dinoGame.dino.airJumps === 1"), {
    timeoutMs: 1800, intervalMs: 30, label: '手机跳跃键',
  });
  await waitFor(async () => mobile.evaluate('!window.__dinoGame.dino.airborne'), {
    timeoutMs: 3500, intervalMs: 45, label: '手机跳跃落地',
  });
  const crouchRect = await rectOf(mobile, '#mobileCrouch');
  await touchStart(mobile, crouchRect.x + crouchRect.w / 2, crouchRect.y + crouchRect.h / 2);
  await sleep(90);
  assert.equal(await mobile.evaluate('window.__dinoGame.dino.duckHeld'), true);
  await touchEnd(mobile);
  await sleep(80);
  assert.equal(await mobile.evaluate('window.__dinoGame.dino.duckHeld'), false);
  pass('手机触屏跳跃与按住/松开蹲下正常');

  await tapKey(mobile, 'p', 'KeyP', 80);
  await waitState(mobile, 'paused');
  await setViewport(mobile, 390, 844, { mobile: true, dpr: 2 });
  await waitFor(async () => mobile.evaluate("document.documentElement.classList.contains('is-portrait') && !document.getElementById('rotateDevice').hidden"), {
    timeoutMs: 2500, intervalMs: 50, label: '手机竖屏提示',
  });
  const portrait = await mobileGeometry(mobile, 390, 844, 'portrait');
  assert.equal(portrait.isPortrait, true);
  assert.equal(portrait.rotateHidden, false);
  assert.equal(portrait.rotateDisplay, 'flex');
  await capture(mobile, 'web-mobile-rotate.png');
  await setViewport(mobile, 844, 390, { mobile: true, dpr: 2 });
  await waitFor(async () => mobile.evaluate("!document.documentElement.classList.contains('is-portrait') && document.getElementById('rotateDevice').hidden"), {
    timeoutMs: 2500, intervalMs: 50, label: '旋转回横屏',
  });
  pass('手机竖屏引导显示、转回横屏后自动隐藏');

  assert.deepEqual(pageErrors, [], `页面脚本/控制台错误:\n${pageErrors.join('\n')}`);
  const external = allRequests.filter(({ url }) => url && !url.startsWith('file:') && !url.startsWith('data:') && !url.startsWith('blob:') && url !== 'about:blank');
  assert.deepEqual(external, [], `存在外部请求:\n${external.map((item) => `${item.label}: ${item.url}`).join('\n')}`);
  pass('全流程无脚本异常、无外部请求，全部为本地资源', `${allRequests.length} 个请求`);
  console.log(`\n全部通过：${passed.length} 项检查`);
} finally {
  try { await mobile?.close(); } catch {}
  try { await main?.close(); } catch {}
  try { await browser?.close(); } catch {}
  if (tempRoot) {
    const resolvedTemp = path.resolve(tempRoot);
    const expectedParent = path.resolve(tempParent) + path.sep;
    if (resolvedTemp.startsWith(expectedParent)) {
      await rm(resolvedTemp, { recursive: true, force: true });
    }
  }
}
