'use strict';
/**
 * Gửi một webhook giả theo định dạng SePay tới server đang chạy (kiểm tra API Key và khớp mã đơn).
 * Ví dụ:  npm run webhook -- HPABCD1234 150000
 * Cần SEPAY_API_KEY trong .env trùng với server.
 */
const config = require('../src/config');

const [code, amount, url = `${config.BASE_URL}/webhooks/sepay`] = process.argv.slice(2);
if (!code || !/^\d+$/.test(amount || '')) {
  console.error('Cách dùng: npm run webhook -- <MÃ_THANH_TOÁN> <SỐ_TIỀN> [URL]');
  process.exit(1);
}
const now = Date.now();
fetch(url, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Authorization: `Apikey ${config.SEPAY_API_KEY}` },
  body: JSON.stringify({ id: now % 1e9, gateway: 'MBBank', transactionDate: new Date(now + 7 * 3600e3).toISOString().slice(0, 19).replace('T', ' '),
    accountNumber: config.SEPAY_ACCOUNT || '0123456789', code: null, content: `${code} thanh toan`, transferType: 'in', transferAmount: Number(amount), accumulated: 0,
    subAccount: config.SEPAY_VA || null, referenceCode: `FT${now}`, description: 'test' }),
}).then(async (r) => console.log(r.status, await r.text()))
  .catch((e) => { console.error(`Không gọi được ${url}: ${e.cause?.code || e.message}`); process.exitCode = 1; });
