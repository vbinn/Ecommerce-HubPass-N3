'use strict';
/** Bộ tạo mã QR thuần JavaScript: chế độ byte, mức sửa lỗi M, phiên bản 1–10 (tối đa 213 byte). */

// [số byte sửa lỗi mỗi khối, [[số khối, số byte dữ liệu mỗi khối], ...]]
const EC_M = [null, [10, [[1, 16]]], [16, [[1, 28]]], [26, [[1, 44]]], [18, [[2, 32]]], [24, [[2, 43]]], [16, [[4, 27]]],
  [18, [[4, 31]]], [22, [[2, 38], [2, 39]]], [22, [[3, 36], [2, 37]]], [26, [[4, 43], [1, 44]]]];
const ALIGN = [null, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];

const EXP = new Array(512).fill(0), LOG = new Array(256).fill(0);
for (let i = 0, x = 1; i < 255; i++) {
  EXP[i] = x; LOG[x] = i;
  x <<= 1;
  if (x & 0x100) x ^= 0x11d;
}
for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
const mul = (a, b) => (a === 0 || b === 0 ? 0 : EXP[LOG[a] + LOG[b]]);

function rsEncode(data, n) {
  let gen = [1];
  for (let i = 0; i < n; i++) {
    const ng = new Array(gen.length + 1).fill(0);
    gen.forEach((c, j) => { ng[j] ^= c; ng[j + 1] ^= mul(c, EXP[i]); });
    gen = ng;
  }
  let rem = new Array(n).fill(0);
  for (const b of data) {
    const f = b ^ rem[0];
    rem = [...rem.slice(1), 0];
    for (let i = 0; i < n; i++) rem[i] ^= mul(gen[i + 1], f);
  }
  return rem;
}
const capacity = (v) => EC_M[v][1].reduce((s, [n, d]) => s + n * d, 0);

function codewords(payload, version) {
  const cap = capacity(version), bits = [];
  const put = (v, len) => { for (let i = len - 1; i >= 0; i--) bits.push((v >> i) & 1); };
  put(0b0100, 4);
  put(payload.length, version < 10 ? 8 : 16);
  for (const b of payload) put(b, 8);
  put(0, Math.min(4, cap * 8 - bits.length));
  while (bits.length % 8) bits.push(0);
  const data = [];
  for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2));
  for (let i = 0; data.length < cap; i++) data.push(i % 2 ? 0x11 : 0xec);
  const [ecLen, blocks] = EC_M[version], split = [];
  let pos = 0;
  for (const [n, d] of blocks) for (let k = 0; k < n; k++) { split.push(data.slice(pos, pos + d)); pos += d; }
  const ecs = split.map((b) => rsEncode(b, ecLen)), out = [];
  for (let i = 0; i < Math.max(...split.map((b) => b.length)); i++) for (const b of split) if (i < b.length) out.push(b[i]);
  for (let i = 0; i < ecLen; i++) for (const e of ecs) out.push(e[i]);
  return out;
}

function base(version, cws) {
  const n = 17 + 4 * version;
  const m = Array.from({ length: n }, () => new Array(n).fill(0)), fn = Array.from({ length: n }, () => new Array(n).fill(false));
  const set = (r, c, v) => { m[r][c] = v ? 1 : 0; fn[r][c] = true; };
  const finder = (r0, c0) => {
    for (let dr = -1; dr < 8; dr++) for (let dc = -1; dc < 8; dc++) {
      const r = r0 + dr, c = c0 + dc;
      if (r < 0 || r >= n || c < 0 || c >= n) continue;
      const inside = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
      set(r, c, inside && (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4)));
    }
  };
  finder(0, 0); finder(0, n - 7); finder(n - 7, 0);
  for (let i = 8; i < n - 8; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  const pos = ALIGN[version], last = pos.at(-1);
  for (const r of pos) for (const c of pos) {
    if ((r === 6 && c === 6) || (r === 6 && c === last) || (r === last && c === 6)) continue;
    for (let dr = -2; dr < 3; dr++) for (let dc = -2; dc < 3; dc++) set(r + dr, c + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
  }
  for (let i = 0; i < 9; i++) { if (!fn[8][i]) set(8, i, 0); if (!fn[i][8]) set(i, 8, 0); }   // chừa chỗ thông tin định dạng
  for (let i = 0; i < 8; i++) { set(8, n - 1 - i, 0); set(n - 1 - i, 8, 0); }
  set(n - 8, 8, 1);                                         // module tối cố định
  if (version >= 7) {
    let rem = version;
    for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >> 11) * 0x1f25);
    const v = (version << 12) | rem;
    for (let i = 0; i < 18; i++) {
      const bit = (v >> i) & 1, a = Math.floor(i / 3), b = (i % 3) + n - 11;
      set(a, b, bit); set(b, a, bit);
    }
  }
  const bits = [];
  for (const cw of cws) for (let i = 7; i >= 0; i--) bits.push((cw >> i) & 1);
  let idx = 0, up = true;
  for (let c = n - 1; c > 0; c -= 2) {
    if (c === 6) c--;
    for (let k = 0; k < n; k++) {
      const r = up ? n - 1 - k : k;
      for (const cc of [c, c - 1]) if (!fn[r][cc]) m[r][cc] = bits[idx++] ?? 0;
    }
    up = !up;
  }
  return { n, m, fn };
}

