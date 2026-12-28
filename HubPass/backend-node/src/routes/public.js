'use strict';
/** Trang công khai: trang chủ, tìm/lọc phòng, chi tiết phòng, combo, thực đơn, bản đồ, sơ đồ tầng, nội dung pháp lý. */
const clock = require('../clock');
const db = require('../db');
const { abort, render, json } = require('../http');
const access = require('../services/access');
const availability = require('../services/availability');
const combos = require('../services/combos');
const pricing = require('../services/pricing');
const settings = require('../services/settings');
const { BusinessError } = require('../services/common');
const { DATE_RE, getRoom, intArg, parseRange, ratingMap } = require('./helpers');

/** Ngày hiện trên bảng giờ: cùng ngày với khung giờ đặt mặc định đầu tiên còn hợp lệ. */
function boardDay(start = defaultStart()) {
  return start
    ? start.strftime('%Y-%m-%d')
    : clock.localToday();
}
function defaultStart() {
  const now = clock.now();
  const step = settings.getInt('slot_minutes');
  const duration = settings.getInt('min_hours') * clock.HOUR;
  const earliest = now.plus(
    settings.getInt('min_notice_minutes') * clock.MIN
  );
  const limit = now.plus(
    settings.getInt('advance_days') * clock.DAY
  );

  if (step <= 0 || duration <= 0) return null;

  for (
    let day = clock.toLocal(earliest).startOfDay();
    day <= clock.toLocal(limit).startOfDay();
    day = day.plus(clock.DAY)
  ) {
    const w = availability.dayWindow(
      day.strftime('%Y-%m-%d')
    );

    if (!w) continue;

    let start = new clock.Dt(
      Math.ceil(
        Math.max(+earliest, +w[0]) / clock.MIN
      ) * clock.MIN
    );

    for (
      ;
      start <= limit && start.plus(duration) <= w[1];
      start = start.plus(clock.MIN)
    ) {
      if (clock.toLocal(start).minute % step !== 0) continue;

      try {
        availability.validateWindow(
          start, start.plus(duration)
        );
        return clock.toLocal(start);
      } catch (e) {
        if (!(e instanceof BusinessError)) throw e;
      }
    }
  }

  return null;
}
const maxDate = () => clock.localNow().plus(settings.getInt('advance_days') * clock.DAY).strftime('%Y-%m-%d');
/** ?date= hợp lệ, nếu không thì hôm nay */
function dayArg(args) {
  const d = args.get('date') || '';
  if (!DATE_RE.test(d)) return clock.localToday();
  try { clock.parseDay(d); return d; } catch { return clock.localToday(); }
}

//Hàm trả về danh sách giờ bắt đầu và các thời lượng nguyên hợp lệ tương ứng
function bookingOptions(day) {
  if (!DATE_RE.test(day || '') ||
    day < clock.localToday() ||
    day > maxDate()) return [];

  try {
    clock.parseDay(day);
  } catch {
    return [];
  }

  const w = availability.dayWindow(day);
  if (!w) return [];

  const step = settings.getInt('slot_minutes');
  const min = Math.max(1, settings.getInt('min_hours'));
  const max = Math.min(24, settings.getInt('max_hours'));

  if (step <= 0 || min > max) return [];

  const earliest = clock.now().plus(
    settings.getInt('min_notice_minutes') * clock.MIN
  );

  const slots = [];

  let t = new clock.Dt(
    Math.ceil(
      Math.max(+earliest, +w[0]) / clock.MIN
    ) * clock.MIN
  );

  for (
    ;
    t.plus(min * clock.HOUR) <= w[1];
    t = t.plus(clock.MIN)
  ) {
    if (clock.toLocal(t).minute % step !== 0) continue;

    const hours = [];

    for (let h = min; h <= max; h++) {
      const end = t.plus(h * clock.HOUR);
      if (end > w[1]) break;

      try {
        availability.validateWindow(t, end);
        hours.push(h);
      } catch (e) {
        if (!(e instanceof BusinessError)) throw e;
      }
    }

    if (hours.length) {
      slots.push({
        start: clock.toLocal(t).strftime('%H:%M'),
        hours
      });
    }
  }

  return slots;
}

