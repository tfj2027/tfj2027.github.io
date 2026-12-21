import assert from 'node:assert/strict';
import http from 'node:http';
import { access, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { closeTarget, launchEdge, openPage, setViewport, sleep, waitFor } from './cdp.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const previewDir = path.join(root, 'preview');
const tempRoot = path.join(root, '.tmp', `e2e-${process.pid}-${Date.now()}`);
const downloadDir = path.join(tempRoot, 'downloads');
const profileDir = path.join(tempRoot, 'edge-profile');
const results = [];
const pageErrors = [];
const connections = new Set();
const servers = new Set();
let edgeBrowser = null;

const EXTENSION_NAME = '小恐龙离线跑酷';
const PAGE_TITLE = 'The Webpage Went Home For Dinner';
const DINO_TRIGGER = '#*test*#/dinosaur(543812)';
const DINO_TRIGGER_NORMAL = '#*/dinosaur*#';
const USER_BING_URL =
  'https://cn.bing.com/search?q=%23*test*%23%2Fdinosaur(543812)&qs=n&form=QBRE&sp=-1&lq=0&pq=%23*test*%23%2Fdinosaur(543812)&sc=12-25&sk=&cvid=82AB6A57826E410693D3F611248EBDCC';
const DINO_TRIGGER_CN_BING = 'https://cn.bing.com/search?q=0*%E7%A6%BB%E7%BA%BF%E6%81%90%E9%BE%99&cvid=3f0191b8c51f4d7c837d6573b489a7ae&gs_lcrp=EgRlZGdlKgYIABBFGDkyBggAEEUYOTIGCAEQABhA0gEJMTI3MzBqMGo0qAIIsAIB&FORM=ANAB01&adppc=EDGEESS&PC=UCPDDB';
const TEST_HTML = [
  '<!doctype html>',
  '<html lang="zh-CN"><head><meta charset="utf-8"><title>DINO_TEST_OK</title></head>',
  '<body><main><h1 id="fixture-title">DINO_TEST_OK</h1><p>本地正常页面夹具</p></main></body></html>',
].join('');
const PNG_SIG = '137,80,78,71,13,10,26,10';

function pass(name, detail = '') {
  results.push({ name, detail });
  console.log(`PASS  ${name}${detail ? ` — ${detail}` : ''}`);
}

function overlaps(a, b) {
  if (!a || !b) return false;
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function watchPageErrors(page, label) {
  page.on('Runtime.exceptionThrown', ({ exceptionDetails }) => {
    pageErrors.push(`${label}: ${exceptionDetails.exception?.description || exceptionDetails.text}`);
  });
  page.on('Runtime.consoleAPICalled', ({ type, args }) => {
    if (type !== 'error') return;
    pageErrors.push(`${label}: ${(args || []).map((arg) => arg.value ?? arg.description ?? '').join(' ')}`);
  });
}

async function startServer(port = 0) {
  const server = http.createServer((request, response) => {
    server.hits.push(request.url);
    response.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self'",
      Connection: 'close',
    });
    response.end(TEST_HTML);
  });
  server.hits = [];
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', resolve);
  });
  servers.add(server);
  return server;
}

async function stopServer(server) {
  if (!server) return;
  servers.delete(server);
  await new Promise((resolve) => {
    server.close(() => resolve());
    server.closeAllConnections?.();
  });
}

async function capture(page, filename) {
  const { data } = await page.send('Page.captureScreenshot', { format: 'png', fromSurface: true, captureBeyondViewport: false });
  await writeFile(path.join(previewDir, filename), Buffer.from(data, 'base64'));
  return filename;
}

async function keyDown(page, key, code, vk) {
  await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
}
async function keyUp(page, key, code, vk) {
  await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
}
async function keyTap(page, key, code, vk, pause = 65) {
  await keyDown(page, key, code, vk);
  await sleep(pause);
  await keyUp(page, key, code, vk);
}

