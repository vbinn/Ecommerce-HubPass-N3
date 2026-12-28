'use strict';
/** Khu vực quản trị: dashboard, danh mục, đơn, người dùng, thanh toán/đối soát, hoàn tiền, nhật ký, cấu hình, báo cáo, sao lưu. */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const clock = require('../clock');
const db = require('../db');
const ENT = require('./catalog');
const { barChart, columnFigure } = require('../charts');
const roomImage = require('../services/roomImage');
const { flash } = require('../context');
const { abort, file, redirect, render } = require('../http');
const { asFloat, cut, toFloat, toInt, ValueError } = require('../py');
const { hashPassword, requireRoles } = require('../security');
const { pyStr } = require('../templates');
const audit = require('../services/audit');
const bookings = require('../services/bookings');
const jobs = require('../services/jobs');
const loyalty = require('../services/loyalty');
const payments = require('../services/payments');
const reports = require('../services/reports');
const settings = require('../services/settings');
const { BusinessError, genCode, REF_TABLE } = require('../services/common');
const { DATE_RE, guard, intArg } = require('./helpers');
const { EMAIL_RE, passwordError } = require('./auth');

const adminOnly = requireRoles('ADMIN');
const ROLES = ['CUSTOMER', 'RECEPTION', 'FNB_STAFF', 'ADMIN'];
const pct = (v) => `${pyStr(v)}%`;

// ---------- dashboard ----------
const shortVnd = (v) => (v >= 1e6 ? `${pyStr(v / 1e6).replace('.', ',')} tr` : v >= 1e3 ? `${v / 1e3}k` : `${v}`);
const withPct = (rows, key) => { const max = Math.max(0, ...rows.map((r) => r[key])); return rows.map((r) => ({ ...r, pct: max > 0 ? Math.round((100 * r[key]) / max) : 0 })); };
function dashboard() {
  jobs.runAll();
  const one = (title, [labels, values], name, color, o) => columnFigure(title, labels, [{ name, values, color }], o);
  const b = reports.bookingSummary(30);
  return render('admin/dashboard.html', {
    k: reports.kpis(), b, rooms: reports.roomSummary(), cus: reports.customerSummary(30), cb: reports.comboSummary(30),
    rev_chart: one('Doanh thu 14 ngày', reports.revenueByDay(14), 'Đã nhận', 'var(--blue)', { fmt: clock.vnd, axis: shortVnd, minStep: 1000 }),
    occ_chart: one('Tỷ lệ lấp đầy phòng riêng 14 ngày', reports.occupancyByDay(14), 'Lấp đầy', 'var(--ink-2)', { fmt: pct }),
    peak_chart: one('Giờ cao điểm 30 ngày', reports.peakHours(30), 'Số đơn', 'var(--hl-d)', { head: 'Giờ' }),
    book_chart: columnFigure('Đơn phòng theo kênh 14 ngày', b.labels, [{ name: 'Đặt online', values: b.online, color: 'var(--ink)' }, { name: 'Tại quầy', values: b.walk_in, color: 'var(--hl-d)' }]),
    purposes: withPct(reports.revenueByPurpose(30).map(([name, v, n]) => ({ name, v, n })), 'v'),
    top_rooms: withPct(reports.topRoomTypes(), 'bookings'), top_fnb: withPct(reports.topFnb(), 'qty'),
  });
}

