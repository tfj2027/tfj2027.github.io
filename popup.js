'use strict';

const enabledToggle = document.getElementById('enabledToggle');
const stateText = document.getElementById('stateText');
const playButton = document.getElementById('playButton');

let savedEnabled = true;

function render(enabled) {
  enabledToggle.checked = enabled;
  stateText.dataset.on = String(enabled);
  stateText.textContent = enabled ? '自动接管已开启' : '自动接管已暂停';
}

async function init() {
  try {
    const stored = await chrome.storage.local.get({ enabled: true });
    savedEnabled = stored.enabled !== false;
    render(savedEnabled);
  } catch {
    render(savedEnabled);
    stateText.textContent = '设置读取失败，暂按开启运行';
  }
}

enabledToggle.addEventListener('change', async () => {
  const nextEnabled = enabledToggle.checked;
  try {
    await chrome.storage.local.set({ enabled: nextEnabled });
    savedEnabled = nextEnabled;
    render(nextEnabled);
  } catch {
    render(savedEnabled);
    stateText.textContent = '保存失败，请再试一次';
  }
});

playButton.addEventListener('click', () => {
  chrome.tabs
    .create({ url: chrome.runtime.getURL('offline.html?demo=1') })
    .then(() => window.close())
    .catch(() => {
      stateText.textContent = '打开失败，请再试一次';
    });
});

void init();
