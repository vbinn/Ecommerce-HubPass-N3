'use strict';
/** Biểu đồ SVG dựng phía server (không cần thư viện JS). */
const { fixed1 } = require('./py');
const { safe, escape, pyStr } = require('./templates');

function barChart(labels, values, { width = 640, height = 220, color = 'var(--blue)', fmt = pyStr } = {}) {
  if (!values.length) return safe('');
  const m = Math.max(...values) || 1, padL = 8, padB = 28, padT = 16, n = values.length;
  const bw = (width - padL * 2) / n;
  const parts = [`<svg viewBox="0 0 ${width} ${height}" class="chart" role="img" aria-label="Biểu đồ cột">`];
  values.forEach((v, i) => {
    const h = (height - padB - padT) * (v / m), x = padL + i * bw + bw * 0.15, y = height - padB - h, lab = escape(labels[i]);
    parts.push(`<rect x="${fixed1(x)}" y="${fixed1(y)}" width="${fixed1(bw * 0.7)}" height="${fixed1(Math.max(h, 0.5))}" fill="${color}" rx="2"><title>${lab}: ${escape(fmt(v))}</title></rect>`);
    if (n <= 16 || i % Math.max(1, Math.floor(n / 12)) === 0) {
      parts.push(`<text x="${fixed1(x + bw * 0.35)}" y="${height - 10}" text-anchor="middle" class="chart-lab">${lab}</text>`);
    }
  });
  return safe(parts.join('') + '</svg>');
}
/** Các mốc trục tung tròn số (1, 2, 5 × 10^k), không nhỏ hơn minStep. */
function ticks(max, minStep) {
  const raw = Math.max(max / 3, minStep), pow = 10 ** Math.floor(Math.log10(raw));
  const step = Math.max(minStep, [1, 2, 5, 10].find((k) => k * pow >= raw) * pow);
  return Array.from({ length: Math.ceil(max / step) + 1 }, (_, i) => i * step);
}
/** Biểu đồ cột của Dashboard: có trục, cột chồng khi nhiều chuỗi, chú giải và bảng số liệu. series = [{ name, values, color }] */
function columnFigure(title, labels, series, { fmt = pyStr, axis = fmt, minStep = 1, head = 'Ngày' } = {}) {
  const totals = labels.map((_, i) => series.reduce((s, x) => s + x.values[i], 0)), max = Math.max(0, ...totals);
  if (max <= 0) return safe('<p class="muted small">Chưa có dữ liệu trong khoảng thời gian này.</p>');
  const W = 640, H = 240, L = 64, R = 6, T = 12, B = 28, n = labels.length, bw = (W - L - R) / n, plot = H - T - B;
  const marks = ticks(max, minStep), top = marks.at(-1), y = (v) => T + plot * (1 - v / top), out = [];
  for (const m of marks) out.push(`<line x1="${L}" x2="${W - R}" y1="${fixed1(y(m))}" y2="${fixed1(y(m))}" class="${m ? 'grid-line' : 'base-line'}"/><text x="${L - 8}" y="${fixed1(y(m) + 5)}" text-anchor="end" class="chart-lab">${escape(axis(m))}</text>`);
  const every = Math.ceil(n / 8), w = Math.min(28, bw * 0.66);
  labels.forEach((raw, i) => {
    const lab = escape(raw), x = L + i * bw + (bw - w) / 2, tip = series.map((s) => (series.length > 1 ? `${escape(s.name)}: ` : '') + escape(fmt(s.values[i]))).join(' · ');
    let base = 0;
    const last = series.findLastIndex((s) => s.values[i] > 0);
    const bars = series.map((s, k) => {
      const v = s.values[i];
      if (v <= 0) return '';
      const y1 = y(base) - (base ? 2 : 0), y2 = Math.min(y1 - 1, y(base += v)), r = k === last ? Math.min(4, y1 - y2) : 0;
      return `<path d="M${fixed1(x)} ${fixed1(y1)}V${fixed1(y2 + r)}q0 ${fixed1(-r)} ${fixed1(r)} ${fixed1(-r)}h${fixed1(w - 2 * r)}q${fixed1(r)} 0 ${fixed1(r)} ${fixed1(r)}V${fixed1(y1)}z" fill="${s.color}"/>`;
    }).join('');
    out.push(`<g class="col"><title>${lab}: ${tip}</title><rect x="${fixed1(L + i * bw)}" y="${T}" width="${fixed1(bw)}" height="${plot}" class="hit"/>${bars}</g>`);
    if (i % every === 0) out.push(`<text x="${fixed1(x + w / 2)}" y="${H - 8}" text-anchor="middle" class="chart-lab">${lab}</text>`);
  });
  const legend = series.length < 2 ? '' : `<div class="legend dash-legend">${series.map((s) => `<span><i style="background:${s.color}"></i>${escape(s.name)}</span>`).join('')}</div>`;
  const rows = labels.map((l, i) => `<tr><th scope="row">${escape(l)}</th>${series.map((s) => `<td class="num">${escape(fmt(s.values[i]))}</td>`).join('')}</tr>`).join('');
  return safe(`${legend}<div class="chart-wrap"><svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="Biểu đồ cột: ${escape(title)}">${out.join('')}</svg></div>`
    + `<details class="chart-data"><summary>Xem bảng số liệu</summary><div class="table-wrap"><table class="table"><thead><tr><th>${escape(head)}</th>${series.map((s) => `<th class="num">${escape(s.name)}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div></details>`);
}
module.exports = { barChart, columnFigure };