// ---------- danh mục (CRUD tổng quát) ----------
function opts(f) {
  if (!['types', 'types_null'].includes(f.opts)) return f.opts || [];
  const types = db.q('SELECT id, name FROM room_types ORDER BY capacity DESC').map((r) => [r.id, r.name]);
  return f.opts === 'types' ? types : [['', 'Tất cả loại phòng'], ...types];
}
function toForm(f, v) {
  if (v === null || v === undefined || v === '') return '';
  return f.type === 'datetime' ? clock.toLocal(clock.fromDb(v)).strftime('%Y-%m-%dT%H:%M') : v;
}
function show(f, v) {
  if (v === null || v === undefined || v === '') return '—';
  if (v === 0 && f.zero) return f.zero;
  if (f.type === 'bool') return v ? '✔' : '—';
  if (f.type === 'money') return clock.vnd(v);
  if (f.type === 'datetime') return clock.fmtDt(v);
  if (f.type === 'select') return opts(f).find(([a]) => String(a) === String(v))?.[1] ?? v;
  return v;
}
function parse(f, raw) {
  const { type: t, label } = f, fail = (msg) => { throw new BusinessError(msg); };
  const must = (fn, msg) => { try { return fn(); } catch (e) { if (e instanceof ValueError) fail(msg); throw e; } };
  raw = (raw || '').trim();
  if (t === 'bool') return raw ? 1 : 0;
  if (raw === '') {
    if (f.req) fail(`Vui lòng nhập: ${label}.`);
    if (f.nullable || f.opts === 'types_null') return null;
    return ['number', 'money', 'float'].includes(t) ? 0 : '';
  }
  switch (t) {
    case 'number': case 'money': {
      const v = must(() => toInt(raw), `${label} phải là số nguyên.`);
      if (v < (f.lo ?? 0) || (f.hi !== undefined && v > f.hi)) fail(`${label} nằm ngoài khoảng cho phép.`);
      return v;
    }
    case 'float': {
      const v = must(() => toFloat(raw), `${label} phải là số.`);
      if (v <= 0 || v > 10) fail(`${label} phải lớn hơn 0 và không quá 10.`);
      return asFloat(v);
    }
    case 'time':
      if (!/^\d{2}:\d{2}$/.test(raw)) fail(`${label} phải có dạng HH:MM.`);
      return raw;
    case 'date':
      must(() => clock.parseDay(raw), `${label} phải có dạng YYYY-MM-DD.`);
      return raw;
    case 'datetime':
      return must(() => { const [d, h] = raw.split('T'); return clock.toDb(clock.parseLocal(d, h)); }, `${label} không hợp lệ.`);
    case 'select':
      if (!opts(f).some(([a]) => String(a) === raw)) fail(`Giá trị không hợp lệ cho: ${label}.`);
      return typeof f.opts === 'string' ? Number(raw) : raw;
    default:
      if (f.pattern && !f.pattern.test(raw)) fail(`${label} không đúng định dạng.`);
      return cut(raw, 1000);
  }
}

const affectedBookings = (roomId) => db.q("SELECT * FROM bookings WHERE room_id=? AND status IN ('CONFIRMED','PENDING_PAYMENT') AND end_at>? ORDER BY start_at", [roomId, clock.nowDb()]);

function entityList(c) {
  const entity = c.params.entity, s = ENT[entity];
  return render('admin/list.html', { s, entity, show, rows: db.q(`SELECT * FROM ${s.table} ORDER BY ${s.order}`), cols: s.cols.map((n) => s.fields.find((f) => f.name === n)) });
}

