import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

mkdirSync('public/assets', { recursive: true });
mkdirSync('build', { recursive: true });
function crc32(buffer) {
  let c = 0xffffffff;
  for (const byte of buffer) {
    c ^= byte;
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
  }
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const name = Buffer.from(type);
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([name, data])));
  return Buffer.concat([len, name, data, crc]);
}
const size = 256;
const pixels = Buffer.alloc(size * (size * 4 + 1));
for (let y = 0; y < size; y++) {
  for (let x = 0; x < size; x++) {
    const index = y * (size * 4 + 1) + 1 + x * 4;
    const cornerX = Math.max(28 - x, x - 227, 0),
      cornerY = Math.max(28 - y, y - 227, 0);
    const distance = Math.hypot(x - 128, y - 140);
    let rgb = [37, 33, 32];
    if (Math.abs(distance - 77) < 6) rgb = [226, 145 - Math.round(y / 10), 104];
    if (
      (Math.abs(x - 128) < 5 && y > 95 && y < 143) ||
      (x >= 128 && x < 155 && Math.abs(y - (140 + (x - 128) * 0.8)) < 5) ||
      (Math.abs(x - 128) < 6 && y > 41 && y < 60) ||
      (y > 37 && y < 47 && x > 110 && x < 147)
    )
      rgb = [255, 237, 220];
    pixels.set([...rgb, Math.hypot(cornerX, cornerY) > 28 ? 0 : 255], index);
  }
}
const header = Buffer.alloc(13);
header.writeUInt32BE(size, 0);
header.writeUInt32BE(size, 4);
header[8] = 8;
header[9] = 6;
const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk('IHDR', header),
  chunk('IDAT', deflateSync(pixels)),
  chunk('IEND', Buffer.alloc(0)),
]);
writeFileSync('public/assets/icon.png', png);
const ico = Buffer.alloc(22);
ico.writeUInt16LE(1, 2);
ico.writeUInt16LE(1, 4);
ico.writeUInt16LE(1, 10);
ico.writeUInt16LE(32, 12);
ico.writeUInt32LE(png.length, 14);
ico.writeUInt32LE(22, 18);
writeFileSync('build/icon.ico', Buffer.concat([ico, png]));
for (const [name, notes] of [
  ['focus', [523.25, 659.25, 783.99]],
  ['water', [783.99, 1046.5]],
]) {
  const rate = 22050,
    length = Math.floor(rate * 1.4);
  const wav = Buffer.alloc(44 + length * 2);
  wav.write('RIFF');
  wav.writeUInt32LE(36 + length * 2, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(rate, 24);
  wav.writeUInt32LE(rate * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(length * 2, 40);
  for (let i = 0; i < length; i++) {
    const t = i / rate;
    const sample =
      notes.reduce((sum, hz, j) => {
        const at = t - j * 0.22;
        return (
          sum +
          (at > 0 ? Math.sin(2 * Math.PI * hz * at) * Math.exp(-at * 5) * Math.min(1, at * 100) : 0)
        );
      }, 0) / notes.length;
    wav.writeInt16LE(Math.round(sample * 16000), 44 + i * 2);
  }
  writeFileSync(`public/assets/${name}.wav`, wav);
}
console.log('Иконки и звуки созданы.');
