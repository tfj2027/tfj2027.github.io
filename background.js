'use strict';

const GAME_PAGE = 'offline.html';
const DEFAULT_ENABLED = true;
const IGNORED_ERRORS = new Set(['net::ERR_ABORTED']);
const REDIRECT_DEBOUNCE_MS = 1200;
const CURTAIN_TTL_MS = 15000;
const CURTAIN_MARKER = '__webpage_home_curtain__';
const THEMES = new Set(['dark', 'light']);
// 搜索/地址栏触发词：旧的 test 触发词进入无敌版，新触发词进入正常模式。
const DINO_TRIGGERS = [
  { token: '#*test*#/dinosaur(543812)', mode: 'invincible' },
  { token: '#*/dinosaur*#', mode: 'normal' },
  // 指定的 Bing 搜索链接：q=0*离线恐龙，正常版本直接进入游戏（替换旧的不易输入的 **离线恐龙）。
  { token: '0*离线恐龙', mode: 'normal' },
];
const TOKEN_SUPPRESS_MS = 1400;

// tabId -> 最近一次被接管的信息。用于抵消同一导航重复派发的错误事件。
const lastInterceptByTab = new Map();
const redirectingTabs = new Set();
// tabId -> 正在等待目标页面接住主题色遮罩的重试信息。
const pendingCurtains = new Map();
// 搜索/地址栏触发词跳转到游戏期间，避免旧导航的错误把游戏页覆盖掉。
const suppressErrorsUntilByTab = new Map();
const tokenRedirectingTabs = new Set();

