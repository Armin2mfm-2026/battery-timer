#!/usr/bin/env node
/**
 * Generates candidate tutorial illustrations into the quarantined staging folder
 * (assets/media_staging/pending/) and writes media-manifest.json with every
 * asset marked "pending". Nothing produced here is copied to public/ or bundled
 * by Vite; approval requires the explicit HITL CLI workflow.
 *
 * Re-run with --force only to reset staging candidates.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import {
  STAGING_DIR,
  MANIFEST_PATH,
  MANIFEST_SCHEMA_VERSION,
  TUTORIAL_VERSION,
  sha256File,
} from './tutorial-media-lib.mjs';

const FORCE = process.argv.includes('--force');
if (fs.existsSync(MANIFEST_PATH) && !FORCE) {
  console.error('media-manifest.json already exists. Refusing to overwrite staged assets without --force.');
  process.exit(1);
}

const W = 1280;
const H = 720;

const crcTable = (() => {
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

const crc32 = (buffer) => {
  let c = 0xffffffff;
  for (let i = 0; i < buffer.length; i += 1) {
    c = crcTable[(c ^ buffer[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
};

const pngChunk = (type, data) => {
  const typeBuf = Buffer.from(type, 'ascii');
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([length, typeBuf, data, crc]);
};

const encodePng = (canvas) => {
  const { width, height, data } = canvas;
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * (width * 3 + 1);
    raw[rowStart] = 0;
    data.copy(raw, rowStart + 1, y * width * 3, (y + 1) * width * 3);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
};

const hexToRgb = (hex) => {
  const clean = hex.replace('#', '');
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
};

const createCanvas = (width, height) => {
  const canvas = {
    width,
    height,
    data: Buffer.alloc(width * height * 3),
    blend(x, y, rgb, alpha = 1) {
      if (x < 0 || y < 0 || x >= width || y >= height || alpha <= 0) return;
      const idx = (y * width + x) * 3;
      const a = Math.min(1, alpha);
      canvas.data[idx] = Math.round(rgb[0] * a + canvas.data[idx] * (1 - a));
      canvas.data[idx + 1] = Math.round(rgb[1] * a + canvas.data[idx + 1] * (1 - a));
      canvas.data[idx + 2] = Math.round(rgb[2] * a + canvas.data[idx + 2] * (1 - a));
    },
  };

  canvas.fillVerticalGradient = (topHex, bottomHex) => {
    const top = hexToRgb(topHex);
    const bottom = hexToRgb(bottomHex);
    for (let y = 0; y < height; y += 1) {
      const t = y / (height - 1);
      const row = [0, 1, 2].map((i) => Math.round(top[i] + (bottom[i] - top[i]) * t));
      for (let x = 0; x < width; x += 1) {
        const idx = (y * width + x) * 3;
        canvas.data[idx] = row[0];
        canvas.data[idx + 1] = row[1];
        canvas.data[idx + 2] = row[2];
      }
    }
    return canvas;
  };

  canvas.radialGlow = (cx, cy, radius, hex, strength = 0.5) => {
    const rgb = hexToRgb(hex);
    const minX = Math.max(0, Math.floor(cx - radius));
    const maxX = Math.min(width - 1, Math.ceil(cx + radius));
    const minY = Math.max(0, Math.floor(cy - radius));
    const maxY = Math.min(height - 1, Math.ceil(cy + radius));
    for (let y = minY; y <= maxY; y += 1) {
      for (let x = minX; x <= maxX; x += 1) {
        const dx = x - cx;
        const dy = y - cy;
        const d = Math.sqrt(dx * dx + dy * dy) / radius;
        if (d >= 1) continue;
        const alpha = strength * (1 - d) * (1 - d);
        canvas.blend(x, y, rgb, alpha);
      }
    }
    return canvas;
  };

  canvas.roundedRect = (x, y, w, h, r, hex, alpha = 1) => {
    const rgb = hexToRgb(hex);
    const radius = Math.min(r, w / 2, h / 2);
    const cx = x + w / 2;
    const cy = y + h / 2;
    const hw = w / 2;
    const hh = h / 2;
    const minX = Math.max(0, Math.floor(x));
    const maxX = Math.min(width - 1, Math.ceil(x + w));
    const minY = Math.max(0, Math.floor(y));
    const maxY = Math.min(height - 1, Math.ceil(y + h));
    for (let py = minY; py <= maxY; py += 1) {
      for (let px = minX; px <= maxX; px += 1) {
        const qx = Math.abs(px + 0.5 - cx) - (hw - radius);
        const qy = Math.abs(py + 0.5 - cy) - (hh - radius);
        const outside = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
        const inside = Math.min(Math.max(qx, qy), 0);
        if (outside + inside - radius <= 0) {
          canvas.blend(px, py, rgb, alpha);
        }
      }
    }
    return canvas;
  };

  canvas.roundedRectStroke = (x, y, w, h, r, hex, thickness = 2, alpha = 1) => {
    const rgb = hexToRgb(hex);
    const radius = Math.min(r, w / 2, h / 2);
    const cx = x + w / 2;
    const cy = y + h / 2;
    const hw = w / 2;
    const hh = h / 2;
    const pad = Math.ceil(thickness + 1);
    const minX = Math.max(0, Math.floor(x - pad));
    const maxX = Math.min(width - 1, Math.ceil(x + w + pad));
    const minY = Math.max(0, Math.floor(y - pad));
    const maxY = Math.min(height - 1, Math.ceil(y + h + pad));
    for (let py = minY; py <= maxY; py += 1) {
      for (let px = minX; px <= maxX; px += 1) {
        const qx = Math.abs(px + 0.5 - cx) - (hw - radius);
        const qy = Math.abs(py + 0.5 - cy) - (hh - radius);
        const sd = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - radius;
        if (Math.abs(sd) <= thickness / 2) canvas.blend(px, py, rgb, alpha);
      }
    }
    return canvas;
  };

  canvas.circle = (cx, cy, r, hex, alpha = 1) => {
    const rgb = hexToRgb(hex);
    const minX = Math.max(0, Math.floor(cx - r));
    const maxX = Math.min(width - 1, Math.ceil(cx + r));
    const minY = Math.max(0, Math.floor(cy - r));
    const maxY = Math.min(height - 1, Math.ceil(cy + r));
    for (let py = minY; py <= maxY; py += 1) {
      for (let px = minX; px <= maxX; px += 1) {
        const dx = px + 0.5 - cx;
        const dy = py + 0.5 - cy;
        if (dx * dx + dy * dy <= r * r) canvas.blend(px, py, rgb, alpha);
      }
    }
    return canvas;
  };

  canvas.ring = (cx, cy, r, thickness, hex, alpha = 1, startAngle = 0, endAngle = Math.PI * 2) => {
    const rgb = hexToRgb(hex);
    const outer = r + thickness / 2;
    const minX = Math.max(0, Math.floor(cx - outer));
    const maxX = Math.min(width - 1, Math.ceil(cx + outer));
    const minY = Math.max(0, Math.floor(cy - outer));
    const maxY = Math.min(height - 1, Math.ceil(cy + outer));
    const sweep = endAngle - startAngle;
    for (let py = minY; py <= maxY; py += 1) {
      for (let px = minX; px <= maxX; px += 1) {
        const dx = px + 0.5 - cx;
        const dy = py + 0.5 - cy;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (Math.abs(dist - r) > thickness / 2) continue;
        if (sweep < Math.PI * 2 - 0.0001) {
          let angle = Math.atan2(dy, dx);
          if (angle < 0) angle += Math.PI * 2;
          let start = startAngle % (Math.PI * 2);
          if (start < 0) start += Math.PI * 2;
          let delta = angle - start;
          if (delta < 0) delta += Math.PI * 2;
          if (delta > sweep) continue;
        }
        canvas.blend(px, py, rgb, alpha);
      }
    }
    return canvas;
  };

  canvas.line = (x1, y1, x2, y2, thickness, hex, alpha = 1) => {
    const rgb = hexToRgb(hex);
    const dx = x2 - x1;
    const dy = y2 - y1;
    const lenSq = dx * dx + dy * dy || 1;
    const minX = Math.max(0, Math.floor(Math.min(x1, x2) - thickness - 1));
    const maxX = Math.min(width - 1, Math.ceil(Math.max(x1, x2) + thickness + 1));
    const minY = Math.max(0, Math.floor(Math.min(y1, y2) - thickness - 1));
    const maxY = Math.min(height - 1, Math.ceil(Math.max(y1, y2) + thickness + 1));
    for (let py = minY; py <= maxY; py += 1) {
      for (let px = minX; px <= maxX; px += 1) {
        const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
        const projX = x1 + t * dx;
        const projY = y1 + t * dy;
        const dist = Math.hypot(px - projX, py - projY);
        if (dist <= thickness / 2) canvas.blend(px, py, rgb, alpha);
      }
    }
    return canvas;
  };

  return canvas;
};

const CYAN = '#22d3ee';
const BLUE = '#3b82f6';
const SLATE_DARK = '#0b1220';
const SLATE_900 = '#0f172a';
const SLATE_800 = '#1e293b';
const SLATE_700 = '#334155';
const WHITE = '#e2e8f0';

const baseBackground = (canvas) => {
  canvas.fillVerticalGradient('#020617', '#0b1220');
  canvas.radialGlow(1010, 120, 430, '#22d3ee', 0.2);
  canvas.radialGlow(180, 610, 430, '#3b82f6', 0.18);
  canvas.radialGlow(760, 420, 520, '#1d4ed8', 0.1);
  for (let x = 64; x < W; x += 96) canvas.line(x, 0, x, H, 1, '#1e293b', 0.18);
  for (let y = 48; y < H; y += 96) canvas.line(0, y, W, y, 1, '#1e293b', 0.18);
};

const drawBatteryIcon = (canvas, x, y, w, h, fillRatio = 0.72, color = CYAN) => {
  const bodyW = w - 16;
  canvas.roundedRect(x, y, bodyW, h, Math.min(16, h / 4), SLATE_900, 1);
  canvas.roundedRectStroke(x, y, bodyW, h, Math.min(16, h / 4), '#64748b', 4, 1);
  canvas.roundedRect(x + bodyW, y + h * 0.3, 14, h * 0.4, 5, '#64748b', 1);
  const pad = 12;
  const fillW = Math.max(0, (bodyW - pad * 2) * fillRatio);
  const fillH = h - pad * 2;
  canvas.roundedRect(x + pad, y + pad + (fillH - fillH), fillW, fillH, Math.min(10, fillH / 4), color, 0.95);
};

const drawPhone = (canvas, x, y, w, h) => {
  canvas.radialGlow(x + w / 2, y + h / 2, Math.max(w, h) * 0.85, '#22d3ee', 0.1);
  canvas.roundedRect(x, y, w, h, 44, '#020617', 1);
  canvas.roundedRect(x + 4, y + 4, w - 8, h - 8, 40, SLATE_DARK, 1);
  canvas.roundedRectStroke(x, y, w, h, 44, '#334155', 4, 1);
  canvas.roundedRectStroke(x + 10, y + 10, w - 20, h - 20, 34, CYAN, 2, 0.5);
  canvas.roundedRect(x + w / 2 - 38, y + 22, 76, 10, 5, '#334155', 1);
};

const drawSlot = (canvas, x, y, w, h, occupied = false) => {
  canvas.roundedRect(x, y, w, h, 18, '#020617', 1);
  canvas.roundedRectStroke(x, y, w, h, 18, occupied ? '#0e7490' : '#334155', 3, 0.9);
  if (occupied) {
    canvas.radialGlow(x + w / 2, y + h / 2, h * 0.8, CYAN, 0.28);
  }
};

const renderOverview = () => {
  const c = createCanvas(W, H);
  baseBackground(c);

  // Charger dock (left).
  c.radialGlow(300, 430, 300, '#3b82f6', 0.16);
  c.roundedRect(120, 330, 360, 230, 34, SLATE_900, 1);
  c.roundedRectStroke(120, 330, 360, 230, 34, '#334155', 4, 1);
  for (let i = 0; i < 4; i += 1) {
    const slotX = 150 + i * 78;
    drawSlot(c, slotX, 360, 56, 140, i < 2);
    if (i < 2) {
      c.roundedRect(slotX + 12, 388, 32, 84, 12, i === 0 ? CYAN : BLUE, 0.9);
      c.roundedRect(slotX + 18, 376, 20, 12, 5, WHITE, 0.8);
    }
    c.circle(slotX + 28, 526, 7, i < 2 ? '#22d3ee' : '#475569', 1);
  }
  c.roundedRect(300, 560, 180, 16, 8, SLATE_800, 1);

  // Phone (right).
  const phone = { x: 700, y: 96, w: 340, h: 560 };
  drawPhone(c, phone.x, phone.y, phone.w, phone.h);
  const cx = phone.x + phone.w / 2;
  const cy = phone.y + 210;
  c.radialGlow(cx, cy, 190, '#22d3ee', 0.22);
  c.ring(cx, cy, 104, 20, '#1e293b', 1);
  c.ring(cx, cy, 104, 20, CYAN, 1, -Math.PI / 2, Math.PI * 0.95);
  c.circle(cx, cy, 78, '#07111f', 1);
  drawBatteryIcon(c, cx - 46, cy - 42, 102, 84, 0.68, CYAN);

  // Summary cards on phone screen.
  c.roundedRect(phone.x + 44, 466, 118, 58, 16, '#0b1a2b', 1);
  c.roundedRectStroke(phone.x + 44, 466, 118, 58, 16, '#155e75', 2, 0.9);
  c.circle(phone.x + 72, 495, 11, CYAN, 0.85);
  c.line(phone.x + 92, 486, phone.x + 146, 486, 5, WHITE, 0.7);
  c.line(phone.x + 92, 502, phone.x + 132, 502, 5, '#64748b', 0.9);

  c.roundedRect(phone.x + 178, 466, 118, 58, 16, '#0b1a2b', 1);
  c.roundedRectStroke(phone.x + 178, 466, 118, 58, 16, '#1d4ed8', 2, 0.9);
  c.line(phone.x + 200, 486, phone.x + 270, 486, 5, WHITE, 0.7);
  c.line(phone.x + 200, 502, phone.x + 246, 502, 5, BLUE, 0.9);

  // Progress bar.
  c.roundedRect(phone.x + 44, 542, 252, 14, 7, '#1e293b', 1);
  c.roundedRect(phone.x + 44, 542, 176, 14, 7, CYAN, 0.95);

  // Floating accents.
  c.circle(585, 250, 8, CYAN, 0.9);
  c.circle(590, 392, 5, WHITE, 0.6);
  c.circle(1110, 250, 7, BLUE, 0.8);
  c.ring(1115, 470, 28, 4, CYAN, 0.5);
  c.ring(170, 220, 36, 4, BLUE, 0.4);
  c.roundedRect(136, 248, 68, 68, 22, '#0b1a2b', 1);
  c.roundedRectStroke(136, 248, 68, 68, 22, '#155e75', 2, 0.8);
  c.line(170, 266, 170, 294, 8, CYAN, 0.9);
  c.line(156, 280, 184, 280, 8, CYAN, 0.9);
  return c;
};

const renderSpecs = () => {
  const c = createCanvas(W, H);
  baseBackground(c);

  const phone = { x: 130, y: 86, w: 340, h: 560 };
  drawPhone(c, phone.x, phone.y, phone.w, phone.h);
  c.roundedRect(phone.x + 44, phone.y + 72, 252, 76, 20, '#0b1a2b', 1);
  c.roundedRectStroke(phone.x + 44, phone.y + 72, 252, 76, 20, '#155e75', 2, 0.9);
  drawBatteryIcon(c, phone.x + 68, phone.y + 88, 110, 46, 0.55, BLUE);
  c.line(phone.x + 198, phone.y + 98, phone.x + 270, phone.y + 98, 6, WHITE, 0.7);
  c.line(phone.x + 198, phone.y + 118, phone.x + 246, phone.y + 118, 6, '#64748b', 0.9);

  // Form rows.
  for (let i = 0; i < 4; i += 1) {
    const y = phone.y + 178 + i * 86;
    c.roundedRect(phone.x + 44, y, 252, 64, 16, '#07111f', 1);
    c.roundedRectStroke(phone.x + 44, y, 252, 64, 16, '#1e293b', 2, 1);
    c.line(phone.x + 66, y + 22, phone.x + 180, y + 22, 5, '#94a3b8', 0.8);
    c.line(phone.x + 66, y + 42, phone.x + 214, y + 42, 5, '#475569', 0.9);
    c.roundedRect(phone.x + 228, y + 18, 48, 28, 10, i % 2 === 0 ? CYAN : BLUE, 0.85);
  }
  c.roundedRect(phone.x + 44, phone.y + 528, 252, 12, 6, '#1e293b', 1);

  // Floating specification cards.
  const card = (x, y, w, h, accent) => {
    c.radialGlow(x + w / 2, y + h / 2, Math.max(w, h) * 0.7, accent, 0.14);
    c.roundedRect(x, y, w, h, 28, SLATE_900, 1);
    c.roundedRectStroke(x, y, w, h, 28, '#334155', 3, 1);
  };

  // Charger card (top right).
  card(650, 118, 450, 190, '#3b82f6');
  c.roundedRect(684, 154, 112, 112, 26, '#0b1a2b', 1);
  c.roundedRectStroke(684, 154, 112, 112, 26, BLUE, 2, 0.9);
  c.line(740, 182, 740, 238, 10, CYAN, 0.95);
  c.line(712, 210, 768, 210, 10, CYAN, 0.95);
  for (let i = 0; i < 4; i += 1) {
    c.line(830, 168 + i * 34, 1056 - i * 22, 168 + i * 34, 10, '#334155', 9 / 10);
    c.roundedRect(830, 160 + i * 34, 60 + i * 28, 16, 8, i === 1 ? CYAN : '#475569', 0.9);
  }

  // Battery profile card (bottom right).
  card(720, 370, 400, 210, '#22d3ee');
  drawBatteryIcon(c, 756, 410, 190, 86, 0.76, CYAN);
  c.line(756, 520, 1010, 520, 12, '#1e293b', 1);
  c.roundedRect(756, 514, 180, 12, 6, CYAN, 0.9);
  c.circle(1054, 434, 16, '#22c55e', 0.9);
  c.line(1046, 434, 1052, 441, 4, '#03130a', 1);
  c.line(1052, 441, 1063, 426, 4, '#03130a', 1);

  // Connecting dotted flow.
  for (let i = 0; i < 8; i += 1) {
    c.circle(488 + i * 19, 360 - Math.sin((i / 7) * Math.PI) * 26, 5, CYAN, 0.75);
  }
  c.circle(560, 620, 9, BLUE, 0.8);
  c.ring(1120, 340, 24, 4, CYAN, 0.45);
  return c;
};

const renderSlot = () => {
  const c = createCanvas(W, H);
  baseBackground(c);
  c.radialGlow(640, 470, 520, '#22d3ee', 0.16);

  // Charger base.
  c.roundedRect(230, 410, 820, 240, 42, SLATE_900, 1);
  c.roundedRectStroke(230, 410, 820, 240, 42, '#334155', 4, 1);
  c.roundedRect(270, 440, 740, 150, 26, '#020617', 1);
  c.roundedRectStroke(270, 440, 740, 150, 26, '#1e293b', 2, 1);

  for (let i = 0; i < 4; i += 1) {
    const sx = 300 + i * 176;
    drawSlot(c, sx, 456, 140, 118, i < 2);
    if (i < 2) {
      // Seated battery in slots 1 and 2.
      c.roundedRect(sx + 22, 478, 96, 72, 20, i === 0 ? '#0e7490' : '#1d4ed8', 0.95);
      c.roundedRect(sx + 34, 470, 72, 16, 8, WHITE, 0.75);
      c.line(sx + 46, 512, sx + 94, 512, 8, WHITE, 0.45);
    }
    c.circle(sx + 70, 614, 9, i < 2 ? CYAN : '#475569', 1);
  }

  // Battery lowering into slot 3.
  const bx = 300 + 2 * 176;
  c.radialGlow(bx + 70, 250, 190, CYAN, 0.26);
  // Motion trails.
  for (let i = 0; i < 4; i += 1) {
    c.line(bx + 42, 250 + i * 30, bx + 42, 310 + i * 30, 4, CYAN, 0.22 - i * 0.03);
    c.line(bx + 98, 250 + i * 30, bx + 98, 310 + i * 30, 4, CYAN, 0.22 - i * 0.03);
  }
  c.roundedRect(bx + 22, 150, 96, 108, 22, '#0e7490', 0.98);
  c.roundedRect(bx + 34, 140, 72, 20, 10, WHITE, 0.85);
  c.line(bx + 50, 198, bx + 90, 198, 9, WHITE, 0.4);
  c.roundedRectStroke(bx + 22, 150, 96, 108, 22, CYAN, 3, 0.9);
  // Down arrow chevrons.
  c.line(bx + 42, 306, bx + 70, 334, 5, CYAN, 0.85);
  c.line(bx + 70, 334, bx + 98, 306, 5, CYAN, 0.85);

  // Cable heading off to the right.
  c.line(1050, 520, 1170, 520, 12, '#334155', 1);
  c.circle(1050, 520, 22, SLATE_900, 1);
  c.circle(1050, 520, 11, CYAN, 0.9);
  c.roundedRect(1160, 498, 66, 44, 14, SLATE_900, 1);
  c.roundedRectStroke(1160, 498, 66, 44, 14, '#475569', 3, 1);
  c.line(1226, 512, 1244, 512, 5, CYAN, 0.9);
  c.line(1226, 528, 1244, 528, 5, CYAN, 0.9);

  // Ambient highlights.
  c.ring(160, 180, 34, 4, BLUE, 0.45);
  c.ring(1140, 190, 28, 4, CYAN, 0.4);
  c.circle(560, 250, 7, CYAN, 0.8);
  c.circle(760, 300, 5, WHITE, 0.55);
  return c;
};

const renderTimer = () => {
  const c = createCanvas(W, H);
  baseBackground(c);
  c.radialGlow(640, 350, 460, '#22d3ee', 0.18);

  const phone = { x: 450, y: 66, w: 380, h: 590 };
  drawPhone(c, phone.x, phone.y, phone.w, phone.h);
  const cx = phone.x + phone.w / 2;
  const cy = phone.y + 232;
  c.radialGlow(cx, cy, 230, '#22d3ee', 0.24);
  // Pulsing rings around timer.
  c.ring(cx, cy, 138, 4, CYAN, 0.22);
  c.ring(cx, cy, 158, 3, CYAN, 0.14);
  c.ring(cx, cy, 118, 18, '#1e293b', 1);
  c.ring(cx, cy, 118, 18, CYAN, 1, -Math.PI / 2, Math.PI * 0.78);
  c.circle(cx, cy, 88, '#07111f', 1);
  // Digital-like bars (no text).
  c.roundedRect(cx - 58, cy - 30, 26, 54, 8, WHITE, 0.9);
  c.roundedRect(cx - 22, cy - 30, 26, 54, 8, CYAN, 0.9);
  c.circle(cx + 16, cy - 2, 5, WHITE, 0.85);
  c.circle(cx + 16, cy + 18, 5, WHITE, 0.85);
  c.roundedRect(cx + 34, cy - 30, 26, 54, 8, WHITE, 0.9);

  // Progress sections under timer.
  c.roundedRect(phone.x + 48, 500, 284, 16, 8, '#1e293b', 1);
  c.roundedRect(phone.x + 48, 500, 196, 16, 8, CYAN, 0.95);
  c.roundedRect(phone.x + 48, 544, 132, 42, 14, '#0b1a2b', 1);
  c.roundedRectStroke(phone.x + 48, 544, 132, 42, 14, '#155e75', 2, 0.9);
  c.circle(phone.x + 74, 565, 9, CYAN, 0.9);
  c.line(phone.x + 94, 565, phone.x + 158, 565, 6, WHITE, 0.7);

  c.roundedRect(phone.x + 200, 544, 132, 42, 14, '#0b1a2b', 1);
  c.roundedRectStroke(phone.x + 200, 544, 132, 42, 14, '#1d4ed8', 2, 0.9);
  c.circle(phone.x + 226, 565, 9, BLUE, 0.9);
  c.line(phone.x + 246, 565, phone.x + 306, 565, 6, WHITE, 0.7);

  drawBatteryIcon(c, phone.x + 118, 604, 140, 34, 0.62, CYAN);

  // Charger beside phone.
  c.roundedRect(98, 350, 250, 220, 32, SLATE_900, 1);
  c.roundedRectStroke(98, 350, 250, 220, 32, '#334155', 4, 1);
  for (let i = 0; i < 2; i += 1) {
    drawSlot(c, 130 + i * 96, 388, 74, 142, true);
    c.roundedRect(146 + i * 96, 416, 42, 86, 14, i === 0 ? CYAN : BLUE, 0.9);
  }
  c.radialGlow(222, 520, 160, CYAN, 0.2);

  // Connecting energy line from charger to phone.
  for (let i = 0; i < 6; i += 1) {
    c.circle(368 + i * 13, 460, 4, CYAN, 0.75 - i * 0.08);
  }

  // Floating motion accents.
  c.ring(1020, 210, 44, 5, BLUE, 0.45);
  c.ring(1046, 500, 30, 4, CYAN, 0.45);
  c.circle(990, 580, 8, CYAN, 0.8);
  c.circle(320, 190, 6, WHITE, 0.6);
  c.ring(260, 150, 26, 4, CYAN, 0.35);
  return c;
};

const defs = [
  {
    id: 'tutorial-step1-overview',
    filename: 'tutorial-step1-overview.png',
    step: 1,
    phase: null,
    altKey: 'tutorialStep1Title',
    captionsKey: 'tutorialStep1Body',
    render: renderOverview,
  },
  {
    id: 'tutorial-step2-phase1-specs',
    filename: 'tutorial-step2-phase1-specs.png',
    step: 2,
    phase: 1,
    altKey: 'tutorialPhase1Title',
    captionsKey: 'tutorialPhase1Body',
    render: renderSpecs,
  },
  {
    id: 'tutorial-step2-phase2-slot',
    filename: 'tutorial-step2-phase2-slot.png',
    step: 2,
    phase: 2,
    altKey: 'tutorialPhase2Title',
    captionsKey: 'tutorialPhase2Body',
    render: renderSlot,
  },
  {
    id: 'tutorial-step2-phase3-timer',
    filename: 'tutorial-step2-phase3-timer.png',
    step: 2,
    phase: 3,
    altKey: 'tutorialPhase3Title',
    captionsKey: 'tutorialPhase3Body',
    render: renderTimer,
  },
];

const pendingDir = path.join(STAGING_DIR, 'pending');
fs.mkdirSync(pendingDir, { recursive: true });
fs.mkdirSync(path.join(STAGING_DIR, 'approved'), { recursive: true });
fs.mkdirSync(path.join(STAGING_DIR, 'rejected'), { recursive: true });

const assets = [];
for (const def of defs) {
  const canvas = def.render();
  const png = encodePng(canvas);
  const dest = path.join(pendingDir, def.filename);
  fs.writeFileSync(dest, png);
  assets.push({
    id: def.id,
    step: def.step,
    phase: def.phase,
    type: 'image',
    format: 'png',
    path: `pending/${def.filename}`,
    preview: `pending/${def.filename}`,
    width: W,
    height: H,
    bytes: png.length,
    sha256: sha256File(dest),
    altKey: def.altKey,
    captionsKey: def.captionsKey,
    status: 'pending',
    approved_by: null,
    approved_at: null,
    rejection_reason: null,
    motion: {
      reducedMotionFallback: 'static',
      fallbackRenderer: 'built-in React/CSS illustration (no external media required)',
    },
  });
  console.log(`[staging] wrote assets/media_staging/pending/${def.filename} (${png.length} bytes)`);
}

const manifest = {
  schemaVersion: MANIFEST_SCHEMA_VERSION,
  tutorialVersion: TUTORIAL_VERSION,
  generatedAt: new Date().toISOString(),
  notes:
    'Candidate tutorial media staged for Human-in-the-Loop approval. These files are quarantined and never shipped or precached until explicitly approved.',
  assets,
};
fs.writeFileSync(MANIFEST_PATH, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
console.log(`[staging] wrote ${path.relative(process.cwd(), MANIFEST_PATH)} with ${assets.length} pending asset(s)`);