function home() {
  const start = defaultStart();
  const day = boardDay(start), now = clock.nowDb(), [labels, rows] = availability.dayBoard(day);
  const bookingSlots = bookingOptions(day);
  const boardWindow = availability.dayWindow(day);

  const boardStarts = labels.map((_, i) =>
    clock.toLocal(
      boardWindow[0].plus(i * clock.HOUR)
    ).strftime('%H:%M')
  );

  const validBoardStarts = new Set(
    bookingSlots
      .filter(slot => slot.hours.includes(1))
      .map(slot => slot.start)
  );

  for (const row of rows) {
    row.cells = row.cells.map((cell, i) =>
      validBoardStarts.has(boardStarts[i])
        ? cell
        : { state: 'past', n: 0 }
    );
  }
  return render('public/home.html', {
    labels: boardStarts.map(s =>
      s.endsWith(':00') ? s.slice(0, 2) : s
    ),
    rows,
    board_starts: boardStarts,
    board_day: day, today: clock.localToday(), now_hour: clock.localNow().hour, hall: access.hallStatus(), combos: combos.activeCombos(),
    cancel_hours: settings.getInt('cancel_full_hours'),
    default_start: start,
    booking_slots: bookingSlots,
    max_date: maxDate(),
    promos: db.q('SELECT p.*, t.name AS type_name FROM promotions p LEFT JOIN room_types t ON t.id=p.room_type_id '
      + 'WHERE p.active=1 AND p.starts_at<=? AND p.ends_at>=? ORDER BY p.discount_percent DESC', [now, now]),
    vouchers: db.q('SELECT * FROM vouchers WHERE active=1 AND is_public=1 AND starts_at<=? AND ends_at>=? ORDER BY id LIMIT 4', [now, now]),
    types: db.q("SELECT t.*, (SELECT image FROM rooms r WHERE r.type_id=t.id AND r.status='ACTIVE' AND r.image IS NOT NULL ORDER BY r.name LIMIT 1) AS image FROM room_types t ORDER BY t.capacity DESC"),
    counts: Object.fromEntries(db.q("SELECT type_id, COUNT(*) n FROM rooms WHERE status='ACTIVE' GROUP BY type_id").map((r) => [r.type_id, r.n])),
    best: db.q('SELECT r.id, r.name, r.image, t.name AS type_name, t.price_per_hour, t.booking_mode, r.capacity, COUNT(b.id) n, '
      + "(SELECT AVG(rating) FROM reviews v WHERE v.room_id=r.id AND v.status='VISIBLE') AS avg_rating "
      + "FROM rooms r JOIN room_types t ON t.id=r.type_id LEFT JOIN bookings b ON b.room_id=r.id AND b.status IN ('CONFIRMED','IN_USE','COMPLETED') "
      + "WHERE r.status='ACTIVE' GROUP BY r.id ORDER BY n DESC LIMIT 4"),
    reviews: db.q('SELECT v.*, u.full_name, r.name AS room_name FROM reviews v JOIN users u ON u.id=v.user_id JOIN rooms r ON r.id=v.room_id '
      + "WHERE v.status='VISIBLE' AND length(v.comment)>10 ORDER BY v.created_at DESC LIMIT 3"),
  });
}

const SORT = { price_asc: (r) => r.price_per_hour, price_desc: (r) => -r.price_per_hour, cap: (r) => r.capacity, cap_desc: (r) => -r.capacity, rating: (r) => -(r.rating || 0) };