function saveEntity(c, entity, s, row) {
  const vals = Object.fromEntries(s.fields.map((f) => [f.name, parse(f, c.form.get(f.name))]));
  if (entity === 'rooms' && vals.capacity < 1) throw new BusinessError('Sức chứa phải lớn hơn 0.');
  if (['promotions', 'vouchers'].includes(entity) && vals.ends_at <= vals.starts_at) throw new BusinessError('Thời điểm kết thúc phải sau thời điểm bắt đầu.');
  if (entity === 'pricing_rules' && vals.end_time <= vals.start_time) throw new BusinessError('Giờ kết thúc phải sau giờ bắt đầu.');
  if (entity === 'combos' && vals.list_price && vals.list_price < vals.price) throw new BusinessError('Giá mua lẻ không được thấp hơn giá combo. Để 0 nếu không muốn hiện mức ưu đãi.');
  if (s.unique) {
    const key = (v) => String(v).normalize('NFC').toLowerCase(), f = s.unique;
    if (db.q(`SELECT id, ${f} AS v FROM ${s.table}`).some((r) => r.id !== row?.id && key(r.v) === key(vals[f]))) throw new BusinessError(`Đã có mục tên "${vals[f]}". Hãy đặt tên khác.`);
  }
  const id = db.tx(() => {
    let rid = row?.id;
    if (row) db.update(s.table, rid, vals);
    else {
      if (s.stamped) vals.created_at = clock.nowDb();
      rid = db.insert(s.table, vals);
      if (entity === 'rooms') db.insert('iot_devices', { room_id: rid, name: `Khóa cửa ${vals.name}`, device_key: genCode('DEV', 12) });
    }
    audit.log(`${entity}.${row ? 'update' : 'create'}`, entity, rid, { before: row, after: vals });
    return rid;
  });
  flash('Đã lưu.', 'success');
  const n = entity === 'rooms' && vals.status === 'MAINTENANCE' ? affectedBookings(id).length : 0;
  if (!n) return redirect(`/admin/${entity}`);
  flash(`Phòng đang bảo trì còn ${n} đơn bị ảnh hưởng. Hãy xử lý bên dưới (đổi phòng hoặc hủy + hoàn 100% + voucher đền bù).`, 'warn');
  return redirect(`/admin/rooms/${id}/edit`);
}

function entityEdit(c) {
  const entity = c.params.entity, s = ENT[entity], rid = c.params.id ? +c.params.id : null;
  let row = rid ? db.q1(`SELECT * FROM ${s.table} WHERE id=?`, [rid]) : null, vals;
  if (rid && !row) abort(404);
  if (c.method === 'POST') {
    try { return saveEntity(c, entity, s, row); }
    catch (e) {
      if (e instanceof BusinessError) flash(e.message, 'error');
      else if (db.isIntegrityError(e)) flash('Giá trị bị trùng hoặc vi phạm ràng buộc (ví dụ tên/mã đã tồn tại).', 'error');
      else throw e;
    }
    row = { ...row, ...c.form.to_dict() };                  // giữ lại những gì vừa nhập
    vals = Object.fromEntries(s.fields.map((f) => [f.name, c.form.get(f.name, '')]));
  } else vals = Object.fromEntries(s.fields.map((f) => [f.name, toForm(f, row ? row[f.name] : f.type === 'bool' && ['active', 'is_public'].includes(f.name) ? 1 : f.def ?? '')]));
  const images = entity === 'rooms' && rid ? roomImage.list(rid) : [];
  return render('admin/form.html', { images, s, entity, row, vals, opts, rid, affected: entity === 'rooms' && rid ? affectedBookings(rid) : [] });
}

function entityArchive(c) {
  const entity = c.params.entity, s = ENT[entity], rid = +c.params.id, row = db.q1(`SELECT * FROM ${s.table} WHERE id=?`, [rid]);
  if (!row || !s.archive) abort(404);
  if (s.archive === 'delete') db.x(`DELETE FROM ${s.table} WHERE id=?`, [rid]);
  else db.x(`UPDATE ${s.table} SET ${s.archive[0]}=? WHERE id=?`, [s.archive[1], rid]);
  audit.log(`${entity}.archive`, entity, rid, { before: row });
  if (entity === 'combos') {
    const n = db.val("SELECT COUNT(*) FROM combo_orders WHERE combo_id=? AND status IN ('PENDING_PAYMENT','CONFIRMED','IN_USE')", [rid], 0);
    flash(`Đã ẩn "${row.name}", khách không mua được nữa.${n ? ` ${n} đơn đã đặt vẫn dùng bình thường.` : ''}`, 'success');
  } else flash('Đã cập nhật.', 'success');
  return redirect(`/admin/${entity}`);
}

