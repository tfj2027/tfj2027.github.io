(() => {
  'use strict';

  const root = document.documentElement;
  const params = new URLSearchParams(window.location.search);
  const builtinSkins = new Set(['classic', 'mint', 'ember', 'ocean']);

  if (params.get('return') === '1') root.classList.add('is-returning');
  root.dataset.theme = 'dark';

  let skin = null;
  try {
    const cookie = document.cookie
      .split(';')
      .map((part) => part.trim())
      .find((part) => part.startsWith('gatehumex_skin='));
    if (cookie) {
      const value = cookie.slice('gatehumex_skin='.length);
      if (builtinSkins.has(value) || /^custom-[a-z0-9-]+$/i.test(value)) skin = value;
    }
  } catch {
    // cookie 不可用时退回本地存储。
  }
  if (!skin) {
    try {
      const fallback = window.localStorage.getItem('gatehumex_skin');
      if (builtinSkins.has(fallback) || /^custom-[a-z0-9-]+$/i.test(fallback)) skin = fallback;
    } catch {
      // 默认使用原色皮肤。
    }
  }
  root.dataset.skin = skin || 'classic';
})();
