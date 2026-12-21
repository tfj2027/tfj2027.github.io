(() => {
  'use strict';

  const SKIN_COOKIE = 'gatehumex_skin';
  const GITEE_URL = 'https://gitee.com/TanFoJze';
  const BUILTIN_SKINS = [
    { id: 'classic', name: '原色', color: '#f4f2ec' },
    { id: 'mint', name: '薄荷', color: '#8fe2b4' },
    { id: 'ember', name: '珊瑚', color: '#ff9b6f' },
    { id: 'ocean', name: '海盐', color: '#7cc9ff' },
  ];
  const BUILTIN_IDS = new Set(BUILTIN_SKINS.map((skin) => skin.id));
  const root = document.documentElement;
  const byId = (id) => document.getElementById(id);
  const params = new URLSearchParams(window.location.search);

  const ERROR_FALLBACK = '网页没有加载成功';
  const ERROR_RULES = [
    [/ERR_INTERNET_DISCONNECTED/, '网络连接已断开'],
    [/ERR_NAME_NOT_RESOLVED|ERR_NAME_RESOLUTION_FAILED/, '找不到这个网址'],
    [/ERR_CONNECTION_REFUSED/, '对方拒绝了连接'],
    [/ERR_CONNECTION_TIMED_OUT|ERR_TIMED_OUT/, '连接超时'],
    [/ERR_CONNECTION_RESET|ERR_CONNECTION_CLOSED|ERR_EMPTY_RESPONSE/, '连接中途断开'],
    [/ERR_PROXY|ERR_TUNNEL/, '代理连接失败'],
    [/ERR_CERT|ERR_SSL|ERR_BAD_SSL|ERR_SSL_PROTOCOL_ERROR/, '安全握手协议失败'],
    [/ERR_ADDRESS_UNREACHABLE|ERR_ADDRESS_INVALID|ERR_NETWORK_ACCESS_DENIED|ERR_NETWORK_CHANGED/, '网络暂时不可用'],
    [/ERR_TOO_MANY_REDIRECTS|ERR_INVALID_REDIRECT|ERR_REDIRECT/, '页面跳转异常'],
    [/ERR_BLOCKED|ERR_UNSAFE/, '页面被拦截'],
    [/ERR_FILE|ERR_FILE_NOT_FOUND/, '文件没有找到'],
    [/ERR_HTTP2|ERR_QUIC|ERR_HTTP2_PROTOCOL_ERROR/, 'HTTP/2 / QUIC 协议握手失败'],
    [/ERR_FAILED|ERR_INCOMPLETE_CHUNKED_ENCODING|ERR_CONTENT_LENGTH_MISMATCH/, '页面没有加载成功'],
  ];

  const elements = {
    pageCurtain: byId('pageCurtain'),
    topActions: byId('topActions'),
    skinToggle: byId('skinToggle'),
    historyToggle: byId('historyToggle'),
    menuToggle: byId('menuToggle'),
    menuPanel: byId('menuPanel'),
    menuResume: byId('menuResume'),
    menuSkins: byId('menuSkins'),
    menuRecords: byId('menuRecords'),
    menuBossBoard: byId('menuBossBoard'),
    menuShop: byId('menuShop'),
    menuCodex: byId('menuCodex'),
    resetProgressBtn: byId('resetProgressBtn'),
    shopPanel: byId('shopPanel'),
    shopList: byId('shopList'),
    shopCoins: byId('shopCoins'),
    shopEquipped: byId('shopEquipped'),
    shopUnequip: byId('shopUnequip'),
    skinPanel: byId('skinPanel'),
    skinList: byId('skinList'),
    uploadSkinButton: byId('uploadSkinButton'),
    exportTemplateButton: byId('exportTemplateButton'),
    skinFileInput: byId('skinFileInput'),
    skinStatus: byId('skinStatus'),
    characterList: byId('characterList'),
    characterPreview: byId('characterPreview'),
    characterPreviewName: byId('characterPreviewName'),
    skinSectionLabel: byId('skinSectionLabel'),
    skinUploadActions: byId('skinUploadActions'),
    musicToggle: byId('musicToggle'),
    musicPanel: byId('musicPanel'),
    musicSelect: byId('musicSelect'),
    musicFileInput: byId('musicFileInput'),
    musicVolume: byId('musicVolume'),
    deathVolume: byId('deathVolume'),
    pauseVolume: byId('pauseVolume'),
    musicVolumeLabel: byId('musicVolumeLabel'),
    deathVolumeLabel: byId('deathVolumeLabel'),
    pauseVolumeLabel: byId('pauseVolumeLabel'),
    musicStatus: byId('musicStatus'),
    historyPanel: byId('historyPanel'),
    bestScore: byId('bestScore'),
    bestTime: byId('bestTime'),
    historyList: byId('historyList'),
    historyEmpty: byId('historyEmpty'),
    bossBoardPanel: byId('bossBoardPanel'),
    bossBoardList: byId('bossBoardList'),
    achievementList: byId('achievementList'),
    codexPanel: byId('codexPanel'),
    codexList: byId('codexList'),
    meta: byId('errorMeta'),
    leaveHint: byId('leaveHint'),
    gamePanel: byId('gamePanel'),
    bgm: byId('bgm'),
    gameViewport: byId('gameViewport'),
    gameCanvas: byId('gameCanvas'),
    hiScore: byId('hiScore'),
    score: byId('score'),
    hearts: byId('hearts'),
    manaStars: byId('manaStars'),
    inventory: byId('inventory'),
    buffDock: byId('buffDock'),
    overlay: byId('gameOverlay'),
    overlayTitle: byId('overlayTitle'),
    overlayDesc: byId('overlayDesc'),
    overlayControls: byId('overlayControls'),
    overlayStats: byId('overlayStats'),
    overlayScore: byId('overlayScore'),
    overlayHi: byId('overlayHi'),
    announcer: byId('gameAnnouncer'),
  };

  const extensionAvailable =
    typeof chrome !== 'undefined' && Boolean(chrome.runtime && chrome.runtime.id);

  let targetUrl = null;
  let errorCode = 'net::ERR_FAILED';
  let idleErrorTitle = '网络连接异常 · ERR_FAILED';
  let demoMode = true;
  let playMode = 'normal';
  let invincibleMode = false;
  let leaving = false;
  let leaveTimer = 0;
  let returnTimer = 0;
  let touchStart = null;
  let activePanel = null;
  let suppressGestureUntil = 0;
  let customSkins = [];
  let skinBusy = false;

  function parseWebUrl(raw) {
    if (typeof raw !== 'string' || !raw) return null;
    try {
      const url = new URL(raw);
      if (url.protocol === 'http:' || url.protocol === 'https:') return url;
    } catch {
      return null;
    }
    return null;
  }

  function normalizeError(raw) {
    if (typeof raw !== 'string' || !raw.trim()) return 'net::ERR_FAILED';
    const trimmed = raw.trim();
    return trimmed.startsWith('net::') ? trimmed : `net::${trimmed}`;
  }

  function describeError(raw) {
    const normalized = normalizeError(raw);
    const rule = ERROR_RULES.find(([pattern]) => pattern.test(normalized));
    return {
      raw: normalized,
      displayCode: normalized.replace(/^net::/, ''),
      label: rule ? rule[1] : ERROR_FALLBACK,
    };
  }

  function focusGameSurface() {
    try {
      elements.gameCanvas.focus({ preventScroll: true });
    } catch {
      // 不支持 focus(options) 时保持当前焦点即可。
    }
  }

  function pulseButton(button) {
    if (button._pulseTimer) window.clearTimeout(button._pulseTimer);
    button.classList.remove('is-pulsing');
    void button.offsetWidth;
    button.classList.add('is-pulsing');
    button._pulseTimer = window.setTimeout(() => {
      button.classList.remove('is-pulsing');
      button._pulseTimer = 0;
    }, 430);
  }

  function persistPreference(name, value) {
    try {
      document.cookie = `${name}=${value}; Path=/; Max-Age=31536000; SameSite=Lax`;
    } catch {
      // cookie 不可用时仍保留下面的本地存储。
    }
    try {
      window.localStorage.setItem(name, value);
    } catch {
      // 存储被禁用时，本次会话仍然生效。
    }
  }

  // ── 皮肤：内置四档 + 上传的 .dinosaur ───────────────────────────────────

  function currentSkin() {
    const skin = root.dataset.skin || 'classic';
    return BUILTIN_IDS.has(skin) || /^custom-[a-z0-9-]+$/i.test(skin) ? skin : 'classic';
  }

  function currentCharacter() {
    try { return window.localStorage.getItem('gatehumex_character_v1') || 'dino'; } catch { return 'dino'; }
  }
  function readSkinMap() {
    try { const map = JSON.parse(window.localStorage.getItem('gatehumex_skin_by_character_v1') || '{}'); return map && typeof map === 'object' ? map : {}; } catch { return {}; }
  }
  function skinMatchesCharacter(id, character = currentCharacter()) {
    // 其他角色暂时没有皮肤，只使用原版默认外观；小恐龙拥有四种内置颜色与自定义皮肤。
    if (character !== 'dino') return id === 'classic';
    return BUILTIN_IDS.has(id) || customSkins.some((skin) => skin.id === id && (skin.characterId || 'dino') === 'dino');
  }
  function applyStoredSkinForCharacter() {
    const map = readSkinMap();
    const character = currentCharacter();
    const wanted = character === 'dino' ? (map.dino || 'classic') : 'classic';
    root.dataset.skin = skinMatchesCharacter(wanted, character) ? wanted : 'classic';
    updateSkinUi();
    if (window.__dinoGame) {
      window.__dinoGame.triggerSkinPulse();
      if (window.__dinoGame.characterId !== character && window.__dinoGame.isCharacterUnlocked(character)) window.__dinoGame.setCharacter(character);
    }
    renderCharacterPreview();
  }

  function renderCharacterPreview() {
    const canvas = elements.characterPreview;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingEnabled = false;
    const character = currentCharacter();
    const meta = {
      dino: ['小恐龙', '原版 · 无加成'],
      runner: ['奔跑的人', '+1 颗最大生命'],
      mage: ['星术士', '得分速度 +6%'],
      knight: ['机械骑士', '攻击伤害 +5%'],
    }[character] || ['小恐龙', '原版 · 无加成'];
    // 图鉴式深色预览底板：角色/皮肤当前真实外观都画在这里。
    ctx.fillStyle = '#0b1118';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#1b2836';
    ctx.fillRect(0, canvas.height - 26, canvas.width, 26);
    ctx.fillStyle = '#29384a';
    for (let x = 8; x < canvas.width; x += 24) ctx.fillRect(x, canvas.height - 22, 10, 2);
    if (character === 'dino' && window.__dinoGame) {
      const game = window.__dinoGame;
      game.syncActiveSkin();
      if (game.customSkin && game.customSkin.normal && game.customSkin.normal[0]) {
        const frame = game.customSkin.normal[0];
        ctx.drawImage(frame.bitmap, 20, 12, 156, 140);
      } else {
        const sprite = game.sprites.dinoRunA;
        ctx.drawImage(sprite, 18, 14, 160, 142);
      }
      elements.characterPreviewName.textContent = `${meta[0]} · ${meta[1]} · 皮肤：${skinName(root.dataset.skin || 'classic')}`;
    } else {
      const palette = {
        runner: ['#ff8a5c', '#31465e', '#2d2a35'],
        mage: ['#a77bff', '#3b2263', '#d9b8ff'],
        knight: ['#8fa9c4', '#394a5e', '#c8d6e0'],
      }[character] || ['#ff8a5c', '#31465e', '#2d2a35'];
      const rect = (rx, ry, rw, rh, color) => { ctx.fillStyle = color; ctx.fillRect(rx, ry, rw, rh); };
      rect(76, 24, 44, 24, palette[2]);
      rect(83, 36, 42, 32, '#f2c8a0');
      rect(105, 47, 5, 5, '#1b2028');
      rect(69, 68, 66, 52, palette[0]);
      rect(78, 77, 48, 7, '#f4f2ec');
      rect(132, 78, 19, 36, palette[1]);
      rect(79, 120, 21, 36, palette[1]);
      rect(106, 120, 21, 34, palette[1]);
      rect(74, 150, 31, 6, '#111820');
      rect(101, 150, 31, 6, '#111820');
      elements.characterPreviewName.textContent = `${meta[0]} · ${meta[1]} · 暂无皮肤`;
    }
  }

  function skinName(id) {
    const builtin = BUILTIN_SKINS.find((skin) => skin.id === id);
    if (builtin) return builtin.name;
    const custom = customSkins.find((skin) => skin.id === id);
    return custom ? custom.name : '原色';
  }

  function skinExists(id) {
    return BUILTIN_IDS.has(id) || customSkins.some((skin) => skin.id === id);
  }

  function updateSkinUi() {
    const name = skinName(currentSkin());
    elements.skinToggle.title = `皮肤菜单 · 当前：${name}`;
    elements.skinToggle.setAttribute('aria-label', `打开皮肤菜单，当前皮肤：${name}`);
  }

  function selectSkin(id, { persist = true } = {}) {
    if (!skinMatchesCharacter(id)) return;
    root.dataset.skin = id;
    if (persist) {
      const map = readSkinMap();
      map[currentCharacter()] = id;
      try { window.localStorage.setItem('gatehumex_skin_by_character_v1', JSON.stringify(map)); } catch { /* 忽略 */ }
      persistPreference(SKIN_COOKIE, id);
    }
    updateSkinUi();
    if (window.__dinoGame) window.__dinoGame.triggerSkinPulse();
    renderCharacterPreview();
    if (activePanel === 'skins') renderSkinList();
  }

  function renderSkinList() {
    elements.skinList.replaceChildren();
    const character = currentCharacter();
    if (character !== 'dino') {
      elements.skinSectionLabel.textContent = '② SKINS · 该角色暂无皮肤';
      elements.skinUploadActions.hidden = true;
      const note = document.createElement('p');
      note.className = 'menu-hint';
      note.textContent = '该角色暂无皮肤，使用默认外观。请选择小恐龙来更换颜色或上传自定义皮肤。';
      elements.skinList.append(note);
      renderCharacterPreview();
      return;
    }
    elements.skinSectionLabel.textContent = '② SKINS · 小恐龙皮肤';
    elements.skinUploadActions.hidden = false;
    const all = [
      ...BUILTIN_SKINS.map((skin) => ({ ...skin, builtin: true })),
      ...customSkins.filter((skin) => (skin.characterId || 'dino') === 'dino').map((skin) => ({ ...skin, builtin: false, color: '#f5b942' })),
    ];
    const current = currentSkin();
    for (const skin of all) {
      const row = document.createElement('div');
      row.className = 'skin-row';
      row.dataset.skin = skin.id;

      const option = document.createElement('button');
      option.type = 'button';
      option.className = 'skin-option';
      option.dataset.skin = skin.id;
      option.setAttribute('aria-pressed', String(skin.id === current));

      const thumb = document.createElement('span');
      thumb.className = 'skin-thumb';
      if (skin.thumbnailUrl) {
        const image = document.createElement('img');
        image.src = skin.thumbnailUrl;
        image.alt = '';
        thumb.append(image);
      } else {
        const swatch = document.createElement('span');
        swatch.className = 'skin-swatch';
        swatch.style.background = skin.color;
        thumb.append(swatch);
      }
      const label = document.createElement('span');
      label.textContent = skin.name;
      option.append(thumb, label);
      option.addEventListener('click', () => {
        selectSkin(skin.id);
        pulseButton(elements.skinToggle);
      });
      row.append(option);

      if (!skin.builtin) {
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'skin-delete';
        remove.dataset.skin = skin.id;
        remove.setAttribute('aria-label', `删除皮肤 ${skin.name}`);
        remove.title = '删除皮肤';
        remove.textContent = '×';
        remove.addEventListener('click', () => void deleteUploadedSkin(skin.id, skin.name));
        row.append(remove);
      }
      elements.skinList.append(row);
    }
    renderCharacterPreview();
  }

  function setSkinStatus(text) {
    elements.skinStatus.textContent = text || '';
  }

  async function loadCustomSkins() {
    if (!extensionAvailable || !window.DinosaurSkins) return;
    try {
      const records = await window.DinosaurSkins.listCustomSkins();
      for (const record of records) {
        try {
          const game = window.__dinoGame;
          if (!game) continue;
          await game.registerCustomSkin(record);
          customSkins.push({
            id: record.id,
            name: record.name || 'Custom Skin',
            characterId: record.characterId || 'dino',
            createdAt: record.createdAt || Date.now(),
            thumbnailUrl: URL.createObjectURL(record.normal[0]),
          });
        } catch {
          // 跳过损坏的单条皮肤记录。
        }
      }
    } catch (error) {
      setSkinStatus(`读取已上传皮肤失败：${error.message}`);
    }
    applyStoredSkinForCharacter();
    updateSkinUi();
    if (activePanel === 'skins') renderSkinList();
  }

  async function handleSkinUpload(file) {
    if (!file || skinBusy) return;
    skinBusy = true;
    setSkinStatus('正在读取 .dinosaur…');
    try {
      if (file.size > 20 * 1024 * 1024) throw new Error('文件超过 20MB 限制');
      const parsed = await window.DinosaurSkins.parseDinosaurFile(file);
      const id = `custom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      const record = {
        id,
        name: parsed.name,
        characterId: 'dino',
        createdAt: Date.now(),
        normal: parsed.normal,
        duck: parsed.duck,
        jump: parsed.jump,
        failed: parsed.failed || [],
      };
      await window.DinosaurSkins.saveCustomSkin(record);
      await window.__dinoGame.registerCustomSkin(record);
      customSkins.push({
        id,
        name: parsed.name,
        characterId: record.characterId,
        createdAt: record.createdAt,
        thumbnailUrl: URL.createObjectURL(parsed.normal[0]),
      });
      selectSkin(id);
      renderSkinList();
      setSkinStatus(`已上传并选中皮肤：${parsed.name}`);
    } catch (error) {
      setSkinStatus(`上传失败：${error.message}`);
    } finally {
      skinBusy = false;
      elements.skinFileInput.value = '';
    }
  }

  async function deleteUploadedSkin(id, name) {
    if (skinBusy) return;
    skinBusy = true;
    try {
      await window.DinosaurSkins.deleteCustomSkin(id);
      window.__dinoGame?.unregisterCustomSkin(id);
      const index = customSkins.findIndex((skin) => skin.id === id);
      if (index >= 0) {
        URL.revokeObjectURL(customSkins[index].thumbnailUrl);
        customSkins.splice(index, 1);
      }
      if (currentSkin() === id) selectSkin('classic');
      if (!skinMatchesCharacter(currentSkin())) applyStoredSkinForCharacter();
      updateSkinUi();
      renderSkinList();
      setSkinStatus(`已删除皮肤：${name}`);
    } catch (error) {
      setSkinStatus(`删除失败：${error.message}`);
    } finally {
      skinBusy = false;
    }
  }

  async function buildTemplateBlob() {
    const frames = await window.__dinoGame.renderTemplateFrames();
    const entries = [];
    for (const [folder, frameBlobs] of [['奔跑', frames.normal], ['蹲下', frames.duck], ['跳跃', frames.jump]]) {
      for (let i = 0; i < 5; i += 1) {
        entries.push({
          name: `${folder}/${i + 1}.png`,
          data: new Uint8Array(await frameBlobs[i].arrayBuffer()),
        });
      }
    }
    return window.DinosaurSkins.buildZip(entries);
  }

  async function exportSkinTemplate() {
    if (skinBusy) return;
    skinBusy = true;
    setSkinStatus('正在生成皮肤模板…');
    try {
      const blob = await buildTemplateBlob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = 'dino-skin-template.zip';
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 5000);
      setSkinStatus('已导出：奔跑/ 蹲下/ 跳跃/ 各 5 帧（1.png–5.png）');
    } catch (error) {
      setSkinStatus(`导出失败：${error.message}`);
    } finally {
      skinBusy = false;
    }
  }

  // ── 历史纪录：最高分永久保留 + 最近 25 条滚动记录 ──────────────────────────

  function formatScore(value) {
    return String(Math.max(0, Math.floor(value))).padStart(5, '0');
  }

  function formatRecordTime(timestamp) {
    const date = new Date(timestamp);
    if (Number.isNaN(date.getTime())) return '—';
    try {
      return new Intl.DateTimeFormat('zh-CN', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      }).format(date);
    } catch {
      return date.toLocaleString();
    }
  }

  function renderHistory() {
    const history = window.__dinoGame
      ? window.__dinoGame.getHistory()
      : { best: null, recent: [] };
    elements.bestScore.textContent = history.best ? formatScore(history.best.score) : '-----';
    elements.bestTime.textContent = history.best ? formatRecordTime(history.best.at) : '暂无纪录';
    elements.historyList.replaceChildren();
    history.recent.forEach((record, index) => {
      const row = document.createElement('li');
      row.className = 'history-row';
      row.dataset.score = String(record.score);
      row.dataset.at = String(record.at);
      row.style.setProperty('--row', String(Math.min(index, 12)));

      const score = document.createElement('span');
      score.className = 'history-score';
      score.textContent = formatScore(record.score);

      const time = document.createElement('time');
      time.className = 'history-time';
      time.dateTime = new Date(record.at).toISOString();
      time.textContent = formatRecordTime(record.at);

      row.append(score, time);
      elements.historyList.append(row);
    });
    elements.historyEmpty.hidden = history.recent.length > 0;
  }

  // ── Boss 击杀榜：亲手击败才计入；未击杀显示灰白像素剪影 ───────────────

  function renderAchievements() {
    const game = window.__dinoGame;
    if (!game || !elements.achievementList) return;
    elements.achievementList.replaceChildren();
    for (const item of game.getAchievements()) {
      const row = document.createElement('div');
      row.className = `achievement-row${item.unlocked ? '' : ' is-locked'}`;
      row.dataset.achievement = item.id;
      const icon = document.createElement('span');
      icon.className = 'achievement-icon';
      icon.textContent = item.unlocked ? '★' : '☆';
      const info = document.createElement('div');
      info.className = 'achievement-info';
      const name = document.createElement('div');
      name.className = 'achievement-name';
      name.textContent = item.name;
      const desc = document.createElement('div');
      desc.className = 'achievement-desc';
      desc.textContent = item.desc;
      info.append(name, desc);
      const status = document.createElement('span');
      status.className = 'achievement-status';
      status.textContent = item.unlocked ? '已解锁' : '未解锁';
      row.append(icon, info, status);
      elements.achievementList.append(row);
    }
  }

  function renderCodex() {
    const game = window.__dinoGame;
    if (!game || !elements.codexList) return;
    elements.codexList.replaceChildren();
    for (const group of game.getCodex()) {
      const section = document.createElement('section');
      section.className = 'codex-group';
      const title = document.createElement('h3');
      title.className = 'codex-group-title';
      const unlocked = group.entries.filter((entry) => entry.seen).length;
      title.textContent = `${group.name} ${unlocked}/${group.entries.length}`;
      const grid = document.createElement('div');
      grid.className = 'codex-grid';
      for (const entry of group.entries) {
        const card = document.createElement('div');
        card.className = `codex-entry${entry.seen ? '' : ' is-locked'}`;
        card.dataset.group = group.id;
        card.dataset.entry = entry.id;
        card.dataset.seen = String(entry.seen);
        const canvas = document.createElement('canvas');
        canvas.className = 'codex-icon';
        canvas.width = 72;
        canvas.height = 48;
        const ctx = canvas.getContext('2d');
        game.drawCodexArt(ctx, group.id, entry.id);
        if (!entry.seen) {
          ctx.save();
          ctx.globalCompositeOperation = 'source-in';
          ctx.fillStyle = '#aeb4bd';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.restore();
        }
        const name = document.createElement('span');
        name.className = 'codex-name';
        name.textContent = entry.name;
        const status = document.createElement('span');
        status.className = 'codex-status';
        status.textContent = entry.seen ? 'UNLOCKED' : 'LOCKED';
        card.append(canvas, name, status);
        grid.append(card);
      }
      section.append(title, grid);
      elements.codexList.append(section);
    }
  }

  function renderBossBoard() {
    renderAchievements();
    const board = window.__dinoGame ? window.__dinoGame.getBossBoard() : [];
    elements.bossBoardList.replaceChildren();
    for (const boss of board) {
      const row = document.createElement('div');
      row.className = `boss-board-row${boss.killed ? '' : ' is-locked'}`;
      row.dataset.boss = boss.type;
      row.dataset.killed = String(boss.killed);
      row.dataset.kills = String(boss.kills);

      const canvas = document.createElement('canvas');
      canvas.className = 'boss-icon';
      canvas.width = 76;
      canvas.height = 58;
      canvas.setAttribute('aria-hidden', 'true');
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = false;
      if (typeof window.DinoVisuals.drawBossIcon === 'function') {
        window.DinoVisuals.drawBossIcon(ctx, boss.type);
      }
      if (!boss.killed) {
        ctx.save();
        ctx.globalCompositeOperation = 'source-in';
        ctx.fillStyle = '#c3c8cf';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.restore();
      }

      const info = document.createElement('div');
      info.className = 'boss-board-info';
      const name = document.createElement('strong');
      name.className = 'boss-board-name';
      name.textContent = boss.name;
      const status = document.createElement('span');
      status.className = 'boss-board-status';
      status.textContent = boss.killed ? `已击杀 ×${boss.kills}` : '未击杀';
      info.append(name, status);
      row.append(canvas, info);
      elements.bossBoardList.append(row);
    }
  }

  // ── 暂停菜单 / 皮肤菜单 / 历史面板 ────────────────────────────────────────

  function renderShop() {
    const game = window.__dinoGame;
    if (!game || !elements.shopList) return;
    const state = game.getShopState();
    elements.shopCoins.textContent = String(state.coins);
    const equipped = state.skills.find((skill) => skill.equipped);
    elements.shopEquipped.textContent = equipped ? equipped.name : '不带技能';
    elements.shopList.replaceChildren();
    for (const skill of state.skills) {
      const row = document.createElement('div');
      row.className = `shop-row${skill.equipped ? ' is-equipped' : ''}${skill.stock <= 0 ? ' is-empty' : ''}`;
      row.dataset.skill = skill.id;
      const info = document.createElement('div');
      info.className = 'shop-info';
      const name = document.createElement('div');
      name.className = 'shop-name';
      name.textContent = skill.name;
      const description = document.createElement('div');
      description.className = 'shop-desc';
      description.textContent = skill.description;
      const stock = document.createElement('div');
      stock.className = 'shop-stock';
      stock.textContent = `剩余可用 ${skill.stock} 局`;
      info.append(name, description, stock);
      const actions = document.createElement('div');
      actions.className = 'shop-actions';
      const buy = document.createElement('button');
      buy.type = 'button';
      buy.className = 'shop-buy';
      buy.dataset.shopAction = 'buy';
      buy.textContent = `购买 · ${skill.price} 金币`;
      buy.disabled = state.coins < skill.price;
      const equip = document.createElement('button');
      equip.type = 'button';
      equip.className = 'shop-equip';
      equip.dataset.shopAction = 'equip';
      equip.textContent = skill.equipped ? '已设为下局' : '设为下局';
      equip.disabled = skill.stock <= 0 || skill.equipped;
      actions.append(buy, equip);
      row.append(info, actions);
      elements.shopList.append(row);
    }
  }

  function panelElement(name) {
    if (name === 'menu') return elements.menuPanel;
    if (name === 'skins') return elements.skinPanel;
    if (name === 'history') return elements.historyPanel;
    if (name === 'bossBoard') return elements.bossBoardPanel;
    if (name === 'shop') return elements.shopPanel;
    if (name === 'codex') return elements.codexPanel;
    if (name === 'music') return elements.musicPanel;
    return null;
  }

  function closeAllPanels() {
    activePanel = null;
    elements.menuPanel.hidden = true;
    elements.skinPanel.hidden = true;
    elements.historyPanel.hidden = true;
    elements.bossBoardPanel.hidden = true;
    elements.shopPanel.hidden = true;
    elements.codexPanel.hidden = true;
    elements.musicPanel.hidden = true;
    elements.menuToggle.setAttribute('aria-expanded', 'false');
    elements.skinToggle.setAttribute('aria-expanded', 'false');
    elements.historyToggle.setAttribute('aria-expanded', 'false');
  }

  function openPanel(name) {
    if (!panelElement(name)) return;
    const game = window.__dinoGame;
    if (game && game.state === 'running') game.pause();
    closeAllPanels();
    activePanel = name;
    if (name === 'history') renderHistory();
    if (name === 'skins') renderSkinList();
    if (name === 'bossBoard') renderBossBoard();
    if (name === 'shop') renderShop();
    if (name === 'codex') renderCodex();
    panelElement(name).hidden = false;
    if (name === 'menu') elements.menuToggle.setAttribute('aria-expanded', 'true');
    if (name === 'skins') elements.skinToggle.setAttribute('aria-expanded', 'true');
    if (name === 'history') elements.historyToggle.setAttribute('aria-expanded', 'true');
  }

  function resumePausedGame() {
    const game = window.__dinoGame;
    if (game && game.state === 'paused') game.resume();
  }

  function togglePanel(name) {
    if (activePanel === name) {
      closeAllPanels();
      resumePausedGame();
      focusGameSurface();
    } else {
      openPanel(name);
    }
  }

  function setupPanels() {
    elements.skinToggle.addEventListener('click', () => {
      togglePanel('skins');
      pulseButton(elements.skinToggle);
    });
    elements.historyToggle.addEventListener('click', () => {
      togglePanel('history');
      pulseButton(elements.historyToggle);
    });
    elements.menuToggle.addEventListener('click', () => {
      togglePanel('menu');
      pulseButton(elements.menuToggle);
      if (activePanel === 'menu') elements.menuResume.focus({ preventScroll: true });
    });

    elements.menuResume.addEventListener('click', () => {
      closeAllPanels();
      const game = window.__dinoGame;
      if (!game) return;
      if (game.state === 'paused') game.resume();
      else if (game.state === 'idle') game.startRun();
      else if (game.state === 'over') game.restart();
      focusGameSurface();
    });
    elements.menuSkins.addEventListener('click', () => {
      openPanel('skins');
      elements.skinList.querySelector('button')?.focus({ preventScroll: true });
    });
    elements.menuRecords.addEventListener('click', () => {
      openPanel('history');
    });
    elements.menuBossBoard.addEventListener('click', () => {
      openPanel('bossBoard');
    });
    elements.musicToggle.addEventListener('click', () => {
      togglePanel('music');
    });
    elements.menuShop.addEventListener('click', () => {
      openPanel('shop');
    });
    elements.menuCodex.addEventListener('click', () => {
      openPanel('codex');
    });
    elements.resetProgressBtn.addEventListener('click', () => {
      const game = window.__dinoGame;
      if (!game) return;
      game.clearAchievementAndBossProgress();
      renderBossBoard();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) return;
      const game = window.__dinoGame;
      // 切标签页会自动暂停：回到页面时若没有菜单，则自动打开暂停菜单，避免暂停却无菜单。
      if (game && game.state === 'paused' && !activePanel) openPanel('menu');
    });
    elements.shopUnequip.addEventListener('click', () => {
      const game = window.__dinoGame;
      if (!game) return;
      game.equipSkill(null);
      renderShop();
    });
    elements.shopList.addEventListener('click', (event) => {
      const button = event.target instanceof Element ? event.target.closest('button[data-shop-action]') : null;
      if (!button || button.disabled) return;
      const row = button.closest('.shop-row');
      const id = row && row.dataset.skill;
      const game = window.__dinoGame;
      if (!id || !game) return;
      if (button.dataset.shopAction === 'buy') game.buySkill(id);
      else if (button.dataset.shopAction === 'equip') game.equipSkill(id);
      renderShop();
    });

    elements.uploadSkinButton.addEventListener('click', () => {
      if (!skinBusy) elements.skinFileInput.click();
    });
    elements.skinFileInput.addEventListener('change', () => {
      const file = elements.skinFileInput.files?.[0];
      if (file) void handleSkinUpload(file);
    });
    elements.exportTemplateButton.addEventListener('click', () => {
      void exportSkinTemplate();
    });

    document.addEventListener(
      'pointerdown',
      (event) => {
        if (!activePanel) return;
        const target = event.target;
        if (!(target instanceof Node)) return;
        const panel = panelElement(activePanel);
        if (panel && panel.contains(target)) return;
        if (elements.topActions.contains(target)) return;
        closeAllPanels();
        resumePausedGame();
        suppressGestureUntil = Date.now() + 450;
      },
      true,
    );

    window.addEventListener(
      'keydown',
      (event) => {
        if (event.ctrlKey || event.metaKey || event.altKey) return;
        const code = event.code || event.key;

        if (code === 'Escape') {
          event.preventDefault();
          event.stopImmediatePropagation();
          if (activePanel) {
            closeAllPanels();
            // Esc 关闭当前菜单后立即恢复被菜单暂停的游戏，不再留下“没有菜单但仍在暂停”的状态。
            resumePausedGame();
            focusGameSurface();
          } else {
            const game = window.__dinoGame;
            if (game && game.state === 'running') game.pause();
            openPanel('menu');
            elements.menuResume.focus({ preventScroll: true });
          }
          return;
        }

        if (!activePanel) return;
        const interactive =
          event.target instanceof Element &&
          Boolean(event.target.closest('button, input, label, a, select, textarea'));
        if (interactive && (code === 'Tab' || code === 'Enter' || code === 'Space')) return;
        if (code === 'Tab') return;

        event.stopImmediatePropagation();
        if (code === 'Space' || code === 'Enter') {
          event.preventDefault();
          return;
        }
        if (
          code === 'ArrowUp' ||
          code === 'ArrowDown' ||
          code === 'PageUp' ||
          code === 'PageDown'
        ) {
          event.preventDefault();
          const panel = panelElement(activePanel);
          const direction = code === 'ArrowDown' || code === 'PageDown' ? 1 : -1;
          const distance = code === 'PageUp' || code === 'PageDown' ? 190 : 42;
          if (panel) panel.scrollTop += direction * distance;
          return;
        }
        if (
          code === 'ArrowLeft' ||
          code === 'ArrowRight' ||
          code === 'KeyW' ||
          code === 'KeyS' ||
          code === 'KeyP' ||
          code === 'KeyR'
        ) {
          event.preventDefault();
        }
      },
      true,
    );
  }

  // ── 页面模式与错误信息 ─────────────────────────────────────────────────

  function setupErrorMode(rawTarget, rawError) {
    const parsedTarget = parseWebUrl(rawTarget);
    if (!parsedTarget) {
      setupDemoMode();
      return;
    }
    demoMode = false;
    playMode = 'normal';
    invincibleMode = false;
    targetUrl = parsedTarget.href;
    const info = describeError(rawError);
    errorCode = info.raw;
    idleErrorTitle = `${info.label} · ${info.displayCode}`;
    root.dataset.mode = 'error';
    elements.meta.textContent = `${info.label} · ${info.displayCode} · ${targetUrl}`;
    elements.meta.title = targetUrl;
    elements.leaveHint.textContent = '停止奔跑后，向上滚动滚轮重试上次失败的网页';
    elements.leaveHint.hidden = false;
  }

  function setupDemoMode(mode = 'normal') {
    demoMode = true;
    playMode = mode === 'invincible' ? 'invincible' : 'normal';
    invincibleMode = playMode === 'invincible';
    idleErrorTitle = '网络连接已断开 · ERR_INTERNET_DISCONNECTED';
    targetUrl = null;
    root.dataset.mode = playMode;
    elements.meta.textContent = invincibleMode ? '无敌版模式' : '正常模式';
    elements.meta.removeAttribute('title');
    elements.leaveHint.textContent = '停止奔跑后，向上滚动滚轮前往 Gitee';
    elements.leaveHint.hidden = false;
  }

  // ── 主题色过场：遮满 -> 重试目标页；失败则以主题色揭开离线页 ───────────────

  function setupReturningReveal() {
    if (!root.classList.contains('is-returning')) return;
    const curtain = elements.pageCurtain;
    const finish = () => {
      window.clearTimeout(returnTimer);
      root.classList.remove('is-returning');
      curtain.removeEventListener('animationend', onAnimationEnd);
    };
    const onAnimationEnd = (event) => {
      if (event.target === curtain) finish();
    };
    curtain.addEventListener('animationend', onAnimationEnd);
    returnTimer = window.setTimeout(finish, 1350);
  }

  function stoppedForShortcut() {
    if (leaving || Date.now() < suppressGestureUntil) return false;
    const game = window.__dinoGame;
    return Boolean(game && game.state !== 'running');
  }

  function leaveAllowed() {
    const pauseMenuOpen = activePanel === 'menu';
    return !demoMode && Boolean(targetUrl) && (!activePanel || pauseMenuOpen) && stoppedForShortcut();
  }

  function giteeAllowed() {
    const pauseMenuOpen = activePanel === 'menu';
    return (!activePanel || pauseMenuOpen) && stoppedForShortcut() && (invincibleMode || !targetUrl);
  }

  function wheelUpAction() {
    if (leaveAllowed()) return 'retry';
    if (giteeAllowed()) return 'gitee';
    return 'none';
  }

  function openGitee() {
    if (!giteeAllowed()) return;
    window.location.assign(GITEE_URL);
  }

  function activateStopGesture() {
    if (leaveAllowed()) {
      coverAndRetry();
      return true;
    }
    if (giteeAllowed()) {
      openGitee();
      return true;
    }
    return false;
  }

  function cancelLeave() {
    if (!leaving) return;
    leaving = false;
    window.clearTimeout(leaveTimer);
    root.classList.remove('is-leaving');
    elements.pageCurtain.classList.remove('is-covered');
  }

  function resetAfterPageRestore() {
    leaving = false;
    window.clearTimeout(leaveTimer);
    root.classList.remove('is-leaving');
    elements.pageCurtain.classList.remove('is-covered');
  }

  function sendRetry() {
    if (!leaving) return;
    if (!extensionAvailable || !chrome.runtime.sendMessage) {
      cancelLeave();
      return;
    }
    try {
      chrome.runtime.sendMessage({ type: 'dino:retry', url: targetUrl }, (response) => {
        const runtimeError = chrome.runtime.lastError;
        if (runtimeError || !response || !response.ok) cancelLeave();
      });
    } catch {
      cancelLeave();
      return;
    }
    window.clearTimeout(leaveTimer);
    leaveTimer = window.setTimeout(() => {
      if (leaving) cancelLeave();
    }, 9000);
  }

  function coverAndRetry() {
    if (!leaveAllowed()) return;
    leaving = true;
    root.classList.add('is-leaving');
    elements.pageCurtain.classList.add('is-covered');
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.clearTimeout(leaveTimer);
    leaveTimer = window.setTimeout(sendRetry, reduceMotion ? 20 : 470);
  }

  function handleMaxScore() {
    const game = window.__dinoGame;
    if (!game) return;
    closeAllPanels();
    game.setLogicalState('over');
    elements.overlayTitle.textContent = '99999999';
    elements.overlayDesc.textContent = 'MAX SCORE · 向上滚动滚轮继续';
    elements.overlayStats.hidden = true;
  }

  function setupGestures() {
    // 禁止浏览器缩放：Ctrl/⌘ + 滚轮、Ctrl/⌘ + +/−/0、触控双指缩放。
    window.addEventListener(
      'wheel',
      (event) => {
        if (event.ctrlKey || event.metaKey) event.preventDefault();
      },
      { passive: false, capture: true },
    );
    window.addEventListener(
      'keydown',
      (event) => {
        if (!(event.ctrlKey || event.metaKey)) return;
        const key = event.key || '';
        const code = event.code || '';
        const zoomKeys = ['+', '-', '=', '_', '0', 'Add', 'Subtract'];
        const zoomCodes = ['Equal', 'Minus', 'Digit0', 'NumpadAdd', 'NumpadSubtract', 'Numpad0'];
        if (zoomKeys.includes(key) || zoomCodes.includes(code)) event.preventDefault();
      },
      { capture: true },
    );
    for (const type of ['gesturestart', 'gesturechange', 'gestureend']) {
      window.addEventListener(type, (event) => event.preventDefault(), { passive: false });
    }

    window.addEventListener(
      'wheel',
      (event) => {
        if (event.ctrlKey || event.metaKey || event.defaultPrevented) return;
        // 鼠标位于任意菜单/设置面板上时保留面板自身滚动，绝不触发跳转。
        if (event.target instanceof Element && event.target.closest('.menu-panel')) return;
        // 面板外的其余界面（暂停菜单旁边、游戏结束、等待开始）：向上/向下滚轮都可跳转。
        if (!stoppedForShortcut()) return;
        const action = !demoMode && Boolean(targetUrl)
          ? 'retry'
          : (invincibleMode || !targetUrl ? 'gitee' : 'none');
        if (action === 'retry') {
          event.preventDefault();
          coverAndRetry();
        } else if (action === 'gitee') {
          event.preventDefault();
          openGitee();
        }
      },
      { passive: false },
    );

    window.addEventListener(
      'touchstart',
      (event) => {
        if (event.touches.length !== 1) {
          touchStart = null;
          return;
        }
        touchStart = { x: event.touches[0].clientX, y: event.touches[0].clientY };
      },
      { passive: true },
    );

    window.addEventListener(
      'touchend',
      (event) => {
        if (!touchStart) return;
        const touch = event.changedTouches[0];
        const dx = touch.clientX - touchStart.x;
        const dy = touch.clientY - touchStart.y;
        touchStart = null;
        if (dy <= -56 && Math.abs(dy) > Math.abs(dx) * 1.35) {
          activateStopGesture();
        }
      },
      { passive: true },
    );

    window.addEventListener('touchcancel', () => {
      touchStart = null;
    }, { passive: true });

    window.addEventListener('keydown', (event) => {
      if (event.defaultPrevented || event.repeat) return;
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (
        event.target instanceof Element &&
        event.target.closest('input, textarea, select, [contenteditable="true"]')
      ) {
        return;
      }
      if ((event.code || event.key) === 'KeyR' && leaveAllowed()) {
        event.preventDefault();
        coverAndRetry();
      }
    });

    window.addEventListener('pageshow', (event) => {
      if (event.persisted) resetAfterPageRestore();
    });
  }

  function init() {
    setupReturningReveal();
    setupGestures();
    setupPanels();

    const rawTarget = params.get('target') || '';
    const rawError = params.get('error') || '';
    const requestedMode = params.get('mode') || '';
    const wantsDemo =
      params.get('demo') === '1' ||
      params.get('from') === 'token' ||
      requestedMode === 'normal' ||
      requestedMode === 'invincible';
    if (wantsDemo || !parseWebUrl(rawTarget)) {
      setupDemoMode(requestedMode === 'invincible' ? 'invincible' : 'normal');
    }
    else setupErrorMode(rawTarget, rawError);

    updateSkinUi();

    const game = new window.DinoRunGame({
      canvas: elements.gameCanvas,
      viewport: elements.gameViewport,
      panel: elements.gamePanel,
      invincible: invincibleMode,
      ui: {
        hiScore: elements.hiScore,
        score: elements.score,
        hearts: elements.hearts,
        manaStars: elements.manaStars,
        inventory: elements.inventory,
        buffDock: elements.buffDock,
        overlay: elements.overlay,
        overlayTitle: elements.overlayTitle,
        overlayDesc: elements.overlayDesc,
        overlayControls: elements.overlayControls,
        overlayStats: elements.overlayStats,
        overlayScore: elements.overlayScore,
        overlayHi: elements.overlayHi,
        announcer: elements.announcer,
        bgm: elements.bgm,
      },
    });

    game.idleErrorTitle = idleErrorTitle;
    if (game.state === 'idle') game.syncOverlay();
    window.__dinoGame = game;
    // ── 手机版适配：UA 检测、强制横屏、左侧跳跃 / 右侧蹲下·汽车·技能、点按画面攻击 ──
    const mobileUA = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile|HarmonyOS|Mobi/i.test(navigator.userAgent || '') || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    root.classList.toggle('is-mobile', mobileUA);
    if (mobileUA) {
      const rotateDevice = byId('rotateDevice');
      const updateMobileOrientation = () => {
        const portrait = window.innerHeight > window.innerWidth;
        root.classList.toggle('is-portrait', portrait);
        if (rotateDevice) rotateDevice.hidden = !portrait;
      };
      const tryLockLandscape = async () => {
        try {
          if (!document.fullscreenElement && typeof document.documentElement.requestFullscreen === 'function') {
            await document.documentElement.requestFullscreen();
          }
        } catch { /* 浏览器要求用户手势时可稍后重试 */ }
        try {
          if (screen.orientation && typeof screen.orientation.lock === 'function') await screen.orientation.lock('landscape');
        } catch { /* 仍由竖屏提示引导玩家旋转手机 */ }
        updateMobileOrientation();
      };
      updateMobileOrientation();
      window.addEventListener('resize', updateMobileOrientation);
      window.addEventListener('orientationchange', () => window.setTimeout(updateMobileOrientation, 80));
      void tryLockLandscape();
      const lockOnGesture = () => { void tryLockLandscape(); updateMobileOrientation(); };
      window.addEventListener('pointerdown', lockOnGesture, { once: true, capture: true });
      window.addEventListener('touchstart', lockOnGesture, { once: true, capture: true, passive: true });

      const bindMobileButton = (id, onDown, onUp = null) => {
        const button = byId(id);
        if (!button) return;
        button.addEventListener('pointerdown', (event) => {
          event.preventDefault();
          event.stopPropagation();
          try { button.setPointerCapture(event.pointerId); } catch { /* 忽略 */ }
          button.classList.add('is-pressed');
          onDown(event);
        });
        const release = (event) => {
          event.preventDefault();
          event.stopPropagation();
          button.classList.remove('is-pressed');
          if (onUp) onUp(event);
        };
        button.addEventListener('pointerup', release);
        button.addEventListener('pointercancel', release);
        button.addEventListener('lostpointercapture', () => { button.classList.remove('is-pressed'); if (onUp) onUp(); });
        button.addEventListener('contextmenu', (event) => event.preventDefault());
      };
      bindMobileButton('mobileJump', () => { if (game.state === 'running') game.jump(); else game.handleJumpInput(); });
      bindMobileButton('mobileCrouch', () => game.setDuck(true), () => game.setDuck(false));
      bindMobileButton('mobileCar', () => { if (game.state === 'running') game.activateTruck(); });
      bindMobileButton('mobileSkill', () => { if (game.state === 'running') game.castSkill(); });
      // 手机端禁止游戏视图内滚动/下拉刷新，按键之外的画面区域全部留给点按攻击。
      elements.gameViewport.addEventListener('touchmove', (event) => event.preventDefault(), { passive: false });
    }
    // 8.7 角色选择（击败 Boss 解锁，微弱不同加成）与音乐/音效控制
    function renderCharacters() {
      if (!elements.characterList) return;
      elements.characterList.replaceChildren();
      for (const meta of game.getCharacterMeta()) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'menu-item character-option' + (meta.selected ? ' is-selected' : '');
        button.disabled = !meta.unlocked;
        const req = Object.entries(meta.require || {}).map(([id, n]) => `${id}×${n}`).join(' + ');
        button.textContent = `${meta.name} · ${meta.desc}${meta.unlocked ? '' : ` · 未解锁（${req}）`}`;
        button.addEventListener('click', () => {
          if (game.setCharacter(meta.id)) {
            applyStoredSkinForCharacter();
            renderCharacters();
            renderSkinList();
          }
        });
        elements.characterList.append(button);
      }
      renderCharacterPreview();
    }

    let musicTracks = [{ id: 'demo', name: 'demo #2（当前默认乐曲）', src: 'assets/demo-2.ogg' }];
    try {
      const saved = JSON.parse(localStorage.getItem('gatehumex_music_library_v1') || '[]');
      if (Array.isArray(saved)) musicTracks.push(...saved.filter((item) => item && item.id && item.src));
    } catch { /* 忽略损坏的导入音乐库 */ }
    const musicPrefs = { trackId: 'demo', musicVolume: 34, deathVolume: 100, pauseVolume: 100 };
    try { Object.assign(musicPrefs, JSON.parse(localStorage.getItem('gatehumex_music_prefs_v1') || '{}')); } catch { /* 默认设置 */ }
    const saveMusicPrefs = () => { try { localStorage.setItem('gatehumex_music_prefs_v1', JSON.stringify(musicPrefs)); } catch { /* 忽略 */ } };
    const renderMusicOptions = () => {
      elements.musicSelect.replaceChildren();
      for (const track of musicTracks) {
        const option = document.createElement('option');
        option.value = track.id;
        option.textContent = track.name;
        elements.musicSelect.append(option);
      }
      elements.musicSelect.value = musicTracks.some((track) => track.id === musicPrefs.trackId) ? musicPrefs.trackId : 'demo';
    };
    const applyMusicTrack = () => {
      const track = musicTracks.find((item) => item.id === musicPrefs.trackId) || musicTracks[0];
      elements.bgm.loop = true;
      if (elements.bgm.getAttribute('src') !== track.src) {
        elements.bgm.src = track.src;
        elements.bgm.load();
      }
      elements.bgm.dataset.volume = String((musicPrefs.musicVolume || 0) / 100);
      elements.bgm.volume = Math.max(0, Math.min(1, Number(elements.bgm.dataset.volume)));
      if (game.state === 'running') { const played = elements.bgm.play(); if (played && played.catch) played.catch(() => {}); }
    };
    const updateVolumeUi = () => {
      elements.musicVolume.value = String(musicPrefs.musicVolume);
      elements.deathVolume.value = String(musicPrefs.deathVolume);
      elements.pauseVolume.value = String(musicPrefs.pauseVolume);
      elements.musicVolumeLabel.textContent = `${musicPrefs.musicVolume}%`;
      elements.deathVolumeLabel.textContent = `${musicPrefs.deathVolume}%`;
      elements.pauseVolumeLabel.textContent = `${musicPrefs.pauseVolume}%`;
      window.DinoAudio?.setEffectVolumes({ death: musicPrefs.deathVolume / 100, pause: musicPrefs.pauseVolume / 100 });
    };
    renderMusicOptions();
    updateVolumeUi();
    applyMusicTrack();
    elements.musicSelect.addEventListener('change', () => {
      musicPrefs.trackId = elements.musicSelect.value;
      saveMusicPrefs();
      applyMusicTrack();
    });
    elements.musicFileInput.addEventListener('change', () => {
      const file = elements.musicFileInput.files?.[0];
      if (!file) return;
      if (file.size > 8 * 1024 * 1024) { elements.musicStatus.textContent = '音乐文件请小于 8MB'; elements.musicFileInput.value = ''; return; }
      const reader = new FileReader();
      reader.onload = () => {
        const id = `local-${Date.now().toString(36)}`;
        const track = { id, name: file.name.replace(/\.[^.]+$/, ''), src: String(reader.result) };
        musicTracks.push(track);
        musicPrefs.trackId = id;
        try { const imports = musicTracks.filter((item) => item.id !== 'demo'); localStorage.setItem('gatehumex_music_library_v1', JSON.stringify(imports)); } catch { /* 会话内可用 */ }
        saveMusicPrefs();
        renderMusicOptions();
        applyMusicTrack();
        elements.musicStatus.textContent = `已导入并选中：${track.name}（单曲循环）`;
      };
      reader.readAsDataURL(file);
      elements.musicFileInput.value = '';
    });
    elements.musicVolume.addEventListener('input', () => {
      musicPrefs.musicVolume = Number(elements.musicVolume.value);
      saveMusicPrefs(); updateVolumeUi(); applyMusicTrack();
    });
    elements.deathVolume.addEventListener('input', () => { musicPrefs.deathVolume = Number(elements.deathVolume.value); saveMusicPrefs(); updateVolumeUi(); });
    elements.pauseVolume.addEventListener('input', () => { musicPrefs.pauseVolume = Number(elements.pauseVolume.value); saveMusicPrefs(); updateVolumeUi(); });
    document.addEventListener('click', (event) => {
      if (event.target instanceof Element && event.target.closest('button, .menu-item, select')) window.DinoAudio?.play('uiClick');
    }, true);
    renderCharacters();
    window.__refreshCharacters = renderCharacters;
    // 游戏一旦恢复运行，不允许残留任何暂停菜单覆盖层。
    game.onRunning = () => {
      if (activePanel) closeAllPanels();
    };
    game.onMaxScore = handleMaxScore;
    game.onBossKill = () => {
      if (activePanel === 'bossBoard') renderBossBoard();
      if (typeof window.__refreshCharacters === 'function') window.__refreshCharacters();
    };
    window.__dinoPage = {
      get mode() {
        return demoMode ? playMode : 'error';
      },
      get invincible() {
        return invincibleMode;
      },
      get wheelUpAction() {
        return wheelUpAction();
      },
      get giteeUrl() {
        return GITEE_URL;
      },
      get targetUrl() {
        return targetUrl;
      },
      get errorCode() {
        return errorCode;
      },
      get skin() {
        return currentSkin();
      },
      get activePanel() {
        return activePanel;
      },
      get customSkins() {
        return customSkins.map(({ id, name }) => ({ id, name }));
      },
      coverAndRetry,
      buildTemplateBlob,
      exportSkinTemplate,
    };
    void loadCustomSkins();
  }

  init();
})();