/** Hiện lại mục đã ẩn (chỉ danh mục có khai báo restore). */
function entityRestore(c) {
  const entity = c.params.entity, s = ENT[entity], rid = +c.params.id, row = db.q1(`SELECT * FROM ${s.table} WHERE id=?`, [rid]);
  if (!row || !s.restore) abort(404);
  db.x(`UPDATE ${s.table} SET ${s.restore[0]}=? WHERE id=?`, [s.restore[1], rid]);
  audit.log(`${entity}.restore`, entity, rid, { before: row });
  flash(`Đã bán lại "${row.name}".`, 'success');
  return redirect(`/admin/${entity}`);
}

function cancelAffected(c) {
  let n = 0;
  for (const b of affectedBookings(+c.params.id)) {
    try { bookings.cancel(b, c.user, true, 'Phòng bảo trì/sự cố'); n++; } catch (e) { if (!(e instanceof BusinessError)) throw e; }
  }
  flash(`Đã hủy ${n} đơn bị ảnh hưởng (hoàn 100%, hoàn voucher, tặng voucher đền bù).`, 'success');
  return redirect(`/admin/rooms/${c.params.id}/edit`);
}

// ---------- ảnh phòng ----------
function imageAction(c) {
  const rid = +c.params.id, action = c.params.action;
  if (!db.q1('SELECT id FROM rooms WHERE id=?', [rid])) abort(404);
  try {
    if (action === 'add') roomImage.add(rid, c.form.get('image'));
    else if (action === 'cover') roomImage.setCover(rid, +c.form.get('image_id'));
    else roomImage.remove(rid, +c.form.get('image_id'));
    audit.log(`rooms.image_${action}`, 'rooms', rid, {});
    flash('Đã cập nhật ảnh.', 'success');
  } catch (e) {
    if (!(e instanceof BusinessError)) throw e;
    flash(e.message, 'error');
  }
  return redirect(`/admin/rooms/${rid}/edit`);
}

// ---------- danh sách có lọc + phân trang ----------
class Where {
  constructor() { this.conds = ['1=1']; this.args = []; }
  add(cond, ...args) { this.conds.push(cond); this.args.push(...args); }
  toString() { return this.conds.join(' AND '); }
}
/** Trả về {rows, page, pages, total}. countFrom: "bảng bí danh" để đếm; select: phần SELECT ... FROM ...; order: thứ tự. */
function paged(c, w, countFrom, select, order, per = 25) {
  const total = db.val(`SELECT COUNT(*) FROM ${countFrom} WHERE ${w}`, w.args, 0), page = intArg(c.args, 'page', 1, 1);
  return { rows: db.q(`${select} WHERE ${w} ORDER BY ${order} LIMIT ? OFFSET ?`, [...w.args, per, (page - 1) * per]), a: c.args, page, pages: Math.max(1, Math.ceil(total / per)), total };
}

