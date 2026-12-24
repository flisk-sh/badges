// Source: https://github.com/flisk-sh/learn/blob/main/web/qr.js. flisk-sh/badges has the same file, byte for byte: change it in learn first.
// The squares of a QR code for a short web address. Made from qrcode-generator 2.0.4 (https://github.com/kazuhikoarase/qrcode-generator)
// and cut down to what an address needs: bytes, error correction M, versions 1 to 6. test/qr.test.js compares it with that package.
//
// Copyright (c) 2009 Kazuhiko Arase
//
// Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the
// "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish,
// distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to
// the following conditions: The above copyright notice and this permission notice shall be included in all copies or substantial portions
// of the Software. THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE
// WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS
// BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN
// CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
//
// The word "QR Code" is a registered trademark of DENSO WAVE INCORPORATED.

// For versions 1 to 6 at level M: how many blocks, all bytes of a block, and its data bytes.
const BLOCKS = [[1, 26, 16], [1, 44, 28], [1, 70, 44], [2, 50, 32], [2, 67, 43], [4, 43, 27]];
const MASKS = [
  (r, c) => (r + c) % 2 === 0, (r) => r % 2 === 0, (r, c) => c % 3 === 0, (r, c) => (r + c) % 3 === 0,
  (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0, (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
  (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0, (r, c) => (((r * c) % 3) + ((r + c) % 2)) % 2 === 0,
];

// Arithmetic of the error correction, in the field of 256 numbers.
const EXP = [], LOG = [];
for (let i = 0, v = 1; i < 255; i += 1) { EXP[i] = v; LOG[v] = i; v = (v << 1) ^ (v & 128 ? 0x11d : 0); }
const times = (a, b) => (a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0);
function correction(data, count) {
  let poly = [1];
  for (let i = 0; i < count; i += 1) poly = [...poly, 0].map((v, k) => v ^ times(k ? poly[k - 1] : 0, EXP[i]));
  const rest = [...data, ...Array(count).fill(0)];
  for (let i = 0; i < data.length; i += 1) { const lead = rest[i]; poly.forEach((v, k) => { rest[i + k] ^= times(v, lead); }); }
  return rest.slice(data.length);
}

function codewords(bytes, [blocks, all, size]) {
  const bits = [], put = (v, n) => { for (let i = n - 1; i >= 0; i -= 1) bits.push((v >> i) & 1); };
  put(4, 4); put(bytes.length, 8); bytes.forEach((b) => put(b, 8)); put(0, 4); // 4 says "bytes"
  const data = Array.from({ length: bits.length / 8 }, (_, i) => bits.slice(i * 8, i * 8 + 8).reduce((v, b) => v * 2 + b, 0));
  for (let pad = 0xec; data.length < blocks * size; pad ^= 0xec ^ 0x11) data.push(pad);
  const parts = Array.from({ length: blocks }, (_, i) => data.slice(i * size, (i + 1) * size)), extra = parts.map((p) => correction(p, all - size));
  return [parts, extra].flatMap((list) => list[0].flatMap((_, i) => list.map((p) => p[i])));
}

function draw(words, version, mask, final) {
  const n = version * 4 + 17, m = Array.from({ length: n }, () => Array(n).fill(null));
  for (const [row, col] of [[0, 0], [n - 7, 0], [0, n - 7]]) {
    for (let r = -1; r <= 7; r += 1) for (let c = -1; c <= 7; c += 1) {
      const far = Math.max(Math.abs(r - 3), Math.abs(c - 3));
      if (m[row + r]?.[col + c] !== undefined) m[row + r][col + c] = far !== 2 && far !== 4;
    }
  }
  if (version > 1) for (let r = -2; r <= 2; r += 1) for (let c = -2; c <= 2; c += 1) m[n - 7 + r][n - 7 + c] = Math.max(Math.abs(r), Math.abs(c)) !== 1;
  for (let i = 8; i < n - 8; i += 1) { m[i][6] = i % 2 === 0; m[6][i] = i % 2 === 0; }
  let bch = mask << 10; // level M is 00, so the format is the mask alone
  for (let i = 12; i >= 10; i -= 1) if ((bch >> i) & 1) bch ^= 0x537 << (i - 10);
  const format = ((mask << 10) | bch) ^ 0x5412;
  for (let i = 0; i < 15; i += 1) {
    const on = final && ((format >> i) & 1) === 1;
    m[i < 6 ? i : i < 8 ? i + 1 : n - 15 + i][8] = on;
    m[8][i < 8 ? n - i - 1 : i < 9 ? 7 : 14 - i] = on;
  }
  m[n - 8][8] = final;
  let bit = 0;
  for (let col = n - 1, up = true; col > 0; col -= 2, up = !up) {
    if (col === 6) col -= 1;
    for (let k = 0; k < n; k += 1) for (const c of [col, col - 1]) {
      const r = up ? n - 1 - k : k;
      if (m[r][c] === null) { m[r][c] = (((words[bit >> 3] ?? 0) >> (7 - (bit & 7))) & 1) === 1 !== MASKS[mask](r, c); bit += 1; }
    }
  }
  return m;
}

// How hard a drawing is to read for a camera, counted as the package counts it. The mask with the lowest number is used.
function penalty(m) {
  const n = m.length, FINDER = [true, false, true, true, true, false, true];
  let points = 0, dark = 0;
  for (let r = 0; r < n; r += 1) for (let c = 0; c < n; c += 1) {
    let same = -1;
    for (let y = r - 1; y <= r + 1; y += 1) for (let x = c - 1; x <= c + 1; x += 1) if (m[y]?.[x] === m[r][c]) same += 1;
    if (same > 5) points += same - 2;
    if (r < n - 1 && c < n - 1 && m[r][c] === m[r + 1][c] && m[r][c] === m[r][c + 1] && m[r][c] === m[r + 1][c + 1]) points += 3;
    if (FINDER.every((on, i) => m[r][c + i] === on)) points += 40;
    if (FINDER.every((on, i) => m[r + i]?.[c] === on)) points += 40;
    if (m[r][c]) dark += 1;
  }
  return points + (Math.abs((100 * dark) / n / n - 50) / 5) * 10;
}

/** Rows of true (dark) and false for an address of at most 106 bytes. Leave 4 empty squares around it. */
export function qrModules(url) {
  const bytes = [...new TextEncoder().encode(url)], version = 1 + BLOCKS.findIndex(([blocks, , size]) => bytes.length + 2 <= blocks * size);
  if (!version) throw new Error('The address is too long for this QR code.');
  const words = codewords(bytes, BLOCKS[version - 1]);
  const marks = MASKS.map((_, mask) => penalty(draw(words, version, mask, false)));
  return draw(words, version, marks.indexOf(Math.min(...marks)), true);
}