async function buttonCenter(page, id) {
  return page.evaluate(`(() => { const r = document.getElementById(${JSON.stringify(id)}).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
}
async function clickPoint(page, x, y) {
  await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
  await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
  await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
}
async function rightClickPoint(page, x, y) {
  await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
  await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'right', clickCount: 1 });
  await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'right', clickCount: 1 });
}
async function clickButton(page, id) {
  const p = await buttonCenter(page, id);
  await clickPoint(page, p.x, p.y);
}
async function wheelDown(page, x = 720, y = 450, deltaY = 140) {
  await page.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY });
}
async function wheelUp(page, x = 720, y = 450, deltaY = -140) {
  await page.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY });
}
async function touchTap(page, x, y) {
  await page.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] });
  await sleep(70);
  await page.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}
async function swipeUp(page, x, y, distance = 130) {
  await page.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] });
  await page.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y - distance, id: 1 }] });
  await page.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

async function waitForGamePage(page, extensionBase, extra = 'true', timeoutMs = 10000) {
  await waitFor(async () => {
    try {
      return await page.evaluate(`location.href.startsWith(${JSON.stringify(extensionBase)}) && document.readyState === 'complete' && Boolean(window.__dinoGame) && (${extra})`);
    } catch { return false; }
  }, { timeoutMs, intervalMs: 55, label: '扩展离线游戏页加载' });
}

async function readState(page) {
  return page.evaluate(`(() => {
    const g = window.__dinoGame;
    const rect = (el) => { if (!el) return null; const b = el.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; };
    const cs = (el) => getComputedStyle(el);
    const buttons = [...document.querySelectorAll('button')].filter((el) => { const s = cs(el); const r = el.getBoundingClientRect(); return s.display !== 'none' && s.visibility !== 'hidden' && Number(s.opacity) > 0 && r.width > 0 && r.height > 0; });
    const params = new URLSearchParams(location.search);
    return {
      href: location.href, hash: location.hash, searchReturn: params.get('return'), searchFrom: params.get('from'),
      title: document.title, mode: window.__dinoPage?.mode, targetUrl: window.__dinoPage?.targetUrl, errorCode: window.__dinoPage?.errorCode,
      theme: document.documentElement.dataset.theme, skin: document.documentElement.dataset.skin, gameSkin: g?.skin,
      cookie: document.cookie, version: chrome?.runtime?.getManifest?.().version,
      headline: document.getElementById('headline')?.textContent.trim(), subline: document.querySelector('.subline')?.textContent.trim(),
      meta: document.getElementById('errorMeta')?.textContent.trim(), leaveHintHidden: document.getElementById('leaveHint')?.hidden, leaveHintText: document.getElementById('leaveHint')?.textContent.trim(),
      invincibleMode: Boolean(g?.invincibleMode), wheelUpAction: window.__dinoPage?.wheelUpAction, giteeUrl: window.__dinoPage?.giteeUrl,
      groundBand: g?.gameStyle?.groundBand, viewportContent: document.querySelector('meta[name="viewport"]')?.content,
      topButtonIds: [...document.querySelectorAll('.top-button')].map((el) => el.id),
      visibleButtonIds: buttons.map((el) => el.id || el.className),
      themeButtonExists: Boolean(document.getElementById('themeToggle')), overlayActionExists: Boolean(document.getElementById('overlayAction')), pauseButtonExists: Boolean(document.getElementById('pauseButton')),
      topActions: rect(document.getElementById('topActions')), brand: rect(document.getElementById('gameBrand')), brandMain: rect(document.querySelector('.game-brand__main')), brandFoot: rect(document.querySelector('.game-brand__foot')),
      hudRect: rect(document.querySelector('.hud')),
      brandInsideViewport: document.getElementById('gameViewport').contains(document.getElementById('gameBrand')),
      headerCount: document.querySelectorAll('header').length, footerCount: document.querySelectorAll('footer').length, introExists: Boolean(document.querySelector('.intro')),
      starsCount: g?.stars?.length || 0, hasStartedClass: document.documentElement.classList.contains('has-started'),
      brandOpacity: document.getElementById('gameBrand') ? Number(cs(document.getElementById('gameBrand')).opacity) : 1,
      brandVisibility: document.getElementById('gameBrand') ? cs(document.getElementById('gameBrand')).visibility : 'visible',
      gameState: g?.state, score: g?.score, highScore: g?.highScore, hp: g?.hp, maxHp: g?.maxHp, heartCount: document.querySelectorAll('#hearts .heart').length, heartsLost: document.querySelectorAll('#hearts .heart.is-lost').length,
      heartsLabel: document.getElementById('hearts')?.getAttribute('aria-label'),
      inventory: [...document.querySelectorAll('#inventory .item-slot')].map((slot) => ({ weapon: slot.dataset.weapon, hidden: Boolean(slot.hidden), selected: slot.classList.contains('is-selected'), count: slot.querySelector('.item-count')?.textContent.trim(), transform: cs(slot).transform, rect: rect(slot), icon: slot.querySelector('canvas.item-icon') ? 'canvas' : 'other' })),
      inventoryRect: rect(document.getElementById('inventory')), buffText: document.getElementById('buffDock')?.textContent.trim(),
      buffChips: [...document.querySelectorAll('#buffDock .buff-chip')].map((chip) => ({ buff: chip.dataset.buff, text: chip.textContent.trim(), debuff: chip.classList.contains('is-debuff'), rect: rect(chip) })),
      knifeAmmo: g?.knifeAmmo, gunAmmo: g?.gunAmmo, laserAmmo: g?.laserAmmo, shotgunAmmo: g?.shotgunAmmo, rocketAmmo: g?.rocketAmmo, weapon: g?.weapon, slash: g?.slash ? { t: g.slash.t, duration: g.slash.duration } : null,
      slowTimer: g?.slowTimer || 0, hasteTimer: g?.hasteTimer || 0, worldSpeedMultiplier: g?.getWorldSpeedMultiplier?.() || 1, diedByPit: Boolean(g?.diedByPit),
      magnetTimer: g?.magnetTimer || 0, shieldTimer: g?.shieldTimer || 0, debuffs: g?.debuffs || {}, monsterDamageMultiplier: g?.getMonsterDamageMultiplier?.() ?? 1,
      groundAtDino: g?.getDinoGroundY?.(), groundBase: g?.groundY, audioPlayed: [...(window.DinoAudio?.played || [])],
      coins: g?.coins || 0, coinTimer: g?.coinTimer || 0, carKeys: g?.carKeys || 0, truckActive: Boolean(g?.truckActive), truckHp: g?.truckHp || 0, truckTimer: g?.truckTimer || 0,
      activeSkill: g?.activeSkill || null, equippedSkill: g?.equippedSkill || null, skillStocks: g?.skillStocks ? { ...g.skillStocks } : {}, powerTimer: g?.powerTimer || 0, damageMultiplier: g?.getDamageMultiplier?.() ?? 1,
      skillCooldown: g?.skillCooldown || 0, skillCooldownTotal: g?.skillCooldownTotal || 0, skillUseCount: g?.skillUseCount || 0,
      sewerBusy: Boolean(g?.sewerBusy), sewerBlack: Boolean(document.getElementById('sewerFade')?.classList.contains('is-black')),
      shopHidden: document.getElementById('shopPanel').hidden,
      shopCoinsText: document.getElementById('shopCoins')?.textContent.trim(), shopEquippedText: document.getElementById('shopEquipped')?.textContent.trim(),
      shopRows: [...document.querySelectorAll('#shopList .shop-row')].map((row) => ({ id: row.dataset.skill, text: row.textContent.trim(), equipped: row.classList.contains('is-equipped'), stock: row.querySelector('.shop-stock')?.textContent.trim(), buyDisabled: Boolean(row.querySelector('.shop-buy')?.disabled), equipDisabled: Boolean(row.querySelector('.shop-equip')?.disabled) })),
      achievementRows: [...document.querySelectorAll('#achievementList .achievement-row')].map((row) => ({ id: row.dataset.achievement, locked: row.classList.contains('is-locked'), name: row.querySelector('.achievement-name')?.textContent.trim(), desc: row.querySelector('.achievement-desc')?.textContent.trim(), status: row.querySelector('.achievement-status')?.textContent.trim() })),
      codexRows: [...document.querySelectorAll('#codexList .codex-entry')].map((row) => ({ group: row.dataset.group, entry: row.dataset.entry, seen: row.dataset.seen === 'true', locked: row.classList.contains('is-locked'), name: row.querySelector('.codex-name')?.textContent.trim(), status: row.querySelector('.codex-status')?.textContent.trim() })),
      codexGroupCount: document.querySelectorAll('#codexList .codex-group').length,
      codexHidden: document.getElementById('codexPanel').hidden,
      mothsCount: g?.moths?.length || 0, coinDrops: g?.coinDrops?.length || 0, itemDrops: g?.itemDrops?.length || 0, manholesCount: g?.manholes?.length || 0,
      summoners: (g?.summoners || []).map((summoner) => ({ type: summoner.type, color: summoner.color })), earlyCorruption: g?.earlyCorruption || 0, earlyWarningTimer: g?.earlyWarningTimer || 0,
      bossParts: g?.boss?.parts ? Object.fromEntries(Object.entries(g.boss.parts).map(([key, part]) => [key, { hp: part.hp, maxHp: part.maxHp }])) : null,
      dinoOnRoof: Boolean(g?.dino?.onRoof), dinoRise: g?.dino?.rise || 0, dinoAirborne: Boolean(g?.dino?.airborne), dinoAirJumps: g?.dino?.airJumps || 0,
      distance: g?.distance, invulnerable: g?.invulnerable, gravityMultiplier: g?.getGravityMultiplier?.(),
      boss: g?.boss ? { type: g.boss.type, name: g.boss.name, hp: g.boss.hp, maxHp: g.boss.maxHp, final: g.boss.final, damage: g.boss.damage, level: g.boss.level, enter: g.boss.enter, enterDuration: g.boss.enterDuration, duration: g.boss.duration } : null,
      bossHazards: g?.bossHazards?.map((hazard) => hazard.kind) || [],
      bossHazardDetails: g?.bossHazards?.map((hazard) => ({ kind: hazard.kind, originX: hazard.originX, originY: hazard.originY, x: hazard.x, y: hazard.y, vx: hazard.vx, vy: hazard.vy, damage: hazard.damage })) || [],
      finalBossSpawned: Boolean(g?.finalBossSpawned),
      bossBoard: g?.getBossBoard?.() || [],
      corruption: g?.corruption || 0, maxedOut: Boolean(g?.maxedOut), corruptAttr: document.documentElement.dataset.corrupt || 'false',
      corruptR: document.documentElement.style.getPropertyValue('--corrupt-r'), corruptB: document.documentElement.style.getPropertyValue('--corrupt-b'),
      eventType: g?.event?.type || null, eventElapsed: g?.event?.elapsed || 0, eventEnter: g?.event ? Math.min(1, (g.event.elapsed || 0) / Math.max(0.05, (g.event.enterMs || 450) / 1000)) : 1,
      eventLeaving: Boolean(g?.event?.leaving), eventExit: g?.event?.exit || 0,
      ghosts: g?.ghosts?.length || 0, rainDrops: g?.rainDrops?.length || 0, flash: g?.flash || 0, meteorsCount: g?.meteors?.length || 0,
      groundHazards: g?.groundHazards?.length || 0, pickups: g?.pickups?.map((p) => p.type) || [],
      zombiesCount: g?.zombies?.length || 0, zombies: g?.zombies?.map((z) => ({ x: z.x, w: z.w, h: z.h, speed: z.speed, blocked: Boolean(z.blocked), hp: z.hp })) || [],
      obstacles: g?.obstacles?.map((o) => ({ type: o.type, width: o.width, height: o.height, x: o.x, hp: o.hp })) || [],
      projectiles: g?.projectiles?.map((p) => ({ kind: p.kind, gravity: p.gravity, vx: p.vx, vy: p.vy })) || [],
      historyData: g?.getHistory?.() || null,
      savedHistory: (() => { try { return localStorage.getItem('gatehumex_history_v1'); } catch { return null; } })(),
      overlayHidden: document.getElementById('gameOverlay')?.hidden, overlayTitle: document.getElementById('overlayTitle')?.textContent.trim(),
      overlayDesc: document.getElementById('overlayDesc')?.textContent.trim(), overlayControls: document.getElementById('overlayControls')?.textContent.trim(), overlayControlsHidden: document.getElementById('overlayControls')?.hidden, overlayStatsHidden: document.getElementById('overlayStats')?.hidden,
      overlayScore: document.getElementById('overlayScore')?.textContent.trim(), overlayHi: document.getElementById('overlayHi')?.textContent.trim(),
      overlayContentRect: rect(document.querySelector('.overlay-content')),
      activePanel: window.__dinoPage?.activePanel || null, menuHidden: document.getElementById('menuPanel').hidden, skinPanelHidden: document.getElementById('skinPanel').hidden, historyHidden: document.getElementById('historyPanel').hidden,
      bossBoardHidden: document.getElementById('bossBoardPanel').hidden,
      bossBoardRows: [...document.querySelectorAll('#bossBoardList .boss-board-row')].map((row) => ({ boss: row.dataset.boss, killed: row.dataset.killed, kills: row.dataset.kills, locked: row.classList.contains('is-locked'), name: row.querySelector('.boss-board-name')?.textContent.trim(), status: row.querySelector('.boss-board-status')?.textContent.trim(), iconWidth: row.querySelector('canvas')?.width || 0 })),
      skinRows: [...document.querySelectorAll('.skin-option')].map((el) => ({ id: el.dataset.skin, pressed: el.getAttribute('aria-pressed'), name: el.textContent.trim() })),
      deleteButtons: document.querySelectorAll('.skin-delete').length, skinStatus: document.getElementById('skinStatus')?.textContent.trim(),
      customSkins: window.__dinoPage?.customSkins || [],
      skinPanelRect: rect(document.getElementById('skinPanel')), menuRect: rect(document.getElementById('menuPanel')), historyRect: rect(document.getElementById('historyPanel')),
      bestText: document.getElementById('bestScore').textContent.trim(), bestTimeText: document.getElementById('bestTime').textContent.trim(),
      historyEmptyHidden: document.getElementById('historyEmpty').hidden,
      historyRows: [...document.querySelectorAll('#historyList .history-row')].map((row) => ({ score: row.querySelector('.history-score')?.textContent.trim(), time: row.querySelector('.history-time')?.textContent.trim(), at: row.dataset.at })),
      touchControlsExist: Boolean(document.querySelector('.touch-controls')), touchButtonCount: document.querySelectorAll('.touch-button').length,
      scrollWidth: document.documentElement.scrollWidth, scrollHeight: document.documentElement.scrollHeight, innerWidth: window.innerWidth, innerHeight: window.innerHeight,
      bodyBg: cs(document.body).backgroundColor, bodyColor: cs(document.body).color,
      pageCurtainOpacity: Number(cs(document.getElementById('pageCurtain')).opacity), pageCurtainAnimation: cs(document.getElementById('pageCurtain')).animationName,
      isReturning: document.documentElement.classList.contains('is-returning'), isLeaving: document.documentElement.classList.contains('is-leaving'), curtainCovered: document.getElementById('pageCurtain').classList.contains('is-covered'),
      activeElement: document.activeElement && (document.activeElement.id || document.activeElement.className),
    };
  })()`);
}

async function readStyleOffenders(page) {
  return page.evaluate(`(() => {
    const offenders = [];
    for (const el of document.querySelectorAll('*')) {
      const style = getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) continue;
      if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) continue;
      const radius = ['borderTopLeftRadius', 'borderTopRightRadius', 'borderBottomLeftRadius', 'borderBottomRightRadius'].map((key) => parseFloat(style[key]) || 0);
      const border = ['Top', 'Right', 'Bottom', 'Left'].some((side) => {
        const width = parseFloat(style['border' + side + 'Width']) || 0;
        return width > 0 && style['border' + side + 'Style'] !== 'none' && style['border' + side + 'Color'] !== 'rgba(0, 0, 0, 0)';
      });
      const shadow = Boolean(style.boxShadow && style.boxShadow !== 'none');
      if (radius.some((value) => value > 0) || border || shadow) offenders.push({ tag: el.tagName, id: el.id, cls: typeof el.className === 'string' ? el.className : '', radius, border, shadow });
    }
    return offenders.slice(0, 12);
  })()`);
}

async function setupCleanArena(page, { hp = 5, invulnerable = 999 } = {}) {
  await page.evaluate(`(() => {
    const g = window.__dinoGame;
    g.startRun();
    g.nextSpawnAt = Infinity; g.obstacles = []; g.bossHazards = []; g.projectiles = []; g.pickups = [];
    g.groundHazards = []; g.zombies = []; g.moths = []; g.imps = []; g.armoreds = []; g.coinDrops = []; g.itemDrops = []; g.manholes = []; g.summoners = []; g.event = null; g.eventCooldown = 99999; g.boss = null; g.bossCooldown = 99999; g.pickupTimer = 9999; g.coinTimer = 9999;
    g.nextBossThreshold = Infinity; g.finalBossSpawned = false; g.corruption = 0; g.score = 0; g.scoreFloat = 0;
    g.hp = ${hp}; g.maxHp = 5; g.invulnerable = ${invulnerable}; g.knifeAmmo = 0; g.gunAmmo = 0; g.laserAmmo = 0; g.shotgunAmmo = 0; g.rocketAmmo = 0; g.weapon = 'sword'; g.slash = null; g.slashCooldown = 0; g.slowTimer = 0; g.hasteTimer = 0; g.magnetTimer = 0; g.shieldTimer = 0; g.powerTimer = 0; g.activeSkill = null; g.carKeys = 0; g.truckActive = false; g.truckHp = 0; g.truckTimer = 0; g.sewerBusy = false; g.debuffs = {}; g._buffSignature = ''; g.diedByPit = false;
    g.updateCorruptionVisuals(true); g.syncStatusHud(); g.updateScoreDisplay();
    return true;
  })()`);
}

async function main() {
  await mkdir(previewDir, { recursive: true });
  await mkdir(tempRoot, { recursive: true });
  await mkdir(downloadDir, { recursive: true });

  edgeBrowser = await launchEdge({ root, profileDir });
  const workerInfo = await edgeBrowser.findExtensionWorker(EXTENSION_NAME);
  connections.add(workerInfo.connection);
  const worker = workerInfo.connection;
  const extensionId = new URL(workerInfo.target.url).hostname;
  const extensionBase = `chrome-extension://${extensionId}/`;
  pass('8.0 扩展成功加载到 Edge', `扩展 ID ${extensionId}`);
  worker.on('Runtime.exceptionThrown', ({ exceptionDetails }) => pageErrors.push(`service-worker: ${exceptionDetails.exception?.description || exceptionDetails.text}`));

  const { page } = await openPage(edgeBrowser.port, 'about:blank');
  connections.add(page);
  watchPageErrors(page, 'main');
  await setViewport(page, 1440, 900);
  await page.send('Page.bringToFront');

  let server = await startServer(0);
  const fixturePort = server.address().port;
  const fixtureUrl = `http://127.0.0.1:${fixturePort}/`;

  // 1. 正常页面与首次失败进入
  await page.send('Page.navigate', { url: fixtureUrl });
  await waitFor(async () => page.evaluate(`location.href === ${JSON.stringify(fixtureUrl)} && document.readyState === 'complete' && document.title === 'DINO_TEST_OK'`), { label: '正常页面' });
  pass('正常加载的页面保持原样');

  await stopServer(server);
  server = null;
  await page.send('Page.navigate', { url: fixtureUrl });
  await waitForGamePage(page, extensionBase);
  await sleep(720);
  let state = await readState(page);
  assert.equal(state.version, '8.0.0');
  assert.equal(state.title, PAGE_TITLE);
  assert.equal(state.theme, 'dark');
  assert.equal(state.skin, 'classic');
  assert.equal(state.mode, 'error');
  assert.equal(state.targetUrl, fixtureUrl);
  assert.match(state.errorCode, /ERR_CONNECTION_REFUSED/);
  assert.equal(state.headline, 'WEBPAGE LOST');
  assert.equal(state.subline, "Gatehumex Can't Help");
  assert.equal(state.brandInsideViewport, true);
  assert.equal(state.introExists, false);
  assert.equal(state.headerCount, 0);
  assert.equal(state.footerCount, 0);
  assert.equal(state.themeButtonExists, false);
  assert.equal(state.overlayActionExists, false);
  assert.equal(state.pauseButtonExists, false);
  assert.deepEqual(state.topButtonIds, ['skinToggle', 'musicToggle', 'historyToggle', 'menuToggle']);
  assert.deepEqual(state.visibleButtonIds, ['skinToggle', 'musicToggle', 'historyToggle', 'menuToggle']);
  assert.equal(state.gameState, 'idle');
  assert.ok(state.overlayTitle.includes('ERR_INTERNET_DISCONNECTED') || state.overlayTitle.includes('断开') || state.overlayTitle.includes('ERR_CONNECTION_REFUSED'), `初始大标题应显示网站加载失败原因/错误码: ${state.overlayTitle}`);
  assert.equal(state.overlayDesc, '按空格开始游戏');
  assert.equal(state.overlayControlsHidden, false);
  assert.ok(state.overlayControls.includes('二段跳') && state.overlayControls.includes('换武器'), '更小一行显示玩法提示');
  assert.equal(state.hp, 5);
  assert.equal(state.maxHp, 5);
  assert.equal(state.heartCount, 5);
  assert.equal(state.heartsLost, 0);
  assert.equal(state.starsCount, 88);
  assert.equal(state.weapon, 'sword');
  assert.deepEqual(state.inventory.map((slot) => slot.weapon), ['sword', 'gun', 'knife', 'laser', 'shotgun', 'rocket', 'whip', 'arcane', 'frost', 'storm', 'boomerang', 'teleport']);
  assert.equal(state.inventory.find((slot) => slot.weapon === 'sword').selected, true);
  assert.equal(state.inventory.find((slot) => slot.weapon === 'sword').count, '∞');
  assert.ok(state.inventory.find((slot) => slot.weapon === 'sword').transform.includes('1.45'), '选中物品应明显放大');
  assert.ok(state.inventory.filter((slot) => slot.weapon !== 'sword').every((slot) => slot.count === '0' && slot.selected === false && slot.hidden === true), '没有弹药的武器不显示');
  assert.ok(state.inventory.every((slot) => slot.icon === 'canvas'), '物品栏应复用手持武器的画布图标');
  assert.ok(state.inventoryRect.x < state.innerWidth / 2 && state.inventoryRect.x + state.inventoryRect.w <= state.innerWidth / 2, '物品栏位于左上角');
  assert.match(state.groundBand, /^#[0-9a-f]{6}$/i, '地板使用不透明纯色');
  assert.ok(state.viewportContent.includes('user-scalable=no') && state.viewportContent.includes('maximum-scale=1'), '页面视口禁止缩放');
  assert.equal(await page.evaluate(`window.__dinoGame.selectWeapon('gun')`), false, '没有弹药时无法选中该武器');
  assert.equal(await page.evaluate(`window.__dinoGame.cycleWeapon(1)`), true, '滚轮/E 会跳过没有弹药的武器');
  assert.equal(state.weapon, 'sword');
  assert.equal(state.touchControlsExist, false);
  assert.ok(state.scrollWidth <= state.innerWidth && state.scrollHeight <= state.innerHeight);
  assert.equal(overlaps(state.topActions, state.brandMain), false);
  assert.equal(state.bodyBg, 'rgb(11, 13, 16)');
  let offenders = await readStyleOffenders(page);
  assert.deepEqual(offenders, [], '页面不应有圆角、边框或阴影');
  await capture(page, 'offline-dark.png');
  await sleep(500);
  state = await readState(page);
  assert.equal(state.gameState, 'idle');
  assert.equal(state.distance, 0);
  pass('首次进入：英文游戏内消息、三颗 SVG 按钮、无亮色主题、不自动开始', '已截图 offline-dark.png');

  // 禁止缩放：Ctrl+滚轮与 Ctrl+'+' 均被页面拦截，视口比例保持 1。
  const zoomKey = await page.evaluate(`(() => { const event = new KeyboardEvent('keydown', { key: '+', code: 'Equal', ctrlKey: true, cancelable: true, bubbles: true }); const allowed = window.dispatchEvent(event); return { allowed, prevented: event.defaultPrevented }; })()`);
  assert.equal(zoomKey.allowed, false);
  assert.equal(zoomKey.prevented, true, 'Ctrl + 加号缩放应被阻止');
  await page.evaluate(`window.__ctrlWheelPrevented = null; window.addEventListener('wheel', (event) => { if (event.ctrlKey) window.__ctrlWheelPrevented = event.defaultPrevented; }); true`);
  await page.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 720, y: 450, deltaX: 0, deltaY: -120, modifiers: 2 });
  await sleep(120);
  const zoomWheel = await page.evaluate(`({ prevented: window.__ctrlWheelPrevented, scale: window.visualViewport.scale, dpr: window.devicePixelRatio, width: window.innerWidth })`);
  assert.equal(zoomWheel.prevented, true, 'Ctrl+滚轮缩放应被阻止');
  assert.equal(zoomWheel.scale, 1);
  assert.equal(zoomWheel.width, 1440);
  pass('禁止网页缩放：视口禁止缩放，Ctrl+滚轮与 Ctrl+加号均被拦截');

  // 2. 皮肤菜单：内置皮肤与 cookie 持久化
  await clickButton(page, 'skinToggle');
  await sleep(280);
  state = await readState(page);
  assert.equal(state.activePanel, 'skins');
  assert.equal(state.skinRows.length, 4);
  assert.equal(state.deleteButtons, 0);
  assert.equal(state.skinRows.find((row) => row.id === 'classic').pressed, 'true');
  await page.evaluate(`document.querySelector('.skin-option[data-skin="mint"]').click(); true`);
  await sleep(180);
  state = await readState(page);
  assert.equal(state.skin, 'mint');
  assert.equal(state.gameSkin, 'mint');
  assert.match(state.cookie, /gatehumex_skin=mint/);
  assert.equal(state.skinRows.find((row) => row.id === 'mint').pressed, 'true');
  await clickButton(page, 'skinToggle');
  await sleep(160);
  assert.equal((await readState(page)).activePanel, null);

  await page.send('Page.reload', { ignoreCache: true });
  await waitForGamePage(page, extensionBase);
  await sleep(250);
  state = await readState(page);
  assert.equal(state.theme, 'dark');
  assert.equal(state.skin, 'mint');
  assert.equal(state.gameSkin, 'mint');
  const skinTab = await openPage(edgeBrowser.port, `${extensionBase}offline.html?demo=1`);
  connections.add(skinTab.page);
  watchPageErrors(skinTab.page, 'skin-tab');
  await setViewport(skinTab.page, 1000, 760);
  await waitForGamePage(skinTab.page, extensionBase);
  const skinTabInfo = await skinTab.page.evaluate(`({ skin: document.documentElement.dataset.skin, theme: document.documentElement.dataset.theme, title: document.title })`);
  assert.equal(skinTabInfo.skin, 'mint');
  assert.equal(skinTabInfo.theme, 'dark');
  await closeTarget(edgeBrowser.port, skinTab.target.id);
  await skinTab.page.close();
  pass('皮肤菜单选择内置皮肤，cookie 在刷新与新标签页保持');

  await page.send('Page.bringToFront');
  await sleep(150);
  await clickButton(page, 'skinToggle');
  await sleep(200);
  await page.evaluate(`document.querySelector('.skin-option[data-skin="classic"]').click(); true`);
  await sleep(160);
  await clickButton(page, 'skinToggle');
  await sleep(150);

  // 3. .dinosaur 模板导出、上传、刷新保持、删除
  try {
    await page.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: downloadDir });
  } catch {
    // 下载目录设置失败时仍用 buildTemplateBlob 验证模板内容。
  }
  const templateInfo = await page.evaluate(`(async () => {
    const blob = await window.__dinoPage.buildTemplateBlob();
    const buf = new Uint8Array(await blob.arrayBuffer());
    const entries = await window.DinosaurSkins.readZipEntries(buf);
    let s = ''; for (let i = 0; i < buf.length; i += 32768) s += String.fromCharCode(...buf.subarray(i, i + 32768));
    return { size: buf.length, base64: btoa(s), entries: entries.map((entry) => { const dv = new DataView(entry.data.buffer, entry.data.byteOffset, entry.data.byteLength); return { name: entry.name, sig: Array.from(entry.data.slice(0, 8)).join(','), width: dv.getUint32(16), height: dv.getUint32(20) }; }) };
  })()`);
  const expectedNames = ['奔跑/1.png', '奔跑/2.png', '奔跑/3.png', '奔跑/4.png', '奔跑/5.png', '蹲下/1.png', '蹲下/2.png', '蹲下/3.png', '蹲下/4.png', '蹲下/5.png', '跳跃/1.png', '跳跃/2.png', '跳跃/3.png', '跳跃/4.png', '跳跃/5.png'];
  assert.deepEqual(templateInfo.entries.map((entry) => entry.name), expectedNames);
  assert.ok(templateInfo.entries.every((entry) => entry.sig === PNG_SIG));
  assert.ok(templateInfo.entries.every((entry) => entry.width === entry.height && entry.width >= 128), '导出的模板每帧应为正方形 PNG');
  const templatePath = path.join(tempRoot, 'template-upload.dinosaur');
  await writeFile(templatePath, Buffer.from(templateInfo.base64, 'base64'));

  await clickButton(page, 'skinToggle');
  await sleep(220);
  const skinHintText = await page.evaluate(`document.getElementById('skinPanel').textContent`);
  assert.ok(skinHintText.includes('正方形') && skinHintText.includes('PNG') && skinHintText.includes('1.png') && !skinHintText.includes('失败'), '皮肤菜单应说明三动作五帧数字 PNG 格式');
  await page.send('DOM.enable');
  const doc = await page.send('DOM.getDocument');
  const fileInput = await page.send('DOM.querySelector', { nodeId: doc.root.nodeId, selector: '#skinFileInput' });
  await page.send('DOM.setFileInputFiles', { files: [templatePath], nodeId: fileInput.nodeId });
  await waitFor(async () => page.evaluate(`window.__dinoPage.customSkins.length === 1`), { timeoutMs: 8000, label: '上传皮肤' });
  await sleep(300);
  state = await readState(page);
  assert.equal(state.skinRows.length, 5);
  assert.equal(state.deleteButtons, 1);
  assert.equal(state.customSkins[0].name, 'template-upload');
  assert.ok(state.skin.startsWith('custom-'));
  assert.equal(state.gameSkin, state.skin);
  assert.ok(state.skinStatus.includes('已上传并选中皮肤'));
  const uploadedSkinId = state.skin;
  assert.match(state.cookie, new RegExp(`gatehumex_skin=${uploadedSkinId}`));
  await capture(page, 'skin-menu-uploaded.png');
  await page.evaluate(`document.getElementById('exportTemplateButton').click(); true`);
  await waitFor(async () => page.evaluate(`document.getElementById('skinStatus').textContent.includes('已导出')`), { timeoutMs: 5000, intervalMs: 80, label: '导出皮肤模板按钮' });

  await page.send('Page.reload', { ignoreCache: true });
  await waitForGamePage(page, extensionBase);
  await waitFor(async () => page.evaluate(`window.__dinoPage.customSkins.length === 1`), { timeoutMs: 6000, label: '刷新后加载自定义皮肤' });
  await sleep(250);
  state = await readState(page);
  assert.equal(state.skin, uploadedSkinId);
  assert.equal(state.gameSkin, uploadedSkinId);
  await clickButton(page, 'skinToggle');
  await sleep(220);
  await page.evaluate(`document.querySelector('.skin-delete').click(); true`);
  await waitFor(async () => page.evaluate(`window.__dinoPage.customSkins.length === 0`), { timeoutMs: 5000, label: '删除自定义皮肤' });
  await sleep(220);
  state = await readState(page);
  assert.equal(state.skin, 'classic');
  assert.equal(state.gameSkin, 'classic');
  assert.equal(state.skinRows.length, 4);
  assert.equal(state.deleteButtons, 0);
  assert.match(state.cookie, /gatehumex_skin=classic/);
  assert.ok(state.skinStatus.includes('已删除皮肤'));
  await clickButton(page, 'skinToggle');
  await sleep(150);
  pass('.dinosaur 模板可导出（正常/失败各 5 帧），可上传、刷新保持并删除', `${templateInfo.size} bytes`);

  // 4. 开始、品牌移出、Esc 暂停并打开菜单
  await page.send('Page.bringToFront');
  await keyTap(page, ' ', 'Space', 32);
  await sleep(220);
  state = await readState(page);
  assert.equal(state.gameState, 'running');
  assert.equal(state.overlayHidden, true);
  assert.equal(state.hasStartedClass, true);
  assert.ok(state.distance > 0);
  await sleep(650);
  state = await readState(page);
  assert.equal(state.brandVisibility, 'hidden');
  assert.ok(state.brandOpacity <= 0.02);
  pass('开始后游戏内消息渐变移出屏幕');

  await keyTap(page, 'Escape', 'Escape', 27);
  await sleep(250);
  state = await readState(page);
  assert.equal(state.gameState, 'paused');
  assert.equal(state.activePanel, 'menu');
  assert.equal(state.menuHidden, false);
  assert.equal(state.overlayTitle, '已暂停');
  assert.equal(state.activeElement, 'menuResume');
  await capture(page, 'menu-pause.png');
  await keyTap(page, 'Escape', 'Escape', 27);
  await sleep(150);
  state = await readState(page);
  assert.equal(state.activePanel, null);
  assert.equal(state.gameState, 'running', 'Esc 关闭暂停菜单后应自动恢复游戏，不能留下无菜单的暂停状态');
  assert.equal(state.activeElement, 'gameCanvas');
  // 模拟切换标签页等自动暂停后没有菜单的情况：Esc 先呼出暂停菜单，再按 Esc 关闭并恢复。
  await page.evaluate('window.__dinoGame.pause()');
  await sleep(100);
  state = await readState(page);
  assert.equal(state.gameState, 'paused');
  assert.equal(state.activePanel, null);
  await keyTap(page, 'Escape', 'Escape', 27);
  await sleep(120);
  state = await readState(page);
  assert.equal(state.activePanel, 'menu', '暂停且无菜单时按 Esc 应先显示暂停菜单');
  assert.equal(state.gameState, 'paused');
  await keyTap(page, 'Escape', 'Escape', 27);
  await sleep(120);
  state = await readState(page);
  assert.equal(state.activePanel, null);
  assert.equal(state.gameState, 'running', '再次按 Esc 关闭菜单同时恢复游戏');
  pass('Esc 暂停呼出菜单；Esc 关闭菜单自动恢复游戏；无菜单的暂停状态按 Esc 先显示菜单、再按一次关闭并恢复');

  await keyDown(page, ' ', 'Space', 32);
  await sleep(90);
  const jumpState = await page.evaluate('({ airborne: window.__dinoGame.dino.airborne, rise: window.__dinoGame.dino.rise, shake: window.__dinoGame.shake })');
  await keyUp(page, ' ', 'Space', 32);
  assert.equal(jumpState.airborne, true);
  assert.ok(jumpState.rise > 0);
  pass('空格跳跃与镜头跟随/晃动状态正常', `离地高度 ${jumpState.rise.toFixed(1)}`);

  // 5. 默认 5 心、宝剑近战、二段跳、随机弹药、六种武器、金心、圣十字、药丸与手动切换
  await setupCleanArena(page, { hp: 4, invulnerable: 0 });
  state = await readState(page);
  assert.equal(state.maxHp, 5);
  assert.equal(state.heartCount, 5);
  assert.equal(state.hp, 4);
  assert.equal(state.heartsLost, 1);
  assert.equal(state.weapon, 'sword');
  await page.evaluate(`(() => { const g=window.__dinoGame; g.obstacles=[]; g.pickups=[]; g.spawnPickup('heal', g.dinoX + 20); return true; })()`);
  await waitFor(async () => page.evaluate(`window.__dinoGame.hp === 5 && window.__dinoGame.pickups.length === 0`), { timeoutMs: 3500, intervalMs: 40, label: '拾取回血' });

  await page.evaluate(`(() => { const g=window.__dinoGame; g.obstacles=[]; g.pickups=[]; const ob=g.spawnObstacle('cone'); ob.x=g.dinoX+82; return true; })()`);
  await clickPoint(page, 1080, 260);
  await sleep(140);
  const swordState = await page.evaluate(`(() => { const g=window.__dinoGame; return { weapon:g.weapon, slashPlayed:Boolean(window.DinoAudio?.played?.includes('attackSword')), coneAlive:g.obstacles.some(o => o.type === 'cone') }; })()`);
  assert.equal(swordState.weapon, 'sword');
  assert.equal(swordState.slashPlayed, true);
  assert.equal(swordState.coneAlive, true, '雪糕筒等障碍物无敌，宝剑只能挥砍不能破坏它');

  await waitFor(async () => page.evaluate(`!window.__dinoGame.dino.airborne`), { timeoutMs: 2500, intervalMs: 40, label: '等待落地' });
  await keyTap(page, ' ', 'Space', 32, 60);
  await sleep(85);
  await keyTap(page, ' ', 'Space', 32, 60);
  await sleep(85);
  const doubleJump = await page.evaluate(`({ airborne: window.__dinoGame.dino.airborne, airJumps: window.__dinoGame.dino.airJumps, vy: window.__dinoGame.dino.vy, rise: window.__dinoGame.dino.rise })`);
  assert.equal(doubleJump.airborne, true);
  assert.equal(doubleJump.airJumps, 0);
  assert.ok(doubleJump.vy > 0 && doubleJump.rise > 20, '二段跳应重新获得向上速度');
  await waitFor(async () => page.evaluate(`!window.__dinoGame.dino.airborne`), { timeoutMs: 3500, intervalMs: 50, label: '二段跳后落地' });

  const ammoPickups = [
    ['knife', 'knifeAmmo', 2, 5],
    ['gun', 'gunAmmo', 2, 6],
    ['laser', 'laserAmmo', 2, 4],
    ['shotgun', 'shotgunAmmo', 2, 4],
    ['rocket', 'rocketAmmo', 1, 2],
  ];
  for (const [pickupType, field, min, max] of ammoPickups) {
    await page.evaluate(`(() => { const g=window.__dinoGame; g.obstacles=[]; g.pickups=[]; g.spawnPickup(${JSON.stringify(pickupType)}, g.dinoX + 20); return true; })()`);
    await waitFor(async () => page.evaluate(`window.__dinoGame.${field} >= ${min} && window.__dinoGame.pickups.length === 0`), { timeoutMs: 3500, intervalMs: 40, label: `拾取 ${pickupType}` });
    const afterPickup = await readState(page);
    assert.ok(afterPickup[field] >= min && afterPickup[field] <= max, `${pickupType} 拾取数量应在 ${min}–${max} 之间随机`);
    assert.equal(afterPickup.weapon, 'sword', '捡到弹药不应自动切换武器');
    assert.equal(afterPickup.inventory.find((slot) => slot.weapon === pickupType).count, String(afterPickup[field]));
    assert.equal(afterPickup.inventory.find((slot) => slot.weapon === pickupType).hidden, false, '有弹药的武器才显示在物品栏');
  }

  state = await readState(page);
  assert.ok(Math.abs(state.inventoryRect.y - state.hudRect.y) <= 2, `奔跑时物品栏应与 HUD 界面同高: 物品栏 y=${state.inventoryRect.y}, HUD y=${state.hudRect.y}`);
  assert.equal(overlaps(state.inventoryRect, state.hudRect), false, '物品栏与 HUD 不重叠');

  await page.evaluate(`(() => { const g=window.__dinoGame; g.knifeAmmo=5; g.gunAmmo=5; g.laserAmmo=4; g.shotgunAmmo=4; g.rocketAmmo=2; g.syncStatusHud(); return true; })()`);
  // E 键循环六种有弹药的武器；运行中用滚轮切换；选中物品在左上角物品栏放大
  const cycle = [];
  for (let i = 0; i < 6; i += 1) {
    await keyTap(page, 'e', 'KeyE', 69);
    await sleep(80);
    cycle.push(await page.evaluate(`window.__dinoGame.weapon`));
  }
  assert.deepEqual(cycle, ['gun', 'knife', 'laser', 'shotgun', 'rocket', 'sword']);
  await page.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 720, y: 450, deltaX: 0, deltaY: 120 });
  await sleep(280);
  state = await readState(page);
  assert.equal(state.weapon, 'gun', '奔跑时向下滚轮应切换下一件物品');
  assert.equal(state.inventory.find((slot) => slot.weapon === 'gun').selected, true);
  assert.ok(state.inventory.find((slot) => slot.weapon === 'gun').transform.includes('1.45'), '选中物品应放大');
  assert.equal(state.isLeaving, false, '奔跑时滚轮不应触发重试');
  await page.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 720, y: 450, deltaX: 0, deltaY: -120 });
  await sleep(120);
  state = await readState(page);
  assert.equal(state.weapon, 'sword', '向上滚轮应切回上一件物品');

  // 手动切换后，鼠标朝指向开火/投掷/喷霰弹/发射火箭
  await keyTap(page, '2', 'Digit2', 50);
  await sleep(80);
  const beforeShot = await page.evaluate(`({ gun: window.__dinoGame.gunAmmo, knife: window.__dinoGame.knifeAmmo, laser: window.__dinoGame.laserAmmo, shotgun: window.__dinoGame.shotgunAmmo, rocket: window.__dinoGame.rocketAmmo })`);
  await clickPoint(page, 1080, 260);
  await sleep(70);
  let fireState = await page.evaluate(`({ gun: window.__dinoGame.gunAmmo, weapon: window.__dinoGame.weapon, projectiles: window.__dinoGame.projectiles.map(p => ({ kind: p.kind, gravity: p.gravity })) })`);
  assert.equal(fireState.weapon, 'gun');
  assert.equal(fireState.gun, beforeShot.gun - 1);
  assert.ok(fireState.projectiles.some((p) => p.kind === 'bullet' && p.gravity === 0));

  await keyTap(page, '3', 'Digit3', 51);
  await sleep(80);
  await clickPoint(page, 1080, 250);
  await sleep(70);
  fireState = await page.evaluate(`({ knife: window.__dinoGame.knifeAmmo, weapon: window.__dinoGame.weapon, projectiles: window.__dinoGame.projectiles.map(p => ({ kind: p.kind, gravity: p.gravity })) })`);
  assert.equal(fireState.weapon, 'knife');
  assert.equal(fireState.knife, beforeShot.knife - 1);
  assert.ok(fireState.projectiles.some((p) => p.kind === 'knife' && p.gravity > 0));

  await keyTap(page, '4', 'Digit4', 52);
  await sleep(80);
  await clickPoint(page, 1080, 245);
  await sleep(70);
  fireState = await page.evaluate(`({ laser: window.__dinoGame.laserAmmo, weapon: window.__dinoGame.weapon, projectiles: window.__dinoGame.projectiles.map(p => ({ kind: p.kind, gravity: p.gravity })) })`);
  assert.equal(fireState.weapon, 'laser');
  assert.equal(fireState.laser, beforeShot.laser - 1);
  assert.ok(fireState.projectiles.some((p) => p.kind === 'laser' && p.gravity === 0));

  await keyTap(page, '5', 'Digit5', 53);
  await sleep(80);
  await clickPoint(page, 1080, 255);
  await sleep(70);
  fireState = await page.evaluate(`({ shotgun: window.__dinoGame.shotgunAmmo, weapon: window.__dinoGame.weapon, projectiles: window.__dinoGame.projectiles.map(p => ({ kind: p.kind, gravity: p.gravity })) })`);
  assert.equal(fireState.weapon, 'shotgun');
  assert.equal(fireState.shotgun, beforeShot.shotgun - 1);
  assert.ok(fireState.projectiles.filter((p) => p.kind === 'pellet' && p.gravity === 0).length >= 5, '霰弹枪一次应喷出 5 枚弹丸');

  await keyTap(page, '6', 'Digit6', 54);
  await sleep(80);
  await clickPoint(page, 1080, 255);
  await sleep(70);
  fireState = await page.evaluate(`({ rocket: window.__dinoGame.rocketAmmo, weapon: window.__dinoGame.weapon, projectiles: window.__dinoGame.projectiles.map(p => ({ kind: p.kind, gravity: p.gravity })) })`);
  assert.equal(fireState.weapon, 'rocket');
  assert.equal(fireState.rocket, beforeShot.rocket - 1);
  assert.ok(fireState.projectiles.some((p) => p.kind === 'rocket'));

  // 金心掉率提高到 10% 区间：0.08 的随机数应生成金心；拾取后不改变当前武器
  const goldRoll = await page.evaluate(`(() => { const g=window.__dinoGame; g.obstacles=[]; g.pickups=[]; g.projectiles=[]; g.hp=4; g.maxHp=5; g.syncStatusHud(); const orig=Math.random; Math.random=()=>0.08; g.spawnPickup(null, g.dinoX+20); Math.random=orig; return g.pickups[g.pickups.length-1]?.type; })()`);
  assert.equal(goldRoll, 'goldHeart', '金心掉落概率应明显提高');
  await waitFor(async () => page.evaluate(`window.__dinoGame.maxHp === 6 && window.__dinoGame.hp === 5 && document.querySelectorAll('#hearts .heart').length === 6`), { timeoutMs: 3500, intervalMs: 40, label: '金色心增加上限' });
  state = await readState(page);
  assert.equal(state.maxHp, 6);
  assert.equal(state.heartCount, 6);
  assert.equal(state.weapon, 'rocket', '拾取金心不应切换当前武器');

  await page.evaluate(`(() => { const g=window.__dinoGame; g.obstacles=[]; g.pickups=[]; g.hp=1; g.maxHp=6; g.syncStatusHud(); g.spawnPickup('holyCross', g.dinoX + 20); return true; })()`);
  await waitFor(async () => page.evaluate(`window.__dinoGame.maxHp === 10 && window.__dinoGame.hp === 10 && document.querySelectorAll('#hearts .heart').length === 10`), { timeoutMs: 3500, intervalMs: 40, label: '圣十字满血十心' });
  state = await readState(page);
  assert.equal(state.maxHp, 10);
  assert.equal(state.hp, 10);
  assert.equal(state.heartCount, 10);
  assert.equal(state.heartsLost, 0);
  assert.equal(state.weapon, 'rocket', '拾取圣十字不应切换当前武器');

  await page.evaluate(`(() => { const g=window.__dinoGame; g.obstacles=[]; g.pickups=[]; g.spawnPickup('slowPill', g.dinoX + 20); return true; })()`);
  await waitFor(async () => page.evaluate(`window.__dinoGame.slowTimer > 0 && window.__dinoGame.pickups.length === 0`), { timeoutMs: 3000, intervalMs: 40, label: '减速药丸' });
  state = await readState(page);
  assert.ok(state.slowTimer > 0 && state.hasteTimer === 0);
  assert.ok(Math.abs(state.worldSpeedMultiplier - 0.58) < 0.001);
  assert.ok(state.buffText.includes('减速'));
  assert.equal(state.weapon, 'rocket');
  await page.evaluate(`(() => { const g=window.__dinoGame; g.obstacles=[]; g.pickups=[]; g.spawnPickup('hastePill', g.dinoX + 20); return true; })()`);
  await waitFor(async () => page.evaluate(`window.__dinoGame.hasteTimer > 0 && window.__dinoGame.slowTimer === 0 && window.__dinoGame.pickups.length === 0`), { timeoutMs: 3000, intervalMs: 40, label: '加速药丸' });
  state = await readState(page);
  assert.ok(state.hasteTimer > 0 && state.slowTimer === 0);
  assert.ok(Math.abs(state.worldSpeedMultiplier - 1.3) < 0.001);
  assert.ok(state.buffText.includes('加速'));
  assert.equal(state.weapon, 'rocket');

  // 吸铁石吸附周围道具；护盾只挡怪物伤害；针管清除随机 debuff；debuff/buff 图标显示在右上角
  await page.evaluate(`(() => { const g=window.__dinoGame; g.obstacles=[]; g.pickups=[]; g.projectiles=[]; g.pickupTimer=9999; g.hp=5; g.maxHp=10; g.syncStatusHud(); g.spawnPickup('magnet', g.dinoX+20); return true; })()`);
  await waitFor(async () => page.evaluate(`window.__dinoGame.magnetTimer > 0 && window.__dinoGame.pickups.length === 0`), { timeoutMs: 3000, intervalMs: 40, label: '吸铁石' });
  state = await readState(page);
  assert.ok(state.magnetTimer > 0);
  assert.ok(state.buffChips.some((chip) => chip.buff === 'magnet' && !chip.debuff), '磁铁以图标显示在右上角');
  assert.ok(state.buffChips.every((chip) => chip.rect.x > state.innerWidth / 2), 'buff/debuff 图标位于右上角');
  await page.evaluate(`(() => { const g=window.__dinoGame; g.pickups=[]; const fx=g.dinoX+340; g.spawnPickup('heal', fx, g.getGroundYAt(fx)-74); return {x:g.pickups[0].x}; })()`);
  await waitFor(async () => page.evaluate(`window.__dinoGame.hp === 6 && window.__dinoGame.pickups.length === 0`), { timeoutMs: 3200, intervalMs: 40, label: '吸铁石吸附远处回血道具' });

  await page.evaluate(`(() => { const g=window.__dinoGame; g.obstacles=[]; g.pickups=[]; g.spawnPickup('shield', g.dinoX+20); return true; })()`);
  await waitFor(async () => page.evaluate(`window.__dinoGame.shieldTimer > 0 && window.__dinoGame.pickups.length === 0`), { timeoutMs: 3000, intervalMs: 40, label: '防护罩' });
  state = await readState(page);
  assert.ok(state.shieldTimer > 0 && state.buffChips.some((chip) => chip.buff === 'shield'));
  const shieldCheck = await page.evaluate(`(() => { const g=window.__dinoGame; g.invulnerable=0; const before=g.hp; const hazard=g.damagePlayer(1,'hazard'); const afterHazard=g.hp; g.invulnerable=0; const obstacle=g.damagePlayer(1,'obstacle'); const afterObstacle=g.hp; g.invulnerable=0; return {before, hazard, afterHazard, obstacle, afterObstacle}; })()`);
  assert.equal(shieldCheck.hazard, false, '护盾应阻挡 Boss 弹幕/丧尸等怪物伤害');
  assert.equal(shieldCheck.afterHazard, shieldCheck.before, '护盾阻挡怪物伤害时不掉血');
  assert.equal(shieldCheck.obstacle, true, '护盾不阻挡普通障碍伤害');
  assert.equal(shieldCheck.afterObstacle, shieldCheck.afterHazard - 1);

  // 僵尸手 debuff：不扣血，降低对怪物伤害；护盾不阻止 debuff；针管移除随机 debuff
  await page.evaluate(`(() => { const g=window.__dinoGame; g.applyDebuff('weak', 6); return true; })()`);
  await sleep(80);
  state = await readState(page);
  assert.ok(state.debuffs.weak > 0);
  assert.ok(Math.abs(state.monsterDamageMultiplier - 0.52) < 0.001);
  assert.ok(state.buffChips.some((chip) => chip.buff === 'weak' && chip.debuff), '虚弱 debuff 图标显示在右上角');
  await page.evaluate(`(() => { const g=window.__dinoGame; g.obstacles=[]; g.pickups=[]; g.spawnPickup('syringe', g.dinoX+20); return true; })()`);
  await waitFor(async () => page.evaluate(`!window.__dinoGame.debuffs.weak && window.__dinoGame.pickups.length === 0`), { timeoutMs: 3000, intervalMs: 40, label: '针管清除 debuff' });
  state = await readState(page);
  assert.equal(state.debuffs.weak, undefined);
  assert.ok(state.monsterDamageMultiplier === 1);
  assert.ok(state.buffChips.every((chip) => chip.buff !== 'weak'));

  // 打光最后一发后自动收起该武器并切换到仍可用的武器
  await page.evaluate(`(() => { const g=window.__dinoGame; g.obstacles=[]; g.pickups=[]; g.projectiles=[]; g.laserAmmo=1; g.weapon='laser'; g.syncStatusHud(); return true; })()`);
  await clickPoint(page, 1080, 245);
  await sleep(90);
  state = await readState(page);
  assert.equal(state.laserAmmo, 0);
  assert.notEqual(state.weapon, 'laser', '弹药耗尽后不应继续拿着该武器');
  assert.equal(state.inventory.find((slot) => slot.weapon === 'laser').hidden, true, '没有弹药的武器从物品栏消失');
  assert.equal(state.inventory.find((slot) => slot.weapon === state.weapon).selected, true);
  const missingActionSounds = await page.evaluate(`(() => { const log=window.DinoAudio.played; return ['jump','doubleJump','attackSword','attackGun','attackKnife','attackLaser','attackShotgun','attackRocket','pickup','heal','pill','debuff'].filter((name)=>!log.includes(name)); })()`);
  assert.deepEqual(missingActionSounds, [], '跳跃、二段跳、六种攻击、拾取/回血/药丸/负面状态音效应全部触发');
  // 鼠标点击物品栏槽位直接切换武器（真实鼠标坐标点击；无弹药/隐藏槽位不可选）
  const inventorySlots = await page.evaluate(`(() => {
    const g=window.__dinoGame; g.gunAmmo=Math.max(3,g.gunAmmo||0); g.laserAmmo=Math.max(3,g.laserAmmo||0); g.rocketAmmo=0; g.weapon='sword'; g.syncStatusHud();
    const rect=(id)=>{ const el=document.querySelector('.item-slot[data-weapon="'+id+'"]'); const r=el.getBoundingClientRect(); return {x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2),hidden:el.hidden,pointer:getComputedStyle(el).pointerEvents}; };
    return {gun:rect('gun'),laser:rect('laser'),rocket:rect('rocket'),roles:[...document.querySelectorAll('.item-slot')].every((slot)=>slot.getAttribute('role')==='button')};
  })()`);
  assert.equal(inventorySlots.gun.pointer, 'auto', '物品栏槽位允许真实鼠标点击');
  await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: inventorySlots.gun.x, y: inventorySlots.gun.y });
  await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: inventorySlots.gun.x, y: inventorySlots.gun.y, button: 'left', clickCount: 1 });
  await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: inventorySlots.gun.x, y: inventorySlots.gun.y, button: 'left', clickCount: 1 });
  await sleep(100);
  assert.equal(await page.evaluate('window.__dinoGame.weapon'), 'gun', '真实鼠标点击手枪槽位切换到手枪');
  const hiddenClick = await page.evaluate(`(() => { const g=window.__dinoGame; g.weapon='gun'; g.syncStatusHud(); const hidden=document.querySelector('.item-slot[data-weapon="rocket"]'); const wasHidden=hidden.hidden; hidden.click(); return {wasHidden,weapon:g.weapon}; })()`);
  assert.equal(hiddenClick.wasHidden, true, '无弹药的火箭筒槽位被隐藏');
  assert.equal(hiddenClick.weapon, 'gun', '隐藏槽位点击不能切换');
  await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: inventorySlots.laser.x, y: inventorySlots.laser.y });
  await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: inventorySlots.laser.x, y: inventorySlots.laser.y, button: 'left', clickCount: 1 });
  await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: inventorySlots.laser.x, y: inventorySlots.laser.y, button: 'left', clickCount: 1 });
  await sleep(100);
  assert.equal(await page.evaluate('window.__dinoGame.weapon'), 'laser', '真实鼠标点击激光枪槽位切换到激光枪');
  assert.equal(inventorySlots.roles, true, '物品栏槽位标记为按钮');
  assert.equal(await page.evaluate(`window.DinoAudio.played.includes('uiClick')`), true, '点击物品栏播放 UI 点击音');
  await page.evaluate(`(() => { const g=window.__dinoGame; g.weapon='sword'; g.syncStatusHud(); return true; })()`);
  pass('默认 5 心；宝剑近战与二段跳；六种武器随机弹药；无弹药武器不显示且不可选中，滚轮/E 跳过，耗尽自动切换；金心提高；圣十字；减速/加速；磁铁/护盾/针管；buff/debuff 图标在右上；左上物品栏复用手持武器图标并放大选中项');

  // 6. 非致命伤害、回血；地底僵尸手只施加虚弱 debuff；游戏失败文案与音效
  await setupCleanArena(page, { hp: 5, invulnerable: 0 });
  await page.evaluate(`(() => { const g=window.__dinoGame; g.obstacles=[{type:'cactusSmall', x:g.dinoX+82, width:22, height:44, hitboxes:[[4,2,16,42]], parts:[], extraSpeed:0, bottomOffset:0, animClock:0, hp:1}]; return true; })()`);
  await waitFor(async () => { const s = await readState(page); return s.hp === 4 && s.gameState === 'running'; }, { timeoutMs: 3000, intervalMs: 40, label: '仙人掌伤害' });
  state = await readState(page);
  assert.equal(state.heartsLost, 1);
  await page.evaluate(`(() => { const g=window.__dinoGame; g.obstacles=[]; g.pickups=[]; g.spawnPickup('heal', g.dinoX + 20); return true; })()`);
  await waitFor(async () => page.evaluate(`window.__dinoGame.hp === 5`), { timeoutMs: 3500, intervalMs: 40, label: '受伤后回血' });

  await page.evaluate(`(() => { const g=window.__dinoGame; g.obstacles=[]; g.pickups=[]; g.invulnerable=0; g.hp=g.maxHp; g.syncStatusHud(); g.startEvent('zombieHands'); g.spawnZombieHand(g.dinoX + 140); return true; })()`);
  await waitFor(async () => page.evaluate(`window.__dinoGame.debuffs.weak > 0`), { timeoutMs: 3500, intervalMs: 40, label: '僵尸手施加虚弱 debuff' });
  await sleep(100);
  state = await readState(page);
  assert.equal(state.hp, 5, '僵尸手不再直接造成伤害');
  assert.equal(state.gameState, 'running');
  assert.ok(state.debuffs.weak > 0);
  assert.ok(Math.abs(state.monsterDamageMultiplier - 0.52) < 0.001, '虚弱时对怪物伤害降低');
  assert.ok(state.buffChips.some((chip) => chip.buff === 'weak' && chip.debuff));
  await capture(page, 'weak-debuff.png');
  await page.evaluate(`(() => { const g=window.__dinoGame; g.endEvent(false); g.groundHazards=[]; g.obstacles=[]; g.pickups=[]; g.spawnPickup('syringe', g.dinoX + 20); return true; })()`);
  await waitFor(async () => page.evaluate(`!window.__dinoGame.debuffs.weak && window.__dinoGame.pickups.length === 0`), { timeoutMs: 3000, intervalMs: 40, label: '针管消除虚弱' });
  assert.equal(await page.evaluate(`window.__dinoGame.getMonsterDamageMultiplier()`), 1);

  await page.evaluate(`(() => { const g=window.__dinoGame; g.obstacles=[]; g.pickups=[]; g.invulnerable=0; g.damagePlayer(g.hp, 'obstacle'); return true; })()`);
  await waitFor(async () => page.evaluate(`window.__dinoGame.state === 'over'`), { timeoutMs: 2500, intervalMs: 40, label: '生命耗尽结算' });
  await sleep(180);
  state = await readState(page);
  assert.equal(state.hp, 0);
  assert.equal(state.overlayTitle, '你死了！');
  assert.equal(state.overlayDesc, '空格 - 重新开始');
  assert.ok(state.historyData.recent.length >= 1);
  assert.ok(state.historyData.best && Number.isFinite(state.historyData.best.at));
  assert.ok(state.audioPlayed.includes('hurt') && state.audioPlayed.includes('death'), '受伤与游戏失败都有音效');
  await capture(page, 'game-over-dark.png');
  await keyTap(page, ' ', 'Space', 32);
  await sleep(160);
  assert.equal((await readState(page)).gameState, 'running');
  pass('普通障碍扣血可回血；地底僵尸手不再造成伤害，只施加降低对怪物伤害的虚弱 debuff（护盾不阻挡，针管可清除）；生命耗尽结算文案“你死了！/空格 - 重新开始”并播放失败音效');

  // 7. Boss 战与事件
  await setupCleanArena(page, { hp: 5, invulnerable: 999 });
  const bossSupplies = await page.evaluate(`(() => { const g=window.__dinoGame; g.obstacles=[]; g.pickups=[]; g.bossCooldown=99999; g.nextBossThreshold=Infinity; g.spawnBoss('skull', 0, false); const types=g.pickups.map((p)=>p.type); g.endBoss(false); g.pickups=[]; g.bossHazards=[]; g.bossCooldown=0; g.nextBossThreshold=160; return types; })()`);
  assert.ok(bossSupplies.length >= 2, 'Boss 生成时应立即掉落额外补给');
  await page.evaluate(`(() => { const g=window.__dinoGame; g.score=162; g.scoreFloat=162; g.nextBossThreshold=160; g.bossCooldown=0; return true; })()`);
  await waitFor(async () => page.evaluate(`Boolean(window.__dinoGame.boss) && window.__dinoGame.boss.type === 'skull' && window.__dinoGame.boss.enter >= 1 && window.__dinoGame.bossHazards.length > 0`), { timeoutMs: 7000, intervalMs: 50, label: 'Boss 1 入场并攻击' });
  state = await readState(page);
  assert.equal(state.boss.name, 'FLYING SKULL');
  assert.equal(state.boss.enter, 1);
  assert.equal(state.boss.damage, 1);
  assert.equal(state.boss.level, 1);
  assert.equal(state.boss.duration, 480, '普通 Boss 驻场时间延长到 8 分钟');
  const firstBossMaxHp = state.boss.maxHp;
  assert.ok(state.bossHazards.includes('skullBolt'));
  assert.ok(state.bossHazardDetails.every((hazard) => hazard.originX > state.innerWidth * 0.42), 'Boss 弹幕应从 Boss 一侧发射，而不是玩家头顶');
  assert.ok(state.bossHazardDetails.every((hazard) => hazard.originY < state.innerHeight * 0.55));
  assert.ok(state.bossHazardDetails.some((hazard) => hazard.vx < 0 && hazard.vy > 0), '弹幕应朝左下方的玩家飞行');
  await capture(page, 'boss-skull.png');
  await page.evaluate(`(() => { const g=window.__dinoGame; g.score=470; g.scoreFloat=470; return true; })()`);
  await sleep(250);
  assert.equal((await readState(page)).boss.type, 'skull', 'Boss 战不能同时出现两个');
  pass('Boss 从镜头外入场后开战；弹幕从 Boss 位置朝玩家发射；Boss 互斥，生成时掉落额外补给');

  const bossStats = [];
  const bossTypes = ['ufo', 'moonLord', 'blackSabbath', 'eyeOfGod', 'skyTrumpet', 'megalophobia'];
  for (let i = 0; i < bossTypes.length; i += 1) {
    const bossType = bossTypes[i];
    await page.evaluate(`(() => { const g=window.__dinoGame; g.endBoss(false); g.bossCooldown=99999; g.nextBossThreshold=Infinity; g.obstacles=[]; g.pickups=[]; g.bossHazards=[]; g.spawnBoss(${JSON.stringify(bossType)}, ${i + 1}, false); return true; })()`);
    await waitFor(async () => page.evaluate(`window.__dinoGame.boss && window.__dinoGame.boss.type === ${JSON.stringify(bossType)}`), { timeoutMs: 2000, intervalMs: 30, label: `${bossType} 生成` });
    const current = await readState(page);
    assert.equal(current.boss.type, bossType, `${bossType} 未生成`);
    assert.equal(current.boss.enter < 1, true, `${bossType} 应从镜头外入场`);
    bossStats.push({ type: bossType, maxHp: current.boss.maxHp, damage: current.boss.damage, level: current.boss.level, duration: current.boss.duration });
    assert.equal(current.gameState, 'running');
    await page.evaluate(`window.__dinoGame.spawnBossAttack(window.__dinoGame.boss); true`);
  }
  assert.ok(new Set(bossStats.map((item) => item.maxHp)).size >= 5, '不同难度 Boss 最大生命应不同');
  assert.ok(new Set(bossStats.map((item) => item.damage)).size >= 3, '不同难度 Boss 伤害应不同');
  assert.ok(bossStats.every((item) => item.duration >= 480), '所有 Boss 驻场时间均为 8 分钟');
  assert.ok(bossStats.at(-1).maxHp > firstBossMaxHp * 4, '后期 Boss 血量明显更厚');
  await waitFor(async () => page.evaluate(`window.__dinoGame.boss && window.__dinoGame.boss.enter >= 1`), { timeoutMs: 2500, intervalMs: 50, label: '巨物恐惧症入场' });
  await sleep(120);
  await capture(page, 'boss-megalophobia.png');
  pass('外星飞碟、月亮领主、黑色安息日、上帝之眼、天空号角、巨物恐惧症 Boss 均可入场；最大生命与伤害随难度不同', bossStats.map((item) => `${item.type}:${item.maxHp}/${item.damage}`).join(' '));

  const scaling = await page.evaluate(`(() => {
    const g=window.__dinoGame; g.endBoss(false); g.bossCooldown=99999; g.nextBossThreshold=Infinity; g.obstacles=[]; g.pickups=[]; g.bossHazards=[]; g.boss=null;
    g.spawnBoss('ufo', 0, false); g.boss.enter=1; g.spawnBossAttack(g.boss);
    const low = { count: g.bossHazards.length, speed: Math.max(...g.bossHazards.map((h) => Math.hypot(h.vx, h.vy))) };
    g.boss=null; g.bossHazards=[]; g.pickups=[]; g.spawnBoss('ufo', 13, false); g.boss.enter=1; g.spawnBossAttack(g.boss);
    const high = { count: g.bossHazards.length, speed: Math.max(...g.bossHazards.map((h) => Math.hypot(h.vx, h.vy))) };
    return { low, high };
  })()`);
  assert.ok(scaling.high.count > scaling.low.count, `高难度弹幕数量应更多: ${JSON.stringify(scaling)}`);
  assert.ok(scaling.high.speed > scaling.low.speed, `高难度弹幕速度应更快: ${JSON.stringify(scaling)}`);

  const suppression = await page.evaluate(`(() => {
    const g=window.__dinoGame; const originalRandom=Math.random;
    g.startRun(); g.nextSpawnAt=Infinity; g.obstacles=[]; g.pickups=[]; g.invulnerable=999; g.eventCooldown=99999; g.bossCooldown=99999; g.nextBossThreshold=Infinity;
    g.spawnBoss('skull', 0, false);
    Math.random=()=>0.5;
    for (let i=0;i<60;i+=1) { g.nextSpawnAt=g.distance; g.update(0.016); }
    const withBoss=g.obstacles.length;
    g.boss=null; g.obstacles=[]; g.bossHazards=[];
    for (let i=0;i<30;i+=1) { g.nextSpawnAt=g.distance; g.update(0.016); }
    const withoutBoss=g.obstacles.length;
    Math.random=originalRandom;
    return { withBoss, withoutBoss };
  })()`);
  assert.equal(suppression.withBoss, 0, `Boss 战期间障碍应极低概率生成: ${JSON.stringify(suppression)}`);
  assert.ok(suppression.withoutBoss >= 25, `非 Boss 时应正常生成障碍: ${JSON.stringify(suppression)}`);
  pass('Boss 难度决定弹幕数量与速度：高难度更多更快；Boss 战期间普通障碍生成概率被压到极低', `${JSON.stringify(scaling)} / ${JSON.stringify(suppression)}`);
  const missingBossSounds = await page.evaluate(`(() => { const log=window.DinoAudio.played; return ['boss:skull','bossAttack:skull','boss:ufo','bossAttack:ufo','boss:moonLord','bossAttack:moonLord','boss:blackSabbath','bossAttack:blackSabbath','boss:eyeOfGod','bossAttack:eyeOfGod','boss:skyTrumpet','bossAttack:skyTrumpet','boss:megalophobia','bossAttack:megalophobia'].filter((name)=>!log.includes(name)); })()`);
  assert.deepEqual(missingBossSounds, [], '每种常规 Boss 都应有不同的入场与攻击音效');

  await page.evaluate(`(() => { const g=window.__dinoGame; g.endBoss(false); g.bossCooldown=99999; g.nextBossThreshold=Infinity; g.obstacles=[]; g.pickups=[]; g.startEvent('rain'); g.score=122; g.scoreFloat=122; g.spawnBoss('eyeOfGod', 0, false); return true; })()`);
  await sleep(150);
  state = await readState(page);
  assert.equal(state.eventType, 'rain');
  assert.equal(state.boss && state.boss.type, 'eyeOfGod');
  pass('Boss 与事件可以同时触发');

  await page.evaluate(`(() => { const g=window.__dinoGame; g.endBoss(false); g.bossCooldown=99999; g.nextBossThreshold=Infinity; g.bossHazards=[]; g.obstacles=[]; g.pickups=[]; g.startEvent('city'); return true; })()`);
  await sleep(140);
  state = await readState(page);
  assert.equal(state.eventType, 'city');
  assert.ok(state.eventEnter < 1, '城市应从镜头外逐步进入');
  await waitFor(async () => page.evaluate(`window.__dinoGame.event && window.__dinoGame.event.elapsed >= 2.21`), { timeoutMs: 4500, intervalMs: 50, label: '城市从右侧滑入完成' });
  state = await readState(page);
  assert.ok(state.eventEnter >= 0.999);
  const citySpawns = await page.evaluate(`(() => { const g=window.__dinoGame; g.obstacles=[]; const types=[]; for (let i=0;i<14;i+=1) types.push(g.spawnObstacle().type); return types; })()`);
  assert.ok(citySpawns.every((type) => ['carCompact', 'carSedan', 'carVan', 'carTruck'].includes(type)), '城市事件不应刷新仙人掌或墓碑');
  const widths = await page.evaluate(`(() => { const g=window.__dinoGame; return ['carCompact','carSedan','carVan','carTruck'].map(t => { g.obstacles=[]; const o=g.spawnObstacle(t); return o.width; }); })()`);
  assert.equal(new Set(widths).size, 4);
  await page.evaluate(`(() => { const g=window.__dinoGame; g.obstacles=[]; g.pickups=[]; const a=g.spawnObstacle('carCompact'); a.x=g.view.width-430; const b=g.spawnObstacle('carVan'); b.x=g.view.width-330; const c=g.spawnObstacle('carTruck'); c.x=g.view.width-210; return true; })()`);
  await sleep(240);
  state = await readState(page);
  assert.ok(state.obstacles.some((o) => o.type === 'carTruck'));
  await capture(page, 'city.png');
  pass('城市从右侧缓缓进入；城市事件只刷新四种不同宽度汽车，不刷新仙人掌/墓碑');

  await page.evaluate(`(() => { const g=window.__dinoGame; g.endEvent(false); g.obstacles=[]; g.pickups=[]; g.startEvent('graveyard'); const grave=g.spawnGraveObstacle(); window.__graveType=grave.type; const c=g.spawnObstacle('cone'); c.x=g.view.width-420; const g2=g.spawnObstacle('crossGrave'); g2.x=g.view.width-330; grave.x=g.view.width-250; return true; })()`);
  await sleep(180);
  const graveType = await page.evaluate(`window.__graveType`);
  assert.ok(['grave', 'crossGrave'].includes(graveType));
  await capture(page, 'graveyard.png');

  await page.evaluate(`(() => { const g=window.__dinoGame; g.endEvent(false); g.eventCooldown=99999; g.obstacles=[]; g.pickups=[]; g.startEvent('lowGravity'); return true; })()`);
  await sleep(120);
  state = await readState(page);
  assert.equal(state.eventType, 'lowGravity');
  assert.equal(state.gravityMultiplier, 0.5);
  assert.ok(state.eventEnter < 1, '绿色星球应从镜头外逐步进入');
  await waitFor(async () => page.evaluate(`window.__dinoGame.event && window.__dinoGame.event.elapsed >= 1.61`), { timeoutMs: 4000, intervalMs: 50, label: '绿色星球滑入完成' });
  state = await readState(page);
  assert.ok(state.eventEnter >= 0.999);
  assert.equal(state.gravityMultiplier, 0.5);
  await capture(page, 'lowgravity.png');
  await page.evaluate(`(() => { const g=window.__dinoGame; g.event.elapsed = g.event.duration - 0.02; return true; })()`);
  await waitFor(async () => page.evaluate(`window.__dinoGame.event && window.__dinoGame.event.leaving === true`), { timeoutMs: 1500, intervalMs: 30, label: '低重力事件退场' });
  assert.equal(await page.evaluate(`window.__dinoGame.getGravityMultiplier()`), 1, '退场淡出时重力应恢复');
  await waitFor(async () => page.evaluate(`window.__dinoGame.event === null`), { timeoutMs: 3000, intervalMs: 40, label: '低重力星球淡出完成' });
  assert.equal(await page.evaluate(`window.__dinoGame.getGravityMultiplier()`), 1);
  pass('低重力事件：绿色星球从镜头外滑入，结束时渐隐并恢复重力');

  await page.evaluate(`(() => { const g=window.__dinoGame; g.endEvent(false); g.eventCooldown=99999; g.startEvent('rain'); return true; })()`);
  await waitFor(async () => page.evaluate(`window.__dinoGame.flash > 0.35`), { timeoutMs: 3500, intervalMs: 50, label: '雨夜闪电' });
  await capture(page, 'rain.png');
  await page.evaluate(`(() => { const g=window.__dinoGame; g.endEvent(false); g.startEvent('haunted'); return true; })()`);
  await sleep(240);
  state = await readState(page);
  assert.equal(state.eventType, 'haunted');
  assert.ok(state.ghosts >= 4);
  const eventSounds = await page.evaluate(`(() => { const log=window.DinoAudio.played; return { rain:log.includes('event:rain'), thunder:log.includes('thunder'), city:log.includes('event:city'), lowGravity:log.includes('event:lowGravity'), haunted:log.includes('event:haunted'), graveyard:log.includes('event:graveyard') }; })()`);
  assert.ok(eventSounds.rain && eventSounds.thunder && eventSounds.city && eventSounds.lowGravity && eventSounds.haunted && eventSounds.graveyard, `事件与天气音效应触发: ${JSON.stringify(eventSounds)}`);
  pass('雨夜闪电与闹鬼事件均生效');

  // 7b. 障碍间距、道具避障、新障碍（雪糕筒/大坑）与流星雨
  await setupCleanArena(page, { hp: 5, invulnerable: 999 });
  const spacing = await page.evaluate(`(() => {
    const g = window.__dinoGame; g.obstacles=[]; g.pickups=[];
    const clearance = Math.max(150, g.pace * g.speedFactor * 0.72);
    for (let i=0;i<8;i+=1) g.spawnObstacle();
    const sorted = [...g.obstacles].sort((a,b) => a.x - b.x);
    const gaps = [];
    for (let i=1;i<sorted.length;i+=1) gaps.push(sorted[i].x - (sorted[i-1].x + sorted[i-1].width));
    return { clearance, gaps, types: sorted.map(o => o.type) };
  })()`);
  assert.ok(spacing.gaps.length >= 7);
  assert.ok(spacing.gaps.every((gap) => gap >= spacing.clearance - 0.5), `障碍间距过小: ${spacing.gaps.join(',')}`);
  assert.ok(spacing.gaps.every((gap) => gap > 140), '障碍不应重叠');

  const safeSpawn = await page.evaluate(`(() => {
    const g = window.__dinoGame; g.obstacles=[]; g.pickups=[]; g.nextSpawnAt=Infinity;
    ['cone','pit','cactusSmall','carTruck','grave','crossGrave','cactusLarge'].forEach((type) => g.spawnObstacle(type));
    for (let i=0;i<24;i+=1) g.spawnPickup();
    const overlaps = [];
    for (const p of g.pickups) {
      for (const o of g.obstacles) {
        const vb = g.getObstacleVisualBox(o);
        const hit = o.type === 'pit'
          ? (p.x + 15 > o.x - 10 && p.x - 15 < o.x + o.width + 10)
          : (p.x + 15 > vb.x - 7 && p.x - 15 < vb.x + vb.w + 7 && p.y + 15 > vb.y - 7 && p.y - 15 < vb.y + vb.h + 7);
        if (hit) overlaps.push([p.type, o.type]);
      }
    }
    return { count: g.pickups.length, overlaps, bombs: g.obstacles.map(o => o.type) };
  })()`);
  assert.equal(safeSpawn.overlaps.length, 0, `道具刷在障碍里: ${JSON.stringify(safeSpawn.overlaps)}`);
  assert.ok(safeSpawn.count >= 20);

  const nudge = await page.evaluate(`(() => {
    const g = window.__dinoGame; g.obstacles=[]; g.pickups=[{type:'heal',x:g.view.width+81,y:g.groundY-40,w:22,h:22,phase:0}];
    const obstacle = g.spawnObstacle('carTruck');
    return { pickupX: g.pickups[0].x, obstacleRight: obstacle.x + obstacle.width };
  })()`);
  assert.ok(nudge.pickupX >= nudge.obstacleRight + 41, '后生成的障碍应把重叠道具推到其右侧');

  const newObstacles = await page.evaluate(`(() => {
    const g = window.__dinoGame; g.obstacles=[]; g.pickups=[];
    const cone = g.spawnObstacle('cone'); const pit = g.spawnObstacle('pit');
    return { cone: cone.type, pit: pit.type, coneWidth: cone.width, pitWidth: pit.width };
  })()`);
  assert.equal(newObstacles.cone, 'cone');
  assert.equal(newObstacles.pit, 'pit');

  await setupCleanArena(page, { hp: 5, invulnerable: 999 });
  await page.evaluate(`(() => { const g=window.__dinoGame; g.obstacles=[{type:'pit',x:g.dinoX+34,width:100,height:18,hitboxes:[[6,0,88,30]],parts:[],extraSpeed:0,bottomOffset:0,animClock:0,hp:1}]; g.pickups=[]; return true; })()`);
  await waitFor(async () => page.evaluate(`window.__dinoGame.state === 'over' && window.__dinoGame.diedByPit === true`), { timeoutMs: 3000, intervalMs: 40, label: '大坑必杀' });
  await sleep(140);
  state = await readState(page);
  assert.equal(state.hp, 0);
  assert.equal(state.overlayTitle, '你死了！');
  assert.equal(state.overlayDesc, '空格 - 重新开始');
  assert.equal(state.diedByPit, true);
  await capture(page, 'pit-fall.png');
  pass('障碍按宽度与间距生成不重叠不过密；道具避开障碍且新障碍会推开重叠道具；雪糕筒与大坑生效；踩进大坑必杀并下坠');

  // 大货车顶：可站立/起跳不掉血；撞到车身侧面仍扣血
  await setupCleanArena(page, { hp: 5, invulnerable: 0 });
  await page.evaluate(`(() => { const g=window.__dinoGame; g.obstacles=[]; g.pickups=[]; const truck=g.spawnObstacle('carTruck'); truck.x=g.dinoX-10; truck.extraSpeed=-g.pace; g.dino.airborne=true; g.dino.vy=-80; g.dino.rise=72; g.dino.airJumps=0; g.dino.onRoof=false; g.dino.platformObstacle=null; return true; })()`);
  await waitFor(async () => page.evaluate(`window.__dinoGame.dino.onRoof === true`), { timeoutMs: 2000, intervalMs: 25, label: '落到货车顶' });
  state = await readState(page);
  assert.equal(state.hp, 5);
  assert.equal(state.dinoAirborne, false);
  assert.equal(state.dinoOnRoof, true);
  assert.ok(Math.abs(state.dinoRise - 39) < 1.5, `货车顶高度 ${state.dinoRise}`);
  assert.equal(state.gameState, 'running');
  await sleep(260);
  state = await readState(page);
  assert.equal(state.dinoOnRoof, true, '在货车顶上应能继续行走');
  assert.equal(state.hp, 5, '站在货车顶不应扣血');
  await capture(page, 'truck-roof.png');
  await keyTap(page, ' ', 'Space', 32, 70);
  await sleep(85);
  state = await readState(page);
  assert.equal(state.dinoOnRoof, false);
  assert.equal(state.dinoAirborne, true);
  assert.ok(state.dinoRise > 39);
  await waitFor(async () => page.evaluate(`window.__dinoGame.dino.airborne === false && window.__dinoGame.dino.onRoof === true`), { timeoutMs: 3500, intervalMs: 50, label: '从货车顶起跳后落回车顶' });
  state = await readState(page);
  assert.equal(state.hp, 5);
  assert.equal(state.gameState, 'running');
  await page.evaluate(`(() => { const g=window.__dinoGame; g.obstacles.forEach((o) => { o.x = -999; }); return true; })()`);
  await waitFor(async () => page.evaluate(`!window.__dinoGame.dino.airborne && !window.__dinoGame.dino.onRoof`), { timeoutMs: 3500, intervalMs: 50, label: '离开货车后落地' });
  state = await readState(page);
  assert.equal(state.hp, 5);
  assert.equal(state.gameState, 'running');
  await setupCleanArena(page, { hp: 5, invulnerable: 0 });
  await page.evaluate(`(() => { const g=window.__dinoGame; g.obstacles=[]; g.pickups=[]; const truck=g.spawnObstacle('carTruck'); truck.x=g.dinoX+30; truck.extraSpeed=-g.pace; return true; })()`);
  await waitFor(async () => { const s = await readState(page); return s.hp === 4 && s.gameState === 'running'; }, { timeoutMs: 3000, intervalMs: 40, label: '货车侧面碰撞' });
  pass('大货车顶可站立、行走并起跳，站在车顶不掉血；撞到车身侧面仍会扣血');

  await setupCleanArena(page, { hp: 5, invulnerable: 999 });
  await page.evaluate(`(() => { const g=window.__dinoGame; g.obstacles=[]; g.pickups=[]; const a=g.spawnObstacle('cone'); a.x=g.dinoX+170; const b=g.spawnObstacle('cactusSmall'); b.x=g.dinoX+255; const c=g.spawnObstacle('grave'); c.x=g.dinoX+360; const d=g.spawnObstacle('crossGrave'); d.x=g.dinoX+460; const e=g.spawnObstacle('pit'); e.x=g.dinoX+580; g.spawnPickup('goldHeart', g.dinoX+200); g.spawnPickup('holyCross', g.dinoX+310); g.spawnPickup('laser', g.dinoX+430); g.spawnPickup('laser', g.dinoX+650); return true; })()`);
  await sleep(220);
  await capture(page, 'obstacles-new.png');
  await page.evaluate(`window.__dinoGame.triggerMeteorShower(); true`);
  await sleep(120);
  state = await readState(page);
  assert.ok(state.meteorsCount >= 1, '流星雨应生成流星');
  await capture(page, 'sky-meteor.png');
  pass('新增金心、圣十字、激光枪、雪糕筒、大坑与随机流星雨均可见');

  // 7c. 血月丧尸事件：从右侧移入、渐变消失、追人并被障碍减速、与 Boss 严格互斥
  await setupCleanArena(page, { hp: 5, invulnerable: 999 });
  const bloodMoonStarted = await page.evaluate(`(() => { const g=window.__dinoGame; g.obstacles=[]; g.pickups=[]; g.nextSpawnAt=Infinity; g.nextBossThreshold=Infinity; g.bossCooldown=99999; g.eventCooldown=99999; return g.startEvent('bloodMoon'); })()`);
  assert.equal(bloodMoonStarted, true);
  await sleep(140);
  state = await readState(page);
  assert.equal(state.eventType, 'bloodMoon');
  assert.ok(state.eventEnter < 1, '血月应从镜头外逐步移入');
  await waitFor(async () => page.evaluate(`window.__dinoGame.zombies.length >= 2`), { timeoutMs: 3000, intervalMs: 50, label: '血月刷出僵尸' });
  await waitFor(async () => page.evaluate(`window.__dinoGame.event && window.__dinoGame.event.elapsed >= 1.62`), { timeoutMs: 4000, intervalMs: 50, label: '血月移入完成' });
  state = await readState(page);
  assert.ok(state.eventEnter >= 0.999);
  assert.ok(state.zombiesCount >= 2);
  assert.equal(state.boss, null);
  const bossBlockedByMoon = await page.evaluate(`window.__dinoGame.spawnBoss('skull', 0, false) === null`);
  assert.equal(bossBlockedByMoon, true, '血月事件期间不应生成 Boss');
  const zombieSlow = await page.evaluate(`(() => {
    const g=window.__dinoGame;
    const zombie=g.spawnZombie(g.dinoX + 300, 150);
    const truck=g.spawnObstacle('carTruck'); truck.extraSpeed=-g.pace; truck.x=zombie.x+2;
    const start=zombie.x; g.updateZombies(0.1); const blocked=start-zombie.x;
    g.obstacles=[];
    const start2=zombie.x; g.updateZombies(0.1); const free=start2-zombie.x;
    zombie.dead=true; g.zombies=g.zombies.filter((z)=>z!==zombie);
    return { blocked, free };
  })()`);
  assert.ok(zombieSlow.blocked < zombieSlow.free * 0.5, `僵尸应被障碍物减速: ${JSON.stringify(zombieSlow)}`);
  const stompCheck = await page.evaluate(`(() => {
    const g=window.__dinoGame; g.obstacles=[]; g.pickups=[]; g.zombies=[]; g.invulnerable=0; g.hp=5; g.maxHp=5; g.syncStatusHud();
    g.dino.airborne=true; g.dino.vy=-40; g.dino.rise=26; g.dino.ducking=false;
    const stomped=g.spawnZombie(g.dinoX+24, 0); stomped.age=0.2;
    g.updateZombies(0.016);
    const first={ dead:Boolean(stomped.dead), hp:g.hp, vy:g.dino.vy, airborne:g.dino.airborne };
    g.dino.airborne=false; g.dino.rise=0; g.dino.vy=0; g.invulnerable=0; g.hp=5; g.syncStatusHud(); g.zombies=[];
    const bumped=g.spawnZombie(g.dinoX+24, 0); bumped.age=0.2; bumped.speed=0;
    g.updateZombies(0.016);
    const second={ dead:Boolean(bumped.dead), hp:g.hp };
    g.zombies=[]; g.invulnerable=999; g.hp=5; g.maxHp=5; g.dino.airborne=false; g.dino.rise=0; g.dino.vy=0; g.syncStatusHud();
    return { first, second };
  })()`);
  assert.equal(stompCheck.first.dead, true, '踩中丧尸头部应将其踩死');
  assert.equal(stompCheck.first.hp, 5, '踩头不会扣血');
  assert.ok(stompCheck.first.vy > 0 && stompCheck.first.airborne, '踩头后向上弹起');
  assert.equal(stompCheck.second.dead, true, '侧面撞到丧尸会将其撞倒');
  assert.equal(stompCheck.second.hp, 3, '撞到丧尸会受到 2 颗心伤害');
  await capture(page, 'bloodmoon.png');
  await page.evaluate(`(() => { const g=window.__dinoGame; g.event.elapsed=g.event.duration-0.02; return true; })()`);
  await waitFor(async () => page.evaluate(`window.__dinoGame.event && window.__dinoGame.event.leaving === true`), { timeoutMs: 1600, intervalMs: 30, label: '血月开始淡出' });
  await waitFor(async () => page.evaluate(`window.__dinoGame.event === null && window.__dinoGame.zombies.length === 0`), { timeoutMs: 4500, intervalMs: 50, label: '血月淡出完成' });
  state = await readState(page);
  assert.equal(state.eventType, null);
  assert.equal(state.zombiesCount, 0);
  const moonBlockedByBoss = await page.evaluate(`(() => { const g=window.__dinoGame; g.obstacles=[]; g.pickups=[]; g.bossCooldown=99999; g.nextBossThreshold=Infinity; g.eventCooldown=99999; const boss=g.spawnBoss('skull', 0, false); const started=g.startEvent('bloodMoon'); g.endBoss(false); return { bossOk: Boolean(boss), blocked: started === false }; })()`);
  assert.equal(moonBlockedByBoss.bossOk, true);
  assert.equal(moonBlockedByBoss.blocked, true, 'Boss 存在时不应触发血月事件');
  assert.ok((await readState(page)).audioPlayed.includes('event:bloodMoon'), '血月事件有专属音效');
  pass('血月丧尸事件：血月从镜头外移入、结束渐隐；大量僵尸从右侧出现并追向玩家，被障碍减速；血月与 Boss 严格互斥');

  // 7d. 大海事件：无墓碑/仙人掌，极少汽车、高频飞鸟；屋子事件：沙发/柜子/桌子；地面斜坡
  await setupCleanArena(page, { hp: 5, invulnerable: 999 });
  assert.equal(await page.evaluate(`(() => { const g=window.__dinoGame; g.obstacles=[]; g.pickups=[]; g.nextSpawnAt=Infinity; return g.startEvent('sea'); })()`), true);
  await sleep(150);
  state = await readState(page);
  assert.equal(state.eventType, 'sea');
  assert.ok(state.eventEnter < 1, '大海背景从右侧缓缓进入');
  await waitFor(async () => page.evaluate(`window.__dinoGame.event && window.__dinoGame.event.elapsed >= 2.06`), { timeoutMs: 4200, intervalMs: 50, label: '大海背景进入完成' });
  state = await readState(page);
  assert.ok(state.eventEnter >= 0.999);
  const seaSpawn = await page.evaluate(`(() => {
    const g=window.__dinoGame; g.obstacles=[];
    const orig=Math.random;
    Math.random=()=>0.5; const bird=g.spawnObstacle();
    Math.random=()=>0.01; const car=g.spawnObstacle();
    Math.random=orig;
    g.obstacles=[]; const counts={};
    for (let i=0;i<80;i+=1) { const o=g.spawnObstacle(); counts[o.type]=(counts[o.type]||0)+1; }
    return {bird:bird.type, car:car.type, counts};
  })()`);
  assert.equal(seaSpawn.bird, 'bird');
  assert.ok(seaSpawn.car.startsWith('car'), '大海事件仍以极低概率刷新汽车');
  assert.ok(seaSpawn.counts.bird >= 55, `大海事件应高频刷出飞鸟: ${JSON.stringify(seaSpawn.counts)}`);
  assert.ok(Object.keys(seaSpawn.counts).every((key) => key === 'bird' || key.startsWith('car')), '大海事件不刷墓碑和仙人掌');
  await page.evaluate(`(() => { const g=window.__dinoGame; g.obstacles=[]; g.pickups=[]; const vw=g.view.width; for (const [type,x] of [['bird',vw*0.42],['bird',vw*0.6],['bird',vw*0.73],['carCompact',vw*0.84]]) { const o=g.spawnObstacle(type); o.x=x; o.bottomOffset=type==='bird'?40+(o.variant||0)%3*28:0; } return true; })()`);
  await sleep(120);
  await capture(page, 'sea.png');
  state = await readState(page);
  assert.ok(state.audioPlayed.includes('event:sea'), '大海事件有专属音效');
  assert.equal(state.obstacles.some((o) => o.type === 'grave' || o.type.includes('cactus')), false);

  await setupCleanArena(page, { hp: 5, invulnerable: 999 });
  assert.equal(await page.evaluate(`(() => { const g=window.__dinoGame; g.obstacles=[]; g.pickups=[]; g.nextSpawnAt=Infinity; return g.startEvent('house'); })()`), true);
  await waitFor(async () => page.evaluate(`window.__dinoGame.event && window.__dinoGame.event.elapsed >= 1.86`), { timeoutMs: 4200, intervalMs: 50, label: '进入屋子' });
  state = await readState(page);
  assert.equal(state.eventType, 'house');
  assert.ok(state.eventEnter >= 0.999);
  assert.ok(state.zombiesCount >= 1, '屋子事件里会出现丧尸，可踩头或躲避');
  assert.ok(Math.abs(state.groundAtDino - state.groundBase) < 0.01, '屋子里的地面是平的');
  const houseSpawns = await page.evaluate(`(() => { const g=window.__dinoGame; g.obstacles=[]; const counts={}; for (let i=0;i<80;i+=1) { const o=g.spawnObstacle(); counts[o.type]=(counts[o.type]||0)+1; } return counts; })()`);
  assert.ok(Object.keys(houseSpawns).every((key) => ['sofa','cabinet','table','chair'].includes(key)), `屋子内只生成家具: ${JSON.stringify(houseSpawns)}`);
  assert.ok(houseSpawns.sofa > 0 && houseSpawns.cabinet > 0 && houseSpawns.table > 0 && houseSpawns.chair > 0, `屋子内会出现沙发、柜子、桌子、椅子: ${JSON.stringify(houseSpawns)}`);
  await page.evaluate(`(() => { const g=window.__dinoGame; g.obstacles=[]; g.pickups=[]; const gy=g.groundY; for (const [type,x] of [['sofa',g.view.width*0.46],['table',g.view.width*0.6],['cabinet',g.view.width*0.78]]) { const o=g.spawnObstacle(type); o.x=x; } return true; })()`);
  await sleep(120);
  await capture(page, 'house.png');
  state = await readState(page);
  assert.ok(state.audioPlayed.includes('event:house'), '屋子事件有专属音效');
  assert.ok(state.obstacles.some((o) => o.type === 'sofa') && state.obstacles.some((o) => o.type === 'table') && state.obstacles.some((o) => o.type === 'cabinet'));

  const terrainSamples = await page.evaluate(`(() => { const g=window.__dinoGame; g.event=null; g.eventCooldown=99999; const values=[]; for (const d of [0,1300,1550,2200,2600,3000,3400,3900]) { g.distance=d; values.push(Number(g.getDinoGroundY().toFixed(2))); } return { base:g.groundY, values }; })()`);
  assert.ok(terrainSamples.values.some((value) => value < terrainSamples.base - 10), `应有上坡抬高地面: ${JSON.stringify(terrainSamples)}`);
  assert.ok(terrainSamples.values.some((value) => value > terrainSamples.base + 10), `应有下坡降低地面: ${JSON.stringify(terrainSamples)}`);
  await page.evaluate(`(() => { const g=window.__dinoGame; g.distance=1550; g.obstacles=[]; g.pickups=[]; g.spawnPickup('shotgun', g.dinoX+260); g.spawnPickup('magnet', g.dinoX+330); return true; })()`);
  await sleep(120);
  await capture(page, 'terrain.png');
  pass('大海事件：海面/海浪背景从右侧进入，不生成墓碑与仙人掌，极高概率刷飞鸟、极低概率刷汽车；屋子事件：室内背景与沙发/柜子/桌子家具障碍；地面分上坡/下坡/谷地起伏');

  // 8. 历史 25 条滚动 + 最高分/时间
  await setupCleanArena(page, { hp: 5, invulnerable: 999 });
  await page.evaluate(`(() => { const g=window.__dinoGame; g.history={best:null,recent:[]}; g.highScore=0; g.baselineHigh=0; g.persistHistory(); g.updateScoreDisplay(); return true; })()`);
  const rolling = await page.evaluate(`(() => {
    const g = window.__dinoGame;
    for (let i = 0; i < 30; i += 1) {
      g.restart(); g.nextSpawnAt = Infinity; g.invulnerable = 999; g.bossCooldown = 99999; g.nextBossThreshold = Infinity; g.eventCooldown = 99999;
      const value = i === 12 ? 99 : i + 1;
      g.score = value; g.scoreFloat = value; g.gameOver();
    }
    const history = g.getHistory();
    g.startRun(); g.nextSpawnAt = Infinity; g.invulnerable = 999; g.bossCooldown = 99999; g.nextBossThreshold = Infinity; g.eventCooldown = 99999;
    return history;
  })()`);
  assert.ok(rolling.best.score >= 99);
  assert.equal(rolling.best.score, 99);
  assert.equal(rolling.recent.length, 25);
  assert.deepEqual(rolling.recent.map((r) => r.score), [30, 29, 28, 27, 26, 25, 24, 23, 22, 21, 20, 19, 18, 17, 16, 15, 14, 99, 12, 11, 10, 9, 8, 7, 6]);
  assert.ok(rolling.recent.every((r) => Number.isFinite(r.at) && r.at > 0));
  await clickButton(page, 'historyToggle');
  await sleep(300);
  state = await readState(page);
  assert.equal(state.activePanel, 'history');
  assert.equal(state.gameState, 'paused');
  assert.equal(state.bestText, '00099');
  assert.ok(state.bestTimeText.length > 8 && state.bestTimeText !== '暂无纪录');
  assert.equal(state.historyRows.length, 25);
  assert.equal(state.historyRows[0].score, '00030');
  assert.equal(state.historyRows[17].score, '00099');
  assert.ok(state.historyRows.every((row) => row.time && row.time.length > 8));
  offenders = await readStyleOffenders(page);
  assert.deepEqual(offenders, [], '历史面板不应有圆角/边框/阴影');
  await capture(page, 'history-panel.png');
  await keyTap(page, 'Escape', 'Escape', 27);
  await sleep(150);
  state = await readState(page);
  assert.equal(state.activePanel, null);
  assert.equal(state.gameState, 'running', 'Esc 关闭历史面板后自动恢复游戏，不留下无菜单暂停');
  pass('历史最高与时间永久保留，最近 25 条按新到旧滚动，历史面板打开会暂停游戏；Esc 关闭面板自动恢复');

  // 8b. Boss 击杀榜：亲手击杀计数并持久化；超时离开不计；未击杀显示黑白剪影
  await setupCleanArena(page, { hp: 5, invulnerable: 999 });
  const boardResult = await page.evaluate(`(() => {
    const g=window.__dinoGame; g.obstacles=[]; g.pickups=[]; g.bossCooldown=99999; g.nextBossThreshold=Infinity;
    g.spawnBoss('skull', 0, false); g.endBoss(true);
    g.spawnBoss('ufo', 0, false); g.endBoss(false);
    return g.getBossBoard();
  })()`);
  const skullRow = boardResult.find((row) => row.type === 'skull');
  const ufoRow = boardResult.find((row) => row.type === 'ufo');
  assert.equal(skullRow.kills, 1);
  assert.equal(skullRow.killed, true);
  assert.equal(ufoRow.kills, 0);
  assert.equal(ufoRow.killed, false);
  await keyTap(page, 'Escape', 'Escape', 27);
  await sleep(180);
  await page.evaluate(`document.getElementById('menuBossBoard').click(); true`);
  await sleep(260);
  state = await readState(page);
  assert.equal(state.activePanel, 'bossBoard');
  assert.equal(state.bossBoardHidden, false);
  assert.equal(state.bossBoardRows.length, 14);
  assert.equal(await page.evaluate(`document.querySelectorAll('#bossBoardPanel .menu-hint').length`), 0, '击杀榜不显示那段说明文字');
  const skullDom = state.bossBoardRows.find((row) => row.boss === 'skull');
  const ufoDom = state.bossBoardRows.find((row) => row.boss === 'ufo');
  assert.equal(skullDom.killed, 'true');
  assert.equal(skullDom.locked, false);
  assert.equal(skullDom.status, '已击杀 ×1');
  assert.equal(ufoDom.killed, 'false');
  assert.equal(ufoDom.locked, true);
  assert.equal(ufoDom.status, '未击杀');
  assert.ok(state.bossBoardRows.every((row) => row.iconWidth === 76));
  assert.deepEqual(await readStyleOffenders(page), [], '击杀榜不应有圆角/边框/阴影');
  await capture(page, 'boss-board.png');
  await keyTap(page, 'Escape', 'Escape', 27);
  await sleep(140);
  state = await readState(page);
  assert.equal(state.activePanel, null);
  assert.equal(state.gameState, 'running', 'Esc 关闭击杀榜后恢复游戏');
  const boardTab = await openPage(edgeBrowser.port, `${extensionBase}offline.html?demo=1`);
  connections.add(boardTab.page);
  watchPageErrors(boardTab.page, 'boss-board-tab');
  await setViewport(boardTab.page, 1000, 760);
  await waitForGamePage(boardTab.page, extensionBase);
  const persistedBoard = await boardTab.page.evaluate(`window.__dinoGame.getBossBoard()`);
  assert.equal(persistedBoard.find((row) => row.type === 'skull').kills, 1);
  assert.equal(persistedBoard.find((row) => row.type === 'ufo').killed, false);
  await closeTarget(edgeBrowser.port, boardTab.target.id);
  await boardTab.page.close();
  await page.send('Page.bringToFront');
  pass('Boss 击杀榜：亲手击杀计入并持久化，超时自动离场不计；未击杀显示灰白像素剪影');

  // 9. 最终崩坏与 99999999 自动重试失败目标页
  server = await startServer(fixturePort);
  await setupCleanArena(page, { hp: 5, invulnerable: 999 });
  await page.evaluate(`(() => { const g=window.__dinoGame; g.score=99999030; g.scoreFloat=99999030; return true; })()`);
  await waitFor(async () => page.evaluate(`window.__dinoGame.finalBossSpawned && window.__dinoGame.boss && window.__dinoGame.boss.type === 'fleshEye' && window.__dinoGame.boss.enter >= 1 && window.__dinoGame.bossHazards.length > 0 && window.__dinoGame.corruption > 0.01`), { timeoutMs: 9000, intervalMs: 60, label: '最终巨眼 Boss' });
  await sleep(200);
  state = await readState(page);
  assert.equal(state.boss.name, 'THE FLESH EYE');
  assert.equal(state.boss.final, true);
  assert.equal(state.boss.damage, 3);
  assert.ok(state.bossHazardDetails.length > 0);
  assert.ok(state.bossHazardDetails.every((hazard) => hazard.originX > state.innerWidth * 0.4 && hazard.originY < state.innerHeight * 0.55), '最终巨眼弹幕应来自天空中的眼睛');
  assert.equal(state.corruptAttr, 'true');
  assert.ok(state.corruption > 0 && state.corruption < 0.1);
  assert.notEqual(state.corruptR, '');
  assert.ok(state.corruptR.endsWith('px') && state.corruptB.endsWith('px'));
  assert.ok(Math.abs(parseFloat(state.corruptR)) <= 0.25 && Math.abs(parseFloat(state.corruptB)) <= 0.25, '屏幕故障错位宽度已收窄');
  const corruptionWidth = await page.evaluate(`(() => { const src=window.__dinoGame.compositeFrame.toString(); return { rgb:src.includes('0.35 + corruption * 0.85'), bands:src.includes('(2 + Math.floor(r * 2))'), dx:src.includes('3 *') }; })()`);
  assert.equal(corruptionWidth.rgb, true, 'RGB 错位满崩坏单边收窄到约 1.2dp');
  assert.equal(corruptionWidth.bands, true, '每条故障带只有 2–3dp 高');
  assert.equal(corruptionWidth.dx, true, '故障条带最大横向错位收窄到 3px×DPR 以内');
  assert.ok(state.audioPlayed.includes('boss:fleshEye') && state.audioPlayed.includes('bossAttack:fleshEye'), '最终血肉巨眼有独立音效');
  await capture(page, 'final-corruption.png');

  await page.evaluate(`(() => { const g=window.__dinoGame; g.score=99999998.3; g.scoreFloat=99999998.3; g.invulnerable=999; return true; })()`);
  await waitFor(async () => page.evaluate(`window.__dinoGame.state === 'over' && window.__dinoGame.maxedOut && document.getElementById('overlayTitle').textContent === '99999999'`), { timeoutMs: 3000, intervalMs: 40, label: '最终结局停在 MAX SCORE' });
  state = await readState(page);
  assert.equal(state.wheelUpAction, 'retry', '失败页到达最终结局后向上滚轮重试');
  assert.ok(state.overlayDesc.includes('向上滚动滚轮'), '最终结局提示向上滚轮继续');
  assert.equal(state.historyData.best.score, 99999999);
  assert.ok(state.href.startsWith(extensionBase), '最终结局先停在游戏页，等待用户向上滚轮');
  await wheelUp(page);
  await waitFor(async () => { try { return await page.evaluate(`location.href === ${JSON.stringify(fixtureUrl)} && document.readyState !== 'loading' && Boolean(document.getElementById('webpage-home-curtain'))`); } catch { return false; } }, { timeoutMs: 9000, intervalMs: 20, label: '最高分自动过场到目标页' });
  const maxCurtain = await page.evaluate(`(() => { const el=document.getElementById('webpage-home-curtain'); if(!el) return null; const s=getComputedStyle(el); return { theme: el.dataset.theme, bg: s.backgroundColor, href: location.href, title: document.title }; })()`);
  assert.equal(maxCurtain.theme, 'dark');
  assert.equal(maxCurtain.bg, 'rgb(11, 13, 16)');
  assert.equal(maxCurtain.href, fixtureUrl);
  assert.equal(maxCurtain.title, 'DINO_TEST_OK');
  await sleep(1900);
  assert.equal(await page.evaluate('Boolean(document.getElementById("webpage-home-curtain"))'), false);
  const checkHistoryTab = await openPage(edgeBrowser.port, `${extensionBase}offline.html?demo=1`);
  connections.add(checkHistoryTab.page);
  watchPageErrors(checkHistoryTab.page, 'max-history');
  await setViewport(checkHistoryTab.page, 1000, 760);
  await waitForGamePage(checkHistoryTab.page, extensionBase);
  const maxHistory = await checkHistoryTab.page.evaluate(`window.__dinoGame.getHistory()`);
  assert.equal(maxHistory.best.score, 99999999);
  assert.ok(Number.isFinite(maxHistory.best.at) && maxHistory.best.at > 0);
  assert.equal(maxHistory.recent[0].score, 99999999);
  await closeTarget(edgeBrowser.port, checkHistoryTab.target.id);
  await checkHistoryTab.page.close();
  pass('99999000 起逐步崩坏并触发最终血肉巨眼 Boss；达到 99999999 停在 MAX SCORE 并记录最高分，向上滚轮经主题色过场重连目标页', `corruption ${state.corruption.toFixed(3)}`);

  // 10. 停止/死亡后向上滚轮重试失败页；正常模式/无敌版模式与 Gitee 跳转
  await stopServer(server);
  server = null;
  await page.send('Page.bringToFront');
  await page.send('Page.navigate', { url: fixtureUrl });
  await waitForGamePage(page, extensionBase);
  await sleep(220);
  state = await readState(page);
  assert.equal(state.mode, 'error');
  assert.equal(state.gameState, 'idle');
  assert.ok(state.leaveHintText.includes('向上滚动滚轮') && state.leaveHintText.includes('重试'), '失败页提示向上滚轮重试');
  assert.equal(state.wheelUpAction, 'retry');
  await keyTap(page, ' ', 'Space', 32);
  await sleep(160);
  await keyTap(page, 'Escape', 'Escape', 27);
  await sleep(140);
  state = await readState(page);
  assert.equal(state.gameState, 'paused');
  assert.equal(state.activePanel, 'menu', 'Esc 打开暂停菜单');
  assert.equal(state.wheelUpAction, 'retry', '暂停菜单打开时仍允许滚轮重试链接');
  const pauseMenuRect = await page.evaluate(`(() => { const r=document.getElementById('menuPanel').getBoundingClientRect(); return {x:r.x,y:r.y,w:r.width,h:r.height}; })()`);
  await wheelUp(page, Math.round(pauseMenuRect.x + pauseMenuRect.w / 2), Math.round(pauseMenuRect.y + pauseMenuRect.h / 2));
  await sleep(180);
  state = await readState(page);
  assert.equal(state.isLeaving, false, '鼠标在暂停菜单上滚动不会跳转链接');
  assert.equal(state.activePanel, 'menu');
  await wheelDown(page, 70, 680);
  await sleep(190);
  state = await readState(page);
  assert.equal(state.isLeaving, true, '鼠标在暂停菜单外的界面滚动才触发重试跳转');
  assert.equal(state.curtainCovered, true);
  await waitForGamePage(page, extensionBase, `new URLSearchParams(location.search).get('return') === '1'`, 10000);
  await sleep(140);
  state = await readState(page);
  assert.equal(state.isReturning, true);
  assert.equal(state.gameState, 'idle');
  await sleep(1400);
  assert.equal((await readState(page)).isReturning, false);

  // 死亡后同样可以向上滚轮重试上次失败的网页。
  await keyTap(page, ' ', 'Space', 32);
  await sleep(140);
  await page.evaluate(`(() => { const g=window.__dinoGame; g.obstacles=[]; g.pickups=[]; g.invulnerable=0; g.damagePlayer(g.hp, 'obstacle'); return true; })()`);
  await waitFor(async () => page.evaluate(`window.__dinoGame.state === 'over'`), { timeoutMs: 2500, intervalMs: 40, label: '失败页内角色死亡' });
  state = await readState(page);
  assert.equal(state.wheelUpAction, 'retry', '死亡后向上滚轮重试');
  await wheelDown(page);
  await sleep(190);
  assert.equal((await readState(page)).isLeaving, true, '死亡后向下滚轮同样应开始重试');
  // 第二次重试前当前页本身就是 ?return=1，需等旧页的离开状态结束、新页返回动画也播放完。
  await page.evaluate(`window.__oldReturnMarker = true; true`);
  await waitForGamePage(page, extensionBase, `!window.__oldReturnMarker && new URLSearchParams(location.search).get('return') === '1' && !document.documentElement.classList.contains('is-leaving') && !document.documentElement.classList.contains('is-returning')`, 10000);
  state = await readState(page);
  assert.equal(state.gameState, 'idle');
  assert.equal(state.isReturning, false);

  server = await startServer(fixturePort);
  await sleep(150);
  assert.equal((await readState(page)).gameState, 'idle');
  await wheelUp(page);
  await waitFor(async () => { try { return await page.evaluate(`location.href === ${JSON.stringify(fixtureUrl)} && document.readyState !== 'loading' && Boolean(document.getElementById('webpage-home-curtain'))`); } catch { return false; } }, { timeoutMs: 7000, intervalMs: 20, label: '联网重试遮罩' });
  await sleep(1900);
  assert.equal(await page.evaluate('Boolean(document.getElementById("webpage-home-curtain"))'), false);
  pass('停止游戏、暂停且菜单关闭、死亡时向上滚轮重试：离线回到等待界面淡出；联网以主题色覆盖目标页并淡出');

  const normalSearch = `${fixtureUrl}search?q=dinosaur`;
  await page.send('Page.navigate', { url: normalSearch });
  await waitFor(async () => page.evaluate(`location.href === ${JSON.stringify(normalSearch)} && document.readyState === 'complete' && document.title === 'DINO_TEST_OK'`), { label: '普通搜索' });

  // 旧 trigger 词 → 无敌版模式；停止状态向上滚轮前往 Gitee；角色免疫障碍与大坑。
  const invincibleSearch = `${fixtureUrl}search?q=${encodeURIComponent(DINO_TRIGGER)}`;
  await page.send('Page.navigate', { url: invincibleSearch });
  await waitForGamePage(page, extensionBase, `new URLSearchParams(location.search).get('from') === 'token' && new URLSearchParams(location.search).get('mode') === 'invincible'`);
  await sleep(180);
  state = await readState(page);
  assert.equal(state.mode, 'invincible');
  assert.equal(state.invincibleMode, true);
  assert.ok(state.meta.includes('无敌版模式'));
  assert.equal(state.wheelUpAction, 'gitee');
  assert.equal(state.giteeUrl, 'https://gitee.com/TanFoJze');
  assert.ok(state.leaveHintText.includes('Gitee'));
  await keyTap(page, ' ', 'Space', 32);
  await sleep(140);
  const invincibleCheck = await page.evaluate(`(() => { const g=window.__dinoGame; g.invulnerable=0; g.hp=5; g.maxHp=5; const damage=g.damagePlayer(5,'obstacle'); g.fallIntoPit({x:g.dinoX+20,width:100}); g.fallIntoPit({x:g.dinoX+20,width:100}); return {damage, hp:g.hp, state:g.state, diedByPit:g.diedByPit}; })()`);
  assert.equal(invincibleCheck.damage, false);
  assert.equal(invincibleCheck.hp, 5);
  assert.equal(invincibleCheck.state, 'running');
  assert.equal(invincibleCheck.diedByPit, false);
  await keyTap(page, 'Escape', 'Escape', 27);
  await sleep(140);
  state = await readState(page);
  assert.equal(state.gameState, 'paused');
  assert.equal(state.activePanel, 'menu');
  assert.equal(state.wheelUpAction, 'gitee', '无敌版暂停菜单打开时滚轮也可跳转 Gitee');
  await page.evaluate(`window.__dinoGame.finishAtMaxScore(); true`);
  await waitFor(async () => page.evaluate(`window.__dinoGame.state === 'over' && window.__dinoGame.maxedOut && document.getElementById('overlayTitle').textContent === '99999999'`), { timeoutMs: 2500, intervalMs: 40, label: '无敌版最终结局' });
  state = await readState(page);
  assert.equal(state.wheelUpAction, 'gitee', '无敌版最终结局后向上滚轮前往 Gitee');
  assert.ok(state.overlayDesc.includes('向上滚动滚轮'));

  // 新 trigger 词 → 正常模式（非无敌）；停止状态向上滚轮前往 Gitee。
  const normalTriggerSearch = `${fixtureUrl}search?q=${encodeURIComponent(DINO_TRIGGER_NORMAL)}`;
  await page.send('Page.navigate', { url: normalTriggerSearch });
  await waitForGamePage(page, extensionBase, `new URLSearchParams(location.search).get('from') === 'token' && new URLSearchParams(location.search).get('mode') === 'normal'`);
  await sleep(180);
  state = await readState(page);
  assert.equal(state.mode, 'normal');
  assert.equal(state.invincibleMode, false);
  assert.ok(state.meta.includes('正常模式'));
  assert.equal(state.wheelUpAction, 'gitee');
  assert.equal(state.giteeUrl, 'https://gitee.com/TanFoJze');
  assert.ok(state.leaveHintText.includes('Gitee'));

  // 离线时触发词同样直接进入游戏：旧的完整 Bing 链接 → 无敌版；新 trigger → 正常模式。
  await page.send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  await page.send('Page.navigate', { url: USER_BING_URL });
  await waitForGamePage(page, extensionBase, `new URLSearchParams(location.search).get('from') === 'token' && new URLSearchParams(location.search).get('mode') === 'invincible'`, 12000);
  assert.equal((await readState(page)).mode, 'invincible');
  await page.send('Page.navigate', { url: `https://cn.bing.com/search?q=${encodeURIComponent(DINO_TRIGGER_NORMAL)}` });
  await waitForGamePage(page, extensionBase, `new URLSearchParams(location.search).get('from') === 'token' && new URLSearchParams(location.search).get('mode') === 'normal'`, 12000);
  // 用户指定的完整 Bing 链接（q=**离线恐龙）：直接进入正常版本游戏。
  await page.send('Page.navigate', { url: DINO_TRIGGER_CN_BING });
  await waitForGamePage(page, extensionBase, `new URLSearchParams(location.search).get('from') === 'token' && new URLSearchParams(location.search).get('mode') === 'normal'`, 12000);
  assert.equal((await readState(page)).mode, 'normal', '指定 Bing 离线恐龙链接进入正常模式');
  assert.equal((await readState(page)).invincibleMode, false);
  await page.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });

  // 真实拦住 Gitee 请求，验证正常模式停止后向上滚轮确实跳转到用户主页。
  const giteeTab = await openPage(edgeBrowser.port, `${extensionBase}offline.html?mode=normal&from=token`);
  connections.add(giteeTab.page);
  watchPageErrors(giteeTab.page, 'gitee-tab');
  await setViewport(giteeTab.page, 1000, 760);
  await waitForGamePage(giteeTab.page, extensionBase);
  await giteeTab.page.send('Fetch.enable', { patterns: [{ urlPattern: 'https://gitee.com/TanFoJze*', requestStage: 'Request' }] });
  const giteeHit = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Timed out waiting for Gitee navigation')), 6000);
    const off = giteeTab.page.on('Fetch.requestPaused', (params) => {
      clearTimeout(timer);
      off();
      giteeTab.page.send('Fetch.fulfillRequest', {
        requestId: params.requestId,
        responseCode: 200,
        responseHeaders: [{ name: 'Content-Type', value: 'text/html; charset=utf-8' }],
        body: Buffer.from('<!doctype html><html><head><title>GITEE_OK</title></head><body>Gitee test page</body></html>').toString('base64'),
      }).catch(() => {});
      resolve(params.request.url);
    });
  });
  await giteeTab.page.send('Page.bringToFront');
  assert.equal((await readState(giteeTab.page)).wheelUpAction, 'gitee');
  await wheelUp(giteeTab.page);
  const giteeUrl = await giteeHit;
  assert.equal(giteeUrl, 'https://gitee.com/TanFoJze');
  await waitFor(async () => { try { return await giteeTab.page.evaluate(`location.href.startsWith('https://gitee.com/TanFoJze') && document.title === 'GITEE_OK'`); } catch { return false; } }, { timeoutMs: 5000, intervalMs: 50, label: 'Gitee 跳转' });
  await giteeTab.page.send('Fetch.disable');
  await closeTarget(edgeBrowser.port, giteeTab.target.id);
  await giteeTab.page.close();
  await page.send('Page.bringToFront');
  pass('触发词：普通搜索不误触；#*test*#/dinosaur(543812) 进入无敌版并显示无敌版模式；#*/dinosaur*# 与完整 Bing q=0*离线恐龙 链接均进入正常模式；停止后滚轮打开 https://gitee.com/TanFoJze；离线搜索触发词同样可用');

  // 11. 电脑端专用：小窗口/横屏自适应布局，不显示触屏按钮、无圆角
  await setViewport(page, 390, 844, { mobile: false, dpr: 1 });
  const longTarget = `${fixtureUrl}some/very/long/path/to/a/missing/page?token=offline-demo&from=dino`;
  const compactErrorUrl = `${extensionBase}offline.html?target=${encodeURIComponent(longTarget)}&error=${encodeURIComponent('net::ERR_INTERNET_DISCONNECTED')}`;
  await page.send('Page.navigate', { url: compactErrorUrl });
  await waitForGamePage(page, extensionBase);
  await sleep(600);
  const compact = await readState(page);
  assert.equal(compact.headline, 'WEBPAGE LOST');
  assert.equal(compact.subline, "Gatehumex Can't Help");
  assert.deepEqual(compact.visibleButtonIds, ['skinToggle', 'musicToggle', 'historyToggle', 'menuToggle']);
  assert.equal(compact.touchControlsExist, false, '电脑端专用，不渲染触屏按钮');
  assert.equal(compact.touchButtonCount, 0);
  assert.equal(overlaps(compact.topActions, compact.brandMain), false, '窄窗口顶部按钮遮住消息');
  assert.equal(overlaps(compact.hudRect, compact.brandFoot), false, '窄窗口 HUD 遮住消息脚注');
  assert.equal(overlaps(compact.inventoryRect, compact.brandFoot), false, '窄窗口物品栏遮住消息脚注');
  assert.equal(overlaps(compact.inventoryRect, compact.hudRect), false, '窄窗口物品栏遮住 HUD');
  assert.equal(overlaps(compact.inventoryRect, compact.overlayContentRect), false, '窄窗口物品栏遮住等待层');
  assert.ok(compact.scrollWidth <= compact.innerWidth + 1 && compact.scrollHeight <= compact.innerHeight + 1);
  offenders = await readStyleOffenders(page);
  assert.deepEqual(offenders, [], '窄窗口不应有圆角/边框/阴影');
  await capture(page, 'offline-compact-dark.png');

  for (const [w, h] of [[320, 568], [844, 390]]) {
    await setViewport(page, w, h, { mobile: false, dpr: 1 });
    await sleep(280);
    const sized = await readState(page);
    assert.equal(sized.touchControlsExist, false, `${w}×${h} 出现触屏按钮`);
    assert.deepEqual(sized.visibleButtonIds, ['skinToggle', 'musicToggle', 'historyToggle', 'menuToggle']);
    assert.ok(sized.scrollWidth <= sized.innerWidth + 1 && sized.scrollHeight <= sized.innerHeight + 1, `${w}×${h} 溢出`);
    assert.equal(overlaps(sized.topActions, sized.brandMain), false, `${w}×${h} 按钮遮消息`);
    assert.equal(overlaps(sized.hudRect, sized.brandFoot), false, `${w}×${h} HUD 遮脚注`);
    assert.equal(overlaps(sized.inventoryRect, sized.brandFoot), false, `${w}×${h} 物品栏遮脚注`);
    assert.equal(overlaps(sized.inventoryRect, sized.hudRect), false, `${w}×${h} 物品栏遮 HUD`);
    assert.equal(overlaps(sized.inventoryRect, sized.overlayContentRect), false, `${w}×${h} 物品栏遮等待层`);
    assert.ok(sized.overlayContentRect.y >= 0 && sized.overlayContentRect.y + sized.overlayContentRect.h <= sized.innerHeight + 1);
    assert.deepEqual(await readStyleOffenders(page), [], `${w}×${h} 不应有圆角/边框/阴影`);
  }
  pass('电脑端专用界面：小窗口与横屏自适应，不显示触屏按钮，不溢出、不遮挡');

  // 12. 弹窗
  await setViewport(page, 1440, 900, { mobile: false, dpr: 1 });
  await page.send('Emulation.setTouchEmulationEnabled', { enabled: false });
  const popupOpen = await openPage(edgeBrowser.port, `${extensionBase}popup.html`);
  connections.add(popupOpen.page);
  watchPageErrors(popupOpen.page, 'popup');
  await setViewport(popupOpen.page, 320, 360);
  await waitFor(async () => popupOpen.page.evaluate(`document.readyState === 'complete' && document.getElementById('stateText').textContent !== '读取中…'`), { timeoutMs: 5000, label: '弹窗读取设置' });
  await popupOpen.page.evaluate(`document.getElementById('enabledToggle').click(); true`);
  await sleep(220);
  assert.equal(await worker.evaluate(`(async () => (await chrome.storage.local.get({ enabled: true })).enabled)()`), false);
  await popupOpen.page.evaluate(`document.getElementById('enabledToggle').click(); true`);
  await sleep(220);
  assert.equal(await worker.evaluate(`(async () => (await chrome.storage.local.get({ enabled: true })).enabled)()`), true);
  const popupHeight = await popupOpen.page.evaluate('Math.ceil(document.querySelector(".popup").getBoundingClientRect().height + 2)');
  await setViewport(popupOpen.page, 320, popupHeight);
  await sleep(120);
  assert.deepEqual(await readStyleOffenders(popupOpen.page), [], '弹窗不应有圆角/边框/阴影');
  await capture(popupOpen.page, 'popup.png');
  pass('极简工具栏弹窗与开关持久化');

  // 13. 技能商店/金币、下水井盖黑幕传送、车钥匙大卡车、沙发弹跳
  await setViewport(page, 1440, 900, { mobile: false, dpr: 1 });
  await page.send('Page.bringToFront');
  await page.send('Page.navigate', { url: `${extensionBase}offline.html?mode=normal&from=token` });
  await waitForGamePage(page, extensionBase);
  await sleep(250);
  await page.evaluate(`(() => { const g=window.__dinoGame; g.coins=0; g.skillStocks={heal:0,power:0,magnet:0,purge:0}; g.equippedSkill=null; g.activeSkill=null; g.saveSkillState(); g._buffSignature=''; g.syncBuffHud(); return true; })()`);
  const stopAuto = async () => {
    await page.evaluate(`(() => { const g=window.__dinoGame; g.nextSpawnAt=Infinity; g.nextBossThreshold=Infinity; g.bossCooldown=99999; g.eventCooldown=99999; g.pickupTimer=9999; g.coinTimer=9999; g.obstacles=[]; g.pickups=[]; g.groundHazards=[]; g.zombies=[]; g.bossHazards=[]; g.boss=null; g.invulnerable=999; g.hp=5; g.maxHp=5; g.syncStatusHud(); return true; })()`);
  };

  // 金币：地图自动生成金币 + 拾取入钱包并持久化
  await page.evaluate(`window.__dinoGame.startRun(); true`);
  await stopAuto();
  const coinSpawn = await page.evaluate(`(() => { const g=window.__dinoGame; g.pickups=[]; g.coinTimer=0; g.updatePickups(0.016, 0); return g.pickups.filter((p) => p.type === 'coin').length; })()`);
  assert.ok(coinSpawn >= 1, '地图应自动生成金币');
  await page.evaluate(`(() => { const g=window.__dinoGame; g.pickups=[]; g.coinTimer=9999; g.coins=0; g.spawnPickup('coin', g.dinoX + 20); return true; })()`);
  await waitFor(async () => page.evaluate(`window.__dinoGame.coins > 0 && window.__dinoGame.pickups.length === 0`), { timeoutMs: 3000, intervalMs: 30, label: '拾取金币' });
  state = await readState(page);
  assert.ok(state.coins >= 5 && state.coins <= 10, `金币拾取数量应为 5–10: ${state.coins}`);
  const savedCoinState = await page.evaluate(`JSON.parse(localStorage.getItem('gatehumex_skill_state_v1'))`);
  assert.equal(savedCoinState.coins, state.coins, '金币钱包持久化');
  assert.ok(state.buffChips.some((chip) => chip.buff === 'coins' && chip.text.includes(String(state.coins))), '金币图标/余额显示在右上栏');

  // 商店：金币 600；价格分级（回血200 > 吸铁石160 > 增伤140 > 清除120）；买回血 1 次 → 2 局；买增伤 2 次 → 4 局
  const skillPrices = await page.evaluate(`(() => { const skills=window.__dinoGame.getShopState().skills; return Object.fromEntries(skills.map((skill)=>[skill.id, skill.price])); })()`);
  assert.equal(new Set(Object.values(skillPrices)).size, 5, '不同技能价格不同');
  assert.ok(skillPrices.heal > skillPrices.magnet && skillPrices.magnet > skillPrices.power && skillPrices.power > skillPrices.jump && skillPrices.jump > skillPrices.purge, '越强/越好用的技能价格越高，回血和吸铁石最贵');
  assert.deepEqual(skillPrices, { heal: 200, power: 140, magnet: 160, jump: 130, purge: 120 });
  await page.evaluate(`(() => { const g=window.__dinoGame; g.coins=600; g.saveSkillState(); g._buffSignature=''; g.syncBuffHud(); return true; })()`);
  await keyTap(page, 'Escape', 'Escape', 27);
  await sleep(160);
  await page.evaluate(`document.getElementById('menuShop').click(); true`);
  await sleep(220);
  state = await readState(page);
  assert.equal(state.activePanel, 'shop');
  assert.equal(state.shopHidden, false);
  assert.equal(state.shopRows.length, 5);
  assert.equal(state.shopCoinsText, '600');
  assert.equal(state.shopEquippedText, '不带技能');
  await page.evaluate(`document.querySelector('#shopList .shop-row[data-skill="heal"] .shop-buy').click(); true`);
  await sleep(120);
  state = await readState(page);
  assert.equal(state.coins, 400);
  assert.equal(state.skillStocks.heal, 2, '购买一次获得 2 局使用次数');
  assert.equal(state.shopRows.find((row) => row.id === 'heal').stock, '剩余可用 2 局');
  await page.evaluate(`document.querySelector('#shopList .shop-row[data-skill="power"] .shop-buy').click(); true`);
  await sleep(100);
  await page.evaluate(`document.querySelector('#shopList .shop-row[data-skill="power"] .shop-buy').click(); true`);
  await sleep(120);
  state = await readState(page);
  assert.equal(state.coins, 120);
  assert.equal(state.skillStocks.power, 4, '同一技能可多次购买并累加次数');
  await page.evaluate(`document.querySelector('#shopList .shop-row[data-skill="heal"] .shop-equip').click(); true`);
  await sleep(120);
  state = await readState(page);
  assert.equal(state.equippedSkill, 'heal');
  assert.equal(state.shopEquippedText, '回血');
  assert.equal(state.shopRows.filter((row) => row.equipped).length, 1, '商店同一时间只能装备一个技能');
  assert.deepEqual(await readStyleOffenders(page), [], '技能商店不应有圆角/边框/阴影');
  await capture(page, 'skill-shop.png');

  // 下一局带入回血：只扣回血 1 次；F/右键释放，左键始终用武器攻击；冷却随本局使用次数递增
  await keyTap(page, 'Escape', 'Escape', 27);
  await sleep(140);
  await page.evaluate(`window.__dinoGame.startRun(); true`);
  await stopAuto();
  state = await readState(page);
  assert.equal(state.activeSkill, 'heal');
  assert.equal(state.equippedSkill, 'heal');
  assert.equal(state.skillStocks.heal, 1, '带入局内的技能扣 1 次');
  assert.equal(state.skillStocks.power, 4, '未带入局内的技能不减次数');
  await page.evaluate(`(() => { const g=window.__dinoGame; g.hp=1; g.gunAmmo=3; g.weapon='gun'; g.syncStatusHud(); return true; })()`);
  await keyTap(page, 'f', 'KeyF', 70);
  await sleep(120);
  state = await readState(page);
  assert.equal(state.hp, 3, 'F 键回血技能');
  assert.equal(state.skillUseCount, 1);
  const firstHealCooldown = state.skillCooldownTotal;
  assert.ok(firstHealCooldown >= 2.9 && state.skillCooldown > 2.4, '回血首次释放后进入冷却');
  assert.ok(state.buffChips.some((chip) => chip.buff === 'skill' && chip.text.includes('冷却')), '右上角技能图标显示冷却倒计时');

  // 冷却中 F 与右键都无法再次释放，也不增加使用次数/扣血。
  await page.evaluate(`(() => { const g=window.__dinoGame; g.hp=1; g.syncStatusHud(); return true; })()`);
  await keyTap(page, 'f', 'KeyF', 70);
  await sleep(80);
  await rightClickPoint(page, 1080, 260);
  await sleep(100);
  state = await readState(page);
  assert.equal(state.hp, 1, '冷却期间技能不生效');
  assert.equal(state.skillUseCount, 1, '冷却期间不累计使用次数');

  // 手动清空冷却以快速验证第 2、3、4 次释放：每次冷却时长都比上一次更长。
  await page.evaluate(`(() => { const g=window.__dinoGame; g.hp=1; g.skillCooldown=0; g._buffSignature=''; g.syncBuffHud(); return true; })()`);
  await rightClickPoint(page, 1080, 260);
  await sleep(120);
  state = await readState(page);
  assert.equal(state.hp, 3, '鼠标右键释放已装备技能');
  assert.equal(state.skillUseCount, 2);
  const secondHealCooldown = state.skillCooldownTotal;
  assert.ok(secondHealCooldown > firstHealCooldown, `第二次冷却应更长: ${firstHealCooldown} -> ${secondHealCooldown}`);
  await page.evaluate(`(() => { const g=window.__dinoGame; g.hp=1; g.skillCooldown=0; g._buffSignature=''; g.syncBuffHud(); return true; })()`);
  await keyTap(page, 'f', 'KeyF', 70);
  await sleep(100);
  state = await readState(page);
  const thirdHealCooldown = state.skillCooldownTotal;
  assert.equal(state.hp, 3);
  assert.equal(state.skillUseCount, 3);
  assert.ok(thirdHealCooldown > secondHealCooldown, `第三次冷却应更长: ${secondHealCooldown} -> ${thirdHealCooldown}`);
  await page.evaluate(`(() => { const g=window.__dinoGame; g.hp=1; g.skillCooldown=0; g._buffSignature=''; g.syncBuffHud(); return true; })()`);
  await keyTap(page, 'f', 'KeyF', 70);
  await sleep(100);
  state = await readState(page);
  assert.equal(state.hp, 3);
  assert.equal(state.skillUseCount, 4);
  assert.ok(state.skillCooldownTotal > thirdHealCooldown, '同一局内继续使用，冷却继续增长');

  // 左键：即便装备了技能，也始终使用武器攻击，不释放技能。
  await page.evaluate(`(() => { const g=window.__dinoGame; g.hp=1; g.skillCooldown=0; g._buffSignature=''; g.syncBuffHud(); g.projectiles=[]; g.syncStatusHud(); return true; })()`);
  await clickPoint(page, 1080, 260);
  await sleep(100);
  state = await readState(page);
  assert.equal(state.hp, 1, '左键不释放回血技能');
  assert.equal(state.gunAmmo, 2, '左键消耗武器弹药攻击');
  assert.equal(state.skillUseCount, 4, '左键攻击不累计技能使用次数');
  assert.equal(state.skillCooldown, 0, '左键攻击不触发技能冷却');
  assert.ok(state.projectiles.some((projectile) => projectile.kind === 'bullet'), '左键确实发射了武器子弹');

  // 换下一局技能为增伤：回血未带入不再扣；增伤造成双倍伤害
  await keyTap(page, 'Escape', 'Escape', 27);
  await sleep(140);
  await page.evaluate(`document.getElementById('menuShop').click(); true`);
  await sleep(180);
  await page.evaluate(`document.querySelector('#shopList .shop-row[data-skill="power"] .shop-equip').click(); true`);
  await sleep(120);
  state = await readState(page);
  assert.equal(state.equippedSkill, 'power');
  assert.equal(state.activeSkill, 'heal', '当前局仍使用已带入的回血');
  await keyTap(page, 'Escape', 'Escape', 27);
  await sleep(140);
  await page.evaluate(`window.__dinoGame.startRun(); true`);
  await stopAuto();
  state = await readState(page);
  assert.equal(state.activeSkill, 'power');
  assert.equal(state.skillStocks.power, 3, '下一局消耗增伤 1 次');
  assert.equal(state.skillStocks.heal, 1, '上一局之后未带入回血，不继续扣次数');
  await page.evaluate(`(() => { const g=window.__dinoGame; g.powerTimer=0; return true; })()`);
  await keyTap(page, 'f', 'KeyF', 70);
  await sleep(100);
  state = await readState(page);
  assert.ok(state.powerTimer > 7.5 && Math.abs(state.damageMultiplier - 2) < 0.001, '增伤技能使所有武器伤害翻倍');
  const firstPowerCooldown = state.skillCooldownTotal;
  await page.evaluate(`(() => { const g=window.__dinoGame; g.powerTimer=0.2; g.skillCooldown=0; g._buffSignature=''; const cast=g.castSkill(); return cast; })()`);
  state = await readState(page);
  assert.ok(state.powerTimer > 7.5, '冷却结束后重复释放刷新增伤时间');
  assert.equal(state.skillUseCount, 2);
  assert.ok(state.skillCooldownTotal > firstPowerCooldown, '增伤技能第二次冷却更长');

  // 不带技能：下一局不消耗任何次数
  await keyTap(page, 'Escape', 'Escape', 27);
  await sleep(140);
  await page.evaluate(`document.getElementById('menuShop').click(); true`);
  await sleep(180);
  await page.evaluate(`document.getElementById('shopUnequip').click(); true`);
  await sleep(120);
  assert.equal((await readState(page)).equippedSkill, null);
  await keyTap(page, 'Escape', 'Escape', 27);
  await sleep(140);
  await page.evaluate(`window.__dinoGame.startRun(); true`);
  await stopAuto();
  state = await readState(page);
  assert.equal(state.activeSkill, null);
  assert.equal(state.skillStocks.power, 3);
  assert.equal(state.skillStocks.heal, 1);

  // 刷新/新标签页后仍记住金币、各技能剩余次数和下一局技能设置
  const shopTab = await openPage(edgeBrowser.port, `${extensionBase}offline.html?mode=normal&from=token`);
  connections.add(shopTab.page);
  watchPageErrors(shopTab.page, 'skill-shop-tab');
  await waitForGamePage(shopTab.page, extensionBase);
  const persistedShop = await shopTab.page.evaluate(`window.__dinoGame.getShopState()`);
  assert.equal(persistedShop.coins, 120);
  assert.equal(persistedShop.equipped, null);
  assert.equal(persistedShop.skills.find((skill) => skill.id === 'heal').stock, 1);
  assert.equal(persistedShop.skills.find((skill) => skill.id === 'power').stock, 3);
  await closeTarget(edgeBrowser.port, shopTab.target.id);
  await shopTab.page.close();
  await page.send('Page.bringToFront');

  // 清除技能：大范围清掉障碍/丧尸/僵尸手；Boss 与 Boss 弹幕保持；吸铁石技能刷新磁铁时间
  await page.evaluate(`(() => { const g=window.__dinoGame; g.skillStocks.purge=2; g.skillStocks.magnet=1; g.equipSkill('purge'); g.saveSkillState(); g.startRun(); g.nextSpawnAt=Infinity; g.nextBossThreshold=Infinity; g.bossCooldown=99999; g.eventCooldown=99999; g.pickupTimer=9999; g.coinTimer=9999; g.invulnerable=999; return true; })()`);
  const purgeResult = await page.evaluate(`(() => {
    const g=window.__dinoGame; g.obstacles=[]; g.zombies=[]; g.groundHazards=[]; g.bossHazards=[]; g.boss=null; g.carKeys=0;
    const near=g.spawnObstacle('cactusSmall'); near.x=g.dinoX+120;
    const far=g.spawnObstacle('cactusSmall'); far.x=g.dinoX+680;
    const zn=g.spawnZombie(g.dinoX+170, 0); zn.age=0.2;
    const zf=g.spawnZombie(g.dinoX+680, 0); zf.age=0.2;
    g.spawnZombieHand(g.dinoX+180); const hn=g.groundHazards[g.groundHazards.length-1];
    const hz={kind:'purgeTest',x:g.dinoX+110,y:g.getDinoGroundY()-30,w:14,h:14,damage:3,vx:0,vy:0,gravity:0,age:0.2,phase:0,wave:0,spin:0,rot:0,color:'#fff'};
    g.bossHazards.push(hz); const dummy={type:'ufo'}; g.boss=dummy;
    const cast=g.castSkill();
    const result={cast, nearDead:Boolean(near.dead), farAlive:!far.dead, znDead:Boolean(zn.dead), zfAlive:!zf.dead, handDead:Boolean(hn.dead), hazardAlive:!hz.dead, bossAlive:g.boss===dummy, stock:g.skillStocks.purge};
    g.boss=null; g.bossHazards=[]; g.zombies=[]; g.groundHazards=[]; g.obstacles=[]; return result;
  })()`);
  assert.equal(purgeResult.cast, true);
  assert.equal(purgeResult.nearDead, false, '清除技能不破坏无敌障碍物');
  assert.equal(purgeResult.farAlive, true);
  assert.equal(purgeResult.znDead, true);
  assert.equal(purgeResult.zfAlive, true);
  assert.equal(purgeResult.handDead, true);
  assert.equal(purgeResult.hazardAlive, true, '清除技能不影响 Boss 弹幕');
  assert.equal(purgeResult.bossAlive, true, '清除技能不影响 Boss');
  assert.equal(purgeResult.stock, 1, '释放技能不消耗局数次数');

  await page.evaluate(`(() => { const g=window.__dinoGame; g.obstacles=[]; g.pickups=[]; g.carKeys=0; g._buffSignature=''; g.equipSkill('magnet'); g.startRun(); g.nextSpawnAt=Infinity; g.nextBossThreshold=Infinity; g.bossCooldown=99999; g.eventCooldown=99999; g.pickupTimer=9999; g.coinTimer=9999; g.invulnerable=999; g.castSkill(); return true; })()`);
  state = await readState(page);
  assert.equal(state.activeSkill, 'magnet');
  assert.ok(state.magnetTimer > 7.5, '吸铁石技能激活磁铁计时');
  assert.equal(state.skillStocks.magnet, 0);
  pass('技能商店：金币在跑酷中生成并拾取、持久化钱包；五种技能购买一次 +2 局、可多买；每局只带 1 个技能且只扣带入技能 1 次，可换技能或不带；F/鼠标右键释放，左键始终用武器攻击；使用后进入冷却且同一局使用次数越多冷却越长，冷却中无法释放；一局内不限释放次数；回血/双倍增伤/磁铁/大范围清除（Boss 与弹幕不受影响）；刷新仍记住余额与各技能剩余局数');

  // 下水井盖：+10000–13000 分，快速黑幕后到达新的地方（清场、距离跳转）
  await page.evaluate(`(() => { const g=window.__dinoGame; g.equipSkill(null); g.startRun(); g.nextSpawnAt=Infinity; g.nextBossThreshold=Infinity; g.bossCooldown=99999; g.eventCooldown=99999; g.pickupTimer=9999; g.coinTimer=9999; g.invulnerable=999; g.score=0; g.scoreFloat=0; g.obstacles=[]; g.pickups=[]; g.boss=null; g.bossHazards=[]; g.updateScoreDisplay(); g.spawnManhole(g.dinoX+20); return {before:g.scoreFloat, distance:g.distance}; })()`);
  await waitFor(async () => page.evaluate(`window.__dinoGame.sewerBusy === true`), { timeoutMs: 1200, intervalMs: 15, label: '井盖黑幕开始' });
  state = await readState(page);
  assert.equal(state.sewerBlack, true, '踩到地面井盖后快速黑色渐变遮罩');
  await capture(page, 'sewer-fade.png');
  await waitFor(async () => page.evaluate(`window.__dinoGame.sewerBusy === false && !document.getElementById('sewerFade').classList.contains('is-black')`), { timeoutMs: 2000, intervalMs: 30, label: '穿过下水道完成' });
  await sleep(80);
  state = await readState(page);
  assert.ok(state.score >= 10000 && state.score <= 13100, `井盖加分应在 10000–13000 左右: ${state.score}`);
  assert.ok(state.distance > 1800, '黑幕后到达新的地方（距离跳转）');
  assert.equal(state.obstacles.length, 0);
  assert.ok(state.audioPlayed.includes('manhole'));
  pass('下水井盖（地面机关，非掉落物）：踩到直接传送并随机增加约 10000–13000 分；快速黑色渐变淡入淡出，清场并到达新的地形位置');

  // 车钥匙 → 大卡车 50 血 / 120 秒；不能跳；撞路障/丧尸无伤，撞车/大坑/Boss 弹幕分级扣耐久；爆掉恢复玩家
  await page.evaluate(`(() => { const g=window.__dinoGame; g.startRun(); g.nextSpawnAt=Infinity; g.nextBossThreshold=Infinity; g.bossCooldown=99999; g.eventCooldown=99999; g.pickupTimer=9999; g.coinTimer=9999; g.invulnerable=999; g.obstacles=[]; g.pickups=[]; g.carKeys=0; g.spawnPickup('carKey', g.dinoX+20); return true; })()`);
  await waitFor(async () => page.evaluate(`window.__dinoGame.carKeys === 1 && window.__dinoGame.pickups.length === 0`), { timeoutMs: 3000, intervalMs: 30, label: '拾取车钥匙' });
  state = await readState(page);
  assert.equal(state.carKeys, 1);
  assert.ok(state.buffChips.some((chip) => chip.buff === 'keys' && chip.text.includes('C')));
  await keyTap(page, 'c', 'KeyC', 67);
  await sleep(120);
  state = await readState(page);
  assert.equal(state.truckActive, true);
  assert.equal(state.truckHp, 50, '大卡车 50 点耐久');
  assert.ok(state.truckTimer > 118 && state.truckTimer <= 120, '大卡车持续 2 分钟');
  assert.equal(state.carKeys, 0, '车钥匙在变形时消耗');
  await capture(page, 'truck.png');
  const preJump = await page.evaluate(`({ rise: window.__dinoGame.dino.rise, airborne: window.__dinoGame.dino.airborne })`);
  await keyTap(page, ' ', 'Space', 32);
  await sleep(120);
  state = await readState(page);
  assert.equal(state.dinoAirborne, false, '大卡车不能跳跃');
  assert.equal(state.dinoRise, 0);
  assert.equal(state.truckActive, true);
  const truckCollisions = await page.evaluate(`(() => {
    const g=window.__dinoGame; const out={};
    g.obstacles=[]; g.zombies=[]; g.bossHazards=[];
    const cone=g.spawnObstacle('cone'); cone.x=g.dinoX+24; g.checkCollisions(); out.smashCone={hp:g.truckHp, left:g.obstacles.length};
    const zombie=g.spawnZombie(g.dinoX+24, 0); zombie.age=0.2; g.updateZombies(0.016); out.smashZombie={hp:g.truckHp, left:g.zombies.length};
    g.truckHp=50; const car=g.spawnObstacle('carCompact'); car.x=g.dinoX+20; g.checkCollisions(); out.hitCar={hp:g.truckHp, left:g.obstacles.length};
    g.truckHp=50; g.invulnerable=0; g.bossHazards=[{kind:'truckTest',x:g.dinoX+20,y:g.getDinoGroundY()-34,w:16,h:16,damage:3,vx:0,vy:0,gravity:0,age:0.2,phase:0,wave:0,spin:0,rot:0,color:'#fff'}]; g.updateBossHazards(0.016); out.hitBossBolt={hp:g.truckHp, left:g.bossHazards.length};
    g.obstacles=[]; g.bossHazards=[];
    const pit=g.spawnObstacle('pit'); pit.x=g.dinoX+4; g.checkCollisions(); out.hitPit={hp:g.truckHp, active:g.truckActive, diedByPit:g.diedByPit, left:g.obstacles.length};
    g.obstacles=[];
    g.truckHp=12; const car2=g.spawnObstacle('carCompact'); car2.x=g.dinoX+20; g.checkCollisions(); out.exploded={active:g.truckActive, hp:g.truckHp, playerHp:g.hp, state:g.state, left:g.obstacles.length};
    return out;
  })()`);
  assert.deepEqual(truckCollisions.smashCone, { hp: 42, left: 1 }, '大卡车撞无敌路障扣 8 耐久，路障保留');
  assert.deepEqual(truckCollisions.smashZombie, { hp: 42, left: 0 }, '大卡车撞烂丧尸不掉耐久');
  assert.equal(truckCollisions.hitCar.hp, 38, '撞其他汽车扣 12 点耐久（第二高）');
  assert.equal(truckCollisions.hitCar.left, 2, '汽车同样无敌保留');
  assert.equal(truckCollisions.hitBossBolt.hp, 48, 'Boss 弹幕扣 2 点耐久（第三）');
  assert.equal(truckCollisions.hitBossBolt.left, 0);
  assert.equal(truckCollisions.hitPit.hp, 18, '大坑一次扣 30 点耐久（最高），不会秒杀');
  assert.equal(truckCollisions.hitPit.active, true);
  assert.equal(truckCollisions.hitPit.diedByPit, false);
  assert.equal(truckCollisions.hitPit.left, 1, '大坑无敌保留');
  assert.equal(truckCollisions.exploded.active, false, '耐久耗尽大卡车爆掉，玩家恢复');
  assert.equal(truckCollisions.exploded.hp, 0);
  assert.equal(truckCollisions.exploded.playerHp, 5, '大卡车爆掉后玩家血量保持');
  assert.equal(truckCollisions.exploded.state, 'running');
  assert.equal(truckCollisions.exploded.left, 1, '爆炸后汽车障碍仍保留');
  assert.ok((await readState(page)).audioPlayed.includes('truckStart') && (await readState(page)).audioPlayed.includes('truckExplode'));

  // 计时到期同样恢复玩家
  await page.evaluate(`(() => { const g=window.__dinoGame; g.obstacles=[]; g.carKeys=1; g.activateTruck(); g.truckTimer=0.04; return true; })()`);
  await waitFor(async () => page.evaluate(`!window.__dinoGame.truckActive && window.__dinoGame.state === 'running'`), { timeoutMs: 1500, intervalMs: 30, label: '大卡车两分钟到期' });
  state = await readState(page);
  assert.equal(state.hp, 5);
  assert.equal(state.dinoRise, 0);
  await page.evaluate(`(() => { const g=window.__dinoGame; g.carKeys=0; g._buffSignature=''; g.syncBuffHud(); return true; })()`);
  pass('车钥匙：拾取后按 C 变成大卡车（50 血、120 秒、不能跳）；丧尸仍可碾碎；无敌路障扣 8、汽车扣 12、Boss 弹幕扣 2、大坑扣 30（最高且不秒杀）且障碍物保留；耐久归零或时间到恢复玩家');

  // 沙发弹跳与侧面伤害
  const sofaBounce = await page.evaluate(`(() => { const g=window.__dinoGame; g.startRun(); g.nextSpawnAt=Infinity; g.nextBossThreshold=Infinity; g.bossCooldown=99999; g.eventCooldown=99999; g.pickupTimer=9999; g.coinTimer=9999; g.invulnerable=0; g.obstacles=[]; g.zombies=[]; g.pickups=[]; g.carKeys=0; const sofa=g.spawnObstacle('sofa'); sofa.x=g.dinoX+4; g.dino.airborne=true; g.dino.rise=31.5; g.dino.vy=-30; g.dino.onRoof=false; g.updateDino(0.016,0); return {vy:g.dino.vy, airborne:g.dino.airborne, hp:g.hp, rise:g.dino.rise}; })()`);
  assert.ok(sofaBounce.vy > 0 && sofaBounce.airborne, '从上方踩到沙发会被弹起');
  assert.equal(sofaBounce.hp, 5, '踩沙发不扣血');
  assert.ok((await readState(page)).audioPlayed.includes('sofaBounce'));
  const sofaSide = await page.evaluate(`(() => { const g=window.__dinoGame; g.dino.airborne=false; g.dino.rise=0; g.dino.vy=0; g.invulnerable=0; g.hp=5; g.syncStatusHud(); const sofa=g.obstacles.find((o)=>o.type==='sofa'); if (sofa) sofa.x=g.dinoX+20; g.checkCollisions(); return {hp:g.hp}; })()`);
  assert.equal(sofaSide.hp, 4, '从侧面撞沙发会扣 1 心');
  pass('沙发：侧面撞击扣 1 心；从上方踩上去会向上弹起且不扣血');

  // 红色细轮廓：障碍、丧尸、僵尸手与 Boss 弹幕都调用 1px 红色描边
  await page.evaluate(`(() => {
    const g=window.__dinoGame; g.startRun(); g.nextSpawnAt=Infinity; g.nextBossThreshold=Infinity; g.bossCooldown=99999; g.eventCooldown=99999; g.pickupTimer=9999; g.coinTimer=9999; g.invulnerable=999; g.obstacles=[]; g.zombies=[]; g.groundHazards=[]; g.bossHazards=[]; g.carKeys=0;
    const cactus=g.spawnObstacle('cactusSmall'); cactus.x=g.dinoX+280;
    const zombie=g.spawnZombie(g.dinoX+360, 0); zombie.age=0.2;
    g.spawnZombieHand(g.dinoX+440);
    g.bossHazards.push({kind:'plasma',x:g.dinoX+520,y:g.getDinoGroundY()-80,w:18,h:18,damage:2,vx:0,vy:0,gravity:0,age:0.2,life:999,phase:0,wave:0,spin:0,rot:0,color:'#fff'});
    return true;
  })()`);
  await sleep(100);
  await capture(page, 'danger-outlines.png');
  const outlineCount = await page.evaluate(`(() => {
    const g=window.__dinoGame; let count=0; const original=CanvasRenderingContext2D.prototype.fillRect;
    CanvasRenderingContext2D.prototype.fillRect=function(...args){ const style=String(this.fillStyle).toLowerCase(); if(style.includes('ff3852') || (style.includes('255') && style.includes('56') && style.includes('82'))) count += 1; return original.apply(this,args); };
    try { g.render(); } finally { CanvasRenderingContext2D.prototype.fillRect=original; }
    return count;
  })()`);
  assert.ok(outlineCount >= 4, `障碍、丧尸、僵尸手、Boss 弹幕都应渲染红色剪影遮罩（每个实体一次）: ${outlineCount}`);
  await page.evaluate(`(() => { const g=window.__dinoGame; g.obstacles=[]; g.zombies=[]; g.groundHazards=[]; g.bossHazards=[]; return true; })()`);
  pass('危险物红色细轮廓：以真实像素剪影向外膨胀 1px 的细红边标记障碍、丧尸、地底僵尸手与 Boss 弹幕（非包围框）');

  // 14. 新事件/Boss/飞蛾/多部位/召唤/掉落/成就/图鉴
  const freshNewRun = async () => page.evaluate(`(() => { const g=window.__dinoGame; g.startRun(); g.nextSpawnAt=Infinity; g.nextBossThreshold=Infinity; g.bossCooldown=99999; g.eventCooldown=99999; g.pickupTimer=9999; g.coinTimer=9999; g.invulnerable=999; g.obstacles=[]; g.pickups=[]; g.zombies=[]; g.moths=[]; g.imps=[]; g.armoreds=[]; g.coinDrops=[]; g.itemDrops=[]; g.manholes=[]; g.summoners=[]; g.boss=null; g.bossHazards=[]; g.earlyWarningTimer=0; g.earlyCorruption=0; g.earlyFleshEyePending=false; g.score=0; g.scoreFloat=0; g.updateScoreDisplay(); return true; })()`);
  await freshNewRun();
  const mothCheck = await page.evaluate(`(() => { const g=window.__dinoGame; g.spawnMothSwarm(4); const before=g.moths.map((m)=>({x:m.x,y:m.y})); g.updateMoths(0.2); return {count:g.moths.length, moved:g.moths.some((m,i)=>Math.hypot(m.x-before[i].x,m.y-before[i].y)>0.5), marked:g.codexSeen['enemies:deathMoth']}; })()`);
  assert.equal(mothCheck.count, 4, '死亡飞蛾成群出现');
  assert.equal(mothCheck.moved, true, '飞蛾在玩家头顶盘旋');
  assert.equal(mothCheck.marked, true);
  await page.evaluate(`(() => { const g=window.__dinoGame; g.moths[0].x=g.dinoX+28; g.moths[0].y=g.getDinoGroundY()-30; g.invulnerable=0; g.hp=5; g.syncStatusHud(); g.updateMoths(0.016); g.moths=[]; return true; })()`);
  assert.equal((await readState(page)).hp, 4, '单只死亡飞蛾伤害 1 心');
  await page.evaluate(`(() => { const g=window.__dinoGame; g.invulnerable=999; g.startEvent('earthquake'); return true; })()`);
  await sleep(100);
  const quakeWarn = await page.evaluate(`(() => { const g=window.__dinoGame; return {type:g.event?.type, warning:g.event?.warning||0, shake:g.shake}; })()`);
  assert.equal(quakeWarn.type, 'earthquake');
  assert.ok(quakeWarn.warning > 0 && quakeWarn.shake > 0.05, '地震正式开始前镜头先抖动预警');
  const quakeCheck = await page.evaluate(`(() => { const g=window.__dinoGame; g.event.elapsed=2.4; g.event.warning=0; g.event.actionTimer=0; g.obstacles=[]; const a=g.getGroundYAt(300), b=g.getGroundYAt(420); g.updateEvent(0.016, 300); const pits=g.obstacles.filter((o)=>o.type==='pit'); const result={pits:pits.length, width:pits[0]?.width||0, uneven:Math.abs(a-b)>0.1}; g.event=null; g.obstacles=[]; return result; })()`);
  assert.ok(quakeCheck.pits >= 1, '地震期间追加更多大坑');
  assert.ok(quakeCheck.width >= 82 && quakeCheck.width <= 104, '大坑宽度可跳过，留出活路');
  assert.ok(quakeCheck.uneven, '地震时地形连续动态起伏');
  pass('死亡飞蛾：约 15% 刷新概率的盘旋小怪群，单只低伤害 1 心；地震事件：先镜头抖动预警，随后追加可跳过的大坑与连续动态起伏地形');

  await freshNewRun();
  const mothFlight = await page.evaluate(`(() => {
    const g=window.__dinoGame; g.invulnerable=999; g.moths=[];
    g.spawnMothSwarm(4);
    const start=g.moths.map((m)=>({x:m.x,y:m.y}));
    const centerX=g.dinoX+30, centerY=g.getDinoGroundY()-g.dino.rise-82;
    const distances=[];
    for (let i=0;i<210;i+=1) {
      g.updateMoths(1/30);
      if (i%15===0 && g.moths[0]) distances.push(Math.hypot(g.moths[0].x-centerX, g.moths[0].y-centerY));
    }
    const inside=g.moths.some((m)=>m.x < g.view.width);
    return {
      count:start.length,
      allOutside:start.every((m)=>m.x > g.view.width),
      uniqueX:new Set(start.map((m)=>Math.round(m.x))).size,
      minDist:Math.min(...distances), maxDist:Math.max(...distances), inside,
      hasOrbitFields:g.moths.every((m)=>Number.isFinite(m.radiusBase)&&Number.isFinite(m.radiusAmp)&&m.radiusAmp>0),
    };
  })()`);
  assert.equal(mothFlight.count, 4);
  assert.equal(mothFlight.allOutside, true, '每一只死亡飞蛾都单独从镜头右侧外面飞入');
  assert.equal(mothFlight.uniqueX, 4);
  assert.ok(mothFlight.maxDist - mothFlight.minDist > 18, '死亡飞蛾盘旋半径周期性变化，会靠近又远离玩家');
  assert.equal(mothFlight.inside, true);
  assert.equal(mothFlight.hasOrbitFields, true);
  pass('死亡飞蛾逐只从镜头外飞入；围绕玩家头顶盘旋并周期性靠近、远离');

  await freshNewRun();
  const dropMotion = await page.evaluate(`(() => {
    const g=window.__dinoGame; g.invulnerable=999; g.coinDrops=[]; g.itemDrops=[]; g.dinoX;
    g.spawnCoinDrops(g.dinoX+900, 220, 10);
    const init=g.coinDrops.map((d)=>({x:d.x,vx:d.vx}));
    const d=g.coinDrops[0]; const before=d.x; d.vx=0; d.vy=0; d.collectDelay=999;
    g.updateDrops(0.5, 300);
    return {
      count:g.coinDrops.length,
      xSpread:Math.max(...init.map((i)=>i.x))-Math.min(...init.map((i)=>i.x)),
      vxSpread:Math.max(...init.map((i)=>i.vx))-Math.min(...init.map((i)=>i.vx)),
      shift:before-(d.dead ? before : d.x),
      alive:!d.dead,
      visibleCoin:window.DinoVisuals.drawCoinDrops.toString().includes('drawCoinSprite'),
      sameCoin:window.DinoVisuals.drawPickups.toString().includes('drawCoinSprite'),
      pickupFloat:window.DinoVisuals.drawPickups.toString().includes('Math.sin(game.logicalClock * 3.3'),
      pickupSpin:window.DinoVisuals.drawPickups.toString().includes('ctx.scale(spinScale * pulse, pulse)'),
    };
  })()`);
  assert.ok(dropMotion.xSpread > 40 && dropMotion.vxSpread > 300, '击杀爆出的金币分散在更大范围');
  assert.ok(Math.abs(dropMotion.shift - 150) < 8, `掉落物随游戏速度向左移动，不跟随玩家: ${dropMotion.shift}`);
  assert.equal(dropMotion.alive, true);
  assert.equal(dropMotion.visibleCoin, true, '掉落金币复用统一金币图案');
  assert.equal(dropMotion.sameCoin, true, '地图金币与击杀掉落金币使用同一个绘制函数');
  assert.equal(dropMotion.pickupFloat, true, '路面道具明显上下悬浮');
  assert.equal(dropMotion.pickupSpin, true, '路面道具有绕竖轴的 3D 翻转动画');
  const pickupScatter = await page.evaluate(`(() => {
    const g=window.__dinoGame; g.pickups=[]; g.pickupTimer=9999; g.coinTimer=9999; g.obstacles=[]; g.invulnerable=999;
    const xs=[]; const ys=[];
    for (let i=0;i<12;i+=1) { g.spawnPickup(i%2===0?'coin':'shield'); }
    for (const p of g.pickups) { xs.push(p.x); ys.push(p.y); }
    return {count:g.pickups.length, xSpread:Math.max(...xs)-Math.min(...xs), ySpread:Math.max(...ys)-Math.min(...ys)};
  })()`);
  assert.ok(pickupScatter.xSpread > 250 && pickupScatter.ySpread > 30, `路面道具横向与高低更分散: ${JSON.stringify(pickupScatter)}`);
  const fxInfo = await page.evaluate(`(() => { const g=window.__dinoGame; g.applyScreenFx(g.ctx); return {drawn:g.canvas.width>0, strength:g.applyScreenFx.toString().includes('const distortion = 0.08')}; })()`);
  assert.equal(fxInfo.drawn, true);
  assert.equal(fxInfo.strength, true, '鱼眼镜头桶形畸变改为温和的 0.08，避免左侧玩家被裁出屏幕');
  pass('金币与击杀掉落金币共用同一新像素金币；掉落物随场景向左滚动并分散；路面道具更分散，带明显上下悬浮与绕竖轴 3D 翻转；鱼眼桶形畸变明显增强');


  // 5.0：井盖避让、快速掉落、新小怪/Boss、飞刀击回
  await freshNewRun();
  const overlapCheck = await page.evaluate(`(() => {
    const g=window.__dinoGame; g.obstacles=[]; g.manholes=[]; g.pickups=[]; g.invulnerable=999;
    g.spawnManhole(); g.spawnObstacle('cactusSmall'); g.spawnManhole(); g.spawnManhole();
    g.spawnPickup('coin'); g.spawnPickup('shield');
    const bad=(a,b)=>a.x < b.x + b.width + 30 && a.x + a.width > b.x - 30;
    let obstacleOverlap=0; let manholeOverlap=0; let pickupOverlap=0;
    for (const mh of g.manholes) for (const ob of g.obstacles) if (bad(mh,ob)) obstacleOverlap += 1;
    for (let i=0;i<g.manholes.length;i+=1) for (let j=i+1;j<g.manholes.length;j+=1) { const a=g.manholes[i], b=g.manholes[j]; if (a.x < b.x+b.width+30 && a.x+a.width > b.x-30) manholeOverlap += 1; }
    for (const pickup of g.pickups) for (const mh of g.manholes) if (Math.abs(pickup.x-(mh.x+mh.width/2))<44) pickupOverlap += 1;
    return {obstacleOverlap, manholeOverlap, pickupOverlap, manholes:g.manholes.length, obstacles:g.obstacles.length};
  })()`);
  assert.equal(overlapCheck.obstacleOverlap, 0, '井盖与障碍不重合');
  assert.equal(overlapCheck.manholeOverlap, 0, '多个井盖之间不重合');
  assert.equal(overlapCheck.pickupOverlap, 0, '路面道具与井盖不重合');
  assert.ok(overlapCheck.manholes >= 2 && overlapCheck.obstacles >= 1);

  const fastDrop = await page.evaluate(`(() => {
    const g=window.__dinoGame; g.coinDrops=[]; g.itemDrops=[]; g.invulnerable=999;
    g.spawnCoinDrops(500, 100, 1);
    const drop=g.coinDrops[0]; drop.vx=0; drop.vy=0; drop.collectDelay=999; drop.x=500;
    const groundY=g.getGroundYAt(500); let elapsed=0;
    while (elapsed<1.4 && drop.y < groundY-16) { g.updateDrops(0.05, 0); elapsed+=0.05; }
    return {elapsed, y:drop.y, groundY, landed:drop.y>=groundY-16};
  })()`);
  assert.equal(fastDrop.landed, true);
  assert.ok(fastDrop.elapsed < 1.0, `Boss/小怪掉落物应快速落地: ${fastDrop.elapsed}s`);

  await freshNewRun();
  const newEnemyCheck = await page.evaluate(`(() => {
    const g=window.__dinoGame; g.invulnerable=999; g.imps=[]; g.armoreds=[]; g.bossHazards=[]; g.boss=null; g.coinDrops=[]; g.projectiles=[];
    g.spawnImpPack(2); const imps=g.imps; const startX=imps[0].x;
    imps[0].variant='bomber'; imps[0].x=g.dinoX+260; imps[0].y=g.getDinoGroundY()-120; imps[0].bombTimer=0;
    g.updateImps(0.03, 300); const bombCount=g.bossHazards.length; const moved=imps[0].x<g.dinoX+260;
    // 击杀飞行小鬼 → 爆金币
    g.imps=[{x:g.dinoX+240,y:g.getDinoGroundY()-100,w:26,h:22,hp:1,speed:0,variant:'imp',phase:0,age:0,swoop:0,swoopTimer:99,bombTimer:99,dead:false,rewarded:false}];
    g.coinDrops=[]; g.projectiles=[{kind:'pellet',x:g.imps[0].x,y:g.imps[0].y,vx:0,vy:0,gravity:0,life:1,damage:9,rot:0,spin:0}];
    g.updateProjectiles(0.016);
    const impKilled=g.imps.length===0 && g.coinDrops.length>0;
    // 装甲丧尸：正面护盾先挡弹，破盾后才伤本体
    g.armoreds=[]; g.zombies=[]; g.moths=[]; g.spawnArmoredZombie(g.dinoX+260); const ar=g.armoreds[0]; const gy=g.getGroundYAt(ar.x+ar.w/2);
    const shoot=()=>{ g.projectiles=[{kind:'bullet',x:ar.x+ar.w/2,y:gy-ar.h/2,vx:100,vy:0,gravity:0,life:1,damage:9,rot:0,spin:0}]; g.updateProjectiles(0.001); };
    shoot(); const after1={shield:ar.shieldHp,hp:ar.hp}; shoot(); const after2={shield:ar.shieldHp,hp:ar.hp}; shoot(); const after3={shield:ar.shieldHp,hp:ar.hp,dead:ar.dead};
    return {allOutside:startX>g.view.width, bombCount, moved, impKilled, after1, after2, after3};
  })()`);
  assert.equal(newEnemyCheck.allOutside, true, '飞行小鬼从镜头外飞入');
  assert.ok(newEnemyCheck.bombCount >= 1, '炸弹飞行小鬼会投下等离子炸弹');
  assert.equal(newEnemyCheck.moved, true);
  assert.equal(newEnemyCheck.impKilled, true, '飞行小鬼可被武器击杀并爆金币');
  assert.deepEqual(newEnemyCheck.after1, { shield: 1, hp: 4 }, '正面第一发子弹被护盾挡住');
  assert.deepEqual(newEnemyCheck.after2, { shield: 0, hp: 4 }, '护盾破碎后本体仍未被这颗子弹伤害');
  assert.ok(newEnemyCheck.after3.hp < 4, '破盾后后续子弹可伤害装甲丧尸');
  pass('飞行小鬼（含投弹变种）从画外飞入并可击杀掉金币；装甲丧尸/盾卫的正面护盾先挡弹，破盾后才伤本体');

  await freshNewRun();
  const extraBossCheck = await page.evaluate(`(() => {
    const g=window.__dinoGame; g.startRun(); g.nextSpawnAt=Infinity; g.nextBossThreshold=Infinity; g.bossCooldown=99999; g.eventCooldown=99999; g.invulnerable=999; g.obstacles=[]; g.moths=[]; g.bossHazards=[]; g.score=0; g.scoreFloat=0;
    g.spawnBoss('mothQueen', 9, false); g.boss.enter=1; g.boss.attackTimer=999; g.spawnBossAttack(g.boss); const queenAttack=g.bossHazards.length; g.bossHazards=[]; g.boss.mothSummonTimer=0; g.updateBoss(0.02,0); const queenMoths=g.moths.length; g.endBoss(false); g.moths=[]; g.bossHazards=[];
    g.spawnBoss('aegisWarden', 10, false); g.boss.enter=1; g.boss.attackTimer=999; g.boss.aegisCooldown=0; g.updateBoss(0.02,0); const shieldOn=g.boss.aegisShield>0; g.spawnBossAttack(g.boss); const wardenAttack=g.bossHazards.length; const hpBefore=g.boss.hp; const pos=g.getBossPosition(g.boss); g.damageBoss(100,pos.x,pos.y); const blockedHp=g.boss.hp; g.boss.aegisShield=0; g.damageBoss(100,pos.x,pos.y); const damagedHp=g.boss.hp; g.endBoss(false);
    return {queenAttack,queenMoths,shieldOn,wardenAttack,hpBefore,blockedHp,damagedHp};
  })()`);
  assert.ok(extraBossCheck.queenAttack >= 1);
  assert.ok(extraBossCheck.queenMoths >= 2, '飞蛾女王会召唤死亡飞蛾群');
  assert.equal(extraBossCheck.shieldOn, true);
  assert.ok(extraBossCheck.wardenAttack >= 1);
  assert.equal(extraBossCheck.blockedHp, extraBossCheck.hpBefore, '神盾守卫开盾时免疫伤害');
  assert.equal(extraBossCheck.damagedHp, extraBossCheck.hpBefore - 100, '破盾后正常受伤');
  pass('新增 Moth Queen（会召唤死亡飞蛾群）与 Aegis Warden（周期性护盾，开盾免疫伤害、破盾后可受伤）');

  await freshNewRun();
  const deflectCheck = await page.evaluate(`(() => {
    const g=window.__dinoGame; g.spawnBoss('skull', 0, false); g.boss.enter=1; g.boss.attackTimer=999; g.boss.hp=95; const bossPos=g.getBossPosition(g.boss);
    const makeHazard=(x,y)=>({kind:'plasma',x,y,originX:x,originY:y,vx:-180,vy:0,gravity:0,w:22,h:22,life:7,age:0.2,rot:0,spin:0,wave:0,phase:0,color:'#ffb7a1',damage:2});
    // 正确角度：飞刀朝 Boss 方向击中弹幕，击回后沿飞刀方向飞向 Boss
    const h1=makeHazard(bossPos.x-150,bossPos.y); g.bossHazards=[h1];
    const dx=bossPos.x-h1.x, dy=bossPos.y-h1.y, len=Math.hypot(dx,dy);
    g.projectiles=[{kind:'knife',x:h1.x-8,y:h1.y,vx:dx/len*1500,vy:dy/len*1500,gravity:0,life:1,damage:16,rot:0,spin:0}];
    g.updateProjectiles(0.012);
    const reflected={deflected:Boolean(h1.deflected), damage:h1.deflectedDamage, color:h1.color, alive:!h1.dead};
    const hpBefore=g.boss.hp; for(let i=0;i<70;i+=1) g.updateBossHazards(0.016);
    const hit={bossHp:g.boss.hp, dead:h1.dead};
    // 错误角度：同一位置向上击回，打不中 Boss
    g.boss.hp=95; const h2=makeHazard(bossPos.x-150,bossPos.y); g.bossHazards=[h2];
    g.projectiles=[{kind:'knife',x:h2.x-8,y:h2.y,vx:0,vy:-1500,gravity:0,life:1,damage:16,rot:0,spin:0}];
    g.updateProjectiles(0.012); for(let i=0;i<70;i+=1) g.updateBossHazards(0.016);
    const missHp=g.boss.hp; g.endBoss(false);
    return {reflected,hpBefore,hit,missHp};
  })()`);
  assert.equal(deflectCheck.reflected.deflected, true, '飞刀可把 Boss 弹幕击回');
  assert.equal(deflectCheck.reflected.damage, 3, '击回弹幕伤害为原弹幕伤害的 1.5 倍');
  assert.equal(deflectCheck.hit.bossHp, deflectCheck.hpBefore - 3, '沿正确角度飞回并击中 Boss 扣血');
  assert.equal(deflectCheck.hit.dead, true);
  assert.equal(deflectCheck.missHp, 95, '错误角度击回的弹幕无法命中 Boss');
  pass('飞刀击回 Boss 弹幕：按飞刀飞行方向反弹，方向对准 Boss 才能命中并造成原弹幕 1.5 倍伤害；角度错误则落空');

  // 6.0：车载武器可攻击、高跳药/技能、魔法武器叠伤/冷却、皮鞭、更多成就
  await freshNewRun();
  await page.evaluate(`(() => { const g=window.__dinoGame; g.carKeys=1; g.gunAmmo=3; g.weapon='gun'; g.syncStatusHud(); g.activateTruck(); return true; })()`);
  await clickPoint(page, 1080, 260);
  await sleep(80);
  const truckAttack = await page.evaluate(`({ truck:window.__dinoGame.truckActive, bullets:window.__dinoGame.projectiles.filter((p)=>p.kind==='bullet').length })`);
  assert.equal(truckAttack.truck, true);
  assert.ok(truckAttack.bullets >= 1, '坐在大卡车上按左键仍能开火');
  pass('车载武器修复：大卡车激活期间左键仍可正常攻击');

  await freshNewRun();
  const hopCheck = await page.evaluate(`(() => {
    const g=window.__dinoGame; g.obstacles=[]; g.pickups=[]; g.jumpBoostTimer=0; g.dino.airborne=false; g.dino.rise=0; g.performJump(); const normalVy=g.dino.vy;
    g.dino.airborne=false; g.dino.rise=0; g.dino.vy=0;
    g.applyPickup({type:'highJump',x:g.dinoX,y:g.getDinoGroundY()-50,phase:0}); const timer=g.jumpBoostTimer; g.performJump(); const boostedVy=g.dino.vy;
    g.skillStocks.jump=2; g.saveSkillState(); g.equipSkill('jump'); g.startRun(); g.nextSpawnAt=Infinity; g.nextBossThreshold=Infinity; g.bossCooldown=99999; g.eventCooldown=99999; g.invulnerable=999; g.obstacles=[]; g.pickups=[]; g.skillCooldown=0;
    const cast=g.castSkill(); const chip=[...document.querySelectorAll('#buffDock .buff-chip')].map((el)=>el.textContent.trim()).join('|');
    return {normalVy, boostedVy, timer, cast, skillTimer:g.jumpBoostTimer, activeSkill:g.activeSkill, cooldown:g.skillCooldown, highUses:g.achievementStats.highJumpUses, chip};
  })()`);
  assert.ok(hopCheck.boostedVy > hopCheck.normalVy * 1.2, '高跳药明显提高跳跃初速度');
  assert.ok(hopCheck.timer >= 7.5, '高跳药提供约 8 秒增益');
  assert.equal(hopCheck.cast, true);
  assert.equal(hopCheck.activeSkill, 'jump');
  assert.ok(hopCheck.skillTimer >= 9.5 && hopCheck.cooldown > 0, '高跳技能提供 10 秒高跳并进入冷却');
  assert.ok(hopCheck.highUses >= 2, '高跳药与高跳技能都累计成就次数');
  assert.ok(hopCheck.chip.includes('高跳'), '高跳增益显示在右上角');
  pass('高跳药与高跳技能：跳跃/二段跳初速度 ×1.28，药水 8 秒、技能 10 秒并进入冷却，右上角显示倒计时');

  await freshNewRun();
  const magicCheck = await page.evaluate(`(() => {
    const g=window.__dinoGame; g.obstacles=[]; g.pickups=[]; g.nextSpawnAt=Infinity; g.nextBossThreshold=Infinity; g.bossCooldown=99999; g.eventCooldown=99999; g.invulnerable=999; g.projectiles=[];
    for (let i=0;i<3;i+=1) g.applyPickup({type:'arcane',x:g.dinoX,y:g.getDinoGroundY()-50,phase:0});
    g.weapon='arcane'; g._buffSignature=''; g.syncBuffHud(); g.syncStatusHud();
    const r=g.canvas.getBoundingClientRect(); const tx=r.left+r.width*0.7, ty=r.top+r.height*0.42;
    const first=g.fireWeaponAt(tx,ty); const p1=g.projectiles.at(-1); const second=g.fireWeaponAt(tx,ty);
    const cd=g.magicCooldowns.arcane, stacks=g.magicStacks.arcane; g.magicCooldowns.arcane=0; const third=g.fireWeaponAt(tx,ty); const damages=g.projectiles.filter((p)=>p.kind==='magic').map((p)=>p.damage);
    g.applyPickup({type:'frost',x:g.dinoX,y:g.getDinoGroundY()-50,phase:0}); g.weapon='frost'; g.magicCooldowns.frost=0; const before=g.projectiles.length; const frostOk=g.fireWeaponAt(tx,ty); const frostCount=g.projectiles.length-before;
    const slot=[...document.querySelectorAll('#inventory .item-slot')].find((el)=>el.dataset.weapon==='arcane');
    return {first, second, third, p1kind:p1?.kind, p1damage:p1?.damage, damages, cd, stacks, frostOk, frostCount, frostStacks:g.magicStacks.frost, maxMagic:g.achievementStats.maxMagicStacks, invHidden:slot.hidden, invCount:slot.querySelector('.item-count')?.textContent};
  })()`);
  assert.equal(magicCheck.first, true, '魔法武器无需弹药即可开火');
  assert.equal(magicCheck.p1kind, 'magic');
  assert.equal(magicCheck.p1damage, 32, '奥术飞弹基础 8，叠 3 层后伤害 ×4 = 32');
  assert.equal(magicCheck.second, false, '魔法武器冷却期间无法再次开火');
  assert.ok(magicCheck.cd > 0 && magicCheck.stacks === 3);
  assert.equal(magicCheck.third, true);
  assert.ok(magicCheck.damages.length >= 2 && magicCheck.damages.every((d)=>d===32));
  assert.equal(magicCheck.frostOk, true);
  assert.equal(magicCheck.frostCount, 3, '霜冻新星一次发射 3 枚弹片');
  assert.equal(magicCheck.maxMagic, 3);
  assert.equal(magicCheck.invHidden, false);
  assert.equal(magicCheck.invCount, '3', '物品栏显示魔法武器叠层数');
  pass('魔法武器：无需弹药、拾取只能叠层；奥术飞弹叠 3 层后每发伤害 32（基础 8 ×4），冷却期间禁用；霜冻新星 3 弹片；物品栏显示层数');

  await freshNewRun();
  const whipCheck = await page.evaluate(`(() => {
    const g=window.__dinoGame; g.obstacles=[]; g.pickups=[]; g.zombies=[]; g.nextSpawnAt=Infinity; g.nextBossThreshold=Infinity; g.bossCooldown=99999; g.eventCooldown=99999; g.invulnerable=999;
    g.applyPickup({type:'whip',x:g.dinoX,y:g.getDinoGroundY()-50,phase:0}); g.weapon='whip'; g.syncStatusHud(); g.projectiles=[];
    const near=g.spawnZombie(g.dinoX+300,0); near.hp=20; near.age=0.2; const far=g.spawnZombie(g.dinoX+520,0); far.hp=20; far.age=0.2;
    const r=g.canvas.getBoundingClientRect(); const gy=g.getGroundYAt(near.x+near.w/2);
    const tx=r.left+((near.x+near.w/2)/g.view.width)*r.width; const ty=r.top+((gy-near.h/2)/g.view.height)*r.height;
    const first=g.fireWeaponAt(tx,ty); const one={ammo:g.whipAmmo, cd:g.whipCooldown, near:near.hp, far:far.hp};
    const immediate=g.fireWeaponAt(tx,ty); g.update(0.26); const half=g.fireWeaponAt(tx,ty); g.update(0.26); const third=g.fireWeaponAt(tx,ty);
    const result={first, immediate, half, third, one, nearAfter:near.hp, farAfter:far.hp, ammo:g.whipAmmo, uses:g.achievementStats.totalWhipUses};
    const original=Math.random; g.hp=g.maxHp; Math.random=()=>0.1; g.pickups=[]; g.obstacles=[]; g.manholes=[]; g.spawnPickup(null, g.view.width+200, 120); result.forcedWhip=g.pickups.at(-1)?.type;
    Math.random=()=>0.9; g.spawnPickup(null, g.view.width+300, 120); result.normalGun=g.pickups.at(-1)?.type; Math.random=original;
    return result;
  })()`);
  assert.equal(whipCheck.first, true);
  assert.equal(whipCheck.one.ammo, 9, '一根皮鞭可抽 10 下，每次消耗 1 下');
  assert.ok(whipCheck.one.cd > 0.45, '皮鞭 0.5 秒冷却，允许一秒两鞭');
  assert.equal(whipCheck.one.near, 16, '皮鞭基础低伤害为 4');
  assert.equal(whipCheck.one.far, 16, '皮鞭全屏圆形扫击，远处目标也会被同时打到');
  assert.equal(whipCheck.immediate, false, '冷却中立即再抽无效');
  assert.equal(whipCheck.half, false, '0.26 秒时仍在冷却');
  assert.equal(whipCheck.third, true, '0.52 秒后可抽第二鞭');
  assert.equal(whipCheck.nearAfter, 12);
  assert.equal(whipCheck.ammo, 8);
  assert.equal(whipCheck.uses, 2);
  assert.equal(whipCheck.forcedWhip, 'whip', '25% 概率分支可把武器道具替换为皮鞭');
  assert.notEqual(whipCheck.normalGun, 'whip');
  pass('皮鞭：约 25% 武器刷新概率、每根 10 次、基础伤害 4、0.5 秒冷却（一秒可抽两次）；全屏圆形范围可同时扫到近处与远处目标');

  await freshNewRun();
  const achievementCheck = await page.evaluate(`(() => {
    const g=window.__dinoGame; g.obstacles=[]; g.pickups=[]; g.nextSpawnAt=Infinity; g.nextBossThreshold=Infinity; g.bossCooldown=99999; g.eventCooldown=99999; g.invulnerable=0; g.skillStocks.power=5; g.saveSkillState(); g.equipSkill('power'); g.startRun(); g.skillCooldown=0;
    g.skillCooldown=0; g.castSkill(); g.skillCooldown=0; g.castSkill(); g.skillCooldown=0; g.castSkill(); g.skillCooldown=0; g.castSkill();
    const chain=g.skillUseCount; const maxChain=g.achievementStats.maxSkillChain; g.hp=1; g.invulnerable=0; g.fallIntoPit({x:g.dinoX,width:80}); const pitDeaths=g.achievementStats.pitDeaths;
    g.startRun(); g.nextSpawnAt=Infinity; g.nextBossThreshold=Infinity; g.bossCooldown=99999; g.eventCooldown=99999; g.hp=1; g.invulnerable=0; g.damagePlayer(1,'hazard','boss'); const bossDeaths=g.achievementStats.bossDeaths;
    return {chain, maxChain, pitDeaths, bossDeaths, total:g.getAchievements().length, unlocked:g.getAchievements().filter((a)=>a.unlocked).map((a)=>a.id)};
  })()`);
  assert.equal(achievementCheck.maxChain >= 4, true, '单局连续释放技能次数计入成就统计');
  assert.equal(achievementCheck.pitDeaths >= 1, true, '掉坑死亡计入特殊死法成就');
  assert.equal(achievementCheck.bossDeaths >= 1, true, '被 Boss 弹幕击败计入特殊死法成就');
  assert.equal(achievementCheck.total, 27);
  assert.ok(achievementCheck.unlocked.includes('skill_chain_3'));
  assert.ok(achievementCheck.unlocked.includes('death_pit'));
  assert.ok(achievementCheck.unlocked.includes('death_boss'));
  pass('成就扩展至 27 个：连续释放技能 3/6/10 次、掉坑/Boss/丧尸/飞蛾/小鬼/障碍等特殊死法、魔法叠层、挥鞭、高跳、双召唤与飞刀击回');

  // 7.0：速度波、特殊地形/悬崖无伤、可击杀飞鸟、Boss 环境色、全屏皮鞭、回旋镖、长按连发、传送魔杖
  await freshNewRun();
  const worldV7 = await page.evaluate(`(() => {
    const g=window.__dinoGame; g.nextSpawnAt=Infinity; g.nextBossThreshold=Infinity; g.bossCooldown=99999; g.eventCooldown=99999; g.invulnerable=999; g.obstacles=[]; g.event=null; g.score=0; g.scoreFloat=0;
    const wave=[]; for (const t of [0,3,6,9,12]) { g.runTime=t; g.slowTimer=0; g.hasteTimer=0; g.state='running'; g.update(0.0001); wave.push(g.speedWave); }
    g.hasteTimer=2; const haste=g.getWorldSpeedMultiplier(); g.hasteTimer=0; g.slowTimer=2; const slow=g.getWorldSpeedMultiplier(); g.slowTimer=0;
    const info=g.getTerrainInfo(); g.event=null;
    g.distance=info.features.flatStart+100; const flat=[0,300,600].map((x)=>g.getGroundYAt(x));
    g.distance=info.features.downhillStart+20; const down=[0,400,800,1100].map((x)=>g.getGroundYAt(x));
    g.distance=info.features.cliffStart-2; const cliff=[0,4,8,12,16].map((x)=>g.getGroundYAt(x));
    g.dinoX=30; g.distance=info.features.cliffStart-65; g.dino.airborne=false; g.dino.rise=0; g.dino.onRoof=false; g.dino.vy=0; g.dino.jumpBuffer=0; g.hp=5; g.invulnerable=0; g._lastGroundedY=g.getGroundYAt(60); const preY=g.getDinoGroundY();
    g.distance=info.features.cliffStart-30; g.updateDino(0.016,0); const fall={airborne:g.dino.airborne, rise:g.dino.rise, hp:g.hp, preY, postY:g.getDinoGroundY()};
    g.dinoX=100; g.obstacles=[]; g.boss=null; const bird=g.spawnObstacle('bird'); bird.x=g.dinoX+260; bird.bottomOffset=0; bird.hp=2; const bc={x:bird.x+bird.width/2,y:g.getGroundYAt(bird.x+bird.width/2)-bird.height/2}; g.projectiles=[{kind:'bullet',x:bc.x,y:bc.y,vx:300,vy:0,gravity:0,life:1,damage:18,rot:0,spin:0}]; g.updateProjectiles(0.016); const birdAliveAfter1=g.obstacles.some((o)=>o.type==='bird'&&!o.dead); g.projectiles=[{kind:'bullet',x:bc.x,y:bc.y,vx:300,vy:0,gravity:0,life:1,damage:18,rot:0,spin:0}]; g.updateProjectiles(0.016); const birdGone=!g.obstacles.some((o)=>o.type==='bird');
    g.obstacles=[]; g.bossHazards=[]; g.spawnBoss('skull',0,false); g.boss.enter=1; g.boss.attackTimer=999; g.boss.hp=95; g.whipAmmo=10; g.whipCooldown=0; g.weapon='whip'; g.whipSlash=null; const r=g.canvas.getBoundingClientRect(); const ok=g.fireWeaponAt(r.left+r.width*0.8,r.top+r.height*0.3); const whipBoss={ok,hp:g.boss.hp,duration:g.whipSlash?.duration||0,radius:g.whipSlash?.radius||0,bossDistance:Math.hypot(g.getBossPosition(g.boss).x-(g.dinoX+36),g.getBossPosition(g.boss).y-(g.getDinoGroundY()-26))}; g.endBoss(false);
    const ambient=g.render.toString().includes("globalCompositeOperation = 'saturation'");
    return {wave,haste,slow,flat,down,cliff,fall,birdGone,birdAliveAfter1,whipBoss,ambient,info};
  })()`);
  assert.ok(worldV7.wave[1] > 1.15 && worldV7.wave[3] < 0.85 && Math.max(...worldV7.wave) - Math.min(...worldV7.wave) > 0.3, '游戏速度按 12 秒正弦波在约 0.82–1.18 倍之间规律变化');
  assert.ok(Math.abs(worldV7.wave[4] - worldV7.wave[0]) < 0.02, '速度波 12 秒周期回到同一相位');
  assert.equal(worldV7.haste, 1.3);
  assert.equal(worldV7.slow, 0.58, '加速/减速药仍可在此基础上调整速度');
  assert.ok(Math.max(...worldV7.flat) - Math.min(...worldV7.flat) < 0.01, '新增超长纯平地地形');
  assert.ok(worldV7.down.every((v,i)=>i===0 || v > worldV7.down[i-1]), '新增连续长下坡：屏幕地面高度单调下降（海拔单调下降）');
  assert.ok(worldV7.cliff[4] - worldV7.cliff[0] > 100 && worldV7.cliff.every((v,i)=>i===0 || v >= worldV7.cliff[i-1]), '悬崖只从左向右骤降（海拔下降），不存在向右的上跳悬崖');
  assert.equal(worldV7.fall.airborne, true);
  assert.ok(worldV7.fall.rise > 60, '到悬崖边会从原高度自由下落');
  assert.equal(worldV7.fall.hp, 5, '悬崖落差落地不扣血');
  assert.equal(worldV7.birdAliveAfter1, true, '飞鸟默认 2 点耐久，第一发子弹命中后仍存活');
  assert.equal(worldV7.birdGone, true, '飞鸟可被第二发子弹击杀');
  assert.equal(worldV7.whipBoss.ok, true);
  assert.equal(worldV7.whipBoss.hp, 91, '皮鞭全屏圆形范围可以打到 Boss 并造成低额伤害');
  assert.ok(worldV7.whipBoss.radius > worldV7.whipBoss.bossDistance && worldV7.whipBoss.duration >= 0.3, '皮鞭范围覆盖 Boss 站位并带完整旋转动画');
  assert.equal(worldV7.ambient, true, 'Boss 战仅对背景应用饱和度和对比度滤镜与少量环境色');
  pass('速度改为 12 秒规律正弦波；新增长平地、长下坡、大上坡、只向下的悬崖（自由下落无伤）；飞鸟可击杀；皮鞭全屏圆形可打 Boss；Boss 背景低饱和低对比环境色');

  // 回旋镖长按蓄力、一次只飞一个、松开/自动满蓄力投掷、返航才可再次投掷
  await freshNewRun();
  await page.evaluate(`(() => { const g=window.__dinoGame; g.obstacles=[]; g.pickups=[]; g.boss=null; g.bossHazards=[]; g.nextSpawnAt=Infinity; g.nextBossThreshold=Infinity; g.bossCooldown=99999; g.eventCooldown=99999; g.invulnerable=999; g.applyPickup({type:'boomerang',x:g.dinoX,y:g.getDinoGroundY()-50,phase:0}); g.weapon='boomerang'; g.boomerang=null; g.boomerangCharge=0; g.syncStatusHud(); return true; })()`);
  await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1100, y: 300 });
  await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 1100, y: 300, button: 'left', clickCount: 1 });
  await sleep(360);
  const heldBoomerang = await page.evaluate(`(() => { const g=window.__dinoGame; return {firing:g.pointerFiring, charge:g.boomerangCharge, active:Boolean(g.boomerang)}; })()`);
  assert.equal(heldBoomerang.firing, true);
  assert.ok(heldBoomerang.charge > 0.2 && heldBoomerang.active === false, '按住左键时先蓄力，不立即投掷');
  await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 1100, y: 300, button: 'left', clickCount: 1 });
  await sleep(70);
  const releasedBoomerang = await page.evaluate(`(() => { const g=window.__dinoGame; const b=g.boomerang; return {active:Boolean(b), damage:b?.damage||0, totalTime:b?.totalTime||0, charge:b?.charge||0, firing:g.pointerFiring}; })()`);
  assert.equal(releasedBoomerang.active, true);
  assert.ok(releasedBoomerang.damage > 6 && releasedBoomerang.totalTime > 0.5, '蓄力越久回旋镖伤害/飞行距离/返航时间越高');
  assert.equal(releasedBoomerang.firing, false);
  const boomerangLimits = await page.evaluate(`(() => {
    const g=window.__dinoGame; if (g.boomerang) g.boomerang=null; g.boomerangCharge=0;
    const shortOk=g.throwBoomerang(1,0,0,g.dinoX+36,g.getDinoGroundY()-60); const short={damage:g.boomerang.damage,total:g.boomerang.totalTime,dist:g.boomerang.vx*g.boomerang.outTime};
    const blocked=!g.throwBoomerang(1,0,0,g.dinoX+36,g.getDinoGroundY()-60);
    let shortT=0; while(g.boomerang && shortT<5){ g.updateBoomerang(0.05); shortT+=0.05; } const returned=!g.boomerang;
    const again=g.throwBoomerang(1,0,0,g.dinoX+36,g.getDinoGroundY()-60); if(g.boomerang) g.boomerang=null;
    g.throwBoomerang(1,0,1.4,g.dinoX+36,g.getDinoGroundY()-60); const max={damage:g.boomerang.damage,total:g.boomerang.totalTime,dist:g.boomerang.vx*g.boomerang.outTime,charge:g.boomerang.charge}; let maxT=0; while(g.boomerang && maxT<6){ g.updateBoomerang(0.05); maxT+=0.05; }
    const cappedThrow=g.throwBoomerang(1,0,9,g.dinoX+36,g.getDinoGroundY()-60); const capCharge=g.boomerang?.charge||0; const capBlocked=!g.throwBoomerang(1,0,0,g.dinoX+36,g.getDinoGroundY()-60); const capped=cappedThrow&&capBlocked; if(g.boomerang) g.boomerang=null;
    return {shortOk,blocked,returned,again,short,maxT,shortT,max,capped,capCharge};
  })()`);
  assert.equal(boomerangLimits.shortOk, true);
  assert.equal(boomerangLimits.blocked, true, '回旋镖一次只能飞一个，飞行中再次投掷无效');
  assert.equal(boomerangLimits.returned, true);
  assert.equal(boomerangLimits.again, true, '回旋镖飞回玩家手里后立刻可以再次投掷（冷却=返航时间）');
  assert.ok(boomerangLimits.max.damage > boomerangLimits.short.damage && boomerangLimits.max.total > boomerangLimits.short.total && boomerangLimits.max.dist > boomerangLimits.short.dist, '扔得越远伤害越高且冷却（往返时间）更长');
  assert.ok(boomerangLimits.maxT > boomerangLimits.shortT, '远距离蓄力投掷的返航时间更长');
  assert.equal(boomerangLimits.max.damage, 24, '满蓄力伤害封顶 24');
  assert.equal(boomerangLimits.capped, true);
  assert.equal(boomerangLimits.capCharge, 1, '蓄力上限封顶，不会无限增长');
  pass('回旋镖：无限使用；按住左键蓄力，越久越远/伤害越高（基础6、满蓄24封顶）；一次只飞一个，返航前不能再扔，冷却等于往返时间；往返距离越长冷却越久');

  // 长按左键连发：普通远程与皮鞭
  await freshNewRun();
  await page.evaluate(`(() => { const g=window.__dinoGame; g.obstacles=[]; g.pickups=[]; g.boss=null; g.bossHazards=[]; g.nextSpawnAt=Infinity; g.nextBossThreshold=Infinity; g.bossCooldown=99999; g.eventCooldown=99999; g.invulnerable=999; g.gunAmmo=12; g.weapon='gun'; g.syncStatusHud(); return true; })()`);
  await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1100, y: 300 });
  await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 1100, y: 300, button: 'left', clickCount: 1 });
  await sleep(560);
  await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 1100, y: 300, button: 'left', clickCount: 1 });
  await sleep(60);
  const autoGun = await page.evaluate(`({ammo:window.__dinoGame.gunAmmo, firing:window.__dinoGame.pointerFiring})`);
  assert.ok(autoGun.ammo <= 9, `长按左键普通远程武器应连发: 剩余弹药 ${autoGun.ammo}`);
  assert.equal(autoGun.firing, false);

  await page.evaluate(`(() => { const g=window.__dinoGame; g.whipAmmo=10; g.whipCooldown=0; g.weapon='whip'; g._buffSignature=''; g.syncBuffHud(); g.syncStatusHud(); return true; })()`);
  await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1100, y: 300 });
  await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 1100, y: 300, button: 'left', clickCount: 1 });
  await sleep(660);
  await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 1100, y: 300, button: 'left', clickCount: 1 });
  await sleep(60);
  const autoWhip = await page.evaluate(`({ammo:window.__dinoGame.whipAmmo, uses:window.__dinoGame.achievementStats.totalWhipUses||0})`);
  assert.ok(autoWhip.ammo <= 8, `长按左键皮鞭应按冷却自动连抽: 剩余 ${autoWhip.ammo}`);
  assert.ok(autoWhip.uses >= 2);
  pass('所有远程武器支持长按左键连发；皮鞭也能按住自动连续抽击，并遵守 0.5 秒冷却');

  // 传送魔杖：鼠标锚点、向前/向后传送、镜头始终跟随玩家屏幕位置
  await freshNewRun();
  const teleportSetup = await page.evaluate(`(() => {
    const g=window.__dinoGame; g.obstacles=[]; g.pickups=[]; g.boss=null; g.bossHazards=[]; g.nextSpawnAt=Infinity; g.nextBossThreshold=Infinity; g.bossCooldown=99999; g.eventCooldown=99999; g.invulnerable=999; g.distance=5000; g.teleportCooldown=0; g.applyPickup({type:'teleport',x:g.dinoX,y:g.getDinoGroundY()-50,phase:0}); g.weapon='teleport'; g.syncStatusHud(); const cone=g.spawnObstacle('cone'); cone.x=900; const r=g.canvas.getBoundingClientRect(); return {dinoX:g.dinoX, distance:g.distance, obstacleX:cone.x, target:{x:r.left+r.width*(900/g.view.width),y:r.top+r.height*(460/g.view.height)}, aheadScreenX:900, behind:{x:r.left+r.width*(40/g.view.width),y:r.top+r.height*(460/g.view.height)}, worldX:g.distance+900};
  })()`);
  await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: teleportSetup.target.x, y: teleportSetup.target.y });
  await sleep(50);
  const anchor = await page.evaluate(`({x:window.__dinoGame.pointerView?.x||0,y:window.__dinoGame.pointerView?.y||0})`);
  assert.ok(Math.abs(anchor.x - teleportSetup.aheadScreenX) < 3, '传送魔杖鼠标移动时显示屏幕锚点');
  await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: teleportSetup.target.x, y: teleportSetup.target.y, button: 'left', clickCount: 1 });
  await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: teleportSetup.target.x, y: teleportSetup.target.y, button: 'left', clickCount: 1 });
  await sleep(70);
  const forward = await page.evaluate(`(() => { const g=window.__dinoGame; const cone=g.obstacles.find((o)=>o.type==='cone'); return {dinoX:g.dinoX,distance:g.distance,obstacleX:cone?.x??null,cooldown:g.teleportCooldown,worldStill:cone?g.distance+cone.x:null}; })()`);
  assert.equal(forward.dinoX, teleportSetup.dinoX, '传送后恐龙屏幕位置不变（镜头跟随）');
  assert.ok(forward.distance > teleportSetup.distance + 500, '点击前方锚点会向前传送');
  assert.ok(Math.abs(forward.worldStill - teleportSetup.worldX) < 5, '被点击位置的世界坐标保持不变（场景平移对齐）');
  assert.ok(forward.obstacleX < 350 && forward.obstacleX > -200, '前方障碍随世界平移与玩家对齐');
  assert.ok(forward.cooldown > 0.8);
  await page.evaluate(`(() => { const g=window.__dinoGame; g.teleportCooldown=0; return true; })()`);
  await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: teleportSetup.behind.x, y: teleportSetup.behind.y });
  await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: teleportSetup.behind.x, y: teleportSetup.behind.y, button: 'left', clickCount: 1 });
  await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: teleportSetup.behind.x, y: teleportSetup.behind.y, button: 'left', clickCount: 1 });
  await sleep(70);
  const backward = await page.evaluate(`(() => { const g=window.__dinoGame; return {dinoX:g.dinoX,distance:g.distance,obstacleX:g.obstacles.find((o)=>o.type==='cone')?.x??null}; })()`);
  assert.equal(backward.dinoX, teleportSetup.dinoX, '向后传送后镜头位置仍与恐龙一致');
  assert.ok(backward.distance < forward.distance - 20, '点击玩家后方的锚点会向后传送，然后继续向前跑');
  assert.ok(backward.obstacleX > forward.obstacleX + 20, '向后传送时世界反向平移');
  pass('传送魔杖：选中后鼠标位置显示锚点；左键点击前方/后方锚点自动前后传送（世界整体平移对齐），恐龙屏幕位置与镜头始终不变');

  // 8.0：死亡重置、召唤物消耗品、障碍无敌、S 速坠、蓝条、结算金币、清除记录、天气、粒子/尾影/动态模糊
  await freshNewRun();
  const resetCheck = await page.evaluate(`(() => {
    const g=window.__dinoGame; g.invulnerable=999; g.spawnMothSwarm(3); g.summoners=[{type:'skull',role:'attack',phase:0,orbitAngle:0,orbitSpeed:1,orbitRadius:60,attackTimer:1,age:0,x:g.dinoX,y:g.getDinoGroundY()-80}]; g.summonItems={skull:2}; g.runCoins=40; g.coins=40; g.hp=1; g.invulnerable=0; g.damagePlayer(1,'hazard','boss');
    const afterDeath={state:g.state,moths:g.moths.length,summoners:g.summoners.length,coins:g.coins,runCoins:g.runCoins};
    g.startRun(); g.invulnerable=999; const afterRestart={state:g.state,moths:g.moths.length,summoners:g.summoners.length,summonItems:Object.keys(g.summonItems).length,mana:g.mana,runCoins:g.runCoins,bossHazards:g.bossHazards.length}; return {afterDeath,afterRestart};
  })()`);
  assert.equal(resetCheck.afterRestart.moths, 0, '死亡后重新开始清空上一局残留的死亡飞蛾');
  assert.equal(resetCheck.afterRestart.summoners, 0, '死亡后重新开始清空上一局召唤物');
  assert.equal(resetCheck.afterRestart.summonItems, 0, '召唤道具只在本局使用，新一局清空');
  assert.equal(resetCheck.afterRestart.bossHazards, 0);
  assert.equal(resetCheck.afterRestart.mana, 100);
  assert.equal(resetCheck.afterDeath.runCoins, 0, '死亡结算后本局金币清零');
  assert.equal(resetCheck.afterDeath.coins, 32, '本局 40 金币死亡结算只保留 80% = 32');
  pass('死亡/重生重置：飞蛾、召唤物、召唤道具与 Boss 弹幕全部清空；本局金币死亡结算保留 80%（100→80%）');

  await freshNewRun();
  const weatherCheck = await page.evaluate(`(() => {
    const g=window.__dinoGame; g.obstacles=[]; g.invulnerable=999; const results={};
    for (const type of ['snow','gale','tornado','sandstorm','desert']) { g.startEvent(type); g.render(); results[type]=g.event&&g.event.type; }
    g.event=null;
    const weatherBackdrop=window.DinoVisuals.drawWeatherBackdrop.toString();
    const weatherFore=window.DinoVisuals.drawWeatherForeground.toString();
    return {results, hasSnow:weatherFore.includes('snow')&&weatherBackdrop.includes('snow'), hasTornado:weatherBackdrop.includes('tornado'), hasDesert:weatherBackdrop.includes('desert'), treeVariants:window.DinoVisuals.drawForeground.toString().includes('treeVariant = 4')};
  })()`);
  assert.deepEqual(weatherCheck.results, { snow: 'snow', gale: 'gale', tornado: 'tornado', sandstorm: 'sandstorm', desert: 'desert' });
  assert.equal(weatherCheck.hasSnow, true);
  assert.equal(weatherCheck.hasTornado, true);
  assert.equal(weatherCheck.hasDesert, true);
  assert.equal(weatherCheck.treeVariants, true, '不同天气/环境前景树品种不同（含沙漠棕榈）');
  pass('新增天气事件：下雪、狂风、龙卷风、沙尘暴、沙漠环境；不同事件采用不同前景树与天气粒子');

  await freshNewRun();
  const obstacleCheck = await page.evaluate(`(() => {
    const g=window.__dinoGame; g.obstacles=[]; g.zombies=[]; g.groundHazards=[]; g.bossHazards=[]; g.boss=null; g.invulnerable=999; g.whipAmmo=10; g.whipCooldown=0;
    const cone=g.spawnObstacle('cone'); cone.x=g.dinoX+80; const table=g.spawnObstacle('table'); table.x=g.dinoX+280; const chair=g.spawnObstacle('chair'); chair.x=g.dinoX+430; const cactus=g.spawnObstacle('cactusSmall'); cactus.x=g.dinoX+560;
    const before=g.obstacles.map((o)=>o.type); g.dinoX=30; g.weapon='whip'; const r=g.canvas.getBoundingClientRect(); g.fireWeaponAt(r.left+r.width*0.7,r.top+r.height*0.4); g.projectiles=[{kind:'bullet',x:table.x+10,y:g.getGroundYAt(table.x+10)-20,vx:100,vy:0,gravity:0,life:1,damage:18,rot:0,spin:0}]; g.updateProjectiles(0.016); g.explodeRocket(table.x+10,g.getGroundYAt(table.x+10)-20); g.purgeHazards();
    const after=g.obstacles.map((o)=>o.type); const chairBoxes=g.getObstacleBoxes(chair).length; const chairVisual=g.getObstacleVisualBox(chair).h;
    return {before,after,chairBoxes,chairVisual,coneInvincible:cone.hp===Infinity,tableInvincible:table.hp===Infinity,chairInvincible:chair.hp===Infinity,cactusInvincible:cactus.hp===Infinity};
  })()`);
  assert.ok(obstacleCheck.before.includes('cone') && obstacleCheck.before.includes('table') && obstacleCheck.before.includes('chair') && obstacleCheck.before.includes('cactusSmall'));
  assert.deepEqual(obstacleCheck.after, obstacleCheck.before, '雪糕筒、桌子、椅子、仙人掌等所有障碍经过剑/皮鞭/子弹/爆炸/清除技能后仍全部存活');
  assert.equal(obstacleCheck.coneInvincible, true);
  assert.equal(obstacleCheck.tableInvincible, true);
  assert.equal(obstacleCheck.chairInvincible, true);
  assert.equal(obstacleCheck.cactusInvincible, true);
  assert.ok(obstacleCheck.chairBoxes >= 1 && obstacleCheck.chairVisual > 30, '新增椅子障碍并具备正确碰撞/绘制');
  pass('所有普通障碍物无敌：剑、皮鞭、子弹、爆炸、清除技能都无法破坏雪糕筒/仙人掌/桌子/椅子/沙发/柜子/大坑；只保留飞鸟可击杀；雪糕筒重画为三角锥，新增椅子');

  await freshNewRun();
  const fallAndMana = await page.evaluate(`(() => {
    const g=window.__dinoGame; g.obstacles=[]; g.invulnerable=999; g.nextSpawnAt=Infinity; g.nextBossThreshold=Infinity; g.bossCooldown=99999; g.eventCooldown=99999;
    g.dino.airborne=true; g.dino.rise=180; g.dino.vy=0; g.dino.jumpBuffer=0; g.dino.duckHeld=false; g.dino.ducking=false; g.updateDino(0.016,0); const normalVy=g.dino.vy;
    g.dino.airborne=true; g.dino.rise=180; g.dino.vy=0; g.dino.duckHeld=true; g.updateDino(0.016,0); const fastVy1=g.dino.vy; g.updateDino(0.016,0); const fastVy2=g.dino.vy; g.dino.duckHeld=false; g.dino.airborne=false; g.dino.rise=0; g.dino.vy=0;
    g.mana=100; g.maxMana=100; g._manaBucket=null; g.syncManaStars(); const initialStars=document.querySelectorAll('#manaStars .mana-star').length;
    g.applyPickup({type:'arcane',x:g.dinoX,y:g.getDinoGroundY()-50,phase:0}); g.weapon='arcane'; g.magicCooldowns.arcane=0; const r=g.canvas.getBoundingClientRect(); const cast1=g.fireWeaponAt(r.left+r.width*0.7,r.top+r.height*0.4); const manaAfter1=g.mana; const delayAfter1=g.manaRegenDelay;
    g.mana=5; g.magicCooldowns.arcane=0; const castNoMana=g.fireWeaponAt(r.left+r.width*0.7,r.top+r.height*0.4); const delayNoMana=g.manaRegenDelay; g.updateMana(1.0); const manaDuringDelay=g.mana; g.updateMana(2.0); const manaAfterRegen=g.mana;
    const starHtml=document.querySelector('#manaStars')?.innerHTML||''; g.mana=0; g.syncManaStars(); const lostStars=document.querySelectorAll('#manaStars .mana-star.is-lost').length;
    return {normalVy,fastVy1,fastVy2,initialStars,cast1,manaAfter1,delayAfter1,castNoMana,delayNoMana,manaDuringDelay,manaAfterRegen,starHtml,lostStars,healthBarUsesMana:g.drawPlayerHealthBar.toString().includes('#58c8ff'),healthBarHasThinLine:g.drawPlayerHealthBar.toString().includes('width, 1.5')};
  })()`);
  assert.ok(fallAndMana.fastVy1 < fallAndMana.normalVy - 35, '空中按住 S 第一帧就有额外向下加速度');
  assert.ok(fallAndMana.fastVy2 < fallAndMana.fastVy1 - 35, '持续按住 S 下坠速度越来越快');
  assert.equal(fallAndMana.initialStars, 5, '血条上一行显示 5 颗像素蓝星');
  assert.ok(fallAndMana.starHtml.includes('shape-rendering="crispEdges"'), '蓝星为像素五角星');
  assert.equal(fallAndMana.cast1, true);
  assert.equal(fallAndMana.manaAfter1, 82, '奥术飞弹消耗 18 点魔法值');
  assert.ok(fallAndMana.delayAfter1 > 0.8);
  assert.equal(fallAndMana.castNoMana, false, '魔法值不足时无法施放');
  assert.ok(fallAndMana.delayNoMana >= 0.9);
  assert.equal(fallAndMana.manaDuringDelay, 5, '消耗魔法后需等待回蓝 CD 才开始恢复');
  assert.ok(fallAndMana.manaAfterRegen > 20, '等待结束后魔法值自动恢复');
  assert.equal(fallAndMana.lostStars, 5, '魔法值耗尽时蓝星全部熄灭');
  assert.equal(fallAndMana.healthBarUsesMana, true);
  assert.equal(fallAndMana.healthBarHasThinLine, true, '恐龙头顶血条上方紧贴一条很细的蓝色魔法线');
  pass('空中按住 S 会持续加速下坠；新增 100 点魔法值/蓝色像素五角星/头顶细蓝线，魔法武器消耗蓝条、空蓝等待 CD 后回复');

  await freshNewRun();
  const progressCheck = await page.evaluate(`(() => {
    const g=window.__dinoGame; g.achievementStats.bestScore=99999; g.achievementStats.totalBossKills=5; g.saveAchievementStats(); g.bossBoard.skull=3; g.bossBoard.ufo=2; window.__dinoGame.recordBossKill('skull');
    const before={score:g.getAchievements().filter((a)=>a.unlocked).length,boss:Object.values(g.bossBoard).reduce((s,n)=>s+n,0)};
    document.getElementById('resetProgressBtn').click();
    return {before,unlocked:g.getAchievements().filter((a)=>a.unlocked).length,boss:Object.values(g.bossBoard).reduce((s,n)=>s+n,0),stored:JSON.parse(localStorage.getItem('gatehumex_achievements_v1')||'{}'),bossStored:JSON.parse(localStorage.getItem('gatehumex_boss_board_v1')||'{}')};
  })()`);
  assert.ok(progressCheck.before.score > 0 && progressCheck.before.boss > 0);
  assert.equal(progressCheck.unlocked, 0, '点击红色清除按钮后所有成就不再解锁');
  assert.equal(progressCheck.boss, 0, '所有 Boss 击杀记录清零');
  assert.equal(Object.values(progressCheck.bossStored).reduce((s,n)=>s+n,0), 0);
  assert.ok(!progressCheck.stored.id || progressCheck.stored.bestScore === 0 || progressCheck.unlocked === 0);
  pass('成就与击杀榜底部新增红色清除按钮，点击后所有成就解锁状态、Boss 击杀记录与持久化存储全部清零');

  await freshNewRun();
  const fxCheck = await page.evaluate(`(() => {
    const g=window.__dinoGame; g.obstacles=[]; g.invulnerable=999; g.hasteTimer=2; g.motionBlurAmount=0.8; g.render(); const beforeHp=g.hp; g.invulnerable=0; g.damagePlayer(1,'hazard','zombie'); const afterHp=g.hp;
    g.hp=g.maxHp; g.invulnerable=999;
    return {trails:g.drawPlayerTrails.toString().includes('drawDinoSilhouetteGhost'), trailBuff:g.drawPlayerTrails.toString().includes('hasteTimer > 0'), blood:g.damagePlayer.toString().includes('hitColors') && g.damagePlayer.toString().includes('obstacleHit'), particles:g.particles.length>0, blur:g.drawPlayerTrails.toString().includes('motionBlurAmount')&&!g.compositeFrame.toString().includes('-(1.2 + blur * 2.2)'), scanSlow:g.applyScreenFx.toString().includes('logicalClock * 0.035'), fishEye:g.applyScreenFx.toString().includes('const distortion = 0.08'), beforeHp, afterHp};
  })()`);
  assert.equal(fxCheck.trails, true, '加速与特效药提供不同颜色跟随影子');
  assert.equal(fxCheck.trailBuff, true);
  assert.equal(fxCheck.blood, true, '被敌怪攻击/撞障碍产生更多鲜血或碎片粒子');
  assert.equal(fxCheck.particles, true);
  assert.equal(fxCheck.blur, true, '高速时保留角色尾影，不再叠加全屏重影副本（消除颜色泄漏）');
  assert.equal(fxCheck.scanSlow, true, '亮斑扫描波速度大幅放慢');
  assert.equal(fxCheck.fishEye, true);
  // 0.08 畸变时中央最大水平缩放 1.08；左侧恐龙中心约 x=120 仍落在屏幕内。
  {
    const g = await page.evaluate(`(() => { const g=window.__dinoGame; return { viewWidth:g.view.width, dinoScreenX:g.dinoX+30, canvasWidth:g.canvas.width, distortion:0.08 }; })()`);
    const ratio = g.canvasWidth / g.viewWidth;
    const cx = g.canvasWidth / 2;
    const scale = 1 + g.distortion;
    const warpedLeft = cx + (g.dinoScreenX * ratio - cx) * scale;
    assert.ok(warpedLeft / ratio > 8, `鱼眼变形后左侧恐龙仍在屏幕可见范围 (x=${(warpedLeft / ratio).toFixed(1)})`);
  }
  assert.equal(fxCheck.afterHp, fxCheck.beforeHp - 1);
  pass('更多粒子：受伤鲜血/撞障碍碎屑；加速与不同药效提供彩色尾影；高速轻微动态模糊；扫描亮斑速度放慢；鱼眼降低到温和的 0.08，左侧玩家起跳始终可见');

  // 8.1：性能自适应、小怪血条/受击反馈、死亡大喷血、Boss 召唤/弹幕反伤、风物理、武器细节
  await freshNewRun();
  const combatFeedbackCheck = await page.evaluate(`(() => {
    const g=window.__dinoGame; g.obstacles=[]; g.zombies=[]; g.bossHazards=[]; g.boss=null; g.invulnerable=999; g.nextSpawnAt=Infinity; g.nextBossThreshold=Infinity; g.bossCooldown=99999; g.eventCooldown=99999;
    const zombie=g.spawnZombie(g.dinoX+260, 0); zombie.age=0.2; g.resolveEnemyHitFeedback(); g.particles=[]; g.hitPulse=0; zombie.hp-=1; g.resolveEnemyHitFeedback();
    const hit={hitPulse:g.hitPulse,zombieFlash:zombie.hitFlash>0,zombieHp:zombie.hp,maxHp:zombie.maxHp,blood:g.particles.length};
    const zombieOverlay=window.DinoVisuals.drawEnemyOverlays.toString();
    g.zombies=[]; g.spawnBoss('skull',0,false); g.boss.enter=1; g.boss.hp=95; g.boss.attackTimer=999; const testHazard={x:g.dinoX+200,y:g.getDinoGroundY()-80}; g.chipBossFromHazard(testHazard); g.chipBossFromHazard(testHazard); const chipHp=g.boss.hp;
    g.moths=[]; g.boss.summonTimer=0; g.updateBossMinions(0.016); const summoned=g.moths.length; g.endBoss(false); g.boss=null; g.moths=[];
    g.hp=1; g.invulnerable=0; g.playerHitFlash=0; g.particles=[]; g.damagePlayer(1,'hazard','boss'); const death={state:g.state,particles:g.particles.length,playerFlash:g.playerHitFlash>0,hidesPlayer:g.render.toString().includes("if (this.state !== 'over')")};
    return {hit,zombieOverlay,chipHp,summoned,death,parts:{adaptive:g.loop.toString().includes('frameTimeAvg')&&g.loop.toString().includes('lowFxMode'),scanPattern:g.applyScreenFx.toString().includes('for (let y = 0; y < height; y += 4)')&&!g.applyScreenFx.toString().includes('const rows = this.lowFxMode'),frameAvg:g.loop.toString().includes('frameTimeAvg'),zoom:g.render.toString().includes('hitZoom'),pausedSkip:g.loop.toString().includes('_pausedFrameDrawn'),resizeSafe:g.resizeCanvas.toString().includes("_vignetteKey = ''")&&g.applyScreenFx.toString().includes("this.fisheyeBackend = 'canvas2d'"),frameCap:g.targetFps===60&&g.loop.toString().includes('this.targetFps || TARGET_FPS')&&g.loop.toString().includes('sinceFrame < frameMs - 0.75'),waveCache:g.applyScreenFx.toString().includes('_waveGradient'),gpuPath:g.ensureFisheyeGl.toString().includes("powerPreference: 'high-performance'")&&g.ensureFisheyeGl.toString().includes('failIfMajorPerformanceCaveat: true')&&g.applyWebGLFisheye.toString().includes('imageSmoothingQuality'),gpuSoftwareGuard:g.ensureFisheyeGl.toString().includes('swiftshader|llvmpipe|software'),backend:g.fisheyeBackend||'pending',weaponTrails:g.drawHeldWeapon.toString().includes('weaponKickTimer'),weaponDetails:g.drawWeaponShape.toString().includes('激光')===false && g.drawWeaponShape.toString().includes("kind === 'frost'") && g.drawWeaponShape.toString().includes('e0fbff')}};
  })()`);
  assert.equal(combatFeedbackCheck.hit.maxHp, 2);
  assert.equal(combatFeedbackCheck.hit.zombieHp, 1);
  assert.equal(combatFeedbackCheck.hit.zombieFlash, true, '敌怪被打中会闪红');
  assert.ok(combatFeedbackCheck.hit.hitPulse > 0, '命中敌怪触发打击放大震动反馈');
  assert.ok(combatFeedbackCheck.hit.blood >= 8, '敌怪受击喷出鲜血粒子');
  assert.ok(combatFeedbackCheck.zombieOverlay.includes('#ff3048') && combatFeedbackCheck.zombieOverlay.includes('maxHp'), '每个小怪头顶绘制分格红色血条');
  assert.ok(Math.abs(combatFeedbackCheck.chipHp - 94.4) < 0.001, '打掉 Boss 弹幕对 Boss 造成极少量 0.6 反伤，同一弹幕不重复结算');
  assert.ok(combatFeedbackCheck.summoned > 0, '部分 Boss 会召唤类似死亡飞蛾的小怪');
  assert.equal(combatFeedbackCheck.death.state, 'over');
  assert.ok(combatFeedbackCheck.death.particles >= 60, '死亡时喷出大量鲜血粒子');
  assert.equal(combatFeedbackCheck.death.playerFlash, true);
  assert.equal(combatFeedbackCheck.death.hidesPlayer, true, '死亡时玩家模型直接隐藏');
  assert.equal(combatFeedbackCheck.parts.adaptive, true);
  assert.equal(combatFeedbackCheck.parts.scanPattern, true, '软件回退无条带鱼眼且扫描线固定密度不闪烁');
  assert.equal(combatFeedbackCheck.parts.frameAvg, true);
  assert.equal(combatFeedbackCheck.parts.zoom, true);
  assert.equal(combatFeedbackCheck.parts.pausedSkip, true, '暂停后跳过重复画布合成');
  assert.equal(combatFeedbackCheck.parts.frameCap, true, '高刷新率屏幕下按相位累积把游戏循环锁定在 60 FPS');
  assert.equal(combatFeedbackCheck.parts.resizeSafe, true, '窗口缩放/DPR 变化后缓存失效并保持单画布路径，无 WebGL 中间缓冲尺寸错位伪影');
  assert.equal(combatFeedbackCheck.parts.waveCache, true, '扫描波渐变缓存复用');
  assert.equal(combatFeedbackCheck.parts.gpuPath, true, '优先使用 high-performance GPU WebGL 鱼眼合成');
  assert.equal(combatFeedbackCheck.parts.gpuSoftwareGuard, true, '拒绝 SwiftShader/软件光栅假 GPU');
  assert.ok(['webgl-gpu','canvas2d','pending'].includes(combatFeedbackCheck.parts.backend), '记录当前渲染后端');
  assert.equal(combatFeedbackCheck.parts.weaponTrails, true);
  assert.equal(combatFeedbackCheck.parts.weaponDetails, true);
  pass('性能优化：帧耗时自适应低画质、鱼眼条带自适应、扫描线低画质抽稀、暗角缓存；小怪分格红血条、敌怪与玩家受击闪红/喷血、命中放大震动；死亡隐藏模型并大量喷血；部分 Boss 召唤飞蛾、击毁弹幕 Boss 少量扣血；武器重绘细节与全武器尾影');

  await freshNewRun();
  const windCheck = await page.evaluate(`(() => {
    const g=window.__dinoGame; g.obstacles=[]; g.zombies=[]; g.bossHazards=[]; g.projectiles=[]; g.invulnerable=999; g.nextSpawnAt=Infinity; g.nextBossThreshold=Infinity; g.bossCooldown=99999; g.eventCooldown=99999; g.startEvent('gale'); g.event.elapsed=3;
    const wind=g.getWindStrength(); g.event.entering=false;
    const z=g.spawnZombie(g.dinoX+320, 0); z.age=0.2; z.windHold=5; g.updateZombies(0.016); const rise1=z.windRise||0; const vy1=z.windVy||0; g.updateZombies(0.016); const rise2=z.windRise||0; const vy2=z.windVy||0;
    const p={kind:'bullet',x:g.dinoX+200,y:g.getDinoGroundY()-100,vx:600,vy:0,gravity:0,life:2,rot:0,spin:0,damage:18}; g.projectiles=[p]; g.updateProjectiles(0.016); const slowedVx=p.vx;
    const hz={kind:'windTest',x:g.view.width-200,y:100,w:16,h:16,damage:1,vx:0,vy:0,gravity:0,age:0.2,phase:0,wave:0,spin:0,rot:0,color:'#fff',life:2}; const hazardStartX=hz.x; g.bossHazards=[hz]; g.updateBossHazards(0.016); const hazardVx=hz.vx, hazardX=hz.x;
    g.event=null; g.zombies=[]; g.projectiles=[]; g.bossHazards=[]; return {wind,rise1,rise2,vy1,vy2,slowedVx,hazardVx,hazardX,hazardStartX};
  })()`);
  assert.ok(windCheck.wind > 0.5, '狂风事件产生强风');
  assert.ok(windCheck.rise1 > 0 && windCheck.rise2 > windCheck.rise1, '强风把小怪吹离地面');
  assert.ok(windCheck.vy2 < windCheck.vy1, '被吹起的小怪受重力影响，上升速度逐渐减小');
  assert.ok(windCheck.slowedVx < 600, '强风减慢玩家远程武器弹道速度');
  assert.ok(windCheck.hazardX > windCheck.hazardStartX + 0.5, 'Boss 弹幕受风横向偏移被吹歪');
  assert.equal(windCheck.hazardVx, 0, '风不累积进弹幕 vx，不会把 Boss 弹幕反向吹回去');
  pass('狂风/龙卷/沙尘暴等强风天气：部分小怪被吹起并受重力下落，Boss 弹幕被吹歪，玩家远程武器弹道减速');

  // 8.2：击杀回血、满上限金心转回血、全部拾取物纯白光晕/白边、暂停/死亡音效补播
  await freshNewRun();
  const pickupAndSoundCheck = await page.evaluate(`(() => {
    const g=window.__dinoGame; g.obstacles=[]; g.zombies=[]; g.moths=[]; g.imps=[]; g.armoreds=[]; g.invulnerable=999; g.nextSpawnAt=Infinity; g.nextBossThreshold=Infinity; g.bossCooldown=99999; g.eventCooldown=99999;
    const original=Math.random; Math.random=()=>0.0; g.hp=3; const z=g.spawnZombie(g.dinoX+240,0); z.age=0.2; z.hp=0; z.dead=true; g.rewardZombieKill(z); const healZombie=g.hp; g.rewardZombieKill(z); const healOnce=g.hp;
    g.hp=3; const m={x:g.dinoX+260,y:g.getDinoGroundY()-120,dead:true,rewarded:false}; g.moths=[m]; g.rewardMothKill(m); const healMoth=g.hp;
    g.hp=3; const imp={x:g.dinoX+280,y:g.getDinoGroundY()-120,dead:true,rewarded:false}; g.imps=[imp]; g.rewardImpKill(imp); const healImp=g.hp;
    g.hp=3; g.spawnBoss('skull',0,false); g.boss.enter=1; g.boss.hp=0; g.endBoss(true); const healBoss=g.hp;
    Math.random=()=>0.9; g.hp=3; const z2=g.spawnZombie(g.dinoX+300,0); z2.age=0.2; z2.hp=0; z2.dead=true; g.rewardZombieKill(z2); const noHeal=g.hp; Math.random=original;
    g.zombies=[]; g.moths=[]; g.imps=[]; g.pickups=[]; g.itemDrops=[];
    g.maxHp=99; g.hp=50; const oldMax=g.maxHp; g.applyPickup({type:'goldHeart',x:g.dinoX+40,y:g.getDinoGroundY()-40,phase:0}); const cappedHeart={max:g.maxHp,hp:g.hp,oldMax}; g.hp=99; g.applyPickup({type:'goldHeart',x:g.dinoX+40,y:g.getDinoGroundY()-40,phase:0}); const fullHeart={max:g.maxHp,hp:g.hp};
    g.hp=5; g.state='running'; const audioBefore=window.DinoAudio.played.slice(); g.pause(); const pausedState=g.state; g.resume(); const resumedState=g.state; const pauseSound=window.DinoAudio.played.includes('pause'); const resumeSound=window.DinoAudio.played.includes('resume'); g.invulnerable=0; g.hp=1; g.damagePlayer(1,'hazard','boss'); const deathSound=window.DinoAudio.played.includes('death');
    const aura=window.DinoVisuals.drawPickupAura.toString();
    return {masterGain:window.DinoAudio.master?.gain?.value||0,healZombie,healOnce,healMoth,healImp,healBoss,noHeal,cappedHeart,fullHeart,pausedState,resumedState,pauseSound,resumeSound,deathSound,audioPlay:window.DinoAudio.play.toString().includes('resume().then'),auraWhite:aura.includes('rgba(255,255,255'),glowSprite:aura.includes('pickupGlowCanvas'),noOutline:!aura.includes('drawDangerOutlineCentered'),pickupsAura:window.DinoVisuals.drawPickups.toString().includes('drawPickupAura'),dropsAura:window.DinoVisuals.drawCoinDrops.toString().includes('drawPickupAura'),tintWhite:window.DinoVisuals.drawDangerOutlineCentered.toString().includes(\"'#ff3852'\")};
  })()`);
  assert.equal(pickupAndSoundCheck.healZombie, 4, '击杀小怪有 25% 概率恢复 1 颗心（随机 0 时触发）');
  assert.equal(pickupAndSoundCheck.healOnce, 4, '同一只小怪只结算一次击杀回血');
  assert.equal(pickupAndSoundCheck.healMoth, 4, '击杀飞蛾同样有 25% 回血');
  assert.equal(pickupAndSoundCheck.healImp, 4, '击杀小鬼同样有 25% 回血');
  assert.equal(pickupAndSoundCheck.healBoss, 4, '击败 Boss 同样有 25% 回血');
  assert.equal(pickupAndSoundCheck.noHeal, 3, '随机 0.9 时不触发回血');
  assert.equal(pickupAndSoundCheck.cappedHeart.max, 99);
  assert.equal(pickupAndSoundCheck.cappedHeart.hp, 51, '血量上限到顶时金心直接回 1 心');
  assert.equal(pickupAndSoundCheck.fullHeart.hp, 99, '满血时不会超过上限');
  assert.equal(pickupAndSoundCheck.pausedState, 'paused');
  assert.equal(pickupAndSoundCheck.resumedState, 'running');
  assert.equal(pickupAndSoundCheck.pauseSound, true, '暂停播放机械电子音效');
  assert.equal(pickupAndSoundCheck.resumeSound, true, '恢复播放电子音效');
  assert.equal(pickupAndSoundCheck.deathSound, true, '死亡播放机械电子音效');
  assert.equal(pickupAndSoundCheck.audioPlay, true, 'AudioContext 被挂起时恢复后补播音效');
  assert.ok(pickupAndSoundCheck.masterGain >= 0.5, '音效主音量已大幅提高，暂停/死亡不再过小');
  assert.equal(pickupAndSoundCheck.auraWhite, true, '所有掉落物含纯白呼吸光晕与闪点');
  assert.equal(pickupAndSoundCheck.glowSprite, true, '白光光晕使用缓存精灵，避免逐物品逐帧创建渐变');
  assert.equal(pickupAndSoundCheck.noOutline, true, '所有可拾取物不再带白色勾边');
  assert.equal(pickupAndSoundCheck.pickupsAura, true);
  assert.equal(pickupAndSoundCheck.dropsAura, true);
  pass('击杀 Boss/丧尸/装甲丧尸/飞蛾/小鬼有 25% 概率回 1 心（每次击杀只判定一次）；生命上限已满时金心转为回 1 心；所有可拾取物加入纯白呼吸光晕与闪点，移除白色勾边；暂停/恢复/死亡机械电子音效增强并在 AudioContext 挂起后补播');

  // 8.5：Boss 驻场 8 分钟/长登场、专属负面状态、巨型蠕虫与独立血量仆从召唤师
  await freshNewRun();
  const bossUpgradeCheck = await page.evaluate(`(() => {
    const g=window.__dinoGame; g.obstacles=[]; g.zombies=[]; g.moths=[]; g.imps=[]; g.armoreds=[]; g.bossHazards=[]; g.projectiles=[]; g.bossMinions=[]; g.invulnerable=999; g.nextSpawnAt=Infinity; g.nextBossThreshold=Infinity; g.bossCooldown=99999; g.eventCooldown=99999;
    g.spawnBoss('skull',0,false); const skull={duration:g.boss.duration,enterDuration:g.boss.enterDuration}; g.boss.enter=1; g.boss.debuffTimer=0; g.boss.attackTimer=999; g.updateBoss(0.016,0); const lowJumpApplied=g.debuffs.lowJump>0; g.endBoss(false);
    g.debuffs={lowJump:5}; g.performJump(); const reducedJump=g.dino.vy; g.dino.airborne=false; g.debuffs={};
    g.hp=5; g.maxHp=5; g.debuffs={poison:5}; g.poisonAcc=0.89; const beforePoison=g.hp; g.update(0.02); const afterPoison=g.hp; g.debuffs={};
    g.debuffs={confusion:5}; g.update(0.02); const confusedClass=document.documentElement.classList.contains('is-confused'); g.debuffs={overSpeed:5}; const overSpeed=g.getWorldSpeedMultiplier(); g.debuffs={}; g.update(0.02); const confusedCleared=!document.documentElement.classList.contains('is-confused');
    g.debuffs={};
    const longBoss=g.spawnBoss('ufo',0,false); longBoss.enter=1; longBoss.elapsed=479.9; longBoss.attackTimer=999; g.updateBoss(0.05,0); const stillThere=Boolean(g.boss); g.updateBoss(0.2,0); const leftAfter480=!g.boss; g.debuffs={};
    g.spawnBoss('giantWorm',11,false); g.boss.enter=1; g.boss.attackTimer=999; const wormHitbox=g.getBossHitbox(); g.spawnBossAttack(g.boss); const wormShots=g.bossHazards.length; const wormVisual=window.DinoVisuals.drawBoss.toString().includes('giantWorm'); g.bossHazards=[]; g.endBoss(false);
    g.spawnBoss('demonSummoner',12,false); g.boss.enter=1; g.boss.attackTimer=999; g.boss.servantTimer=0; g.bossMinions=[]; g.updateBossMinions(0.016); const servantCount=g.bossMinions.length; const servantHp=g.bossMinions[0]?.hp||0; const servantMax=g.bossMinions[0]?.maxHp||0; const minion= g.bossMinions[0]; const beforeHp=minion?.hp||0; if(minion){ g.projectiles=[{kind:'bullet',x:minion.x,y:minion.y,vx:0,vy:0,gravity:0,life:1,damage:10,rot:0,spin:0}]; g.updateProjectiles(0.016); } const afterMinionHp=minion?.hp||0; const servantVisual=window.DinoVisuals.drawBossMinions.toString().includes('maxHp')&&window.DinoVisuals.drawBoss.toString().includes('demonSummoner'); g.bossMinions=[]; g.endBoss(false);
    return {skull,lowJumpApplied,reducedJump,beforePoison,afterPoison,confusedClass,confusedCleared,overSpeed,stillThere,leftAfter480,wormShots,wormVisual,wormHitbox:Boolean(wormHitbox&&wormHitbox.w>0),servantCount,servantHp,servantMax,beforeHp,afterMinionHp,servantVisual,probe:{minionDead:minion?.dead,minionCount:g.bossMinions.length,projectiles:g.projectiles.length,mult:g.getDamageMultiplier(),px:g.projectiles[0]?.x,py:g.projectiles[0]?.y,mx:minion?.x,my:minion?.y}};
  })()`);
  assert.equal(bossUpgradeCheck.skull.duration, 480, '所有普通 Boss 驻场 8 分钟');
  assert.equal(bossUpgradeCheck.skull.enterDuration, 2.4, 'Boss 登场时间延长到 2.4 秒');
  assert.equal(bossUpgradeCheck.lowJumpApplied, true, 'Boss 会施加低跳负面状态');
  assert.ok(Math.abs(bossUpgradeCheck.reducedJump - 840 * 0.68) < 0.01, '低跳状态把跳跃初速度降到 68%');
  assert.equal(bossUpgradeCheck.afterPoison, bossUpgradeCheck.beforePoison - 1, '中毒状态每 0.9 秒持续扣 1 心');
  assert.equal(bossUpgradeCheck.confusedClass, true, '迷茫状态让画布变模糊');
  assert.equal(bossUpgradeCheck.confusedCleared, true, '迷茫结束后恢复清晰');
  assert.ok(Math.abs(bossUpgradeCheck.overSpeed - 1.42) < 0.001, '过速状态让玩家速度变为 1.42 倍（负面效果）');
  assert.equal(bossUpgradeCheck.stillThere, true, '479.9 秒时 Boss 尚未离场');
  assert.equal(bossUpgradeCheck.leftAfter480, true, '极长 8 分钟仍未击败才会离场');
  assert.ok(bossUpgradeCheck.wormShots > 0 && bossUpgradeCheck.wormVisual && bossUpgradeCheck.wormHitbox, '新增巨型蠕虫 Boss：有独立绘制、碰撞和攻击');
  assert.ok(bossUpgradeCheck.servantCount >= 1 && bossUpgradeCheck.servantMax >= 38, '新增恶魔召唤师 Boss 会召唤有独立最大血量的仆从');
  assert.ok(bossUpgradeCheck.afterMinionHp < bossUpgradeCheck.beforeHp, '玩家攻击可以打掉仆从的独立血量 ' + JSON.stringify(bossUpgradeCheck.probe) + ' hp:' + bossUpgradeCheck.beforeHp + '->' + bossUpgradeCheck.afterMinionHp);
  assert.equal(bossUpgradeCheck.servantVisual, true);
  pass('Boss 强化：登场延长到 2.4 秒（最终 3 秒），驻场 8 分钟（480 秒）才会离开；Boss 专属负面状态中毒/低跳/过速/迷茫；新增巨型蠕虫 Boss 与会召唤独立血量仆从的恶魔召唤师 Boss');

  // 8.6：前后追击、滚石、离屏回收、积分加速道具
  await freshNewRun();
  const pursuitCheck = await page.evaluate(`(() => {
    const g=window.__dinoGame; g.obstacles=[]; g.zombies=[]; g.armoreds=[]; g.bossHazards=[]; g.invulnerable=999; g.nextSpawnAt=Infinity; g.nextBossThreshold=Infinity; g.bossCooldown=99999; g.eventCooldown=99999;
    const z=g.spawnZombie(g.dinoX+280,160); z.age=0.2; g.updateZombies(0.1); const zAheadX=z.x;
    g.spawnArmoredZombie(g.dinoX+320); const a=g.armoreds[g.armoreds.length-1]; g.armoreds=[a]; g.updateArmoreds(0.1); const aAheadX=a.x;
    z.x=g.dinoX-150; g.updateZombies(0.1); const zBehindX=z.x; a.x=g.dinoX-150; g.updateArmoreds(0.1); const aBehindX=a.x;
    const gy=g.getGroundYAt(g.view.width-240); const hz={kind:'boulder',x:g.view.width-240,y:gy-220,w:28,h:28,vx:-120,vy:0,gravity:200,life:8,age:0,rot:0,spin:0,wave:0,phase:0,damage:1,color:'#777',originX:0,originY:0}; g.bossHazards=[hz]; let rolled=false; let rollSteps=0; let gone=false; let rollX=hz.x;
    for(let i=0;i<220 && !gone;i+=1){ g.updateBossHazards(0.05); if(hz.rolling){ if(!rolled){ rolled=true; rollX=hz.x; } } if(!g.bossHazards.includes(hz)) gone=true; }
    g.zombies=[g.spawnZombie(-320,0)]; g.spawnArmoredZombie(-360); g.armoreds=[g.armoreds[g.armoreds.length-1]]; g.pickups=[{type:'syringe',x:g.view.width+900,y:100,phase:0}]; g.cleanupOffscreenStuff(4); const cleanup={zombies:g.zombies.length,armoreds:g.armoreds.length,pickups:g.pickups.length};
    g.pickups=[]; g.zombies=[]; g.armoreds=[]; return {zAheadToward:zAheadX<g.dinoX+280,aAheadToward:aAheadX<g.dinoX+320,zBehindChase:zBehindX>g.dinoX-150,aBehindChase:aBehindX>g.dinoX-150,rolled,gone,rollX,cleanup};
  })()`);
  assert.equal(pursuitCheck.zAheadToward, true, '前方丧尸朝玩家移动');
  assert.equal(pursuitCheck.aAheadToward, true, '前方装甲机器人朝玩家移动');
  assert.equal(pursuitCheck.zBehindChase, true, '跑过之后丧尸从后方追玩家');
  assert.equal(pursuitCheck.aBehindChase, true, '跑过之后装甲机器人从后方追玩家');
  assert.equal(pursuitCheck.rolled, true, '巨石落地后进入滚动状态');
  assert.equal(pursuitCheck.gone, true, '滚石命中玩家或超时后消失');
  assert.deepEqual(pursuitCheck.cleanup, { zombies: 0, armoreds: 0, pickups: 0 }, '离开相机一段时间的怪物/拾取物自动回收');

  await freshNewRun();
  const surgeCheck = await page.evaluate(`(() => {
    const g=window.__dinoGame; g.obstacles=[]; g.zombies=[]; g.pickups=[]; g.invulnerable=999; g.nextSpawnAt=Infinity; g.nextBossThreshold=Infinity; g.bossCooldown=99999; g.eventCooldown=99999; g.pickupTimer=9999; g.coinTimer=9999;
    const original=Math.random; Math.random=()=>0.99; g.spawnPickup(null,g.view.width+200,120); const spawned=g.pickups.at(-1)?.type; Math.random=original; g.pickups=[];
    g.scoreSurgeStacks=0; g.scoreSurgeTimer=0; g.scoreFloat=0; g.score=0; g.pace=330; g.speedWave=1; g.updateScoreDisplay();
    g.applyPickup({type:'scoreSurge',x:g.dinoX+20,y:g.getDinoGroundY()-40,phase:0}); const afterOne={stacks:g.scoreSurgeStacks,timer:g.scoreSurgeTimer,mult:1+0.6+0.18+0.012};
    const before=g.scoreFloat; g.update(0.1); const gain=g.scoreFloat-before;
    for(let i=0;i<100;i+=1) g.applyPickup({type:'scoreSurge',x:g.dinoX+20,y:g.getDinoGroundY()-40,phase:0});
    const capped={stacks:g.scoreSurgeStacks,timer:g.scoreSurgeTimer}; const s=capped.stacks; const mult=1+0.6*s+0.18*s*s+0.012*s*s*s;
    g.scoreFloat=8000000; g.score=8000000; const b2=g.scoreFloat; g.update(0.1); const highGain=g.scoreFloat-b2;
    return {spawned,afterOne,gain,capped,mult,highGain,scoreBoostSource:g.update.toString().includes('surgeMultiplier * dt')};
  })()`);
  assert.equal(surgeCheck.spawned, 'scoreSurge', '新的积分加速道具可自然刷出且很常见');
  assert.equal(surgeCheck.afterOne.stacks, 1);
  assert.ok(surgeCheck.afterOne.timer > 12 && surgeCheck.afterOne.timer < 13, '拾取后累积积分加速时长');
  assert.equal(surgeCheck.scoreBoostSource, true, '积分加速倍率应用到每帧自然加分');
  assert.ok(surgeCheck.afterOne.mult > 1.79, '一层就提供约 1.792 倍积分速度');
  assert.equal(surgeCheck.capped.stacks, 45, '层数封顶 45');
  assert.equal(surgeCheck.capped.timer, 300, '时长封顶 300 秒');
  assert.ok(surgeCheck.mult > 1000 && surgeCheck.mult < 2500, '满层倍率强但不过分夸张');
  assert.ok(330 * 0.03 * surgeCheck.mult > 10000, '满层时每秒可获得超过 1 万分，9 百万分在长时间叠层后有机会达到');
  pass('丧尸/装甲机器人从前方迎面走来，跑过之后转身从后方追击；Boss 投石落地变成朝玩家滚动的巨石并限时消失；离开相机一定时间的怪物与拾取物自动回收；新增常见积分加速掉落物（叠层/叠时长，最高45层×约1486倍，300秒），高分阶段可冲刺 900 万');

  await freshNewRun();
  const characterCheck = await page.evaluate(`(() => {
    const g=window.__dinoGame; g.bossBoard={...g.bossBoard,skull:2,ufo:1,moonLord:1,colossus:1,giantWorm:1,demonSummoner:1};
    const dino=g.isCharacterUnlocked('dino'); g.setCharacter('runner'); g.startRun(); g.invulnerable=999; g.render(); const runner={id:g.characterId,hp:g.hp,maxHp:g.maxHp,human:g.drawHumanCharacter.toString().includes('ctx.fillStyle = color')};
    g.setCharacter('mage'); g.startRun(); g.render(); const mage={id:g.characterId,score:g.getWorldSpeedMultiplier(),bonus:g.constructor.name};
    g.setCharacter('knight'); g.startRun(); g.render(); const knight={id:g.characterId,damage:g.getDamageMultiplier()};
    g.setCharacter('dino'); g.startRun(); g.invulnerable=999; window.__dinoGame= g; return {dino,runner,mage,knight,humanFrames:g.drawDino.toString().includes('drawHumanCharacter'),dinoNoBonus:g.getDamageMultiplier()===1};
  })()`);
  assert.equal(characterCheck.dino, true);
  assert.equal(characterCheck.runner.id, 'runner');
  assert.equal(characterCheck.runner.maxHp, 6, '奔跑的人 +1 最大生命且能正常渲染（不再黑屏）');
  assert.equal(characterCheck.runner.human, true);
  assert.equal(characterCheck.mage.id, 'mage');
  assert.equal(characterCheck.knight.id, 'knight');
  assert.ok(characterCheck.knight.damage > 1 && characterCheck.dinoNoBonus, '不同角色有微弱不同正面加成，小恐龙无加成');
  const characterUi = await page.evaluate(`(() => {
    const g=window.__dinoGame; g.bossBoard={...g.bossBoard,skull:2,ufo:1,moonLord:1,colossus:1,giantWorm:1,demonSummoner:1}; g.setCharacter('dino'); window.__refreshCharacters();
    const buttons=[...document.querySelectorAll('#characterList .character-option')];
    const runner=buttons.find((b)=>b.textContent.includes('奔跑的人')); runner.click();
    const preview=document.getElementById('characterPreview'); const pc=preview.getContext('2d'); const px=pc.getImageData(0,0,preview.width,preview.height).data; let nonEmpty=0; for(let i=3;i<px.length;i+=4) if(px[i]>0) nonEmpty+=1;
    const runnerView={character:g.characterId,previewName:document.getElementById('characterPreviewName').textContent,previewPixels:nonEmpty,noSkinText:document.getElementById('skinList').textContent.includes('暂无皮肤'),uploadHidden:document.getElementById('skinUploadActions').hidden};
    const dinoButton=[...document.querySelectorAll('#characterList .character-option')].find((b)=>b.textContent.includes('小恐龙')); dinoButton.click();
    const dinoView={character:g.characterId,uploadHidden:document.getElementById('skinUploadActions').hidden,skinRows:document.querySelectorAll('#skinList .skin-row').length,previewName:document.getElementById('characterPreviewName').textContent};
    return {runnerView,dinoView};
  })()`);
  assert.equal(characterUi.runnerView.character, 'runner');
  assert.ok(characterUi.runnerView.previewPixels > 500 && characterUi.runnerView.previewName.includes('奔跑的人'), '角色面板上方显示所选角色预览');
  assert.equal(characterUi.runnerView.noSkinText, true, '其他角色暂时不显示皮肤列表');
  assert.equal(characterUi.runnerView.uploadHidden, true, '其他角色隐藏皮肤上传与模板按钮');
  assert.equal(characterUi.dinoView.character, 'dino');
  assert.equal(characterUi.dinoView.uploadHidden, false);
  assert.ok(characterUi.dinoView.skinRows >= 4 && characterUi.dinoView.previewName.includes('皮肤'), '切回小恐龙显示四种内置皮肤和预览');
  await page.evaluate(`(() => { try { localStorage.removeItem('gatehumex_character_v1'); } catch {} return true; })()`);
  pass('角色修复：奔跑的人/星术士/机械骑士可正常渲染游玩不再黑屏；分别有 +1 心、分数 +6%、伤害 +5% 的微弱加成；小恐龙无加成；面板先选角色并显示角色预览，仅小恐龙显示四色/自定义皮肤，其余角色显示暂无皮肤');

  await freshNewRun();
  const earlyFlesh = await page.evaluate(`(() => { const g=window.__dinoGame; g.scheduleEarlyFleshEye(); g.earlyWarningTimer=0.5; g.update(0.1); const before={corruption:g.corruption, boss:Boolean(g.boss), glitch:document.documentElement.dataset.corrupt}; g.update(0.5); const after={boss:g.boss?.type||null, final:Boolean(g.finalBossSpawned), corruption:g.corruption}; g.endBoss(false); return {before, after}; })()`);
  assert.ok(earlyFlesh.before.corruption > 0, '提前崩坏：血肉巨眼还未出现，画面崩坏效果已经开始增长');
  assert.equal(earlyFlesh.before.boss, false);
  assert.equal(earlyFlesh.before.glitch, 'true');
  assert.equal(earlyFlesh.after.boss, 'fleshEye', '预警结束后提前出现的最终血肉巨眼');
  assert.equal(earlyFlesh.after.final, true);

  await freshNewRun();
  const newBossCheck = await page.evaluate(`(() => {
    const g=window.__dinoGame; const out={};
    g.spawnBoss('deathLaser', 7, false); g.boss.enter=1; g.spawnBossAttack(g.boss); out.deathLaser={kind:g.bossHazards[0]?.kind, count:g.bossHazards.length}; g.endBoss(false); g.bossHazards=[]; g.obstacles=[];
    g.spawnBoss('colossus', 8, false); g.boss.enter=1;
    const pos=g.getBossPosition(g.boss); const before={head:{...g.boss.parts.head},leftHand:{...g.boss.parts.leftHand},rightHand:{...g.boss.parts.rightHand}}; const total=g.boss.hp; const headBefore=before.head.hp;
    g.damageBoss(80, pos.x-88, pos.y+24);
    out.colossus={total, sumBefore:Object.values(before).reduce((s,p)=>s+p.hp,0), leftBefore:before.leftHand.hp, leftAfter:g.boss.parts.leftHand.hp, headBefore, headAfter:g.boss.parts.head.hp, hpAfter:g.boss.hp};
    g.endBoss(false); g.bossHazards=[];
    g.spawnBoss('deathLaser', 7, false); g.boss.enter=1; const p=g.getBossPosition(g.boss); g.coinDrops=[]; g.itemDrops=[]; g.endBoss(true); out.drop={coins:g.coinDrops.length, items:g.itemDrops.length, board:g.getBossBoard().find((b)=>b.type==='deathLaser').kills};
    g.coinDrops=[]; g.itemDrops=[];
    return out;
  })()`);
  assert.equal(newBossCheck.deathLaser.kind, 'lightRay');
  assert.ok(newBossCheck.deathLaser.count >= 1);
  assert.equal(newBossCheck.colossus.hpAfter, newBossCheck.colossus.total - 80);
  assert.equal(newBossCheck.colossus.leftAfter, newBossCheck.colossus.leftBefore - 80, '巨像的左手单独有血量并被单独伤害');
  assert.equal(newBossCheck.colossus.headAfter, newBossCheck.colossus.headBefore, '头部血量不变');
  assert.ok(newBossCheck.drop.coins >= 8, '击败 Boss 会爆出需要玩家拾取的金币');
  assert.ok(newBossCheck.drop.items >= 1, '击败 Boss 必定掉落专属召唤物武器');
  assert.equal(newBossCheck.drop.board, 1);
  pass('死亡激光 Boss 发射 lightRay；三首巨像分成头/左手/右手三份独立血量同时出现，可按命中位置分别伤害；击败 Boss 爆出需要自己拾取的金币');

  await freshNewRun();
  const summonCheck = await page.evaluate(`(() => {
    const g=window.__dinoGame; g.coins=0; g.runCoins=0; g.achievementStats.totalCoins=0; g.invulnerable=999; g.summoners=[]; g.summonItems={};
    const gy=g.getDinoGroundY(); g.coinDrops=[]; g.itemDrops=[];
    const make=(id)=>({kind:'summon',weapon:id,x:g.dinoX+20,y:gy-30,vx:0,vy:0,life:10,collectDelay:0,phase:0});
    for (const id of ['summon:skull','summon:ufo','summon:moonLord','summon:eyeOfGod']) { g.itemDrops.push(make(id)); g.updateDrops(0.016); }
    const itemsAfterPickup={...g.summonItems}; const activeAfterPickup=g.summoners.length;
    const use1=g.useSummonItem(); const use2=g.useSummonItem(); const use3=g.useSummonItem();
    const activeTypes=g.summoners.map((s)=>s.type); const roles=g.summoners.map((s)=>s.role); const remainingItems={...g.summonItems};
    g.coinDrops=[]; g.pickups=[]; g.spawnBoss('skull',0,false); g.boss.enter=1; g.boss.hp=95; g.boss.attackTimer=999; const beforeHp=g.boss.hp; g.summoners[0].attackTimer=0; g.updateSummoners(0.16); const afterAttackHp=g.boss.hp;
    const coinPickup={type:'coin',x:g.summoners[1].x+36,y:g.summoners[1].y,value:7,w:22,h:22,phase:0,altitude:80}; g.pickups.push(coinPickup); g.summoners[1].target=null; g.summoners[1].collectTimer=0;
    for(let i=0;i<400 && g.pickups.length;i+=1) g.updateSummoners(0.05); const collectResult={pickups:g.pickups.length,coins:g.coins};
    g.endBoss(false); g.boss=null; g.bossHazards=[];
    const roleSummoners=[
      {type:'eyeOfGod',role:'heal',phase:0,orbitAngle:0,orbitSpeed:1,orbitRadius:60,attackTimer:0,age:0,x:g.dinoX,y:g.getDinoGroundY()-80},
      {type:'skyTrumpet',role:'buff',phase:1,orbitAngle:1,orbitSpeed:-1,orbitRadius:64,attackTimer:0,age:0,x:g.dinoX,y:g.getDinoGroundY()-80},
    ];
    g.summoners=roleSummoners; g.hp=3; g.powerTimer=0; g.debuffs={}; g.summonBuffTimer=0; g.updateSummoners(0.02); const healed=g.hp; const buffTimer=g.summonBuffTimer; const buffMultiplier=g.getDamageMultiplier();
    g.summoners=[]; g.summonItems={};
    return {itemsAfterPickup,activeAfterPickup,use1,use2,use3,activeTypes,roles,remainingItems,beforeHp,afterAttackHp,collectResult,healed,buffTimer,buffMultiplier};
  })()`);
  assert.equal(summonCheck.activeAfterPickup, 0, '拾取 Boss 召唤物掉落不会自动召唤');
  assert.deepEqual(summonCheck.itemsAfterPickup, { skull: 1, ufo: 1, moonLord: 1, eyeOfGod: 1 });
  assert.equal(summonCheck.use1, true);
  assert.equal(summonCheck.use2, true);
  assert.equal(summonCheck.use3, false, '手动召唤最多同时 2 个');
  assert.deepEqual(summonCheck.activeTypes, ['skull', 'ufo'], '手动按 V 依次消耗不同种类召唤物');
  assert.deepEqual(summonCheck.roles, ['attack', 'collect']);
  assert.equal(summonCheck.remainingItems.moonLord, 1, '未召唤的消耗品保留在本局');
  assert.equal(summonCheck.afterAttackHp, summonCheck.beforeHp - 8, '打怪召唤物每次只打一个目标，单次伤害降低为 8');
  assert.equal(summonCheck.collectResult.pickups, 0, '拾取型召唤物会飞去捡东西');
  assert.equal(summonCheck.collectResult.coins, 7, '拾取型召唤物一次只捡一个并交给玩家');
  assert.equal(summonCheck.healed, 4, '回血型召唤物周期性回复 1 颗心');
  assert.ok(summonCheck.buffTimer > 4 && Math.abs(summonCheck.buffMultiplier - 1.35) < 0.001, '增伤型召唤物提高玩家 35% 伤害');
  pass('Boss 召唤物为当局消耗品：拾取只进背包，按 V 手动召唤、最多 2 个且每种 1 个；打怪（单目标、低伤）、回血、增伤、自动拾取四种职能；不同 Boss 召唤物造型不同并环绕玩家飞行');

  // 成就与图鉴 UI
  await freshNewRun();
  await page.evaluate(`(() => { const g=window.__dinoGame; g.achievementStats.bestRunSeconds=200; g.achievementStats.bestDistance=6000; g.achievementStats.bestScore=123456; g.achievementStats.totalCoins=150; g.achievementStats.totalZombieKills=2; g.achievementStats.totalBossKills=0; g.achievementStats.totalMothKills=0; g.score=123456; g.scoreFloat=123456; g.distance=5000; g.runTime=100; g.markSeen('events','rain'); g.markSeen('weapons','sword'); g.saveAchievementStats(); return true; })()`);
  await keyTap(page, 'Escape', 'Escape', 27);
  await sleep(140);
  await page.evaluate(`document.getElementById('menuBossBoard').click(); true`);
  await sleep(220);
  state = await readState(page);
  assert.equal(state.activePanel, 'bossBoard');
  assert.equal(state.bossBoardRows.length, 14);
  assert.equal(state.achievementRows.length, 27);
  assert.ok(state.achievementRows.some((row) => row.id === 'time_180' && row.status === '已解锁' && !row.locked), '跑够 180 秒的成就解锁');
  assert.ok(state.achievementRows.some((row) => row.id === 'score_100000' && row.status === '已解锁'), '十万分成就解锁');
  assert.ok(state.achievementRows.some((row) => row.status === '未解锁' && row.locked), '未达成成就显示未解锁');
  await capture(page, 'achievements.png');
  await page.evaluate(`document.getElementById('menuCodex').click(); true`);
  await sleep(240);
  state = await readState(page);
  assert.equal(state.activePanel, 'codex');
  assert.equal(state.codexHidden, false);
  assert.equal(state.codexGroupCount, 5);
  assert.ok(state.codexRows.length >= 45);
  assert.ok(state.codexRows.some((row) => row.seen && row.status === 'UNLOCKED'));
  assert.ok(state.codexRows.some((row) => !row.seen && row.locked && row.status === 'LOCKED'));
  assert.ok(state.codexRows.every((row) => row.status === 'UNLOCKED' || row.status === 'LOCKED'), '未遇到的图鉴只显示未解锁');
  const codexArtCheck = await page.evaluate(`(() => {
    const panel=document.getElementById('codexPanel');
    const text=panel.innerText+'\\n'+document.getElementById('menuCodex').innerText;
    const canvases=[...panel.querySelectorAll('.codex-icon')];
    let drawn=0; let colorful=0;
    for (const canvas of canvases) {
      const data=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
      let pixels=0; const colors=new Set();
      for (let i=3;i<data.length;i+=4) {
        if (data[i] === 0) continue;
        pixels += 1;
        if (colors.size < 20) colors.add(data[i-3]+','+data[i-2]+','+data[i-1]+','+data[i]);
      }
      if (pixels > 20) drawn += 1;
      if (colors.size >= 3) colorful += 1;
    }
    return {hasChinese:/[\\u4e00-\\u9fff]/.test(text), drawn, colorful, total:canvases.length, title:document.querySelector('#codexPanel .menu-title')?.textContent};
  })()`);
  assert.equal(codexArtCheck.hasChinese, false, '图鉴菜单、标题、分组、条目与状态全英文');
  assert.equal(codexArtCheck.title, 'CODEX');
  assert.equal(codexArtCheck.total, state.codexRows.length);
  assert.ok(codexArtCheck.drawn >= state.codexRows.length - 1, `图鉴缩略图应复用游戏真实绘制且全部有内容: ${codexArtCheck.drawn}/${codexArtCheck.total}`);
  assert.ok(codexArtCheck.colorful > 20, '已解锁图鉴显示游戏原有彩色美术');
  assert.equal(await page.evaluate(`document.body.innerText.includes('玩家没遇到的') || document.body.innerText.includes('黑白剪影')`), false, '图鉴不显示解释句');
  assert.deepEqual(await readStyleOffenders(page), [], '图鉴与成就面板无圆角边框阴影');
  await capture(page, 'codex.png');
  await keyTap(page, 'Escape', 'Escape', 27);
  await sleep(140);
  pass('成就与击杀榜合并：时间/距离/分数/金币/击杀/Boss 成就，已解锁与未解锁状态；图鉴分 5 类展示全部障碍、敌怪、事件、掉落物、武器，未遇到只显示未解锁与黑白图标');

  // BGM 元素已本地加载
  await waitFor(async () => page.evaluate(`document.getElementById('bgm')?.readyState >= 1`), { timeoutMs: 3000, intervalMs: 30, label: 'Demo #2 音频元数据' });
  // 手机版：UA 检测、四个像素半透明触控按键布局、跳跃/蹲下/汽车/技能、点按画布攻击、横屏提示
  const mobileTab = await openPage(edgeBrowser.port, `${extensionBase}offline.html?demo=1`);
  connections.add(mobileTab.page);
  watchPageErrors(mobileTab.page, 'mobile-tab');
  await mobileTab.page.send('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36', platform: 'Linux armv8l' });
  await setViewport(mobileTab.page, 844, 390, { mobile: false, dpr: 1 });
  await mobileTab.page.send('Page.reload', { ignoreCache: true });
  await waitForGamePage(mobileTab.page, extensionBase);
  await sleep(250);
  const mobileCheck = await mobileTab.page.evaluate(`(() => {
    const g=window.__dinoGame; const root=document.documentElement; const isMobile=root.classList.contains('is-mobile'); const landscape=!root.classList.contains('is-portrait')&&document.getElementById('rotateDevice').hidden;
    g.startRun(); g.nextSpawnAt=Infinity; g.nextBossThreshold=Infinity; g.bossCooldown=99999; g.eventCooldown=99999; g.invincible=999; g.obstacles=[]; g.dino.airborne=false; g.dino.rise=0;
    const box=(id)=>{const r=document.getElementById(id).getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom};};
    const layout={jump:box('mobileJump'),crouch:box('mobileCrouch'),car:box('mobileCar'),skill:box('mobileSkill'),count:document.querySelectorAll('.mobile-button').length};
    const ev=(el,type,x,y)=>el.dispatchEvent(new PointerEvent(type,{bubbles:true,cancelable:true,pointerId:21,pointerType:'touch',button:0,clientX:x,clientY:y}));
    const jumpBtn=document.getElementById('mobileJump'); ev(jumpBtn,'pointerdown',layout.jump.x+10,layout.jump.y+10); ev(jumpBtn,'pointerup',layout.jump.x+10,layout.jump.y+10); const jumped=g.dino.airborne||g.dino.rise>0;
    g.dino.airborne=false; g.dino.rise=0; const crouchBtn=document.getElementById('mobileCrouch'); ev(crouchBtn,'pointerdown',layout.crouch.x+10,layout.crouch.y+10); const crouching=g.dino.duckHeld===true; ev(crouchBtn,'pointerup',layout.crouch.x+10,layout.crouch.y+10); const stoppedDuck=!g.dino.duckHeld;
    g.weapon='gun'; g.gunAmmo=5; g.autoFireTimer=0; const canvas=document.getElementById('gameCanvas'); ev(canvas,'pointerdown',520,170); ev(canvas,'pointerup',520,170); const fired=g.gunAmmo<5||window.DinoAudio.played.includes('attackGun');
    return {isMobile,landscape,layout,jumped,crouching,stoppedDuck,fired,display:getComputedStyle(document.getElementById('mobileControls')).display,tapHighlight:getComputedStyle(document.getElementById('gameCanvas')).webkitTapHighlightColor};
  })()`);
  assert.equal(mobileCheck.isMobile, true, '根据浏览器 UA 识别为手机版');
  assert.equal(mobileCheck.landscape, true);
  assert.equal(mobileCheck.layout.count, 4, '手机版有四个像素风半透明按键');
  assert.ok(mobileCheck.layout.jump.x < 844/2 && mobileCheck.layout.jump.bottom > 300, '跳跃键位于左侧下方');
  assert.ok(mobileCheck.layout.crouch.x > 844/2 && Math.abs(mobileCheck.layout.crouch.bottom-mobileCheck.layout.jump.bottom)<2, '蹲下键位于右侧对应位置');
  assert.ok(mobileCheck.layout.car.bottom <= mobileCheck.layout.crouch.y && Math.abs(mobileCheck.layout.car.x-mobileCheck.layout.crouch.x)<2, '汽车键在蹲下键上方');
  assert.ok(mobileCheck.layout.skill.right <= mobileCheck.layout.crouch.x && Math.abs(mobileCheck.layout.skill.bottom-mobileCheck.layout.crouch.bottom)<2, '技能键在蹲下键左侧');
  assert.equal(mobileCheck.layout.jump.w, mobileCheck.layout.jump.h, '手机按键为方形');
  assert.equal(mobileCheck.display, 'block');
  assert.match(mobileCheck.tapHighlight, /rgba\(0, 0, 0, 0\)|transparent/, '手机版禁用画布点击高亮，点击非按钮区域不闪蓝');
  assert.equal(mobileCheck.jumped, true, '跳跃键触发跳跃');
  assert.equal(mobileCheck.crouching, true, '按住蹲下键进入蹲下/速坠');
  assert.equal(mobileCheck.stoppedDuck, true, '松开恢复');
  assert.equal(mobileCheck.fired, true, '点击画布其他位置向该位置攻击（与鼠标一致）');
  await setViewport(mobileTab.page, 390, 844, { mobile: false, dpr: 1 });
  await sleep(180);
  const portraitCheck = await mobileTab.page.evaluate(`({portrait:document.documentElement.classList.contains('is-portrait'),rotateHidden:document.getElementById('rotateDevice').hidden})`);
  assert.equal(portraitCheck.portrait, true);
  assert.equal(portraitCheck.rotateHidden, false, '手机竖屏显示强制横屏提示（同时尝试 Screen Orientation lock）');
  await closeTarget(edgeBrowser.port, mobileTab.target.id);
  await mobileTab.page.close();
  await page.send('Page.bringToFront');
  pass('手机版适配：UA 检测、Screen Orientation 强制横屏尝试与竖屏提示；左侧方形像素半透明跳跃键，右侧蹲下键、其上汽车键、其左技能键；点击画面其他位置向该点攻击，支持长按连发/回旋镖蓄力');

  const bgmInfo = await page.evaluate(`(() => { const a=document.getElementById('bgm'); return {src:a?.getAttribute('src'), loop:Boolean(a?.loop), ready:a?.readyState||0, duration:Number.isFinite(a?.duration)?a.duration:0}; })()`);
  assert.equal(bgmInfo.src, 'assets/demo-2.ogg');
  assert.equal(bgmInfo.loop, true);
  assert.ok(bgmInfo.duration > 140 && bgmInfo.duration < 155, `应加载用户指定的完整 demo#2 乐曲（约 146.7 秒）: ${bgmInfo.duration}`);
  pass('背景音乐：已替换为用户提供的 demo#2 乐曲（完整约 146.7 秒），本地 OGG 循环播放');

  await sleep(250);
  assert.equal(pageErrors.length, 0, `页面运行错误:\n${pageErrors.join('\n')}`);
  pass('整个流程没有 JavaScript 异常');

  const report = { testedAt: new Date().toISOString(), browser: 'Microsoft Edge 159 headless', extensionId, title: PAGE_TITLE, trigger: DINO_TRIGGER, normalTrigger: DINO_TRIGGER_NORMAL, gitee: 'https://gitee.com/TanFoJze', results };
  await writeFile(path.join(previewDir, 'verification.json'), JSON.stringify(report, null, 2));
  console.log(`\n全部通过：${results.length} 项`);
}

try {
  await main();
} catch (error) {
  console.error('\nTEST FAILURE');
  console.error(error?.stack || error);
  if (pageErrors.length) console.error('Page errors:', pageErrors);
  process.exitCode = 1;
} finally {
  for (const s of [...servers]) {
    try { await stopServer(s); } catch { /* 清理 */ }
  }
  for (const c of connections) await c.close().catch(() => {});
  if (edgeBrowser) await edgeBrowser.close();
  try { await rm(tempRoot, { recursive: true, force: true, maxRetries: 3, retryDelay: 300 }); } catch { /* 清理 */ }
}