function bookingsList(c) {
  const a = c.args, w = new Where();
  if (a.get('status')) w.add('b.status=?', a.get('status'));
  if (a.get('channel')) w.add('b.channel=?', a.get('channel'));
  if (intArg(a, 'room')) w.add('b.room_id=?', intArg(a, 'room'));
  if (a.get('q')) w.add('(b.code=? OR b.customer_name LIKE ? OR b.customer_phone LIKE ?)', a.get('q').toUpperCase(), `%${a.get('q')}%`, `%${a.get('q')}%`);
  if (DATE_RE.test(a.get('from', ''))) w.add("date(b.start_at,'+7 hours')>=?", a.get('from'));
  if (DATE_RE.test(a.get('to', ''))) w.add("date(b.start_at,'+7 hours')<=?", a.get('to'));
  return render('admin/bookings.html', { ...paged(c, w, 'bookings b', 'SELECT b.*, r.name AS room_name FROM bookings b JOIN rooms r ON r.id=b.room_id', 'b.created_at DESC'),
    rooms: db.q('SELECT id,name FROM rooms ORDER BY name') });
}
function paymentsList(c) {
  const a = c.args, w = new Where();
  for (const col of ['status', 'purpose', 'method']) if (a.get(col)) w.add(`p.${col}=?`, a.get(col));
  if (a.get('q')) w.add('p.code LIKE ?', `%${a.get('q').toUpperCase()}%`);
  return render('admin/payments.html', paged(c, w, 'payments p', 'SELECT p.* FROM payments p', 'p.id DESC'));
}
function auditView(c) {
  const a = c.args, w = new Where();
  if (a.get('action')) w.add('l.action LIKE ?', `${a.get('action')}%`);
  if (a.get('role')) w.add('l.actor_role=?', a.get('role'));
  if (a.get('q')) w.add('(l.entity_id=? OR l.reason LIKE ?)', a.get('q'), `%${a.get('q')}%`);
  return render('admin/audit.html', paged(c, w, 'audit_logs l', 'SELECT l.*, u.full_name FROM audit_logs l LEFT JOIN users u ON u.id=l.actor_id', 'l.id DESC', 40));
}
const comboOrders = () => render('admin/combo_orders.html', { rows: db.q('SELECT o.*, c.name AS combo_name FROM combo_orders o JOIN combos c ON c.id=o.combo_id ORDER BY o.id DESC LIMIT 200') });

// ---------- người dùng ----------
function users(c) {
  const role = c.args.get('role', ''), q = c.args.get('q', '').trim(), w = new Where();
  if (role) w.add('role=?', role);
  if (q) w.add('(email LIKE ? OR full_name LIKE ? OR phone LIKE ? OR member_code=?)', `%${q}%`, `%${q}%`, `%${q}%`, q.toUpperCase());
  return render('admin/users.html', { role, q, rows: db.q(`SELECT * FROM users WHERE ${w} ORDER BY role, id DESC LIMIT 200`, w.args) });
}
function userNew(c) {
  const f = c.form;
  if (c.method === 'POST') {
    const email = f.get('email', '').trim().toLowerCase(), role = f.get('role', ''), name = f.get('full_name', '').trim();
    const err = (!EMAIL_RE.test(email) && 'Email không hợp lệ.') || (!ROLES.includes(role) && 'Vai trò không hợp lệ.') || passwordError(f.get('password', ''))
      || ([...name].length < 2 && 'Vui lòng nhập họ tên.') || (db.q1('SELECT 1 FROM users WHERE email=?', [email]) && 'Email đã tồn tại.');
    if (!err) {
      const id = db.insert('users', { email, password_hash: hashPassword(f.get('password')), full_name: name, phone: f.get('phone', '').trim() || null, role, email_verified: 1,
        member_code: role === 'CUSTOMER' ? genCode('HP', 6) : null, created_at: clock.nowDb() });
      audit.log('user.create', 'user', id, { after: { email, role } });
      flash('Đã tạo tài khoản.', 'success');
      return redirect(`/admin/users/${id}`);
    }
    flash(err, 'error');
  }
  return render('admin/user_new.html', { f });
}
const USER_ACTIONS = {
  profile(c, u) {
    const f = c.form, role = f.get('role'), status = f.get('status');
    if (!ROLES.includes(role) || !['ACTIVE', 'LOCKED'].includes(status)) throw new BusinessError('Dữ liệu không hợp lệ.');
    if (u.id === c.user.id && (role !== 'ADMIN' || status !== 'ACTIVE')) throw new BusinessError('Bạn không thể tự hạ quyền hoặc tự khóa tài khoản của mình.');
    db.x('UPDATE users SET full_name=?, phone=?, role=?, status=? WHERE id=?', [f.get('full_name', '').trim(), f.get('phone', '').trim() || null, role, status, u.id]);
    audit.log('user.update', 'user', u.id, { before: { role: u.role, status: u.status }, after: { role, status } });
  },
  password(c, u) {
    const err = passwordError(c.form.get('password', ''));
    if (err) throw new BusinessError(err);
    db.x('UPDATE users SET password_hash=?, failed_logins=0, locked_until=NULL WHERE id=?', [hashPassword(c.form.get('password')), u.id]);
    audit.log('user.reset_password', 'user', u.id);
  },
  points(c, u) {
    let points;
    try { points = toInt(c.form.get('points') || 0); } catch { throw new BusinessError('Dữ liệu không hợp lệ.'); }
    const note = c.form.get('note', '').trim();
    if (!note) throw new BusinessError('Vui lòng ghi lý do điều chỉnh điểm.');
    loyalty.addPoints(u.id, points, 'ADJUST', `admin:${c.user.id}`, note);
    audit.log('user.points', 'user', u.id, { after: { points }, reason: note });
  },
};
function userDetail(c) {
  const id = +c.params.id, u = db.q1('SELECT * FROM users WHERE id=?', [id]);
  if (!u) abort(404);
  if (c.method === 'POST') {
    const act = c.form.get('do');
    guard(() => { if (Object.hasOwn(USER_ACTIONS, act)) USER_ACTIONS[act](c, u); flash('Đã cập nhật.', 'success'); }, () => {});
    return redirect(`/admin/users/${id}`);
  }
  return render('admin/user.html', { u, tier: loyalty.tierFor(u), noshow: bookings.noShowCount(id),
    bookings: db.q('SELECT b.*, r.name AS room_name FROM bookings b JOIN rooms r ON r.id=b.room_id WHERE b.user_id=? ORDER BY b.start_at DESC LIMIT 15', [id]),
    txs: db.q('SELECT * FROM loyalty_transactions WHERE user_id=? ORDER BY id DESC LIMIT 10', [id]) });
}

