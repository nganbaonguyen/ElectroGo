import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const supportsTrueColor = () =>
  Boolean(process.stdout.isTTY) && !process.env.NO_COLOR && /truecolor|24bit/i.test(process.env.COLORTERM ?? '');

function readPixels(image, size) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ota-avatar-'));
  const out = path.join(dir, 'avatar.bmp');
  try {
    const info = execFileSync('sips', ['-g', 'pixelWidth', '-g', 'pixelHeight', image], {encoding: 'utf8'});
    const side = Math.min(...[...info.matchAll(/pixel(?:Width|Height): (\d+)/g)].map(m => Number(m[1])));
    const square = path.join(dir, 'square.bmp');
    execFileSync('sips', ['-s', 'format', 'bmp', '-c', String(side), String(side), image, '--out', square], {stdio: 'ignore'});
    execFileSync('sips', ['-z', String(size), String(size), square, '--out', out], {stdio: 'ignore'});

    const bmp = fs.readFileSync(out);
    const offset = bmp.readUInt32LE(10);
    const width = bmp.readInt32LE(18);
    const height = bmp.readInt32LE(22);
    const bytes = bmp.readUInt16LE(28) / 8;
    const rowSize = Math.ceil((width * bytes) / 4) * 4;
    return (x, y) => {
      const row = height > 0 ? height - 1 - y : y;
      const i = offset + row * rowSize + x * bytes;
      return [bmp[i + 2], bmp[i + 1], bmp[i]];
    };
  } finally {
    fs.rmSync(dir, {recursive: true, force: true});
  }
}

export function renderAvatar(image, size = 40) {
  const pixel = readPixels(image, size);
  const inside = (x, y) => Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2) <= size / 2;
  const lines = [];
  for (let y = 0; y < size; y += 2) {
    let line = '  ';
    for (let x = 0; x < size; x++) {
      const top = inside(x, y) ? pixel(x, y) : null;
      const bottom = inside(x, y + 1) ? pixel(x, y + 1) : null;
      if (top && bottom) {
        line += `\x1b[38;2;${top.join(';')};48;2;${bottom.join(';')}m▀\x1b[0m`;
      } else if (top) {
        line += `\x1b[38;2;${top.join(';')}m▀\x1b[0m`;
      } else if (bottom) {
        line += `\x1b[38;2;${bottom.join(';')}m▄\x1b[0m`;
      } else {
        line += ' ';
      }
    }
    lines.push(line);
  }
  return lines.join('\n');
}

export function printAvatar(image) {
  if (process.platform !== 'darwin' || !supportsTrueColor() || !fs.existsSync(image)) {
    return;
  }
  try {
    console.log(`\n${renderAvatar(image)}`);
  } catch {
  }
}
