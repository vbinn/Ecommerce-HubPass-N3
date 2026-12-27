'use strict';
/** Sơ đồ mặt bằng 2 tầng (SVG 900×520). Phòng được xếp theo tên; phòng mới thêm chưa có vị trí sẽ không vẽ. */
const db = require('../db');

const row = (names, x, step, y, w, h, door) => names.map((n, i) => [n, [x + i * step, y, w, h, door]]);
// [x, y, rộng, cao, cạnh có cửa: t = trên, b = dưới, l = trái]
const ROOMS = Object.fromEntries([
  ['Khu học chung', [20, 20, 520, 360, 'b']],
  ['Phòng họp A (30)', [640, 20, 240, 150, 'l']],
  ['Phòng họp B (20)', [640, 180, 240, 130, 'l']],
  ...row(['Phòng nhóm 10-A', 'Phòng nhóm 10-B'], 140, 165, 20, 160, 130, 'b'),
  ...row(['Phòng nhóm 6-1', 'Phòng nhóm 6-2', 'Phòng nhóm 6-3'], 470, 105, 20, 100, 130, 'b'),
  ...row([1, 2, 3, 4].map((i) => `Phòng đôi ${i}`), 140, 130, 220, 122, 90, 't'),
  ...row([1, 2, 3, 4, 5, 6, 7, 8].map((i) => `Phòng đơn ${i}`), 140, 93, 380, 87, 110, 't'),
]);

// Khu tiện ích: [loại, x, y, rộng, cao, nhãn]
const AREAS = {
  1: [['wc', 640, 320, 118, 60, 'WC Nam'], ['wc', 762, 320, 118, 60, 'WC Nữ'], ['stair', 20, 440, 150, 60, 'Cầu thang lên tầng 2'],
    ['area', 185, 450, 190, 50, 'Máy in · Nước uống'], ['desk', 640, 450, 240, 50, 'Quầy lễ tân']],
  2: [['wc', 785, 20, 95, 63, 'WC Nam'], ['wc', 785, 87, 95, 63, 'WC Nữ'], ['area', 670, 220, 210, 90, 'Khu nghỉ · Pantry'],
    ['stair', 20, 410, 100, 90, 'Cầu thang']],
};

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const text = (x, y, s, cls = '') => `<text class="${cls}" x="${x}" y="${y}">${esc(s)}</text>`;
const doorPoint = ([x, y, w, h, d]) => (d === 'l' ? [x, y + h / 2] : [x + w / 2, d === 't' ? y : y + h]);
const door = (pos) => {
  const [x, y] = doorPoint(pos), d = pos[4];
  if (d === 'l') return `<path class="gap" d="M${x} ${y - 17}v34"/><path class="leaf" d="M${x} ${y - 17}h30a34 34 0 0 1-30 34"/>`;
  const s = d === 't' ? 1 : -1;
  return `<path class="gap" d="M${x - 17} ${y}h34"/><path class="leaf" d="M${x - 17} ${y}v${30 * s}a34 34 0 0 ${d === 't' ? 0 : 1} 34 ${-30 * s}"/>`;
};

function area([kind, x, y, w, h, label]) {
  let deco = '';
  if (kind === 'stair') for (let i = 12; i < w; i += 12) deco += `<path class="step" d="M${x + i} ${y}v${h}"/>`;
  return `<g class="${kind}"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8"/>${deco}${text(x + w / 2, y + h / 2, label)}</g>`;
}

/** Bàn ghế trang trí cho khu học chung (10 bàn A–J). */
const tables = () => 'ABCDEFGHIJ'.split('').map((t, i) => {
  const x = 60 + (i % 2) * 250, y = 75 + Math.floor(i / 2) * 58;
  const seats = [0, 1, 2, 3, 4].map((k) => `<circle cx="${x + 20 + k * 40}" cy="${y - 8}" r="6"/><circle cx="${x + 20 + k * 40}" cy="${y + 30}" r="6"/>`).join('');
  return `<g class="table">${seats}<rect x="${x}" y="${y}" width="200" height="22" rx="5"/>${text(x + 100, y + 11, `Bàn ${t}`)}</g>`;
}).join('');

/** Đường đi: tầng 1 bắt đầu từ cửa chính, tầng 2 bắt đầu từ cầu thang. */
function route(floor, pos) {
  const [dx, dy] = doorPoint(pos);
  let pts;
  if (floor === 1) pts = pos[4] === 'l' ? [[500, 505], [500, 415], [590, 415], [590, dy], [dx, dy]] : [[500, 505], [500, 415], [dx, 415], [dx, dy]];
  else {
    const corridor = pos[1] > 300 ? 345 : 185;
    pts = [[70, 410], [70, corridor], [dx, corridor], [dx, dy]];
  }
  const [sx, sy] = pts[0];
  return `<polyline class="route" points="${pts.map((p) => p.join(',')).join(' ')}"/><circle class="start" cx="${sx}" cy="${sy}" r="9"/>${text(sx + (floor === 1 ? -62 : 0), floor === 1 ? sy - 14 : sy - 16, 'Đi từ đây', 'from')}`;
}

/** Vẽ một tầng. hl: mã phòng cần tô và chỉ đường; states: {mã phòng: free|busy|maint}. */
exports.svg = ({ floor = 1, hl = null, states = {} } = {}) => {
  const rooms = db.q("SELECT id, name, capacity FROM rooms WHERE floor=? AND status!='HIDDEN' ORDER BY id", [floor]).filter((r) => ROOMS[r.name]);
  const shapes = rooms.map((r) => {
    const pos = ROOMS[r.name], [x, y, w, h] = pos, hall = r.name === 'Khu học chung';
    const label = r.name.replace('Phòng ', ''), cx = x + w / 2, cy = hall ? y + 22 : y + h / 2;
    return `<a href="/rooms/${r.id}" class="rm ${r.id === hl ? 'hl' : states[r.id] || 'free'}"><title>${esc(r.name)}</title><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6"/>`
      + `${hall ? tables() : ''}${text(cx, cy, hall ? `Khu học chung · ${r.capacity} chỗ` : label, 'name')}${door(pos)}</a>`;
  }).join('');
  const target = rooms.find((r) => r.id === hl);
  const entry = floor === 1
    ? `<path class="gap" d="M455 505h90"/><path class="leaf" d="M455 505v-35a45 35 0 0 1 45 35M545 505v-35a45 35 0 0 0-45 35"/>${text(500, 516, 'CỬA CHÍNH', 'entry')}`
    : '';
  return `<svg class="fp" viewBox="0 0 900 524" role="img" aria-label="Sơ đồ tầng ${floor}"><rect class="hallway" x="6" y="6" width="888" height="500" rx="14"/>`
    + `${AREAS[floor] ? AREAS[floor].map(area).join('') : ''}${shapes}${entry}${target ? route(floor, ROOMS[target.name]) : ''}</svg>`;
};