function isWebUrl(rawUrl) {
  try {
    const url = new URL(rawUrl);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

function normalizeError(rawError) {
  return typeof rawError === 'string' && rawError ? rawError : 'net::ERR_FAILED';
}

function normalizeTheme(rawTheme) {
  return rawTheme === 'light' ? 'light' : 'dark';
}

function decodeLoose(value) {
  let text = value.replace(/\+/g, ' ');
  for (let i = 0; i < 3; i += 1) {
    try {
      const decoded = decodeURIComponent(text);
      if (decoded === text) break;
      text = decoded;
    } catch {
      break;
    }
  }
  return text;
}

function detectDinoTrigger(rawUrl) {
  if (!isWebUrl(rawUrl)) return null;
  try {
    const url = new URL(rawUrl);
    const candidates = [
      rawUrl,
      decodeLoose(rawUrl),
      url.pathname,
      decodeLoose(url.pathname),
      url.hash,
      decodeLoose(url.hash),
    ];
    for (const value of url.searchParams.values()) {
      candidates.push(value, decodeLoose(value));
    }
    for (const trigger of DINO_TRIGGERS) {
      const needle = trigger.token.toLowerCase();
      if (candidates.some((candidate) => candidate.toLowerCase().includes(needle))) {
        return trigger;
      }
    }
    return null;
  } catch {
    return null;
  }
}

function suppressErrorsForTab(tabId, durationMs) {
  suppressErrorsUntilByTab.set(tabId, Date.now() + durationMs);
}

async function redirectTokenToGame(details) {
  if (!details || details.frameId !== 0 || details.tabId < 0) return;
  const trigger = detectDinoTrigger(details.url);
  if (!trigger) return;

  const tabId = details.tabId;
  if (tokenRedirectingTabs.has(tabId)) return;

  tokenRedirectingTabs.add(tabId);
  suppressErrorsForTab(tabId, TOKEN_SUPPRESS_MS);
  pendingCurtains.delete(tabId);
  lastInterceptByTab.delete(tabId);
  try {
    const params = new URLSearchParams({ mode: trigger.mode, from: 'token' });
    const gameUrl = chrome.runtime.getURL(`${GAME_PAGE}?${params.toString()}`);
    await chrome.tabs.update(tabId, { url: gameUrl });
  } catch (error) {
    console.warn('[Webpage Home] Could not open the dinosaur page:', error);
  } finally {
    tokenRedirectingTabs.delete(tabId);
  }
}

async function interceptionIsEnabled() {
  try {
    const stored = await chrome.storage.local.get({ enabled: DEFAULT_ENABLED });
    return stored.enabled !== false;
  } catch {
    return DEFAULT_ENABLED;
  }
}

function prunePendingCurtains(now = Date.now()) {
  for (const [tabId, pending] of pendingCurtains) {
    if (now - pending.at > CURTAIN_TTL_MS) pendingCurtains.delete(tabId);
  }
}

function attachCurtainMarker(rawUrl, theme) {
  const url = new URL(rawUrl);
  const hash = url.hash ? url.hash.slice(1) : '';
  const kept = hash
    ? hash.split('&').filter((part) => !part.startsWith(`${CURTAIN_MARKER}=`))
    : [];
  kept.push(`${CURTAIN_MARKER}=${normalizeTheme(theme)}`);
  url.hash = kept.join('&');
  return url.href;
}

function stripCurtainMarker(rawUrl) {
  try {
    const url = new URL(rawUrl);
    if (!url.hash) return { url: url.href, theme: null };

    const parts = url.hash.slice(1).split('&');
    const kept = [];
    let theme = null;
    for (const part of parts) {
      if (part.startsWith(`${CURTAIN_MARKER}=`)) {
        const value = part.slice(CURTAIN_MARKER.length + 1);
        if (THEMES.has(value)) theme = value;
      } else if (part !== '') {
        kept.push(part);
      }
    }

    if (theme !== null) {
      url.hash = kept.length ? `#${kept.join('&')}` : '';
    }
    return { url: url.href, theme };
  } catch {
    return { url: rawUrl, theme: null };
  }
}

async function handleNavigationError(details) {
  if (!details || details.frameId !== 0 || details.tabId < 0) return;

  const suppressUntil = suppressErrorsUntilByTab.get(details.tabId) || 0;
  if (Date.now() < suppressUntil) return;
  if (suppressUntil) suppressErrorsUntilByTab.delete(details.tabId);

  prunePendingCurtains();
  const pending = pendingCurtains.get(details.tabId);
  const unmarked = stripCurtainMarker(details.url);
  const cleanUrl = unmarked.url;
  const errorCode = normalizeError(details.error);

  if (IGNORED_ERRORS.has(errorCode) || !isWebUrl(cleanUrl)) {
    if (pending) pendingCurtains.delete(details.tabId);
    return;
  }

  const now = Date.now();
  const cameFromRetry = Boolean(pending || unmarked.theme);
  const retryTheme = normalizeTheme(pending ? pending.theme : unmarked.theme);
  if (pending) pendingCurtains.delete(details.tabId);

  const previous = lastInterceptByTab.get(details.tabId);
  if (
    redirectingTabs.has(details.tabId) ||
    (previous &&
      previous.url === cleanUrl &&
      now - previous.at < REDIRECT_DEBOUNCE_MS)
  ) {
    return;
  }

  redirectingTabs.add(details.tabId);
  lastInterceptByTab.set(details.tabId, { url: cleanUrl, at: now });

  try {
    if (!(await interceptionIsEnabled())) return;

    const params = new URLSearchParams({
      target: cleanUrl,
      error: errorCode,
    });
    if (cameFromRetry) {
      params.set('return', '1');
      params.set('theme', retryTheme);
    }
    const gameUrl = chrome.runtime.getURL(`${GAME_PAGE}?${params.toString()}`);
    await chrome.tabs.update(details.tabId, { url: gameUrl });
  } catch (error) {
    // 标签页可能在接管前被关闭，或又发起了新的导航。
    console.warn('[Webpage Home] Could not open the offline page:', error);
  } finally {
    redirectingTabs.delete(details.tabId);
  }
}

chrome.webNavigation.onErrorOccurred.addListener((details) => {
  void handleNavigationError(details);
});

function handleNavigationForToken(details) {
  void redirectTokenToGame(details);
}

chrome.webNavigation.onBeforeNavigate.addListener(handleNavigationForToken);
chrome.webNavigation.onCommitted.addListener(handleNavigationForToken);
chrome.webNavigation.onHistoryStateUpdated.addListener(handleNavigationForToken);
chrome.webNavigation.onReferenceFragmentUpdated.addListener(handleNavigationForToken);

chrome.tabs.onRemoved.addListener((tabId) => {
  lastInterceptByTab.delete(tabId);
  redirectingTabs.delete(tabId);
  pendingCurtains.delete(tabId);
  suppressErrorsUntilByTab.delete(tabId);
  tokenRedirectingTabs.delete(tabId);
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || typeof message.type !== 'string') return false;

  const tabId = sender.tab && sender.tab.id;

  if (message.type === 'dino:curtain-ack') {
    if (typeof tabId === 'number' && tabId >= 0) pendingCurtains.delete(tabId);
    sendResponse({ ok: true });
    return false;
  }

  if (message.type !== 'dino:retry') return false;

  if (typeof tabId !== 'number' || tabId < 0 || !isWebUrl(message.url)) {
    sendResponse({ ok: false, error: 'invalid-request' });
    return false;
  }

  prunePendingCurtains();
  const cleanUrl = stripCurtainMarker(message.url).url;
  if (!isWebUrl(cleanUrl)) {
    sendResponse({ ok: false, error: 'invalid-request' });
    return false;
  }

  const theme = normalizeTheme(message.theme);
  const markerUrl = attachCurtainMarker(cleanUrl, theme);

  // 用户主动重试，清除防抖记录，确保再次失败时仍能回到离线页并续上动画。
  lastInterceptByTab.delete(tabId);
  redirectingTabs.delete(tabId);
  pendingCurtains.set(tabId, {
    target: cleanUrl,
    theme,
    markerUrl,
    at: Date.now(),
  });

  chrome.tabs.update(tabId, { url: markerUrl }).then(
    () => sendResponse({ ok: true }),
    (error) => {
      pendingCurtains.delete(tabId);
      sendResponse({ ok: false, error: String(error) });
    },
  );
  return true;
});

chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local
    .get('enabled')
    .then((stored) => {
      if (typeof stored.enabled !== 'boolean') {
        return chrome.storage.local.set({ enabled: DEFAULT_ENABLED });
      }
      return undefined;
    })
    .catch(() => {
      // 存储暂时不可用时仍使用内存中的默认值 true。
    });
});
