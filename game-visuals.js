(() => {
  'use strict';

  const TAU = Math.PI * 2;
  let treeSpriteCache = null;

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function fill(ctx, x, y, width, height, color) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), Math.ceil(width), Math.ceil(height));
  }

  function poly(ctx, points, color, strokeColor = null, lineWidth = 2) {
    ctx.beginPath();
    ctx.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i += 1) ctx.lineTo(points[i][0], points[i][1]);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    if (strokeColor) {
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = lineWidth;
      ctx.lineJoin = 'miter';
      ctx.stroke();
    }
  }

  function squareGlow(ctx, x, y, size, color) {
    ctx.save();
    for (const [scale, alpha] of [[0.96, 0.055], [0.7, 0.085]]) {
      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      const side = size * scale;
      ctx.fillRect(Math.round(x - side / 2), Math.round(y - side / 2), Math.ceil(side), Math.ceil(side));
    }
    ctx.restore();
  }

  function pixelDisc(ctx, cx, cy, radius, color, block = 4) {
    const step = Math.max(1, block);
    ctx.fillStyle = color;
    for (let y = -radius; y < radius; y += step) {
      const mid = y + step / 2;
      const half = Math.sqrt(Math.max(0, radius * radius - mid * mid));
      if (half <= 0) continue;
      const height = Math.min(step, radius - y);
      ctx.fillRect(Math.round(cx - half), Math.round(cy + y), Math.round(half * 2), Math.ceil(height));
    }
  }

  // 约 1px 的红色剪影描边：把物体的真实像素形状渲染到离屏遮罩，向四周膨胀一圈后垫在原图下面。
  let dangerScratchCanvas = null;
  let dangerScratchCtx = null;
  let pickupGlowCanvas = null;

  function getDangerScratch(width, height) {
    if (!dangerScratchCanvas) {
      dangerScratchCanvas = document.createElement('canvas');
      dangerScratchCtx = dangerScratchCanvas.getContext('2d');
    }
    if (dangerScratchCanvas.width !== width || dangerScratchCanvas.height !== height) {
      dangerScratchCanvas.width = width;
      dangerScratchCanvas.height = height;
    }
    const c = dangerScratchCtx;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'source-over';
    c.filter = 'none';
    c.clearRect(0, 0, width, height);
    return c;
  }

  function tintDangerScratch(c, width, height, color = '#ff3852') {
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'source-in';
    c.fillStyle = color;
    c.fillRect(0, 0, width, height);
    c.restore();
  }

  function stampDangerScratch(ctx, canvas, originX, originY, width, height, thickness = 1.0) {
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    for (const dx of [-thickness, 0, thickness]) {
      for (const dy of [-thickness, 0, thickness]) {
        if (dx === 0 && dy === 0) continue;
        ctx.drawImage(canvas, 0, 0, width, height, originX + dx, originY + dy, width, height);
      }
    }
    ctx.restore();
  }

  function drawDangerOutline(ctx, bounds, drawShape, pad = 2, thickness = 1.0, color = '#ff3852') {
    const width = Math.max(1, Math.ceil(bounds.w + pad * 2));
    const height = Math.max(1, Math.ceil(bounds.h + pad * 2));
    const scratch = getDangerScratch(width, height);
    scratch.save();
    scratch.translate(pad - bounds.x, pad - bounds.y);
    drawShape(scratch);
    scratch.restore();
    tintDangerScratch(scratch, width, height, color);
    stampDangerScratch(ctx, dangerScratchCanvas, bounds.x - pad, bounds.y - pad, width, height, thickness);
  }

  function drawDangerOutlineCentered(ctx, cx, cy, size, drawShape, thickness = 1.0, color = '#ff3852') {
    const side = Math.max(8, Math.ceil(size));
    const scratch = getDangerScratch(side, side);
    scratch.save();
    scratch.translate(side / 2, side / 2);
    drawShape(scratch);
    scratch.restore();
    tintDangerScratch(scratch, side, side, color);
    stampDangerScratch(ctx, dangerScratchCanvas, cx - side / 2, cy - side / 2, side, side, thickness);
  }

  function eventPhase(event) {
    if (!event) return { enter: 1, ease: 1, exit: 0, alpha: 1 };
    const enter = clamp(event.elapsed / Math.max(0.05, (event.enterMs || 450) / 1000), 0, 1);
    const ease = 1 - Math.pow(1 - enter, 3);
    const exit = event.leaving ? clamp(event.exit, 0, 1) : 0;
    return { enter, ease, exit, alpha: Math.max(0, 1 - exit) };
  }

  // ── 星空、弯月、流星雨 ────────────────────────────────────────────────

  function drawStars(ctx, game) {
    const view = game.view;
    const span = view.width + 80;
    for (const star of game.stars) {
      let x = (star.x * span - game.distance * 0.045 * star.depth - game.logicalClock * 1.8 * star.depth) % span;
      if (x < 0) x += span;
      x -= 40;
      const y = 14 + star.yRatio * Math.max(60, game.groundY - 130);
      const twinkle = 0.5 + 0.5 * Math.sin(game.logicalClock * star.twinkle + star.phase);
      ctx.globalAlpha = Math.min(1, (0.22 + 0.78 * twinkle) * (0.45 + star.depth * 0.55));
      ctx.fillStyle = star.tone;
      const size = Math.max(0.9, star.size * (0.72 + 0.42 * twinkle));
      ctx.fillRect(Math.round(x), Math.round(y), Math.ceil(size), Math.ceil(size));
      if (twinkle > 0.9) {
        ctx.globalAlpha *= 0.28;
        ctx.fillRect(x - size * 1.7, y + size * 0.35, size * 4.4, 1);
        ctx.fillRect(x + size * 0.35, y - size * 1.7, 1, size * 4.4);
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawMeteors(ctx, game) {
    if (!game.meteors.length) return;
    ctx.save();
    for (const meteor of game.meteors) {
      const ratio = clamp(meteor.life / meteor.maxLife, 0, 1);
      const speed = Math.hypot(meteor.vx, meteor.vy) || 1;
      const ux = meteor.vx / speed;
      const uy = meteor.vy / speed;
      const segments = clamp(Math.floor(meteor.length / 6), 3, 10);
      for (let i = 0; i < segments; i += 1) {
        const size = Math.max(1.4, 3.6 - i * 0.24);
        ctx.globalAlpha = (1 - i / segments) * ratio * 0.9;
        fill(
          ctx,
          meteor.x - ux * (i * 6 + size / 2),
          meteor.y - uy * (i * 6 + size / 2),
          size,
          size,
          i === 0 ? '#ffffff' : meteor.color,
        );
      }
    }
    ctx.restore();
  }

  function drawMoon(ctx, game) {
    const view = game.view;
    const radius = Math.max(18, Math.min(36, view.width * 0.034));
    const cx = view.width * 0.81;
    const cy = Math.max(62, game.groundY * 0.19);
    const block = Math.max(2, Math.round(radius / 13));
    const cutRadius = radius * 0.86;
    const cutX = cx + radius * 0.43;
    const cutY = cy - radius * 0.1;
    const shimmer = 0.82 + 0.1 * Math.sin(game.logicalClock * 0.9);
    ctx.save();
    ctx.globalAlpha = shimmer;
    ctx.fillStyle = '#f6f3ea';
    for (let y = -radius; y < radius; y += block) {
      const mid = y + block / 2;
      const half = Math.sqrt(Math.max(0, radius * radius - mid * mid));
      const a1 = cx - half;
      const b1 = cx + half;
      const cutYLocal = cutY - cy + block / 2;
      const cutHalf = Math.abs(cutYLocal - (Math.sin(game.logicalClock * 0.3) * 0)) < cutRadius
        ? Math.sqrt(Math.max(0, cutRadius * cutRadius - cutYLocal * cutYLocal))
        : 0;
      const a2 = cutX - cutHalf;
      const b2 = cutX + cutHalf;
      const top = Math.round(cy + y);
      const h = Math.max(1, Math.round(Math.min(block, radius - y)));
      if (cutHalf <= 0 || b2 <= a1 || a2 >= b1) {
        ctx.fillRect(Math.round(a1), top, Math.round(b1 - a1), h);
      } else {
        if (a2 > a1) ctx.fillRect(Math.round(a1), top, Math.round(a2 - a1), h);
        if (b2 < b1) ctx.fillRect(Math.round(b2), top, Math.round(b1 - b2), h);
      }
    }
    ctx.globalAlpha = 0.6;
    ctx.fillRect(Math.round(cx - radius * 0.45), Math.round(cy + radius * 0.18), block * 2, block * 2);
    ctx.fillRect(Math.round(cx - radius * 0.1), Math.round(cy - radius * 0.5), block * 2, block * 2);
    ctx.restore();
  }

  // ── 多层远山、绿色星球、城市天际线与最终血肉巨眼 ────────────────────

  function drawRidge(ctx, game, baseY, amp, period, factor, color, quantize = 4) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, game.groundY + 6);
    for (let x = 0; x <= game.view.width + 24; x += 14) {
      const wx = x + game.distance * factor;
      const raw =
        Math.abs(Math.sin(wx / period)) * amp +
        Math.abs(Math.sin(wx / (period * 0.43) + 1.4)) * amp * 0.28;
      const y = Math.round((baseY - raw) / quantize) * quantize;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(game.view.width, game.groundY + 6);
    ctx.closePath();
    ctx.fill();
  }

  function drawGreenPlanet(ctx, game) {
    const event = game.event;
    if (!event || event.type !== 'lowGravity') return;
    const phase = eventPhase(event);
    if (phase.alpha <= 0.01) return;
    const view = game.view;
    const radius = Math.min(game.groundY * 0.16, view.width * 0.105);
    const cx = view.width * 0.76 + (1 - phase.ease) * view.width * 0.88 + phase.exit * view.width * 0.14;
    const cy = Math.max(radius + 26, game.groundY * 0.24) - phase.ease * 6;
    const block = Math.max(3, Math.round(radius / 15));
    ctx.save();
    ctx.globalAlpha = phase.alpha;
    squareGlow(ctx, cx, cy, radius * 3.4, '#4fd68e');
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-0.24);
    ctx.globalAlpha = phase.alpha * 0.55;
    fill(ctx, -radius * 1.6, -block * 0.55, radius * 3.2, Math.max(3, block), '#bfe9a2');
    fill(ctx, -radius * 1.9, -block * 2.2, radius * 3.8, Math.max(2, block * 0.5), '#7fc987');
    ctx.restore();
    pixelDisc(ctx, cx, cy, radius, '#2b8d5a', block);
    pixelDisc(ctx, cx - radius * 0.14, cy - radius * 0.12, radius * 0.86, '#4bc77c', block);
    pixelDisc(ctx, cx - radius * 0.28, cy - radius * 0.26, radius * 0.56, '#7be09a', block);
    ctx.globalAlpha = phase.alpha * 0.35;
    fill(ctx, cx - radius * 0.75, cy - radius * 0.1, radius * 1.5, Math.max(2, block), '#1f6c4b');
    fill(ctx, cx - radius * 0.58, cy + radius * 0.34, radius * 1.2, Math.max(2, block), '#1f6c4b');
    ctx.globalAlpha = phase.alpha;
    fill(ctx, cx - radius * 0.3, cy - radius * 0.38, block, block, '#c0f5c9');
    fill(ctx, cx + radius * 0.18, cy + radius * 0.12, block * 1.2, block, '#28623e');
    fill(ctx, cx - radius * 0.1, cy + radius * 0.28, block, block, '#28623e');
    ctx.restore();
  }

  function drawCitySkyline(ctx, game) {
    const event = game.event;
    if (!event || event.type !== 'city') return;
    const phase = eventPhase(event);
    if (phase.alpha <= 0.01) return;
    const view = game.view;
    const offset = (1 - phase.ease) * view.width * 0.96 + phase.exit * view.width * 0.18;
    const span = view.width + 240;

    ctx.save();
    ctx.globalAlpha = phase.alpha;
    ctx.translate(offset, 0);
    squareGlow(ctx, view.width * 0.5, game.groundY - 110, 280, '#132b43');
    for (let layer = 0; layer < 2; layer += 1) {
      for (let i = 0; i < 18; i += 1) {
        const seed = Math.sin(i * 91.7 + layer * 13.1) * 43758.5453;
        const r = seed - Math.floor(seed);
        const width = (layer === 0 ? 52 : 42) + r * (layer === 0 ? 58 : 44);
        const factor = layer === 0 ? 0.15 : 0.24;
        let x = (i * 84 + layer * 29 - game.distance * factor) % span;
        if (x < -120) x += span;
        const height = (layer === 0 ? 88 : 68) + r * (layer === 0 ? 118 : 96);
        const y = game.groundY - height;
        fill(ctx, x, y, width, height + 6, layer === 0 ? '#080f18' : '#0c1622');
        fill(ctx, x + width * 0.18, y - 9, width * 0.16, 9, '#060b11');
        fill(ctx, x + width * 0.66, y - 16, width * 0.08, 16, '#060b11');
        for (let wy = y + 14; wy < game.groundY - 22; wy += 19) {
          for (let wx = x + 8; wx < x + width - 8; wx += 15) {
            const lit = Math.sin(wx * 0.3 + wy * 0.17 + i + layer * 2.1) > 0.18;
            if (lit) fill(ctx, wx, wy, 5, 8, layer === 0 ? '#6f5a2b' : '#9a7835');
          }
        }
      }
    }
    fill(ctx, 0, game.groundY - 7, view.width + 300, 9, '#050a10');
    fill(ctx, 0, game.groundY - 1, view.width + 300, 3, '#1b2837');
    ctx.fillStyle = 'rgba(3, 6, 11, 0.2)';
    ctx.fillRect(0, 0, view.width, game.groundY);
    ctx.restore();
  }

  function drawSeaBackdrop(ctx, game) {
    const event = game.event;
    if (!event || event.type !== 'sea') return;
    const phase = eventPhase(event);
    const fade = phase.ease * Math.max(0, 1 - phase.exit);
    if (fade <= 0.005) return;
    const view = game.view;
    const horizon = Math.max(90, game.groundY - 148);
    const shift = (1 - phase.ease) * view.width * 0.12 + phase.exit * view.width * 0.04;
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.translate(shift, 0);
    const span = view.width + 460;
    fill(ctx, -20, horizon - 46, span, 48, '#0a1725');
    fill(ctx, -20, horizon, span, game.groundY - horizon + 110, '#071622');
    fill(ctx, -20, horizon, span, 3, '#4d8293');
    const layers = [
      ['#0a2030', 14, 0.02, 0.0],
      ['#0d2b3c', 24, 0.035, 0.19],
      ['#123c4f', 34, 0.055, 0.44],
      ['#184b5f', 46, 0.075, 0.67],
    ];
    for (const [color, offsetY, factor, phaseShift] of layers) {
      const y = horizon + offsetY;
      if (y > game.groundY - 80) continue;
      for (let i = 0; i < 30; i += 1) {
        let x = (i * 83 - game.distance * factor) % span;
        if (x < -80) x += span;
        const wave = Math.round(Math.sin(game.logicalClock * 1.6 + i * 0.9 + phaseShift * 8) * 4);
        fill(ctx, x - 30, y + wave, 68, 4, color);
        fill(ctx, x + 4, y + wave - 3, 32, 3, color);
      }
    }
    // 月光在海面拉出的方块倒影
    const reflectionX = view.width * 0.81;
    for (let i = 0; i < 9; i += 1) {
      const width = 24 + ((i * 13) % 26);
      const x = reflectionX - width / 2 + Math.sin(game.logicalClock * 2 + i) * 8;
      const y = horizon + 8 + i * 10;
      if (y > game.groundY - 84) break;
      ctx.globalAlpha = fade * (0.34 - i * 0.025);
      fill(ctx, x, y, width, 3, '#d9edf2');
    }
    ctx.globalAlpha = fade;
    for (let i = 0; i < 4; i += 1) {
      let x = (i * 310 + 120 - game.distance * 0.11) % span;
      if (x < -100) x += span;
      fill(ctx, x, horizon - 12, 42, 3, '#163549');
      fill(ctx, x + 32, horizon - 20, 18, 2, '#163549');
      fill(ctx, x + 58, horizon - 16, 10, 2, '#163549');
    }
    ctx.restore();
  }

  function drawHouseInterior(ctx, game) {
    const event = game.event;
    if (!event || event.type !== 'house') return;
    const phase = eventPhase(event);
    const fade = phase.ease * Math.max(0, 1 - phase.exit);
    if (fade <= 0.005) return;
    const view = game.view;
    const ground = game.groundY;
    const shift = (1 - phase.ease) * view.width * 0.12 + phase.exit * view.width * 0.04;
    const palettes = [
      { wall: '#4b2a31', trim: '#7a4650', room: '#21171d', floor: '#36242a', glow: '#ffd77a' },
      { wall: '#25434a', trim: '#3f6a70', room: '#142126', floor: '#20363b', glow: '#ffe09a' },
      { wall: '#4a3a2a', trim: '#766044', room: '#211a14', floor: '#34281c', glow: '#ffd27a' },
      { wall: '#35415a', trim: '#58698c', room: '#171c2a', floor: '#252e42', glow: '#ffe4a3' },
    ];
    const widths = [236, 264, 242, 286];
    const period = widths.reduce((sum, width) => sum + width, 0);

    const drawTownhouse = (bx, bw, style, index) => {
      const x = Math.round(bx);
      const top = Math.round(ground - 238 - (index % 2) * 22);
      const mid = Math.round(top + 112);
      // 夜空外轮廓与连通屋顶（阶梯式山墙）
      fill(ctx, x + 10, top - 8, bw - 20, 10, style.trim);
      fill(ctx, x + 28, top - 20, bw - 56, 12, style.trim);
      fill(ctx, x + 52, top - 32, bw - 104, 12, style.trim);
      fill(ctx, x + 76, top - 42, bw - 152, 10, style.trim);
      fill(ctx, x + bw * 0.18, top - 58, 18, 26, style.room);
      fill(ctx, x + bw * 0.18 - 3, top - 62, 24, 5, style.trim);
      // 剖面内部：两层楼与外墙
      fill(ctx, x, top, bw, ground - top, style.room);
      fill(ctx, x, top, 10, ground - top, style.wall);
      fill(ctx, x + bw - 10, top, 10, ground - top, style.wall);
      fill(ctx, x + 10, top, bw - 20, 7, style.wall);
      fill(ctx, x, mid, bw, 8, style.trim);
      fill(ctx, x, ground - 7, bw, 7, style.trim);
      for (let wy = top + 8; wy < ground - 8; wy += 16) {
        if (Math.abs(wy - mid) < 10) continue;
        fill(ctx, x + 15, wy, 3, 8, 'rgba(255,255,255,0.045)');
        fill(ctx, x + bw - 19, wy + 6, 3, 8, 'rgba(255,255,255,0.04)');
      }
      // 上层：窗、窗帘、挂灯、书架、相框
      const winW = Math.max(42, Math.round(bw * 0.24));
      const winY = top + 28;
      for (const ratio of [0.17, 0.59]) {
        const wx = Math.round(x + bw * ratio);
        fill(ctx, wx - 5, winY - 5, winW + 10, 66, style.trim);
        fill(ctx, wx, winY, winW, 56, '#0b1624');
        fill(ctx, wx + 3, winY + 3, winW - 6, 50, '#102235');
        fill(ctx, wx + Math.round(winW / 2) - 2, winY + 2, 4, 52, style.trim);
        fill(ctx, wx + 2, winY + 27, winW - 4, 3, style.trim);
        for (let k = 0; k < 5; k += 1) {
          const sx = wx + 8 + ((k * 17 + index * 9) % Math.max(12, winW - 16));
          const sy = winY + 8 + ((k * 11 + index * 7) % 38);
          fill(ctx, sx, sy, 2, 2, k % 2 ? '#ffe6a8' : '#dfe9f5');
        }
        fill(ctx, wx - 12, winY - 7, 10, 70, style.wall);
        fill(ctx, wx + winW + 2, winY - 7, 10, 70, style.wall);
        fill(ctx, wx - 16, winY - 12, winW + 32, 6, style.trim);
      }
      const lx = Math.round(x + bw * 0.47);
      fill(ctx, lx, top + 7, 3, 22, '#5e4a3b');
      fill(ctx, lx - 14, top + 27, 31, 4, style.trim);
      fill(ctx, lx - 9, top + 31, 21, 12, style.glow);
      fill(ctx, lx - 2, top + 34, 7, 5, '#fff3c8');
      // 书架或柜子剪影
      const shelfX = Math.round(x + bw * 0.22);
      fill(ctx, shelfX, mid - 42, Math.round(bw * 0.25), 40, style.wall);
      fill(ctx, shelfX + 5, mid - 36, Math.round(bw * 0.25) - 10, 4, style.floor);
      fill(ctx, shelfX + 5, mid - 24, Math.round(bw * 0.25) - 10, 4, style.floor);
      fill(ctx, shelfX + 5, mid - 12, Math.round(bw * 0.25) - 10, 4, style.floor);
      for (let b = 0; b < 5; b += 1) {
        fill(ctx, shelfX + 8 + b * 9, mid - 34, 5, 10, b % 2 ? style.trim : style.glow);
      }
      // 下层：壁灯、装饰画、门框与踢脚线
      const wx2 = Math.round(x + bw * 0.58);
      fill(ctx, wx2 - 6, mid + 16, 52, 42, style.trim);
      fill(ctx, wx2, mid + 22, 40, 30, '#172733');
      fill(ctx, wx2 + 7, mid + 33, 10, 14, style.wall);
      fill(ctx, wx2 + 22, mid + 27, 11, 20, style.floor);
      fill(ctx, x + Math.round(bw * 0.76), mid + 10, 44, ground - mid - 17, style.wall);
      fill(ctx, x + Math.round(bw * 0.76) + 4, mid + 14, 36, ground - mid - 24, style.room);
      fill(ctx, x + Math.round(bw * 0.76) + 34, mid + 45, 3, 7, '#e7b75a');
      const lx2 = Math.round(x + bw * 0.33);
      fill(ctx, lx2, mid + 8, 3, 17, '#5e4a3b');
      fill(ctx, lx2 - 9, mid + 23, 22, 10, style.glow);
      // 楼梯斜梁剪影
      const stairX = Math.round(x + bw * 0.08);
      for (let s = 0; s < 6; s += 1) {
        fill(ctx, stairX + s * 12, ground - 18 - s * 13, 13, 4, style.trim);
      }
    };

    ctx.save();
    ctx.globalAlpha = fade;
    ctx.translate(shift, 0);
    const offset = ((game.distance * 0.12) % period + period) % period;
    for (let copy = -1; copy <= 1; copy += 1) {
      let bx = -offset + copy * period + 28;
      for (let index = 0; index < widths.length; index += 1) {
        drawTownhouse(bx, widths[index], palettes[index], index);
        // 相邻楼之间的共用承重墙与连廊横梁
        fill(ctx, bx + widths[index] - 3, ground - 244 - (index % 2) * 22, 6, 240 + (index % 2) * 22, palettes[index].trim);
        bx += widths[index];
      }
    }
    ctx.restore();
  }

  function drawBloodMoon(ctx, game) {
    const event = game.event;
    if (!event || event.type !== 'bloodMoon') return;
    const phase = eventPhase(event);
    if (phase.alpha <= 0.01) return;
    const view = game.view;
    const radius = Math.max(46, Math.min(74, game.groundY * 0.135));
    const cx =
      view.width * 0.79 +
      (1 - phase.ease) * view.width * 0.9 +
      phase.exit * view.width * 0.12;
    const cy = Math.max(radius + 36, game.groundY * 0.23) - phase.ease * 5;
    const block = Math.max(3, Math.round(radius / 16));
    ctx.save();
    ctx.globalAlpha = phase.alpha;
    squareGlow(ctx, cx, cy, radius * 3, '#9d1f30');
    pixelDisc(ctx, cx, cy, radius * 1.08, '#3b0b15', block);
    pixelDisc(ctx, cx, cy, radius, '#a52a36', block);
    pixelDisc(ctx, cx - radius * 0.08, cy - radius * 0.06, radius * 0.9, '#d24a4b', block);
    pixelDisc(ctx, cx - radius * 0.22, cy - radius * 0.18, radius * 0.56, '#ee7263', block);
    ctx.globalAlpha = phase.alpha * 0.62;
    fill(ctx, cx - radius * 0.58, cy - radius * 0.26, block * 1.6, block * 1.2, '#74202b');
    fill(ctx, cx + radius * 0.28, cy + radius * 0.1, block * 1.4, block, '#74202b');
    fill(ctx, cx - radius * 0.14, cy + radius * 0.42, block, block, '#74202b');
    fill(ctx, cx + radius * 0.08, cy - radius * 0.54, block, block, '#8c2a33');
    ctx.globalAlpha = phase.alpha * 0.8;
    for (let i = 0; i < 5; i += 1) {
      const sx = cx - radius * 1.45 - i * block * 2.1;
      const sy = cy + radius * (0.62 - i * 0.13) + Math.sin(game.logicalClock * 2 + i) * 3;
      fill(ctx, sx - block, sy, block * 2.4, block * 0.55, '#d9786e');
      fill(ctx, sx - block * 1.6, sy - block * 0.6, block * 0.55, block * 0.55, '#d9786e');
      fill(ctx, sx + block * 0.5, sy - block * 0.7, block * 0.55, block * 0.55, '#d9786e');
    }
    ctx.restore();
  }

  function drawFleshEye(ctx, game) {
    const boss = game.boss && game.boss.final ? game.boss : null;
    const pos = boss
      ? game.getBossPosition(boss)
      : {
          x: game.view.width * 0.68,
          y: game.groundY * 0.36,
        };
    const view = game.view;
    const groundY = game.groundY;
    const t = game.logicalClock;
    const radius = Math.min(groundY * 0.26, view.width * 0.18);
    const block = Math.max(3, Math.round(radius / 21));
    const cx = Math.round(pos.x);
    const cy = Math.round(pos.y);

    ctx.save();
    squareGlow(ctx, cx, cy, radius * 2.8, '#7d1227');

    // 方块触须与血管从眼球向远处延伸
    for (let i = 0; i < 16; i += 1) {
      const a = (i / 16) * TAU + Math.sin(t * 0.22 + i) * 0.07;
      for (let s = 1; s <= 6; s += 1) {
        const wave = Math.sin(t * 0.8 + i * 1.6 + s * 0.7) * radius * 0.045;
        const rr = radius * (1.02 + s * 0.07);
        ctx.globalAlpha = 0.3 + s * 0.055;
        fill(
          ctx,
          cx + Math.cos(a) * rr + wave,
          cy + Math.sin(a) * rr + wave * 0.5,
          block * 1.5,
          block * 1.5,
          i % 2 === 0 ? '#8a2338' : '#5b1324',
        );
      }
    }
    ctx.globalAlpha = 1;

    pixelDisc(ctx, cx, cy, radius * 1.15, '#230710', block);
    pixelDisc(ctx, cx, cy, radius * 1.06, '#4b101d', block);
    pixelDisc(ctx, cx, cy, radius, '#c88476', block);
    pixelDisc(ctx, cx - block, cy - block, radius * 0.95, '#dfa696', block);
    pixelDisc(ctx, cx - radius * 0.16, cy - radius * 0.14, radius * 0.72, '#eec1ae', block);

    // 方块血管
    ctx.globalAlpha = 0.62;
    for (let i = 0; i < 14; i += 1) {
      const a = (i / 14) * TAU + 0.17;
      for (let s = 0; s < 5; s += 1) {
        const rr = radius * (0.99 - s * 0.105);
        fill(
          ctx,
          cx + Math.cos(a + Math.sin(s * 1.7 + i) * 0.12) * rr - block * 0.5,
          cy + Math.sin(a + Math.sin(s * 1.3 + i) * 0.12) * rr - block * 0.5,
          block * 0.6,
          block * 0.6,
          '#7d2135',
        );
      }
    }
    ctx.globalAlpha = 1;

    pixelDisc(ctx, cx, cy, radius * 0.49, '#8f1629', block);
    pixelDisc(ctx, cx, cy, radius * 0.43, '#ec563e', block);
    pixelDisc(ctx, cx - radius * 0.04, cy - radius * 0.04, radius * 0.34, '#ffb45d', block);

    const lookX = clamp((game.dinoX - cx) / view.width, -1, 1) * radius * 0.13;
    const lookY = clamp((game.groundY - cy) / view.height, -1, 1) * radius * 0.05;
    ctx.fillStyle = '#080305';
    for (let y = -radius * 0.34; y < radius * 0.34; y += block) {
      const mid = y + block / 2;
      const half = radius * 0.135 * Math.sqrt(Math.max(0.08, 1 - (mid / (radius * 0.36)) ** 2));
      ctx.fillRect(
        Math.round(cx + lookX - half),
        Math.round(cy + lookY + y),
        Math.max(block, Math.round(half * 2)),
        Math.ceil(Math.min(block, radius * 0.34 - y)),
      );
    }
    fill(ctx, cx + lookX - radius * 0.075, cy + lookY - radius * 0.2, block, block, 'rgba(255,244,228,.86)');

    // 上下眼睑：阶梯状方块
    ctx.fillStyle = '#240711';
    for (let i = -10; i <= 10; i += 1) {
      const nx = (i / 10) * radius;
      const topY = cy - Math.sqrt(Math.max(0, radius * radius - nx * nx));
      const thickness = radius * (0.14 + 0.09 * Math.cos((i / 10) * Math.PI * 0.5));
      ctx.fillRect(Math.round(cx + nx - block), Math.round(topY - block), block * 2, Math.ceil(thickness));
      const bottomY = cy + Math.sqrt(Math.max(0, radius * radius - nx * nx));
      if (Math.abs(i) < 8) {
        ctx.fillRect(
          Math.round(cx + nx - block),
          Math.round(bottomY - thickness * 0.45),
          block * 2,
          Math.ceil(thickness * 0.55),
        );
      }
    }
    ctx.restore();
  }

  function drawParallax(ctx, game) {
    const event = game.event;
    if (event && event.type === 'bloodMoon') drawBloodMoon(ctx, game);
    else drawMoon(ctx, game);
    if (event && event.type === 'lowGravity') drawGreenPlanet(ctx, game);
    if (game.finalBossSpawned) drawFleshEye(ctx, game);

    // 五层由浅到深的远山，越远视差越慢
    drawRidge(ctx, game, game.groundY - 12, 115, 430, 0.014, 'rgba(22, 30, 45, 0.4)');
    drawRidge(ctx, game, game.groundY - 9, 88, 335, 0.028, 'rgba(23, 32, 48, 0.58)');
    drawRidge(ctx, game, game.groundY - 6, 62, 255, 0.05, 'rgba(17, 24, 37, 0.76)');
    drawRidge(ctx, game, game.groundY - 4, 38, 170, 0.08, 'rgba(13, 19, 29, 0.9)');
    drawRidge(ctx, game, game.groundY - 2, 19, 118, 0.12, 'rgba(9, 13, 20, 0.96)');
    if (event && event.type === 'sea') drawSeaBackdrop(ctx, game);
    if (event && event.type === 'house') drawHouseInterior(ctx, game);
    if (event && event.type === 'city') drawCitySkyline(ctx, game);
  }

  function drawEventBackdrop(ctx, game) {
    if (game.event && game.event.type === 'bloodMoon') {
      const phase = eventPhase(game.event);
      ctx.save();
      ctx.fillStyle = `rgba(108, 8, 22, ${(0.14 * phase.alpha).toFixed(3)})`;
      ctx.fillRect(0, 0, game.view.width, game.view.height);
      ctx.restore();
    }
    if (game.event && game.event.type === 'earthquake' && !game.event.leaving && !(game.event.warning > 0)) {
      ctx.save();
      for (let i = 0; i < 8; i += 1) {
        let x = (i * 137 - game.distance * 0.6) % (game.view.width + 140);
        if (x < -120) x += game.view.width + 140;
        const gy = game.getGroundYAt(x);
        const crack = i % 2 === 0 ? '#05070b' : 'rgba(255,56,82,0.72)';
        fill(ctx, x, gy - 2, 26, 3, crack);
        fill(ctx, x + 18, gy - 8, 4, 8, crack);
        fill(ctx, x + 26, gy + 1, 22, 3, crack);
        fill(ctx, x + 42, gy - 6, 3, 8, crack);
        fill(ctx, x - 18, gy + 1, 20, 2, crack);
      }
      ctx.restore();
    }
    if (!game.ghosts.length) return;
    const alpha = eventPhase(game.event).alpha;
    if (alpha <= 0.01) return;
    for (const ghost of game.ghosts) {
      const x = ghost.x;
      const y = 30 + ghost.yRatio * Math.max(80, game.groundY - 150) + Math.sin(game.logicalClock * 1.4 + ghost.phase) * 8;
      const scale = ghost.scale;
      const ghostAlpha = ghost.alpha * alpha * (0.7 + 0.3 * Math.sin(game.logicalClock * 1.7 + ghost.phase));
      ctx.save();
      ctx.translate(Math.round(x), Math.round(y));
      ctx.scale(scale, scale);
      ctx.globalAlpha = ghostAlpha;
      fill(ctx, -16, -24, 32, 14, '#b7d8dd');
      fill(ctx, -20, -10, 40, 18, '#b7d8dd');
      fill(ctx, -12, -30, 24, 8, '#d5eaec');
      for (let i = 0; i < 4; i += 1) {
        fill(ctx, -20 + i * 10, 8, 7, i % 2 === 0 ? 10 : 16, '#b7d8dd');
      }
      fill(ctx, -15, -12, 7, 8, '#b7d8dd');
      fill(ctx, 8, -12, 7, 8, '#b7d8dd');
      fill(ctx, -12, -16, 4, 6, 'rgba(10,16,22,.86)');
      fill(ctx, 8, -16, 4, 6, 'rgba(10,16,22,.86)');
      fill(ctx, -5, -2, 10, 4, 'rgba(10,16,22,.8)');
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  // ── 像素 Boss：只使用矩形、阶梯圆盘与方形多边形 ───────────────────────

  function drawBoss(ctx, game) {
    const boss = game.boss;
    if (!boss || boss.final) return;
    const t = game.logicalClock;
    const pos = game.getBossPosition(boss);

    if (boss.type === 'megalophobia') {
      const bx = Math.round(pos.x);
      const baseY = game.groundY - 4;
      const height = game.groundY * 0.78;
      const bw = height * 0.22;
      ctx.save();
      ctx.globalAlpha = 0.88;
      squareGlow(ctx, bx, baseY - height * 0.58, height * 0.95, '#05090e');
      fill(ctx, bx - bw * 0.54, baseY - height * 0.63, bw * 0.27, height * 0.63, '#0a1018');
      fill(ctx, bx + bw * 0.25, baseY - height * 0.63, bw * 0.27, height * 0.63, '#0a1018');
      fill(ctx, bx - bw * 0.72, baseY - 10, bw * 0.42, 10, '#070b11');
      fill(ctx, bx + bw * 0.3, baseY - 10, bw * 0.42, 10, '#070b11');
      poly(
        ctx,
        [
          [bx - bw * 0.58, baseY - height * 0.58],
          [bx - bw * 0.44, baseY - height * 0.88],
          [bx - bw * 0.2, baseY - height * 0.97],
          [bx + bw * 0.2, baseY - height * 0.97],
          [bx + bw * 0.44, baseY - height * 0.88],
          [bx + bw * 0.58, baseY - height * 0.58],
        ],
        '#0c141e',
      );
      fill(ctx, bx - bw * 1.02, baseY - height * 0.89, bw * 0.22, height * 0.54, '#080e15');
      fill(ctx, bx + bw * 0.8, baseY - height * 0.89, bw * 0.22, height * 0.54, '#080e15');
      fill(ctx, bx - bw * 1.12, baseY - height * 0.38, bw * 0.32, height * 0.12, '#080e15');
      fill(ctx, bx + bw * 0.8, baseY - height * 0.38, bw * 0.32, height * 0.12, '#080e15');
      fill(ctx, bx - bw * 0.28, baseY - height * 1.08, bw * 0.56, height * 0.12, '#0b121b');
      fill(ctx, bx - bw * 0.34, baseY - height * 1.13, bw * 0.08, height * 0.06, '#080d14');
      fill(ctx, bx + bw * 0.26, baseY - height * 1.13, bw * 0.08, height * 0.06, '#080d14');
      fill(ctx, bx - bw * 0.2, baseY - height * 1.02, bw * 0.1, height * 0.018, '#dbe7ef');
      fill(ctx, bx + bw * 0.1, baseY - height * 1.02, bw * 0.1, height * 0.018, '#dbe7ef');
      for (let i = 0; i < 6; i += 1) {
        fill(ctx, 0, game.groundY - 22 - i * 8, game.view.width, 5, 'rgba(11,18,28,0.08)');
      }
      ctx.restore();
      return;
    }

    ctx.save();
    ctx.translate(Math.round(pos.x), Math.round(pos.y));

    if (boss.type === 'giantWorm') {
      // 巨型蠕虫：一列随时间起伏的粗壮体节，头部带颚牙。
      squareGlow(ctx, 0, 0, 230, '#8a5b2e');
      const segments = 8;
      for (let i = 0; i < segments; i += 1) {
        const sx = 100 - i * 30;
        const sy = Math.sin(t * 4.2 - i * 0.72) * 34 - i * 2;
        const r = 34 - i * 2.2;
        fill(ctx, sx - r, sy - r, r * 2, r * 2, i === 0 ? '#cf8f4b' : i % 2 ? '#9c6534' : '#b77a3e');
        fill(ctx, sx - r * 0.62, sy - r * 0.62, r * 0.7, r * 0.45, '#e6b576');
        fill(ctx, sx - r * 0.4, sy + r * 0.22, r * 0.8, 4, '#5d371c');
        if (i === 0) {
          fill(ctx, sx - 22, sy - 20, 14, 14, '#ff3856');
          fill(ctx, sx + 10, sy - 20, 14, 14, '#ff3856');
          fill(ctx, sx - 27, sy - 5, 15, 9, '#f4f2ec');
          fill(ctx, sx + 15, sy - 5, 15, 9, '#f4f2ec');
        }
      }
      ctx.restore();
      return;
    }
    if (boss.type === 'demonSummoner') {
      // 恶魔召唤师：带角兜帽、紫色法球与悬浮符环，会不断召唤独立血量仆从。
      squareGlow(ctx, 0, 0, 220, '#6e35b8');
      poly(ctx, [[-58, 74], [-34, -42], [0, -78], [34, -42], [58, 74]], '#221338');
      fill(ctx, -42, -34, 84, 66, '#3d2260');
      fill(ctx, -34, -24, 68, 46, '#0d0818');
      fill(ctx, -18, -8, 11, 11, '#ff4d72');
      fill(ctx, 7, -8, 11, 11, '#ff4d72');
      poly(ctx, [[-34, -38], [-66, -88], [-24, -58]], '#6f438f');
      poly(ctx, [[34, -38], [66, -88], [24, -58]], '#6f438f');
      fill(ctx, -10, 22, 20, 34, '#5a3285');
      pixelDisc(ctx, 0, 4, 13, '#d9b8ff');
      pixelDisc(ctx, 0, 4, 7, '#fff2ff');
      ctx.strokeStyle = '#b78cff';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(0, 0, 86 + Math.sin(t * 3) * 5, 24, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      return;
    }
    if (boss.type === 'skull') {
      ctx.rotate(Math.sin(t * 1.1) * 0.05);
      squareGlow(ctx, 0, 0, 210, '#b52d2d');
      fill(ctx, -42, -30, 84, 48, '#c7c1b2');
      fill(ctx, -46, -22, 10, 30, '#a8a292');
      fill(ctx, 36, -22, 10, 30, '#a8a292');
      fill(ctx, -28, 16, 56, 20, '#b3ad9f');
      fill(ctx, -48, -34, 12, 10, '#d6d0c2');
      fill(ctx, 36, -34, 12, 10, '#d6d0c2');
      fill(ctx, -28, -16, 22, 21, '#1b2028');
      fill(ctx, 6, -16, 22, 21, '#1b2028');
      fill(ctx, -20, -7, 7, 7, '#ff4e3e');
      fill(ctx, 13, -7, 7, 7, '#ff4e3e');
      fill(ctx, -4, 4, 8, 9, '#232831');
      for (let x = -20; x <= 14; x += 9) fill(ctx, x, 20, 4, 16, '#272b32');
      fill(ctx, -38, 22, 8, 8, '#c7c1b2');
      fill(ctx, 30, 22, 8, 8, '#c7c1b2');
    } else if (boss.type === 'ufo') {
      squareGlow(ctx, 0, 4, 200, '#3cb9a0');
      fill(ctx, -58, 2, 116, 11, '#4d5e6e');
      fill(ctx, -46, -6, 92, 12, '#7f93a4');
      fill(ctx, -30, -16, 60, 12, '#9bb0c1');
      pixelDisc(ctx, 0, -17, 21, '#5ed9ec', 4);
      pixelDisc(ctx, -4, -21, 11, '#a9f2fb', 4);
      fill(ctx, -34, -24, 8, 8, '#7a8e9f');
      fill(ctx, 26, -24, 8, 8, '#7a8e9f');
      const lamp = Math.floor(t * 4) % 5;
      for (let i = -2; i <= 2; i += 1) {
        fill(ctx, i * 19 - 5, 12, 10, 6, i + 2 === lamp ? '#ffe071' : '#253544');
      }
      fill(ctx, -5, -42, 10, 8, '#7f93a4');
      fill(ctx, -10, -48, 20, 7, '#5ed9ec');
      fill(ctx, -58, 13, 20, 4, '#33414e');
      fill(ctx, 38, 13, 20, 4, '#33414e');
    } else if (boss.type === 'moonLord') {
      ctx.rotate(Math.sin(t * 0.7) * 0.06);
      squareGlow(ctx, 0, 0, 220, '#3da388');
      for (let i = -2; i <= 2; i += 1) {
        for (let k = 0; k < 6; k += 1) {
          const wobble = Math.round(Math.sin(t * 1.7 + i * 1.3 + k * 0.6) * 5);
          fill(
            ctx,
            i * 16 - 5 + wobble,
            34 + k * 9,
            10,
            8,
            (i + k) % 2 === 0 ? '#45ae92' : '#2d7b6f',
          );
        }
      }
      pixelDisc(ctx, 0, 4, 45, '#255d56', 4);
      pixelDisc(ctx, -5, 0, 39, '#6bd3af', 4);
      pixelDisc(ctx, -10, -7, 25, '#8ee5c0', 4);
      fill(ctx, -27, -16, 12, 9, '#173f3e');
      fill(ctx, 13, -16, 12, 9, '#173f3e');
      fill(ctx, -30, -2, 7, 7, '#357d6d');
      fill(ctx, 23, 2, 7, 7, '#357d6d');
      fill(ctx, -16, -6, 32, 22, '#f4f2ec');
      fill(ctx, -10, -2, 20, 14, '#a45dff');
      fill(ctx, -4, -3, 7, 16, '#10211f');
      fill(ctx, -22, 25, 44, 5, '#1d4b45');
    } else if (boss.type === 'blackSabbath') {
      squareGlow(ctx, 0, 0, 230, '#ad6b1f');
      ctx.save();
      ctx.rotate(Math.sin(t * 0.35) * 0.06);
      for (let i = 0; i < 12; i += 1) {
        const a = (i / 12) * TAU + t * 0.12;
        const rx = Math.cos(a) * 63;
        const ry = Math.sin(a) * 63;
        fill(ctx, rx - 4, ry - 6, 8, 12, i % 2 === 0 ? '#ffae42' : '#9c5b19');
      }
      pixelDisc(ctx, 0, 0, 50, '#ffb347', 4);
      pixelDisc(ctx, 0, 0, 41, '#07070a', 4);
      pixelDisc(ctx, 0, 0, 27, '#111016', 4);
      ctx.restore();
      fill(ctx, -5, 8, 10, 54, '#ffad42');
      fill(ctx, -26, 25, 52, 10, '#ffad42');
      fill(ctx, -15, -10, 6, 6, '#ffd47c');
      fill(ctx, 9, -10, 6, 6, '#ffd47c');
      fill(ctx, -4, 1, 8, 8, '#050507');
    } else if (boss.type === 'eyeOfGod') {
      squareGlow(ctx, 0, 0, 220, '#b99343');
      const pulse = Math.floor(t * 3) % 2;
      fill(ctx, -60, -60, 120, 120, '#d6b25d');
      fill(ctx, -52, -52, 104, 104, '#18202b');
      fill(ctx, -44, -44, 88, 88, '#efcf7d');
      fill(ctx, -36, -36, 72, 72, '#1b222c');
      for (let i = 0; i < 4; i += 1) {
        const a = t * 0.28 + i * (TAU / 4);
        const ex = Math.round(Math.cos(a) * 47);
        const ey = Math.round(Math.sin(a) * 47);
        fill(ctx, ex - 9, ey - 7, 18, 14, '#f4f2ec');
        fill(ctx, ex - 3, ey - 3, 6, 6, '#1a1a1f');
        fill(ctx, ex - 12, ey - 12, 24, 2, pulse ? '#ffe59a' : '#8d6d2a');
      }
      fill(ctx, -38, -8, 12, 16, '#f4f2ec');
      fill(ctx, 26, -8, 12, 16, '#f4f2ec');
      fill(ctx, -28, -14, 56, 28, '#f4f2ec');
      fill(ctx, -32, -6, 8, 12, '#f4f2ec');
      fill(ctx, 24, -6, 8, 12, '#f4f2ec');
      fill(ctx, -11, -11, 22, 22, '#e8bd58');
      fill(ctx, -5, -9, 10, 18, '#15110c');
      fill(ctx, -8, -9, 3, 3, '#fff6d6');
      fill(ctx, -72, -4, 12, 8, '#e8bd58');
      fill(ctx, 60, -4, 12, 8, '#e8bd58');
    } else if (boss.type === 'skyTrumpet') {
      squareGlow(ctx, 0, -26, 200, '#9b7b35');
      fill(ctx, -74, -42, 148, 20, '#27313e');
      fill(ctx, -58, -56, 48, 16, '#343f4e');
      fill(ctx, 10, -58, 50, 18, '#343f4e');
      fill(ctx, -38, -36, 90, 16, '#222b36');
      fill(ctx, -62, -28, 26, 12, '#2e3845');
      fill(ctx, 38, -28, 26, 12, '#2e3845');
      ctx.save();
      ctx.rotate(-0.18 + Math.sin(t * 1.4) * 0.035);
      fill(ctx, -13, -22, 26, 12, '#a97924');
      poly(ctx, [[-13, -10], [13, -10], [31, 46], [-31, 46]], '#e6b64a');
      fill(ctx, -27, 44, 54, 12, '#ffd978');
      fill(ctx, -11, 6, 22, 5, '#8f6520');
      fill(ctx, -17, 23, 34, 5, '#8f6520');
      fill(ctx, -22, 39, 44, 4, '#ffe7a3');
      ctx.restore();
      for (let i = 0; i < 3; i += 1) {
        const pulse = (t * 0.65 + i * 0.31) % 1;
        ctx.globalAlpha = (1 - pulse) * 0.5;
        ctx.strokeStyle = '#f3c76b';
        ctx.lineWidth = 3;
        const side = 40 + pulse * 58;
        ctx.strokeRect(Math.round(-side), Math.round(50 - side * 0.2), Math.round(side * 2), Math.round(side * 0.72));
      }
      ctx.globalAlpha = 1;
    } else if (boss.type === 'deathLaser') {
      squareGlow(ctx, 0, 0, 230, '#a51d3c');
      fill(ctx, -56, -18, 112, 16, '#242d3c');
      fill(ctx, -42, -28, 84, 12, '#445267');
      fill(ctx, -24, -38, 48, 14, '#7b8ea3');
      fill(ctx, -44, -6, 16, 10, '#1a202b');
      fill(ctx, 28, -6, 16, 10, '#1a202b');
      fill(ctx, -16, -8, 32, 34, '#202838');
      fill(ctx, -10, -2, 20, 20, '#ff3856');
      fill(ctx, -5, 2, 10, 11, '#fff0f2');
      fill(ctx, -2, -26, 4, 10, '#ffd35c');
      fill(ctx, -34, 26, 8, 4, '#ff3856');
      fill(ctx, 26, 26, 8, 4, '#ff3856');
    } else if (boss.type === 'colossus') {
      squareGlow(ctx, 0, 10, 320, '#5a3e9e');
      fill(ctx, -38, -6, 76, 78, '#2a1f42');
      fill(ctx, -28, 4, 56, 56, '#392953');
      fill(ctx, -30, -64, 60, 54, '#5d4780');
      fill(ctx, -22, -55, 16, 14, '#15101f');
      fill(ctx, 6, -55, 16, 14, '#15101f');
      fill(ctx, -16, -50, 6, 6, '#ff3856');
      fill(ctx, 10, -50, 6, 6, '#ff3856');
      fill(ctx, -14, -34, 28, 6, '#1b1327');
      fill(ctx, -112, 0, 44, 46, '#46355f');
      fill(ctx, 68, 0, 44, 46, '#46355f');
      fill(ctx, -119, 8, 12, 30, '#2d2145');
      fill(ctx, 107, 8, 12, 30, '#2d2145');
      fill(ctx, -124, 30, 18, 12, '#6f57a0');
      fill(ctx, 106, 30, 18, 12, '#6f57a0');
      const parts = boss.parts || {};
      const drawPartBar = (cx, cy, width, part) => {
        fill(ctx, cx - width / 2 - 1, cy - 1, width + 2, 5, '#120e1c');
        fill(ctx, cx - width / 2, cy, Math.round(width * clamp((part?.hp || 0) / Math.max(1, part?.maxHp || 1), 0, 1)), 3, '#b99aff');
      };
      drawPartBar(0, -78, 60, parts.head);
      drawPartBar(-92, -12, 46, parts.leftHand);
      drawPartBar(92, -12, 46, parts.rightHand);
    } else if (boss.type === 'mothQueen') {
      squareGlow(ctx, 0, 0, 260, '#8e244d');
      const flap = 0.78 + Math.sin(t * 9) * 0.16;
      poly(ctx, [[-10, -8], [-82 * flap, -48], [-64 * flap, 8], [-16, 20]], '#d94f83');
      poly(ctx, [[10, -8], [82 * flap, -48], [64 * flap, 8], [16, 20]], '#d94f83');
      poly(ctx, [[-16, -4], [-66 * flap, -34], [-54 * flap, 2], [-18, 12]], '#ff9dc1');
      poly(ctx, [[16, -4], [66 * flap, -34], [54 * flap, 2], [18, 12]], '#ff9dc1');
      fill(ctx, -15, -24, 30, 56, '#2d1726');
      fill(ctx, -11, -18, 22, 42, '#ffb1ce');
      fill(ctx, -17, -48, 34, 28, '#3c2034');
      fill(ctx, -11, -42, 8, 8, '#ffe36e');
      fill(ctx, 3, -42, 8, 8, '#ffe36e');
      fill(ctx, -12, -27, 24, 3, '#1a0c16');
      fill(ctx, -22, -56, 7, 13, '#ffd35c');
      fill(ctx, -4, -62, 8, 12, '#ffd35c');
      fill(ctx, 15, -56, 7, 13, '#ffd35c');
      fill(ctx, -28, -49, 56, 5, '#ffd35c');
      fill(ctx, -3, 28, 6, 24, '#ff9dc1');
    } else if (boss.type === 'aegisWarden') {
      squareGlow(ctx, 0, 0, 250, '#2d6d9a');
      fill(ctx, -38, -12, 76, 78, '#1d344a');
      fill(ctx, -29, -2, 58, 56, '#2a4e6d');
      fill(ctx, -28, -62, 56, 52, '#365f80');
      fill(ctx, -21, -54, 42, 24, '#152738');
      fill(ctx, -14, -46, 8, 7, '#8fffe0');
      fill(ctx, 6, -46, 8, 7, '#8fffe0');
      fill(ctx, -10, -31, 20, 4, '#0f1d2b');
      poly(ctx, [[-68, -34], [-8, -44], [4, 50], [-54, 62], [-84, 16]], '#2c597b');
      poly(ctx, [[-58, -22], [-18, -30], [-8, 40], [-48, 48], [-64, 16]], '#8fd6ff');
      fill(ctx, -40, -8, 12, 30, '#d9f4ff');
      fill(ctx, -44, 16, 30, 6, '#5f8ca8');
      fill(ctx, 30, 12, 12, 32, '#294761');
      fill(ctx, 24, 38, 24, 12, '#3f6a8c');
      if (boss.aegisShield > 0) {
        ctx.save();
        ctx.globalAlpha = 0.72;
        ctx.strokeStyle = '#b7ecff';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.arc(0, -2, 92 + Math.sin(t * 8) * 3, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 0.24;
        ctx.fillStyle = '#8fd6ff';
        ctx.beginPath();
        ctx.arc(0, -2, 88, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
    ctx.restore();
  }

  function drawBossBar(ctx, game) {
    const boss = game.boss;
    if (!boss) return;
    const view = game.view;
    const mobile = view.width < 640;
    const width = Math.min(mobile ? view.width * 0.68 : 310 + boss.level * 28, 390);
    const x = (view.width - width) / 2;
    const labelY = mobile ? game.groundY + 16 : 20;
    const barY = labelY + 7;
    const ratio = clamp(boss.hp / boss.maxHp, 0, 1);
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.font = mobile
      ? '700 10px "Segoe UI", "Microsoft YaHei", sans-serif'
      : '700 11px "Segoe UI", "Microsoft YaHei", sans-serif';
    ctx.fillStyle = boss.final ? '#ff9ba8' : '#f4f2ec';
    const incoming = (boss.enter ?? 1) < 1 ? 'INCOMING · ' : '';
    const label = mobile
      ? `${incoming}${boss.name} · LV.${boss.level}`
      : `${incoming}${boss.name} · LV.${boss.level} · ATK ${boss.damage}`;
    ctx.fillText(label, view.width / 2, labelY);
    fill(ctx, x - 2, barY - 2, width + 4, 9, 'rgba(8, 11, 16, 0.8)');
    fill(ctx, x, barY, width, 5, 'rgba(244, 242, 236, 0.18)');
    fill(ctx, x, barY, width * ratio, 5, boss.color);
    for (let i = 1; i < 8; i += 1) {
      fill(ctx, x + (width * i) / 8, barY, 2, 5, 'rgba(8, 11, 16, 0.65)');
    }
    ctx.restore();
  }

  // ── 障碍：车辆、墓碑、雪糕筒、大坑 ───────────────────────────────────

  function drawObstacle(ctx, game, obstacle, top) {
    const x = obstacle.x;
    const w = obstacle.width;
    const h = obstacle.height;

    if (obstacle.type === 'pit') {
      const gy = game.getGroundYAt(obstacle.x + obstacle.width / 2);
      fill(ctx, x - 3, gy - 8, w + 6, game.view.height - gy + 14, '#05070a');
      fill(ctx, x + 2, gy - 12, w - 4, 6, '#131b24');
      fill(ctx, x + 8, gy - 16, w - 16, 4, '#0a0f16');
      fill(ctx, x - 4, gy - 3, 10, 22, '#3d342e');
      fill(ctx, x + w - 6, gy - 3, 10, 22, '#3d342e');
      fill(ctx, x + 12, gy - 17, 8, 4, '#4a4038');
      fill(ctx, x + w - 24, gy - 15, 10, 3, '#4a4038');
      fill(ctx, x + w * 0.35, gy + 6, 8, 3, '#101720');
      fill(ctx, x + w * 0.6, gy + 14, 6, 3, '#101720');
      return;
    }

    if (obstacle.type === 'cone') {
      // 标准交通锥：宽底座 + 向上收窄的锥体 + 两条白色反光带。
      const cx = x + w / 2;
      fill(ctx, x + 1, top + h - 5, w - 2, 5, '#241f1c');
      fill(ctx, x + 3, top + h - 7, w - 6, 3, '#b95017');
      const rows = [
        [2, 4, '#ff8d2e'], [5, 6, '#f47620'], [8, 8, '#ff8d2e'], [11, 10, '#f47620'],
        [14, 12, '#fff1d8'], [17, 12, '#fff1d8'], [20, 14, '#f47620'], [23, 14, '#ff8d2e'],
        [26, 16, '#e8671b'], [29, 18, '#d85a16'],
      ];
      for (const [ry, rw, color] of rows) fill(ctx, Math.round(cx - rw / 2), top + ry, rw, 3, color);
      fill(ctx, Math.round(cx - 2), top + 3, 2, 8, 'rgba(255,225,180,0.5)');
      fill(ctx, Math.round(cx - 5), top + 20, 2, 5, 'rgba(255,225,180,0.32)');
      return;
    }

    if (obstacle.type === 'chair') {
      const wood = obstacle.variant === 1 ? '#6a4b37' : '#70432e';
      const light = obstacle.variant === 1 ? '#91684d' : '#986044';
      const dark = '#3b2419';
      fill(ctx, x + w - 12, top, 7, h * 0.62, dark);
      fill(ctx, x + w - 10, top + 2, 3, h * 0.54, light);
      fill(ctx, x + 3, top + 5, 6, h * 0.5, dark);
      fill(ctx, x + 5, top + 8, 2, h * 0.42, wood);
      fill(ctx, x + 4, top + h * 0.43, w - 6, 9, wood);
      fill(ctx, x + 6, top + h * 0.43, w - 10, 3, light);
      fill(ctx, x + 3, top + h * 0.54, 6, h * 0.46, dark);
      fill(ctx, x + w - 10, top + h * 0.54, 6, h * 0.46, dark);
      fill(ctx, x + 2, top + h - 4, 9, 4, '#2a1a13');
      fill(ctx, x + w - 11, top + h - 4, 9, 4, '#2a1a13');
      return;
    }

    if (obstacle.type === 'sofa') {
      const color = obstacle.variant === 1 ? '#4b6470' : '#743d49';
      const light = obstacle.variant === 1 ? '#658593' : '#965562';
      fill(ctx, x + 4, top + h - 5, 6, 5, '#291b1d');
      fill(ctx, x + w - 10, top + h - 5, 6, 5, '#291b1d');
      fill(ctx, x + 2, top + 8, w - 4, h - 10, color);
      fill(ctx, x + 7, top, w - 14, 15, light);
      fill(ctx, x + w * 0.34, top + 2, w * 0.3, 10, color);
      fill(ctx, x - 2, top + 10, 9, h - 13, light);
      fill(ctx, x + w - 7, top + 10, 9, h - 13, light);
      fill(ctx, x + 12, top + 15, w * 0.34, h - 19, light);
      fill(ctx, x + w * 0.52, top + 15, w * 0.34, h - 19, light);
      fill(ctx, x + w * 0.48, top + 17, 2, h - 22, 'rgba(20,12,16,0.35)');
      fill(ctx, x + 14, top + 17, 6, 3, 'rgba(255,255,255,0.16)');
      return;
    }

    if (obstacle.type === 'cabinet') {
      fill(ctx, x + 4, top + h - 5, 6, 5, '#2a1b14');
      fill(ctx, x + w - 9, top + h - 5, 6, 5, '#2a1b14');
      fill(ctx, x + 2, top + 2, w - 4, h - 5, '#523220');
      fill(ctx, x, top, w, 5, '#2e1c12');
      fill(ctx, x + 5, top + 8, w * 0.42, h - 16, '#6a442a');
      fill(ctx, x + w * 0.52, top + 8, w * 0.4, h - 16, '#6a442a');
      fill(ctx, x + 7, top + 12, w * 0.34, h * 0.32, '#40271b');
      fill(ctx, x + w * 0.57, top + 12, w * 0.3, h * 0.32, '#40271b');
      fill(ctx, x + w * 0.44, top + h * 0.46, 3, 8, '#d8aa58');
      fill(ctx, x + w * 0.56, top + h * 0.46, 3, 8, '#d8aa58');
      fill(ctx, x + w * 0.5, top + 7, 2, h - 14, '#2c1a12');
      return;
    }

    if (obstacle.type === 'table') {
      fill(ctx, x, top + 2, w, 10, '#7a5236');
      fill(ctx, x + 2, top + 3, w - 4, 3, '#a07753');
      fill(ctx, x + 3, top + 12, w - 6, 3, '#4e3222');
      fill(ctx, x + 4, top + 14, 6, h - 15, '#604029');
      fill(ctx, x + w - 10, top + 14, 6, h - 15, '#604029');
      fill(ctx, x + 8, top + 15, 3, h - 17, '#8c6447');
      fill(ctx, x + w - 11, top + 15, 3, h - 17, '#8c6447');
      fill(ctx, x + w * 0.24, top + 20, 6, h - 21, '#4c3224');
      fill(ctx, x + w * 0.7, top + 20, 6, h - 21, '#4c3224');
      fill(ctx, x + w * 0.12, top + 5, w * 0.2, 2, '#c19b77');
      return;
    }

    if (obstacle.type === 'grave' || obstacle.type === 'crossGrave') {
      const stone = obstacle.variant === 1 ? '#7d8790' : '#6f7882';
      const shade = '#4c545e';
      fill(ctx, x - 2, top + h - 5, w + 4, 5, shade);
      if (obstacle.type === 'crossGrave') {
        fill(ctx, x + w * 0.42, top + 2, Math.max(4, w * 0.16), h - 2, stone);
        fill(ctx, x + w * 0.14, top + h * 0.25, w * 0.72, h * 0.12, stone);
        fill(ctx, x + w * 0.42, top + 2, Math.max(2, w * 0.05), h - 2, shade);
        fill(ctx, x + w * 0.14, top + h * 0.25, w * 0.72, 2, shade);
      } else {
        fill(ctx, x + w * 0.12, top + 8, w * 0.76, h - 8, stone);
        fill(ctx, x + w * 0.2, top + 4, w * 0.6, 5, stone);
        fill(ctx, x + w * 0.3, top + 1, w * 0.4, 4, stone);
        fill(ctx, x + w * 0.22, top + 14, w * 0.56, 2, shade);
        fill(ctx, x + w * 0.22, top + 20, w * 0.4, 2, shade);
        fill(ctx, x + w * 0.22, top + 26, w * 0.48, 2, shade);
      }
      return;
    }

    const palette = ['#d85743', '#318ab2', '#d5a431', '#8264c7'];
    const body = palette[(obstacle.variant || 0) % palette.length];
    const baseY = top + h;
    const wheel = Math.max(5, Math.round(h * 0.24));
    const wheelY = baseY - wheel;
    fill(ctx, x + w * 0.1, wheelY, wheel, wheel, '#0c1016');
    fill(ctx, x + w * 0.76, wheelY, wheel, wheel, '#0c1016');
    fill(ctx, x + w * 0.1 + 2, wheelY + 2, Math.max(2, wheel - 4), Math.max(2, wheel - 4), '#68737e');
    fill(ctx, x + w * 0.76 + 2, wheelY + 2, Math.max(2, wheel - 4), Math.max(2, wheel - 4), '#68737e');

    if (obstacle.type === 'carTruck') {
      fill(ctx, x + 2, top + 10, w * 0.28, h - 16, body);
      fill(ctx, x + 7, top + 13, w * 0.18, h * 0.25, '#1a2a39');
      fill(ctx, x + w * 0.3, top + 5, w * 0.67, h - 10, '#a9b5c0');
      fill(ctx, x + w * 0.3, top + h - 14, w * 0.67, 4, body);
      fill(ctx, x + w * 0.34, top + 9, w * 0.56, 3, '#dbe3ea');
      fill(ctx, x + 2, top + h * 0.58, 4, 5, '#ffd56a');
    } else {
      const cabin =
        obstacle.type === 'carCompact'
          ? { x: x + w * 0.22, y: top + 2, w: w * 0.52, h: h * 0.42 }
          : obstacle.type === 'carVan'
            ? { x: x + w * 0.12, y: top + 2, w: w * 0.74, h: h * 0.55 }
            : { x: x + w * 0.26, y: top + 3, w: w * 0.46, h: h * 0.38 };
      fill(ctx, cabin.x, cabin.y, cabin.w, cabin.h, body);
      fill(ctx, cabin.x + 4, cabin.y + 4, cabin.w - 8, cabin.h * 0.55, 'rgba(150,220,245,0.72)');
      fill(ctx, cabin.x + cabin.w * 0.48, cabin.y + 4, 2, cabin.h * 0.55, '#1a2d3d');
      fill(ctx, x + 2, top + h * 0.42, w - 4, h * 0.4, body);
      fill(ctx, x + 2, top + h * 0.52, 5, 5, '#ffd56a');
      fill(ctx, x + w - 7, top + h * 0.52, 4, 5, '#7ed8f2');
      fill(ctx, x + w * 0.44, top + h * 0.42, w * 0.1, 3, '#1b2c3b');
    }
  }

  // ── 拾取物 ─────────────────────────────────────────────────────────────

  function drawPixelHeart(ctx, color, highlight) {
    fill(ctx, -10, -8, 8, 6, color);
    fill(ctx, 2, -8, 8, 6, color);
    fill(ctx, -12, -3, 24, 8, color);
    fill(ctx, -8, 5, 16, 5, color);
    fill(ctx, -4, 10, 8, 3, color);
    if (highlight) fill(ctx, -8, -6, 3, 3, highlight);
  }

  // 地图金币与击杀掉落金币共用同一枚像素金币图案。
  function drawCoinSprite(ctx, x = 0, y = 0, scale = 1) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    pixelDisc(ctx, 0, 1, 16, '#80500c', 3);
    pixelDisc(ctx, 0, 0, 15, '#f5b942', 3);
    pixelDisc(ctx, 0, 0, 12, '#ffd35c', 2);
    pixelDisc(ctx, -1, -1, 9, '#ffe98f', 2);
    poly(ctx, [[0, -7], [2, -2], [7, 0], [2, 2], [0, 7], [-2, 2], [-7, 0], [-2, -2]], '#c98918');
    poly(ctx, [[0, -5], [1, -1], [5, 0], [1, 1], [0, 5], [-1, 1], [-5, 0], [-1, -1]], '#fff6cc');
    fill(ctx, -2, -2, 4, 4, '#ffffff');
    fill(ctx, -11, -11, 6, 3, '#fff8d6');
    fill(ctx, -12, -8, 3, 4, '#ffe48a');
    fill(ctx, 7, 8, 4, 3, '#9e610c');
    fill(ctx, 11, -13, 2, 5, '#ffffff');
    fill(ctx, 9, -11, 6, 1, '#ffffff');
    ctx.restore();
  }

  function drawPickupAura(ctx, x, y, type, clock, phase = 0) {
    const pulse = 0.78 + 0.22 * Math.sin(clock * 4.2 + phase);
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    // 纯白掉落物光效：预渲染成光晕精灵后缩放复用，避免每个掉落物每帧新建径向渐变。
    if (!pickupGlowCanvas) {
      pickupGlowCanvas = document.createElement('canvas');
      pickupGlowCanvas.width = 96;
      pickupGlowCanvas.height = 96;
      const gc = pickupGlowCanvas.getContext('2d');
      const glow = gc.createRadialGradient(48, 48, 2, 48, 48, 46);
      glow.addColorStop(0, 'rgba(255,255,255,0.46)');
      glow.addColorStop(0.42, 'rgba(255,255,255,0.15)');
      glow.addColorStop(1, 'rgba(255,255,255,0)');
      gc.fillStyle = glow;
      gc.fillRect(0, 0, 96, 96);
    }
    const glowSize = 82 * pulse;
    ctx.drawImage(pickupGlowCanvas, x - glowSize / 2, y - glowSize / 2, glowSize, glowSize);
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    for (const [dx, dy] of [[-27, 0], [27, 0], [0, -27], [0, 27]]) {
      if (Math.sin(clock * 5 + phase + dx + dy) > -0.1) ctx.fillRect(x + dx - 1, y + dy - 1, 3, 3);
    }
    ctx.restore();
    // 只保留纯白呼吸光晕与闪点，不再给可拾取物添加白色像素勾边。
  }

  function drawPickups(ctx, game) {
    for (const pickup of game.pickups) {
      const phase = pickup.phase || 0;
      const bob = Math.sin(game.logicalClock * 3.3 + phase) * 7.5;
      const x = pickup.x;
      const y = pickup.y + bob;
      // 明显上下悬浮 + 绕竖轴旋转的伪 3D 翻转（保留一点侧边厚度，不缩成一条线）。
      const spin = Math.cos(game.logicalClock * 3.0 + phase * 0.7);
      const spinScale = (spin < 0 ? -1 : 1) * Math.max(0.24, Math.abs(spin));
      const pulse = 1 + 0.045 * Math.sin(game.logicalClock * 4 + phase);
      drawPickupAura(ctx, Math.round(x), Math.round(y), pickup.type, game.logicalClock, phase);
      ctx.save();
      ctx.translate(Math.round(x), Math.round(y));
      ctx.scale(spinScale * pulse, pulse);
      const glowColor =
        pickup.type === 'heal'
          ? 'rgba(255, 90, 110, 0.25)'
          : pickup.type === 'goldHeart'
            ? 'rgba(255, 210, 90, 0.26)'
            : pickup.type === 'holyCross'
              ? 'rgba(255, 245, 200, 0.34)'
              : pickup.type === 'knife'
                ? 'rgba(200, 220, 240, 0.22)'
                : pickup.type === 'laser'
                  ? 'rgba(110, 235, 255, 0.25)'
                  : pickup.type === 'shotgun'
                    ? 'rgba(255, 150, 80, 0.24)'
                    : pickup.type === 'rocket'
                      ? 'rgba(255, 95, 70, 0.26)'
                      : pickup.type === 'slowPill'
                        ? 'rgba(110, 200, 255, 0.25)'
                      : pickup.type === 'hastePill'
                          ? 'rgba(255, 205, 90, 0.28)'
                          : pickup.type === 'magnet'
                            ? 'rgba(255, 110, 140, 0.27)'
                            : pickup.type === 'shield'
                              ? 'rgba(130, 240, 255, 0.27)'
: pickup.type === 'syringe'
? 'rgba(180, 255, 235, 0.25)'
: pickup.type === 'coin'
? 'rgba(255, 215, 90, 0.32)'
: pickup.type === 'manhole'
? 'rgba(150, 200, 215, 0.24)'
: pickup.type === 'carKey'
? 'rgba(130, 240, 255, 0.28)'
: 'rgba(245, 185, 66, 0.26)';
      squareGlow(ctx, 0, 0, 70, glowColor);
      if (pickup.type === 'heal') {
        drawPixelHeart(ctx, '#ff5a6e', '#ffd6dc');
      } else if (pickup.type === 'goldHeart') {
        drawPixelHeart(ctx, '#ffd35c', '#fff6cf');
        fill(ctx, -2, -3, 4, 8, 'rgba(255,255,255,.38)');
      } else if (pickup.type === 'holyCross') {
        fill(ctx, -4, -17, 8, 34, '#fffdf4');
        fill(ctx, -15, -7, 30, 8, '#fffdf4');
        fill(ctx, -2, -14, 4, 28, '#ffe38a');
        fill(ctx, -12, -5, 24, 4, '#ffe38a');
        fill(ctx, -19, -15, 4, 4, '#ffffff');
        fill(ctx, 15, 9, 4, 4, '#ffffff');
      } else if (pickup.type === 'knife') {
        ctx.rotate(-0.65);
        poly(ctx, [[0, -18], [5, -3], [0, 2], [-5, -3]], '#d8e4ee');
        fill(ctx, -5, 1, 10, 4, '#2b323b');
        fill(ctx, -3, 5, 6, 10, '#a86d3f');
        fill(ctx, 0, -14, 2, 10, '#ffffff');
      } else if (pickup.type === 'laser') {
        fill(ctx, -13, -11, 8, 22, '#5ee7ff');
        fill(ctx, -11, -8, 4, 4, '#d6fffa');
        fill(ctx, -5, -8, 20, 16, '#1c4c59');
        fill(ctx, 6, -13, 10, 6, '#8fffe0');
        fill(ctx, 13, -11, 5, 4, '#d6fffa');
        fill(ctx, 4, 2, 5, 8, '#132c35');
        fill(ctx, -13, 5, 8, 4, '#bafff2');
      } else if (pickup.type === 'shotgun') {
        fill(ctx, -16, -9, 32, 12, '#8f5e2a');
        fill(ctx, 10, -7, 14, 4, '#4b5560');
        fill(ctx, 10, -2, 14, 4, '#4b5560');
        fill(ctx, -13, -6, 10, 4, '#e0a04a');
        fill(ctx, -5, 3, 5, 9, '#3b2b1d');
        fill(ctx, 19, -7, 5, 4, '#ff8a5c');
        fill(ctx, 19, -2, 5, 4, '#ffd35c');
        fill(ctx, -9, -18, 7, 14, '#c44735');
        fill(ctx, -9, -18, 7, 4, '#f5b942');
        fill(ctx, 2, -18, 7, 14, '#c44735');
        fill(ctx, 2, -18, 7, 4, '#f5b942');
      } else if (pickup.type === 'rocket') {
        ctx.rotate(-0.5);
        fill(ctx, -14, -7, 24, 14, '#506b54');
        fill(ctx, -6, -5, 14, 4, '#8aa18f');
        poly(ctx, [[10, -7], [21, 0], [10, 7]], '#d85743');
        fill(ctx, 14, -3, 6, 6, '#ffd35c');
        fill(ctx, -16, -8, 5, 6, '#3b4a40');
        fill(ctx, -16, 2, 5, 6, '#3b4a40');
        fill(ctx, -24, -3, 8, 6, '#ffb347');
        fill(ctx, -29, -2, 5, 4, '#ffe38a');
      } else if (pickup.type === 'slowPill') {
        ctx.rotate(-0.35);
        fill(ctx, -17, -8, 34, 16, '#3c9bd6');
        fill(ctx, -17, -8, 15, 16, '#8fffe0');
        fill(ctx, -13, -5, 6, 5, '#d9fffa');
        fill(ctx, 1, -9, 3, 18, '#183a4a');
        fill(ctx, 7, -4, 5, 4, '#d9f6ff');
        fill(ctx, -21, -4, 5, 3, '#7cc9ff');
        fill(ctx, -25, 2, 5, 3, '#7cc9ff');
      } else if (pickup.type === 'hastePill') {
        ctx.rotate(-0.35);
        fill(ctx, -17, -8, 34, 16, '#e67e2c');
        fill(ctx, -17, -8, 15, 16, '#ffe38a');
        fill(ctx, -13, -5, 6, 5, '#fff9e0');
        fill(ctx, 1, -9, 3, 18, '#5a2b1a');
        fill(ctx, 7, -4, 5, 4, '#fff3c4');
        fill(ctx, 17, -13, 4, 4, '#ffd35c');
        fill(ctx, 23, -7, 4, 4, '#ffd35c');
      } else if (pickup.type === 'magnet') {
        fill(ctx, -13, -15, 8, 23, '#e05258');
        fill(ctx, 5, -15, 8, 23, '#e05258');
        fill(ctx, -13, 2, 26, 9, '#e05258');
        fill(ctx, -16, -17, 11, 7, '#e8ecf1');
        fill(ctx, 5, -17, 11, 7, '#e8ecf1');
        fill(ctx, -8, -10, 5, 9, '#ff9aa3');
        fill(ctx, 4, -10, 4, 9, '#b8343c');
      } else if (pickup.type === 'shield') {
        fill(ctx, -11, -16, 22, 5, '#8fffe0');
        fill(ctx, -13, -11, 26, 14, '#5ee7ff');
        fill(ctx, -10, 3, 20, 6, '#5ee7ff');
        fill(ctx, -6, 9, 12, 4, '#8fffe0');
        fill(ctx, -3, -9, 6, 18, '#e5fffb');
        fill(ctx, -9, -4, 18, 5, '#e5fffb');
        fill(ctx, 6, -9, 4, 12, '#2395b3');
      } else if (pickup.type === 'syringe') {
        ctx.rotate(-0.72);
        fill(ctx, -15, -6, 26, 12, '#d7e4ec');
        fill(ctx, -11, -3, 16, 6, '#8fffe0');
        fill(ctx, -21, -3, 7, 6, '#7f8b96');
        fill(ctx, -25, -8, 5, 16, '#586570');
        fill(ctx, 10, -2, 13, 4, '#eef7ff');
        fill(ctx, 22, -1, 6, 2, '#8fffe0');
        fill(ctx, -7, -6, 3, 4, '#62717e');
        fill(ctx, 0, -6, 3, 4, '#62717e');
      } else if (pickup.type === 'whip') {
        ctx.save();
        ctx.rotate(-0.38);
        fill(ctx, -19, 5, 12, 9, '#6b4226');
        fill(ctx, -10, 7, 30, 4, '#8a5a32');
        fill(ctx, 15, -15, 4, 26, '#b87c42');
        fill(ctx, 15, -19, 14, 4, '#b87c42');
        fill(ctx, 25, -16, 4, 20, '#ffd35c');
        fill(ctx, 22, 1, 10, 4, '#d8e4ee');
        ctx.restore();
      } else if (pickup.type === 'highJump') {
        fill(ctx, -8, -15, 16, 26, '#58b778');
        fill(ctx, -5, -18, 10, 5, '#c98a55');
        fill(ctx, -12, 8, 24, 7, '#79d68f');
        fill(ctx, -3, -10, 6, 10, '#eafff0');
        fill(ctx, -9, -3, 18, 5, '#eafff0');
        fill(ctx, -11, -8, 9, 5, '#eafff0');
        fill(ctx, 2, -8, 9, 5, '#eafff0');
      } else if (pickup.type === 'arcane' || pickup.type === 'frost' || pickup.type === 'storm') {
        const color = pickup.type === 'arcane' ? '#c39bff' : pickup.type === 'frost' ? '#8fe6ff' : '#ffe66b';
        pixelDisc(ctx, 0, 0, 15, '#211b35', 2);
        pixelDisc(ctx, 0, 0, 11, color, 2);
        fill(ctx, -12, -17, 6, 6, '#ffffff');
        fill(ctx, 9, 10, 4, 4, color);
        fill(ctx, -8, 11, 3, 3, '#ffffff');
        poly(ctx, [[0, -8], [3, -3], [8, 0], [3, 3], [0, 8], [-3, 3], [-8, 0], [-3, -3]], pickup.type === 'storm' ? '#fff8cc' : color);
      } else if (pickup.type === 'boomerang') {
        ctx.save();
        ctx.rotate(-0.3 + Math.sin(game.logicalClock * 3 + phase) * 0.1);
        fill(ctx, -20, -3, 22, 6, '#6b4226');
        fill(ctx, 0, -17, 6, 26, '#6b4226');
        fill(ctx, -24, -12, 12, 5, '#ffd35c');
        fill(ctx, -16, -3, 16, 2, '#f4f2ec');
        fill(ctx, 2, -21, 5, 8, '#8fffe0');
        ctx.restore();
      } else if (pickup.type === 'teleport') {
        fill(ctx, -17, -2, 31, 5, '#6b4a2c');
        fill(ctx, 10, -10, 13, 21, '#c39bff');
        fill(ctx, 14, -6, 6, 11, '#8fd6ff');
        fill(ctx, 16, -3, 3, 4, '#ffffff');
        pixelDisc(ctx, -17, 0, 10, 'rgba(143,214,255,0.3)', 2);
        fill(ctx, 28, -17, 4, 10, '#d9b8ff');
        fill(ctx, 24, -13, 12, 3, '#d9b8ff');
      } else if (pickup.type === 'scoreSurge') {
        // 积分加速：白青色菱形能量核 + 上下双箭头，表示积分增长越来越快。
        poly(ctx, [[0, -18], [14, 0], [0, 18], [-14, 0]], '#f4f2ec');
        poly(ctx, [[0, -12], [8, 0], [0, 12], [-8, 0]], '#59c8ff');
        poly(ctx, [[0, -7], [4, 0], [0, 7], [-4, 0]], '#ffffff');
        fill(ctx, -22, -15, 8, 4, '#8fffe0');
        fill(ctx, -27, -19, 4, 8, '#8fffe0');
        fill(ctx, 15, 11, 8, 4, '#ffd35c');
        fill(ctx, 23, 7, 4, 8, '#ffd35c');
      } else if (pickup.type === 'coin') {
        drawCoinSprite(ctx, 0, 0, 1);
      } else if (pickup.type === 'manhole') {
        fill(ctx, -19, -19, 38, 38, '#56636f');
        fill(ctx, -15, -15, 30, 30, '#1b242c');
        for (let i = -10; i <= 10; i += 5) fill(ctx, i - 1, -13, 3, 26, '#95a6b2');
        fill(ctx, -13, -2, 26, 4, '#95a6b2');
        fill(ctx, -19, -19, 38, 3, '#c0ced8');
        fill(ctx, -19, 16, 38, 3, '#2e3b45');
      } else if (pickup.type === 'carKey') {
        fill(ctx, -16, -10, 15, 15, '#8fffe0');
        fill(ctx, -13, -7, 9, 9, '#10202e');
        fill(ctx, -4, -4, 22, 6, '#f5b942');
        fill(ctx, 16, -9, 5, 7, '#f5b942');
        fill(ctx, 10, -9, 4, 6, '#f5b942');
        fill(ctx, 5, -9, 3, 5, '#f5b942');
        fill(ctx, -13, -15, 10, 4, '#e8ecf1');
      } else {
        fill(ctx, -14, -6, 26, 9, '#f5b942');
        fill(ctx, 8, -11, 13, 5, '#ffba57');
        fill(ctx, -12, 2, 7, 11, '#2b323b');
        fill(ctx, -4, 2, 6, 7, '#2b323b');
        fill(ctx, -9, -4, 4, 4, '#ff8a5c');
        fill(ctx, 18, -10, 3, 3, '#fff1bf');
      }
      ctx.restore();
    }
  }

  // ── 僵尸手与 Boss 弹幕 ─────────────────────────────────────────────────

  function drawGroundHazards(ctx, game) {
    for (const hand of game.groundHazards) {
      const rise = Math.min(1, hand.age / 0.4);
      const fade = hand.age > hand.life - 0.3 ? Math.max(0, (hand.life - hand.age) / 0.3) : 1;
      if (fade <= 0.01) continue;
      const h = hand.h * rise;
      const groundY = game.getGroundYAt(hand.x + hand.w / 2);
      const top = groundY - h;
      const x = hand.x;
      const paint = (target) => {
        target.save();
        target.globalAlpha = fade;
        fill(target, x + 8, top + 26, 7, Math.max(0, h - 26), '#66715f');
        fill(target, x + 7, top + 26, 2, Math.max(0, h - 26), '#4a584d');
        fill(target, x + 4, top + 13, 15, 15, '#86a17c');
        for (let i = 0; i < 4; i += 1) {
          const fx = x + 3 + i * 4;
          const fingerTop = top - (i === 1 || i === 2 ? 7 : 2) * rise;
          fill(target, fx, fingerTop, 3, 16 + (i % 2) * 2, i % 2 === 0 ? '#91af86' : '#7c9a74');
        }
        fill(target, x + 9, top + 19, 2, 3, '#232d29');
        fill(target, x + 14, top + 19, 2, 3, '#232d29');
        fill(target, x - 4, groundY - 3, 30, 4, '#3a4540');
        fill(target, x + 2, groundY - 6, 12, 3, '#4d5b50');
        fill(target, x + 14, groundY - 5, 7, 2, '#4d5b50');
        target.restore();
      };
      drawDangerOutline(ctx, { x: x - 6, y: top - 9 * rise, w: hand.w + 14, h: h + 9 * rise + 5 }, paint, 2, 1.0);
      paint(ctx);
    }
  }

  function drawZombies(ctx, game) {
    if (!game.zombies || !game.zombies.length) return;
    const alpha = eventPhase(game.event).alpha;
    if (alpha <= 0.01) return;
    const palettes = [
      { skin: '#7ea181', skinDark: '#56705b', shirt: '#3c4b5d', pants: '#2a3442', eye: '#ff6457' },
      { skin: '#94a78c', skinDark: '#657662', shirt: '#5a3d45', pants: '#302a36', eye: '#ffd35c' },
      { skin: '#6e9b90', skinDark: '#486f66', shirt: '#3f5660', pants: '#27343c', eye: '#ff7a6c' },
    ];
    for (const zombie of game.zombies) {
      const p = palettes[zombie.variant % palettes.length];
      const bob = Math.sin(zombie.age * 8 + zombie.phase) * 1.6;
      const x = Math.round(zombie.x);
      const groundY = game.getGroundYAt(zombie.x + zombie.w / 2);
      const top = Math.round(groundY - zombie.h + bob - (zombie.windRise || 0));
      const w = zombie.w;
      const h = zombie.h;
      const paint = (target) => {
        target.save();
        target.globalAlpha = Math.min(1, alpha * (zombie.blocked ? 0.78 : 0.96));
        fill(target, x - 9, top + h * 0.36, w * 0.55, 5, p.skinDark);
        fill(target, x - 14, top + h * 0.36 + (zombie.blocked ? 3 : 0), 7, 6, p.skin);
        fill(target, x - 8, top + h * 0.5, w * 0.48, 4, p.skin);
        fill(target, x + w * 0.15, top + h * 0.68, w * 0.26, h * 0.32, p.pants);
        fill(target, x + w * 0.58, top + h * 0.68, w * 0.26, h * 0.32, p.pants);
        fill(target, x + 1, top + h * 0.3, w - 2, h * 0.4, p.shirt);
        fill(target, x + w * 0.3, top + h * 0.42, w * 0.22, h * 0.14, p.skinDark);
        fill(target, x + w * 0.62, top + h * 0.58, w * 0.2, h * 0.08, p.skinDark);
        fill(target, x + 1, top, w - 2, h * 0.3, p.skin);
        fill(target, x + 2, top + 1, w - 4, 3, p.skinDark);
        fill(target, x + w * 0.2, top + h * 0.12, 3, 4, p.eye);
        fill(target, x + w * 0.62, top + h * 0.12, 3, 4, p.eye);
        fill(target, x + w * 0.34, top + h * 0.22, w * 0.28, 2, '#2c1a1d');
        if (zombie.blocked) {
          fill(target, x - 3, groundY - 4, w + 8, 4, 'rgba(244, 242, 236, 0.2)');
        }
        target.restore();
      };
      drawDangerOutline(ctx, { x: x - 17, y: top - 2, w: w + 20, h: h + 5 }, paint, 2, 1.0);
      paint(ctx);
    }
  }

  function drawHazardShape(ctx, hazard, silhouette = false) {
    const color = hazard.color;
    if (hazard.kind === 'skullBolt') {
      fill(ctx, -9, -10, 18, 12, '#f4e8d4');
      fill(ctx, -7, -9, 14, 4, '#fff8ea');
      fill(ctx, -6, 2, 12, 7, '#d8cbb5');
      fill(ctx, -6, -6, 5, 5, '#1b2027');
      fill(ctx, 1, -6, 5, 5, '#1b2027');
      fill(ctx, -5, -5, 2, 2, '#ff5049');
      fill(ctx, 2, -5, 2, 2, '#ff5049');
      fill(ctx, -4, 5, 2, 4, '#3a2e28');
      fill(ctx, 0, 5, 2, 4, '#3a2e28');
      fill(ctx, 4, 5, 2, 4, '#3a2e28');
      fill(ctx, -11, -8, 2, 7, '#c7bca8');
      fill(ctx, 9, -8, 2, 7, '#c7bca8');
    } else if (hazard.kind === 'plasma' || hazard.kind === 'bloodOrb') {
      const size = hazard.w;
      if (!silhouette) {
        ctx.globalAlpha = 0.24;
        fill(ctx, -size * 0.65, -size * 0.65, size * 1.3, size * 1.3, color);
        ctx.globalAlpha = 0.5;
        fill(ctx, -size * 0.48, -size * 0.48, size * 0.96, size * 0.96, color);
      }
      ctx.globalAlpha = 1;
      fill(ctx, -size * 0.32, -size * 0.32, size * 0.64, size * 0.64, color);
      fill(ctx, -size * 0.14, -size * 0.14, size * 0.28, size * 0.28, '#fff5f1');
      if (hazard.kind === 'bloodOrb') {
        fill(ctx, -size * 0.09, -size * 0.4, size * 0.18, size * 0.18, '#6a0f20');
        fill(ctx, size * 0.2, size * 0.18, size * 0.16, size * 0.2, '#7a1224');
        fill(ctx, -size * 0.42, size * 0.1, size * 0.14, size * 0.2, '#ff8e98');
      }
    } else if (hazard.kind === 'moonOrb') {
      if (!silhouette) {
        ctx.globalAlpha = 0.28;
        fill(ctx, -hazard.w * 0.65, -hazard.w * 0.65, hazard.w * 1.3, hazard.w * 1.3, color);
      }
      ctx.globalAlpha = 1;
      fill(ctx, -hazard.w * 0.42, -hazard.w * 0.42, hazard.w * 0.84, hazard.w * 0.84, color);
      fill(ctx, -hazard.w * 0.22, -hazard.w * 0.22, hazard.w * 0.44, hazard.w * 0.44, '#e8dcff');
      for (let i = -1; i <= 1; i += 1) {
        fill(ctx, i * 7 - 2, hazard.w * 0.38, 4, 6, '#7e58d6');
        fill(ctx, i * 7 - 3 + Math.sin(hazard.age * 7 + i) * 3, hazard.w * 0.38 + 6, 4, 6, '#6646ba');
        fill(ctx, i * 7 - 2 + Math.sin(hazard.age * 6 + i) * 4, hazard.w * 0.38 + 12, 3, 5, '#8d6ee0');
      }
    } else if (hazard.kind === 'blackShard') {
      if (!silhouette) {
        ctx.globalAlpha = 0.2;
        fill(ctx, -hazard.w * 0.7, -hazard.h * 0.7, hazard.w * 1.4, hazard.h * 1.4, color);
      }
      ctx.globalAlpha = 1;
      poly(
        ctx,
        [[0, -hazard.h * 0.6], [hazard.w * 0.46, 0], [0, hazard.h * 0.6], [-hazard.w * 0.46, 0]],
        '#08070c',
        color,
        2,
      );
      fill(ctx, -3, -hazard.h * 0.25, 4, hazard.h * 0.32, '#3a2a1e');
    } else if (hazard.kind === 'lightRay') {
      if (!silhouette) {
        fill(ctx, -50, -3, 42, 3, 'rgba(255,224,138,0.25)');
        fill(ctx, -43, 0, 38, 3, 'rgba(255,224,138,0.45)');
      }
      fill(ctx, -11, -9, 22, 18, color);
      fill(ctx, -5, -5, 12, 10, '#fffbe8');
    } else if (hazard.kind === 'soundNote') {
      const pulse = 0.75 + 0.25 * Math.sin(hazard.age * 9 + hazard.phase);
      if (!silhouette) {
        ctx.globalAlpha = 0.7 * pulse;
        ctx.strokeStyle = color;
        ctx.lineWidth = 3;
        ctx.strokeRect(Math.round(-hazard.w * 0.58), Math.round(-hazard.h * 0.58), Math.round(hazard.w * 1.16), Math.round(hazard.h * 1.16));
        ctx.strokeRect(Math.round(-hazard.w * 0.3), Math.round(-hazard.h * 0.3), Math.round(hazard.w * 0.6), Math.round(hazard.h * 0.6));
      }
      ctx.globalAlpha = 1;
      fill(ctx, -6, -5, 12, 8, '#fff4d7');
      fill(ctx, 3, -15, 3, 12, '#fff4d7');
      fill(ctx, 3, -15, 8, 3, '#fff4d7');
    } else if (hazard.kind === 'boulder') {
      polygonBoulder(ctx, hazard, silhouette);
    } else if (hazard.kind === 'eyeball') {
      fill(ctx, -13, -13, 26, 26, '#f0c6b8');
      fill(ctx, -15, -8, 30, 16, '#f0c6b8');
      fill(ctx, -8, -15, 16, 30, '#f0c6b8');
      fill(ctx, -6, -11, 4, 8, '#a85a62');
      fill(ctx, 8, 4, 4, 8, '#a85a62');
      fill(ctx, -7, -7, 14, 14, '#b81f34');
      fill(ctx, -3, -3, 6, 6, '#0a0305');
      fill(ctx, -5, -6, 3, 3, '#fff0ea');
      fill(ctx, -13, -13, 5, 4, 'rgba(255,255,255,.35)');
    }
  }

  function polygonBoulder(ctx, hazard, silhouette = false) {
    if (!silhouette) {
      ctx.globalAlpha = 0.24;
      fill(ctx, -hazard.w * 0.68, -hazard.h * 0.68, hazard.w * 1.36, hazard.h * 1.36, '#000000');
    }
    ctx.globalAlpha = 1;
    poly(ctx, [[-22, -6], [-10, -24], [12, -22], [24, -4], [18, 20], [-8, 25], [-23, 11]], hazard.color, '#3e4a55', 3);
    poly(ctx, [[-10, -22], [4, 0], [-18, 17], [-22, 6]], '#56636f');
    fill(ctx, 8, -12, 8, 8, '#98a6b2');
    fill(ctx, -1, 8, 8, 6, '#44515d');
  }

  function drawBossHazards(ctx, game) {
    for (const hazard of game.bossHazards) {
      const angle =
        hazard.kind === 'lightRay' || hazard.kind === 'bullet' || hazard.kind === 'laser'
          ? Math.atan2(hazard.vy, hazard.vx)
          : hazard.rot;
      const side = Math.max(116, hazard.w * 2.3, hazard.h * 2.3);
      drawDangerOutlineCentered(
        ctx,
        hazard.x,
        hazard.y,
        side,
        (scratch) => {
          scratch.rotate(angle);
          drawHazardShape(scratch, hazard, true);
        },
        1.0,
      );
      ctx.save();
      ctx.translate(hazard.x, hazard.y);
      ctx.rotate(angle);
      drawHazardShape(ctx, hazard);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  // ── 玩家弹幕 ───────────────────────────────────────────────────────────

  function drawPlayerProjectiles(ctx, game) {
    for (const projectile of game.projectiles) {
      ctx.save();
      ctx.translate(projectile.x, projectile.y);
      ctx.rotate(projectile.rot);
      if (projectile.kind === 'bullet') {
        fill(ctx, -30, -2, 26, 4, 'rgba(255,220,130,0.35)');
        fill(ctx, -6, -3, 14, 6, '#ffe7a3');
        fill(ctx, 2, -1.5, 8, 3, '#fffdf6');
      } else if (projectile.kind === 'laser') {
        fill(ctx, -64, -3, 58, 6, 'rgba(94,231,255,0.25)');
        fill(ctx, -48, -2, 46, 4, 'rgba(143,255,224,0.55)');
        fill(ctx, -2, -5, 24, 10, '#8fffe0');
        fill(ctx, 6, -3, 22, 6, '#e5fffb');
        fill(ctx, 0, -9, 4, 4, '#5ee7ff');
        fill(ctx, 0, 5, 4, 4, '#5ee7ff');
      } else if (projectile.kind === 'pellet') {
        fill(ctx, -16, -1.5, 13, 3, 'rgba(255, 205, 110, 0.45)');
        fill(ctx, -2, -3, 9, 6, '#f5b942');
        fill(ctx, 3, -1.5, 5, 3, '#fff3c4');
      } else if (projectile.kind === 'rocket') {
        fill(ctx, -32, -3, 18, 6, 'rgba(255, 140, 70, 0.42)');
        fill(ctx, -23, -5, 10, 10, '#ff8a5c');
        fill(ctx, -26, -2, 8, 4, '#ffe38a');
        fill(ctx, -12, -6, 22, 12, '#506b54');
        fill(ctx, -8, -8, 5, 4, '#344a3b');
        fill(ctx, -8, 4, 5, 4, '#344a3b');
        poly(ctx, [[10, -6], [24, 0], [10, 6]], '#d85743');
        fill(ctx, 13, -2, 6, 4, '#ffd35c');
        fill(ctx, -1, -1, 10, 2, '#9bb7a3');
      } else if (projectile.kind === 'magic') {
        const color = projectile.color || '#c39bff';
        fill(ctx, -34, -3, 28, 6, 'rgba(255,255,255,0.12)');
        pixelDisc(ctx, 0, 0, 10, color, 2);
        pixelDisc(ctx, 2, -1, 6, '#ffffff', 1);
        fill(ctx, -10, -2, 12, 4, color);
        fill(ctx, 6, -7, 4, 4, '#ffffff');
        fill(ctx, 4, 5, 4, 4, '#ffffff');
      } else {
        fill(ctx, 20, 0, 0, 0, '#d8e4ee');
        poly(ctx, [[21, 0], [2, -5], [-4, 0], [2, 5]], '#d8e4ee');
        fill(ctx, 3, -1, 14, 2, 'rgba(255,255,255,0.7)');
        fill(ctx, -7, -5, 4, 10, '#2d343e');
        fill(ctx, -19, -3, 12, 6, '#a86d3f');
      }
      ctx.restore();
    }
  }

  // ── 前景：贴镜头、稀疏、预先烘焙模糊的树与草 ─────────────────────────

  function buildTreeSprite(variant) {
    const canvas = document.createElement('canvas');
    canvas.width = 280;
    canvas.height = 420;
    const g = canvas.getContext('2d');
    g.filter = 'blur(5px)';
    if (variant === 0) {
      fill(g, 128, 150, 26, 270, '#050b11');
      fill(g, 118, 370, 46, 50, '#050b11');
      fill(g, 122, 268, 8, 120, '#0b1720');
      fill(g, 60, 200, 75, 30, '#050b11');
      fill(g, 158, 185, 70, 26, '#050b11');
      fill(g, 36, 76, 102, 150, '#0a1d20');
      fill(g, 118, 38, 122, 190, '#0b2023');
      fill(g, 82, 24, 120, 76, '#0d2527');
      fill(g, 34, 156, 74, 56, '#091a1d');
      fill(g, 172, 126, 82, 86, '#0d2426');
      fill(g, 88, 62, 40, 22, '#123638');
      fill(g, 176, 80, 34, 26, '#123638');
      fill(g, 60, 100, 28, 44, '#112f31');
    } else if (variant === 1) {
      fill(g, 132, 150, 16, 270, '#050b11');
      for (const [y, half] of [[100, 78], [150, 112], [210, 126], [270, 102], [330, 70]]) {
        poly(g, [[140, y - 72], [140 + half, y + 70], [140 - half, y + 70]], '#091d21');
        fill(g, 140 - half * 0.55, y + 12, half * 0.45, 16, '#0e2c2f');
      }
    } else if (variant === 3) {
      // 覆雪松树：深色塔形松枝 + 白色积雪层。
      fill(g, 132, 150, 18, 270, '#071017');
      for (const [y, half] of [[112, 72], [170, 106], [232, 124], [294, 100], [350, 68]]) {
        poly(g, [[140, y - 64], [140 + half, y + 70], [140 - half, y + 70]], '#0a2028');
        poly(g, [[140, y - 64], [140 + half * 0.78, y + 20], [140 - half * 0.78, y + 20]], '#dce9f0');
        fill(g, 140 - half * 0.5, y + 26, half * 0.4, 12, '#a9c1cf');
      }
    } else if (variant === 4) {
      // 沙漠棕榈：弯曲树干与下垂扇叶。
      for (let i = 0; i < 16; i += 1) {
        const px = 132 + Math.sin(i * 0.23) * 24;
        fill(g, px, 390 - i * 20, 20 - i * 0.3, 22, '#24170d');
        fill(g, px + 4, 390 - i * 20, 5, 20, '#3a2715');
      }
      const topX = 148;
      const topY = 96;
      for (const [ex, ey] of [[20, 180], [72, 124], [254, 226], [250, 140], [182, 32], [108, 26]]) {
        const steps = 9;
        for (let s = 0; s < steps; s += 1) {
          const p = s / steps;
          const px = topX + (ex - topX) * p;
          const py = topY + (ey - topY) * p + Math.sin(p * Math.PI) * 24;
          fill(g, px - 10, py - 5, 22 - s, 12, '#122b24');
          fill(g, px - 6, py - 9, 14 - s, 5, '#1c4034');
        }
      }
      fill(g, topX - 18, topY - 8, 32, 20, '#17362c');
    } else {
      fill(g, 132, 120, 18, 300, '#050b11');
      fill(g, 118, 372, 46, 48, '#050b11');
      for (const [x1, y1, x2, y2, w] of [
        [138, 190, 52, 88, 16],
        [136, 158, 228, 62, 14],
        [140, 230, 232, 154, 12],
        [70, 108, 36, 64, 9],
        [208, 88, 250, 56, 9],
        [136, 128, 96, 32, 10],
      ]) {
        const steps = 8;
        for (let s = 0; s < steps; s += 1) {
          const px = x1 + ((x2 - x1) * s) / steps;
          const py = y1 + ((y2 - y1) * s) / steps;
          fill(g, px - w / 2, py - w / 2, w, w, '#050b11');
        }
      }
      fill(g, 40, 44, 34, 24, '#0b1e21');
      fill(g, 224, 36, 42, 28, '#0b1e21');
      fill(g, 102, 18, 30, 20, '#0d2527');
    }
    g.filter = 'none';
    return canvas;
  }

  function getTreeSprites() {
    if (!treeSpriteCache) {
      treeSpriteCache = [buildTreeSprite(0), buildTreeSprite(1), buildTreeSprite(2), buildTreeSprite(3), buildTreeSprite(4)];
    }
    return treeSpriteCache;
  }

  function drawForeground(ctx, game) {
    if (game.event && (game.event.type === 'house' || game.event.type === 'sea')) return;
    const view = game.view;
    const bottom = view.height;
    const span = view.width + 140;

    // 贴着镜头的草叶剪影：宽而淡的叠层模拟失焦
    ctx.save();
    for (const pass of [
      { width: 22, color: 'rgba(4, 6, 10, 0.2)', extra: 9 },
      { width: 12, color: 'rgba(4, 6, 10, 0.36)', extra: 3 },
      { width: 5, color: 'rgba(4, 6, 10, 0.82)', extra: 0 },
    ]) {
      ctx.fillStyle = pass.color;
      for (let i = 0; i < 22; i += 1) {
        const seed = Math.sin(i * 47.3) * 43758.5453;
        const r = seed - Math.floor(seed);
        let x = (i * 73 - game.distance * 1.34) % span;
        if (x < -80) x += span;
        const h = 12 + r * 21;
        ctx.beginPath();
        ctx.moveTo(x - pass.width * 0.5, bottom);
        ctx.lineTo(x + 2 - pass.extra * 0.4, bottom - h - pass.extra);
        ctx.lineTo(x + pass.width * 0.5, bottom);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.restore();

    // 近景树木：世界间距大，真实模糊贴图，会比恐龙更快掠过镜头
    const trees = getTreeSprites();
    const eventType = game.event ? game.event.type : '';
    const worldPeriod = 2150 * 5;
    for (let i = 0; i < 5; i += 1) {
      let x = (i * 2150 - game.distance * 1.58) % worldPeriod;
      if (x < 0) x += worldPeriod;
      x -= 280;
      if (x > view.width + 80 || x < -360) continue;
      const h = Math.min(view.height * 0.64, 400);
      const w = h * (280 / 420);
      ctx.save();
      ctx.globalAlpha = 0.68;
      let treeVariant;
      if (eventType === 'desert' || eventType === 'sandstorm') treeVariant = 4;
      else if (eventType === 'snow') treeVariant = 3;
      else if (eventType === 'gale' || eventType === 'tornado' || eventType === 'graveyard') treeVariant = 2;
      else if (eventType === 'rain' || eventType === 'lowGravity') treeVariant = 1;
      else treeVariant = (i + Math.floor(game.distance / 2150)) % trees.length;
      ctx.drawImage(trees[treeVariant % trees.length], Math.round(x), Math.round(bottom - h + 24), Math.round(w), Math.round(h));
      ctx.restore();
    }

    if (game.finalBossSpawned) {
      ctx.save();
      for (const pass of [
        { color: 'rgba(70, 8, 20, 0.24)', width: 18 },
        { color: 'rgba(48, 6, 15, 0.62)', width: 8 },
      ]) {
        ctx.strokeStyle = pass.color;
        ctx.lineWidth = pass.width;
        for (const side of [0, 1]) {
          const bx = side === 0 ? 0 : view.width;
          const dir = side === 0 ? 1 : -1;
          ctx.beginPath();
          ctx.moveTo(bx, bottom - 10);
          ctx.bezierCurveTo(bx + dir * view.width * 0.09, bottom - 55, bx + dir * view.width * 0.035, bottom - 120, bx + dir * view.width * 0.13, bottom - 168);
          ctx.stroke();
        }
      }
      fill(ctx, 0, game.groundY - 3, 16, view.height - game.groundY + 3, 'rgba(60,8,18,0.45)');
      fill(ctx, view.width - 16, game.groundY - 3, 16, view.height - game.groundY + 3, 'rgba(60,8,18,0.45)');
      ctx.restore();
    }

    if (game.event && game.event.type === 'rain') {
      const phase = eventPhase(game.event);
      if (phase.alpha > 0.01) {
        ctx.save();
        ctx.globalAlpha = phase.alpha;
        ctx.strokeStyle = 'rgba(164, 195, 228, 0.34)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        for (const drop of game.rainDrops) {
          ctx.moveTo(drop.x, drop.y);
          ctx.lineTo(drop.x - drop.len * 0.28, drop.y + drop.len);
        }
        ctx.stroke();
        const bolt = game.event.bolt;
        if (bolt && !game.event.leaving && game.flash > 0.04) {
          ctx.globalAlpha = Math.min(1, game.flash * 1.5);
          ctx.strokeStyle = '#e9f4ff';
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          let bx = bolt.x;
          let by = 0;
          ctx.moveTo(bx, by);
          for (let i = 1; i <= 7; i += 1) {
            bx += Math.sin(i * 2.3 + bolt.phase) * 22;
            by += (game.groundY - 40) / 7;
            ctx.lineTo(bx, by);
          }
          ctx.stroke();
        }
        ctx.restore();
      }
    }
  }

  // ── 模板帧 ─────────────────────────────────────────────────────────────

  async function blobFromCanvas(canvas) {
    return new Promise((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error('无法生成模板 PNG'));
      }, 'image/png');
    });
  }

  async function renderTemplateFrames(sprites) {
    const makeFrames = async (draw) => {
      const frames = [];
      for (let i = 0; i < 5; i += 1) {
        const canvas = document.createElement('canvas');
        canvas.width = 128;
        canvas.height = 128;
        const ctx = canvas.getContext('2d');
        ctx.imageSmoothingEnabled = false;
        draw(ctx, i);
        frames.push(await blobFromCanvas(canvas));
      }
      return frames;
    };
    const normalList = [sprites.dinoRunA, sprites.dinoRunB, sprites.dinoRunA, sprites.dinoRunB, sprites.dinoRunA];
    const normal = await makeFrames((ctx, i) => {
      ctx.drawImage(normalList[i], 8, 14 + (i % 2) * 2, 112, 100);
    });
    const duckList = [sprites.duckA, sprites.duckB, sprites.duckA, sprites.duckB, sprites.duckA];
    const duck = await makeFrames((ctx, i) => {
      ctx.drawImage(duckList[i], 8, 38, 112, 76);
    });
    const jump = await makeFrames((ctx, i) => {
      ctx.save();
      ctx.translate(0, -i * 2);
      ctx.drawImage(sprites.dinoJump, 8, 14, 112, 100);
      ctx.restore();
    });
    return { normal, duck, jump };
  }

  function drawBossIcon(ctx, type) {
    ctx.clearRect(0, 0, 76, 58);
    ctx.save();
    ctx.translate(38, 29);
    if (type === 'skull') {
      fill(ctx, -19, -17, 38, 23, '#c7c1b2');
      fill(ctx, -14, 6, 28, 11, '#b3ad9f');
      fill(ctx, -14, -9, 10, 10, '#1b2028');
      fill(ctx, 4, -9, 10, 10, '#1b2028');
      fill(ctx, -10, -4, 4, 4, '#ff4e3e');
      fill(ctx, 7, -4, 4, 4, '#ff4e3e');
      for (let x = -10; x <= 6; x += 5) fill(ctx, x, 9, 2, 7, '#272b32');
      fill(ctx, -23, -18, 6, 6, '#d6d0c2');
      fill(ctx, 17, -18, 6, 6, '#d6d0c2');
    } else if (type === 'ufo') {
      fill(ctx, -7, 1, 14, 5, '#6d7b8b');
      fill(ctx, -22, 7, 44, 9, '#7f93a4');
      fill(ctx, -15, 15, 30, 5, '#4d5e6e');
      fill(ctx, -7, -2, 14, 5, '#9cb0c2');
      pixelDisc(ctx, 0, -7, 10, '#5ed9ec', 3);
      fill(ctx, -16, 18, 6, 4, '#ffe071');
      fill(ctx, -3, 18, 6, 4, '#253544');
      fill(ctx, 10, 18, 6, 4, '#253544');
    } else if (type === 'moonLord') {
      pixelDisc(ctx, 0, -2, 20, '#255d56', 3);
      pixelDisc(ctx, -3, -4, 17, '#6bd3af', 3);
      pixelDisc(ctx, -6, -7, 10, '#8ee5c0', 3);
      fill(ctx, -12, -8, 5, 5, '#173f3e');
      fill(ctx, 6, -8, 5, 5, '#173f3e');
      fill(ctx, -2, -2, 13, 9, '#f4f2ec');
      fill(ctx, 2, -1, 6, 7, '#a45dff');
      fill(ctx, 4, -1, 2, 7, '#10211f');
      for (let i = -1; i <= 1; i += 1) {
        fill(ctx, i * 8 - 2, 17, 4, 5, '#3c9f88');
        fill(ctx, i * 8 - 3, 22, 4, 5, '#2d7e70');
      }
    } else if (type === 'blackSabbath') {
      pixelDisc(ctx, 0, 0, 21, '#ffb347', 3);
      pixelDisc(ctx, 0, 0, 17, '#07070a', 3);
      pixelDisc(ctx, 0, 0, 10, '#111016', 3);
      fill(ctx, -2, 4, 4, 24, '#ffad42');
      fill(ctx, -12, 11, 24, 4, '#ffad42');
      fill(ctx, -7, -6, 3, 3, '#ffd47c');
      fill(ctx, 4, -6, 3, 3, '#ffd47c');
      fill(ctx, -24, -4, 4, 8, '#ffae42');
      fill(ctx, 20, -4, 4, 8, '#ffae42');
    } else if (type === 'eyeOfGod') {
      fill(ctx, -24, -24, 48, 48, '#d6b25d');
      fill(ctx, -20, -20, 40, 40, '#18202b');
      fill(ctx, -16, -16, 32, 32, '#efcf7d');
      fill(ctx, -12, -12, 24, 24, '#1b222c');
      fill(ctx, -15, -5, 30, 10, '#f4f2ec');
      fill(ctx, -18, -2, 36, 4, '#f4f2ec');
      fill(ctx, -6, -6, 12, 12, '#e8bd58');
      fill(ctx, -3, -5, 6, 10, '#15110c');
      fill(ctx, 23, -5, 6, 9, '#f4f2ec');
      fill(ctx, -29, -5, 6, 9, '#f4f2ec');
      fill(ctx, 25, -2, 3, 4, '#1a1a1f');
      fill(ctx, -28, -2, 3, 4, '#1a1a1f');
    } else if (type === 'skyTrumpet') {
      fill(ctx, -25, -24, 50, 9, '#27313e');
      fill(ctx, -16, -30, 18, 8, '#343f4e');
      fill(ctx, 6, -31, 20, 8, '#343f4e');
      poly(ctx, [[-6, -11], [6, -11], [15, 20], [-15, 20]], '#e6b64a');
      fill(ctx, -14, 18, 28, 6, '#ffd978');
      fill(ctx, -5, -2, 10, 3, '#8f6520');
      fill(ctx, -8, 8, 16, 3, '#8f6520');
      ctx.globalAlpha = 0.55;
      ctx.strokeStyle = '#f3c76b';
      ctx.lineWidth = 2;
      ctx.strokeRect(-15, 19, 30, 8);
    } else if (type === 'megalophobia') {
      fill(ctx, -28, -27, 18, 12, '#0b1119');
      fill(ctx, -29, -28, 4, 5, '#080d14');
      fill(ctx, 15, -28, 4, 5, '#080d14');
      fill(ctx, -7, -27, 4, 3, '#dbe7ef');
      fill(ctx, 4, -27, 4, 3, '#dbe7ef');
      poly(ctx, [[-16, -13], [16, -13], [20, 29], [-20, 29]], '#0c141e');
      fill(ctx, -26, -7, 8, 37, '#080e15');
      fill(ctx, 18, -7, 8, 37, '#080e15');
      fill(ctx, -12, -14, 24, 9, '#0b1119');
    } else if (type === 'deathLaser') {
      fill(ctx, -26, -8, 52, 12, '#2a3444');
      fill(ctx, -18, -17, 36, 9, '#7b8ea3');
      fill(ctx, -12, -5, 24, 20, '#ff3856');
      fill(ctx, -5, 1, 10, 9, '#fff0f2');
      fill(ctx, -3, -25, 6, 10, '#ffd35c');
      fill(ctx, -4, 15, 8, 12, '#ff3856');
      fill(ctx, -26, 3, 8, 5, '#1a202b');
      fill(ctx, 18, 3, 8, 5, '#1a202b');
    } else if (type === 'colossus') {
      fill(ctx, -10, -6, 20, 26, '#392953');
      fill(ctx, -16, -23, 32, 20, '#5d4780');
      fill(ctx, -11, -18, 7, 6, '#ff3856');
      fill(ctx, 4, -18, 7, 6, '#ff3856');
      fill(ctx, -26, 2, 14, 22, '#46355f');
      fill(ctx, 12, 2, 14, 22, '#46355f');
      fill(ctx, -22, -32, 44, 3, '#b99aff');
    } else if (type === 'mothQueen') {
      poly(ctx, [[-6, -4], [-26, -18], [-20, 4], [-7, 12]], '#d94f83');
      poly(ctx, [[6, -4], [26, -18], [20, 4], [7, 12]], '#d94f83');
      fill(ctx, -7, -15, 14, 28, '#ffb1ce');
      fill(ctx, -11, -24, 22, 13, '#3c2034');
      fill(ctx, -8, -20, 5, 4, '#ffe36e');
      fill(ctx, 3, -20, 5, 4, '#ffe36e');
      fill(ctx, -14, -30, 4, 8, '#ffd35c');
      fill(ctx, -2, -33, 4, 8, '#ffd35c');
      fill(ctx, 10, -30, 4, 8, '#ffd35c');
      fill(ctx, -15, -27, 30, 3, '#ffd35c');
    } else if (type === 'aegisWarden') {
      fill(ctx, -18, -8, 36, 28, '#2a4e6d');
      fill(ctx, -15, -24, 30, 20, '#365f80');
      fill(ctx, -11, -18, 7, 5, '#8fffe0');
      fill(ctx, 4, -18, 7, 5, '#8fffe0');
      poly(ctx, [[-32, -16], [-14, -22], [-9, 26], [-27, 28], [-36, 8]], '#8fd6ff');
      fill(ctx, -24, -8, 6, 16, '#d9f4ff');
      fill(ctx, 12, 4, 8, 16, '#3f6a8c');
    } else {
      pixelDisc(ctx, 0, 0, 22, '#230710', 3);
      pixelDisc(ctx, 0, 0, 19, '#4b101d', 3);
      pixelDisc(ctx, 0, 0, 17, '#d99b8a', 3);
      pixelDisc(ctx, -3, -3, 12, '#eec1ae', 3);
      pixelDisc(ctx, 0, 0, 8, '#ec563e', 3);
      pixelDisc(ctx, 0, 0, 4, '#ffb45d', 2);
      fill(ctx, -2, -9, 4, 18, '#080305');
      fill(ctx, -1, -6, 2, 3, 'rgba(255,244,228,.86)');
      fill(ctx, -21, -3, 5, 5, '#8a2338');
      fill(ctx, 16, 9, 5, 5, '#8a2338');
      fill(ctx, -13, 19, 4, 5, '#5b1324');
      fill(ctx, 11, 19, 4, 5, '#5b1324');
    }
    ctx.restore();
  }

  function drawCoinDrops(ctx, game) {
    for (const drop of [...(game.coinDrops || []), ...(game.itemDrops || [])]) {
      const phase = drop.phase || 0;
      const bob = drop.kind === 'summon' ? Math.sin(phase + game.logicalClock * 5) * 2 : 0;
      const x = drop.x;
      const y = drop.y + bob;
      drawPickupAura(ctx, x, y, drop.kind === 'summon' ? 'summon' : 'coin', game.logicalClock, phase);
      const spin = Math.cos(game.logicalClock * 3.2 + phase);
      const spinScale = (spin < 0 ? -1 : 1) * Math.max(0.24, Math.abs(spin));
      ctx.save();
      ctx.globalAlpha = drop.life < 1.4 ? 0.45 + 0.55 * Math.abs(Math.sin(drop.life * 12)) : 1;
      if (drop.kind === 'summon') {
        squareGlow(ctx, x, y, 54, 'rgba(185,154,255,0.42)');
        ctx.translate(x, y);
        ctx.scale(spinScale, 1);
        fill(ctx, -11, -11, 22, 22, '#2a2038');
        fill(ctx, -8, -8, 16, 16, '#d8c4ff');
        fill(ctx, -5, -4, 4, 4, '#151021');
        fill(ctx, 2, -4, 4, 4, '#151021');
        fill(ctx, -3, 3, 7, 3, '#151021');
        fill(ctx, -2, -15, 4, 5, '#ffd35c');
        if (String(drop.weapon || '').endsWith(':fleshEye')) fill(ctx, -2, -1, 4, 9, '#ff3852');
      } else {
        squareGlow(ctx, x, y, 38, 'rgba(255,215,90,0.28)');
        ctx.translate(x, y);
        ctx.scale(spinScale, 1);
        drawCoinSprite(ctx, 0, 0, 1);
      }
      ctx.restore();
    }
  }

  function drawManholes(ctx, game) {
    for (const manhole of game.manholes || []) {
      const cx = manhole.x + manhole.width / 2;
      const gy = game.getGroundYAt(cx);
      const pulse = 0.72 + 0.28 * Math.sin((manhole.animClock || 0) * 4);
      ctx.save();
      ctx.globalAlpha = 0.55 + 0.35 * pulse;
      pixelDisc(ctx, cx, gy - 1, 22, '#566572', 3);
      pixelDisc(ctx, cx, gy - 1, 18, '#131b23', 3);
      for (let i = -12; i <= 12; i += 6) fill(ctx, cx + i - 1, gy - 12, 2, 20, '#8294a1');
      fill(ctx, cx - 13, gy - 2, 26, 2, '#8294a1');
      fill(ctx, cx - 8, gy - 17, 16, 2, '#c6d5df');
      ctx.restore();
    }
  }

  function drawMoths(ctx, game) {
    const palettes = [
      ['#ff6b86', '#ffc0ce', '#39121f'],
      ['#d68cff', '#f1d4ff', '#2b1439'],
      ['#ff9a5c', '#ffe1a6', '#3a1c13'],
    ];
    for (const moth of game.moths || []) {
      if (moth.dead) continue;
      const [wing, glow, dark] = palettes[(moth.variant || 0) % palettes.length];
      const flap = Math.sin(moth.age * 24 + moth.phase) * 0.35 + 0.65;
      const paint = (target) => {
        target.save();
        target.translate(moth.x, moth.y);
        target.rotate(Math.sin(moth.age * 16 + moth.phase) * 0.16);
        poly(target, [[-2, -2], [-19 * flap, -11], [-15 * flap, 2], [-4, 6]], wing);
        poly(target, [[2, -2], [19 * flap, -11], [15 * flap, 2], [4, 6]], wing);
        fill(target, -14 * flap, -7, 8, 5, glow);
        fill(target, 7 * flap, -7, 8, 5, glow);
        fill(target, -4, -7, 8, 14, dark);
        fill(target, -3, -5, 2, 3, '#ffd35c');
        fill(target, 2, -5, 2, 3, '#ffd35c');
        fill(target, -1, 4, 2, 6, dark);
        target.restore();
      };
      drawDangerOutline(ctx, { x: moth.x - 22, y: moth.y - 15, w: 44, h: 28 }, paint, 2, 1.0);
      paint(ctx);
    }
  }

  function drawSummoners(ctx, game) {
    for (const summoner of game.summoners || []) {
      const color = summoner.color || '#b99aff';
      const x = Math.round(summoner.x);
      const y = Math.round(summoner.y);
      ctx.save();
      squareGlow(ctx, x, y, 44, 'rgba(143,255,224,0.18)');
      ctx.translate(x, y);
      if (summoner.type === 'skull') {
        fill(ctx, -11, -10, 22, 17, '#e8e0ce'); fill(ctx, -7, 5, 14, 7, '#cfc6b2');
        fill(ctx, -7, -5, 5, 5, '#191720'); fill(ctx, 2, -5, 5, 5, '#191720');
        fill(ctx, -3, 5, 2, 4, '#191720'); fill(ctx, 2, 5, 2, 4, '#191720');
      } else if (summoner.type === 'ufo') {
        fill(ctx, -18, -4, 36, 9, color); fill(ctx, -10, -11, 20, 8, '#d6fff3');
        fill(ctx, -4, -15, 8, 5, '#ffd35c'); fill(ctx, -12, 8, 24, 3, 'rgba(143,255,224,.45)');
        fill(ctx, -7, -2, 4, 4, '#15313b'); fill(ctx, 3, -2, 4, 4, '#15313b');
      } else if (summoner.type === 'moonLord') {
        pixelDisc(ctx, 0, -1, 11, '#6fd5b4', 2); pixelDisc(ctx, 0, -1, 7, '#d7fff1', 2);
        fill(ctx, -2, -5, 4, 8, '#153b32'); fill(ctx, -15, -7, 6, 6, '#6fd5b4'); fill(ctx, 9, -7, 6, 6, '#6fd5b4');
        fill(ctx, -4, -13, 8, 5, '#6fd5b4');
      } else if (summoner.type === 'blackSabbath') {
        fill(ctx, -10, -13, 20, 25, '#17141b'); fill(ctx, -7, -8, 14, 12, '#ffad42');
        fill(ctx, -4, -5, 3, 6, '#17141b'); fill(ctx, 1, -5, 3, 6, '#17141b');
        fill(ctx, -16, -4, 6, 8, '#ffad42'); fill(ctx, 10, -4, 6, 8, '#ffad42');
      } else if (summoner.type === 'eyeOfGod') {
        fill(ctx, -13, -9, 26, 18, '#f1d080'); fill(ctx, -8, -5, 16, 10, '#fff6d6');
        fill(ctx, -4, -4, 8, 8, '#b8861d'); fill(ctx, -1, -1, 3, 3, '#241807');
        fill(ctx, -19, -2, 7, 4, '#f1d080'); fill(ctx, 12, -2, 7, 4, '#f1d080');
      } else if (summoner.type === 'skyTrumpet') {
        poly(ctx, [[-12, -10], [4, -15], [15, 8], [4, 13]], '#f3c76b');
        fill(ctx, 8, -7, 11, 16, '#ffe7a3'); fill(ctx, -9, -5, 5, 8, '#b78627');
      } else if (summoner.type === 'megalophobia') {
        fill(ctx, -10, -12, 20, 25, '#111922'); fill(ctx, -4, -17, 8, 7, '#c8d6e0');
        fill(ctx, -6, -5, 4, 5, '#ff3856'); fill(ctx, 2, -5, 4, 5, '#ff3856');
        fill(ctx, -15, 6, 5, 9, '#111922'); fill(ctx, 10, 6, 5, 9, '#111922');
      } else if (summoner.type === 'deathLaser') {
        fill(ctx, -17, -5, 34, 10, '#252d3c'); fill(ctx, -8, -12, 16, 7, '#445267');
        fill(ctx, -6, -4, 12, 16, '#ff3856'); fill(ctx, -3, -1, 6, 6, '#fff0f2');
        fill(ctx, -1, 12, 2, 9, 'rgba(255,56,86,.6)');
      } else if (summoner.type === 'colossus') {
        fill(ctx, -9, -8, 18, 15, '#9b7cff'); fill(ctx, -6, -3, 4, 4, '#1b1230'); fill(ctx, 2, -3, 4, 4, '#1b1230');
        fill(ctx, -15, -4, 5, 14, '#5d4780'); fill(ctx, 10, -4, 5, 14, '#5d4780');
        fill(ctx, -4, -13, 8, 5, '#ffd35c');
      } else if (summoner.type === 'mothQueen') {
        const flap = 0.75 + Math.sin((summoner.age || 0) * 18) * 0.2;
        poly(ctx, [[-4, -2], [-20 * flap, -10], [-14 * flap, 7], [-5, 6]], '#ff86b3');
        poly(ctx, [[4, -2], [20 * flap, -10], [14 * flap, 7], [5, 6]], '#ff86b3');
        fill(ctx, -5, -10, 10, 20, '#3c2034'); fill(ctx, -3, -7, 2, 4, '#ffe36e'); fill(ctx, 1, -7, 2, 4, '#ffe36e');
      } else if (summoner.type === 'aegisWarden') {
        fill(ctx, -9, -11, 18, 22, '#8fd6ff'); fill(ctx, -6, -7, 12, 14, '#294761');
        fill(ctx, -11, -3, 4, 16, '#d9f4ff'); fill(ctx, -4, -4, 3, 4, '#8fffe0'); fill(ctx, 2, -4, 3, 4, '#8fffe0');
      } else if (summoner.type === 'giantWorm') {
        for (let i = 0; i < 4; i += 1) pixelDisc(ctx, -16 + i * 10, Math.sin((summoner.age || 0) * 8 - i) * 4, 7 - i * 0.6, i === 0 ? '#f0b66e' : '#b77a3e', 2);
        fill(ctx, -23, -2, 3, 3, '#ff3856');
      } else if (summoner.type === 'demonSummoner') {
        poly(ctx, [[-12, 13], [-8, -9], [0, -16], [8, -9], [12, 13]], '#3d2260');
        fill(ctx, -6, -5, 4, 4, '#ff4d72'); fill(ctx, 2, -5, 4, 4, '#ff4d72');
        poly(ctx, [[-8, -10], [-15, -19], [-4, -14]], '#6f438f'); poly(ctx, [[8, -10], [15, -19], [4, -14]], '#6f438f');
        pixelDisc(ctx, 0, 4, 5, '#d9b8ff', 2);
      } else {
        pixelDisc(ctx, 0, 0, 12, '#5a1824', 2); pixelDisc(ctx, 0, 0, 9, '#e08f7e', 2);
        pixelDisc(ctx, 0, 0, 5, '#ff3856', 2); fill(ctx, -1, -7, 2, 14, '#19070b');
        fill(ctx, -14, -3, 4, 4, '#8fffe0'); fill(ctx, 10, 5, 4, 4, '#ffd35c');
      }
      ctx.restore();
    }
  }

  // v8.0 天气与环境：雪、狂风、龙卷风、沙尘暴、沙漠。
  function weatherActive(game, types) {
    return Boolean(game.event && types.includes(game.event.type));
  }

  function drawWeatherBackdrop(ctx, game) {
    if (!weatherActive(game, ['snow', 'gale', 'tornado', 'sandstorm', 'desert'])) return;
    const phase = eventPhase(game.event);
    const alpha = phase.alpha;
    if (alpha <= 0.01) return;
    const type = game.event.type;
    const view = game.view;
    const w = view.width;
    const h = view.height;
    const gy = game.groundY;
    const t = game.logicalClock;
    const d = game.distance;
    ctx.save();
    ctx.globalAlpha = alpha;
    if (type === 'desert' || type === 'sandstorm') {
      ctx.fillStyle = type === 'desert' ? 'rgba(225,158,80,0.17)' : 'rgba(184,126,66,0.30)';
      ctx.fillRect(0, 0, w, h);
      const duneColors = ['rgba(190,132,82,0.36)', 'rgba(160,105,65,0.46)', 'rgba(125,82,52,0.56)'];
      for (let layer = 0; layer < 3; layer += 1) {
        ctx.fillStyle = duneColors[layer];
        ctx.beginPath();
        ctx.moveTo(0, h);
        const base = gy + 10 + layer * 20;
        for (let x = 0; x <= w + 24; x += 24) {
          const wx = x + d * (0.06 + layer * 0.02);
          const y = base - (3 - layer) * 22 + Math.sin(wx * 0.012 + layer * 1.7) * (18 + layer * 8);
          ctx.lineTo(x, y);
        }
        ctx.lineTo(w, h);
        ctx.closePath();
        ctx.fill();
      }
    } else if (type === 'snow') {
      ctx.fillStyle = 'rgba(170,215,255,0.09)';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(232,245,255,0.11)';
      ctx.fillRect(0, 0, w, gy);
    } else if (type === 'gale') {
      ctx.fillStyle = 'rgba(160,190,215,0.06)';
      ctx.fillRect(0, 0, w, h);
    }
    if (type === 'tornado') {
      const tx = w * 0.72 + Math.sin(t * 0.28) * w * 0.16;
      const top = h * 0.10;
      const bottom = gy + 8;
      ctx.save();
      for (let i = 0; i < 18; i += 1) {
        const p = i / 18;
        const y = bottom - (bottom - top) * p;
        const half = 8 + Math.pow(p, 1.4) * w * 0.075;
        ctx.globalAlpha = alpha * (0.14 + 0.16 * (1 - p));
        ctx.fillStyle = i % 2 ? '#6b7885' : '#a5b2bd';
        ctx.fillRect(tx - half + Math.sin(t * 5 + i * 0.7) * half * 0.3, y, half * 2, 8);
      }
      ctx.restore();
    }
    ctx.restore();
  }

  function drawWeatherForeground(ctx, game) {
    if (!weatherActive(game, ['snow', 'gale', 'tornado', 'sandstorm', 'desert'])) return;
    const phase = eventPhase(game.event);
    const alpha = phase.alpha;
    if (alpha <= 0.01) return;
    const type = game.event.type;
    const w = game.view.width;
    const h = game.view.height;
    const t = game.logicalClock;
    const d = game.distance;
    ctx.save();
    if (type === 'snow') {
      for (let i = 0; i < 95; i += 1) {
        const x = (((i * 137 + Math.sin(i * 1.7) * 40 - t * 38 - d * 0.15) % (w + 40)) + (w + 40)) % (w + 40) - 20;
        const y = (((i * 83 + t * (55 + (i % 4) * 12)) % (h + 30)) + (h + 30)) % (h + 30) - 15;
        const size = 2 + (i % 3);
        ctx.globalAlpha = alpha * (0.45 + 0.3 * Math.sin(i + t * 2));
        ctx.fillStyle = i % 5 === 0 ? '#bfe4ff' : '#eef8ff';
        ctx.fillRect(x + Math.sin(t + i) * 6, y, size, size);
      }
    } else if (type === 'sandstorm') {
      ctx.globalAlpha = alpha;
      for (let i = 0; i < 110; i += 1) {
        const x = (((i * 97 - t * 520 - d * 0.8) % (w + 150)) + (w + 150)) % (w + 150) - 75;
        const y = (i * 67) % h;
        ctx.strokeStyle = i % 3 === 0 ? 'rgba(255,214,150,0.45)' : 'rgba(190,132,78,0.42)';
        ctx.lineWidth = 1 + (i % 2);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + 34 + (i % 5) * 10, y + 2);
        ctx.stroke();
      }
    } else if (type === 'gale') {
      ctx.globalAlpha = alpha;
      for (let i = 0; i < 55; i += 1) {
        const x = (((i * 113 - t * 690 - d * 0.9) % (w + 180)) + (w + 180)) % (w + 180) - 90;
        const y = 40 + ((i * 71) % Math.max(120, game.groundY - 100));
        ctx.strokeStyle = i % 4 === 0 ? 'rgba(220,238,250,0.32)' : 'rgba(143,190,215,0.22)';
        ctx.lineWidth = i % 3 === 0 ? 2 : 1;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + 60 + (i % 4) * 28, y - 4);
        ctx.stroke();
        if (i % 7 === 0) {
          ctx.fillStyle = i % 2 ? '#8a6a3f' : '#4f7b59';
          ctx.fillRect(x + 28, y - 2, 7, 4);
          ctx.fillRect(x + 35, y - 5, 5, 3);
        }
      }
    } else if (type === 'tornado') {
      const tx = w * 0.72 + Math.sin(t * 0.28) * w * 0.16;
      const gy = game.groundY;
      ctx.globalAlpha = alpha;
      for (let i = 0; i < 48; i += 1) {
        const p = ((i / 48) + t * 0.34) % 1;
        const y = gy - p * Math.min(270, gy * 0.55);
        const radius = 16 + p * 56;
        const a = t * 4.5 + i * 0.9;
        ctx.fillStyle = ['#8b6d4c', '#556a5b', '#b9a27b', '#5e7385'][i % 4];
        ctx.fillRect(tx + Math.cos(a) * radius, y + Math.sin(a) * radius * 0.22, 4 + (i % 3), 3 + (i % 2));
      }
    } else if (type === 'desert') {
      ctx.globalAlpha = alpha * 0.5;
      for (let i = 0; i < 8; i += 1) {
        const y = 60 + i * Math.max(28, Math.round(game.groundY / 12));
        ctx.fillStyle = 'rgba(255,228,178,0.05)';
        ctx.fillRect(0, y + Math.sin(t * 1.7 + i) * 4, w, 2);
      }
    }
    ctx.restore();
  }

  function drawImps(ctx, game) {
    for (const imp of game.imps || []) {
      if (imp.dead) continue;
      const bomber = imp.variant === 'bomber';
      const flap = 0.7 + Math.sin(imp.age * 22 + imp.phase) * 0.3;
      const paint = (target) => {
        target.save();
        target.translate(Math.round(imp.x), Math.round(imp.y));
        const body = bomber ? '#d9772f' : '#e85445';
        const light = bomber ? '#ffbd66' : '#ff9b7d';
        poly(target, [[-8, -4], [-25 * flap, -15], [-21 * flap, 2], [-10, 8]], body);
        poly(target, [[8, -4], [25 * flap, -15], [21 * flap, 2], [10, 8]], body);
        poly(target, [[-8, -2], [-18 * flap, -8], [-16 * flap, 1], [-9, 5]], light);
        poly(target, [[8, -2], [18 * flap, -8], [16 * flap, 1], [9, 5]], light);
        fill(target, -12, -11, 24, 20, body);
        fill(target, -8, -8, 16, 14, light);
        fill(target, -10, -18, 5, 8, '#2d1726');
        fill(target, 5, -18, 5, 8, '#2d1726');
        fill(target, -6, -4, 4, 4, '#2b1118');
        fill(target, 2, -4, 4, 4, '#2b1118');
        fill(target, -3, 2, 7, 3, '#2b1118');
        if (bomber) {
          pixelDisc(target, 0, 12, 6, '#2d1726', 2);
          fill(target, 1, 4, 2, 4, '#ffd35c');
        }
        target.restore();
      };
      drawDangerOutline(ctx, { x: imp.x - 26, y: imp.y - 20, w: 52, h: 40 }, paint, 2, 1.0);
      paint(ctx);
    }
  }

  function drawArmoreds(ctx, game) {
    for (const armored of game.armoreds || []) {
      if (armored.dead) continue;
      const x = Math.round(armored.x);
      const groundY = game.getGroundYAt(armored.x + armored.w / 2);
      const top = Math.round(groundY - armored.h + Math.sin(armored.age * 7 + armored.phase) * 1.5);
      const w = armored.w;
      const h = armored.h;
      const paint = (target) => {
        target.save();
        fill(target, x + 4, top + h * 0.7, 8, h * 0.3, '#263440');
        fill(target, x + w - 12, top + h * 0.7, 8, h * 0.3, '#263440');
        fill(target, x + 2, top + h * 0.28, w - 4, h * 0.46, '#36566d');
        fill(target, x + 5, top + h * 0.34, w - 10, h * 0.16, '#5f8ca8');
        fill(target, x + 2, top, w - 4, h * 0.3, '#4c7088');
        fill(target, x + 7, top + 2, w - 14, h * 0.1, '#8fd6ff');
        fill(target, x + 6, top + h * 0.14, 5, 4, '#ffd35c');
        fill(target, x + w - 11, top + h * 0.14, 5, 4, '#ffd35c');
        fill(target, x + 10, top + h * 0.23, w - 20, 2, '#152535');
        if (armored.shieldHp > 0) {
          poly(target, [[x - 13, top + 4], [x + 2, top], [x + 4, top + h - 2], [x - 10, top + h + 2], [x - 17, top + h * 0.45]], '#8fd6ff');
          poly(target, [[x - 9, top + 8], [x - 1, top + 5], [x, top + h - 6], [x - 8, top + h - 3]], '#d9f4ff');
          fill(target, x - 8, top + 13, 4, h - 24, '#5f8ca8');
        }
        target.restore();
      };
      drawDangerOutline(ctx, { x: x - 18, y: top - 3, w: w + 22, h: h + 6 }, paint, 2, 1.0);
      paint(ctx);
    }
  }

  function drawBoomerang(ctx, game) {
    const b = game.boomerang;
    if (!b) return;
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.age * 19);
    squareGlow(ctx, 0, 0, 58, 'rgba(255,211,92,0.25)');
    poly(ctx, [[-22, -5], [4, -12], [25, -6], [27, 2], [5, -3], [-20, 5]], '#b87c42');
    poly(ctx, [[-22, -5], [-18, 6], [8, 0], [27, 8], [25, 0], [4, -6]], '#ffd35c');
    fill(ctx, -24, -9, 8, 6, '#fff3c4');
    fill(ctx, 20, -1, 6, 6, '#8fffe0');
    fill(ctx, 1, -3, 7, 7, '#fff8d6');
    ctx.restore();
  }

  function drawBossMinions(ctx, game) {
    for (const minion of game.bossMinions || []) {
      if (!minion || minion.dead) continue;
      const x = Math.round(minion.x);
      const y = Math.round(minion.y);
      squareGlow(ctx, x, y, 52, 'rgba(183,140,255,0.28)');
      poly(ctx, [[x - 16, y + 14], [x - 11, y - 10], [x, y - 19], [x + 11, y - 10], [x + 16, y + 14]], minion.hitFlash > 0 ? '#ff5d83' : '#3a1d63');
      fill(ctx, x - 9, y - 7, 18, 16, minion.hitFlash > 0 ? '#ffb0c0' : '#7b4cc2');
      fill(ctx, x - 7, y - 3, 4, 4, '#fff2ff'); fill(ctx, x + 3, y - 3, 4, 4, '#fff2ff');
      poly(ctx, [[x - 10, y - 11], [x - 18, y - 22], [x - 4, y - 15]], '#8d5ed4');
      poly(ctx, [[x + 10, y - 11], [x + 18, y - 22], [x + 4, y - 15]], '#8d5ed4');
      // 独立血条
      const max = Math.max(1, Math.ceil(minion.maxHp || 1));
      const hp = Math.max(0, Math.ceil(minion.hp || 0));
      const w = Math.max(20, Math.min(52, max * 2.2));
      const bx = Math.round(x - w / 2);
      const by = y - 30;
      fill(ctx, bx - 1, by - 1, w + 2, 5, 'rgba(10,10,16,0.9)');
      for (let i = 0; i < max; i += 1) {
        const cw = (w - (max - 1)) / max;
        fill(ctx, bx + i * (cw + 1), by, cw, 3, i < hp ? '#ff3048' : '#3a121b');
      }
    }
  }

  function drawEnemyOverlays(ctx, game) {
    const bar = (entity, cx, top, fallbackMax) => {
      if (!entity || entity.dead) return;
      const max = Math.max(1, Math.ceil(entity.maxHp || fallbackMax || entity.hp || 1));
      const hp = Math.max(0, Math.ceil(entity.hp || 0));
      const w = Math.max(16, max * 6);
      const h = 4;
      const x = Math.round(cx - w / 2);
      const y = Math.round(top);
      fill(ctx, x - 1, y - 1, w + 2, h + 2, 'rgba(10,10,16,0.88)');
      for (let i = 0; i < max; i += 1) {
        const cw = (w - (max - 1)) / max;
        fill(ctx, x + i * (cw + 1), y, cw, h, i < hp ? '#ff3048' : '#3a121b');
      }
      // 血条下方再压一条极细红基线，远看是一条红线，近看按格扣血。
      fill(ctx, x, y + h + 1, w, 1, 'rgba(255,48,72,0.75)');
      if (entity.shieldHp > 0) {
        const sw = Math.min(w, Math.max(6, entity.shieldHp * 6));
        fill(ctx, x + w - sw, y - 4, sw, 2, '#8fd6ff');
      }
    };
    for (const zombie of game.zombies || []) {
      if (!zombie.dead) bar(zombie, zombie.x + zombie.w / 2, game.getGroundYAt(zombie.x + zombie.w / 2) - zombie.h - (zombie.windRise || 0) - 10, 2);
    }
    for (const imp of game.imps || []) {
      if (!imp.dead) bar(imp, imp.x, imp.y - 23, 2);
    }
    for (const armored of game.armoreds || []) {
      if (!armored.dead) bar(armored, armored.x + armored.w / 2, game.getGroundYAt(armored.x + armored.w / 2) - armored.h - (armored.windRise || 0) - 10, 4);
    }
    for (const moth of game.moths || []) {
      if (!moth.dead) bar(moth, moth.x, moth.y - 19, 1);
    }
    // 受击闪红：敌怪/Boss 身上短暂覆盖红色高亮。
    ctx.save();
    for (const group of [game.zombies, game.imps, game.armoreds, game.moths]) {
      for (const e of group || []) {
        if (!e || e.dead || !(e.hitFlash > 0)) continue;
        ctx.globalAlpha = Math.min(0.55, (e.hitFlash / 0.16) * 0.5);
        ctx.fillStyle = '#ff2847';
        if (e.baseY !== undefined && e.y !== undefined) ctx.fillRect(Math.round(e.x - 20), Math.round(e.y - 18), 40, 36);
        else if (e.y !== undefined) ctx.fillRect(Math.round(e.x - 16), Math.round(e.y - 14), 32, 28);
        else ctx.fillRect(Math.round(e.x), Math.round(game.getGroundYAt(e.x + (e.w || 20) / 2) - (e.h || 36) - (e.windRise || 0)), e.w || 20, e.h || 36);
      }
    }
    if (game.boss && game.boss.hitFlash > 0) {
      const pos = game.getBossPosition(game.boss);
      ctx.globalAlpha = Math.min(0.35, (game.boss.hitFlash / 0.16) * 0.3);
      ctx.fillStyle = '#ff2847';
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, 72, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  window.DinoVisuals = {
    drawStars,
    drawMeteors,
    drawParallax,
    drawEventBackdrop,
    drawBoss,
    drawFleshEye,
    drawBossIcon,
    drawObstacle,
    drawPickups,
    drawPickupAura,
    drawGroundHazards,
    drawZombies,
    drawBossHazards,
    drawPlayerProjectiles,
    drawDangerOutline,
    drawDangerOutlineCentered,
    drawCoinDrops,
    drawManholes,
    drawMoths,
    drawImps,
    drawArmoreds,
    drawBoomerang,
    drawWeatherBackdrop,
    drawWeatherForeground,
    drawSummoners,
    drawEnemyOverlays,
    drawBossMinions,
    drawForeground,
    drawBossBar,
    renderTemplateFrames,
  };
})();
