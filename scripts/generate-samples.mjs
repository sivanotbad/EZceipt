import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const OUT_DIR = path.join(process.cwd(), 'public', 'samples');
fs.mkdirSync(OUT_DIR, { recursive: true });

// 5x7 bitmap font for crisp, zero-dependency receipt rendering
const FONT = {
  ' ': [0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00],
  '!': [0x04, 0x04, 0x04, 0x04, 0x04, 0x00, 0x04],
  '"': [0x0a, 0x0a, 0x00, 0x00, 0x00, 0x00, 0x00],
  '%': [0x18, 0x19, 0x02, 0x04, 0x08, 0x13, 0x03],
  '(': [0x02, 0x04, 0x08, 0x08, 0x08, 0x04, 0x02],
  ')': [0x08, 0x04, 0x02, 0x02, 0x02, 0x04, 0x08],
  '+': [0x00, 0x04, 0x04, 0x1f, 0x04, 0x04, 0x00],
  ',': [0x00, 0x00, 0x00, 0x00, 0x04, 0x04, 0x08],
  '-': [0x00, 0x00, 0x00, 0x1f, 0x00, 0x00, 0x00],
  '.': [0x00, 0x00, 0x00, 0x00, 0x00, 0x0c, 0x0c],
  '/': [0x01, 0x01, 0x02, 0x04, 0x08, 0x10, 0x10],
  ':': [0x00, 0x0c, 0x0c, 0x00, 0x0c, 0x0c, 0x00],
  '>': [0x10, 0x08, 0x04, 0x02, 0x04, 0x08, 0x10],
  '0': [0x0e, 0x11, 0x13, 0x15, 0x19, 0x11, 0x0e],
  '1': [0x04, 0x0c, 0x04, 0x04, 0x04, 0x04, 0x0e],
  '2': [0x0e, 0x11, 0x01, 0x06, 0x08, 0x10, 0x1f],
  '3': [0x1f, 0x02, 0x04, 0x06, 0x01, 0x11, 0x0e],
  '4': [0x02, 0x06, 0x0a, 0x12, 0x1f, 0x02, 0x02],
  '5': [0x1f, 0x10, 0x1e, 0x01, 0x01, 0x11, 0x0e],
  '6': [0x06, 0x08, 0x10, 0x1e, 0x11, 0x11, 0x0e],
  '7': [0x1f, 0x01, 0x02, 0x04, 0x08, 0x08, 0x08],
  '8': [0x0e, 0x11, 0x11, 0x0e, 0x11, 0x11, 0x0e],
  '9': [0x0e, 0x11, 0x11, 0x0f, 0x01, 0x02, 0x0c],
  A: [0x0e, 0x11, 0x11, 0x1f, 0x11, 0x11, 0x11],
  B: [0x1e, 0x11, 0x11, 0x1e, 0x11, 0x11, 0x1e],
  C: [0x0e, 0x11, 0x10, 0x10, 0x10, 0x11, 0x0e],
  D: [0x1c, 0x12, 0x11, 0x11, 0x11, 0x12, 0x1c],
  E: [0x1f, 0x10, 0x10, 0x1e, 0x10, 0x10, 0x1f],
  F: [0x1f, 0x10, 0x10, 0x1e, 0x10, 0x10, 0x10],
  G: [0x0e, 0x11, 0x10, 0x17, 0x11, 0x11, 0x0f],
  H: [0x11, 0x11, 0x11, 0x1f, 0x11, 0x11, 0x11],
  I: [0x0e, 0x04, 0x04, 0x04, 0x04, 0x04, 0x0e],
  J: [0x07, 0x02, 0x02, 0x02, 0x02, 0x12, 0x0c],
  K: [0x11, 0x12, 0x14, 0x18, 0x14, 0x12, 0x11],
  L: [0x10, 0x10, 0x10, 0x10, 0x10, 0x10, 0x1f],
  M: [0x11, 0x1b, 0x15, 0x15, 0x11, 0x11, 0x11],
  N: [0x11, 0x11, 0x19, 0x15, 0x13, 0x11, 0x11],
  O: [0x0e, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0e],
  P: [0x1e, 0x11, 0x11, 0x1e, 0x10, 0x10, 0x10],
  Q: [0x0e, 0x11, 0x11, 0x11, 0x15, 0x12, 0x0d],
  R: [0x1e, 0x11, 0x11, 0x1e, 0x14, 0x12, 0x11],
  S: [0x0f, 0x10, 0x10, 0x0e, 0x01, 0x01, 0x1e],
  T: [0x1f, 0x04, 0x04, 0x04, 0x04, 0x04, 0x04],
  U: [0x11, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0e],
  V: [0x11, 0x11, 0x11, 0x11, 0x11, 0x0a, 0x04],
  W: [0x11, 0x11, 0x11, 0x15, 0x15, 0x15, 0x0a],
  X: [0x11, 0x11, 0x0a, 0x04, 0x0a, 0x11, 0x11],
  Y: [0x11, 0x11, 0x0a, 0x04, 0x04, 0x04, 0x04],
  Z: [0x1f, 0x01, 0x02, 0x04, 0x08, 0x10, 0x1f],
  a: [0x00, 0x00, 0x0e, 0x01, 0x0f, 0x11, 0x0f],
  b: [0x10, 0x10, 0x1e, 0x11, 0x11, 0x11, 0x1e],
  c: [0x00, 0x00, 0x0e, 0x11, 0x10, 0x11, 0x0e],
  d: [0x01, 0x01, 0x0f, 0x11, 0x11, 0x11, 0x0f],
  e: [0x00, 0x00, 0x0e, 0x11, 0x1f, 0x10, 0x0e],
  f: [0x06, 0x08, 0x08, 0x1e, 0x08, 0x08, 0x08],
  g: [0x00, 0x00, 0x0f, 0x11, 0x0f, 0x01, 0x0e],
  h: [0x10, 0x10, 0x1e, 0x11, 0x11, 0x11, 0x11],
  i: [0x04, 0x00, 0x0c, 0x04, 0x04, 0x04, 0x0e],
  j: [0x02, 0x00, 0x06, 0x02, 0x02, 0x12, 0x0c],
  k: [0x10, 0x10, 0x12, 0x14, 0x18, 0x14, 0x12],
  l: [0x0c, 0x04, 0x04, 0x04, 0x04, 0x04, 0x0e],
  m: [0x00, 0x00, 0x1a, 0x15, 0x15, 0x11, 0x11],
  n: [0x00, 0x00, 0x1e, 0x11, 0x11, 0x11, 0x11],
  o: [0x00, 0x00, 0x0e, 0x11, 0x11, 0x11, 0x0e],
  p: [0x00, 0x00, 0x1e, 0x11, 0x1e, 0x10, 0x10],
  q: [0x00, 0x00, 0x0f, 0x11, 0x0f, 0x01, 0x01],
  r: [0x00, 0x00, 0x16, 0x19, 0x10, 0x10, 0x10],
  s: [0x00, 0x00, 0x0f, 0x10, 0x0e, 0x01, 0x1e],
  t: [0x08, 0x08, 0x1e, 0x08, 0x08, 0x09, 0x06],
  u: [0x00, 0x00, 0x11, 0x11, 0x11, 0x13, 0x0d],
  v: [0x00, 0x00, 0x11, 0x11, 0x11, 0x0a, 0x04],
  w: [0x00, 0x00, 0x11, 0x11, 0x15, 0x15, 0x0a],
  x: [0x00, 0x00, 0x11, 0x0a, 0x04, 0x0a, 0x11],
  y: [0x00, 0x00, 0x11, 0x11, 0x0f, 0x01, 0x0e],
  z: [0x00, 0x00, 0x1f, 0x02, 0x04, 0x08, 0x1f],
};

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePNG(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter none
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }

  const compressed = zlib.deflateSync(raw, { level: 6 });
  return Buffer.concat([
    signature,
    chunk('IHDR', ihdr),
    chunk('IDAT', compressed),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function createCanvas(width, height, bg = [252, 251, 247]) {
  const buf = Buffer.alloc(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    buf[i * 4] = bg[0];
    buf[i * 4 + 1] = bg[1];
    buf[i * 4 + 2] = bg[2];
    buf[i * 4 + 3] = 255;
  }
  return { width, height, buf };
}

function setPixel(canvas, x, y, color) {
  if (x < 0 || y < 0 || x >= canvas.width || y >= canvas.height) return;
  const idx = (y * canvas.width + x) * 4;
  canvas.buf[idx] = color[0];
  canvas.buf[idx + 1] = color[1];
  canvas.buf[idx + 2] = color[2];
  canvas.buf[idx + 3] = 255;
}

function drawText(canvas, text, startX, startY, scale = 3, color = [20, 24, 33]) {
  let cursorX = startX;
  for (const ch of text) {
    const glyph = FONT[ch] || FONT[' '];
    for (let row = 0; row < 7; row++) {
      const bits = glyph[row];
      for (let col = 0; col < 5; col++) {
        if ((bits >> (4 - col)) & 1) {
          for (let sy = 0; sy < scale; sy++) {
            for (let sx = 0; sx < scale; sx++) {
              setPixel(
                canvas,
                cursorX + col * scale + sx,
                startY + row * scale + sy,
                color
              );
            }
          }
        }
      }
    }
    cursorX += 6 * scale;
  }
}

function drawDashedLine(canvas, y, x1, x2, color = [148, 163, 184]) {
  for (let x = x1; x < x2; x++) {
    if (Math.floor(x / 8) % 2 === 0) {
      setPixel(canvas, x, y, color);
      setPixel(canvas, x, y + 1, color);
    }
  }
}

function boxBlur(canvas, radius = 3) {
  const { width, height, buf } = canvas;
  const copy = Buffer.from(buf);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let r = 0,
        g = 0,
        b = 0,
        count = 0;
      for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
            const idx = (ny * width + nx) * 4;
            r += copy[idx];
            g += copy[idx + 1];
            b += copy[idx + 2];
            count++;
          }
        }
      }
      const out = (y * width + x) * 4;
      buf[out] = Math.round(r / count);
      buf[out + 1] = Math.round(g / count);
      buf[out + 2] = Math.round(b / count);
    }
  }
}

