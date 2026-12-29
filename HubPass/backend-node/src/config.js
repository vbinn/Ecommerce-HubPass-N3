'use strict';
/** Cấu hình: đọc file .env và thư mục instance/ ở gốc dự án. */
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');           // thư mục HubPass/
const APP = path.join(ROOT, 'hubpass');                     // giao diện và cấu trúc CSDL: templates, static, schema.sql

function loadDotenv() {
  const f = path.join(ROOT, '.env');
  if (!fs.existsSync(f)) return;
  for (let line of fs.readFileSync(f, 'utf8').split(/\r?\n/)) {
    line = line.trim();
    const i = line.indexOf('=');
    if (!line || line.startsWith('#') || i < 0) continue;
    const k = line.slice(0, i).trim();
    // Bỏ phần chú thích sau giá trị: DEV_SIMULATOR=1   # ghi chú
    const v = line.slice(i + 1).replace(/\s+#.*$/, '').trim().replace(/^["']|["']$/g, '');
    if (process.env[k] === undefined) process.env[k] = v;
  }
}
loadDotenv();

function secretKey() {
  if (process.env.SECRET_KEY) return process.env.SECRET_KEY;
  const f = path.join(ROOT, 'instance', 'secret.key');
  fs.mkdirSync(path.dirname(f), { recursive: true });
  if (!fs.existsSync(f)) fs.writeFileSync(f, crypto.randomBytes(32).toString('hex'), { mode: 0o600 });
  return fs.readFileSync(f, 'utf8').trim();
}

const env = (k, d) => process.env[k] ?? d;
const flag = (k, d) => env(k, d) === '1';

const config = {
  ROOT, APP,
  HOST: env('HOST', '127.0.0.1'),
  PORT: Number(env('PORT', '5000')),
  SECRET_KEY: secretKey(),
  // Đường dẫn tương đối trong .env được tính từ thư mục HubPass/
  DATABASE: path.resolve(ROOT, env('DATABASE', path.join('instance', 'hubpass.db'))),
  BASE_URL: env('BASE_URL', 'http://127.0.0.1:5000'),
  SEPAY_BANK: env('SEPAY_BANK', ''),
  SEPAY_ACCOUNT: env('SEPAY_ACCOUNT', '').trim(),
  SEPAY_VA: env('SEPAY_VA', '').trim(),
  SEPAY_API_KEY: env('SEPAY_API_KEY', ''),
  SEPAY_CODE_PREFIX: env('SEPAY_CODE_PREFIX', 'HP'),
  SEPAY_PG_ENV: env('SEPAY_PG_ENV', 'sandbox'),
  SEPAY_MERCHANT_ID: env('SEPAY_MERCHANT_ID', ''),
  SEPAY_SECRET_KEY: env('SEPAY_SECRET_KEY', ''),
  SEPAY_IPN_SECRET_KEY: env('SEPAY_IPN_SECRET_KEY', ''),
  DEV_SIMULATOR: flag('DEV_SIMULATOR', '1'),
  SHOW_DEV_LINKS: flag('SHOW_DEV_LINKS', '1'),
  BACKGROUND_JOBS: flag('BACKGROUND_JOBS', '1'),
  REQUIRE_EMAIL_VERIFICATION: flag('REQUIRE_EMAIL_VERIFICATION', '1'),
  SMTP_HOST: env('SMTP_HOST', ''),
  SMTP_PORT: Number(env('SMTP_PORT', '587')),
  SMTP_USER: env('SMTP_USER', ''),
  SMTP_PASSWORD: env('SMTP_PASSWORD', ''),
  SMTP_FROM: env('SMTP_FROM', 'HubPass <no-reply@hubpass.local>'),
  COOKIE_SECURE: flag('COOKIE_SECURE', '0'),
  REMEMBER_DAYS: 30,
  AUTO_SEED: true,
  TESTING: false,
};
module.exports = config;
