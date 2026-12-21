(() => {
  'use strict';

  const MARKER = '__webpage_home_curtain__';
  const OVERLAY_ID = 'webpage-home-curtain';
  let theme = null;

  // 在页面解析前同步读取临时哈希标记，立刻铺上整页主题色，再淡出露出目标页面。
  try {
    const rawHash = window.location.hash ? window.location.hash.slice(1) : '';
    if (!rawHash) return;

    const parts = rawHash.split('&');
    const kept = [];
    for (const part of parts) {
      if (part.startsWith(`${MARKER}=`)) {
        const value = part.slice(MARKER.length + 1);
        if (value === 'dark' || value === 'light') theme = value;
      } else if (part !== '') {
        kept.push(part);
      }
    }

    if (!theme) return;

    const cleanHash = kept.length ? `#${kept.join('&')}` : '';
    const cleanUrl = `${window.location.pathname}${window.location.search}${cleanHash}`;
    try {
      window.history.replaceState(window.history.state, '', cleanUrl);
    } catch {
      // 若页面 URL 不允许改写，至少仍完成遮罩过渡。
    }
  } catch {
    return;
  }

  try {
    const ack = chrome.runtime.sendMessage({ type: 'dino:curtain-ack' });
    if (ack && typeof ack.catch === 'function') ack.catch(() => {});
  } catch {
    // 后台偶尔休眠时，遮罩本身仍然可以独立完成。
  }

  let installed = false;
  let observer = null;
  let firstFrame = 0;
  let secondFrame = 0;
  let cleanupTimer = 0;

  function install() {
    if (installed) return true;
    const root = document.documentElement;
    if (!root) return false;

    installed = true;
    if (observer) observer.disconnect();

    const overlay = document.createElement('div');
    overlay.id = OVERLAY_ID;
    overlay.dataset.theme = theme;
    overlay.setAttribute('aria-hidden', 'true');
    root.appendChild(overlay);

    firstFrame = window.requestAnimationFrame(() => {
      secondFrame = window.requestAnimationFrame(() => {
        overlay.classList.add('is-leaving');
      });
    });

    cleanupTimer = window.setTimeout(() => {
      overlay.remove();
      window.cancelAnimationFrame(firstFrame);
      window.cancelAnimationFrame(secondFrame);
      window.clearTimeout(cleanupTimer);
    }, 1700);

    return true;
  }

  if (!install()) {
    observer = new MutationObserver(() => {
      if (install() && observer) observer.disconnect();
    });
    observer.observe(document, { childList: true, subtree: true });
    window.setTimeout(() => {
      if (!installed && observer) observer.disconnect();
    }, 1200);
  }
})();