function renderReceipt(lines, options = {}) {
  const width = options.width || 620;
  const height = options.height || 760;
  const bg = options.bg || [252, 251, 247];
  const ink = options.ink || [20, 24, 33];
  const canvas = createCanvas(width, height, bg);

  // Subtle receipt border
  for (let x = 20; x < width - 20; x++) {
    setPixel(canvas, x, 20, [226, 232, 240]);
    setPixel(canvas, x, height - 20, [226, 232, 240]);
  }
  for (let y = 20; y < height - 20; y++) {
    setPixel(canvas, 20, y, [226, 232, 240]);
    setPixel(canvas, width - 20, y, [226, 232, 240]);
  }

  let y = 55;
  for (const line of lines) {
    if (line === '---') {
      drawDashedLine(canvas, y + 6, 44, width - 44);
      y += 28;
      continue;
    }
    const scale = line.scale || 2.5;
    const textColor = line.color || ink;
    drawText(canvas, line.text, 44, y, Math.round(scale), textColor);
    y += Math.round(scale) * 9 + 12;
  }

  if (options.blur) {
    boxBlur(canvas, options.blur);
  }

  return encodePNG(width, height, canvas.buf);
}

// 1. 01_bistro_paris_eur.png
const bistroPng = renderReceipt([
  { text: 'LE PETIT BISTRO', scale: 3 },
  { text: '14 Rue Cler, 75007 Paris', scale: 2 },
  { text: 'Date: 2026-11-18', scale: 2 },
  '---',
  { text: 'Steak Frites       24.00 EUR', scale: 2 },
  { text: 'Vin Rouge          14.50 EUR', scale: 2 },
  { text: 'Cafe Creme          5.59 EUR', scale: 2 },
  '---',
  { text: 'Sous-total:        44.09 EUR', scale: 2 },
  { text: 'TVA (10%):          4.41 EUR', scale: 2 },
  { text: 'TOTAL:             48.50 EUR', scale: 3 },
  '---',
  { text: 'Merci de votre visite!', scale: 2 },
]);
fs.writeFileSync(path.join(OUT_DIR, '01_bistro_paris_eur.png'), bistroPng);