// ---------- đối soát, hoàn tiền ----------
const TXN = 'SELECT t.*, p.code AS pay_code FROM bank_transactions t LEFT JOIN payments p ON p.id=t.payment_id WHERE t.status';
const reconciliation = () => render('admin/reconciliation.html', { open_: db.q(`${TXN} IN ('UNMATCHED','LATE') ORDER BY t.id DESC`),
  recent: db.q(`${TXN} NOT IN ('UNMATCHED','LATE') ORDER BY t.id DESC LIMIT 40`) });
function reconcileAction(c) {
  const id = +c.params.id;
  guard(() => {
    switch (c.params.action) {
      case 'assign': payments.resolveAssign(id, c.form.get('code', ''), c.user); break;
      case 'refund': payments.resolveRefund(id, c.user); break;
      case 'restore': payments.resolveRestore(id, c.user); break;
      case 'ignore': payments.ignoreTx(id, c.user, cut(c.form.get('note', ''), 100)); break;
      default: abort(404);
    }
    flash('Đã xử lý giao dịch.', 'success');
  }, () => {});
  return redirect('/admin/reconciliation');
}
function refunds(c) {
  const status = c.args.get('status', 'DUE');
  const rows = db.q('SELECT f.*, u.full_name, u.email FROM refunds f LEFT JOIN users u ON u.id=f.user_id WHERE f.status=? ORDER BY f.id DESC LIMIT 200', [status]);
  const refs = Object.fromEntries(rows.map((r) => [r.id, (r.ref_id && db.val(`SELECT code FROM ${REF_TABLE[r.ref_type]} WHERE id=?`, [r.ref_id])) || '—']));
  return render('admin/refunds.html', { rows, status, refs });
}
function refundDone(c) {
  guard(() => { payments.completeRefund(+c.params.id, c.user, c.form.get('bank_ref', ''), cut(c.form.get('note', ''), 200)); flash('Đã đánh dấu hoàn tiền.', 'success'); }, () => {});
  return redirect('/admin/refunds');
}