function rooms(c) {
  const a = c.args, people = intArg(a, 'people', 0, 0, 200), ratings = ratingMap();
  let window = null, err = null;
  if (a.get('date') && a.get('start')) {
    try { const w = parseRange(a.get('date'), a.get('start'), a.get('hours') || '1'); availability.validateWindow(...w); window = w; }
    catch (e) { if (!(e instanceof BusinessError)) throw e; err = e.message; }
  }
  let sql = 'SELECT r.*, t.name AS type_name, t.booking_mode, t.price_per_hour, t.whole_price_per_hour, t.theme FROM rooms r '
    + "JOIN room_types t ON t.id=r.type_id WHERE r.status='ACTIVE'";
  const args = [], where = (cond, v) => { sql += ` AND ${cond}`; args.push(v); };
  if (intArg(a, 'type')) where('r.type_id=?', intArg(a, 'type'));
  if (intArg(a, 'floor')) where('r.floor=?', intArg(a, 'floor'));
  if (intArg(a, 'max_price')) where('t.price_per_hour<=?', intArg(a, 'max_price'));
  if (people) where('r.capacity>=?', people);
  const wanted = a.getlist('am').filter(Boolean);
  for (const x of wanted) where("instr(',' || REPLACE(r.amenities, ', ', ',') || ',', ?) > 0", `,${x},`);   // khớp trọn tên tiện ích
  const minRating = intArg(a, 'min_rating', 0, 0, 5), out = [];
  for (const r of db.q(`${sql} ORDER BY r.capacity, r.name`, args)) {
    [r.rating, r.reviews] = ratings[r.id] ?? [null, 0];
    if (minRating && (r.rating === null || r.rating < minRating)) continue;
    r.total = null;
    if (window) {
      const scope = r.booking_mode === 'SEAT' ? 'SEATS' : 'ROOM', seats = scope === 'SEATS' ? Math.max(1, people) : 0;
      if (!availability.isAvailable(r, ...window, scope, seats)) continue;
      r.total = pricing.quote(r, ...window, scope, seats, c.user).room_total;
    }
    out.push(r);
  }
  const key = SORT[a.get('sort', 'cap')] ?? SORT.cap;
  out.sort((x, y) => key(x) - key(y));
  const viewed = c.user
    ? db.q('SELECT DISTINCT r.id, r.name FROM room_views v JOIN rooms r ON r.id=v.room_id WHERE v.user_id=? ORDER BY v.viewed_at DESC LIMIT 5', [c.user.id])
    : (c.session.get('viewed') || []).slice(0, 5).map((i) => db.q1('SELECT id, name FROM rooms WHERE id=?', [i])).filter(Boolean);
  const allAm = [...new Set(db.q('SELECT amenities FROM rooms').flatMap((r) => (r.amenities || '').split(',').map((x) => x.trim()).filter(Boolean)))].sort();
  return render('public/rooms.html', {
    rooms: out, types: db.q('SELECT * FROM room_types ORDER BY capacity DESC'), a, err, window, all_am: allAm, wanted, viewed,
    default_start: defaultStart(), today: clock.localToday(), floors: db.q("SELECT DISTINCT floor FROM rooms WHERE status='ACTIVE' ORDER BY floor").map((x) => x.floor),
  });
}