// 2. 02_tokyo_shinkansen_jpy.png
const tokyoPng = renderReceipt([
  { text: 'JR CENTRAL SHINKANSEN', scale: 3 },
  { text: 'Tokyo -> Kyoto (Nozomi)', scale: 2 },
  { text: 'Date: 2026-11-20', scale: 2 },
  '---',
  { text: 'Base Fare           8360 JPY', scale: 2 },
  { text: 'Express Surcharge   4522 JPY', scale: 2 },
  '---',
  { text: 'Subtotal:          12882 JPY', scale: 2 },
  { text: 'Consumption Tax:    1288 JPY', scale: 2 },
  { text: 'TOTAL:             14170 JPY', scale: 3 },
  '---',
  { text: 'Thank you for riding JR', scale: 2 },
]);
fs.writeFileSync(path.join(OUT_DIR, '02_tokyo_shinkansen_jpy.png'), tokyoPng);

// 3. 03_blurry_damaged_receipt.png (low contrast, cropped, blurred)
const blurryPng = renderReceipt(
  [
    { text: 'CORNER MART', scale: 3 },
    { text: 'Receipt #9921', scale: 2 },
    { text: 'Date:   /  /    ', scale: 2 },
    '---',
    { text: 'Misc Item           ..  ', scale: 2 },
    { text: 'TOTAL:  [CROPPED]', scale: 2 },
  ],
  {
    width: 500,
    height: 320,
    bg: [205, 208, 212],
    ink: [165, 168, 173],
    blur: 4,
  }
);
fs.writeFileSync(
  path.join(OUT_DIR, '03_blurry_damaged_receipt.png'),
  blurryPng
);

// 4. 04_bistro_paris_duplicate.png (exact copy of #1)
fs.copyFileSync(
  path.join(OUT_DIR, '01_bistro_paris_eur.png'),
  path.join(OUT_DIR, '04_bistro_paris_duplicate.png')
);

// 5. 05_hardware_math_error.png (100 + 8 = 108 != 125)
const hardwarePng = renderReceipt([
  { text: 'ACME HARDWARE SUPPLY', scale: 3 },
  { text: '450 Market St, San Francisco', scale: 2 },
  { text: 'Date: 2026-11-22', scale: 2 },
  '---',
  { text: 'Power Drill Kit    65.00 USD', scale: 2 },
  { text: 'Safety Goggles     35.00 USD', scale: 2 },
  '---',
  { text: 'Subtotal:         100.00 USD', scale: 2 },
  { text: 'Tax (8%):           8.00 USD', scale: 2 },
  { text: 'TOTAL:            125.00 USD', scale: 3 },
  '---',
  { text: 'Paid via Corporate Card', scale: 2 },
]);
fs.writeFileSync(
  path.join(OUT_DIR, '05_hardware_math_error.png'),
  hardwarePng
);

console.log('Generated 5 sample receipts in public/samples/');