const MASKS = [
  (r, c) => (r + c) % 2 === 0, (r) => r % 2 === 0, (r, c) => c % 3 === 0, (r, c) => (r + c) % 3 === 0,
  (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0, (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
  (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0, (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
];
function writeFormat(g, mask) {
  const n = g.length;
  let rem = mask;                                           // mức M = 00
  for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >> 9) * 0x537);
  const f = ((mask << 10) | rem) ^ 0x5412;
  for (let i = 0; i < 15; i++) {
    const bit = (f >> i) & 1;
    if (i < 6) g[i][8] = bit;
    else if (i < 8) g[i + 1][8] = bit;
    else g[8][i >= 9 ? 14 - i : 7] = bit;
    if (i < 8) g[8][n - 1 - i] = bit;
    else g[n - 15 + i][8] = bit;
  }
  g[n - 8][8] = 1;
}
function penalty(g) {
  const n = g.length, cols = g.map((_, c) => g.map((row) => row[c]));
  let score = 0;
  for (const lines of [g, cols]) for (const row of lines) {
    let run = 1;
    for (let i = 1; i <= n; i++) {
      if (i < n && row[i] === row[i - 1]) { run++; continue; }
      if (run >= 5) score += run - 2;
      run = 1;
    }
    const s = row.join('');
    for (let i = 0; i < n - 10; i++) if (['10111010000', '00001011101'].includes(s.slice(i, i + 11))) score += 40;
  }
  for (let r = 0; r < n - 1; r++) for (let c = 0; c < n - 1; c++) {
    if (g[r][c] === g[r][c + 1] && g[r][c] === g[r + 1][c] && g[r][c] === g[r + 1][c + 1]) score += 3;
  }
  const dark = g.flat().reduce((a, b) => a + b, 0);
  return score + Math.floor(Math.abs(dark * 20 - n * n * 10) / (n * n)) * 10;
}

function makeMatrix(text) {
  const payload = Buffer.from(text, 'utf8');
  let v = 1;
  while (v <= 10 && 4 + (v < 10 ? 8 : 16) + 8 * payload.length > capacity(v) * 8) v++;
  if (v > 10) throw new Error('Nội dung quá dài cho mã QR (tối đa 213 byte)');
  const { m, fn } = base(v, codewords(payload, v));
  let best = null, bestScore = Infinity;
  MASKS.forEach((mask, k) => {
    const g = m.map((row, r) => row.map((x, c) => (!fn[r][c] && mask(r, c) ? x ^ 1 : x)));
    writeFormat(g, k);
    const s = penalty(g);
    if (s < bestScore) { best = g; bestScore = s; }
  });
  return best;
}

function toSvg(text, { scale = 6, border = 4, fg = '#111', bg = '#fff' } = {}) {
  const g = makeMatrix(text), n = g.length, size = (n + 2 * border) * scale;
  let d = '';
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (!g[r][c]) continue;
      const s = c;
      while (c < n && g[r][c]) c++;
      const w = (c - s) * scale;
      d += `M${(s + border) * scale},${(r + border) * scale}h${w}v${scale}h-${w}z`;
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" `
    + `shape-rendering="crispEdges" role="img" aria-label="Mã QR"><rect width="100%" height="100%" fill="${bg}"/><path d="${d}" fill="${fg}"/></svg>`;
}
module.exports = { makeMatrix, toSvg };
