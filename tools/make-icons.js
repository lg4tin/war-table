// Draws the app icon (a hex with a town ring) and writes PNGs. No dependencies.
import zlib from 'node:zlib';
import fs from 'node:fs';

function png(size, pixel) {
  const raw = Buffer.alloc(size * (size * 4 + 1));
  const SS = 3;
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      let r = 0, g = 0, b = 0;
      for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
        const c = pixel(((x + (sx + 0.5) / SS) / size) * 2 - 1, ((y + (sy + 0.5) / SS) / size) * 2 - 1);
        r += c[0]; g += c[1]; b += c[2];
      }
      const o = y * (size * 4 + 1) + 1 + x * 4;
      raw[o] = r / 9; raw[o + 1] = g / 9; raw[o + 2] = b / 9; raw[o + 3] = 255;
    }
  }
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type), data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(zlib.crc32(body) >>> 0);
    return Buffer.concat([len, body, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

const TEAL = [31, 111, 120], PAPER = [244, 241, 234], GOLD = [184, 144, 28], RUST = [181, 83, 47];
// flat-top hexagon test: |y| <= h and |y| <= sqrt3*(R - |x|)
const inHex = (x, y, R) => Math.abs(y) <= (Math.sqrt(3) / 2) * R && Math.abs(y) <= Math.sqrt(3) * (R - Math.abs(x));
const design = (scale) => (x, y) => {
  x /= scale; y /= scale;
  if (!inHex(x, y, 0.74)) return TEAL;
  const d = Math.hypot(x, y);
  if (d < 0.40 && d > 0.29) return GOLD;
  if (d < 0.17) return RUST;
  return PAPER;
};
fs.writeFileSync('icons/icon-512.png', png(512, design(1)));
fs.writeFileSync('icons/icon-192.png', png(192, design(1)));
fs.writeFileSync('icons/apple-touch-icon.png', png(180, design(1)));
fs.writeFileSync('icons/icon-maskable-512.png', png(512, design(0.8)));
console.log('icons written');
