import { spawn, spawnSync } from 'node:child_process';
import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export const EDGE_PATH = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';

export class CDP {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.ws = null;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
    this.closed = false;
  }

  async open() {
    this.ws = new WebSocket(this.wsUrl);
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('CDP WebSocket open timeout')), 8000);
      this.ws.addEventListener(
        'open',
        () => {
          clearTimeout(timer);
          resolve();
        },
        { once: true },
      );
      this.ws.addEventListener(
        'error',
        (event) => {
          clearTimeout(timer);
          reject(new Error(`CDP WebSocket error: ${event.message || 'unknown'}`));
        },
        { once: true },
      );
    });

    this.ws.addEventListener('message', (event) => {
      let message;
      try {
        const text = typeof event.data === 'string' ? event.data : Buffer.from(event.data).toString();
        message = JSON.parse(text);
      } catch {
        return;
      }
      if (message.id) {
        const pending = this.pending.get(message.id);
        if (!pending) return;
        this.pending.delete(message.id);
        if (message.error) {
          pending.reject(
            new Error(`${pending.method}: ${message.error.message || JSON.stringify(message.error)}`),
          );
        } else {
          pending.resolve(message.result || {});
        }
        return;
      }
      if (message.method) {
        for (const listener of this.listeners.get(message.method) || []) {
          try {
            listener(message.params || {});
          } catch (error) {
            console.error('CDP listener error:', error);
          }
        }
      }
    });
    this.ws.addEventListener('close', () => {
      this.closed = true;
      for (const pending of this.pending.values()) {
        pending.reject(new Error(`CDP closed while waiting for ${pending.method}`));
      }
      this.pending.clear();
    });
  }

  on(method, listener) {
    if (!this.listeners.has(method)) this.listeners.set(method, new Set());
    this.listeners.get(method).add(listener);
    return () => this.listeners.get(method)?.delete(listener);
  }

  waitForEvent(method, timeoutMs = 8000) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        off();
        reject(new Error(`Timed out waiting for CDP event ${method}`));
      }, timeoutMs);
      const off = this.on(method, (params) => {
        clearTimeout(timer);
        off();
        resolve(params);
      });
    });
  }

  send(method, params = {}) {
    if (!this.ws || this.closed) return Promise.reject(new Error(`CDP is not open (${method})`));
    const id = this.nextId;
    this.nextId += 1;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { method, resolve, reject });
      try {
        this.ws.send(JSON.stringify({ id, method, params }));
      } catch (error) {
        this.pending.delete(id);
        reject(error);
      }
    });
  }

  async evaluate(expression) {
    const response = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
      userGesture: true,
    });
    if (response.exceptionDetails) {
      const detail =
        response.exceptionDetails.exception?.description ||
        response.exceptionDetails.text ||
        JSON.stringify(response.exceptionDetails);
      throw new Error(`Runtime.evaluate failed: ${detail}`);
    }
    return response.result?.value;
  }

  async close() {
    if (this.closed || !this.ws) return;
    try {
      await Promise.race([
        new Promise((resolve) => {
          this.ws.addEventListener('close', resolve, { once: true });
          this.ws.close();
        }),
        sleep(600),
      ]);
    } catch {
      // 忽略关闭阶段的小问题。
    }
    this.closed = true;
  }
}

export async function waitFor(
  check,
  { timeoutMs = 10000, intervalMs = 100, label = 'condition' } = {},
) {
  const deadline = Date.now() + timeoutMs;
  let lastError;
  while (Date.now() < deadline) {
    try {
      const value = await check();
      if (value) return value;
    } catch (error) {
      lastError = error;
    }
    await sleep(intervalMs);
  }
  throw new Error(
    `Timed out waiting for ${label}${lastError ? ` (last error: ${lastError.message})` : ''}`,
  );
}

export async function launchEdge({ root, profileDir }) {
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
      `--user-data-dir=${profileDir}`,
      '--remote-debugging-port=0',
      '--remote-allow-origins=*',
      `--load-extension=${root}`,
      `--disable-extensions-except=${root}`,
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
      { timeoutMs: 15000, intervalMs: 120, label: 'DevToolsActivePort' },
    );
  } catch (error) {
    spawnSync('taskkill', ['/PID', String(edge.pid), '/T', '/F'], { stdio: 'ignore' });
    throw new Error(`${error.message}\nEdge stderr:\n${stderr.slice(-2000)}`);
  }

  const baseUrl = `http://127.0.0.1:${port}`;
  const listTargets = async () => (await fetch(`${baseUrl}/json/list`)).json();

  return {
    edge,
    port,
    baseUrl,
    listTargets,
    getStderr: () => stderr,
    async findExtensionWorker(extensionName) {
      const tried = new Set();
      return waitFor(
        async () => {
          const targets = await listTargets();
          for (const target of targets) {
            if (target.type !== 'service_worker' && target.type !== 'background_page') continue;
            if (!target.url.startsWith('chrome-extension://')) continue;
            if (!target.webSocketDebuggerUrl) continue;
            if (tried.has(target.id)) continue;
            tried.add(target.id);
            const connection = new CDP(target.webSocketDebuggerUrl);
            try {
              await connection.open();
              await connection.send('Runtime.enable');
              const manifestName = await connection.evaluate(
                'chrome.runtime && chrome.runtime.getManifest ? chrome.runtime.getManifest().name : ""',
              );
              if (manifestName === extensionName) {
                return { connection, target };
              }
              await connection.close();
            } catch {
              await connection.close();
            }
          }
          return null;
        },
        { timeoutMs: 20000, intervalMs: 250, label: `extension service worker "${extensionName}"` },
      );
    },
    async close() {
      try {
        spawnSync('taskkill', ['/PID', String(edge.pid), '/T', '/F'], {
          stdio: 'ignore',
          timeout: 5000,
        });
      } catch {
        // 浏览器可能已经退出。
      }
      await sleep(600);
    },
  };
}

export async function openPage(port, url = 'about:blank') {
  const response = await fetch(
    `http://127.0.0.1:${port}/json/new?${encodeURIComponent(url)}`,
    { method: 'PUT' },
  );
  if (!response.ok) {
    throw new Error(`Could not create target: HTTP ${response.status} ${await response.text()}`);
  }
  const target = await response.json();
  const page = new CDP(target.webSocketDebuggerUrl);
  await page.open();
  await page.send('Page.enable');
  await page.send('Runtime.enable');
  await page.send('Network.enable');
  return { page, target };
}

export async function setViewport(page, width, height, { mobile = false, dpr = 1 } = {}) {
  await page.send('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    deviceScaleFactor: dpr,
    mobile,
    screenWidth: width,
    screenHeight: height,
  });
}

export async function closeTarget(port, targetId) {
  try {
    await fetch(`http://127.0.0.1:${port}/json/close/${targetId}`);
  } catch {
    // 目标可能已被页面脚本关闭。
  }
}