// ---------- cấu hình ----------
function settingsView(c) {
  if (c.method === 'GET') return render('admin/settings.html', { groups: settings.allGrouped() });
  const f = c.form;
  guard(() => {
    const changed = {};
    for (const [key, [def, label]] of Object.entries(settings.DEFAULTS)) {
      if (!f.has(key)) continue;
      const v = f.get(key).trim();
      if (v === '') throw new BusinessError(`Vui lòng nhập: ${label}.`);
      if (['open_time', 'close_time'].includes(key)) {
        if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(v)) throw new BusinessError(`${label} phải có dạng HH:MM.`);
      } else if (/^-?\d+(\.\d+)?$/.test(def)) {
        let n;
        try { n = toFloat(v); } catch { throw new BusinessError(`${label} phải là số.`); }
        if (n < 0) throw new BusinessError(`${label} không được âm.`);
      }
      if (v !== settings.get(key)) changed[key] = { from: settings.get(key), to: v };
    }
    if (f.get('open_time', settings.get('open_time')) >= f.get('close_time', settings.get('close_time'))) throw new BusinessError('Giờ mở cửa phải sớm hơn giờ đóng cửa.');
    const n = Object.keys(changed).length;
    for (const [k, ch] of Object.entries(changed)) settings.setValue(k, ch.to);
    if (n) audit.log('settings.update', 'settings', null, { after: changed });
    flash(n ? `Đã lưu ${n} thay đổi.` : 'Không có thay đổi.', 'success');
  }, () => {});
  return redirect('/admin/settings');
}