function roomDetail(c) {
  const id = +c.params.id, room = getRoom(id), rt = db.q1('SELECT * FROM room_types WHERE id=?', [room.type_id]);
  let wished = false;
  if (c.user) {
    wished = !!db.q1('SELECT 1 FROM wishlist WHERE user_id=? AND room_id=?', [c.user.id, id]);
    db.x('DELETE FROM room_views WHERE user_id=? AND room_id=?', [c.user.id, id]);
    db.insert('room_views', { user_id: c.user.id, room_id: id, viewed_at: clock.nowDb() });
  } else c.session.set('viewed', [id, ...(c.session.get('viewed') || []).filter((i) => i !== id)].slice(0, 8));
  return render('public/room_detail.html', {
    images: db.q('SELECT i.path FROM room_images i JOIN rooms r ON r.id=i.room_id WHERE i.room_id=? ORDER BY (i.path=r.image) DESC, i.id', [id]),
    room, rt, wished, day: dayArg(c.args), promo: pricing.activePromo(rt.id), today: clock.localToday(), max_date: maxDate(),
    avg: db.q1("SELECT AVG(rating) a, COUNT(*) n FROM reviews WHERE room_id=? AND status='VISIBLE'", [id]),
    reviews: db.q("SELECT v.*, u.full_name FROM reviews v JOIN users u ON u.id=v.user_id WHERE v.room_id=? AND v.status='VISIBLE' ORDER BY v.created_at DESC LIMIT 20", [id]),
    related: db.q("SELECT r.*, t.price_per_hour, t.booking_mode FROM rooms r JOIN room_types t ON t.id=r.type_id WHERE r.status='ACTIVE' AND r.id!=? "
      + 'ORDER BY (r.type_id=?) DESC, ABS(r.capacity-?) LIMIT 3', [id, room.type_id, room.capacity]),
  });
}

function combosPage(c) {
  const day = dayArg(c.args);
  return render('public/combos.html', { combos: combos.activeCombos(), day, status: combos.dayStatus(day), today: clock.localToday(), max_date: maxDate(), hall: access.hallStatus() });
}

function menu() {
  const groups = { DRINK: ['Đồ uống', []], FOOD: ['Đồ ăn', []], SNACK: ['Ăn vặt', []] };
  for (const i of db.q("SELECT * FROM fnb_items WHERE status!='HIDDEN' ORDER BY category, name")) groups[i.category][1].push(i);
  return render('public/menu.html', { groups, fee: settings.getInt('delivery_fee') });
}

function floor(c) {
  const hl = intArg(c.args, 'room', 0), sql = 'SELECT r.*, t.name AS type_name, t.booking_mode FROM rooms r JOIN room_types t ON t.id=r.type_id';
  const sel = hl ? db.q1(`${sql} WHERE r.id=?`, [hl]) : null, no = sel ? sel.floor : intArg(c.args, 'floor', 1, 1, 9), now = clock.now();
  const list = db.q(`${sql} WHERE r.floor=? AND r.status!='HIDDEN' ORDER BY r.id`, [no]);
  const states = Object.fromEntries(list.map((r) => [r.id, r.status !== 'ACTIVE' ? 'maint' : (r.booking_mode === 'SEAT' ? availability.isAvailable(r, now, now.plus(clock.HOUR), 'SEATS', 1) : availability.isAvailableForBoard(r, now, now.plus(clock.HOUR))) ? 'free' : 'busy']));
  return render('public/floor.html', { rooms: list, states, floor_no: no, hl, sel, floors: db.q("SELECT DISTINCT floor FROM rooms WHERE status!='HIDDEN' ORDER BY floor").map((x) => x.floor) });
}

const PAGES = {
  terms: 'Điều khoản sử dụng', 'refund-policy': 'Chính sách hủy và hoàn tiền', privacy: 'Chính sách bảo mật', rules: 'Nội quy khu học tập',
  faq: 'Câu hỏi thường gặp', contact: 'Liên hệ'
};
function page(c) {
  const slug = c.params.slug;
  if (!Object.hasOwn(PAGES, slug)) abort(404);
  return render(`pages/${slug}.html`, { title: PAGES[slug], s: Object.fromEntries(Object.keys(settings.DEFAULTS).map((k) => [k, settings.get(k)])) });
}

module.exports = (r) => {
  r.get('/', home);
  r.get('/api/booking-options', (c) =>
    json({
      slots: bookingOptions(c.args.get('date'))
    })
  );
  r.get('/rooms', rooms);
  r.get('/rooms/:id(\\d+)', roomDetail);
  r.get('/combos', combosPage);
  r.get('/menu', menu);
  r.get('/location', () => render('public/location.html', { lat: settings.get('lat'), lng: settings.get('lng') }));
  r.get('/floor', floor);
  r.get('/p/:slug', page);
};
