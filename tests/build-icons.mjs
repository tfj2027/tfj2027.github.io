import { readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchEdge, openPage, setViewport, sleep, waitFor } from './cdp.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tempRoot = path.join(root, '.tmp', `icons-${process.pid}-${Date.now()}`);
const svg = await readFile(path.join(root, 'icons', 'wifi-off.svg'), 'utf8');
const sizes = [16, 32, 48, 128];
const browser = await launchEdge({ root, profileDir: path.join(tempRoot, 'profile') });
let page;

try {
  const opened = await openPage(browser.port, 'about:blank');
  page = opened.page;
  for (const size of sizes) {
    await setViewport(page, size, size, { dpr: 1 });
    const html = [
      '<!doctype html><html><head><meta charset="utf-8">',
      '<style>html,body{margin:0;padding:0;width:100%;height:100%;overflow:hidden;background:#0b0d10}svg{display:block;width:100vw;height:100vh}</style>',
      '</head><body>',
      svg,
      '</body></html>',
    ].join('');
    await page.send('Page.navigate', {
      url: `data:text/html;charset=utf-8,${encodeURIComponent(html)}`,
    });
    await waitFor(
      async () =>
        page
          .evaluate(
            'document.readyState === "complete" && Boolean(document.querySelector("svg"))',
          )
          .catch(() => false),
      { timeoutMs: 5000, label: `icon ${size}px` },
    );
    await sleep(60);
    const { data } = await page.send('Page.captureScreenshot', {
      format: 'png',
      fromSurface: true,
      captureBeyondViewport: false,
    });
    const png = Buffer.from(data, 'base64');
    if (png.readUInt32BE(16) !== size || png.readUInt32BE(20) !== size) {
      throw new Error(`icon${size}.png rendered at unexpected dimensions`);
    }
    await writeFile(path.join(root, 'icons', `icon${size}.png`), png);
    console.log(`icons/icon${size}.png`);
  }
} finally {
  if (page) await page.close().catch(() => {});
  await browser.close();
  await rm(tempRoot, { recursive: true, force: true, maxRetries: 3, retryDelay: 300 }).catch(
    () => {},
  );
}
