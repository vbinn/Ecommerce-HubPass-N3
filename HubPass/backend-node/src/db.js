'use strict';
/** SQLite (node:sqlite, có sẵn trong Node.js): giao dịch và hàm truy vấn. Mọi truy vấn đều tham số hóa (chống SQL Injection). */
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const config = require('./config');
const { asFloat } = require('./py');

let conn = null, depth = 0, cache = new Map();

function open() {
  close();
  fs.mkdirSync(path.dirname(config.DATABASE), { recursive: true });
  conn = new DatabaseSync(config.DATABASE);
  conn.exec('PRAGMA foreign_keys=ON');
  conn.exec('PRAGMA busy_timeout=30000');
  conn.exec('PRAGMA journal_mode=WAL');
  conn.exec(fs.readFileSync(path.join(config.APP, 'schema.sql'), 'utf8'));
  tx(migrate);
}
/** CSDL tạo từ bản cũ: thêm các cột còn thiếu, giữ nguyên dữ liệu. */
function migrate() {
  const add = (table, col, def) => {
    if (conn.prepare(`PRAGMA table_info(${table})`).all().some((c) => c.name === col)) return false;
    conn.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${def}`);
    return true;
  };
  add('combos', 'hours', 'INTEGER NOT NULL DEFAULT 0');
  add('combos', 'drink_qty', 'INTEGER NOT NULL DEFAULT 1');
  add('combos', 'list_price', 'INTEGER NOT NULL DEFAULT 0');
  add('bookings', 'seat_codes', 'TEXT');
  add('combo_orders', 'seat_codes', 'TEXT');
  add('combo_orders', 'hours', 'INTEGER NOT NULL DEFAULT 0');
  add('combo_orders', 'drink_qty', 'INTEGER NOT NULL DEFAULT 1');
  if (add('combo_orders', 'drinks_claimed', 'INTEGER NOT NULL DEFAULT 0')) conn.exec('UPDATE combo_orders SET drinks_claimed=1 WHERE drink_claimed_at IS NOT NULL');
  add('rooms', 'image', 'TEXT');
}
function close() {
  if (conn) conn.close();
  conn = null; depth = 0; cache = new Map();
}

function stmt(sql) {
  let s = cache.get(sql);
  if (!s) {
    s = conn.prepare(sql);
    s.setReadBigInts(true);                                 // để phân biệt cột INTEGER (BigInt) và REAL (number)
    if (cache.size > 500) cache.clear();
    cache.set(sql, s);
  }
  return s;
}
function toSql(v) {
  if (v === undefined || v === null) return null;
  if (typeof v === 'boolean') return v ? 1n : 0n;
  if (v instanceof Number) return v.valueOf();
  if (typeof v === 'number') return Number.isInteger(v) ? BigInt(v) : v;   // node:sqlite mặc định ghi number thành REAL
  return v;
}
function fromSql(row) {
  if (!row) return null;
  for (const k in row) {
    const v = row[k];
    if (typeof v === 'bigint') row[k] = Number(v);
    else if (typeof v === 'number') row[k] = asFloat(v);
  }
  return row;
}
/** args: mảng cho dấu ?, hoặc object cho tham số :ten */
const bind = (args) => (Array.isArray(args) ? args.map(toSql) : [Object.fromEntries(Object.entries(args).map(([k, v]) => [k, toSql(v)]))]);

const q = (sql, args = []) => stmt(sql).all(...bind(args)).map(fromSql);
const q1 = (sql, args = []) => fromSql(stmt(sql).get(...bind(args)));
const x = (sql, args = []) => stmt(sql).run(...bind(args));
function val(sql, args = [], def = null) {
  const r = q1(sql, args);
  return r ? (Object.values(r)[0] ?? def) : def;
}
function insert(table, vals) {
  const cols = Object.keys(vals);
  const r = x(`INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, Object.values(vals));
  return Number(r.lastInsertRowid);
}
function update(table, id, vals) {
  x(`UPDATE ${table} SET ${Object.keys(vals).map((k) => `${k}=?`).join(', ')} WHERE id=?`, [...Object.values(vals), id]);
}

/** Giao dịch ghi: BEGIN IMMEDIATE khóa ghi ngay để hai yêu cầu đồng thời không chen nhau. fn phải là hàm đồng bộ. */
function tx(fn) {
  if (depth > 0) {
    depth++;
    try { return fn(); } finally { depth--; }
  }
  conn.exec('BEGIN IMMEDIATE');
  depth = 1;
  try {
    const r = fn();
    conn.exec('COMMIT');
    return r;
  } catch (e) {
    try { conn.exec('ROLLBACK'); } catch { /* SQLite đã tự hủy giao dịch */ }
    throw e;
  } finally { depth = 0; }
}

const isIntegrityError = (e) => e?.code === 'ERR_SQLITE_ERROR' && (e.errcode & 0xff) === 19;
/** Sao lưu ra một file mới (an toàn cả khi đang có người dùng). */
const backupTo = (file) => x('VACUUM INTO ?', [file]);

module.exports = { open, close, q, q1, x, val, insert, update, tx, isIntegrityError, backupTo };
