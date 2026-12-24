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
module.exports = { barChart };