// ---------- báo cáo, xuất CSV, sao lưu ----------
const reportsView = () => render('admin/reports.html', {
  rev: barChart(...reports.revenueByDay(30), { fmt: clock.vnd }), peak: barChart(...reports.peakHours(30), { color: 'var(--hl-d)' }),
  occ: barChart(...reports.occupancyByDay(30), { color: 'var(--ink-2)', fmt: pct }), purposes: reports.revenueByPurpose(30), top_rooms: reports.topRoomTypes(30, 10),
  top_fnb: reports.topFnb(30, 10), top_combos: reports.topCombos(30), k: reports.kpis(), d_from: clock.localNow().minus(29 * clock.DAY).strftime('%Y-%m-%d'), d_to: clock.localToday(),
});
const EXPORTS = {
  payments: [['Mã thanh toán', 'Mục đích', 'Loại đối tượng', 'Phương thức', 'Số tiền', 'Đã nhận', 'Trạng thái', 'Thời điểm tạo', 'Thời điểm thanh toán'],
    "SELECT * FROM payments WHERE date(created_at,'+7 hours') BETWEEN ? AND ? ORDER BY id",
    (r) => [r.code, r.purpose, r.ref_type, r.method, r.amount, r.paid_amount, r.status, clock.fmtDt(r.created_at), clock.fmtDt(r.paid_at)]],
  bookings: [['Mã đơn', 'Khách', 'SĐT', 'Phòng', 'Bắt đầu', 'Kết thúc', 'Trạng thái', 'Thanh toán', 'Kênh', 'Tổng tiền', 'Đã hoàn'],
    "SELECT b.*, r.name AS room_name FROM bookings b JOIN rooms r ON r.id=b.room_id WHERE date(b.start_at,'+7 hours') BETWEEN ? AND ? ORDER BY b.start_at",
    (r) => [r.code, r.customer_name, r.customer_phone, r.room_name, clock.fmtDt(r.start_at), clock.fmtDt(r.end_at), r.status, r.payment_status, r.channel, r.total_amount, r.refunded_amount]],
  refunds: [['ID', 'Loại', 'Số tiền', 'Lý do', 'Trạng thái', 'Tạo lúc', 'Hoàn lúc', 'Mã GD hoàn'],
    "SELECT * FROM refunds WHERE date(created_at,'+7 hours') BETWEEN ? AND ? ORDER BY id",
    (r) => [r.id, r.ref_type, r.amount, r.reason, r.status, clock.fmtDt(r.created_at), clock.fmtDt(r.done_at), r.bank_ref]],
};
function exportCsv(c) {
  const kind = c.params.kind, from = c.args.get('from', ''), to = c.args.get('to', '');
  if (!DATE_RE.test(from) || !DATE_RE.test(to)) abort(400);
  if (!Object.hasOwn(EXPORTS, kind)) abort(404);
  const [head, sql, row] = EXPORTS[kind], csv = reports.toCsv(head, db.q(sql, [from, to]).map(row));
  audit.log('report.export', 'export', kind, { after: { from, to } });
  return file(csv, 'text/csv; charset=utf-8', `hubpass-${kind}-${from}-${to}.csv`);
}
function backup() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hubpass-')), tmp = path.join(dir, 'backup.db');
  try {
    db.backupTo(tmp);
    audit.log('backup.download', 'database');
    return file(fs.readFileSync(tmp), 'application/octet-stream', `hubpass-backup-${clock.localNow().strftime('%Y%m%d-%H%M')}.db`);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

const outbox = () => render('admin/outbox.html', { rows: db.q('SELECT * FROM email_outbox ORDER BY id DESC LIMIT 100') });
const reviews = () => render('admin/reviews.html', { rows: db.q('SELECT v.*, u.full_name, r.name AS room_name FROM reviews v JOIN users u ON u.id=v.user_id JOIN rooms r ON r.id=v.room_id ORDER BY v.id DESC LIMIT 100') });
function reviewToggle(c) {
  const id = +c.params.id, r = db.q1('SELECT * FROM reviews WHERE id=?', [id]);
  if (!r) abort(404);
  const status = r.status === 'VISIBLE' ? 'HIDDEN' : 'VISIBLE';
  db.x('UPDATE reviews SET status=? WHERE id=?', [status, id]);
  audit.log('review.toggle', 'review', id, { before: { status: r.status }, after: { status } });
  return redirect('/admin/reviews');
}

module.exports = (r) => {
  const E = `/admin/:entity(${Object.keys(ENT).join('|')})`;
  r.get('/admin', adminOnly(dashboard));
  r.get(E, adminOnly(entityList));
  r.both(`${E}/new`, adminOnly(entityEdit));
  r.both(`${E}/:id(\\d+)/edit`, adminOnly(entityEdit));
  r.post(`${E}/:id(\\d+)/archive`, adminOnly(entityArchive));
  r.post(`${E}/:id(\\d+)/restore`, adminOnly(entityRestore));
  r.post('/admin/rooms/:id(\\d+)/cancel-affected', adminOnly(cancelAffected));
  r.post('/admin/rooms/:id(\\d+)/images/:action(add|cover|delete)', adminOnly(imageAction));
  r.get('/admin/bookings', requireRoles('ADMIN', 'RECEPTION')(bookingsList));
  r.get('/admin/combo-orders', adminOnly(comboOrders));
  r.get('/admin/users', adminOnly(users));
  r.both('/admin/users/new', adminOnly(userNew));
  r.both('/admin/users/:id(\\d+)', adminOnly(userDetail));
  r.get('/admin/payments', adminOnly(paymentsList));
  r.get('/admin/reconciliation', adminOnly(reconciliation));
  r.post('/admin/reconciliation/:id(\\d+)/:action', adminOnly(reconcileAction));
  r.get('/admin/refunds', adminOnly(refunds));
  r.post('/admin/refunds/:id(\\d+)/done', adminOnly(refundDone));
  r.get('/admin/audit', adminOnly(auditView));
  r.both('/admin/settings', adminOnly(settingsView));
  r.get('/admin/reports', adminOnly(reportsView));
  r.get('/admin/export/:kind.csv', adminOnly(exportCsv));
  r.get('/admin/outbox', adminOnly(outbox));
  r.get('/admin/reviews', adminOnly(reviews));
  r.post('/admin/reviews/:id(\\d+)/toggle', adminOnly(reviewToggle));
  r.get('/admin/backup', adminOnly(backup));
};
