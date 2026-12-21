(() => {
  'use strict';

  const DB_NAME = 'gatehumex-skins';
  const STORE_NAME = 'skins';
  const MAX_ENTRIES = 180;
  const MAX_ENTRY_BYTES = 8 * 1024 * 1024;
  const MAX_TOTAL_BYTES = 36 * 1024 * 1024;
  const NORMAL_NAMES = new Set(['normal', '正常', '正常状态', '奔跑', '跑步', 'run', 'idle', 'running']);
  const DUCK_NAMES = new Set(['duck', 'crouch', 'down', '蹲下', '下蹲']);
  const JUMP_NAMES = new Set(['jump', 'air', 'rise', '跳跃', '跳起']);

  function openDb() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('无法打开皮肤数据库'));
    });
  }

  async function listCustomSkins() {
    const db = await openDb();
    try {
      return await new Promise((resolve, reject) => {
        const request = db.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).getAll();
        request.onsuccess = () => {
          const rows = Array.isArray(request.result) ? request.result : [];
          rows.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
          resolve(rows);
        };
        request.onerror = () => reject(request.error || new Error('读取皮肤失败'));
      });
    } finally {
      db.close();
    }
  }

  async function saveCustomSkin(record) {
    const db = await openDb();
    try {
      await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(record);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error || new Error('保存皮肤失败'));
      });
    } finally {
      db.close();
    }
  }

  async function deleteCustomSkin(id) {
    const db = await openDb();
    try {
      await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error || new Error('删除皮肤失败'));
      });
    } finally {
      db.close();
    }
  }

  function readU16(view, offset) {
    return view.getUint16(offset, true);
  }

  function readU32(view, offset) {
    return view.getUint32(offset, true);
  }

  function decodeZipName(bytes, flags) {
    const isUtf8 = (flags & 0x0800) !== 0;
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
      if (!isUtf8) {
        try {
          return new TextDecoder('gbk').decode(bytes);
        } catch {
          // 继续用非严格 UTF-8 尝试。
        }
      }
      return new TextDecoder('utf-8').decode(bytes);
    }
  }

  async function inflateRaw(bytes) {
    if (typeof DecompressionStream !== 'function') {
      throw new Error('当前浏览器不支持解压 ZIP 文件');
    }
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }

  async function readZipEntries(buffer) {
    const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const minEocd = Math.max(0, bytes.length - 22 - 65535);
    let eocd = -1;
    for (let i = bytes.length - 22; i >= minEocd; i -= 1) {
      if (readU32(view, i) === 0x06054b50) {
        eocd = i;
        break;
      }
    }
    if (eocd < 0) throw new Error('不是有效的 ZIP（.dinosaur）文件');

    const totalEntries = readU16(view, eocd + 10);
    const cdSize = readU32(view, eocd + 12);
    const cdOffset = readU32(view, eocd + 16);
    if (totalEntries === 0xffff || cdOffset === 0xffffffff || cdSize === 0xffffffff) {
      throw new Error('暂不支持 ZIP64 格式的 .dinosaur');
    }
    if (totalEntries > MAX_ENTRIES) throw new Error('压缩包里的文件数量过多');
    if (cdOffset < 0 || cdOffset + cdSize > bytes.length) throw new Error('ZIP 目录损坏');

    const entries = [];
    let totalBytes = 0;
    let cursor = cdOffset;
    for (let index = 0; index < totalEntries; index += 1) {
      if (cursor + 46 > bytes.length || readU32(view, cursor) !== 0x02014b50) {
        throw new Error('ZIP 中央目录损坏');
      }
      const flags = readU16(view, cursor + 8);
      const method = readU16(view, cursor + 10);
      const compressedSize = readU32(view, cursor + 20);
      const uncompressedSize = readU32(view, cursor + 24);
      const nameLength = readU16(view, cursor + 28);
      const extraLength = readU16(view, cursor + 30);
      const commentLength = readU16(view, cursor + 32);
      const localOffset = readU32(view, cursor + 42);
      if (uncompressedSize > MAX_ENTRY_BYTES || compressedSize > MAX_ENTRY_BYTES) {
        throw new Error('压缩包中的单个文件过大');
      }
      const nameBytes = bytes.subarray(cursor + 46, cursor + 46 + nameLength);
      const name = decodeZipName(nameBytes, flags);
      cursor += 46 + nameLength + extraLength + commentLength;

      if (name.endsWith('/')) continue;
      if (localOffset + 30 > bytes.length || readU32(view, localOffset) !== 0x04034b50) {
        throw new Error('ZIP 本地文件头损坏');
      }
      const localNameLength = readU16(view, localOffset + 26);
      const localExtraLength = readU16(view, localOffset + 28);
      const dataStart = localOffset + 30 + localNameLength + localExtraLength;
      if (dataStart + compressedSize > bytes.length) throw new Error('ZIP 文件数据不完整');
      const compressed = bytes.subarray(dataStart, dataStart + compressedSize);

      let data;
      if (method === 0) {
        data = new Uint8Array(compressed);
      } else if (method === 8) {
        data = await inflateRaw(compressed);
      } else {
        throw new Error(`不支持的 ZIP 压缩方式：${method}`);
      }
      if (data.length !== uncompressedSize && method !== 0) {
        throw new Error('ZIP 文件解压后的大小不一致');
      }
      totalBytes += data.length;
      if (totalBytes > MAX_TOTAL_BYTES) throw new Error('压缩包解压后体积过大');
      entries.push({ name, data });
    }
    return entries;
  }

  function readPngInfo(bytes) {
    if (bytes.length < 24 || bytes[0] !== 0x89 || bytes[1] !== 0x50 || bytes[2] !== 0x4e || bytes[3] !== 0x47) {
      return null;
    }
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    return {
      width: view.getUint32(16, false),
      height: view.getUint32(20, false),
    };
  }

  async function parseDinosaurFile(fileOrBuffer, fallbackName = 'Custom Skin') {
    const fileName =
      typeof File !== 'undefined' && fileOrBuffer instanceof File
        ? fileOrBuffer.name
        : fallbackName;
    const buffer =
      fileOrBuffer instanceof ArrayBuffer || fileOrBuffer instanceof Uint8Array
        ? fileOrBuffer
        : await fileOrBuffer.arrayBuffer();
    const entries = await readZipEntries(buffer);
    const normal = new Array(5).fill(null);
    const duck = new Array(5).fill(null);
    const jump = new Array(5).fill(null);

    for (const entry of entries) {
      const parts = entry.name
        .replace(/\\/g, '/')
        .replace(/^\.?\//, '')
        .split('/')
        .filter(Boolean);
      const base = parts.pop();
      if (!base) continue;
      // 新格式：文件夹 奔跑/蹲下/跳跃，每帧文件名必须为 1.png–5.png（也兼容旧 dsN.png）。
      const match = /^(?:ds)?([1-5])\.png$/i.exec(base);
      if (!match) continue;
      if (!/^ds[1-5]\.png$/i.test(base) && !/^[1-5]\.png$/.test(base)) {
        throw new Error(`帧文件名必须是 1.png–5.png：${entry.name}`);
      }

      let state = null;
      for (let i = parts.length - 1; i >= 0; i -= 1) {
        const segment = parts[i].toLowerCase();
        if (DUCK_NAMES.has(segment)) { state = 'duck'; break; }
        if (JUMP_NAMES.has(segment)) { state = 'jump'; break; }
        if (NORMAL_NAMES.has(segment)) { state = 'normal'; break; }
      }
      if (!state) continue;

      const info = readPngInfo(entry.data);
      if (!info) throw new Error(`${entry.name} 不是有效的 PNG 图片`);
      if (info.width < 8 || info.height < 8 || info.width > 1024 || info.height > 1024) {
        throw new Error(`${base} 的尺寸需要在 8×8 到 1024×1024 之间`);
      }
      if (info.width !== info.height) {
        throw new Error(`${base} 必须是正方形 PNG（宽高相等，例如 256×256）`);
      }
      const target = state === 'normal' ? normal : state === 'duck' ? duck : jump;
      target[Number(match[1]) - 1] = new Blob([entry.data], { type: 'image/png' });
    }

    for (const [label, frames] of [['奔跑', normal], ['蹲下', duck], ['跳跃', jump]]) {
      if (frames.some((frame) => !frame)) {
        throw new Error(`缺少 ${label} 文件夹，或其中缺少 1.png ~ 5.png（三个动作各需要完整 5 帧）`);
      }
    }
    for (const blob of [...normal, ...duck, ...jump]) {
      try {
        const bitmap = await createImageBitmap(blob);
        bitmap.close?.();
      } catch {
        throw new Error('压缩包中的 PNG 图片无法解码');
      }
    }

    const cleanName = String(fileName)
      .replace(/^.*[\\/]/, '')
      .replace(/\.dinosaur$/i, '')
      .trim()
      .slice(0, 40);
    return {
      name: cleanName || 'Custom Skin',
      normal,
      duck,
      jump,
      failed: [],
    };
  }

  const CRC_TABLE = (() => {
    const table = new Uint32Array(256);
    for (let n = 0; n < 256; n += 1) {
      let c = n;
      for (let k = 0; k < 8; k += 1) {
        c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      }
      table[n] = c >>> 0;
    }
    return table;
  })();

  function crc32(bytes) {
    let crc = 0xffffffff;
    for (let i = 0; i < bytes.length; i += 1) {
      crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function buildZip(entries) {
    const encoder = new TextEncoder();
    const now = new Date();
    const dosTime =
      ((now.getHours() & 31) << 11) |
      ((now.getMinutes() & 63) << 5) |
      (Math.floor(now.getSeconds() / 2) & 31);
    const dosDate =
      (((now.getFullYear() - 1980) & 127) << 9) |
      (((now.getMonth() + 1) & 15) << 5) |
      (now.getDate() & 31);

    const chunks = [];
    const central = [];
    let offset = 0;
    for (const entry of entries) {
      const nameBytes = encoder.encode(entry.name);
      const data = entry.data instanceof Uint8Array ? entry.data : new Uint8Array(entry.data);
      const crc = crc32(data);

      const local = new Uint8Array(30 + nameBytes.length);
      const lv = new DataView(local.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0x0800, true);
      lv.setUint16(8, 0, true);
      lv.setUint16(10, dosTime, true);
      lv.setUint16(12, dosDate, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, data.length, true);
      lv.setUint32(22, data.length, true);
      lv.setUint16(26, nameBytes.length, true);
      local.set(nameBytes, 30);

      const cd = new Uint8Array(46 + nameBytes.length);
      const cv = new DataView(cd.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, dosTime, true);
      cv.setUint16(14, dosDate, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, data.length, true);
      cv.setUint32(24, data.length, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint32(42, offset, true);
      cd.set(nameBytes, 46);

      chunks.push(local, data);
      central.push(cd);
      offset += local.length + data.length;
    }

    const centralOffset = offset;
    let centralSize = 0;
    for (const cd of central) {
      chunks.push(cd);
      centralSize += cd.length;
    }
    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(8, entries.length, true);
    ev.setUint16(10, entries.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, centralOffset, true);
    chunks.push(eocd);
    return new Blob(chunks, { type: 'application/zip' });
  }

  window.DinosaurSkins = {
    listCustomSkins,
    saveCustomSkin,
    deleteCustomSkin,
    parseDinosaurFile,
    buildZip,
    readZipEntries,
  };
})();
